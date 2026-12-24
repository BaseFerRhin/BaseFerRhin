## 1. Audit qualité des données (`src/quality/`)

- [x] 1.1 Créer la structure du module `src/quality/` (`__init__.py`, `audit.py`, `report.py`, `__main__.py`) avec point d'entrée CLI
- [x] 1.2 Implémenter le chargement des données exportées (`data/output/sites.geojson` + `sites.csv`) avec gestion d'erreur si fichier manquant
- [x] 1.3 Implémenter la détection des valeurs manquantes : coordonnées (`x_l93`/`y_l93`), datation (`datation_debut`/`datation_fin`), `sous_periode`, `description` — signaler les sites « non géolocalisé »
- [x] 1.4 Implémenter la validation des bornes de coordonnées (Lambert-93 x ∈ [100 000, 1 200 000], y ∈ [6 000 000, 7 200 000] + zone d'étude) — signaler « coordonnées hors zone »
- [x] 1.5 Implémenter le nettoyage déterministe des `source_references` (chemins absolus → chemins relatifs / labels de source) avec sauvegarde de l'original et journal des modifications
- [x] 1.6 Implémenter le parsing des périodes et le signalement des valeurs hors vocabulaire contrôlé (Hallstatt, La Tène, transition, indéterminé + sous-périodes)
- [x] 1.7 Implémenter la production des rapports : `data/output/quality_report.json` (machine) et `data/output/quality_report.md` (lisible) — idempotents
- [x] 1.8 Écrire les tests unitaires `tests/test_quality_audit.py` : valeurs manquantes, bornes, nettoyage références, parsing périodes, idempotence, aucune fabrication de donnée
- [x] 1.9 Exécuter l'audit sur les données courantes, appliquer les corrections sûres, puis régénérer `sites.duckdb` via `build_duckdb.py`

## 2. Scaffold application React (`web/`)

- [x] 2.1 Initialiser `web/` avec Vite + React 18 + TypeScript (`package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`)
- [x] 2.2 Ajouter les dépendances : `maplibre-gl`, `react`, `react-dom` (deck.gl/react-map-gl volontairement omis — inutiles à ~500 points)
- [x] 2.3 Créer le serveur Express + DuckDB (`web/server/index.js`) en réutilisant le pattern de `src/keplergl/server/index.js` (endpoints `/api/sites`, `/api/sites/geojson`, `/api/stats`, `/api/phases`, `/api/sources`, `/api/site/:siteId`, lecture seule)
- [x] 2.4 Configurer les scripts npm : `dev` (concurrently server + vite), `build`, `start` (production) — port 3001
- [x] 2.5 Vérifier que `build_duckdb.py` pointe vers la base DuckDB de `web/` (ou documenter le chemin partagé)

## 3. Composants interface React

- [x] 3.1 Créer le thème et les palettes (`web/src/theme.ts` + CSS) : fond `#0f0f1a`, surface `#16182d`, accent bronze `#C47D3B`, police Inter, palettes TypeSite / Période
- [x] 3.2 Implémenter le contexte de filtres (`web/src/state/FiltersContext.tsx`) : période (multi), type (multi), pays (checkbox), mode de coloration (radio)
- [x] 3.3 Implémenter la carte (`web/src/components/SiteMap.tsx`) : MapLibre GL JS + couche GeoJSON native (circle layer), centre 48.25°N/7.7°E zoom 7.5, style CARTO dark-matter sans clé API, coloration selon mode actif, tooltip au survol, clic → panneau détail
- [x] 3.4 Implémenter la barre de filtres (`web/src/components/FiltersSidebar.tsx`) : dropdowns période/type, checklist pays, radio coloration — mise à jour carte + frise + tableau
- [x] 3.5 Implémenter la frise chronologique (`web/src/components/ChronologyStrip.tsx`) : barres horizontales Ha C, Ha D, LT A–LT D, largeurs proportionnelles, couleurs Hallstatt/La Tène, compte par sous-période selon filtres
- [x] 3.6 Implémenter le tableau des sites (`web/src/components/SitesTable.tsx`) : tri, filtre natif, pagination 12 lignes, clic ligne → panneau détail
- [x] 3.7 Implémenter le panneau de détail (`web/src/components/SiteDetailPanel.tsx`) : offcanvas ~380px, tous les champs + phases + sources nettoyées, fetch `/api/site/:siteId`
- [x] 3.8 Assembler la layout principale (`web/src/App.tsx`) : header stats + sidebar filtres + carte + frise + tableau + panneau détail

## 4. Intégration, dépréciation et documentation

- [x] 4.1 Tester le workflow complet : audit → nettoyage → `build_duckdb.py` → `npm run dev` → exploration des 500+ sites
- [x] 4.2 Marquer `src/ui/` (Dash) déprécié (docstring + README) sans le supprimer
- [x] 4.3 Trancher le sort du viewer Kepler.gl standalone `src/keplergl/` (dépréciation ou conservation) et documenter la décision
- [x] 4.4 Mettre à jour `docs/UI.md` : nouvelle stack React, endpoints API, palettes, lancement
- [x] 4.5 Mettre à jour `README.md` : section interface React, commandes `web/`, référence à l'audit qualité
- [x] 4.6 Vérifier `.gitignore` : `web/node_modules/`, `web/dist/`, `data/output/quality_report.*` (selon décision de versionnement)