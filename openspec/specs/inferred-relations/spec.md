## Purpose

Voir le change archivé `assistant-literature-rag`.

## Requirements

### Requirement: Magasin séparé du graphe de référence
Les relations extraites du texte SHALL être stockées dans un magasin distinct (`data/literature/relations.sqlite`) et SHALL ne jamais être écrites dans le graphe Neo4j de référence ni fusionnées avec lui.

#### Scenario: Graphe de référence intact
- **WHEN** l'extraction de relations termine
- **THEN** le nombre de nœuds et de relations Neo4j est identique à celui d'avant

#### Scenario: Pas de requête mixte
- **WHEN** l'assistant interroge les faits du graphe
- **THEN** aucune relation inférée n'apparaît dans ces résultats

### Requirement: Relation avec preuve et provenance
Chaque relation SHALL porter sujet, prédicat (parmi un vocabulaire fermé), objet, provenance (EXTRACTED, INFERRED ou AMBIGUOUS), confiance, `passage_id`, citation verbatim et extracteur.

#### Scenario: Citation vérifiée
- **WHEN** un modèle propose une relation
- **THEN** elle n'est conservée que si sa citation figure telle quelle dans le passage

#### Scenario: Citation absente du passage
- **WHEN** la citation fournie n'existe pas dans le passage
- **THEN** la relation est écartée et comptée dans le rapport d'extraction

#### Scenario: Règle déterministe
- **WHEN** une relation est produite par un motif du texte sans modèle
- **THEN** sa provenance est EXTRACTED

#### Scenario: Entité ambiguë
- **WHEN** le sujet ou l'objet peut désigner plusieurs sites
- **THEN** la provenance est AMBIGUOUS et les candidats sont listés

#### Scenario: Prédicat hors vocabulaire
- **WHEN** l'extracteur renvoie un prédicat non prévu
- **THEN** la relation est écartée

### Requirement: Aucune validation automatique
Le système SHALL ne jamais promouvoir une relation inférée en fait du graphe de référence.

#### Scenario: Statut permanent
- **WHEN** une relation a été extraite
- **THEN** elle reste « à vérifier » tant qu'un processus humain hors périmètre ne la traite pas

### Requirement: Extraction locale
L'extraction SHALL s'exécuter localement ; tout recours à Graphify SHALL être conditionné à son fonctionnement local et SHALL être documenté dans `design.md`.

#### Scenario: Réseau coupé
- **WHEN** l'extraction s'exécute sans accès réseau sortant
- **THEN** elle réussit
