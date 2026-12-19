# LanceLens — Product Requirements Document (PRD)

**Status:** Draft v2.0 (Analyst-First Pivot)  
**Last Updated:** 2026-12-18  
**Working Name:** LanceLens  
**Full-Stack Framework:** Laravel Rust (Tokio + Axum + Inertia.js + Durable Workflows)  
**Core Data Engine:** LanceDB (Lance columnar format + Apache Arrow + native Rust SDK)  
**Structured Extraction:** Built-in deterministic parser (Level 1) + **Landbase Landmark-1** System One model (Level 2, BYOK)

---

## 1. Executive Summary

**LanceLens** is an **analyst-first unstructured data workspace and serving platform**—spanning **ingestion → deterministic processing → structured extraction → AI-first analyst workflows → serving**—built as a single full-stack **Laravel Rust** application powered natively by **LanceDB**.

Most AI tools built over messy documents (contracts, invoices, research PDFs, policies, call transcripts, pitch decks, Google Drive folders) fail analysts in two ways:
1. **Chat-only interfaces hallucinate and can’t do reliable math or cross-document comparisons.**
2. **Developer-only RAG pipelines** require Python glue, separate vector/SQL databases, and blind debugging.

**LanceLens** combines the best of a spreadsheet, a research workbench, and an enterprise retrieval engine on top of **one zero-copy LanceDB table**:
- **Deterministic code handles everything deterministic**—file hashing, deduplication, Level 1 parsing, chunking, schema validation, aggregations, sums/counts, filtering, date/currency normalization, and atomic deletes. **Zero LLMs for math, rules, or routing.**
- **Landbase Landmark-1 (System One)** handles high-precision **structured data extraction**—returning exact character-span grounded values and confidence scores (never hallucinated tokens) in one fast, low-cost call.
- **Built-in AI-first analyst workflows** run on either **Local AI** (Ollama / llama.cpp / ONNX) or **BYOK** (OpenAI, Anthropic, Gemini, Voyage, Landbase) so teams keep full control over cost and data privacy.

> **One-liner:** *Turn messy Google Drives and document dumps into a grounded, queryable analyst spreadsheet and API—built on LanceDB, Laravel Rust, and Landbase Landmark-1.*

---

## 2. Problem Statement & Product-Market Fit

### 2.1 The Analyst’s Unstructured Data Pain
Analysts in **legal ops, finance/FP&A, procurement, investment research, customer operations, and compliance** spend 60–80% of their time manually reading, copying, normalizing, and cross-checking unstructured files:
- Extracting terms, renewal dates, pricing tiers, SLAs, or risk clauses from hundreds of PDFs into Excel.
- Answering cross-document questions (*“Which vendor agreements auto-renew in Q2 above \$50k?”*) where chat RAG drops rows or hallucinates totals.
- Re-doing work whenever a Google Drive folder receives updated versions or deletions.
- Trusting AI outputs without clickable **exact-span proof** in the original document.

### 2.2 Why Now & Why This Architecture Wins
1. **System One extraction changes the unit economics:** Unlike generative LLMs that invent tokens slowly and expensively, **Landbase Landmark-1** acts like a semantic `Ctrl+F`—mapping requested JSON schema fields directly to **exact source character spans** with confidence scores and zero output-token cost (~\$0.042/M input tokens).
2. **Deterministic + AI separation earns analyst trust:** Analysts forgive a missing field flagged for review; they never forgive a silently hallucinated number. Doing sums, counts, filters, and validations in **pure Rust/SQL/Arrow code** eliminates hallucinated analytics.
3. **Laravel Rust + LanceDB = one ultra-fast native binary:** Using **Laravel Rust** (Tokio, Axum, Inertia.js, Eloquent-style typed models, built-in queues/durable workflows) directly alongside the **LanceDB Rust SDK** gives sub-50ms local queries, compile-time schema safety, and zero Python/Docker sprawl for the core app.
4. **Local AI or BYOK:** Sensitive legal/financial teams can run embeddings and analyst synthesis locally (Ollama/ONNX) and opt into Landbase / frontier API keys per workspace.

