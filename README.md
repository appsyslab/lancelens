# LanceLens

**An analyst-first unstructured data workbench — from ingestion to extraction, inspection, and grounded search — built on [LanceDB](https://lancedb.com/), [Laravel Rust](https://laravel.com/), and [Landbase Landmark-1](https://www.landbase.com/).**

---

## What We're Trying to Build

Teams working with messy unstructured documents (contracts, order forms, DPAs, leases, filings, research reports) usually have to stitch together separate object storage, parsers, Postgres metadata, vector databases, and fragile chat wrappers. Every schema change, model switch, or deleted document causes those systems to drift out of sync—and chat-only AI tools hallucinate numbers.

**LanceLens** explores a single, calm, high-trust workspace powered by three core bets:

1. **Deterministic first, AI where semantic.** File hashing, deduplication, Level 1 parsing, chunking, validation, filtering, grouping, `SUM`/`AVG`/`COUNT`, alert rules, and atomic deletes run in **pure Rust code**—never an LLM.
2. **Exact-span grounding (System One extraction).** Instead of generative LLMs inventing tokens, **Landbase Landmark-1** extracts typed fields directly from exact source character spans (`[char_start, char_end]`) with confidence scores and dry-run cost transparency (`$0.042/M` input tokens, `$0` output).
3. **One source of truth (LanceDB) + Local-first privacy.** Run **100% locally** with zero external keys using the built-in Level 1 parser and local AI, or bring your own API keys (**BYOK**) per capability.

---

## Current Features (MVP / Prototype)

Built as a single full-stack **Laravel Rust** + **Inertia.js (React 19, TypeScript, Tailwind v4)** application styled with the **Legal Paper** design system (`Plus Jakarta Sans`, `Commissioner`, `Source Code Pro`, `tabular-nums`):

| Surface | Route | What It Does |
| --- | --- | --- |
| **Lens Grid** | `/` | Spreadsheet over unstructured documents with deterministic KPI rollups, search/filters, cell-level provenance highlights, CSV export, and slide-over **Source ↔ Span Inspector** |
| **Onboarding Walkthrough** | `/onboarding` | 3-step guided setup (*AI Engine Setup → Template or Single Doc → Schema & Corpus Run*) |
| **Review Queue** | `/review` | Keyboard-driven triage (`J` / `K` navigate, `A` approve) for low-confidence fields and policy conflicts, with human override audit history |
| **Schema Studio** | `/schema` | **6 starter templates** (*SaaS Contract, Invoice/PO, Vendor DPA, Employment Agreement, Commercial Lease, Research/Earnings Filing*), **custom template builder**, `$0.042/M` cost estimator, and **3-doc dry-run sandbox preview** (plus live Landmark-1 HTTP client when `LANDBASE_API_KEY` is set) |
| **Ask & LanceDB Search** | `/ask` | Deterministic router sending quantitative questions to pure Rust math (showing the exact SQL-equivalent) and prose questions to hybrid search with a collapsible **Search Telemetry** panel and clickable span citations |
| **Alerts** | `/alerts` | Zero-LLM deterministic rule engine (*High-Value Auto-Renewals, Liability Cap Below Policy, Open Conflicts, Q1 2027 Renewals*) |
| **Playbooks** | `/playbooks` | One-click *Anomaly Check*, *Compare Matrix*, and *Executive Brief* views |
| **Sources & Ingestion** | `/sources` | Level 1 deterministic ingestion (SHA-256 dedup, inline `< 5 MB` vs. URI `>= 5 MB` policy), simulated Google Drive incremental sync (`Docs→PDF`, `Sheets→CSV`, `Slides→DOCX`), and **atomic tombstone deletes** |
| **Models & Keys** | `/settings` | Configure Level 1 vs. Level 2 Landbase Landmark-1 key, Local AI vs. BYOK providers, confidence threshold, and live **100% Local / External BYOK** privacy badge |
| **Global Command Palette** | `⌘K` / `Ctrl+K` | Fast keyboard navigation across every workspace view |
| **Serving API** | `/api/v1/...` | `GET /api/version`, `GET /api/v1/lance/status`, `GET /api/v1/collections/default/records`, `GET /api/v1/collections/default/query?q=...` |

---

## Tech Stack

- **Backend:** Laravel Rust `0.4` (Tokio, Axum, typed handlers, `Valid<T>` inputs, built-in HTTP client, durable queues)
- **Data Engine:** `lancedb 0.42.1` (embedded at `storage/lancelens/lance`; status exposed at `/api/v1/lance/status`) + Postgres for Laravel app tables (`users`, `sessions`, `cache`, `jobs`)
- **Frontend:** Inertia.js v3, React 19, TypeScript, Tailwind CSS v4, Vite Plus, Lucide icons
- **Extraction:** Level 1 built-in deterministic Rust parser + Level 2 Landbase Landmark-1 HTTP client (BYOK)

---

## Quick Start

### Prerequisites
- Rust `1.99+` (`rustup`)
- Node.js LTS & `npm`
- `protobuf` compiler (`brew install protobuf` on macOS — required for building `lancedb`)
- PostgreSQL running locally (for Laravel sessions, cache, and queue tables)

### 1. Install & Configure
```bash
npm install
cp .env.example .env
```

Create a local database and update `DATABASE_URL` in `.env` (for example on macOS Homebrew Postgres, replace `postgres` with your local username):
```bash
createdb lancelens
```

Dev ports default to the **8100+** range:
- App server (`SERVER_PORT` / `APP_URL`): `http://127.0.0.1:8100`
- Reverb WebSockets (`REVERB_PORT`): `8101`
- Vite dev server (`vite.config.ts`): `8102`

### 2. Optional: Activate Live Landbase Landmark-1
Add your key in `.env` (or paste it inside `http://127.0.0.1:8100/settings`):
```env
LANDBASE_API_KEY=your_key_here
LANDBASE_API_URL=https://api.landbase.com/v1/landmark/extract
```
Without a key, LanceLens stays in **100% Local Mode** and uses local exact-span simulated previews.

### 3. Migrate & Run
```bash
cargo run -- migrate
npm run dev
```

Visit **`http://127.0.0.1:8100`** (or **`http://127.0.0.1:8100/onboarding`** for the 3-step walkthrough).

---

## Honest Status & Next Milestones

This repository is an active MVP build. Today, the embedded `lancedb 0.42.1` crate is compiled and connected at `storage/lancelens/lance` (checked via `/api/v1/lance/status`), while the Lens Grid, Review Queue, and Ask views currently read/write a mirrored local store (`storage/lancelens/db.json`) so iteration stays fast.

**Next milestones toward product-market fit:**
- Migrate `sources`, `extractions`, and `chunks` reads/writes directly into Arrow `RecordBatch` tables in LanceDB with native FTS + vector hybrid indexing.
- Add real drag-and-drop **PDF / DOCX / XLSX** file parsing + low-text-density OCR detection.
- Connect live **Google Drive OAuth + Changes API** incremental sync.
- Verify and harden the live **Landbase Landmark-1** request/response contract against real production contracts.
- Add encrypted workspace secret storage and user-scoped audit trails.

---

## Docs & Design References

- [PRD.md](./PRD.md) — Full product requirements, data model, deterministic vs. AI matrix, and roadmap.
- [inspiration/stitch_lancelens_walkthrough_onboarding/lancelens_design_system.md](./inspiration/stitch_lancelens_walkthrough_onboarding/lancelens_design_system.md) — **LanceLens — Legal Paper** design tokens and UI specifications.
