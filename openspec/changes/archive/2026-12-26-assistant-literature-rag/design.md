## Context

Corpus disponible localement :
- `RawData/GrosFichiers - Béhague/CAG Bas-Rhin.pdf` (220 Mo, ~735 pages), déjà OCRisé page par page dans `data/processed/cag67_ocr/page_NNNN.txt` (4,7 Mo) ;
- `data/analysis/cag_68_texte/extracted_text.txt` (1,3 Mo, CAG 68) ;
- OCR Tesseract (`src/infrastructure/extractors/tesseract_ocr.py`, langues `fra+deu`) et mentions Gallica (`gallica_mention_extractor.py`, heuristique commune + type).
Le graphe Neo4j porte déjà `Ref.text` (notice CAG par site) : une partie de la littérature est donc déjà rattachée à des sites de façon déterministe. Le pipeline Python (≥ 3.11, `.venv`) écrit les données ; l'assistant (Node, `web/server`) ne fait que lire. L'assistant tourne sur Ollama (llama3.2:3b en test) ; les données ne doivent pas quitter la machine. Disque libre : ~34 Go.

Volume attendu : quelques milliers de pages, soit 5 000 à 15 000 passages. C'est petit : la simplicité d'exploitation prime sur le passage à l'échelle.

## Goals / Non-Goals

**Goals:** recherche de passages pertinents en français et en allemand ; traçabilité de chaque passage jusqu'au document et à la page ; séparation étanche entre faits du graphe et contenu extrait ; tout en local.
**Non-Goals:** validation automatique des relations inférées ; changement du modèle de chat ; écriture dans Neo4j de référence ou DuckDB.

## Decisions

### D1. Modèle d'embedding : `bge-m3` via Ollama
Multilingue (dont français et allemand), 1024 dimensions, contexte long, disponible dans Ollama (`ollama pull bge-m3`, ~1,2 Go), donc aucune dépendance externe ni service de plus. Les vecteurs sont calculés par l'API `/api/embed` locale.
*Alternatives :* `nomic-embed-text` (surtout anglais, plus faible sur l'allemand) ; `multilingual-e5` (bon, mais absent d'Ollama par défaut, nécessiterait un runtime Python supplémentaire) ; embeddings d'un modèle de chat (qualité et coût moindres).
Le nom et la version du modèle sont stockés avec chaque lot de vecteurs ; changer de modèle impose une ré-indexation complète (détectée par un champ `embedding_model`).

### D2. Stockage vectoriel : LanceDB (recommandé)
| Critère | pgvector | LanceDB | Chroma |
|---|---|---|---|
| Déploiement | serveur PostgreSQL à installer, démarrer, sauvegarder (`psql` est présent, pas de serveur) | bibliothèque embarquée, fichiers sous `data/literature/` | embarqué en Python ; client Node qui exige un serveur Chroma |
| Accès Python + Node | oui (deux pilotes) | oui (`lancedb` Python, `@lancedb/lancedb` Node) | Python natif, Node via serveur HTTP |
| Plein texte + vecteur | oui (tsvector, mal adapté au français/allemand sans configuration) | recherche plein texte intégrée, hybride | plein texte limité |
| Opérations | un service de plus à surveiller | aucune | un service de plus si utilisé depuis Node |
| Filtres par métadonnées | SQL complet | filtres SQL sur colonnes | filtres simples |
| Adéquation volume | surdimensionné | adapté | adapté |
**Recommandation : LanceDB.** Embarqué, sans processus supplémentaire, utilisable par le pipeline Python (écriture) et par `web/server` (lecture seule), avec recherche hybride vecteur + plein texte, utile pour les toponymes (« Brumath ») que les embeddings rattrapent mal.
*Alternative écartée aussi :* extension `vss` de DuckDB, car DuckDB est la base de référence que l'UI ne doit jamais modifier et l'extension reste expérimentale pour la persistance.
Risque : la maturité du client Node est inférieure à celle du client Python → un spike (tâche 1) valide la lecture depuis Node avant d'aller plus loin ; repli : le serveur Node interroge un petit processus Python local, ou Chroma serveur.

