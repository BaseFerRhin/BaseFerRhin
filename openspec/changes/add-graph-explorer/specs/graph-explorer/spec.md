## ADDED Requirements

### Requirement: Visualiser le graphe Neo4j

Le système SHALL afficher une visualisation interactive du graphe Neo4j (nœuds Site, Phase, Source, Ref et leurs relations), en lecture seule sur le graphe.

#### Scenario: afficher le graphe

- **WHEN** l'utilisateur ouvre l'onglet « Graphe » avec Neo4j disponible
- **THEN** le système affiche un sous-graphe (sites + voisins), sans écrire dans le graphe

#### Scenario: Neo4j indisponible

- **WHEN** Neo4j est arrêté
- **THEN** le système dégrade proprement avec un message « graphe indisponible », sans erreur bloquante

### Requirement: Naviguer le voisinage d'un nœud

Le système SHALL permettre de naviguer le voisinage d'un nœud (profondeur 1 à 2 sauts) et de mettre en évidence les relations.

#### Scenario: voisinage d'un site

- **WHEN** l'utilisateur sélectionne un site et demande son voisinage
- **THEN** le système renvoie les nœuds connects (phases, sources, références) jusqu'à la profondeur choisie, en lecture seule

### Requirement: Ouvrir la fiche d'un site

Le système SHALL ouvrir la fiche de détail d'un site au clic sur un nœud Site, en réutilisant le panneau de détail existant.

#### Scenario: clic sur un nœud Site

- **WHEN** l'utilisateur clique sur un nœud Site du graphe
- **THEN** le système ouvre le panneau de détail du site correspondant

### Requirement: Filtrer le graphe

Le système SHALL permettre de filtrer le graphe par type de nœud, par site et par profondeur d'exploration.

#### Scenario: filtrer par type de nœud

- **WHEN** l'utilisateur filtre par type de nœud (ex. Source uniquement)
- **THEN** le système n'affiche que les nœuds et relations correspondants

### Requirement: Afficher tous les sites et toutes les relations

Le système SHALL afficher la vue complète du graphe — tous les sites à leur position géographique et toutes leurs relations — en lecture seule, sans troncature des nœuds ni des relations ; les sites sans coordonnées sont signalés, jamais inventés.

#### Scenario: vue complète

- **WHEN** l'utilisateur choisit « Carte graphe » dans l'onglet « Graphe »
- **THEN** le système affiche tous les sites à leur position géographique, sans écrire dans le graphe

#### Scenario: navigation en vue complète

- **WHEN** l'utilisateur zoome, se déplace, active « Toutes les relations » ou clique sur un nœud Site en vue complète
- **THEN** le système permet le pan/zoom, trace les relations demandées et ouvre la « fleur » du site (voisins) + sa fiche, les filtres par type de nœud s'appliquant aux deux vues

### Requirement: Aucune écriture dans le graphe

Le système MUST NOT écrire ni modifier le graphe Neo4j depuis l'interface ; seules des requêtes de lecture sont effectuées.

#### Scenario: lecture seule du graphe

- **WHEN** une requête graphe est exécutée depuis l'onglet « Graphe »
- **THEN** le graphe reste inchangé (comptages de nœuds identiques avant/après)