---

## 3. Target Users & Explicit Non-Goals

### 3.1 Beachhead ICP
Mid-market teams and Series A–C companies where **analysts and ops leads** regularly synthesize **500 to 500,000 documents** (contracts, filings, vendor docs, SOPs, research reports, tickets) stored in **Google Drive**, S3, or local folders—and need both an interactive workbench *and* a grounded API/MCP endpoint for downstream agents.

### 3.2 Core Personas
| Persona | Job to Be Done | What They Love in LanceLens |
| --- | --- | --- |
| **Business / Legal / Ops Analyst** *(Primary)* | Turn raw document collections into structured tables, verify low-confidence fields, run cross-doc analyses & briefs | Spreadsheet-like **Lens Grid**, click-a-cell → exact source span highlight, deterministic rollups, one-click AI playbooks |
| **Team Lead / Head of Ops** *(Buyer)* | Automate recurring document reviews with auditable confidence, permissions, and cost predictability | Exception Review Queue (only review what’s uncertain), Google Drive auto-sync, Local AI / BYOK cost control |
| **AI / Platform Engineer** *(Enabler / Consumer)* | Connect sources, configure schemas/keys, expose reliable grounded data to agents and internal apps | Declarative config, Laravel Rust single binary, Hybrid Search API, auto-exposed MCP server, CI evals |

### 3.3 Explicit Non-Goals (v1)
- **Not a petabyte-scale model pre-training lakehouse** (leave Spark/Ray training curation to LanceDB Enterprise).
- **Not a general-purpose BI replacement** for ERP/CRM warehouse tables.
- **Not an autonomous agent builder**—LanceLens is the *analyst workbench and grounded knowledge/extraction layer* that humans and external agents use.
- **Not an LLM-everywhere black box**—if a task can be done reliably in Rust/SQL code, it **must not** call an LLM.

---

## 4. Product Principles

1. **Deterministic First, AI Where Semantic:** Hashing, parsing (L1), chunking, schema validation, type normalization, filtering, grouping, math/aggregations, dedup, and deletes are **100% deterministic code**. AI is strictly scoped to semantic extraction, embeddings, reranking, and analyst synthesis.
2. **Exact-Span Grounding or Bust:** Every extracted field and every cited answer links directly to exact `doc_id → page/element → [char_start, char_end]` with a confidence score.
3. **Two-Tier Progressive Parsing:** Fast, free, offline **Level 1** parsing works instantly with zero keys; plugging in a **Landbase key** unlocks **Level 2 Landmark-1** structured schema extraction.
4. **Local AI or BYOK:** Zero vendor lock-in. Every workspace chooses local models (Ollama/ONNX) or API keys (Landbase, OpenAI, Anthropic, Gemini, Voyage) per capability (extraction, embedding, synthesis).
5. **One Source of Truth (LanceDB):** Raw bytes (inline `< 5 MB`, URI above), parsed text/blocks, extracted structured columns, FTS BM25, and multiple embedding vectors live in versioned Lance tables with ACID commits.
6. **Single-Stack Velocity (Laravel Rust):** One cohesive full-stack codebase (Laravel Rust backend + Inertia.js frontend + built-in durable jobs/queues + LanceDB Rust SDK).

### 4.1 UI/UX & Modern Interface Design Principles

LanceLens should feel **calm, crisp, fast, and effortlessly legible**—combining the data density of a modern spreadsheet with the polish of tools like Linear, Raycast, and Notion:

1. **Progressive Disclosure Over Feature Sprawl:**
   - Default screens stay uncluttered and immediately usable by non-technical analysts.
   - Power controls (raw SQL/Arrow filter editor, Landmark-1 JSON schema source, confidence threshold sliders, API/MCP snippets, LanceDB table commit history) sit neatly behind clean drawers, tabs, or toggles—never crowding the main canvas.
