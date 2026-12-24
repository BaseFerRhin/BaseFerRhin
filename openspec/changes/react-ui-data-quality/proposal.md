## Why

L'interface de consultation principale du projet est écrite en Python Dash (`src/ui/`), ce qui limite l'interactivité, la réutilisation de composants et la maintenabilité à long terme. Une application React existe déjà (`src/keplergl`) mais ne fournit qu'une carte, sans filtres, frise chronologique, tableau ni panneau de détail. Parallèlement, les données exportées présentent des défauts de qualité — datation vide (100 % des phases), chemins absolus du système de fichiers dans les références de sources, enregistrements dupliqués à travers les phases, sites non géolocalisés — qui dégradent directement l'affichage. Refaire l'interface en React et passer en revue les données donnera aux chercheurs un outil unique, performant et fiable.

## What Changes

- **Nouvelle interface React complète** (Vite + React + TypeScript) reproduisant l'explorateur Dash dans son intégralité : carte interactive, filtres (période, type, pays, coloration), frise chronologique, tableau triable/filtrable, panneau de détail du site. Réutilisation du thème sombre archéologique et des palettes de couleurs TypeSite / Période.
- **Consommation des données via API** : l'interface React consomme une API REST (sites, GeoJSON, statistiques, détail d'un site avec phases et sources) plutôt que de charger les fichiers directement.
- **Revue des données** : audit des données de sites exportées (GeoJSON / CSV / DuckDB) pour détecter valeurs manquantes, incohérences, doublons et coordonnées hors zone ; production d'un rapport de qualité lisible par machine ; application des corrections sûres (nettoyage des références de sources, normalisation des périodes, signalement des sites non géolocalisés).
- **BREAKING** : l'interface Dash (`src/ui/`, `python -m src.ui`) est remplacée comme explorateur principal ; sa suppression ou sa dépréciation est décidée en phase de conception.

## Capabilities

### New Capabilities

- `react-explorer-ui` : Explorateur React complet — carte interactive, filtres, frise chronologique, tableau, panneau de détail — remplaçant l'interface Dash, avec le même thème et les mêmes palettes.
- `data-quality-audit` : Audit et rapport de la qualité des données de sites exportées (valeurs manquantes, incohérences, doublons, coordonnées) et application des corrections sûres.

### Modified Capabilities

_(aucune — `openspec/specs/` ne contient pas encore de spécifications principales archivées ; les capacités `dash-ui` et autres des changements existants ne sont pas des specs principales.)_

## Impact

- **Code** : nouvelle application React (réutilisation ou remplacement du scaffold `src/keplergl`) ; `src/ui/` (Dash) déprécié ; nouveau module d'audit qualité des données (extension de `src/domain/validators/` ou nouveau `src/quality/`).
- **Données** : nettoyage de `data/output/` (`sites.geojson`, `sites.csv`) et génération d'un rapport de qualité ; régénération DuckDB possible.
- **Dépendances** : React / Vite / TypeScript (déjà présents dans `src/keplergl`) ; aucune nouvelle dépendance Python lourde pour l'audit (`pandas`, `pyproj` déjà disponibles).
- **Documentation** : mise à jour de `docs/UI.md` et de `README.md`.