# LanceLens v3: Bring your own document type

**Status:** Draft for review. Scope confirmed 2026-12-21: one analyst, one laptop
**Date:** 2026-12-21
**Builds on:** [PRD.md](./PRD.md) (v2.0). v2's principles still apply: deterministic first, exact source spans, local or BYOK. Where the two documents disagree, this one wins.
**Reviewed at:** commit `77773e9`. Findings come from reading the code; the app was not run.

---

## 1. Summary

LanceLens v2 shows that an analyst can turn contracts into a table and trace each value to its source. It only works for contracts. The table has six fixed contract columns, local extraction recognises eight fixed field names, and alerts, playbooks and Ask all assume those same fields. An analyst can create a template for another document type today, but its new fields come back empty without a Landmark-1 key, and never appear in the table even with one.

**v3 makes the document type something an analyst defines, not something we code.** A new analyst should be able to:

1. Drop in a batch of files they have never processed here before.
2. Highlight the values they care about on one sample.
3. See those values found in the other samples, and fix any misses.
4. Run the batch and get a table with their own columns.

They should do this without writing a prompt, a field key or a schema, and without an API key.

**Three decisions shape the rest of this document:**

| Decision | Why |
| --- | --- |
| Analysts teach by highlighting an example, not by writing prompts | It works offline, it is deterministic, and it is what analysts already do with a PDF and a highlighter |
| "Document type" is the main concept. A template is a reusable starting copy of one | Today "template", "schema", "collection" and "field spec" overlap, and a newcomer has to learn all four |
| Trust defects are fixed before new features ship | Some v2 behaviour contradicts the product's own promises (section 2.2). More document types would spread it further |

---

## 2. Where v2 stands

### 2.1 What blocks a new document type

| # | Finding | Evidence | What the analyst sees |
| --- | --- | --- | --- |
| B1 | The table's columns are fixed struct fields | `src/support/lancelens.rs:121-126`, `resources/js/pages/Collections/Index.tsx` | Fields outside the six contract columns are saved but never shown or exported |
| B2 | Local extraction matches on hardcoded field keys; anything else returns nothing | `src/services/landmark.rs:907-1017` | A custom field shows "No span match" on every document |
| B3 | Templates can be created and deleted, not edited | `src/routes/web.rs` | Fixing one field's wording means rebuilding the template |
| B4 | Every document goes into one collection, `saas_contracts`, and a run covers all of it | `src/services/store.rs:222`, `landmark.rs:235` | Running an invoice template also runs it over the contracts |
| B5 | Values are identified by document and field key, with no template | `landmark.rs:269`, `:349` | Two templates that share a key overwrite each other's values |
| B6 | Starter templates reuse contract keys for other meanings. Base Salary, Annual Rent and Key Metric are all `annual_value` | `landmark.rs:617`, `:654`, `:698` | "Total annual value" can add salaries to contract spend |
| B7 | Alerts, playbooks and Ask are written against contract fields, including a fixed `2027-03-31` cutoff | `src/services/alerts.rs`, `src/services/ask.rs`, `resources/js/pages/Playbooks/Index.tsx` | These pages have nothing useful to say about other document types |
| B8 | Onboarding never calls the server. Workspace name, collection name, engine and template choices are discarded | `resources/js/pages/Onboarding/Index.tsx` | The walkthrough ends on a demo contract table, whatever was chosen |
| B9 | Upload takes one file at a time | `resources/js/pages/Sources/Index.tsx:83`, `:214` | Bringing in 40 documents takes 40 uploads |

### 2.2 Trust defects to fix first