2. **Evidence Is Always One Click Away (Zero Context Loss):**
   - Never navigate analysts to a dead-end detail page to verify a number. Clicking any **Lens Grid** cell, inline citation pill, or anomaly alert opens a synchronized **Source ↔ Span slide-over / split pane** scrolled directly to the highlighted character span, preserving the user’s filters and scroll position.
3. **Honest Visual Signals for Trust & Provenance:**
   - Every piece of data wears a subtle, scannable origin badge—distinguishing **Deterministic (Code)**, **Landmark-1 (with confidence indicator)**, **AI Synthesis**, and **Human Verified** at a glance.
   - Use restrained semantic color only where meaning matters (neutral monochrome chrome; amber for *Needs Review*; red for *Failed / Conflict*; emerald for *Verified / Local-Only*).
   - Display a persistent **Privacy & Mode Badge** (*100% Local* vs. *External Key: Landbase*) so analysts always know where their documents go.
4. **High-Density Readability & Modern Craft:**
   - Generous whitespace around clear structural dividers (`1px` subtle borders, minimal drop shadows) with crisp typography: clean sans-serif UI text, **tabular numerals (`tabular-nums`)** for every number/currency/date column in the Lens Grid, and monospace strictly for SQL, JSON schemas, and span offsets.
   - First-class **light and dark modes**, responsive split-pane resizing, and strict **WCAG AA contrast** with visible keyboard focus rings.
5. **Keyboard-First & Tactile Speed:**
   - Built for analysts processing hundreds of records without mouse fatigue: global **`Cmd/Ctrl + K`** command palette (jump to collection, doc, playbook, or setting), **`J / K`** to step through the Review Queue, **`A`** to approve, **`E`** to inline-edit, and **`R`** to re-extract.
   - Leverage Laravel Rust + Inertia.js speed with instant client-side transitions, optimistic status updates, and layout-matched **skeleton loaders** (avoid blocking full-page spinners).
6. **Self-Explanatory Empty States & Actionable Recovery:**
   - Blank screens should teach the workflow in one glance with direct primary actions (*Drop files here*, *Connect Google Drive*, or *Load 5 sample contracts*).
   - Costly or destructive actions (batch Level 2 extraction, atomic deletes) always show an inline **dry-run preview** (*docs affected, token estimate, projected USD cost*) before confirmation.
   - Errors explain *what failed, why, and how to fix it* directly inline—never raw stack traces or generic toast codes.
7. **Spatial Consistency & Muscle Memory:**
   - Maintain a stable **3-zone shell**: compact left navigation (Collections, Review Queue, Playbooks, Sources, Settings), focused primary workspace canvas, and contextual right inspector drawer (source span, citation proof, or run metadata).

---

## 5. End-to-End Architecture

```mermaid
flowchart LR
    subgraph Sources["1. Ingestion (Deterministic)"]
        S1["Local Dir Upload / Dropzone"]
        S2["Google Drive (OAuth Incremental Sync)"]
        S3["S3 / R2 / GCS"]
        S4["Upload REST API / Webhook"]
    end

    subgraph Det["2. Deterministic Pipeline (Rust Code — Zero LLMs)"]
        D1["SHA-256 Hash & Dedup"]
        D2["MIME Detection & Raw Storage Policy\n(inline < 5MB | URI >= 5MB)"]
        D3["Level 1 Parser\n(PDF text, DOCX, HTML, MD, CSV, TXT)"]
        D4["Structure-Aware Chunker\n& Normalizer (dates/numbers/currency)"]
        D5["Schema Validator & Confidence Router"]
    end

    subgraph AI["3. Semantic Layer (BYOK or Local AI)"]
        A1["Level 2: Landbase Landmark-1\n(System One Span Extraction)"]
        A2["Embeddings (Local ONNX/Ollama or BYOK)"]
        A3["Optional Reranker"]
        A4["Analyst Synthesis / Briefs\n(Local AI or BYOK LLM)"]
    end

    subgraph Store["4. LanceDB Storage (ACID + Zero-Copy)"]
        T1["sources.lance\n(raw bytes/URIs, hashes, ACLs)"]
        T2["elements.lance\n(pages, text, bboxes, offsets)"]
        T3["extractions.lance\n(Landmark-1 typed records + spans + conf.)"]
        T4["chunks.lance\n(text, FTS BM25, multi-vectors)"]
        T5["workflows.lance\n(saved playbooks, evals, audit trail)"]
    end

    subgraph App["5. Laravel Rust + Inertia.js Experience"]
        U1["Lens Grid (Spreadsheet over Docs)"]
        U2["Source ↔ Span Inspector & Review Queue"]
        U3["Ask & AI Analyst Playbooks"]
        U4["Hybrid Search REST API & MCP Server"]
    end

    Sources --> D1 --> D2 --> D3 --> D4
    D3 --> A1 --> D5
    D4 --> A2
    D2 --> T1
    D3 --> T2
    D5 --> T3
    A2 --> T4
    T1 & T2 & T3 & T4 & T5 --> U1 & U2 & U3 & U4
    A3 & A4 --> U3 & U4
```

