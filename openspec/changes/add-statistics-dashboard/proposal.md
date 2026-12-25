## Why

L'endpoint `/api/stats` renvoie déjà des comptes agrégés (total, par type / période / pays), mais **rien ne les visualise**. Les chercheurs et gestionnaires n'ont pas de vue d'ensemble immédiate de la base : répartition chronologique, couverture spatiale, richesse en sources, et surtout **indicateurs de qualité** (part de sites géolocalisés, datés, avec source). Sans tableau de bord, il faut lire les rapports JSON à la main.

## What Changes

- **Nouvel onglet « Statistiques »** dans l'explorateur React : un tableau de bord avec graphiques.
- **Répartition par période / type / pays / région** : graphiques en barres ou secteurs.
- **Frise d'occupation** : occupation chronologique (Ha C → LT D) déjà modélisée par les sous-périodes.
- **Richesse en sources** : nombre de sources par site, distribution.
- **Indicateurs de qualité** : % de sites géolocalisés, % datés, % avec au moins une source, % avec coordonnées dans la zone du Rhin.
- Graphiques légers (SVG maison ou mini-bibliothèque), dans le thème sombre existant.

## Capabilities

### New Capabilities

- `statistics-dashboard` : tableau de bord statistique (répartitions, frise d'occupation, richesse en sources, indicateurs de qualité) adossé à DuckDB en lecture seule.

### Modified Capabilities

_(aucune — `openspec/specs/` ne contient pas encore de spécifications principales archivées.)_

## Impact

- **Code front** : nouvel onglet/composant (`web/src/components/`), graphiques légers, réutilisation du thème.
- **Code serveur** : enrichissement de `/api/stats` ou nouvelles routes d'agrégation (richesse en sources, indicateurs de qualité) sur DuckDB en lecture seule.
- **Données** : lecture de DuckDB (sites, phases, sources). DuckDB inchangé.
- **Dépendances** : aucune dépendance lourde ; graphiques en SVG maison ou mini-bibliothèque légère.
- **Documentation** : mise à jour de `docs/UI.md` et `README.md`.