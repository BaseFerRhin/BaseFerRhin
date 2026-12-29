## Purpose

Voir le change archivé `assistant-literature-rag`.

## Requirements

### Requirement: Registre des documents
Le pipeline SHALL enregistrer chaque document indexé (titre, chemin, sha256, type, langues, nombre de pages) avant d'en indexer les passages.

#### Scenario: Document enregistré
- **WHEN** un document est indexé pour la première fois
- **THEN** le registre contient son `doc_id`, son chemin et son empreinte sha256

#### Scenario: Document modifié
- **WHEN** l'empreinte d'un document déjà indexé a changé
- **THEN** ses anciens passages sont remplacés et la ré-indexation est consignée

### Requirement: Passages tracés
Chaque passage SHALL porter `passage_id`, `doc_id`, un emplacement (`page_pdf`, ou `section` pour un texte continu sans pagination), `source_fichier`, `offset_debut`, `offset_fin`, le texte, la langue détectée (fr ou de) et un indicateur de qualité OCR, et SHALL ne jamais franchir une limite de page ou de notice.

#### Scenario: Traçabilité complète
- **WHEN** un passage est lu dans l'index
- **THEN** son document, sa page et ses offsets permettent de retrouver exactement le texte source

#### Scenario: Identifiant déterministe
- **WHEN** l'indexation est relancée sans changement du document
- **THEN** les `passage_id` sont identiques et aucun passage n'est dupliqué

#### Scenario: OCR de mauvaise qualité
- **WHEN** la qualité OCR d'un passage est sous le seuil
- **THEN** le passage est indexé avec `qualite_ocr: faible`

### Requirement: Embeddings locaux multilingues
Les vecteurs SHALL être calculés par un modèle multilingue exécuté localement par Ollama, sans appel à un service distant, et le nom du modèle SHALL être enregistré avec les vecteurs.

#### Scenario: Aucun appel externe
- **WHEN** l'indexation s'exécute sans accès réseau sortant
- **THEN** elle réussit

#### Scenario: Modèle différent
- **WHEN** le modèle d'embedding configuré diffère de celui enregistré dans l'index
- **THEN** le pipeline refuse de mélanger les vecteurs et exige une ré-indexation complète

### Requirement: Index vectoriel et plein texte local
L'index SHALL permettre une recherche hybride (similarité vectorielle et plein texte) et SHALL être stocké sous `data/literature/`, hors du dépôt git.

#### Scenario: Recherche d'un toponyme
- **WHEN** une requête contient un nom de commune présent dans un passage
- **THEN** ce passage figure dans les résultats grâce à la composante plein texte

### Requirement: Aucune écriture dans les bases de référence
Le pipeline SHALL ne rien écrire dans DuckDB ni dans le graphe Neo4j de référence.

#### Scenario: Graphe inchangé
- **WHEN** l'indexation termine
- **THEN** le nombre de nœuds et de relations de Neo4j et le contenu de DuckDB sont identiques à ceux d'avant