| # | Finding | Evidence | Consequence |
| --- | --- | --- | --- |
| T1 | **Local mode does not stop external calls.** Preview and run check only whether a Landbase key exists, not the chosen mode | `landmark.rs:235`, `src/http/handlers/settings.rs:45` | With a key saved, document text is sent to Landbase while the sidebar says "100% Local Mode" |
| T2 | **An unreadable database is replaced with demo data.** If `db.json` fails to parse, the app seeds sample contracts and saves over the file. Writes are not atomic | `src/services/store.rs`, `load()` and `save()` | One interrupted write, or a new required field, can erase a workspace |
| T3 | **Guesses are auto-approved.** A local run takes the first `$` amount in the first 1,400 characters, assigns a fixed 0.91 confidence, and passes the 0.85 threshold | `landmark.rs:384`, `:850`, `:975`, `:339` | Unverified values count towards "Verified coverage" |
| T4 | **Missing required fields are skipped**, not queued | `landmark.rs:262` | The analyst is never told a required value is absent |
| T5 | **OCR reads only the first 3 pages**, with no warning if those pages contain enough text | `src/services/file_extract.rs:229-250` | A 40-page scan looks complete but is missing 37 pages |
| T6 | **Highlights drift.** Some offsets are bytes, some are characters, and the browser slices UTF-16 units | `store.rs:247`, `src/services/parser.rs:89`, `resources/js/components/SpanInspector.tsx:40-42` | In the bundled Meridian sample, the `$84,500` highlight lands on `4,500 (` |
| T7 | **Original files are not kept.** Only extracted text is saved; "inline" and "URI" are labels | `src/http/handlers/sources.rs:67-75` | Documents cannot be re-parsed or shown as the original page |
| T8 | **Errors are dropped.** Failed saves, runs and backfills redirect as if they succeeded | `let _ =` in `extractions.rs`, `sources.rs`, `gdrive_syncs.rs`, `reviews.rs`, `vector_indexes.rs` | Failures look like success |
| T9 | **Concurrent changes are lost.** Each request loads the whole file, changes it and writes it back. A run holds its copy while it waits on the network | `src/http/handlers/extractions.rs:128-133` | Approvals made during a run are overwritten when it finishes |
| T10 | **The Executive Brief contains fixed findings.** Its text names Meridian and Helion as needing attention, whatever is in the workspace | `resources/js/pages/Playbooks/Index.tsx:242-245` | An analyst could send a brief about vendors they do not have |

### 2.3 Other gaps that affect the plan

- **LanceDB is a copy, not the source of truth.** Reads come from `db.json`. Uploads and runs do not sync to LanceDB, and a sync rewrites all three tables.
- **Real embeddings are never used in search.** Ask always embeds the question with the 64-dimension fallback (`ask.rs:445`). Stored vectors of any other size are ignored (`ask.rs:471`). The native LanceDB search function has no callers.
- **Page numbers are placeholders.** Extracted values are nearly always recorded as page 1.
- **Google Drive sync is simulated.** It adds one built-in sample document, and settings are seeded as connected.
- **No page or API route requires sign-in**, and all work runs inside the web request.
- **Landmark-1 has never been tested from this app.** We have access, but the request and response format is a guess. The client accepts several response shapes and assumes 0.95 confidence when none is returned (`landmark.rs`, `extract_live`), and the key test reports success even when it finds zero fields (`src/http/handlers/landmark_tests.rs`). A wrong format could look like it works.
- **Setup needs developer tools.** Running LanceLens takes Rust, Node, `protobuf` and a local Postgres server, plus command-line PDF tools for scans.

### 2.4 What to keep

- The Source ↔ Span Inspector, and provenance on every value.
- Preserving human-approved values across re-runs. This is already tested.
- The preview-before-run habit and the cost estimate.
- Keyboard review, the command palette and the Legal Paper design system.
- Rust for all arithmetic, with no LLM.

---

## 3. Who this is for

| Person | Situation | What they need from v3 |
| --- | --- | --- |
| **New analyst** (primary) | First week. Has a folder of files and a spreadsheet to fill. Does not know our vocabulary | A useful table from their own files in one sitting |
| **Experienced analyst** | Owns a recurring process, and gets new layouts every month | To add or adjust a document type without breaking last month's results |

**Running example.** Priya joins a procurement team and is asked to track 40 vendor insurance certificates: insurer, policy number, coverage limit and expiry date. LanceLens has no template for these. Every flow below is judged by whether Priya can finish without help.

---

## 4. Goals and non-goals

### Goals

1. A new analyst can add a document type we have never seen, using only their own samples.
2. Every page works from the document type's own fields.
3. Document types can be edited, versioned, copied and shared without losing reviewed work.
4. The path from files to table is one continuous flow, with progress and recovery at each step.
5. Every trust defect in section 2.2 is closed.

### Non-goals for v3

