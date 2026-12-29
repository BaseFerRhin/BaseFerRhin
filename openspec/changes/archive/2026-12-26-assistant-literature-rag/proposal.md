## Why

L'assistant ne connaît que le graphe Neo4j : les notices CAG y figurent comme texte brut rattaché à un site, mais le reste de la littérature (CAG Bas-Rhin en PDF de 735 pages, CAG 68, textes OCR Gallica) est inexploitable. Les archéologues posent des questions de contexte (« que dit la littérature sur le mobilier de tel site ? ») qui reçoivent aujourd'hui « non documenté ». Il faut ouvrir ce corpus à l'assistant sans polluer le graphe de référence et sans sortir les données de la machine.

## What Changes

- Pipeline d'indexation locale : découpage des textes OCR en passages, embeddings multilingues (français, allemand) calculés par Ollama, stockage vectoriel embarqué (recommandation motivée dans `design.md`).
- Rattachement des passages aux `site_id` par des liens portant méthode, score et provenance (EXTRACTED / INFERRED / AMBIGUOUS).
- Nouvel outil `chercher_litterature` ; les réponses combinent faits du graphe et extraits cités (document, page, passage), vérifiés par le contrôle de citations existant.
- Extraction automatique de relations, stockée dans un magasin **séparé** du graphe de référence, toujours marquée selon sa provenance, jamais fusionnée. Évaluation de Graphify comme option, repli sur une extraction maison.
- L'interface distingue visuellement « fait du graphe » et « extrait de texte, à vérifier ».
- Le jeu d'évaluation gagne une catégorie `litterature` (rappel de la recherche et score de réponse), avec une baseline avant RAG.

Hors périmètre : validation automatique des relations inférées, changement de modèle de chat, écriture dans DuckDB ou dans le graphe Neo4j de référence, tout service distant (sauf décision documentée dans `design.md`).

## Capabilities

### New Capabilities
- `literature-indexing`: registre des documents, découpage en passages tracés (document, page, offsets), embeddings locaux, index vectoriel et plein texte, ré-indexation idempotente.
- `literature-site-links`: liens passage → site_id avec méthode, score, provenance ; gestion des homonymes (AMBIGUOUS).
- `literature-search-tool`: outil `chercher_litterature` (schéma, résultats traçables, lecture seule) et endpoint de relecture d'un passage.
- `inferred-relations`: extraction de relations avec preuve textuelle et provenance, magasin séparé du graphe de référence, interdiction de fusion.
- `literature-ui-provenance`: distinction visuelle fait du graphe / extrait de texte à vérifier, cartes d'extraits, badges INFERRED et AMBIGUOUS.

### Modified Capabilities
- `assistant-grounding`: les identifiants de passages deviennent des citations valides et sont vérifiés contre les résultats d'outils du tour.
- `assistant-eval`: nouvelle catégorie `litterature`, métrique de rappel de recherche, borne maximale de questions relevée.

## Impact

- Code : nouveau paquet Python `src/literature/` (indexation, liens, extraction) ; `web/server/literature.js` (lecture de l'index) ; `web/server/assistant-tools.js`, `assistant.js`, `grounding.js` ; `web/src/components/Assistant.tsx` et CSS ; `web/tests/eval/` (questions, scorer).
- Données : nouveau dossier `data/literature/` (index vectoriel, registre, relations), ignoré par git ; ~10 000 passages attendus (quelques centaines de Mo au plus).
- Dépendances : modèle d'embedding Ollama (`bge-m3`, à tirer), `lancedb` côté Python et Node. Disque libre limité (34 Go) : pas de modèle volumineux ajouté.
- Contraintes : traitement 100 % local ; le graphe Neo4j et DuckDB ne reçoivent aucune écriture.
- Risque : qualité de l'OCR (CAG scanné) et capacité du modèle 3B à exploiter des extraits ; mesurés par l'évaluation.
