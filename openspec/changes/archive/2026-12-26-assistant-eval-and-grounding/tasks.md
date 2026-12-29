## 1. Fondations

- [x] 1.1 Extraire les outils existants dans `web/server/assistant-tools.js` (fonctions pures + schémas Zod), sans changer le comportement
- [x] 1.2 Charger le vocabulaire réel (périodes, types, pays) du graphe pour construire les enums, avec repli statique
- [x] 1.3 Ajouter la dépendance `yaml` et le script `eval` dans `web/package.json`

## 2. Outils paramétrés (assistant-query-tools)

- [x] 2.1 Implémenter `sites_par_periode` avec `total` exact et `limite`
- [x] 2.2 Implémenter `sites_par_type`
- [x] 2.3 Implémenter `sites_dans_rayon` (distance, tri, `exclus_sans_coordonnees`)
- [x] 2.4 Implémenter `sources_du_site` (Source + Ref avec `file`)
- [x] 2.5 Reprendre `fiche_site` dans le module et valider `site_id`
- [x] 2.6 Retirer `cypher_lecture` de `assistant.js` et mettre à jour le prompt système (liste d'outils, règles)
- [x] 2.7 Tests unitaires : entrées valides et invalides, limites, site sans source, lecture seule (aucun mot-clé d'écriture dans les requêtes)

## 3. Confiance (assistant-confidence-badges)

- [x] 3.1 Créer `web/server/confidence.js` avec règles datation large, probable, doublon fusionné et seuil configurable
- [x] 3.2 Valider avec l'équipe le proxy « probable » / « doublon fusionné » (voir questions ouvertes de `design.md`)
- [x] 3.3 Joindre `confiance` aux sorties de `fiche_site`, `sites_par_*`, `sites_dans_rayon`, `recherche_sites`
- [x] 3.4 Tests unitaires de chaque règle, y compris le cas sans réserve
- [x] 3.5 Composant badge dans `web/src/components/Assistant.tsx` (libellé texte, infobulle clavier, dérivé des résultats d'outils)

## 4. Citations obligatoires (assistant-grounding)

- [x] 4.1 Créer le registre de citations du tour, alimenté par les résultats d'outils
- [x] 4.2 Créer `web/server/grounding.js` : extraction des `SITE-…`, validation contre le registre, détection de réponse factuelle
- [x] 4.3 Mettre en tampon le texte final dans `chat`, valider, puis émettre le texte ou « non documenté » ; journaliser les rejets
- [x] 4.4 Répondre « non documenté » directement quand aucun résultat d'outil exploitable n'existe
- [x] 4.5 Afficher un indicateur « vérification des sources… » dans l'UI
- [x] 4.6 Tests unitaires : id inventé, absence de citation, réponse non factuelle, résultat vide

## 5. Jeu et runner d'évaluation (assistant-eval)

- [x] 5.1 Rédiger 30 à 50 questions dans `web/tests/eval/questions.yaml` (6 catégories, au moins 3 par catégorie, dont des pièges `hors_graphe`), attendus tirés du graphe et relus
- [x] 5.2 Écrire le validateur de fichier (ids uniques, catégories, bornes)
- [x] 5.3 Runner couche A (`--tools-only`) : oracle par question, comparaison déterministe
- [x] 5.4 Runner couche B : appel de `chat` avec `llama3.2:3b`, `temperature` 0, seed fixe, lecture du flux, notation (valeurs, outil, citations, « non documenté »)
- [x] 5.5 Rapport : score par catégorie, option `--runs N` et `--min`, JSON sous `web/tests/eval/results/` avec métadonnées de reproductibilité
- [x] 5.6 Ajouter `web/tests/eval/results/` au `.gitignore`
- [x] 5.7 Consigner la baseline dans `web/tests/eval/BASELINE.md`

## 6. Vérification finale

- [x] 6.1 `cd web && npm test` passe (y compris le test chat existant)
- [x] 6.2 `npm run eval -- --tools-only` passe à 100 % sur la couche A
- [x] 6.3 Deux exécutions de `npm run eval` avec `llama3.2:3b` donnent des scores cohérents (écart documenté)
- [x] 6.4 Contrôle manuel : aucune réponse factuelle sans citation ni badge sur un échantillon de 10 questions
- [x] 6.5 Mettre à jour `README.md`/docs de l'assistant (outils, `npm run eval`)
