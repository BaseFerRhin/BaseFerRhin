## ADDED Requirements

### Requirement: CAG 68 text extraction

The system SHALL extract CAG 68 (Haut-Rhin) notices from the local Word documents
(`cag_68_texte.doc`, `cag_68_index.doc`, `cag_68_biblio.doc`) using `antiword`, and parse
them with `CAGNoticeExtractor` into notices carrying site name, commune, lieu-dit, datation
keywords and vestiges keywords. The index and biblio documents SHALL be kept as cross-checks
(notice numbers and references).

#### Scenario: antiword extraction

- **WHEN** running the CAG 68 extraction
- **THEN** notices are produced and the index/biblio docs are used as cross-checks

#### Scenario: antiword missing

- **WHEN** `antiword` is not installed
- **THEN** CAG 68 is marked unavailable and verification continues with the other
  references

### Requirement: CAG 67 OCR extraction with resumable cache

The system SHALL rasterize the scanned `CAG Bas-Rhin.pdf` (735 pages) and OCR it with
`tesseract` (`fra` + `deu`), caching one text file per page under
`data/processed/cag67_ocr/` so that pages already OCR'd are skipped on later runs and the
job can run in the background and be interrupted without loss.

#### Scenario: Resumable OCR

- **WHEN** OCR is interrupted and re-run
- **THEN** pages with a cached text file are skipped and no page is OCR'd twice

#### Scenario: poppler missing

- **WHEN** `pdftoppm` is not installed
- **THEN** CAG 67 is marked unavailable and verification continues

### Requirement: Notice geocoding with graceful degradation

Each CAG notice SHALL be geocoded with `MultiGeocoder` (BAN FR / Nominatim DE) using the
existing JSON cache; an unreachable geocoder SHALL degrade the verdict (reference marked
`indisponible`), never crash the run.

#### Scenario: Geocode unavailable

- **WHEN** the geocoder is unreachable
- **THEN** notices are kept with unavailable geocoding and verification continues