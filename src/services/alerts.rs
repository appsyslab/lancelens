use serde::{Deserialize, Serialize};

use crate::services::store;
use crate::support::lancelens::{GridRow, LanceLensDatabase};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AlertSeverity {
    Critical,
    Warning,
    Info,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlertMatch {
    pub doc_id: String,
    pub filename: String,
    pub vendor: String,
    pub annual_value: f64,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlertRule {
    pub id: String,
    pub name: String,
    pub description: String,
    pub predicate: String,
    pub severity: AlertSeverity,
    pub match_count: usize,
    pub total_exposure: f64,
    pub matches: Vec<AlertMatch>,
}

fn row_vendor(row: &GridRow) -> String {
    row.vendor
        .as_ref()
        .map(|f| f.value_normalized.clone())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| row.filename.clone())
}

fn row_annual_value(row: &GridRow) -> f64 {
    row.annual_value
        .as_ref()
        .and_then(|f| f.numeric_value)
        .unwrap_or(0.0)
}

fn make_rule(
    id: &str,
    name: &str,
    description: &str,
    predicate: &str,
    severity: AlertSeverity,
    matches: Vec<AlertMatch>,
) -> AlertRule {
    let match_count = matches.len();
    let total_exposure = matches.iter().map(|m| m.annual_value).sum();
    AlertRule {
        id: id.into(),
        name: name.into(),
        description: description.into(),
        predicate: predicate.into(),
        severity,
        match_count,
        total_exposure,
        matches,
    }
}

pub fn evaluate(db: &LanceLensDatabase) -> Vec<AlertRule> {
    let (rows, _) = store::build_grid(db);

    let high_value_auto_renewals: Vec<AlertMatch> = rows
        .iter()
        .filter(|row| {
            let is_auto_renew = row
                .auto_renew
                .as_ref()
                .is_some_and(|f| f.value_normalized.eq_ignore_ascii_case("yes"));
            let value = row_annual_value(row);
            is_auto_renew && value >= 100_000.0
        })
        .map(|row| {
            let renewal = row
                .renewal_date
                .as_ref()
                .map(|f| f.value_normalized.as_str())
                .unwrap_or("Unknown");
            AlertMatch {
                doc_id: row.doc_id.clone(),
                filename: row.filename.clone(),
                vendor: row_vendor(row),
                annual_value: row_annual_value(row),
                detail: format!("Auto-renewing on {renewal}"),
            }
        })
        .collect();

    let low_liability_caps: Vec<AlertMatch> = rows
        .iter()
        .filter(|row| {
            row.liability_cap.as_ref().is_some_and(|f| {
                f.value_normalized.to_lowercase().contains("0.5x")
                    || f.value_raw.to_lowercase().contains("0.5x")
            })
        })
        .map(|row| {
            let cap = row
                .liability_cap
                .as_ref()
                .map(|f| f.value_normalized.as_str())
                .unwrap_or("0.5x");
            let note = row
                .liability_cap
                .as_ref()
                .and_then(|f| f.conflict_note.as_deref())
                .unwrap_or("Below corporate 1x annual fees minimum");
            AlertMatch {
                doc_id: row.doc_id.clone(),
                filename: row.filename.clone(),
                vendor: row_vendor(row),
                annual_value: row_annual_value(row),
                detail: format!("{cap} — {note}"),
            }
        })
        .collect();

    let conflicts_or_review: Vec<AlertMatch> = rows
        .iter()
        .filter(|row| row.has_conflict || row.needs_review_count > 0)
        .map(|row| {
            let note = row
                .annual_value
                .as_ref()
                .and_then(|f| f.conflict_note.as_deref())
                .or_else(|| {
                    row.liability_cap
                        .as_ref()
                        .and_then(|f| f.conflict_note.as_deref())
                })
                .map(str::to_string)
                .unwrap_or_else(|| {
                    format!("{} field(s) below confidence threshold", row.needs_review_count)
                });
            AlertMatch {
                doc_id: row.doc_id.clone(),
                filename: row.filename.clone(),
                vendor: row_vendor(row),
                annual_value: row_annual_value(row),
                detail: note,
            }
        })
        .collect();

    let q1_2027_renewals: Vec<AlertMatch> = rows
        .iter()
        .filter(|row| {
            row.renewal_date
                .as_ref()
                .map(|f| f.value_normalized.as_str())
                .is_some_and(|date| !date.is_empty() && date <= "2027-03-31")
        })
        .map(|row| {
            let date = row
                .renewal_date
                .as_ref()
                .map(|f| f.value_normalized.as_str())
                .unwrap_or("Unknown");
            let renew = row
                .auto_renew
                .as_ref()
                .map(|f| f.value_normalized.as_str())
                .unwrap_or("Unknown");
            AlertMatch {
                doc_id: row.doc_id.clone(),
                filename: row.filename.clone(),
                vendor: row_vendor(row),
                annual_value: row_annual_value(row),
                detail: format!("Renews {date} (Auto-Renew: {renew})"),
            }
        })
        .collect();

    vec![
        make_rule(
            "high-value-auto-renewals",
            "High-Value Auto-Renewals",
            "Contracts at or above $100,000/yr set to automatically renew without manual PO approval.",
            "auto_renew == Yes AND annual_value >= 100000",
            AlertSeverity::Critical,
            high_value_auto_renewals,
        ),
        make_rule(
            "liability-cap-below-policy",
            "Liability Cap Below Policy",
            "Agreements where vendor liability is capped at 0.5x annual fees, below the 1x corporate standard.",
            "liability_cap CONTAINS '0.5x'",
            AlertSeverity::Critical,
            low_liability_caps,
        ),
        make_rule(
            "open-conflicts-low-confidence",
            "Open Pricing Conflicts / Low Confidence",
            "Documents with unresolved extraction conflicts or fields awaiting human verification.",
            "has_conflict OR needs_review_count > 0",
            AlertSeverity::Warning,
            conflicts_or_review,
        ),
        make_rule(
            "upcoming-q1-2027-renewals",
            "Upcoming Q1 2027 Renewals",
            "Agreements expiring or renewing on or before the end of Q1 2027 (2027-03-31).",
            "renewal_date <= '2027-03-31'",
            AlertSeverity::Info,
            q1_2027_renewals,
        ),
    ]
}
