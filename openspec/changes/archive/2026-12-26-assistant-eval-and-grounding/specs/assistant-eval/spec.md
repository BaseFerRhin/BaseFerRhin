## ADDED Requirements

### Requirement: Jeu de questions versionné
Le dépôt SHALL contenir `web/tests/eval/questions.yaml` avec entre 30 et 50 questions d'archéologues. Chaque question SHALL avoir un `id` unique, une `categorie`, le texte de `question` et un bloc `attendu` (site_ids, nombre, période, ou `non_documente: true`).

#### Scenario: Fichier valide
- **WHEN** le runner charge le fichier
- **THEN** il rejette le fichier si un `id` est dupliqué, si une catégorie est inconnue, si un `attendu` est vide, ou si le nombre de questions est hors de 30 à 50

#### Scenario: Couverture des catégories
- **WHEN** le fichier est validé
- **THEN** chacune des catégories `periode`, `type`, `spatial`, `sources`, `fiche`, `hors_graphe` contient au moins 3 questions

### Requirement: Runner d'évaluation
`npm run eval` SHALL exécuter le jeu de questions et afficher un score par catégorie ainsi qu'un score global.

#### Scenario: Score par catégorie
- **WHEN** `npm run eval` termine
- **THEN** la sortie liste, pour chaque catégorie, le nombre de réussites, le total et le pourcentage, et un fichier JSON de rapport est écrit sous `web/tests/eval/results/`

#### Scenario: Seuil minimal
- **WHEN** le runner est lancé avec `--min <pourcentage>` et que le score global est inférieur
- **THEN** le processus se termine avec un code non nul

#### Scenario: Dépendances absentes
- **WHEN** Neo4j ou Ollama est injoignable
- **THEN** le runner s'arrête avec un message explicite et un code non nul, sans produire de score partiel

### Requirement: Évaluation des outils sans LLM
Le runner SHALL pouvoir évaluer les outils paramétrés directement (couche A) avec l'oracle de chaque question, sans appeler le modèle.

#### Scenario: Mode outils seul
- **WHEN** `npm run eval -- --tools-only` est lancé
- **THEN** seuls les outils sont exécutés, sans Ollama, et le résultat est déterministe

### Requirement: Évaluation bout en bout reproductible
Le runner SHALL interroger l'assistant avec `llama3.2:3b`, `temperature` 0 et un `seed` fixe, et noter la présence des valeurs attendues, l'appel de l'outil attendu, la validité des citations et le refus « non documenté » sur les questions sans réponse.

#### Scenario: Traçabilité du run
- **WHEN** un rapport est écrit
- **THEN** il contient le modèle, la version d'Ollama, le seed, le hash du fichier de questions, le nombre de sites du graphe et la date

#### Scenario: Variabilité
- **WHEN** le mode bout en bout est exécuté avec `--runs N`
- **THEN** le rapport donne le score moyen et l'écart par catégorie

#### Scenario: Graphe différent du jeu de référence
- **WHEN** le nombre de sites du graphe diffère de la valeur déclarée dans le fichier de questions
- **THEN** le runner signale l'incohérence et s'arrête

### Requirement: Lecture seule de l'évaluation
Le runner SHALL ne jamais écrire dans DuckDB ni dans Neo4j.

#### Scenario: Aucune écriture
- **WHEN** l'évaluation s'exécute
- **THEN** seules des requêtes de lecture sont émises et seuls des fichiers sous `web/tests/eval/results/` sont créés
