## 1. Backend — agrégations statistiques (lecture seule)

- [ ] 1.1 Étendre `GET /api/stats` (ou ajouter `GET /api/stats/sources`) : richesse en sources par site (distribution du nombre de sources).
- [ ] 1.2 Ajouter `GET /api/stats/quality` : indicateurs de qualité dérivés — % géolocalisé (lat/lon non null), % daté (≥ 1 phase datée), % avec source (≥ 1 source), avec dénombrements.
- [ ] 1.3 Ajouter la répartition par région administrative (depuis `region_admin`/`pays`) si absente de `/api/stats`.

## 2. Front — onglet « Statistiques »

- [ ] 2.1 Ajouter l'onglet « Statistiques » et sa vue dans `web/src/App.tsx` (réutilisation du thème).
- [ ] 2.2 Construire les graphiques de répartition (période, type, pays, région) en SVG léger.
- [ ] 2.3 Construire la frise d'occupation chronologique (Ha C → LT D) à partir des sous-périodes.
- [ ] 2.4 Construire la distribution de richesse en sources par site.
- [ ] 2.5 Construire les indicateurs de qualité (% géolocalisé, % daté, % avec source) avec dénombrements.

## 3. Tests et documentation

- [ ] 3.1 Tester les agrégations (répartitions, richesse en sources, indicateurs de qualité) via une instance isolée.
- [ ] 3.2 Vérifier que DuckDB reste inchangé après le chargement du tableau de bord (non-régression lecture seule).
- [ ] 3.3 Mettre à jour `docs/UI.md` et `README.md` (onglet « Statistiques », routes, formules des indicateurs de qualité).