### Deterministic vs. AI Responsibility Matrix
| Operation | Execution Engine | Why |
| --- | --- | --- |
| File discovery, Drive delta tokens, SHA-256 dedup | **Deterministic Rust** | Reproducible, zero cost, idempotent |
| Level 1 document text/table extraction (MD/CSV/TXT/HTML/DOCX/native PDF) | **Deterministic Rust** | Fast, offline, zero API key required |
| Token/heading chunking & char-offset tracking | **Deterministic Rust** | Exact reproducible spans |
| Level 2 structured field/list/table extraction | **Landbase Landmark-1 (System One)** | Exact source character spans, zero hallucinated tokens, confidence scores |
| Type coercion (ISO dates, currency, numbers), regex checks, schema validation | **Deterministic Rust** | Strict correctness before saving to Lance |
| Routing low-confidence / missing fields to Review Queue | **Deterministic Rust** | Clear threshold rules (`confidence < 0.85`) |
| Filtering, grouping, `SUM`, `AVG`, `COUNT`, `MIN/MAX`, CSV/Parquet export | **Deterministic SQL / Arrow** | Analysts require 100% accurate arithmetic |
| Semantic search embeddings & optional reranking | **Local AI or BYOK** | Meaning-based recall beyond exact keywords |
| Drafting narrative briefs, comparing clauses, explaining anomalies | **Local AI or BYOK LLM** | Strictly grounded on retrieved spans & computed stats |

---

## 6. Two-Level Parsing & Extraction Strategy

### Level 1 — Built-In Simple Document Parser *(Default, Zero Key Required)*
- Works out of the box with zero external API keys or network calls.
- Handles: **PDF (embedded text), DOCX, PPTX, HTML, Markdown, TXT, CSV, JSON**.
- Produces clean Markdown/text, page boundaries, deterministic character offsets, basic table extraction, and document metadata (title, author, page count, byte size).
- Immediately indexes documents into `chunks.lance` (FTS BM25 + optional local embeddings via Ollama/ONNX) so analysts can search and browse within seconds.

### Level 2 — Landbase Landmark-1 Structured Extraction *(BYOK)*
- Activated when the user adds a **Landbase API key** in Workspace Settings (or env var `LANDBASE_API_KEY`).
- Users pick a **starter extraction template** (e.g., *SaaS Contract*, *Invoice / PO*, *Vendor Security Questionnaire*, *Research Filing*, *Resume / Candidate*, *Custom JSON Schema*) or define fields using plain natural language.
- Landmark-1 runs in a **single System One API call per document** (or batched section window for very long docs) to extract:
  - Flat scalar fields (`vendor_name`, `effective_date`, `total_value`, `auto_renew`)
  - Single nested records (`billing_contact`, `termination_terms`)
  - Nested lists/tables (`line_items[]`, `key_milestones[]`, `sla_credits[]`)
