## Purpose

Voir le change archivé `assistant-eval-and-grounding`.

## Requirements

### Requirement: Outils paramétrés
L'assistant SHALL exposer les outils `sites_par_periode`, `sites_par_type`, `sites_dans_rayon`, `sources_du_site` et `fiche_site`, chacun avec un schéma d'entrée Zod strict et une requête Cypher fixe paramétrée.

#### Scenario: Entrée valide
- **WHEN** `sites_par_periode` reçoit une période du vocabulaire du graphe
- **THEN** il renvoie les sites ayant une phase de cette période, avec `site_id`, `nom_site`, `commune`, `pays` et le nombre total

#### Scenario: Entrée invalide
- **WHEN** un outil reçoit une valeur hors schéma (période inconnue, rayon négatif, `site_id` mal formé)
- **THEN** l'appel est refusé avec une erreur de validation et aucune requête n'est envoyée à Neo4j

#### Scenario: Limite de résultats
- **WHEN** le nombre de sites dépasse `limite`
- **THEN** la réponse contient `total` (nombre réel) et une liste tronquée, de sorte que le dénombrement reste exact

### Requirement: Recherche dans un rayon
`sites_dans_rayon` SHALL renvoyer les sites situés à moins de `rayon_km` (maximum 50) d'un point, triés par distance, avec `distance_m`.

#### Scenario: Sites sans coordonnées
- **WHEN** certains sites n'ont pas de coordonnées
- **THEN** ils sont absents des résultats et leur nombre est indiqué dans `exclus_sans_coordonnees`

### Requirement: Sources d'un site
`sources_du_site` SHALL renvoyer les `Source` et les `Ref` (avec `kind` et `file`) d'un site, et une liste vide si le site n'en a pas.

#### Scenario: Site sans source
- **WHEN** un site existe sans source ni référence
- **THEN** l'outil renvoie des listes vides, ce qui conduit à « non documenté »

### Requirement: Pas de Cypher libre
L'assistant SHALL ne plus exposer `cypher_lecture` ni aucun outil acceptant une requête Cypher fournie par le modèle.

#### Scenario: Outil retiré
- **WHEN** la liste des outils de l'assistant est inspectée
- **THEN** aucun outil n'accepte de texte Cypher en entrée

### Requirement: Lecture seule
Aucun outil de l'assistant SHALL émettre d'écriture vers Neo4j ni vers DuckDB.

#### Scenario: Contrôle automatique
- **WHEN** le test de lecture seule s'exécute
- **THEN** il échoue si une requête d'un outil contient CREATE, MERGE, SET, DELETE, REMOVE, DROP ou CALL d'une procédure d'écriture
