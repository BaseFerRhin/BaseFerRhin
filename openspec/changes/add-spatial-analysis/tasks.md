## 1. Backend — agrégations spatiales (lecture seule)

- [x] 1.1 Ajouter `GET /api/spatial/density?group=region|periode|type` : comptage de sites par département/région (depuis `region_admin`/`pays`), trié par densité décroissante.
- [x] 1.2 Ajouter `GET /api/spatial/altitude` : répartition des sites par tranche d'altitude, avec signalement des sites sans altitude.
- [x] 1.3 Ajouter `GET /api/spatial/hydro` : distance de chaque site au Rhin (proxy documenté), sans inventer de donnée absente.
- [x] 1.4 Ajouter `GET /api/spatial/neighbors?site_id=&n=` : N sites les plus proches + distance (Lambert-93 ou haversine).

## 2. Front — onglet « Analyse spatiale »

- [x] 2.1 Ajouter l'onglet « Analyse spatiale » et sa vue dans `web/src/App.tsx` (réutilisation du thème).
- [x] 2.2 Ajouter la couche heatmap MapLibre superposable aux points (rayon/intensité ajustables, légende).
- [x] 2.3 Construire les cartes/indicateurs : densité par région, répartition par altitude, proxy hydrologique.
- [x] 2.4 Brancher l'analyse de voisinage (sélection d'un site → N plus proches) sur `/api/spatial/neighbors`.
- [x] 2.5 Réutiliser `FiltersContext` pour croiser densité et filtres actifs (période/type/pays).

## 3. Tests et documentation

- [x] 3.1 Tester les agrégations spatiales (densité par région, altitude, voisinage) via une instance isolée.
- [x] 3.2 Vérifier que DuckDB reste inchangé après les analyses (non-régression lecture seule).
- [x] 3.3 Mettre à jour `docs/UI.md` et `README.md` (onglet « Analyse spatiale », routes, limites du proxy hydrologique).