- Every extracted value is persisted with:
  - `value_raw` (verbatim extracted text)
  - `value_normalized` (deterministically parsed date/number/currency via Rust)
  - `char_start`, `char_end`, `page_number` (exact character-span grounding)
  - `confidence` (`0.0 – 1.0`)
  - `model_version` & `schema_version`
- **Deterministic Post-Processing:** If `confidence < threshold` or a required field fails type validation, the record is automatically routed to the **Analyst Review Queue**—never silently written as trusted truth.

---

## 7. Built-In Analyst AI-First Workflows

Every workflow operates strictly over **verified LanceDB tables** and combines deterministic computation with optional AI synthesis (using **Local AI** or **BYOK**):

1. **Lens Grid (Spreadsheet over Unstructured Docs):**
   - View every ingested document as a row and every Landmark-1 schema field as a strongly typed column.
   - Sort, filter, facet, group, compute exact totals/averages/counts (pure Rust/Arrow SQL), and export CSV/Parquet.
   - Clicking any cell opens the **Source ↔ Span Inspector** scrolled directly to the exact highlighted character span.
2. **Exception & Low-Confidence Review Queue:**
   - Focuses analyst attention only on fields with low confidence, missing required values, or parse errors.
   - Keyboard-driven (`J/K` next/prev, `A` approve, `E` edit, `R` re-extract) with full audit logging (`reviewed_by`, `reviewed_at`, `override_reason`).
   - Human corrections are preserved across re-runs unless explicitly overwritten.
3. **Hybrid "Ask" Assistant (Code + Retrieval Router):**
   - For **quantitative / structured queries** (*"Total contract value expiring in Q2 by region"*), runs **deterministic SQL/Arrow queries** against `extractions.lance` and shows the exact query + source rows.
   - For **semantic / qualitative queries** (*"Which vendors limit liability below 1x annual fees?"*), combines hybrid search (vector + BM25) over `chunks.lance` with extracted fields from `extractions.lance`.
   - Every factual sentence in an AI answer carries an inline clickable citation `[doc:page:span]`.
4. **One-Click Analyst Playbooks (Templates):**
   - Built-in repeatable workflows analysts can run across a filtered selection of documents:
     - **Compare & Redline Matrix:** Side-by-side comparison of 2–10 documents across selected schema fields & key clauses.
     - **Anomaly & Outlier Check:** Deterministic z-score / IQR / range rules flag unusual numbers/dates; AI explains context from source spans.
     - **Executive Brief Generator:** Deterministic stats table + AI-synthesized summary referencing exact source quotes (Markdown / PDF / Slack-ready export).
     - **Change Digest:** Diff two LanceDB versions / Google Drive syncs to highlight *what was added, modified, or deleted* this week.
5. **Schema Copilot (Draft → Deterministic Save):**
   - Analysts describe what they want to track (*"Extract payment terms, indemnity cap, and SOC2 status from vendor contracts"*); AI drafts a typed JSON schema + natural-language Landmark-1 field prompts.
   - Once saved, the schema is versioned deterministically—and users can preview extraction on **3 sample docs** (with cost estimate) before running across the entire collection.

---

## 8. LanceDB Data Model Design

Each **Collection** maps to a versioned namespace of five Lance tables using the native **LanceDB Rust SDK**:

### 8.1 `sources.lance`
- `doc_id` (string, PK), `source_type` (`local | gdrive | s3 | upload`), `external_id`, `external_uri`
- `content_hash` (SHA-256), `mime_type`, `file_size_bytes`, `page_count`
- **Raw storage policy (confirmed):**
  - `raw_bytes` (binary, nullable) — **stored inline when `file_size_bytes < 5 MB`** (configurable `inline_max_bytes`)
  - `blob_uri` (string, nullable) — immutable local/S3/R2 path for files `>= 5 MB`
- `acl_principals` (`list<string>`), `parse_level` (`level1 | level2_landmark`), `status` (`pending | parsed | extracted | indexed | review_needed | failed | deleted`)
- `error_code`, `error_message`, `drive_revision_id`, `updated_at`, `deleted_at`