### D3. Registre de documents et passages tracés
Tables LanceDB : `documents(doc_id, titre, chemin, sha256, type, langues, pages)` et `passages(passage_id, doc_id, page_pdf, page_imprimee?, offset_debut, offset_fin, texte, langue, qualite_ocr, embedding_model, vecteur)`.
- `passage_id` est déterministe : `PASS-` + hash court de (sha256 du document, page, offsets) ; relancer l'indexation ne duplique rien.
- Découpage : par page puis par paragraphes, fenêtre cible 600 à 900 caractères avec chevauchement de 100, sans franchir une page (une citation reste donc toujours « document, page »). Les notices CAG, qui commencent par une commune en majuscules, sont découpées par notice quand le motif est reconnu.
- Qualité OCR : score simple (part de caractères alphabétiques, mots hors dictionnaire négligés) ; les passages sous un seuil sont indexés mais marqués `qualite_ocr: faible` et affichés avec réserve.
- Détection de langue (fr/de) par passage, stockée ; aucune traduction.

### D4. Liens passage → site : trois méthodes, provenance explicite
Table `liens(passage_id, site_id, methode, score, provenance, cree_le)`, hors du graphe Neo4j.
1. `ref_graphe` — le texte du passage est celui d'une `Ref.text` déjà rattachée à un site dans le graphe : provenance **EXTRACTED**, score 1.
2. `toponyme` — nom du site, commune ou `variantes_nom` trouvés dans le passage (correspondance exacte, insensible à la casse et aux accents) : **EXTRACTED** si un seul site correspond, **AMBIGUOUS** si plusieurs sites partagent ce nom (par exemple les 8 enregistrements « Breisach am Rhein »), tous les candidats étant listés.
3. `semantique` — similarité entre le passage et la description du site au-dessus d'un seuil : **INFERRED**, score = similarité.
Un lien n'est jamais présenté comme un fait du graphe. Les homonymes ne sont pas départagés automatiquement.

### D5. Outil `chercher_litterature`
Entrée : `{question: string(3..300), site_id?: SITE-…, langue?: 'fr'|'de', limite?: 1..10 (défaut 5)}`. Recherche hybride (vecteur + plein texte), filtre optionnel sur les passages liés à `site_id`. Sortie : `{total, passages: [{passage_id, document, page, extrait, score, qualite_ocr, sites: [{site_id, provenance, score}]}]}` ; l'extrait est tronqué à 700 caractères, le passage complet est lisible par `GET /api/literature/passages/:id`. Lecture seule ; si l'index est absent, l'outil renvoie `{erreur}` et l'assistant répond « non documenté ». Les `site_id` des liens passent dans le registre de citations, et chaque `passage_id` y est ajouté.

### D6. Citations de passages dans le contrôle existant
`grounding.js` reconnaît `PASS-…` : un identifiant de passage cité doit venir des résultats d'outils du tour (sinon rejet comme pour un `site_id` inventé). Si la réponse s'appuie sur des passages sans écrire leurs identifiants, le serveur ajoute un bloc « Extraits cités » (document, page, passage) construit uniquement à partir des résultats d'outils, comme pour « Sources » aujourd'hui. Les métadonnées du message transportent la liste des passages cités pour l'interface.

### D7. Relations inférées : magasin séparé, extraction maison avec preuve
Table SQLite `data/literature/relations.sqlite` (`relations(rel_id, sujet, predicat, objet, provenance, confiance, passage_id, citation, extracteur, cree_le)`), distincte de Neo4j et de LanceDB. Aucune relation n'est écrite dans le graphe de référence ; aucune requête de l'assistant ne les mélange avec les faits : l'outil de recherche les renvoie dans un champ `relations_inferees` à part.
Vocabulaire de prédicats fermé : `datee_de`, `est_de_type`, `contient_mobilier`, `fouille_par`, `situe_pres_de`.
Extraction en deux passes :
1. règles déterministes sur le texte (motifs commune + type, réutilisation de `gallica_mention_extractor.py`) → **EXTRACTED** ;
2. extraction par un modèle Ollama local en JSON strict, avec obligation de fournir une **citation verbatim** ; le pipeline vérifie que la citation existe telle quelle dans le passage, sinon la relation est écartée → **INFERRED**. Un sujet ou objet pouvant désigner plusieurs sites → **AMBIGUOUS**.
Aucune validation automatique : les relations restent « à vérifier ».

