## Purpose

Voir le change archivé `assistant-literature-rag`.

## Requirements

### Requirement: Deux registres visuels
L'interface SHALL distinguer un « fait du graphe » d'un « extrait de texte, à vérifier » par une présentation différente, sans reposer sur la couleur seule.

#### Scenario: Fait du graphe
- **WHEN** la réponse cite un site du graphe
- **THEN** il apparaît comme puce `site_id` avec son éventuel badge de confiance, sans mention « à vérifier »

#### Scenario: Extrait de texte
- **WHEN** la réponse s'appuie sur un passage de littérature
- **THEN** il apparaît dans une carte distincte (bordure en pointillés, pictogramme de document) portant la mention « Extrait de texte, à vérifier », le document, la page et l'extrait

### Requirement: Traçabilité depuis l'interface
Chaque carte d'extrait SHALL permettre d'afficher le passage complet avec son document et sa page.

#### Scenario: Voir le passage
- **WHEN** l'utilisateur active « Voir le passage »
- **THEN** le texte complet, le titre du document et la page sont affichés

### Requirement: Provenance des relations et des liens
Une relation ou un lien INFERRED ou AMBIGUOUS SHALL afficher son libellé de provenance en toutes lettres, avec accès clavier à son détail.

#### Scenario: Lien ambigu
- **WHEN** un passage est lié à plusieurs sites homonymes
- **THEN** la carte affiche « AMBIGUOUS » et liste les sites candidats

### Requirement: Données issues des métadonnées serveur
L'interface SHALL construire les cartes à partir des métadonnées du message émises par le serveur et non du texte généré par le modèle.

#### Scenario: Modèle muet
- **WHEN** le texte du modèle omet un passage utilisé
- **THEN** la carte du passage cité par le serveur s'affiche quand même
