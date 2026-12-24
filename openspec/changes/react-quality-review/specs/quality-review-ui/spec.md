## ADDED Requirements

### Requirement: Unified review report generator

The system SHALL provide `src/quality/review.py` with `build_review(quality, verification)`
that combines quality findings, applied rewrites and verification verdicts into a unified
review structure, and a CLI flag `python -m src.quality --review` that writes
`data/output/review_report.json` and `data/output/audit_trail.json`.

#### Scenario: Review generated

- **WHEN** running `python -m src.quality --review` with existing quality and verification
  reports
- **THEN** `review_report.json` and `audit_trail.json` are written with review items,
  modifications and questions

### Requirement: Review item carries sources and before/after

Each review item SHALL carry the site identity, a human-readable question, its data
sources, the `before` value (current stored value), the `after` value (deterministic
corrected value or `null` for human corrections) and a `status` (`open`/`resolved`).

#### Scenario: Coordinate question is open

- **WHEN** a site has a coordinate bound violation
- **THEN** the item lists the stored coordinate as `before`, `after` is `null`,
  `status` is `open`

#### Scenario: Reference rewrite is resolved

- **WHEN** a source reference was rewritten by `--fix`
- **THEN** the modification entry has `before` = old absolute path, `after` = new relative
  path and `status` = `resolved`

### Requirement: Review UI is read-only

The review UI SHALL NOT modify stored data; all corrections remain human. The UI SHALL
present each question with its data sources and the before → after lines.

#### Scenario: User inspects a question

- **WHEN** the user opens the "Qualité & vérification" view
- **THEN** each question shows its sources and the before/after lines, and no data is
  changed

### Requirement: Auditable correction workflow

The UI SHALL offer a "Corriger" button on each open question. Submitting a correction SHALL
`POST /api/correction`, which records the correction (site_id, field, before captured from
DuckDB, after, note, status "proposée") into `corrections.json` and appends it to the audit
trail, without mutating the authoritative DuckDB.

#### Scenario: Correction recorded

- **WHEN** the user fills the correction form and submits
- **THEN** the question is marked "proposée", `corrections.json` gains the record and the
  audit trail gains the matching entry