### 8.2 `elements.lance`
- `element_id`, `doc_id` (FK), `element_type` (`title | paragraph | table | list | header | footer`)
- `page_number`, `char_start`, `char_end`, `bbox` (nullable normalized struct)
- `content_markdown`, `parser_name`, `parser_version`

### 8.3 `extractions.lance` *(Landbase Landmark-1 Output)*
- `extraction_id`, `doc_id` (FK), `schema_id`, `schema_version`, `field_path` (supports nested records/lists)
- `value_raw` (string), `value_normalized` (typed JSON/Arrow), `data_type` (`string | number | currency | date | bool | list | object`)
- `page_number`, `char_start`, `char_end`, `confidence` (`float32`)
- `review_status` (`auto_approved | needs_review | approved | overridden`), `reviewed_by`, `reviewed_at`
- `model_name` (`landmark-1`), `extracted_at`

### 8.4 `chunks.lance` *(Hybrid Search Index)*
- `chunk_id`, `doc_id` (FK), `element_ids` (`list<string>`)
- `chunk_text` (string, **FTS BM25 indexed**)
- `page_number`, `char_start`, `char_end`
- `acl_principals` (`list<string>`, denormalized for zero-join pre-filtered search)
- `embedding__<profile>` (`fixed_size_list<float32>`, **IVF_PQ / RaBitQ indexed**) — multiple local or BYOK embedding profiles coexist via zero-copy column evolution

### 8.5 `workflows.lance` *(Analyst History & Audit Trail)*
- `run_id`, `workflow_type` (`playbook | ask | eval | backfill`), `collection_version`
- `query_or_template`, `deterministic_sql` (if executed), `result_doc_ids`, `citations`, `provider_used` (`local | byok`), `estimated_cost_usd`, `created_by`, `created_at`

---

## 9. Functional Requirements

### 9.1 Ingestion & Connectors
- **FR-1.1 Local Folder / Drag-and-Drop Upload:** Instant ingestion from browser dropzone or local directory path.
- **FR-1.2 Google Drive Connector *(First SaaS Connector)*:**
  - OAuth 2.0 connection with folder/Shared Drive picker.
  - Incremental sync using Google Drive **Changes API (`pageToken`)** + SHA-256 verification.
  - Automatic handling of Google Docs/Sheets/Slides export (to PDF/CSV/DOCX) + native PDFs/Office files.
  - Mirrors Drive deletions as **atomic LanceDB tombstones** (no zombie chunks or stale rows in Lens Grid).
  - Optional sync of Drive sharing permissions into `acl_principals`.
- **FR-1.3 S3-Compatible & Upload API:** AWS S3, Cloudflare R2, GCS, MinIO, plus HTTP multipart & webhook push.
- **FR-1.4 Atomic Deletes:** Deleting a document removes/tombstones it across `sources`, `elements`, `extractions`, and `chunks` atomically.

### 9.2 AI Provider & Key Management
- **FR-2.1 Unified Model Settings:** Per-workspace configuration for:
  - **Extraction:** Level 1 only *(default)* OR Landbase Landmark-1 (`LANDBASE_API_KEY`)
  - **Embeddings:** Local (Ollama / ONNX / Candle) OR BYOK (OpenAI, Voyage, Gemini, Cohere)
  - **Synthesis / Analyst Briefs:** Local (Ollama / OpenAI-compatible local server) OR BYOK (Anthropic, OpenAI, Gemini)
- **FR-2.2 Dry-Run Cost Estimator:** Before running Level 2 Landmark-1 extraction or re-embedding across a collection, display exact doc count, estimated input tokens, and projected USD cost (showing **\$0.00** for Level 1 & local AI).
- **FR-2.3 Encrypted Secret Storage:** API keys encrypted at rest with workspace master key; never returned to the frontend in plaintext or logged.
- **FR-2.4 Durable Background Jobs:** Built-in **Laravel Rust** queues & durable workflows manage ingestion, Drive sync, Landmark-1 extraction, rate limiting, exponential backoff, DLQ isolation, and crash-safe resume.

