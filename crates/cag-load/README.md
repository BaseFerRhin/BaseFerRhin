# cag-load — Neo4j et DuckDB depuis les sorties de `cag-extract`

Deux binaires Rust qui lisent `sub_projet/cag-extract-rs/out/` (voir `docs/METHODE-CAG-BAS-RHIN.md`).

```bash
cd sub_projet/cag-load-rs
cargo build --release                         # cag-neo4j (rapide)
cargo build --release --features duckdb       # + cag-duckdb (compilation de DuckDB : ~1-15 min)

# Neo4j dédié (data/neo4j, HTTP 7476, mot de passe data/neo4j/password.txt) — idempotent
./target/release/cag-neo4j [--scope iron|all] [--reset]

# DuckDB lu par le site React (src/keplergl/data/sites.duckdb) — sauvegarde puis fusion avec l'ancienne base
./target/release/cag-duckdb [--scope iron|all] [--no-merge] [--db chemin.duckdb]
```

Portée par défaut `iron` : les 311 paragraphes qui mentionnent l'âge du Fer (comme l'application). `all` : 1 758 sites.

## Neo4j (étiquette `source = 'CAG67'`)
`Site` (même schéma que le site React + `type_cag`, dates, `statut_doublon`, `altitude_m`, `raw_text`, `metadata_json`) · `Phase` · `Source` · `Commune` · `Artefact` (`CATEGORIE/terme`, `HAS_ARTEFACT {n}`) · `IndexTerm` (`MENTIONS` → Site, `MENTIONS_COMMUNE` → Commune) · `Bibliography` (`CITES` avec pages) · `Figure` (`ILLUSTRATES`) · `ExternalRecord` (`MATCHES`, doublons) · `Period`, `Nature`, `Confidence` (métadonnées).

## DuckDB
Tables de l'application (`sites`, `phases`, `sources`, `raw_records`, vues `sites_with_phases`, `sites_geojson`) : lignes de l'ancienne base conservées + sites `CAG67-…`. Tables ajoutées : `cag_sites` (1 758), `cag_communes`, `cag_artefacts`, `cag_index`, `cag_bibliography`, `cag_citations`, `cag_figures`, `cag_matches`.
Ancienne base sauvegardée dans `sites.duckdb.before-cag67` (retour arrière : la recopier sur `sites.duckdb`). Redémarrer `web/server` après reconstruction.

Règles : aucune date ni altitude inventée ; `altitude_m` de `sites` n'est renseignée que pour les points précis (lieu-dit apparié), l'altitude du centre de commune est dans `cag_sites.altitude_m` avec son origine ; `precision_loc` = `centroïde` / `exact` / `approximatif`.
