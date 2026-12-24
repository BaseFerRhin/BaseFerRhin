# Tasks — revue qualité/vérification + audit trail (React)

## 1. Générateur unifié (Python)

- [x] 1.1 Créer `src/quality/review.py` : `build_review(quality, verification)` → items (sources + avant/après) + modifications + questions
- [x] 1.2 Brancher `--review` dans `src/quality/__main__.py` → écrit `review_report.json` + `audit_trail.json`
- [x] 1.3 Tests `tests/test_quality_review.py` (items avant/après, statut open/resolved, déterminisme)

## 2. API Express

- [x] 2.1 Endpoints `/api/review` et `/api/audit-trail` (lecture JSON, 404 si absent)

## 3. UI React

- [x] 3.1 Types TS (`ReviewItem`, `AuditTrail`) + fetch des deux endpoints
- [x] 3.2 Composant `QualityReview.tsx` : résumé + cartes de questions (sources, avant → après) + audit trail
- [x] 3.3 Bascule d'onglet « Explorateur / Qualité & vérification » dans le header
- [x] 3.4 CSS de la vue revue
- [x] 3.5 Bouton « Corriger » + formulaire (coordonnées / valeur) + statut « proposée »
- [x] 3.6 `POST /api/correction` : enregistre `corrections.json` + appended audit trail (sans muter DuckDB)

## 4. Docs et validation

- [x] 4.1 Mettre à jour `docs/UI.md` et `README.md`
- [x] 4.2 pytest complet vert + `tsc --noEmit` + build
- [x] 4.3 Test navigateur (Chrome) de la vue revue
- [x] 4.4 Valider le changement OpenSpec (status : 4/4)