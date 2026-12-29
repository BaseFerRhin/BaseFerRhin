# BaseFerRhin V2 : du PDF au site validé

Cette branche repart du programme Rust d'extraction de la *Carte archéologique de la Gaule 67/1, Le Bas-Rhin*. L'application web et l'ancien pipeline restent sur `main`.

| Étape | Programme | Résultat |
|---|---|---|
| 1. Extraire | `crates/cag-extract` | `data/cag67/` : 1 758 notices, texte brut, ligne et page |
| 2. Rapprocher | `crates/cag-dedup` | `data/dedup/` : paires motivées, regroupements proposés |
| 3. Valider | `data/dedup/validation.html` | `decisions.csv`, rempli par l'archéologue |
| 4. Appliquer | `crates/cag-dedup`, relancé | regroupements et fiches refaits selon les décisions, taux d'erreur mesuré |

Rien n'est supprimé : un regroupement est une liste de fiches, chaque valeur garde l'identifiant de sa source.

**[Consulter les fiches des sites](fiches/README.md)** : une page par commune, une carte et des tableaux, lisibles directement sur GitHub.

[Classeur Excel des sites fusionnés](data/dedup/BaseFerRhin_sites_fusionnes.xlsx), refait par `python3 scripts/exporter_excel.py` (openpyxl requis) après `cag-dedup`.

## Lancer

```bash
cargo test
```

```bash
cargo run --release -p cag-extract -- --from-lines data/cag67/lines.jsonl --out /tmp/cag67
```

```bash
cargo run --release -p cag-dedup
```

- `--from-lines` rejoue l'extraction depuis les lignes brutes, sans le PDF. `--out` doit contenir `index_communes.csv` (le copier depuis `data/cag67/`). Avec le PDF : `--pdf chemin.pdf` (poppler requis), ce qui extrait aussi les images.
- Placer `decisions.csv` dans `data/dedup/` avant de relancer `cag-dedup`. Une décision sur une fiche inconnue arrête le programme.
- `crates/cag-load` (Neo4j, DuckDB) n'est pas compilé par défaut.
- Les scripts Python de `crates/cag-extract` (bibliographie, artefacts, exports) viennent de la V1 et n'ont pas été relancés sur la V2. `dedup_sources.py` est remplacé par `cag-dedup`.

## Lire

- [Autocritique de l'extraction](docs/AUTOCRITIQUE-V2.md)
- [Stratégie de dédoublonnage et de validation](docs/STRATEGIE-DEDOUBLONNAGE.md)
- Article de méthode : [PDF](docs/article/article-methode.pdf), [LaTeX](docs/article/article-methode.tex), [Word](docs/article/article-methode.docx). Le texte se modifie dans [article-methode.md](docs/article/article-methode.md), puis `python3 docs/article/construire.py` refait les trois (pandoc et tectonic requis).
- [Méthode V1](docs/METHODE-CAG-BAS-RHIN.md) et [fiche du CAG 67/1](docs/CAG-BAS-RHIN.md)

L'entretien avec l'archéologue est dans `docs/entretien/`, sur le disque seulement : son en-tête interdit la diffusion sans accord.
