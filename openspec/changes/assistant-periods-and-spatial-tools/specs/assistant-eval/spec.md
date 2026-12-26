## MODIFIED Requirements

### Requirement: Jeu de questions versionné
Le dépôt SHALL contenir `web/tests/eval/questions.yaml` avec entre 30 et 60 questions d'archéologues. Chaque question SHALL avoir un `id` unique, une `categorie`, le texte de `question` et un bloc `attendu` (site_ids, nombre, période, ou `non_documente: true`).

#### Scenario: Fichier valide
- **WHEN** le runner charge le fichier
- **THEN** il rejette le fichier si un `id` est dupliqué, si une catégorie est inconnue, si un `attendu` est vide, ou si le nombre de questions est hors de 30 à 60

#### Scenario: Couverture des catégories
- **WHEN** le fichier est validé
- **THEN** chacune des catégories `periode`, `type`, `spatial`, `sources`, `fiche`, `hors_graphe` contient au moins 3 questions