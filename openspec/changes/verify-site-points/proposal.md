## Why

L'inventaire de 503 points (`src/keplergl/data/sites.duckdb`) n'a jamais été recoupé avec
des références externes : l'audit `src/quality` ne vérifie que la cohérence interne (bornes
de coordonnées, valeurs manquantes, références de sources). Des erreurs de géocodage
(homonymies de lieux-dits, centroides communaux) ou des écarts de coordonnées restent
invisibles sans triangulation. Le projet dispose de deux familles de références
indépendantes : les sources CAG locales (`RawData/GrosFichiers - Béhague/CAG Bas-Rhin.pdf`,
735 pages scannées, et `cag_68_{texte,index,biblio}.doc`) et les bases publiques (géocodeurs
BAN / Nominatim / GeoAdmin, exports ArkeoGIS, sites ArkeoGIS / BDM / PORQUEO). Sans stratégie
de vérification, la confiance des chercheurs dans les coordonnées n'est pas étayée.

## What Changes

- **Nouveau module `src/verify/`** : verdict de vérification croisée par site
  (`ok` / `à_vérifier` / `incohérent` / `non_géolocalisé`), distance en mètres, références
  citées — sans jamais inventer ni réécrire de coordonnée (seule la reprojection
  déterministe L93 ↔ WGS84 est autorisée).
- **Extraction CAG** : CAG 68 via `antiword` (texte / index / biblio) et CAG 67 via OCR
  `tesseract` (735 pages, cache page-par-page, exécution reprenable), réutilisant
  `CAGNoticeExtractor`.
- **Recoupement ArkeoGIS** : jointure des exports CSV locaux (ADAB-2011, Bernard) par nom /
  commune normalisés, reprojection EPSG:4326 → L93, comparaison coordonnées et périodes.
- **Recoupement géocodeurs publics** : re-géocodage indépendant des communes via
  `MultiGeocoder` (BAN FR / Nominatim DE / GeoAdmin CH), dégradation gracieuse si
  injoignable.
- **Rapports** : `data/output/verification_report.{json,md}` + CLI `python -m src.verify`
  (alias `python -m src.quality --verify`).
- **Checklist de revue humaine** : ArkeoGIS web (gateway), BDM Patrimoine et PORQUEO
  inaccessibles depuis la sandbox → liste d'URL de recherche par site pour poste connecté.

## Capabilities

### New Capabilities

- `site-verification` : verdicts de vérification croisée par site, seuils de distance,
  rapports JSON/MD, CLI.
- `cag-ocr-extraction` : extraction des notices CAG depuis les sources locales (.doc via
  antiword, PDF scanné via OCR tesseract avec cache reprenable).

### Modified Capabilities

_(aucune — `openspec/specs/` ne contient pas encore de spécifications principales
archivées ; les capacités des changements existants ne sont pas des specs principales.)_

## Impact

- **Code** : nouveau `src/verify/` ; alias `--verify` sur le CLI `src/quality` ;
  réutilisation de `CAGNoticeExtractor`, `MultiGeocoder`, `src/domain/validators/`.
- **Données** : nouveaux rapports `data/output/verification_report.*` (versionnés comme
  `quality_report.*`) ; caches OCR et géocodage sous `data/` ; **aucune coordonnée stockée
  réécrite**.
- **Dépendances** : aucun package Python lourd ajouté (`antiword` et `tesseract` sont des
  outils système déjà documentés au README ; `pyproj` déjà présent).
- **Documentation** : `docs/VALIDATION.md` (déjà rédigé), `README.md`.