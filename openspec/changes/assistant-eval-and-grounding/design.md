## Context

`web/server/assistant.js` expose neuf outils au modèle via l'AI SDK, dont `cypher_lecture`, filtré par une simple regex de mots interdits (contournable, par exemple `CALL ... ` ou procédures APOC). Les réponses sont streamées telles quelles : rien ne vérifie que les `SITE-…` cités existent. Le graphe Neo4j (503 sites en test) porte `Site`, `Phase`, `Source`, `Ref` (cag67, cag68, arkeogis, geo) et les vocabulaires `Nature`/`Period`. Contraintes du projet : aucune mutation de DuckDB depuis l'UI, aucune donnée inventée. Le test de référence utilise `llama3.2:3b`, un petit modèle peu fiable en appel d'outils.

## Goals / Non-Goals

**Goals:**
- Un score de fiabilité mesurable et reproductible, par catégorie.
- Des garanties appliquées par le code (et non par le prompt) : citation, lecture seule, entrées validées.
- Une incertitude visible dans l'interface.

**Non-Goals:**
- RAG sur PDF, changement de modèle, écriture dans les bases.
- Nouvelles fonctionnalités de l'assistant.

## Decisions

### D1. Les outils vivent dans un module séparé, exécutables sans LLM
`assistant-tools.js` exporte des fonctions pures `(params) → résultat` plus leurs schémas Zod ; `assistant.js` ne fait que les envelopper avec `tool()`. Cela permet de tester les outils directement et de séparer l'évaluation du **retrieval** de celle du **modèle**.
*Alternative écartée :* tester uniquement via le chat. Trop non déterministe pour diagnostiquer une régression.

### D2. Cypher paramétré, jamais interpolé
Chaque outil contient une requête fixe avec `$param`. Les valeurs libres (période, type, pays) sont validées par `z.enum` sur des listes statiques du vocabulaire du graphe (donne au petit modèle des valeurs autorisées explicites) ; un test échoue si ces listes divergent du graphe. La lecture seule est garantie par des requêtes fixes, un garde-fou d'exécution (`lire()` refuse tout mot-clé d'écriture ou `CALL`) et un test sur toutes les requêtes.
Outils :
- `sites_par_periode({periode, pays?, limite≤100})` : sur `Phase.periode`.
- `sites_par_type({type_site, pays?, limite≤100})`.
- `sites_dans_rayon({latitude, longitude, rayon_km (0,50], limite≤100})` : `point.distance` sur `Site.latitude/longitude`, résultats triés avec `distance_m`.
- `sources_du_site({site_id})` : `Source` et `Ref` (avec `file`).
- `fiche_site({site_id})` : existant, repris tel quel et enrichi du bloc `confiance`.
Les sites sans coordonnées sont exclus de `sites_dans_rayon` et comptés dans `exclus_sans_coordonnees`, pour ne pas fausser un dénombrement.
`recherche_sites`, `notice_text`, `apercu_graphe`, `sites_par_critere`, `ouvrir_site`, `filtrer_carte` restent (déjà paramétrés). `cypher_lecture` est supprimé.

### D3. Citations vérifiées par le serveur, pas par le prompt
Chaque résultat d'outil enregistre dans un `GroundingLedger` du tour les `site_id` et `source_id`/`Ref.file` renvoyés. Après génération du texte final, `grounding.js` :
1. extrait les `SITE-…` du texte ; tout id absent du ledger est invalide ;
2. détecte une réponse « factuelle » (contient un nombre, un `SITE-`, une période ou une commune présents dans le ledger, ou n'est pas un refus) ;
3. exige au moins une citation valide (site_id ou source) pour une réponse factuelle.
En cas d'échec : le texte est remplacé par « non documenté » avec la raison (ids rejetés, absence de donnée).
**Affinage :** si la réponse est factuelle, ne porte aucun identifiant, mais que les outils ont bien renvoyé des sites (cas fréquent du 3B, qui nomme les sites sans écrire leur `site_id`), le serveur ajoute une ligne « Sources : `SITE-…` » construite uniquement à partir des sites renvoyés par les outils (ceux nommés dans le texte, sinon les 5 premiers). « Non documenté » est donc réservé à l'absence réelle de source.
**Conséquence de streaming :** pour valider avant d'afficher, le texte final est mis en tampon et émis après contrôle (les appels d'outils restent visibles en direct). C'est un compromis de latence assumé ; l'alternative (corriger après coup) afficherait brièvement une affirmation non vérifiée.
Si aucun outil n'a renvoyé de résultat, la réponse est « non documenté » sans appel supplémentaire au modèle.
*Alternative écartée :* demander au modèle de s'auto-vérifier. Peu fiable avec un 3B.

### D4. Confiance calculée en code, rendue par l'UI à partir des données
`confidence.js` produit, par site, `confiance: {niveau: 'haute'|'moyenne'|'faible', raisons: [...]}` à partir de règles déclaratives :
- **datation large** : aucune phase précise. Une phase est précise si sa période n'est pas « indéterminé » et si elle porte une sous-période (Ha D, LT C…) ou des bornes chiffrées d'au plus 150 ans (seuil configurable). Les bornes `datation_debut/fin` sont vides dans le graphe actuel, la sous-période fait donc foi ;
- **probable** : `verdict ∈ {à_vérifier, incohérent, non_recoupé, non_géolocalisé}` ou `precision_loc = centroïde`. `niveau_confiance` des sources n'est pas utilisé : il vaut « moyen » partout ;
- **doublon fusionné** : `variantes_nom` non vide, ou phase/source dont l'identifiant dérive d'un autre site_id (trace de la fusion lors du chargement).
Le serveur émet la confiance des `site_id` cités dans les métadonnées du message ; `Assistant.tsx` la lit (`metadata.custom.confiance`) et non le texte du modèle : il ne dépend donc pas de ce que le modèle choisit d'écrire.