- **Teams and shared servers.** v3 is for one analyst on their own laptop. Sign-in, roles, API tokens and shared workspaces wait for a later version. Document types can still be passed to a colleague as a file.
- **New connectors.** Live Google Drive sync stays on the roadmap. Until it works, its simulated card is hidden outside demo mode.
- **Generated summaries and chat.** Ask stays retrieval plus arithmetic.
- **Nested line items**, such as every row of an invoice. v3 extracts single values and short lists. Tables inside documents are the leading v4 candidate.
- **A public template marketplace.** Sharing is by file only.

---

## 5. Concepts

Analysts need to learn four words:

| Word | Meaning | Replaces |
| --- | --- | --- |
| **Collection** | A folder of related work, such as "Vendor compliance 2027". Can hold several document types | The fixed `saas_contracts` |
| **Document type** | What a kind of document is, which fields to pull from it, and how to check them | Schema, template, field spec |
| **Template** | A starting copy of a document type, built in or imported from a file | Starter and custom templates |
| **Run** | One pass of a document type version over a set of documents, with a result report | "Run on Full Collection" |

A document type contains:

- **Fields:** name, value type, whether it is required, and optional help text.
- **Examples:** the highlights that taught each field.
- **Recognition clues:** phrases that identify this type, such as "Certificate of Liability Insurance".
- **Checks:** rules such as "expiry is after effective date".
- **Key roles:** which field is the *title*, the *main amount* and the *main date*. Summaries, alerts and playbooks use these roles, so they work for any type and never add unrelated amounts together.

Field keys, prompts, spans and engine names move to an **Advanced** panel.

---

## 6. The experience

### 6.1 First run

The three-step walkthrough is replaced by one question, **"What documents are you working with?"**, with two choices:

- **Use my files.** A drop zone for multiple files or a folder. This is the default.
- **Try a sample.** Loads the demo contracts into a separate, labelled, removable Demo collection.

There is no engine or key decision up front. New workspaces start local, and local is enforced. Adding a key is offered later, at the point where it would help.

### 6.2 Adding a document type

```text
 1 Add files  →  2 Sort  →  3 Teach  →  4 Check  →  5 Run  →  Table
```

The analyst can leave at any step and resume. Nothing is lost on refresh.

**Step 1: Add files.** Drop up to 200 files. Each shows its own status: *Reading, Ready, Needs OCR, Duplicate, Failed*. A failure gives its reason and a next action, and does not block the others.

**Step 2: Sort.** LanceLens groups the files and suggests a type for each group.

```text
┌ 40 files ─────────────────────────────────────────────────────────┐
│ ● 34 look alike   "Certificate of Liability Insurance"            │
│     No matching document type.   [Create new type]  [Pick a type] │
│ ● 5 look like     SaaS Contract                                   │
│     Matched on "Master Services Agreement"   [Confirm]  [Change]  │
│ ● 1 unsure        scan_0091.pdf              [Pick a type]        │
└───────────────────────────────────────────────────────────────────┘
```

Suggestions always say why, and the analyst always confirms. Matching is deterministic: recognition clues, headings and shared wording.

**Step 3: Teach.** The sample is on the left and fields are on the right. Priya highlights `$2,000,000`. LanceLens suggests a name from the nearby label ("Each Occurrence") and a type (currency). She accepts or edits.

```text
┌ Sample 1 of 5: acme_coi.pdf ─────────┬ Fields ─────────────────────┐
│  INSURER A:  Harbor Mutual           │ ✓ Insurer         Text      │
│  POLICY NUMBER   HM-20418            │ ✓ Policy number   Text      │
│  POLICY EXP      03/31/2027          │ ✓ Expiry date     Date      │
│  EACH OCCURRENCE [ $2,000,000 ]      │ + "Each occurrence"         │
│                                      │   Currency  [Add] [Edit]    │
└──────────────────────────────────────┴─────────────────────────────┘
```

- **Suggested fields** are listed first, from label-and-value pairs that recur across the samples, so many fields need one click.
- **Start from a template** and **Import column headers from CSV** are available here. The CSV route suits analysts who already have a tracking spreadsheet.

**Step 4: Check.** LanceLens applies the fields to up to 5 samples and shows a grid of samples by fields. Every cell is *Found*, *Unsure* or *Missing*.

- Clicking a cell opens the source. The analyst confirms it, highlights the right value, or marks it "Not in this document".
- Each correction becomes another example, and the grid updates straight away.
- A plain-language readiness line sits above the grid: "Expiry date: correct on 4 of 5 samples."
- Running is allowed at any time. Unproven fields go to review rather than being approved.

