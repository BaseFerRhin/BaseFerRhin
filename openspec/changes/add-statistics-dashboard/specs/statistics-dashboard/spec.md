## ADDED Requirements

### Requirement: Afficher les répartitions de la base

Le système SHALL afficher un tableau de bord statistique avec les répartitions des sites par période, type, pays et région administrative, à partir de DuckDB en lecture seule.

#### Scenario: répartitions par période et type

- **WHEN** l'utilisateur ouvre l'onglet « Statistiques »
- **THEN** le système affiche les comptes de sites par période et par type, sans muter DuckDB

#### Scenario: répartitions par pays et région

- **WHEN** l'utilisateur ouvre les répartitions spatiales
- **THEN** le système affiche les comptes de sites par pays et par région administrative

### Requirement: Afficher la frise d'occupation

Le système SHALL afficher l'occupation chronologique des sites (Ha C → LT D) à partir des sous-périodes, en lecture seule.

#### Scenario: frise d'occupation

- **WHEN** l'utilisateur ouvre la frise d'occupation
- **THEN** le système affiche le nombre de sites par sous-période, dans l'ordre chronologique

### Requirement: Afficher la richesse en sources

Le système SHALL afficher la distribution du nombre de sources bibliographiques par site, à partir de DuckDB en lecture seule.

#### Scenario: sources par site

- **WHEN** l'utilisateur ouvre l'analyse de richesse en sources
- **THEN** le système affiche la distribution du nombre de sources par site

### Requirement: Afficher les indicateurs de qualité

Le système SHALL afficher des indicateurs de qualité dérivés : part de sites géolocalisés, part de sites datés, part de sites avec au moins une source. Chaque métrique MUST être calculée selon une formule définie.

#### Scenario: indicateurs de qualité

- **WHEN** l'utilisateur ouvre les indicateurs de qualité
- **THEN** le système affiche le % de sites géolocalisés, le % de sites datés et le % de sites avec source, avec leur dénombrement

### Requirement: Aucune écriture dans DuckDB

Le système MUST NOT muter la base DuckDB depuis le tableau de bord ; seules des lectures sont effectuées.

#### Scenario: lecture seule

- **WHEN** le tableau de bord est chargé
- **THEN** DuckDB reste inchangé (le comptage de sites reste identique)