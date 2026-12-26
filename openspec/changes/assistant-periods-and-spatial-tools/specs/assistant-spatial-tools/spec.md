## ADDED Requirements

### Requirement: Rayon autour d'un point ou d'un site
Le système SHALL exposer un outil `sites_autour_de` renvoyant les sites situés à moins d'un
rayon donné (km) d'un point — soit des coordonnées (`latitude`, `longitude`), soit d'un site
existant (`site_id`) — triés par distance croissante, sur DuckDB en lecture seule.

#### Scenario: Rayon autour d'un point
- **WHEN** on demande les sites à moins de 10 km d'un point (coordonnées)
- **THEN** le système renvoie les sites dans le rayon, triés par distance, avec `distance_m`

#### Scenario: Rayon autour d'un site
- **WHEN** on demande les sites à moins de 15 km d'un `site_id`
- **THEN** le système utilise les coordonnées de ce site et renvoie les sites dans le rayon

#### Scenario: Sites sans coordonnées comptés à part
- **WHEN** des sites du rayon n'ont pas de coordonnées
- **THEN** ils sont exclus du tri mais comptés à part (`exclus_sans_coordonnees`), jamais
  supprimés en silence

#### Scenario: Rayon hors bornes
- **WHEN** le rayon demandé dépasse la borne maximale
- **THEN** la requête est rejetée (schéma validé), sans exécution

### Requirement: Le long d'un cours d'eau — proxy documenté
Le système SHALL exposer un outil `sites_le_long_cours_eau` renvoyant les sites à moins d'un
rayon du tracé **proxy documenté** du Rhin supérieur (`RHIN_PROXY_LINE`), en signalant
explicitement qu'il s'agit d'un proxy. La base ne portant aucune couche rivières, aucun
tracé ne SHALL être inventé.

#### Scenario: Distance au proxy du Rhin
- **WHEN** on demande les sites à moins de 5 km du Rhin
- **THEN** le système renvoie les sites dans le rayon du proxy et indique que la distance est
  un proxy documenté (approximation)

#### Scenario: Autre cours d'eau non documenté
- **WHEN** on demande les sites le long d'un cours d'eau autre que le Rhin (ex. l'Ill)
- **THEN** le système répond « non documenté » sans inventer de tracé ni de distance

### Requirement: Entre deux localités
Le système SHALL exposer un outil `sites_entre_localites` renvoyant les sites situés dans le
couloir (buffer autour du segment) entre deux localités, avec un rayon paramétré.

#### Scenario: Couloir entre deux localités
- **WHEN** on demande les sites entre deux localités avec un rayon
- **THEN** le système renvoie les sites dont la distance au segment [A, B] est inférieure au
  rayon, triés par distance au segment

#### Scenario: Localité hors zone
- **WHEN** une des deux localités est hors de la zone du Rhin supérieur
- **THEN** le système le signale au lieu de renvoyer un résultat inventé

### Requirement: Lecture seule des outils spatiaux
Les outils spatiaux SHALL émettre uniquement des requêtes de lecture sur DuckDB
(`access_mode: READ_ONLY`) ; aucune écriture dans DuckDB ni Neo4j.

#### Scenario: Aucune écriture
- **WHEN** un outil spatial est appelé
- **THEN** seules des requêtes de lecture sont émises, sans mutation de la base

### Requirement: Tests spatiaux sur jeu de données connu
Les requêtes spatiales SHALL être couvertes par des tests unitaires sur un jeu de données
connu figé (coordonnées et distances attendues indépendantes).

#### Scenario: Distances attendues
- **WHEN** les tests spatiaux s'exécutent sur le jeu connu
- **THEN** les distances et sélections renvoyées correspondent aux valeurs attendues
  calculées indépendamment (haversine)