### 9.3 Full-Stack Laravel Rust UI (Inertia.js)
- **FR-3.1 Lens Grid:** High-density spreadsheet table over `extractions.lance` with faceted filters, deterministic summary footer (`COUNT`, `SUM`, `AVG`, `% reviewed`), saved views, and CSV/Parquet export.
- **FR-3.2 Source ↔ Span Inspector:** Split-pane document viewer highlighting exact Landmark-1 character spans and chunk boundaries; hover/click displays raw text, normalized value, confidence score, and edit/approve controls.
- **FR-3.3 Exception Review Queue:** Dedicated inbox for low-confidence fields, validation failures, and DLQ parse errors.
- **FR-3.4 Playbooks & Ask Workspace:** Guided UI for one-click analyst workflows and grounded Ask Q&A showing deterministic SQL/filters used alongside inline clickable citations.
- **FR-3.5 Schema Studio:** Template picker + Schema Copilot + **3-doc live preview** before full backfill.
- **FR-3.6 Version History / Time Travel:** Inspect LanceDB commits, Drive sync deltas, and pin serving endpoints to a specific immutable snapshot.

### 9.4 Serving & Agent Integrations
- **FR-4.1 Hybrid Search & Structured Query REST API:**
  - `POST /v1/collections/{name}/query` — hybrid (vector + BM25 + optional rerank) with SQL/ACL pre-filters and exact span citations.
  - `POST /v1/collections/{name}/records` — deterministic filter/sort/aggregate query over `extractions.lance`.
  - `GET /v1/documents/{doc_id}/asset` — signed asset stream for inline or URI-backed raw files.
- **FR-4.2 Auto-Exposed MCP Server:**
  - `search_documents(query, filters, top_k)`
  - `query_structured_records(schema_id, filters, aggregations)`
  - `get_document_span(doc_id, char_start, char_end)`
  - `list_low_confidence_items(collection, limit)`

---

## 10. Suggested High-Value Additions (Beyond Core Request)

Here are additional capabilities worth building into the roadmap because they reinforce the analyst-first + deterministic + Landmark-1 thesis:

1. **Deterministic Anomaly & Conflict Detector:** Automatically flag when two versions of a contract or two invoices from the same vendor disagree on key fields (e.g., unit price, payment terms, expiration date) using pure code comparisons—zero LLM needed.
2. **Audit-Ready Human-in-the-Loop Lineage:** Every cell in the Lens Grid records whether it came from `Landmark-1 (0.97 conf)` or `Approved by Sarah on 2026-12-18`, making outputs defensible for legal, finance, and compliance audits.
3. **3-Document Dry-Run Sandbox:** Let analysts test a new Landmark-1 schema on 3 random or selected files first, inspect exact highlighted spans, refine field wording, and see the exact projected bill before batch-running 10,000 docs.
4. **Scheduled Alert Rules (Zero-LLM Triggers):** Deterministic rules on extracted fields (e.g., *`renewal_date <= today + 60 days AND annual_value > 25000`*) trigger email/Slack/webhook notifications automatically after each Google Drive sync.
5. **Dual-Mode Local Privacy Badge:** Clear UI indicator showing whether a collection or playbook runs **100% Local** (no bytes leave machine) vs. **External API** (e.g., Landbase / OpenAI).

---

## 11. Non-Functional Requirements

| Category | Target |
| --- | --- |
| **Packaging & DX** | Single Laravel Rust binary + SQLite (or Postgres in team mode) for app metadata + embedded LanceDB for unstructured/vector data |
| **Time to First Insight** | < 3 minutes from launch to uploading docs, running Level 1 parse, and searching |
| **Structured Query Latency** | p95 < 50 ms on `extractions.lance` for collections up to 100K documents |
| **Hybrid Search Latency** | p95 < 100 ms (without external reranker) at 1M chunks locally / 10M on object storage with cache |
| **Reliability** | Durable Laravel Rust workflows survive process restarts; zero lost Drive sync cursors; atomic tombstones on delete |
| **Security & Privacy** | Encrypted BYOK secrets, strict pre-filtered ACLs, explicit Local-Only mode toggle, audit trail for human overrides & exports |
| **Cost Transparency** | Every external API call (Landbase, embeddings, synthesis) logs token count and estimated USD to `workflows.lance` |

