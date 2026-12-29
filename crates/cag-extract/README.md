# cag-extract

Extracteur Rust du PDF *CAG 67/1 – Le Bas-Rhin* : communes, sites (texte), images et légendes.

Prérequis : Rust, poppler (`pdftotext`, `pdfimages`, `pdfinfo`).

```bash
cargo build --release
./target/release/cag-extract --pdf "../../RawData/GrosFichiers - Béhague/CAG Bas-Rhin.pdf" --out out
# options : --first N --last N --no-images
```

Sorties (`out/`) : `communes.jsonl`, `sites.jsonl`, `figures.jsonl`, `images/`, `report.json`.

Notes sur le format source :
- l'identifiant de site est `67-<commune>-<rang>` (rang dans la commune) ; `index_star` = `N*` et `code` = `(NNN)` sont conservés tels quels (non séquentiels) ;
- aucune coordonnée n'est produite (`has_coordinates=false`) ;
- titres de commune déformés (102, 175, 533, 551) : reconnus grâce à `out/index_communes.csv` (lancer `python3 index_extract.py out` avant `cag-extract`).

Enrichissement et exports (Python) : `enrich_sites.py` (bibliographie, artefacts, dates), `dedup_sources.py`, `export_arkeogis.py`, `export_tables.py` — voir `docs/METHODE-CAG-BAS-RHIN.md`.