**Step 5: Run.** The confirmation states the document count, the engine, whether any text leaves the machine, and the estimated cost. The run continues in the background, and the table fills as documents finish.

### 6.3 When a layout changes

Next month a new insurer's certificate puts the expiry date somewhere else. The field comes back *Missing* or *Unsure* and lands in Review. Priya highlights the right value, and LanceLens asks:

> **Use this as an example for future documents?** 6 other documents are missing this field. [Fix this one] [Teach and re-check those 6]

This turns review into the way document types improve, rather than a queue of repeated corrections.

### 6.4 Editing a document type

- Edits are saved as a draft. Publishing creates a new version.
- Before publishing, the analyst sees the effect: "Adds 1 field. 34 documents need a re-run. 112 reviewed values will be kept."
- Renaming a field never requires a re-run.
- Removing a field hides its values and keeps them recoverable.
- When a re-run finds a value that differs from a human-approved one, the approved value stays and the difference goes to Review.

### 6.5 Navigation

Nine destinations become five, plus settings:

| Now | v3 |
| --- | --- |
| Sources | **Documents:** add, sort and track files |
| Lens Grid | **Table:** one tab per document type, plus *All documents* |
| Review Queue | **Review** |
| Ask | **Ask** |
| Schema Studio | **Document types** |
| Alerts, Playbooks | **Rules** and **Compare**, inside Table |
| Versions, Models & Keys | **Settings** |
| Onboarding | Removed. Empty pages explain their own next step |

The collection name in the sidebar becomes a working switcher.

---

## 7. Requirements

**P0** is needed for the release to ship. **P1** is expected in v3. **P2** is dropped first if time runs short.

### 7.1 Trust foundations

| ID | P | Requirement | Accepted when |
| --- | --- | --- | --- |
| TR-1 | P0 | Local mode blocks every external call at one shared checkpoint | With a key saved and local mode on, upload, preview, run, embed and Ask make zero outbound calls. An automated test covers each |
| TR-2 | P0 | Workspace data is never replaced by sample data | An unreadable store stops with a recovery message and leaves the file unchanged |
| TR-3 | P0 | Only proven fields can auto-approve | See section 8.2. Fixed confidence values are removed |
| TR-4 | P0 | Missing required fields appear in Review | Each has "Not in this document" and "Highlight it" actions |
| TR-5 | P0 | One offset unit: Unicode characters, end-exclusive. The browser converts for display | Highlights match exactly on text with em dashes, accents and emoji, including the Meridian sample |
| TR-6 | P0 | OCR covers all pages, or states which it skipped | A partly read document shows "Read 3 of 40 pages" and cannot be fully approved |
| TR-7 | P0 | Original files are stored | A document can be re-parsed without uploading it again |
| TR-8 | P0 | Every failed action tells the analyst what failed and what to do next | No handler discards an error from a save, run or sync |
| TR-9 | P0 | Work done at the same time is kept | An approval made during a run survives the run |
| TR-10 | P0 | Every statement in a brief is computed from the current collection | With the demo contracts removed, no sample vendor name appears anywhere |
| TR-11 | P1 | Real page numbers | The inspector shows the correct page for PDF values |

### 7.2 Adding and sorting documents

| ID | P | Requirement | Accepted when |
| --- | --- | --- | --- |
| IN-1 | P0 | Multi-file and folder upload with per-file status | 200 files upload in one action, and one corrupt file does not affect the rest |
| IN-2 | P0 | Processing runs in background jobs and survives a restart | Restarting mid-batch resumes without duplicate documents or values |
| IN-3 | P0 | Collections can be created, renamed and switched | Documents, runs, tables and exports are limited to the current collection |
| IN-4 | P0 | Each document has one document type, or "Unsorted" | A run only touches documents of its own type |
| IN-5 | P1 | Similar files are grouped and a type is suggested with its reason | Suggestions need confirmation. Low-evidence files stay "Unsure" |
| IN-6 | P1 | Changing a document's type keeps its old values recoverable | Switching back restores reviewed values |
| IN-7 | P2 | New files matching a trusted type can be sorted and run automatically | Off by default, set per document type |

### 7.3 Document types and templates

