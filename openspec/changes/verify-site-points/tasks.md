# Tasks — vérification croisée des points

## 1. Module `src/verify/` — verdicts et jointures (testables hors ligne)

- [x] 1.1 Créer `src/verify/crosscheck.py` : haversine (m), seuils (500 m / 2 km), verdicts, normalisation nom/commune
- [x] 1.2 Créer `src/verify/arkeogis.py` : lecture des CSV locaux + jointure par nom normalisé (mots entiers) + haversine WGS84
- [x] 1.3 Tests unitaires `tests/test_verify_crosscheck.py` (distances, verdicts, jointure — sans réseau)

## 2. Extraction CAG

- [x] 2.1 Créer `src/verify/cag.py` : CAG 68 via antiword → `CAGNoticeExtractor` ; dégradation gracieuse si antiword absent
- [x] 2.2 OCR CAG 67 : rendu pages (poppler) + tesseract fra+deu, cache `data/processed/cag67_ocr/` reprenable
- [x] 2.3 Géocodage des notices via `MultiGeocoder` (cache JSON, dégradation gracieuse)

## 3. Rapports et CLI

- [x] 3.1 Créer `src/verify/report.py` : `verification_report.{json,md}` déterministes
- [x] 3.2 Créer `src/verify/__main__.py` + alias `--verify` dans `src/quality/__main__.py`
- [x] 3.3 Exécuter la vérification complète sur les données réelles → rapports
      (503 sites : 265 ok, 18 à_vérifier, 10 incohérent, 3 non_géolocalisé, 207 non_recoupé)

## 4. Docs et validation

- [x] 4.1 Mettre à jour `docs/VALIDATION.md` (commandes finales) et `README.md`
- [x] 4.2 pytest complet vert (166 passed)
- [x] 4.3 Valider le changement OpenSpec (status : 4/4 artefacts)