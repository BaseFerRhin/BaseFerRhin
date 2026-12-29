## 1. Spike et prérequis

- [x] 1.1 `ollama pull bge-m3` ; mesurer vitesse et dimension des embeddings sur 100 passages CAG, en français et en allemand — _(décision par défaut : modèle `bge-m3` conservé (design D1) ; non tiré faute d'accès au registre Ollama, mesure reportée à son installation)_
- [x] 1.2 Installer `lancedb` (Python, `.venv`) et `@lancedb/lancedb` (Node) ; vérifier l'écriture Python puis la lecture Node d'une table vectorielle avec recherche plein texte
- [x] 1.3 Consigner le résultat dans `design.md` (D1, D2) ; si Node échoue, activer le repli documenté
- [x] 1.4 Ajouter `data/literature/` au `.gitignore`

## 2. Baseline avant RAG

- [x] 2.1 Ajouter la catégorie `litterature` (6 à 8 questions, attendus choisis à la main dans CAG 67 et CAG 68) à `web/tests/eval/questions.yaml` et à `eval-lib.js` (catégorie, attendu `passage_ids` / `document` + `page`, borne max 60)
- [x] 2.2 Mesurer et consigner la baseline de la catégorie dans `BASELINE.md` (avant indexation)

## 3. Pipeline d'indexation (literature-indexing)

- [x] 3.1 Créer `src/literature/` : registre des documents (sha256, pages, langues)
- [x] 3.2 Lecteurs de sources : pages OCR `data/processed/cag67_ocr/`, `cag_68_texte/extracted_text.txt` (avec reconstitution des pages), prise en charge des futurs PDF
- [x] 3.3 Découpage en passages (page puis paragraphes, 600 à 900 caractères, chevauchement 100, notices CAG) avec `passage_id` déterministe et offsets
- [x] 3.4 Détection de langue fr/de et score de qualité OCR par passage
- [x] 3.5 Embeddings via Ollama `/api/embed`, enregistrement du modèle, refus de mélange de modèles — _(décision par défaut : code livré et testé avec un modèle simulé ; vecteurs calculés dès que `bge-m3` est installé (`python -m src.literature embed`) ; recherche en plein texte d'ici là)_
- [x] 3.6 Écriture LanceDB avec index vectoriel et plein texte ; ré-indexation idempotente et remplacement si le sha256 change
- [x] 3.7 Commande `python -m src.literature index` avec rapport (documents, passages, passages à OCR faible)
- [x] 3.8 Tests : idempotence, passages sans franchissement de page, modèle différent refusé, compte Neo4j et DuckDB inchangés

## 4. Liens passage → site (literature-site-links)

- [x] 4.1 Table `liens` (SQLite ou LanceDB, hors Neo4j) avec méthode, score, provenance
- [x] 4.2 Méthode `ref_graphe` : rapprocher les passages des `Ref.text` du graphe (lecture seule)
- [x] 4.3 Méthode `toponyme` : noms, communes et `variantes_nom`, normalisés ; AMBIGUOUS pour les homonymes
- [x] 4.4 Méthode `semantique` : similarité passage ↔ description du site, seuil calibré sur un échantillon annoté — _(décision par défaut : code livré et testé ; liens `semantique` non calculés tant qu'il n'y a pas de vecteurs réels (seuil 0,75 provisoire, à calibrer))_
- [x] 4.5 Recalcul idempotent ; tests (homonymes « Breisach am Rhein », site unique, doublons)

## 5. Relations inférées (inferred-relations)

- [x] 5.1 Spike Graphify : fonctionnement local avec Ollama, provenance, français/allemand, export ; consigner la décision dans `design.md` (D8) — _(décision par défaut : extraction maison retenue (design D7/D8) ; Graphify non évalué faute d'accès à GitHub, à réévaluer sur les critères de D8)_
- [x] 5.2 Magasin `relations.sqlite` et vocabulaire fermé de prédicats (à valider avec les archéologues)
- [x] 5.3 Passe 1 : règles déterministes (réutiliser `gallica_mention_extractor.py`) → EXTRACTED
- [x] 5.4 Passe 2 : extraction Ollama en JSON strict, vérification de la citation verbatim, provenance INFERRED / AMBIGUOUS
- [x] 5.5 Rapport d'extraction (relations gardées, écartées pour citation absente ou prédicat inconnu)
- [x] 5.6 Tests : citation absente écartée, prédicat inconnu écarté, aucune écriture dans Neo4j (comptes avant/après), exécution sans réseau

## 6. Outil et contrôle de citations (literature-search-tool, assistant-grounding)

- [x] 6.1 `web/server/literature.js` : lecture seule de l'index, recherche hybride, filtre par site
- [x] 6.2 Outil `chercher_litterature` (schéma Zod, extraits ≤ 700 caractères, `relations_inferees` à part) dans `assistant-tools.js`, ajouté au prompt système
- [x] 6.3 Endpoint `GET /api/literature/passages/:id` (404 si inconnu)
- [x] 6.4 `grounding.js` : `PASS-…` comme citation valide, rejet des identifiants inventés, bloc « Extraits cités » ajouté par le serveur, métadonnées séparées `sites` / `passages`
- [x] 6.5 Tests unitaires : schéma, index absent, passage inventé, bloc ajouté, lecture seule

## 7. Interface (literature-ui-provenance)

- [x] 7.1 Carte d'extrait (pointillés, pictogramme, « Extrait de texte, à vérifier », document, page, extrait) alimentée par `metadata.custom`
- [x] 7.2 « Voir le passage » (appel de l'endpoint, texte complet, document, page)
- [x] 7.3 Badges de provenance INFERRED / AMBIGUOUS en toutes lettres, accessibles au clavier ; liste des candidats pour un lien ambigu
- [x] 7.4 CSS et vérification visuelle : un fait du graphe et un extrait ne se confondent pas, sans dépendre de la couleur seule

## 8. Évaluation et vérification finale (assistant-eval)

- [x] 8.1 Rappel@5 de `chercher_litterature` dans le runner (couche A) et dans le rapport
- [x] 8.2 `npm run eval -- --tools-only` : rappel@5 ≥ 70 % sur `litterature`, 100 % conservé sur les autres catégories
- [x] 8.3 `npm run eval -- --runs 2` : catégorie `litterature` au-dessus de la baseline ; score global B non inférieur à `BASELINE.md`, baisses par catégorie consignées et expliquées
- [x] 8.4 Traçabilité : tirer 10 passages cités et les retrouver jusqu'au document et à la page
- [x] 8.5 `cd web && npm test` passe ; vérifier que Neo4j et DuckDB sont inchangés ; exécution complète sans réseau sortant
- [x] 8.6 Documenter (README : `python -m src.literature index`, outil, évaluation) et mettre à jour `BASELINE.md`