| ID | P | Requirement | Accepted when |
| --- | --- | --- | --- |
| DT-1 | P0 | Create a document type by highlighting values on a sample | Priya's four fields can be created with no typing beyond optional renames |
| DT-2 | P0 | Any field name works locally | A field called "Policy number" extracts with no key and no code change |
| DT-3 | P0 | Value types: text, number, currency, date, yes/no, choice from a list | Each is normalised in Rust. An ambiguous date such as 03/04/2027 is flagged, not guessed |
| DT-4 | P0 | Edit, duplicate and archive document types | Built-in templates are copied on first edit and never changed in place |
| DT-5 | P0 | Draft and published versions | Every value records the version that produced it |
| DT-6 | P0 | Sample check grid with inline correction | A correction updates all sample cells without a page reload |
| DT-7 | P1 | Suggested fields from recurring label-and-value pairs | Each suggestion shows its source span and its count across samples |
| DT-8 | P1 | Create fields from CSV column headers | Headers become draft fields with types inferred from the column's values |
| DT-9 | P1 | Export and import a document type as one file | The analyst chooses whether to include example text, which is **off** by default because it is source content |
| DT-10 | P1 | Checks: required, range, allowed values, date order, pattern | A failed check sends the value to Review with a readable reason |
| DT-11 | P1 | Starter templates rebuilt with correct field names and roles | No two fields with different meanings share a key |
| DT-12 | P2 | Optional AI-drafted fields from a description, using the configured provider | Output is an unpublished draft. Unavailable in local mode without a local model |

### 7.4 Table, review and analysis

| ID | P | Requirement | Accepted when |
| --- | --- | --- | --- |
| TB-1 | P0 | Columns come from the document type | A new field appears as a column without a code change |
| TB-2 | P0 | Filter, sort and total any column according to its type | Mixed currencies are totalled separately, never added |
| TB-3 | P0 | CSV export matches the visible table | Option to include source, page and review status |
| TB-4 | P1 | *All documents* tab using key roles | Shows title, main date, type and status. Amounts are not totalled across types |
| TB-5 | P1 | Saved views | Store filters, sort and column order |
| RV-1 | P0 | Review is grouped by field, with J/K, A, E and "Not in this document" | 20 expiry dates can be reviewed in a row without the mouse |
| RV-2 | P1 | Teach from a correction, and re-check affected documents | See section 6.3. Human-approved values never change |
| RV-3 | P1 | Bulk approve for a filtered set | Shows the count and a sample first, and records each approval |
| AN-1 | P1 | Rules built from any field, with relative dates | "Expiry date is within 60 days" works for certificates and contracts |
| AN-2 | P1 | Compare works on any document type | Pick 2 to 10 documents of one type |
| AN-3 | P1 | Ask finds fields from the document type's names | "Total coverage limit" gives a Rust total. If no field clearly matches, it says so instead of defaulting to contract spend |
| AN-4 | P1 | Ask uses the configured embeddings through LanceDB search | The question and the documents use the same embedding profile |

### 7.5 Running on a laptop

| ID | P | Requirement | Accepted when |
| --- | --- | --- | --- |
| LP-1 | P0 | Install and open without developer tools | On a clean Mac, an analyst reaches the first screen without a terminal, Rust, Node or a database server |
| LP-2 | P0 | Listens on this computer only | Another device on the same network cannot reach the pages or the API |
| LP-3 | P0 | Scanned PDFs work after install | OCR runs with no extra tools to install |
| LP-4 | P0 | The analyst sets their name once | It is recorded on every review, replacing the `LANCELENS_ANALYST_NAME` setting |
| LP-5 | P1 | Back up and restore the workspace as one file | A backup restored on another laptop shows the same tables and review history. API keys are left out |
| LP-6 | P1 | Work continues after sleep or quitting | A batch interrupted by closing the lid resumes when the app reopens |

macOS comes first; other systems follow demand.

### 7.6 Landmark-1

| ID | P | Requirement | Accepted when |
| --- | --- | --- | --- |
| LM-1 | P0 | Confirm the real request and response format | The client matches Landbase's documentation and a recorded live response. Guessed alternatives are removed |
| LM-2 | P0 | The key test proves extraction works | It passes only if the expected values and spans come back from the built-in test text |
| LM-3 | P0 | An unexpected response is an error | A missing confidence, span or field is reported, never filled with a default |
| LM-4 | P0 | Check limits before a run | Maximum document length, rate limits and actual price are known and used in the estimate |

---

## 8. How it works

