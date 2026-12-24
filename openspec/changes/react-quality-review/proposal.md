## Why

Les rapports `quality_report.*` (audit) et `verification_report.*` (vérification croisée)
existent mais ne sont visibles que dans des fichiers JSON/MD. Un chercheur qui doit
comprendre un problème (coordonnée hors zone, homonymie, référence source) et aider à la
correction n'a pas d'interface : il lui faut, pour chaque question, les **data sources**
qui la soulèvent et les **lignes avant/après** pour visualiser le changement. Par ailleurs
aucune trace persistante n'enregistre les modifications appliquées et les questions ouvertes
— un **audit trail** est nécessaire pour la traçabilité GxP.

## What Changes

- **Générateur de revue unifiée** (`src/quality/review.py`) : combine les findings qualité,
  les rewrites appliqués et les verdicts de vérification en `review_report.json`
  (items de revue avec sources + avant/après) et `audit_trail.json` (modifications +
  questions). CLI : `python -m src.quality --review`.
- **API Express** : endpoints `/api/review` et `/api/audit-trail` lisant ces fichiers.
- **UI React** : nouvelle vue « Qualité & vérification » (bascule d'onglet dans le header)
  listant chaque question avec ses data sources et les lignes avant → après, plus l'audit
  trail des modifications et questions.
- **Aucune réécriture de données** : la revue est en lecture seule ; les corrections restent
  humaines (seul le `--fix` déterministe existant réécrit les références de sources).

## Capabilities

### New Capabilities

- `quality-review-ui` : vue React de revue des questions qualité/vérification avec data
  sources et lignes avant/après.
- `audit-trail` : journal persistant des modifications appliquées et des questions ouvertes.

### Modified Capabilities

_(aucune — `openspec/specs/` ne contient pas de spécifications principales archivées.)_

## Impact

- **Code** : nouveau `src/quality/review.py` ; extension du CLI `src/quality` ; nouveaux
  endpoints Express ; nouveau composant React + bascule de vue.
- **Données** : nouveaux `data/output/review_report.json` et `audit_trail.json`
  (versionnés comme `quality_report.*` / `verification_report.*`).
- **Dépendances** : aucune (lecture JSON + DuckDB existants).
- **Documentation** : `docs/UI.md`, `README.md`.