### D8. Graphify : option évaluée, non retenue a priori
La page du dépôt `Graphify-Labs/graphify` n'a pas pu être consultée pendant la rédaction (délai dépassé) : l'évaluation n'est donc pas faite sur pièces. Critères de décision, à vérifier lors d'un spike (tâche 5.1) :
- fonctionne **entièrement en local** avec Ollama, sans appel à un service distant (critère éliminatoire, sinon décision explicite à documenter) ;
- fournit une provenance par relation (équivalent EXTRACTED / INFERRED / AMBIGUOUS) et la citation source ;
- supporte le français et l'allemand ;
- sortie exportable vers notre magasin SQLite sans dépendre d'un graphe à part entière ;
- maintenance, licence, dépendances.
Décision provisoire : extraction maison (D7), plus contrôlable pour la provenance et sans dépendance ; Graphify reste un candidat pour la passe 2 si le spike satisfait les critères.

### D9. Interface : deux registres visuels
Un fait du graphe garde l'apparence actuelle (puce `site_id`, badge de confiance). Un contenu issu du texte s'affiche dans une carte distincte : bordure en pointillés, pictogramme « document », mention « Extrait de texte, à vérifier », document et page, extrait, lien « Voir le passage ». Une relation inférée porte son badge de provenance (INFERRED, AMBIGUOUS) en toutes lettres. La couleur n'est jamais le seul signal.