### 8.1 Local extraction by example

This is the main new capability, and the part with the most uncertainty. It uses no LLM.

1. **Learn.** From each highlight, store the nearby label, the direction and distance to the value, the section heading, and the value's shape, such as a date or `AA-99999`.
2. **Find.** In a new document, collect candidates that fit the value type, then rank them by label match, position, heading and shape.
3. **Decide.** Return the best candidate with its exact span. Return *Unsure* when two candidates are close, and *Missing* when none is good enough. Never fall back to "the first dollar amount".

It should suit forms, certificates, invoices and order forms, where values sit near labels. It will be weaker on long prose, such as an indemnity clause. For those fields the Check step says so, and offers Landmark-1 if external calls are allowed.

**With Landmark-1**, the same document type supplies the field descriptions. Returned spans are checked against the source text, and any value whose span does not match goes to Review. Values pass through the same Rust normalisation.

### 8.2 When a value can be approved automatically

Analysts see *Found*, *Unsure* or *Missing* rather than a percentage. A value is auto-approved only when all of these hold:

- It was *Found*, and it passes type and document checks.
- That field, in this version and with this engine, has at least **10** human-checked results.
- At least **95%** of those were correct.

Otherwise it goes to Review. Both numbers are starting proposals, configurable per document type, and should be tuned on real documents. A new version restarts the count only for fields whose extraction changed.

This creates more review work at first, by design. RV-1 and RV-3 keep it quick.

### 8.3 Where data lives

`db.json` is retired. Each store gets one clear job:

| Store | Holds | Reason |
| --- | --- | --- |
| **LanceDB** | Documents, page text, extracted values, search chunks and vectors | Content, search and analysis |
| **SQLite** | Collections, document types and versions, examples, runs, job queue, review history, rules | Small relational records that need transactions |
| **File storage** | Original files, addressed by content hash | Re-parsing and page display |

**SQLite replaces Postgres** because a new analyst should not have to run a database server. The app currently builds with only the Postgres feature, so SQLite support in our `laravel-rust` version, including its job queue, must be confirmed first. If it falls short, the fallback is a Postgres bundled inside the app and hidden from the analyst.

Extracted values stay as one row per value and are pivoted into columns for display. **Adding a field therefore never changes a LanceDB table's structure.**

`extractions` gains `collection_id`, `document_type_id`, `document_type_version`, `field_id`, `run_id`, `engine`, `match_state` and typed value columns (`value_number`, `value_date`, `value_bool`, `currency`). A value is identified by document, document type and field ID. Field IDs never change, so renames are safe.

The review history in SQLite is authoritative for human decisions, and the value row in LanceDB carries the current result. If the second write fails, a repair job reapplies it from the history.

LanceDB writes become keyed updates rather than full-table overwrites. Vectors move to a fixed-size column per embedding profile so they can be indexed.

### 8.4 Background work

Laravel for Rust's queued jobs handle parsing, OCR, extraction, embedding and re-checks, with one job per document. Jobs are safe to retry, and a run records counts of finished, failed and skipped documents. The page polls for progress; live push can follow.

### 8.5 Moving from v2

1. Back up `storage/lancelens` before anything else.
2. Import `db.json` once. Existing documents go into a collection named "Contracts".
3. Contract fields map to the SaaS Contract type. Each custom template becomes a draft document type.
4. Values with unrecognised keys are kept and listed in an import report.
5. Approved and overridden values keep their reviewer and timestamp.
6. Auto-approved values from local runs return to Review, because T3 means they were never proven.
7. Offsets are recalculated by finding the raw value in the text. Ambiguous matches go to Review.
8. v2 did not keep originals, so imported documents are marked "Original not stored" and offer a re-upload.

The importer must not reuse v2's `load()`, which overwrites the file when it cannot parse it (T2).

---

## 9. Release plan

Each release is usable by itself. Effort is not estimated here; the team should size it after the 8.1 prototype.

