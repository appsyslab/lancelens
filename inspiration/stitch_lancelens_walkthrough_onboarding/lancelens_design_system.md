---
name: "LanceLens — Legal Paper"
description: "An analyst-first, high-trust unstructured data workspace design system built around warm alabaster and soft stone paper surfaces, deep navy actions, arctic teal verified signals, and tabular precision."
---

## Overview

LanceLens is built for legal ops, finance, procurement, and research analysts who spend hours verifying numbers and clauses across messy document collections. The interface feels calm, crisp, fast, and effortlessly legible—combining the data density of a modern spreadsheet with the clarity of Linear and Notion.

The visual direction is **Legal Paper Editorial Utility**: warm alabaster (`#FAF9F6`) and soft stone (`#F3F2EE`) surfaces separated by `1px` warm slate (`#E2E0D8`) hairline borders, generous breathing room around primary actions, and strict restraint on color. Color is reserved for primary actions and honest provenance signals—never decorative gradients or glowing chrome.

## Colors

The palette pairs a grounded **Deep Navy** (`#00355F` / `#0F4C81`) primary for committed actions with **Arctic Teal** (`#006781` / `#DEF4FF`) for AI-verified signals, **Warm Amber** (`#9B4500` / `#FFEDE5`) for items needing analyst review, and **Indigo** (`#4338CA` / `#EEF2FF`) for human-edited/overridden cells, on top of warm legal paper neutrals (`#FAF9F6` canvas, `#FFFFFF` cards/tables, `#F3F2EE` headers/rails).

- **Primary (Deep Navy):** Deep navy for primary CTAs, active row left-accent borders, and focus rings.
- **AI-Verified (Arctic Teal):** Crisp teal (`#006781` on `#DEF4FF`) for verified extractions and completed steps.
- **Needs Review (Amber):** Strictly reserved for *Needs Review* cell highlights, low-confidence spans, and dry-run cost notices.
- **Human-Overridden (Indigo):** Distinct indigo (`#4338CA` on `#EEF2FF`) for human-edited/overridden cells so auditors can immediately separate manual corrections from AI-verified values.
- **Error (Crimson):** Strictly reserved for parse failures, schema validation errors, and cross-document conflicts.
- **Surfaces:** Warm alabaster (`#FAF9F6`) canvas with soft stone (`#F3F2EE`) rails/headers, pure white (`#FFFFFF`) cards/tables, and warm slate (`#E2E0D8`) hairline borders to reduce eye fatigue during high-density legal and financial reading.

```yaml
colors:
  verified: "#006781"
  verified-tint: "#DEF4FF"
  review-amber: "#9B4500"
  review-tint: "#FFEDE5"
  override: "#4338CA"
  override-tint: "#EEF2FF"
  light:
    primary: "#00355F"
    on-primary: "#FFFFFF"
    primary-container: "#0F4C81"
    on-primary-container: "#8EBDF9"
    secondary: "#006781"
    on-secondary: "#FFFFFF"
    secondary-container: "#8FDFFF"
    on-secondary-container: "#00647D"
    tertiary: "#532800"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#743B00"
    on-tertiary-container: "#F9A767"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF9F6"
    on-background: "#0D1C2E"
    surface: "#FAF9F6"
    surface-dim: "#E6E4DD"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F3F2EE"
    surface-container: "#ECEAE4"
    surface-container-high: "#E6E4DD"
    surface-container-highest: "#DFDDD5"
    on-surface: "#0D1C2E"
    surface-variant: "#ECEAE4"
    on-surface-variant: "#42474F"
    outline: "#6F737C"
    outline-variant: "#E2E0D8"
    inverse-surface: "#233144"
    inverse-on-surface: "#FAF9F6"
    inverse-primary: "#A0C9FF"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

**Plus Jakarta Sans** anchors headlines and section titles with crisp geometric clarity. **Commissioner** handles all UI body copy, table cells, and form labels with high legibility at small sizes. **Source Code Pro** is used strictly for SQL queries, JSON schemas, character-span offsets (`[char 1412–1468]`), and API keys. Every currency, count, date, and confidence score uses `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Commissioner"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Commissioner"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Commissioner"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

LanceLens uses a **12-column Fluid Grid** on desktop (`1280px+`) with two structural modes:
- **Onboarding Walkthrough (Steps 1–3):** A 300px left walkthrough rail (progress + step rationale + privacy status) paired with a focused, generously padded interactive stage (`32px` page padding, `24px` section gaps).
- **Analyst Workspace (Steps 4–6):** A stable **3-zone shell**—compact `224px` left navigation rail, fluid center canvas (`24px` padding), and a `420px` contextual right inspector drawer for Source ↔ Span proof or schema previews.

All spacing follows a strict `4px` base grid (`4px`, `8px`, `12px`, `16px`, `24px`, `32px`, `48px`).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

LanceLens uses **Tonal Layers + Low-Contrast Outlines** rather than heavy drop shadows. Hierarchy is established by stepping from `surface` (`#FAF9F6`) to `surface-container-low` (`#F3F2EE`) for rails, table headers, and sidebars, and `surface-container-lowest` (`#FFFFFF`) for interactive cards, tables, and drawers—bounded by `1px` `outline-variant` (`#E2E0D8`) hairline borders. Only floating popovers or slide-over drawers use a subtle ambient shadow.

## Shapes

Sharp, technical-editorial corners keep dense tables and document viewers aligned without feeling harsh.

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 10px
  xl: 14px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp and functional. Button presses, tab switches, and row selections respond within `100ms` so keyboard-first analysts (`J/K`, `A`, `E`, `R`, `Cmd+K`) never wait on animation. Inspector drawers slide in cleanly at `200ms`. Nothing loops or bounces purely for decoration.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Direct, factual, and transparent. Explain what the system is doing, whether data stays local or calls an external key, and what a batch run will cost before running it.
- **Capitalisation:** Sentence case for all headings, labels, buttons, and table headers.
- **Terminology:** Use *Collection* (not folder/bucket), *Schema* (not model/template once saved), *Source Span* (not citation blob), and *Needs Review* (not warning).
- **Button Labels:** Always verb + outcome (*Connect Landbase Key*, *Run Extraction on 48 Docs*, *Save Schema v2 & Re-run*, *Search LanceDB*).
- **Numbers & Dates:** ISO dates (`2026-12-18`) or concise `Dec 18, 2026`, currencies with `$` and commas (`$1,842,500`), confidence as `0.97` or `97%` in `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`

## Do's and Don'ts

- **Do** keep the Provenance column strictly for lineage/model tier (`L1`, `Manual`, `OCR`) and let cell-level highlights carry review (`#9B4500`) or human-override (`#4338CA`) states.
- **Do** keep infrastructure status (`Landmark-1 · Local ONNX`) in Settings or a subtle footer tooltip rather than cluttering the top bar.
- **Do** use `tabular-nums` on every numeric, currency, date, and confidence column.
- **Don't** use purple-to-blue gradients, neon glows, or decorative `01 / 02 / 03` badges.
- **Don't** hide costly batch operations behind blind buttons—always show doc count, token estimate, and projected USD cost inline.