### D10. Évaluation
- Nouvelle catégorie `litterature` (8 questions, tirées de passages choisis à la main, avec `attendu.passage_ids` ou `attendu.document` + `attendu.page`).
- Couche A : rappel@5 de `chercher_litterature` sur ces questions (déterministe, une fois l'index figé). Couche B : réponse correcte et citée.
- Baseline avant RAG : ces questions donnent « non documenté » (score attendu ≈ 0 %, à mesurer). Cible : rappel@5 ≥ 70 % en couche A, et score de la catégorie supérieur à la baseline en couche B avec llama3.2:3b. Les autres catégories ne doivent pas régresser (comparaison à `BASELINE.md`).
- Borne maximale de questions relevée de 50 à 60.

## Résultats de l'implémentation

- **Spike LanceDB (D2) : validé.** Écriture Python (`lancedb` 0.42, colonnes `float32` à taille fixe) puis lecture et recherche plein texte depuis Node (`@lancedb/lancedb`) : fonctionnent. Piège : une colonne vecteur doit être un `fixed_size_list<float32>` explicite, sinon Node ne la reconnaît pas comme vecteur.
- **Spike embeddings (D1) : bloqué.** Le registre Ollama et HuggingFace ne sont pas joignables depuis cette machine (`TLS handshake timeout`) ; `bge-m3` n'a pas pu être tiré. Le pipeline d'embeddings et la recherche hybride sont codés et testés avec un modèle simulé, mais aucun vecteur réel n'existe : la recherche actuelle est **plein texte seul** (`mode: plein_texte`). Les vecteurs s'ajoutent sans rien changer d'autre : `ollama pull bge-m3 && python -m src.literature embed`. Les liens `semantique` et le seuil restent à calibrer à ce moment.
- **D3 adaptée :** les passages sont dans `passages` sans colonne vecteur ; les vecteurs vivent dans une table `vecteurs` (créée par `embed`), ce qui permet d'indexer et de rechercher avant que le modèle soit disponible. CAG 68 est un texte continu sans pagination : le passage porte alors `page_pdf = null` et une `section` (« 224 - Mulhouse »), les offsets étant ceux du fichier source. Pour CAG 67, `page_pdf` est l'index de la page OCR (`page_NNNN.txt`), non la page imprimée de l'ouvrage (question ouverte maintenue).
- **D8 : Graphify non évalué.** GitHub est inaccessible depuis cette machine et aucun paquet `graphify` n'existe sur le miroir pip. L'extraction maison (D7) est donc retenue ; Graphify reste à évaluer sur les critères ci-dessus quand l'accès sera possible.
- **D7 : qualité des relations.** Les règles (`nécropole de Brumath`) donnent 40 relations EXTRACTED sur 7 346 passages, après rejet de 125 sujets qui ne sont pas des sites (`sanctuaire de Mithra`). La passe modèle avec `llama3.2:3b` est très sévèrement filtrée (60 propositions rejetées sur 67 : citation absente, prédicat inconnu, sujet hors citation) et les 7 relations conservées sont sémantiquement faibles : un modèle plus grand (`--model qwen…`, toujours local) est conseillé. Ces relations restent INFERRED, « à vérifier ». La réutilisation de `gallica_mention_extractor.py` a été écartée : ses motifs captent des co-occurrences, pas des énoncés explicites.
- **D11 (ajoutée) — pré-recherche côté serveur.** Le 3B n'appelle pas `chercher_litterature` de lui-même et Ollama ignore `tool_choice`. Pour une question portant sur ce que disent les publications (`routage.js`, règles prudentes), le serveur exécute l'outil avant le modèle, injecte les extraits dans le prompt, et montre l'appel dans le flux. Mesure : catégorie `litterature` 0 % → 50 % en bout en bout avec `llama3.2:3b`. Limite : l'heuristique de routage est volontairement étroite ; elle a été écrite en regardant les questions du jeu d'évaluation, donc le score de la catégorie est optimiste.
- **Filtre de noms propres :** si la question contient un nom propre (hors début de phrase), un passage doit le contenir, sinon la recherche plein texte renverrait des passages sans rapport.

## Décisions par défaut à la clôture

Quatre tâches dépendaient d'un accès réseau absent (registre Ollama, HuggingFace, GitHub). Elles sont closes avec la décision par défaut suivante, sans bloquer la livraison :
- **Embeddings (1.1, 3.5)** : `bge-m3` reste le modèle retenu ; la livraison fonctionne en plein texte et passe en hybride dès que `ollama pull bge-m3 && python -m src.literature embed` a été exécuté.
- **Liens sémantiques (4.4)** : désactivés tant qu'il n'y a pas de vecteurs réels ; seuil 0,75 provisoire à calibrer.
- **Graphify (5.1)** : extraction maison retenue ; réévaluation possible sur les critères de D8.

## Risks / Trade-offs

- [OCR de qualité inégale] → score de qualité, passages faibles signalés ; le rappel est mesuré, pas supposé.
- [Le 3B exploite mal de longs extraits] → extraits courts (≤ 700 caractères), 5 passages au plus par appel ; l'évaluation mesure l'effet.
- [Homonymes] → AMBIGUOUS et liste des candidats, jamais de choix silencieux.
- [Pollution du graphe de référence] → magasin séparé, aucune écriture Neo4j ; un test vérifie que le nombre de nœuds et de relations de Neo4j est identique avant/après indexation et extraction.
- [Client Node de LanceDB moins mûr] → spike initial et repli documenté.
- [Disque à 97 %] → pas de gros modèle ; index estimé à quelques centaines de Mo.
- [Droits d'auteur du corpus] → l'index reste local et ignoré par git ; l'interface n'expose que des extraits courts.

## Migration Plan

1. Spike : `bge-m3` dans Ollama, LanceDB lu depuis Node.
2. Indexer CAG 67 puis CAG 68 ; tests d'idempotence.
3. Liens passage → site ; outil `chercher_litterature` ; contrôle de citations.
4. Extraction de relations (règles puis modèle) vers le magasin séparé.
5. Interface, puis évaluation et baseline.
Retour arrière : supprimer `data/literature/` et retirer l'outil ; le graphe et DuckDB n'ont jamais été modifiés.

## Open Questions

- Pagination : la page du PDF et la page imprimée de l'ouvrage diffèrent-elles ? Les citations doivent-elles donner les deux ?
- Faut-il inclure d'autres documents que CAG 67 et CAG 68 (autres PDF, `RawData/`) dès la première version ?
- Seuil de similarité pour le lien `semantique` : à calibrer sur les 8 questions et un échantillon de sites annotés à la main.
- Accord sur le vocabulaire fermé de prédicats avec les archéologues.
