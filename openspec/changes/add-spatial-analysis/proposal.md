## Why

L'explorateur React permet déjà de **voir** les 503 sites sur la carte, mais pas de **comprendre** leur distribution spatiale. Les chercheurs en archéologie ont besoin d'outils pour analyser les modes d'occupation du territoire : où les sites se clusterisent, le long des cours d'eau, à certaines altitudes, et à quelle distance les uns des autres. Aucune de ces analyses n'existe aujourd'hui — elles se font hors outil, ce qui casse la traçabilité.

## What Changes

- **Couche densité / heatmap** sur la carte MapLibre : visualiser la concentration de sites (par type ou période) sous forme de heatmap superposable aux points existants.
- **Densité par département / région** : comptage et densité de sites par unité administrative (Bas-Rhin, Haut-Rhin, Südbaden, etc.).
- **Analyse altitude & hydrologie** : répartition des sites par tranche d'altitude et proximité des cours d'eau (le Rhin et ses affluents).
- **Analyse de distance / zone de attraction** : distance minimale entre sites, sites voisins d'un site donné.
- Nouvel onglet **« Analyse spatiale »** (ou bascules de couches sur la carte existante), réutilisant le thème et les filtres.

## Capabilities

### New Capabilities

- `spatial-analysis` : analyses spatiales des sites (heatmap/densité, densité par région, altitude & hydrologie, distances/voisinage), adossées à DuckDB en lecture seule et affichées via MapLibre.

### Modified Capabilities

_(aucune — `openspec/specs/` ne contient pas encore de spécifications principales archivées.)_

## Impact

- **Code front** : nouvel onglet/composant (`web/src/components/`), couches MapLibre (heatmap), réutilisation de `FiltersContext`.
- **Code serveur** : nouvelles routes Express d'agrégation spatiale (densité, altitude, distances) sur DuckDB en lecture seule.
- **Données** : lecture de DuckDB (coordonnées WGS84, altitude, type, période). DuckDB inchangé.
- **Dépendances** : aucune dépendance lourde ; heatmap via MapLibre (natif) ou une mini-bibliothèque légère.
- **Documentation** : mise à jour de `docs/UI.md` et `README.md`.