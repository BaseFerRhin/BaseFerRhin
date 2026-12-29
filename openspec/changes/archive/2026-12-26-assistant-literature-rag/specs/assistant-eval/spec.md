## ADDED Requirements

### Requirement: Catégorie litterature
Le jeu de questions SHALL contenir au moins 6 questions de catégorie `litterature`, dont l'attendu désigne un `passage_id` ou un couple `document` + `page`.

#### Scenario: Validation du fichier
- **WHEN** le runner charge le jeu de questions
- **THEN** il rejette une question `litterature` sans attendu de passage ou de document

#### Scenario: Borne du jeu
- **WHEN** le fichier est validé
- **THEN** le nombre total de questions est compris entre 30 et 60

### Requirement: Rappel de la recherche
Le runner SHALL calculer, en couche A, le rappel@5 de `chercher_litterature` sur les questions `litterature`.

#### Scenario: Rapport
- **WHEN** `npm run eval -- --tools-only` s'exécute
- **THEN** le rapport affiche le rappel@5 de la catégorie `litterature`

### Requirement: Comparaison avec la baseline
La catégorie `litterature` SHALL être mesurée avant l'indexation (baseline) et après. Les catégories du graphe SHALL rester à 100 % en couche A (outils seuls) ; en couche B, le score global SHALL ne pas être inférieur à celui de `BASELINE.md` et toute baisse d'une catégorie SHALL être consignée et expliquée, les écarts d'une ou deux questions étant du bruit du modèle à ces effectifs.

#### Scenario: Amélioration mesurée
- **WHEN** l'évaluation de bout en bout s'exécute avec `llama3.2:3b`
- **THEN** le score de la catégorie `litterature` est supérieur à la baseline et le rapport l'indique