---

## 12. Phased Roadmap

### Phase 1: MVP — "Local + Landmark-1 Magic" (Weeks 1–6)
- Laravel Rust + Inertia.js (React/TypeScript) scaffold + LanceDB Rust SDK integration (`StorageAdapter`)
- Local upload / directory ingestion + SHA-256 dedup + inline (`< 5 MB`) / URI (`>= 5 MB`) storage policy
- **Level 1 deterministic parser** (PDF text, DOCX, HTML, MD, CSV, TXT) + structure-aware chunker
- **Level 2 Landbase Landmark-1 adapter** (BYOK) with schema templates, 3-doc preview, exact char-span storage, and deterministic type validation
- **Lens Grid** + **Source ↔ Span Inspector** + **Exception Review Queue**
- Local AI (Ollama) & BYOK embeddings + Hybrid Search Playground + REST & MCP serving

### Phase 2: Google Drive & Analyst Playbooks (Weeks 7–12)
- **Google Drive OAuth connector** with incremental Changes API sync, Workspace export, and atomic delete tombstones
- **Ask Assistant** with deterministic SQL/Arrow router vs. hybrid retrieval + inline span citations
- One-click **Analyst Playbooks**: Compare Matrix, Executive Brief, Change Digest
- **Deterministic Anomaly / Conflict Detector** + scheduled rule-based alerts (Slack/email/webhook)
- Workspace roles, ACL enforcement, cost/usage dashboard, and **Dual-Mode Privacy Badge**

### Phase 3: Team Scale & Enterprise (Months 4–6)
- S3 / GCS / R2 managed buckets + BYOC deployment + Postgres app-state option
- Multi-user review assignments, SSO/SAML, version pinning & blue-green promotions
- Optional OCR/VLM fallback for scanned image-only PDFs + audio/transcript ingestion
- CI/CD extraction & retrieval eval runner (`Recall@K`, field exact-match F1 against golden labeled docs)

---

## 13. Success Metrics

- **North Star Metric:** *Weekly Active Analyst Workspaces* with ≥ 100 extracted/indexed documents and ≥ 25 Lens Grid filters, playbook runs, or API/MCP queries per week.
- **Activation:** % of new workspaces ingesting docs and completing first search or Lens Grid view in < 10 minutes (target: ≥ 45%).
- **Level 2 Upgrade Rate:** % of active workspaces adding a Landbase API key to unlock Landmark-1 extraction (target: ≥ 35%).
- **Review Efficiency:** % of extracted fields auto-approved accurately without manual override (target: ≥ 85%).
- **Cost & Trust Guardrail:** 0% hallucinated arithmetic in deterministic rollup queries; < 0.5% silent ingestion failures.

---

## 14. Risks & Mitigations

| Risk | Severity | Mitigation |
| --- | --- | --- |
| **Scanned/image-only PDFs lack text for Level 1 & Landmark-1** | High | Detect low-text-density PDFs deterministically and flag them clearly with an optional OCR step before calling Landmark-1 |
| **Laravel Rust ecosystem maturity / crate friction** | Medium | Keep LanceDB behind a clean Rust `StorageAdapter` trait and Inertia.js UI decoupled via typed DTOs; verify LanceDB Rust SDK compatibility on day 1 |
| **Analyst distrust of AI outputs** | High | Enforce strict deterministic math, exact character-span highlights, confidence badges, and one-click override audit trails |
| **Unexpected API spend on large Drive folders** | Medium | Require dry-run cost estimator & 3-doc sandbox preview before full Level 2 extraction; enforce workspace spend caps |
