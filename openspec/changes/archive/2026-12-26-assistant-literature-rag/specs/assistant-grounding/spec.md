## ADDED Requirements

### Requirement: Passages de littérature citables
Un identifiant de passage (`PASS-…`) SHALL être une citation valide s'il figure dans les résultats d'outils du tour en cours, et SHALL être rejeté sinon.

#### Scenario: Passage cité valide
- **WHEN** la réponse cite un `passage_id` renvoyé par `chercher_litterature`
- **THEN** la citation est acceptée

#### Scenario: Passage inventé
- **WHEN** la réponse contient un `PASS-…` absent des résultats d'outils
- **THEN** la réponse est remplacée par « non documenté »

### Requirement: Extraits cités ajoutés par le serveur
Si une réponse s'appuie sur des passages renvoyés par les outils sans écrire leurs identifiants, le serveur SHALL ajouter un bloc « Extraits cités » (document, page, passage) construit uniquement à partir des résultats d'outils du tour.

#### Scenario: Bloc ajouté
- **WHEN** la réponse reprend le contenu d'un passage sans l'identifier
- **THEN** un bloc « Extraits cités » liste le document et la page de ce passage

### Requirement: Faits et littérature séparés dans la réponse
Les métadonnées du message SHALL distinguer les sites du graphe cités et les passages de littérature cités.

#### Scenario: Réponse mixte
- **WHEN** une réponse cite un site et un passage
- **THEN** les métadonnées contiennent deux listes distinctes
