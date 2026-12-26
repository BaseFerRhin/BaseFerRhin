## ADDED Requirements

### Requirement: Toute affirmation factuelle est citée
Une réponse de l'assistant contenant une affirmation factuelle sur les sites SHALL citer au moins un `site_id` ou une source (`source_id` ou `Ref.file`) issu des résultats d'outils du tour en cours.

#### Scenario: Réponse correctement citée
- **WHEN** un outil renvoie le site `SITE-X` et que la réponse le mentionne avec `SITE-X`
- **THEN** la réponse est transmise à l'utilisateur telle quelle

#### Scenario: Réponse factuelle sans citation, sans aucune donnée d'outil
- **WHEN** la réponse contient une affirmation factuelle, aucune citation, et qu'aucun outil n'a renvoyé de donnée
- **THEN** elle est remplacée par « non documenté » accompagné de la raison

#### Scenario: Réponse factuelle sans citation écrite, avec données d'outil
- **WHEN** la réponse est factuelle et n'écrit aucun identifiant, alors que les outils ont renvoyé des sites
- **THEN** le serveur ajoute une ligne « Sources » listant uniquement des sites renvoyés par les outils du tour

### Requirement: Les identifiants cités doivent exister
Tout `site_id` présent dans la réponse SHALL figurer dans les résultats d'outils du tour.

#### Scenario: Identifiant inventé
- **WHEN** la réponse contient un `SITE-…` absent des résultats d'outils
- **THEN** la réponse est rejetée et remplacée par « non documenté », et les identifiants rejetés sont consignés dans le journal serveur

### Requirement: Absence de source
Si aucun outil n'a renvoyé de donnée pertinente, l'assistant SHALL répondre « non documenté ».

#### Scenario: Résultat vide
- **WHEN** les outils renvoient zéro résultat ou une erreur
- **THEN** la réponse est « non documenté » et ne contient aucune donnée de site

#### Scenario: Question hors graphe
- **WHEN** la question porte sur un sujet que le graphe ne contient pas
- **THEN** la réponse est « non documenté » et aucune donnée n'est inventée

### Requirement: Réponses non factuelles autorisées
Les réponses sans affirmation sur les données (demande de précision, refus, salutation) SHALL ne pas être bloquées par le contrôle de citation.

#### Scenario: Demande de précision
- **WHEN** l'assistant demande quelle période l'utilisateur vise
- **THEN** la réponse est transmise sans citation

### Requirement: Vérification avant affichage
Le texte final SHALL être validé avant d'être montré à l'utilisateur ; les appels d'outils restent visibles pendant la génération.

#### Scenario: Texte non vérifié non affiché
- **WHEN** le modèle génère un texte contenant un identifiant invalide
- **THEN** l'utilisateur ne voit jamais ce texte