### D5. Évaluation en deux couches
- **Couche A, outils (déterministe, sans LLM)** : la question porte un `oracle` (outil + paramètres) ; on vérifie que l'outil renvoie la réponse attendue. Détecte les régressions de graphe/requêtes.
- **Couche B, bout en bout (LLM)** : le runner appelle `chat` avec `llama3.2:3b`, `temperature: 0` et `seed` fixé, lit le flux et note : outil attendu appelé, valeurs attendues présentes (site_ids, nombre, période), citations valides, « non documenté » sur les questions sans réponse.
Format de question (YAML) : `id`, `categorie`, `question`, `attendu: {site_ids?, nombre?, periode?, non_documente?}`, `outil_attendu?`, `tolerance?`. Catégories : `periode`, `type`, `spatial`, `sources`, `fiche`, `hors_graphe` (pièges : questions sans réponse dans le graphe).
Score : par catégorie, part de questions réussies (strict) et rappel/précision pour les listes de site_ids ; rapport JSON + tableau console ; code de sortie non nul sous un seuil configurable (`--min`). Les attendus sont figés depuis le graphe courant ; le runner échoue si le nombre de sites diffère de la valeur du jeu (503), pour éviter les comparaisons sur des données changées.
Reproductibilité : le runner journalise modèle, version Ollama (`/api/version`), seed, hash du fichier de questions et date. Les sorties d'un petit modèle peuvent varier malgré `temperature 0` selon le matériel ; la couche B est donc exécutée N fois (défaut 3) avec score moyen et écart rapporté, et seule la couche A sert de barrière stricte.

### D6. `npm test` ne dépend pas de l'évaluation
Les nouveaux tests unitaires (outils, grounding, confiance) tournent avec `node --test tests/` et n'exigent pas Ollama (skip comme les tests existants si Neo4j est arrêté). `npm run eval` est séparé, pas dans `npm test`. Le test existant `chat llama : appelle recherche_sites` doit rester valable : `recherche_sites` est conservé.

## Risks / Trade-offs

- [llama3.2:3b appelle mal les outils] → enums explicites, descriptions courtes, moins d'outils ambigus ; la barrière de grounding transforme les échecs en « non documenté » plutôt qu'en erreur factuelle. Le score mesure honnêtement ce taux de refus.
- [Faux positifs du détecteur « réponse factuelle »] → heuristique conservatrice, couverte par des cas de test ; en cas de doute, on exige la citation.
- [Mise en tampon du texte final augmente la latence perçue] → indicateur « vérification des sources… » dans l'UI.
- [Règle « probable » / « doublon » dérivée d'un proxy] → règles isolées dans `confidence.js` avec tests, faciles à remplacer quand le graphe portera un champ explicite.
- [Retrait de `cypher_lecture` réduit la couverture de questions] → les questions non couvertes tombent en « non documenté » ; on les consigne dans la catégorie `hors_graphe` ou comme lacunes à traiter dans un futur outil.

## Migration Plan

1. Ajouter les modules et tests sans toucher au chat.
2. Brancher les nouveaux outils, retirer `cypher_lecture`, mettre à jour le prompt.
3. Activer le contrôle de citations et les badges.
4. Établir la baseline d'évaluation et la consigner dans `web/tests/eval/BASELINE.md`.
Retour arrière : réintroduire `cypher_lecture` (une entrée dans `tools`) ; aucune donnée n'est modifiée.

## Décisions retenues (valeurs par défaut recommandées)

Les trois questions ouvertes sont tranchées par les valeurs par défaut
recommandées, déjà en place dans `web/server/confidence.js` :

1. **« probable » / « doublon fusionné » — proxy conservé.** Le graphe ne porte
   pas de champ explicite ; on garde le proxy déterministe déjà utilisé :
   `verdict` douteux (`à_vérifier`, `incohérent`, `non_recoupé`,
   `non_géolocalisé`) ou `precision_loc = 'centroïde'` → « probable » ;
   `variantes_nom` non vides ou identifiants de phases/sources dérivés d'un
   autre `site_id` (fusion) → « doublon fusionné ». Ajouter un champ côté
   chargement est hors périmètre (exigerait un rechargement du graphe).

2. **Seuil « datation large » — 150 ans.** Une phase datée est jugée imprécise
   si ses bornes chiffrées dépassent 150 ans. Valeur qui dépasse un cycle
   complet de sous-périodes Hallstatt/La Tène (50–100 ans) : au-delà de 150 ans
   le datage est sans ambiguïté large, tandis qu'une occupation longue mais
   bien placée (Ha D → LT A) n'est pas signalée. Une sous-période nommée
   (Ha D, LT C…) suffit toujours à elle seule. Seuil configurable via
   `CONFIANCE_SEUIL_DATATION_ANS`.

3. **Comptages attendus — nombre de sites.** Les questions comptent des
   **sites** (dédupliqués par `site_id`), pas des phases : « Combien de sites
   ont au moins une phase Hallstatt ? » compte chaque site une fois, quel que
   soit le nombre de ses phases hallstattiennes. C'est cohérent avec l'oracle
   (`sites_par_periode`, `sites_par_type`) et avec la lecture archéologique.
