## ADDED Requirements

### Requirement: Proposer un nouveau site

Le système SHALL permettre à un utilisateur de proposer un nouveau site au moyen d'un formulaire. La proposition MUST être enregistrée avec le statut « proposée » et MUST NOT écrire dans DuckDB.

#### Scenario: soumission d'un nouveau site

- **WHEN** l'utilisateur remplit le formulaire et clique sur « Enregistrer la proposition »
- **THEN** le système enregistre la proposition dans le dépôt de nouvelles fiches avec le statut « proposée » et l'ajoute à la piste d'audit

#### Scenario: provenance obligatoire

- **WHEN** l'utilisateur soumet sans indiquer de provenance (champ « Source de la saisie » vide)
- **THEN** le système refuse la soumission et indique que la provenance est requise

#### Scenario: champs requis manquants

- **WHEN** un champ requis (nom, commune, pays, type, coordonnées) est absent
- **THEN** le système refuse la soumission et signale les champs manquants

### Requirement: Proposer une correction d'un site existant

Le système SHALL permettre de proposer une correction sur un site existant en captant les valeurs avant/après, sans muter DuckDB.

#### Scenario: correction d'un champ

- **WHEN** l'utilisateur choisit « Corriger un site », modifie un champ et enregistre
- **THEN** le système enregistre une proposition avec les valeurs avant/après et la provenance, avec le statut « proposée »

### Requirement: Aucune écriture dans DuckDB depuis la saisie

Le système MUST NOT muter la base DuckDB depuis la fonction de saisie ; seules des propositions auditées sont écrites.

#### Scenario: lecture seule de DuckDB

- **WHEN** une proposition de saisie est enregistrée
- **THEN** DuckDB reste inchangé et seules `site_proposals.json` / `corrections.json` et `audit_trail.json` sont écrits