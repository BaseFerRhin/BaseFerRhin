## Why

Le PDF *CAG 67/1 – Le Bas-Rhin* (735 p., 209 Mo) contient le pré-inventaire de ~998 communes et de milliers de sites, mais n'est pas exploitable en machine. Un extracteur Rust rapide, déterministe et sans dépendance Python permet de récupérer **tous** les sites (texte + images) dans un format normalisé. Le change `implement-cag-bas-rhin` (Python, filtré âge du Fer) existe déjà ; celui-ci est un extracteur autonome, exhaustif (toutes périodes) et orienté fidélité de la source.

## What Changes

- Nouveau crate Rust `sub_projet/cag-extract-rs/` (CLI `cag-extract`).
- Lecture du PDF `RawData/GrosFichiers - Béhague/CAG Bas-Rhin.pdf` : texte avec positions (couche texte présente), gestion 2 colonnes, suppression en-têtes/pieds de page (« CAG 67/1 », « Communes 002 à 006 », n° de page).
- Découpage : commune (`001 - Achenheim (603 ha ; alt. de 145 à 190 m)`) puis site/sous-notice (`1* (001) …`, `(001) …`, `6* (007) …`) ; texte d'intro de commune conservé ; communes sans découverte gérées (« Aucune découverte… »).
- Extraction des images (JPEG embarqués) et légendes « Fig. NN - … », rattachées à la commune/site de la page.
- Sorties : `communes.jsonl`, `sites.jsonl`, `figures.jsonl`, dossier `images/`, rapport de qualité.
- Normalisation archéo (skill archaeo-proto-eu) : période (Hallstatt/La Tène/autres), type de site normalisé (OPPIDUM, HABITAT, NECROPOLE, DEPOT, SANCTUAIRE, INDETERMINE), confiance HIGH/MEDIUM/LOW, source (page PDF).

## Capabilities

### New Capabilities
- `cag-rust-extraction`: extraction texte + images du PDF CAG Bas-Rhin en sites structurés et normalisés.

### Modified Capabilities

## Impact

- Nouveau code Rust isolé ; aucune modification du code Python existant.
- Dépendances : `serde`, `serde_json`, `regex`, `clap`, `anyhow` ; outils poppler (`pdftotext`, `pdfimages`, `pdfinfo`). Scripts Python annexes : `pandas`, `pyproj`, `odfpy`, `openpyxl`.
- Sorties consommables ensuite par l'ETL BaseFerRhin et la DuckDB du change `implement-cag-bas-rhin`.
