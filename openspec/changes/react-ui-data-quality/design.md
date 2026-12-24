## Context

Le projet BaseFerRhin expose aujourd'hui **deux** interfaces web hétérogènes :

- `src/ui/` — explorateur complet en **Python Dash** (filtres, carte Plotly Scattermapbox, frise chronologique, tableau, panneau de détail). C'est l'interface principale, mais elle est limitée en interactivité et en maintenabilité.
- `src/keplergl/` — application **React 18 + Vite + Express + DuckDB** qui n'affiche qu'une **carte Kepler.gl** (sans filtres, frise, tableau ni détail), adossée à une API REST lisible (`/api/sites`, `/api/sites/geojson`, `/api/stats`, `/api/site/:id`).

Les données consommées par ces interfaces proviennent du pipeline ETL (`data/output/sites.geojson`, `sites.csv`, `sites.sqlite`, `src/keplergl/data/sites.duckdb`). Un audit rapide révèle des défauts de qualité qui dégradent l'affichage :

- `datation_debut` / `datation_fin` vides pour **100 %** des phases ;
- `sous_periode` vide pour ~66 % des phases ;
- `source_references` contient des **chemins absolus du système de fichiers** (`/Users/.../RawData/...`) au lieu de références lisibles ;
- 3 sites sans coordonnées (`x_l93`/`y_l93` vides) ;
- `sites.csv` est **dénormalisé** (une ligne par phase, 802 lignes ≈ 503 sites) ;
- `data/processed/review_queue.json` recense 7 528 erreurs d'ingestion.

Le demandeur souhaite (1) **refaire l'interface en React** — un explorateur complet remplaçant Dash — et (2) **passer en revue les données** — auditer leur qualité et corriger ce qui l'est de manière sûre.

## Goals / Non-Goals

**Goals:**

- Fournir un explorateur React complet (carte + filtres + frise chronologique + tableau + panneau de détail) remplaçant l'interface Dash.
- Conserver le thème sombre archéologique et les palettes de couleurs TypeSite / Période existantes.
- Consommer les données via une API REST (sites, GeoJSON, stats, détail avec phases + sources).
- Produire un audit qualité des données exportées : détection des valeurs manquantes, incohérences, doublons et coordonnées hors zone, avec un rapport lisible par machine.
- Appliquer les corrections de données **sûres et déterministes** (nettoyage des références de sources, normalisation des périodes, signalement des sites non géolocalisés) sans inventer de donnée absente.

**Non-Goals:**

- Modifier le pipeline ETL en amont (extracteurs, géocodage, déduplication) — hors périmètre de ce changement.
- Combler les datations vides par imputation — seules les corrections sûres sont appliquées ; le reste est signalé.
- Déploiement cloud / conteneurisation — usage local uniquement.
- Réécrire le sous-projet `sub_projet/CAG Bas-Rhin/`.
- Ajouter une authentification ou la persistance des préférences utilisateur.

## Decisions

### D1 : Nouvelle application React dans `web/` (Vite + React 18 + TypeScript)

**Choix** : créer un explorateur React complet dans un répertoire de premier niveau `web/` (Vite + React 18 + TypeScript), distinct du package Python `src/`.

**Alternatives considérées** :
- **Étendre `src/keplergl/` sur place** : réutilise le scaffold mais Kepler.gl est une application cartographique monolithique dont l'UI intégrée entre en conflit avec une mise en page d'explorateur personnalisée (sidebar + frise + tableau + panneau).
- **Garder `src/ui/` (Dash)** : écarté — c'est précisément ce que l'on remplace.

**Rationale** : un explorateur à mise en page riche a besoin d'un contrôle fin du layout que Kepler.gl n'offre pas ; un répertoire `web/` dédié sépare clairement le frontend (Node) du pipeline (Python) tout en réutilisant le pattern API/DuckDB éprouvé de `src/keplergl`.

### D2 : Carte avec MapLibre GL JS (couches GeoJSON natives, remplacement de Kepler.gl)

**Choix** : rendu cartographique avec **MapLibre GL JS** (`maplibre-gl`) pour le fond de carte (style CARTO dark-matter ou tuiles OSM, sans clé API) et des **couches GeoJSON natives** (circle layer) pour les sites, encapsulées dans un composant React mince (`useRef`/`useEffect`).

**Alternatives considérées** :
- **Conserver Kepler.gl** : écarté — son panneau latéral et sa configuration imposent une mise en page figée, incompatible avec sidebar/frire/tableau/panneau de détail.
- **MapLibre + `react-map-gl` + `deck.gl` (ScatterplotLayer)** : écarté — pour ~500 points, deck.gl n'apporte aucun gain de performance et la matrice de versions `react-map-gl` × `deck.gl` × `maplibre-gl` est une source de fragilité ; une seule dépendance carte (`maplibre-gl`) est plus robuste.
- **Leaflet** : écarté — rendu moins moderne et moins adapté aux interactions WebGL souhaitées.

**Rationale** : MapLibre GL JS donne le contrôle React complet du layout avec un rendu WebGL performant pour 500+ points via ses couches GeoJSON natives ; les tuiles libres (CARTO/OSM) évitent toute clé API. `deck.gl`/`react-map-gl` sont volontairement omis (inutiles à cette échelle, fragiles en versions).

### D3 : Accès aux données via API REST Express + DuckDB

