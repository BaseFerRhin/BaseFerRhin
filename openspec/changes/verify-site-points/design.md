# Design — vérification croisée des points

## Contexte

`src/quality` audite la cohérence interne (bornes, valeurs manquantes, références). La
vérification demandée est un recoupement **externe** : chaque point stocké est comparé à
des références indépendantes (sources CAG locales, géocodeurs publics, exports ArkeoGIS).
La stratégie détaillée est rédigée dans `docs/VALIDATION.md` ; ce design en traduit les
décisions techniques.

## Decisions

### D1 — Verdicts et seuils

| Verdict | Condition | Justification |
|---|---|---|
| `ok` | distance < 500 m | lieu-dit « exact » attendu |
| `à_vérifier` | 500 m – 2 km | homonymies de lieux-dits, centroides communaux |
| `incohérent` | > 2 km | homonymie communale vraie ou erreur de géocodage |
| `non_géolocalisé` | coordonnée stockée absente | état connu (3 sites) |

Les distances sont calculées en mètres dans le plan L93 (différence euclidienne suffisante
à cette échelle régionale) ou en haversine WGS84 — décision : **haversine WGS84**, plus
fiable indépendamment de la projection.

### D2 — Découpage du module

```
src/verify/
├── __init__.py
├── crosscheck.py   # fonctions pures : haversine, seuils, verdicts, normalisation
├── arkeogis.py     # lecture + jointure des CSV locaux (4326 → L93 via pyproj)
├── cag.py          # CAG 68 antiword, CAG 67 OCR (cache reprenable), notices
├── report.py       # sérialisation verification_report.{json,md}
└── __main__.py     # CLI ; alias --verify dans src/quality/__main__.py
```

`crosscheck.py` ne fait **aucun appel réseau** : tout est testable hors ligne avec des
fixtures (exigence tests).

### D3 — OCR CAG 67 (735 pages scannées, 219 Mo)

- Rendu des pages via **poppler** (`pdftoppm`) en PNG 300 dpi, puis `tesseract -l fra+deu`.
- Cache : un fichier texte par page sous `data/processed/cag67_ocr/page_<n>.txt`.
- **Reprenable** : les pages déjà OCRisées sont sautées ; le job peut tourner en
  arrière-plan et être interrompu/repris sans perte.
- Si `pdftoppm` est absent de l'environnement : le job OCR marque la référence
  `indisponible` et la vérification continue sans CAG 67 (dégradation gracieuse).

### D4 — Géocodage des notices et des communes

- Réutilisation de `MultiGeocoder` (BAN FR / Nominatim DE / GeoAdmin CH) avec le cache JSON
  existant ; backoff sur rate-limit.
- Une référence injoignable ne bloque jamais : verdict partiel + mention `indisponible`.

### D5 — Jointure ArkeoGIS

- Clé de jointure : normalisation (minuscules, sans accents, ponctuation retirée) de
  `SITE_NAME` ↔ `nom_site` par **recouvrement de mots entiers** (pas de sous-chaîne
  brute — évite les faux positifs homonymes type « friesen »→« friesenheim »),
  secondairement `MAIN_CITY_NAME` ↔ `commune`.
- Coordonnées CSV en EPSG:4326 → distance **haversine WGS84** au point stocké
  (équivalente à une comparaison L93 à cette échelle régionale, sans projection).
- Comparaison secondaire des périodes (`STARTING/ENDING_PERIOD`) et types (`CARAC_LVL1`).

### D6 — Rapports

- `verification_report.json` (machine) + `verification_report.md` (lecture), déterministes
  pour les mêmes entrées, versionnés dans git comme `quality_report.*`.
- Le rapport cite par site : verdict, distance (m), références citées (notice CAG, ligne
  ArkeoGIS, géocodeur), références indisponibles.

### D7 — Aucune réécriture automatique

Seule correction déterministe autorisée : reprojection L93 ↔ WGS84. Tout écart de
coordonnée ou d'attribut = **signalement** pour revue humaine, jamais de réécriture.

## Risques / trade-offs

- OCR lent (735 pages) → cache + arrière-plan + reprise ; CAG 67 optionnel (dégradation).
- Rate limits BAN/Nominatim → cache + backoff + échantillonnage possible.
- ArkeoGIS web derrière gateway, BDM/PORQUEO bloqués → checklist humaine documentée.