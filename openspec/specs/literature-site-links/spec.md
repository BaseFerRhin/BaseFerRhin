## Purpose

Voir le change archivé `assistant-literature-rag`.

## Requirements

### Requirement: Liens avec méthode, score et provenance
Chaque lien passage → site SHALL enregistrer `passage_id`, `site_id`, `methode` (ref_graphe, toponyme, semantique), `score` et `provenance` (EXTRACTED, INFERRED, AMBIGUOUS), dans un magasin distinct du graphe Neo4j.

#### Scenario: Notice déjà rattachée dans le graphe
- **WHEN** le texte d'un passage est celui d'une `Ref.text` rattachée à un site
- **THEN** un lien `ref_graphe` EXTRACTED de score 1 est créé

#### Scenario: Toponyme unique
- **WHEN** le nom d'un seul site est trouvé dans un passage
- **THEN** un lien `toponyme` EXTRACTED est créé

#### Scenario: Toponyme partagé par plusieurs sites
- **WHEN** plusieurs sites portent le nom trouvé (par exemple des enregistrements homonymes)
- **THEN** un lien AMBIGUOUS est créé pour chaque candidat, sans en choisir un

#### Scenario: Lien sémantique
- **WHEN** la similarité entre un passage et un site dépasse le seuil configuré
- **THEN** un lien `semantique` INFERRED est créé avec la similarité pour score

### Requirement: Liens jamais présentés comme des faits
Un lien INFERRED ou AMBIGUOUS SHALL toujours être restitué avec sa provenance.

#### Scenario: Restitution
- **WHEN** un outil renvoie un passage lié à un site par un lien INFERRED
- **THEN** la sortie contient la provenance et le score de ce lien

### Requirement: Reconstruction idempotente
Recalculer les liens SHALL remplacer ceux d'un même passage et méthode sans créer de doublons.

#### Scenario: Double exécution
- **WHEN** le calcul des liens est exécuté deux fois
- **THEN** le nombre de liens est identique