**Choix** : l'explorateur consomme une API REST servie par un serveur **Express** adossé à **DuckDB** (fichier `sites.duckdb`), en réutilisant le pattern et les endpoints de `src/keplergl/server/index.js` (`/api/sites`, `/api/sites/geojson`, `/api/stats`, `/api/site/:id`, `/api/phases`, `/api/sources`). La base DuckDB est produite par `scripts/build_duckdb.py` à partir de `data/processed/VALIDATE.json`.

**Alternatives considérées** :
- **Chargement statique de `sites.geojson`** : écarté — impossible de fournir le détail phases + sources ni les statistiques agrégées sans API.
- **Nouvelle API Python (FastAPI)** : écarté — dupliquerait le backend existant et alourdirait la stack.

**Rationale** : réutilise l'infrastructure API/DuckDB déjà en place et testée ; sépare frontend et données ; permet les agrégats (stats) côté serveur.

### D4 : Dépréciation de Dash et du viewer Kepler.gl

**Choix** : `src/ui/` (Dash) est **déprécié** (marqué déprécié, conservé un temps pour compatibilité, suppression ultérieure). Le viewer Kepler.gl autonome `src/keplergl/` est **supplanté** par l'explorateur : son API, son script `build_duckdb.py` et ses palettes sont réutilisés ; le maintien du viewer standalone est une question ouverte (par défaut : dépréciation une fois l'explorateur validé).

**Rationale** : éviter trois interfaces superposées ; centraliser sur un seul explorateur React.

### D5 : Module d'audit qualité dans `src/quality/`

**Choix** : nouveau module Python `src/quality/` (indépendant des validators existants) qui lit les données exportées (`sites.geojson` / `sites.csv` / DuckDB), exécute une battery de contrôles et produit un rapport.

**Contrôles prévus** :
1. Coordonnées manquantes (`x_l93`/`y_l93` null) → signale « non géolocalisé ».
2. Coordonnées hors bornes Lambert-93 / hors zone d'étude → signale.
3. Datation vide (`datation_debut`/`datation_fin`) → mesure le taux.
4. `sous_periode` vide → mesure le taux.
5. `source_references` contenant des chemins absolus → nettoie vers chemins relatifs / labels de source.
6. Doublons / incohérences `site_id` (CSV dénormalisé) → note la dénormalisation, garantit un GeoJSON par site.
7. Périodes sous forme de chaînes « A, B » → parse en structure.
8. Valeurs hors contraintes du modèle Pydantic (surface négative, etc.) → signale.

**Sorties** : rapport JSON machine-lisible + rapport lisible (Markdown/CSV). Corrections sûres appliquées (nettoyage références, parsing périodes) ; le reste est **signalé, jamais inventé**.

**Rationale** : isoler la qualité des validators de domaine existants ; produire un artifact réutilisable (alimente éventuellement un badge « qualité » dans l'UI).

### D6 : Gestion d'état front — React hooks + contexte léger

**Choix** : état local React (hooks) + un contexte léger pour les filtres partagés (carte / frise / tableau). Pas de Redux.

**Rationale** : 500 sites, filtres simples — un store global lourd (Redux, déjà présent via keplergl) est surdimensionné ; les hooks suffisent et gardent le bundle léger.

## Risks / Trade-offs

- **[Tuiles carte sans clé API]** MapLibre avec tuiles OSM/CARTO publiques → limite de rate possible en usage intensif → Mitigation : cache des tuiles + possibilité de basculer vers un style CARTO ; risque faible pour un usage local de recherche.
- **[Datations vides non comblables]** 100 % des `datation_*` vides ne peut pas être inventé → Mitigation : l'audit mesure et signale le taux ; la frise s'appuie sur `periode`/`sous_periode` quand disponibles ; aucune donnée fabriquée.
- **[Chemin absolus dans `source_references`]** le nettoyage modifie les données exportées → Mitigation : correction déterministe (remplacement par chemin relatif / label), sauvegarde de l'original, rapport des modifications.
- **[CSV dénormalisé]** `sites.csv` une ligne par phase peut induire en erreur les consommateurs → Mitigation : l'API et le GeoJSON restent par site ; l'audit documente la dénormalisation.
- **[Suppression Dash/Kepler.gl]** déprécier deux interfaces peut perturber des usages existants → Mitigation : dépréciation progressive (marquage puis suppression après validation), migration documentée.
- **[DuckDB en lecture seule]** le serveur ouvre la base en `READ_ONLY` → les corrections de qualité ne passent pas par DuckDB mais par régénération → Mitigation : `build_duckdb.py` régénère la base après nettoyage des données sources.

## Migration Plan

1. Créer `web/` (Vite + React + TS) avec l'API Express + DuckDB réutilisée.
2. Implémenter carte, filtres, frise, tableau, panneau de détail.
3. Lancer l'audit qualité, appliquer les corrections sûres, régénérer DuckDB.
4. Valider l'explorateur contre les données nettoyées.
5. Déprécier `src/ui/` (Dash) puis, après validation, le viewer `src/keplergl/`.
6. Mettre à jour `docs/UI.md` et `README.md`.

**Rollback** : Dash et Kepler.gl restent présents (dépréciés, pas supprimés) tant que l'explorateur n'est pas validé ; aucune suppression destructive avant validation.

## Open Questions

- Faut-il conserver le viewer Kepler.gl standalone (`src/keplergl/`) en plus de l'explorateur, ou le déprécier définitivement ?
- L'audit qualité doit-il alimenter un badge/panneau « qualité des données » dans l'UI React, ou rester un artifact séparé ?
- Les corrections sûres (nettoyage `source_references`) doivent-elles être appliquées en place sur `data/output/` ou sur une copie versionnée ?