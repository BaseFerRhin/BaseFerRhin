## ADDED Requirements

### Requirement: Importer un fichier de sites

Le système SHALL permettre d'importer un fichier CSV, GeoJSON ou JSON de sites, de valider ses lignes puis de créer une proposition audité pour chaque ligne valide. L'import MUST NOT écrire dans DuckDB.

#### Scenario: import avec lignes valides

- **WHEN** l'utilisateur dépose un fichier contenant des lignes valides
- **THEN** le système affiche le nombre de lignes détectées et de lignes valides, puis crée une proposition par ligne valide avec le nom du fichier comme provenance

#### Scenario: lignes rejetées avec motif

- **WHEN** une ligne est invalide (commune manquante, coordonnées hors de la zone du Rhin, format illisible)
- **THEN** le système la liste parmi les lignes rejetées avec le motif du rejet et ne crée aucune proposition pour elle

#### Scenario: provenance de l'import

- **WHEN** un fichier est importé sans provenance identifiable
- **THEN** le système utilise le nom du fichier comme provenance et l'attache aux propositions créées

### Requirement: Exporter les données de sites

Le système SHALL permettre d'exporter les sites en GeoJSON, CSV ou JSON, en lecture seule, avec un périmètre « tous les sites » ou « sélection filtrée ». L'export MUST NOT créer aucune proposition.

#### Scenario: export complet

- **WHEN** l'utilisateur clique sur « Exporter » avec le périmètre « tous les sites »
- **THEN** le système télécharge un fichier aux format choisi contenant tous les sites, sans créer de proposition

#### Scenario: export de la sélection filtrée

- **WHEN** l'utilisateur exporte avec le périmètre « sélection filtrée »
- **THEN** le système n'exporte que les sites correspondant aux filtres actifs de l'explorateur