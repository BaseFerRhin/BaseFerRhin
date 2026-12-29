## Purpose

Voir le change archivé `assistant-literature-rag`.

## Requirements

### Requirement: Outil chercher_litterature
L'assistant SHALL exposer l'outil `chercher_litterature` avec un schéma Zod strict : `question` (3 à 300 caractères), `site_id` optionnel au format `SITE-…`, `langue` optionnelle (fr ou de), `limite` optionnelle (1 à 10, défaut 5).

#### Scenario: Recherche valide
- **WHEN** l'outil reçoit une question
- **THEN** il renvoie au plus `limite` passages avec `passage_id`, document, page, extrait (700 caractères au plus), score, qualité OCR et sites liés avec leur provenance

#### Scenario: Entrée invalide
- **WHEN** la question est trop courte ou le `site_id` est mal formé
- **THEN** l'appel est refusé par validation et l'index n'est pas interrogé

#### Scenario: Filtre par site
- **WHEN** `site_id` est fourni
- **THEN** seuls des passages liés à ce site sont renvoyés

#### Scenario: Index absent ou aucun résultat
- **WHEN** l'index est absent ou ne contient aucun passage pertinent
- **THEN** l'outil renvoie un résultat vide ou une erreur explicite et l'assistant répond « non documenté »

### Requirement: Lecture seule et séparation
L'outil SHALL n'écrire nulle part et SHALL renvoyer les relations inférées dans un champ séparé `relations_inferees`, jamais mêlées aux faits du graphe.

#### Scenario: Faits et extraits distincts
- **WHEN** une réponse combine fiche de site et littérature
- **THEN** les résultats de `fiche_site` et de `chercher_litterature` restent des sorties d'outils distinctes

### Requirement: Relecture d'un passage
Le serveur SHALL exposer `GET /api/literature/passages/:id` renvoyant le passage complet, son document, sa page et ses liens, et 404 pour un identifiant inconnu.

#### Scenario: Passage connu
- **WHEN** l'interface demande un `passage_id` cité
- **THEN** elle reçoit le texte complet, le titre du document et la page

#### Scenario: Passage inconnu
- **WHEN** l'identifiant n'existe pas
- **THEN** la réponse est 404
