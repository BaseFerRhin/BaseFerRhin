## Why

L'assistant (`web/server/assistant.js`, Ollama + AI SDK + assistant-ui) répond aujourd'hui sans garde-fou mesurable : le prompt interdit d'inventer, mais rien ne le vérifie. `cypher_lecture` laisse le modèle (llama3.2:3b en test) écrire du Cypher libre, ce qui est la première source d'erreurs, et les réponses n'indiquent ni leur source ni leur degré de certitude. Il faut rendre la fiabilité mesurable et la faire respecter par le code, avant d'ajouter la moindre fonctionnalité.

## What Changes

- Ajout d'un jeu d'évaluation versionné (30 à 50 questions d'archéologues, `web/tests/eval/questions.yaml`) et d'un runner `npm run eval` qui produit un score par catégorie, reproductible avec `llama3.2:3b`.
- Citations obligatoires : un contrôle côté serveur vérifie que chaque site_id cité provient d'un résultat d'outil du tour en cours, et que toute réponse factuelle porte au moins une citation (site_id ou source). Sinon la réponse est remplacée par « non documenté ».
- Remplacement du Cypher libre par cinq outils paramétrés en lecture seule, à schéma Zod strict : `sites_par_periode`, `sites_par_type`, `sites_dans_rayon`, `sources_du_site`, `fiche_site`.
- **BREAKING** (interne) : l'outil `cypher_lecture` est retiré de l'assistant. `recherche_sites`, `notice_text`, `apercu_graphe`, `sites_par_critere`, `ouvrir_site` et `filtrer_carte` sont conservés, car ils sont déjà paramétrés et nécessaires à l'interface (carte).
- Signalement de l'incertitude : les outils calculent côté serveur un niveau de confiance (datation large, site « probable », doublon fusionné) que l'interface affiche en badge à côté de chaque site cité.

Hors périmètre : RAG sur PDF, changement de modèle, écriture dans une base (DuckDB ou Neo4j).

## Capabilities

### New Capabilities
- `assistant-eval`: jeu de questions versionné, format de la réponse attendue, runner `npm run eval`, score par catégorie, reproductibilité.
- `assistant-grounding`: citations obligatoires, validation des site_id cités, réponse « non documenté » en l'absence de source.
- `assistant-query-tools`: outils paramétrés en lecture seule remplaçant le Cypher libre, avec schémas validés.
- `assistant-confidence-badges`: calcul serveur des indicateurs d'incertitude et rendu en badges dans le chat.

### Modified Capabilities
<!-- Aucune : `openspec/specs/` ne contient pas encore de spec existante. -->

## Impact

- Code : `web/server/assistant.js` (outils, prompt, post-contrôle), nouveaux modules `web/server/assistant-tools.js`, `web/server/grounding.js`, `web/server/confidence.js` ; `web/src/components/Assistant.tsx` (badges) ; `web/tests/eval/` (questions, runner, scorer) ; `web/package.json` (script `eval`, dépendance `yaml`).
- Tests : `cd web && npm test` doit rester vert ; nouveaux tests unitaires sans LLM pour les outils, le contrôle de citations et la confiance.
- Dépendances : Neo4j et Ollama locaux (inchangés). Aucune écriture, aucune migration de données.
- Risque principal : le graphe n'a pas de champ « probable » ni « doublon fusionné » explicite. La règle de dérivation est à valider (voir `design.md`, questions ouvertes).
