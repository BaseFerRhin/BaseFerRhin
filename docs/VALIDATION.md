# Stratégie de validation et de vérification des points

Objectif : pour chacun des **503 sites** de `sites.duckdb`, produire un **verdict de
vérification croisée** — `ok` / `à_vérifier` / `incohérent` / `non_géolocalisé` — en
triangulant plusieurs références indépendantes, **sans jamais inventer de donnée**
(seules les réécritures déterministes sont autorisées ; tout écart part en revue humaine).

## Principes

1. **Aucune correction aveugle** : la base stockée reste la référence ; chaque référence
   externe ne sert qu'à confirmer ou signaler.
2. **Traçabilité** : chaque verdict cite ses références (notice CAG, ligne ArkeoGIS,
   géocodeur, distance en mètres).
3. **Dégradation gracieuse** : une référence injoignable (CDN, gateway) ne bloque pas
   les autres — le rapport marque la référence `indisponible`.

## Les quatre références

| # | Référence | Où | Rôle |
|---|---|---|---|
| R1 | Point stocké (DuckDB / CSV, L93 + WGS84) | local | la donnée à vérifier |
| R2 | **CAG 67** `CAG Bas-Rhin.pdf` (735 pages scannées) et **CAG 68** `cag_68_{texte,index,biblio}.doc` | local | vérité terrain textuelle : nom, commune, lieu-dit, datation, vestiges |
| R3 | **Géocodeurs publics** : BAN (FR), Nominatim (DE), GeoAdmin (CH) | en ligne | re-géocodage indépendant commune + lieu-dit |
| R4 | **ArkeoGIS** : exports CSV locaux (`20250806_ADAB2011_ArkeoGis.csv`, `20250806_LoupBernard_ArkeoGis.csv`) + site web | local + en ligne | coordonnées et attributs côté allemand ; fiches publiques |

Compléments publics inaccessibles d'ici (review humaine sur poste connecté) :
**BDM Patrimoine** (patrimoine.culture.gouv.fr) et **PORQUEO** (porqueo.org).

**ArkeOpen** (arkeopen.org, données ouvertes ArkeoGIS au format CSV interopérable) est
intégré comme source de vérification (`src/verify/arkeopen.py`). Activation : dépose un
export CSV dans `RawData/GrosFichiers - Béhague/arkeopen.csv`, ou définis `ARKEOPEN_CSV`
(chemin ou URL). Absent/injoignable → la source est marquée indisponible, la vérification
continue.

**geo.api.gouv.fr** (communes ouvertes, centroïde WGS84) est intégré comme miroir
géographique (`src/verify/geo_api.py`, cache `data/processed/geo_api_cache.json`) : il
confirme que la commune existe et que la coordonnée stockée est cohérente avec le
centroïde communal. Injoignable → source marquée indisponible, la vérification continue.

## Phases

### P1 — Garde-fou interne (existant, réexécuté)
- `python -m src.quality` : audit (bornes, bbox zone d'étude, références, périodes).
- `src/domain/validators/` : `validate_coordinates` (bbox Rhin supérieur) +
  `validate_chronology` (cohérence période/sous-période).
- Sortie : liste des anomalies internes connues (3 non géolocalisés, 1 site corrompu…).

### P2 — Recoupement CAG local (vérité terrain)
- **CAG 68 (Haut-Rhin)** : `antiword cag_68_texte.doc` → `CAGNoticeExtractor` →
  notices (site, commune, lieu-dit, datation, vestiges, réf. biblio). L'`index` et la
  `biblio` servent de contrôle croisé (numéros de notices, références).
- **CAG 67 (Bas-Rhin)** : OCR `tesseract` (packs `fra` + `deu`) des 735 pages
  (terminé, cache `data/processed/cag67_ocr/`) → parseur dédié `extract_cag67_notices`
  (en-têtes de commune `NNN - NOM`, paragraphes `N* (NNN)`, lieu-dits, nettoyage OCR :
  coupures de mots, numéros de page, section « Index des communes » exclue).
  Appariement par commune (les sites stockés portent le nom de la commune) ; chaque
  notice porte des métadonnées (`src/verify/metadata.py`).
- Pour chaque notice : géocoder `commune + lieu-dit` via R3 (MultiGeocoder, cache JSON)
  et calculer la **distance au point stocké** (L93).
- Verdict par site :
  - `ok` : distance < 500 m ;
  - `à_vérifier` : 500 m – 2 km ;
  - `incohérent` : > 2 km ;
  - `non_géolocalisé` : notice sans coordonnées exploitables.

### P3 — Recoupement bases publiques
- **BAN / geo.api.gouv.fr** (joignables) : re-géocodage indépendant de la commune ;
  contrôle du code INSEE ; la réponse BAN fournit déjà `x`/`y` L93 du centroide.
- **ArkeoGIS CSV locaux** : jointure par `SITE_NAME` / commune normalisés ; comparaison
  des coordonnées (reprojection EPSG:4326 → L93) et des périodes/types
  (`STARTING/ENDING_PERIOD`, `CARAC_LVL1`).
- **ArkeoGIS site web** (derrière une gateway, bloqué d'ici) et **BDM / PORQUEO**
  (inaccessibles d'ici) : checklist de recherches (URL par site) à exécuter sur un
  poste connecté — ou via un proxy autorisé plus tard.

### P4 — Rapport de vérification
- CLI : `python -m src.verify` (alias `python -m src.quality --verify`) →
  `data/output/verification_report.{json,md}` :
  par site : verdict, distance (m), références citées, références indisponibles.
- Verdicts : `ok` / `à_vérifier` / `incohérent` / `non_géolocalisé` / `non_recoupé`
  (aucune référence exploitable).
- Corrections déterministes autorisées : reprojection L93 ↔ WGS84 uniquement.
  Tout écart de coordonnée = **signalement**, pas de réécriture automatique.

### P5 — Échantillonnage visuel
- Échantillon stratifié ~10 % (par commune et par période) vérifié **à l'œil** sur la
  carte React (fond OSM/CARTO) ; capture d'écran par site douteux dans
  `docs/images/verify/`.

## Seuils (calibrage archéologique)

| Seuil | Valeur | Justification |
|---|---|---|
| `ok` | < 500 m | précision locative « exacte » attendue d'un lieu-dit |
| `à_vérifier` | 500 m – 2 km | homonymies de lieux-dits, centroides communaux |
| `incohérent` | > 2 km | homonymie communale vraie ou erreur de géocodage |

## Ce qui tourne ici vs sur ton poste

| Étape | Ici (sandbox) | Ton poste (Chrome) |
|---|---|---|
| P1 audit interne | ✓ | — |
| P2 CAG 68 antiword | ✓ | — |
| P2 CAG 67 OCR 735 p. | ✓ (fond, lent) | — |
| P3 BAN / geo.api.gouv.fr | ✓ | — |
| P3 ArkeoGIS CSV locaux | ✓ | — |
| P3 ArkeoGIS web / BDM / PORQUEO | ✗ (gateway/bloqué) | ✓ (checklist) |
| P5 échantillonnage visuel | partiel | ✓ |