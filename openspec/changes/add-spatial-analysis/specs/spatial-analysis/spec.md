## ADDED Requirements

### Requirement: Analyser la densité de sites

Le système SHALL permettre de visualiser la densité de sites sur la carte sous forme de heatmap superposable aux points, avec un rayon et une intensité ajustables. La heatmap MUST être lue depuis DuckDB en lecture seule.

#### Scenario: afficher la heatmap

- **WHEN** l'utilisateur active la couche densité
- **THEN** le système affiche une heatmap des sites sur la carte MapLibre, sans modifier DuckDB

#### Scenario: ajuster le rendu

- **WHEN** l'utilisateur modifie le rayon ou l'intensité de la heatmap
- **THEN** le système recalcule l'affichage immédiatement, sans requête d'écriture

### Requirement: Analyser la densité par région

Le système SHALL calculer le nombre et la densité de sites par département / région administrative, à partir de DuckDB en lecture seule.

#### Scenario: densité par région

- **WHEN** l'utilisateur ouvre l'analyse de densité par région
- **THEN** le système renvoie le comptage de sites par région administrative, trié par densité décroissante

### Requirement: Analyser l'altitude et la proximité hydrologique

Le système SHALL répartir les sites par tranche d'altitude et estimer leur proximité des cours d'eau (proxy : distance au Rhin), à partir de DuckDB en lecture seule.

#### Scenario: répartition par altitude

- **WHEN** l'utilisateur ouvre l'analyse d'altitude
- **THEN** le système renvoie la répartition des sites par tranche d'altitude, en signalant les sites sans altitude

#### Scenario: proxy hydrologique

- **WHEN** l'utilisateur ouvre l'analyse hydrologique
- **THEN** le système renvoie la distance de chaque site au Rhin (proxy documenté), sans inventer de donnée hydro absente

### Requirement: Analyser les distances et le voisinage

Le système SHALL calculer la distance entre sites et les voisins d'un site donné, en lecture seule.

#### Scenario: voisins d'un site

- **WHEN** l'utilisateur sélectionne un site
- **THEN** le système renvoie les N sites les plus proches avec leur distance, sans muter DuckDB

### Requirement: Aucune écriture dans DuckDB

Le système MUST NOT muter la base DuckDB depuis les analyses spatiales ; seules des lectures sont effectuées.

#### Scenario: lecture seule

- **WHEN** une analyse spatiale est exécutée
- **THEN** DuckDB reste inchangé (le comptage de sites reste identique)