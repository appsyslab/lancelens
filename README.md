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
| **Schema Studio** | `/schema` | **6 starter templates** (*SaaS Contract, Invoice/PO, Vendor DPA, Employment Agreement, Commercial Lease, Research/Earnings Filing*), **custom template builder**, `$0.042/M` cost estimator, **3-doc dry-run sandbox preview**, and **Run on Full Collection** (`POST /schema/run`, preserving human-verified fields) |
| **Ask & LanceDB Search** | `/ask` | Deterministic router sending quantitative questions to pure Rust math (showing the exact SQL-equivalent) and prose questions to dense vector hybrid search (`Local Ollama` / `OpenAI` / `Voyage` + 64d fallback) with **Search Telemetry** and clickable span citations |
| **Alerts** | `/alerts` | Zero-LLM deterministic rule engine (*High-Value Auto-Renewals, Liability Cap Below Policy, Open Conflicts, Q1 2027 Renewals*) |
| **Playbooks** | `/playbooks` | One-click *Anomaly Check*, *Compare Matrix*, and *Executive Brief* views |
| **Sources & Ingestion** | `/sources` | Drag-and-drop file upload (`.pdf`, `.docx`, `.md`, `.txt`, `.csv`, `.json`, `.html`) with scanned PDF OCR detection (`POST /sources/upload`), `VectorIndexCard` backfill (`POST /sources/vectors/build`), SHA-256 dedup, inline `< 5 MB` vs. URI `>= 5 MB` policy, Google Drive delta sync, and **atomic tombstone deletes** |
| **Versions / Time Travel** | `/versions` | Real Arrow/LanceDB table inspector (`sources`, `extractions`, `chunks`) with row counts, table versions, engine status, and one-click **Sync to LanceDB** (`POST /versions/sync`) |
| **Models & Keys** | `/settings` | Configure Level 1 vs. Level 2 Landbase Landmark-1 key (`0o600` file perms on Unix), one-click **Test Landbase Key** (`POST /api/v1/landmark/test`), Local AI vs. BYOK providers, Google Drive OAuth readiness checklist, confidence threshold, and live **100% Local / External BYOK** privacy badge |
| **Global Command Palette** | `⌘K` / `Ctrl+K` | Fast keyboard navigation across every workspace view |
| **Serving API** | `/api/v1/...` | `GET /api/version`, `GET /api/v1/lance/status`, `POST /api/v1/lance/sync`, `POST /api/v1/landmark/test`, `GET /api/v1/collections/default/records`, `GET /api/v1/collections/default/query?q=...` |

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

## Current Status & Verification

This repository ships an end-to-end working build through `cd0a4fc`:
- **Real Arrow/LanceDB tables:** `sources`, `extractions`, and `chunks` synced into embedded `lancedb 0.42.1` at `storage/lancelens/lance`, inspectable in the `/versions` Time Travel UI and synced via `POST /versions/sync` / `POST /api/v1/lance/sync`. A mirrored local JSON snapshot (`storage/lancelens/db.json`) backs fast synchronous iteration.
- **Multi-format file ingestion:** Drag-and-drop upload (`POST /sources/upload`) supporting `.pdf`, `.docx`, `.md`, `.txt`, `.csv`, `.json`, and `.html`, including low-density scanned PDF OCR detection.
- **Dense vector embeddings:** Configurable `Local Ollama`, `OpenAI`, or `Voyage` embeddings with a deterministic 64-dimension fallback, plus one-click backfill via `VectorIndexCard` (`POST /sources/vectors/build`).
- **Live Landmark-1 tooling & OAuth readiness:** One-click key smoke test (`POST /api/v1/landmark/test`), **Run on Full Collection** batch extraction (`POST /schema/run`) preserving human `Approved`/`Overridden` lineage, `0o600` Unix key file permissions, configurable analyst identity (`LANCELENS_ANALYST_NAME`), and a Google Drive OAuth readiness checklist (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`).
- **Automated test suite:** Run `cargo test --test lancelens_core` (9 isolated in-memory tests covering hashing, inline/URI boundaries, Unicode chunking, multi-format extraction, embedding normalization & cosine similarity, idempotent atomic tombstones, deterministic alerts, human-lineage preservation, and Ask routing).

**Next milestones:**
- Wire live Google Drive OAuth token refresh + Changes API v3 polling directly into `/sources/gdrive/sync`.
- Verify the live Landbase Landmark-1 request/response contract against production contracts.
- Add encrypted workspace secret storage and full user-scoped RBAC audit trails.

---

## Docs & Design References

- [PRD.md](./PRD.md) — Full product requirements, data model, deterministic vs. AI matrix, and roadmap.
- [inspiration/stitch_lancelens_walkthrough_onboarding/lancelens_design_system.md](./inspiration/stitch_lancelens_walkthrough_onboarding/lancelens_design_system.md) — **LanceLens — Legal Paper** design tokens and UI specifications.
