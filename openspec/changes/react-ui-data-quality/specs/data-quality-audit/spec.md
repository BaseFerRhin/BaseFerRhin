## ADDED Requirements

### Requirement: Data quality audit command

The system SHALL provide a Python module `src/quality/` with a CLI command that audits the exported site data (`data/output/sites.geojson` and `data/output/sites.csv`) and reports quality findings. The command SHALL run deterministically and exit with a non-zero code only on fatal errors (missing input files), not on data findings.

#### Scenario: Audit execution

- **WHEN** running the audit command against `data/output/`
- **THEN** the audit inspects all exported sites and produces a findings report without modifying the pipeline code

#### Scenario: Missing input

- **WHEN** `data/output/sites.geojson` does not exist
- **THEN** the audit exits with a fatal error explaining the missing file

### Requirement: Missing value detection

The audit SHALL detect and count sites and phases with missing values for: coordinates (`x_l93`/`y_l93`), datation (`datation_debut`/`datation_fin`), sub-period (`sous_periode`) and description. Sites without coordinates SHALL be flagged as "non géolocalisé".

#### Scenario: Unlocated sites flagged

- **WHEN** the audit finds sites with null `x_l93` or `y_l93`
- **THEN** each such site is listed in the report as "non géolocalisé" with its site_id and name

#### Scenario: Datation gap measured

- **WHEN** the audit processes the phases
- **THEN** the report includes the percentage of phases with empty `datation_debut`/`datation_fin` and empty `sous_periode`

### Requirement: Coordinate bounds validation

The audit SHALL verify that every site coordinate lies within the Lambert-93 bounds of the study area (x between 100 000 and 1 200 000, y between 6 000 000 and 7 200 000) and within the geographic scope of the inventory (Alsace, Bade-Wurtemberg, Bâle). Coordinates outside these bounds SHALL be reported as suspicious, never silently dropped.

#### Scenario: Out-of-bounds coordinate

- **WHEN** a site has `x_l93` or `y_l93` outside the Lambert-93 study-area bounds
- **THEN** the report lists the site as "coordonnées hors zone" with the offending values

### Requirement: Source reference cleanup

The audit SHALL detect `source_references` values containing absolute filesystem paths and SHALL rewrite them to relative paths or source labels (e.g. `data/sources/golden_sites.csv`, `RawData/GrosFichiers - Béhague/<file>`). The cleanup SHALL be deterministic, applied on a copy or in place with a backup, and every rewrite SHALL be recorded in the report.

#### Scenario: Absolute path rewritten

- **WHEN** a `source_references` entry contains an absolute path starting with the user home directory
- **THEN** the entry is rewritten to its project-relative form and the change is logged in the report

#### Scenario: Clean reference untouched

- **WHEN** a `source_references` entry is already relative
- **THEN** the entry is left unchanged and not listed as modified

### Requirement: Period normalization reporting

The audit SHALL parse period strings (e.g. "indéterminé, Hallstatt") into structured period lists and SHALL report any period value outside the controlled vocabulary (Hallstatt, La Tène, transition, indéterminé and their sub-periods).

#### Scenario: Unknown period reported

- **WHEN** a period value is not in the controlled vocabulary
- **THEN** the report lists the site, the offending value and the expected vocabulary

### Requirement: Quality report output

The audit SHALL produce two artifacts: a machine-readable JSON report (`data/output/quality_report.json`) with per-check counts and per-site findings, and a human-readable Markdown summary (`data/output/quality_report.md`) with totals, percentages and the list of flagged sites.

#### Scenario: Report generation

- **WHEN** the audit completes
- **THEN** `data/output/quality_report.json` and `data/output/quality_report.md` exist and reflect the current data state

#### Scenario: Re-run idempotence

- **WHEN** the audit is run twice on unchanged data
- **THEN** the second run produces an equivalent report (same counts and findings)

### Requirement: No data fabrication

The audit and its corrections SHALL only remove, rewrite or flag data. The system SHALL NOT invent, impute or guess any missing value (datation, coordinates, period). Every finding that cannot be safely corrected SHALL remain flagged in the report for human review.

#### Scenario: Empty datation not imputed

- **WHEN** a phase has empty `datation_debut` and `datation_fin`
- **THEN** the value stays empty and the phase is counted in the datation-gap finding, never filled with an estimated date