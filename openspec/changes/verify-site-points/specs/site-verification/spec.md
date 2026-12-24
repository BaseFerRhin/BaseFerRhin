## ADDED Requirements

### Requirement: Verification command

The system SHALL provide a Python module `src/verify/` with a CLI (`python -m src.verify`,
alias `python -m src.quality --verify`) that cross-checks every stored site against local
CAG sources, ArkeoGIS exports and public geocoders, and produces a verification report. The
command SHALL run deterministically and exit with a non-zero code only on fatal errors
(missing DuckDB), not on data findings or unavailable references.

#### Scenario: Verification run

- **WHEN** running `python -m src.verify`
- **THEN** every site in DuckDB receives a verdict and both reports are written

#### Scenario: Unavailable reference

- **WHEN** a public reference (geocoder, ArkeoGIS site) is unreachable
- **THEN** the report marks that reference unavailable and the run completes with a
  partial verdict

### Requirement: Distance-based verdicts

The system SHALL classify each located site by the haversine distance (metres) between the
stored coordinate and the independently geocoded reference: `ok` (< 500 m), `à_vérifier`
(500 m – 2 km), `incohérent` (> 2 km). Sites without stored coordinates SHALL be
`non_géolocalisé`.

#### Scenario: Consistent point

- **WHEN** the reference geocode lies within 500 m of the stored point
- **THEN** the verdict is `ok`

#### Scenario: Homonym mismatch

- **WHEN** the distance exceeds 2 km
- **THEN** the verdict is `incohérent` and the site is listed for human review

### Requirement: No automatic coordinate rewrite

The system SHALL NOT modify stored coordinates automatically; the only allowed deterministic
correction is the L93 ↔ WGS84 reprojection. Every discrepancy SHALL be reported with both
values and the distance, never silently corrected.

#### Scenario: Discrepancy reported only

- **WHEN** a site coordinate disagrees with its reference
- **THEN** the stored value is preserved and the report cites both values

### Requirement: Verification report

The system SHALL write `data/output/verification_report.json` (machine-readable) and
`data/output/verification_report.md` (human-readable) listing per site: verdict, distance in
metres, cited references and unavailable references. The reports SHALL be deterministic for
the same inputs.

#### Scenario: Report written

- **WHEN** verification completes
- **THEN** both report files exist and a second run with identical inputs reproduces them