| Release | Contents | Ready to ship when |
| --- | --- | --- |
| **0. Stop the harm** | TR-1, TR-2, TR-5, TR-8, TR-10, LP-2, then LM-1 to LM-4. Stop auto-approving local guesses. Hide simulated Drive sync outside demo mode | All pass on the current v2 data model, and Landmark-1 has a recorded live result |
| **1. Any document type** | Remaining P0s: laptop install, storage, jobs, collections, teach and check, dynamic table, versions, import from v2 | A new analyst installs LanceLens and completes the Priya scenario unaided |
| **2. Easier every time** | P1s for sorting, suggested fields, CSV headers, teach from review, checks, rebuilt starters, template files, saved views, backup | The second batch of a type needs visibly less review than the first |
| **3. The whole product, any type** | Rules, compare, Ask on any type, real embeddings | Every page works for insurance certificates as well as it does for contracts |

**Test Landmark-1 in Release 0.** Finish TR-1 first, so local mode is enforced before any live call. Use only the made-up documents, record the response, then fix the client.

**Prototype before Release 1.** Test the approach in 8.1 on three kinds of real document: a form such as an insurance certificate, a semi-structured one such as invoices from several vendors, and a prose contract. Run Landmark-1 on the made-up set too, so we can see where each engine is better. Use about 20 of each, with 5 to teach and 15 to test. Start on the made-up set, then repeat on real documents before deciding. Proceed if label-based fields reach roughly 85% correct on the first two sets, with wrong values almost always marked *Unsure*. If not, Release 1 needs Landmark-1 or a local model for extraction, and the "no key needed" promise has to change.

---

## 10. Measuring success

v2 records no usage data, so there are no baselines. These targets are proposals to confirm in the first usability round. Metrics are stored locally, contain no document content, and are not sent anywhere.

| Measure | Target |
| --- | --- |
| **Main measure:** new analysts who get from their own files to a reviewed table for a *new* document type, unaided, in their first session | 4 of 5 in moderated tests |
| Time from first upload to a first run on a new type with about 5 fields | Under 15 minutes |
| Auto-approved values later found wrong | Under 1%, checked by sampling |
| Values needing review, second batch compared with the first | Down by half |
| Document types used again after 30 days | Over 50% |
| External calls made in local mode | Zero |

Test with five analysts who have never seen LanceLens, using their own documents, before Releases 1 and 2.

---

## 11. Risks

| Risk | Response |
| --- | --- |
| Local teach-by-example is not accurate enough | Prototype first, with the pass mark in section 9. *Unsure* is always preferred to a wrong value |
| Early review load feels heavy | Group by field, bulk approve, and show progress: "3 more checks until Expiry date can auto-approve" |
| Landmark-1's real API differs from our client | Likely until tested. LM-1 to LM-4 settle it in Release 0. Local extraction does not depend on it |
| Moving off `db.json` loses data | Backup, a repeatable import, an import report, and tests on real v2 files |
| `laravel-rust` SQLite support is missing or incomplete | Check before Release 1. Fall back to a bundled Postgres |
| The analyst creates near-duplicate document types | Show similar existing types at the moment of creation |
| `lancedb 0.42.1` lacks a keyed update or index option we need | Check early in Release 1. The fallback is delete-then-insert per document |
| One field has several values in a document. Insurance certificates list a separate expiry date for each kind of cover | Let a highlight include its row, such as "General liability". Return *Unsure* if the row is unclear. The made-up certificates test this |
| PDF reading order confuses "nearby label" | Capture text positions during parsing, and include multi-column samples in the prototype |

---

## 12. Decisions

### Made on 2026-12-21

| Question | Decision | Effect |
| --- | --- | --- |
| Who is v3 for first? | One analyst on their own laptop | Team features leave v3. Easy install becomes a P0, and SQLite replaces Postgres |
| Which document types do we test with? | One form, one invoice-style document, one prose contract | Used for the prototype and for usability tests |
| What do we test with for now? | 60 made-up documents, 20 of each type, in `tests/fixtures/made_up`. Real documents are added later | Prototype work can start |
| What may be sent to Landbase? | Only the made-up documents | Landmark-1 results on real documents wait for a separate decision |
| Do we have Landmark-1 access? | Yes, not yet tested | Live testing moves into Release 0. No accuracy promise for prose until results are in |

### Still open

| # | Question | Recommendation |
| --- | --- | --- |
| 1 | Which real documents do we add? | Start with VRDU and CUAD, listed in `tests/fixtures/README.md`, then your own files |
| 2 | Can one file hold several documents, such as a scanned bundle? | Not in v3. Detect and warn |

Neither blocks Release 0 or the start of the prototype. Question 1 must be settled before the prototype can pass: made-up documents can show that the approach fails, but not that it works on real ones.
