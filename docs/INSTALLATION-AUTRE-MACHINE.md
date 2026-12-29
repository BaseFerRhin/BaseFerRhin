# Remettre le projet en marche sur une autre machine (après le zip « nettoyé »)

Le dossier a été allégé (5,3 Go → ~0,9 Go) : les environnements régénérables ont été supprimés
(`web/node_modules`, `src/keplergl/node_modules`, `.venv`, `sub_projet/CAG Bas-Rhin/.venv`, dossiers `target/` Rust, `dist/`, caches).

## Prérequis (macOS)
```bash
brew install node poppler rustup-init neo4j python@3.12   # puis : rustup-init
```

## Reconstruire
```bash
cd BaseFerRhin
# Python (scripts d'extraction et pipeline)
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt pandas pyproj openpyxl odfpy

# Site React + API
cd web && npm install && cd ..
npm --prefix web run dev           # API 3001, site 5177

# Extracteur et chargeurs Rust
cd sub_projet/cag-extract-rs && cargo build --release && cd ../..
cd sub_projet/cag-load-rs && cargo build --release --features duckdb && cd ../..   # DuckDB : plusieurs minutes
```

## Données
- Sorties de l'extraction du CAG : `sub_projet/cag-extract-rs/out/` (conservées). Pour les régénérer : voir `docs/transcripts/JOURNAL-PROJET-CAG.md` §3.
- Base du site : `src/keplergl/data/sites.duckdb` (conservée ; sauvegarde `sites.duckdb.before-cag67`).
- **Neo4j** : l'instance dédiée est dans `data/neo4j` (ports 7476 / 7689). Ne pas copier `data/neo4j/data` pendant que Neo4j tourne ; sur la nouvelle machine, la recharger avec `python -m src.graph load` puis `sub_projet/cag-load-rs/target/release/cag-neo4j`.
- `sub_projet/` est ignoré par git (`.gitignore` ligne `sub_projet/`) : les crates Rust ne sont pas versionnés, le zip est leur seule copie.
