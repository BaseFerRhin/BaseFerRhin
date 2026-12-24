# Design — revue qualité/vérification + audit trail (React)

## Contexte

Deux rapports JSON coexistent : `quality_report.json` (findings + rewrites) et
`verification_report.json` (verdicts + références). L'UI React doit exposer une vue de
revue où chaque question porte ses **data sources** et les **lignes avant/après**, plus un
**audit trail** des modifications et questions.

## Decisions

### D1 — Générateur unifié côté Python

`src/quality/review.py` : `build_review(quality, verification) -> dict` produit :

- `items` : questions de revue (un par problème), chacune avec :
  - `site_id`, `nom_site`, `commune`, `category` (coordonnées / géolocalisation /
    référence / attribut), `question` (message lisible),
  - `sources` : [{kind, label, distance_m}] (références de vérification ou fichier source),
  - `before` : valeur stockée actuelle (coordonnée ou ancien chemin),
  - `after` : valeur après correction si déterministe, sinon `null` (correction humaine),
  - `status` : `open` (à corriger) ou `resolved` (correction appliquée),
  - `distance_m`.
- `modifications` : audit trail des rewrites appliqués (before=old, after=new, resolved).
- `questions` : les items `open`.

CLI : `python -m src.quality --review` écrit `review_report.json` + `audit_trail.json`.

### D2 — API Express

`/api/review` → `review_report.json` ; `/api/audit-trail` → `audit_trail.json`. Lecture
seule ; 404 si fichier absent (l'app affiche un message).

### D3 — UI React

Bascule d'onglet dans le header : « Explorateur » | « Qualité & vérification ». La vue
revue affiche :
- résumé (comptes par verdict / catégorie),
- cartes de questions : site, question, sources, ligne `before → after`,
- section audit trail : modifications + questions.

Aucun appel réseau pour les rapports ; tout vient de l'API Express.

### D4 — Lecture seule + correction auditable

La revue ne mute jamais la base en direct : une écriture DuckDB est bloquée tant que le
serveur détient sa connexion (verrou fichier). Le bouton « Corriger » enregistre donc une
**correction auditable** via `POST /api/correction` dans `corrections.json` + appended
`audit_trail.json` (statut « proposée », avec `before` capturé depuis DuckDB et `after`).
Appliquer les corrections à la base reste une étape déterministe séparée ; seul le `--fix`
existant réécrit les références de sources.

## Risques / trade-offs

- Les rapports doivent exister ; si absents, l'API renvoie 404 et l'UI le signale.
- Les items « avant/après » pour les coordonnées n'ont pas de `after` déterministe →
  `null` + statut `open` (c'est voulu : la correction est humaine).