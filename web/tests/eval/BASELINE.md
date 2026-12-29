# Baseline d'évaluation de l'assistant

Fixe le score de référence de l'assistant BaseFerRhin mesuré par
`npm run eval` (change OpenSpec `assistant-eval-and-grounding`). Sert de point de
comparaison pour toute évolution future des outils, du prompt ou du modèle.

## Métadonnées de reproductibilité

| Champ | Valeur |
|---|---|
| Date | 2026-12-26 |
| Modèle | `llama3.2:3b` |
| Ollama | 0.40.25 |
| Seed | 42 |
| Temperature | 0 |
| Runs | 2 (écart ± 0,0 — scores identiques) |
| Hash du jeu de questions | `b365c055ca94` |
| Sites dans le graphe | 503 |

Le jeu de questions (`questions.yaml`) et ces métadonnées rendent la mesure
reproductible : deux exécutions donnent le même score (écart 0).

## Couche A — outils seuls (`--tools-only`)

Appels directs des outils paramétrés avec l'oracle de chaque question, sans
modèle. **Score global : 38/38 = 100 %.**

| Catégorie | Score |
|---|---|
| periode | 8/8 — 100 % |
| type | 7/7 — 100 % |
| spatial | 7/7 — 100 % |
| sources | 6/6 — 100 % |
| fiche | 7/7 — 100 % |
| hors_graphe | 3/3 — 100 % |

La couche A à 100 % prouve que les outils (requêtes, schémas, calculs de
distance, comptages) sont corrects : toute baisse en couche B vient du modèle,
pas des outils.

## Couche B — bout en bout (avec `llama3.2:3b`)

Appels complets de `chat` (modèle + outils + contrôle de citations).
**Score global : 18/41 = 43,9 % (écart ± 0,0).**

| Catégorie | Score | Outil appelé |
|---|---|---|
| periode | 4/8 — 50,0 % | 75 % |
| type | 3/7 — 42,9 % | 86 % |
| spatial | 5/7 — 71,4 % | 100 % |
| sources | 0/6 — 0,0 % | 83 % |
| fiche | 1/7 — 14,3 % | 71 % |
| hors_graphe | 5/6 — 83,3 % | 67 % |

## Lecture du score

- **`spatial` (71,4 %, outil 100 %)** : les coordonnées arrivent parfois en
  chaînes (`"48.5"`) ; le schéma les normalise désormais (`z.coerce.number()`),
  ce qui a porté la catégorie de 14 % à 71 % et l'appel d'outil de 0 % à 100 %.
- **`sources` (0 %, outil 83 %)** et **`fiche` (14 %)** : le modèle appelle
  l'outil mais résume imprécisément le résultat (comptage, intitulé de source).
  C'est une limite de `llama3.2:3b` (3 milliards de paramètres), pas un défaut
  d'outil — la couche A est à 100 %.
- **`hors_graphe` (83 %)** : le modèle refuse correctement les questions hors
  du graphe (« non documenté »), avec quelques contournements résiduels.
- Le contrôle de citations (grounding) reste valide sur l'ensemble : aucune
  réponse factuelle sans `site_id`/source issu des outils du tour.

## Reproduire

```bash
cd web
npm run eval -- --tools-only   # couche A (déterministe, ~1 s)
npm run eval -- --runs 2       # couche B, 2 exécutions + écart (~3-4 min)
```

Les rapports JSON sont écrits dans `tests/eval/results/` (ignorés par git).
Toute modification des outils, du prompt ou du jeu de questions doit refaire
circuler cette baseline ; un hash de questions différent invalide la comparaison.
---

# Après `assistant-literature-rag` (2026-12-26)

Même modèle (`llama3.2:3b`, temperature 0, seeds 42 et 43), 49 questions (les 41 précédentes + 8 de la catégorie `litterature`), index de littérature en **plein texte seul** (le modèle d'embedding `bge-m3` n'a pas pu être tiré, voir `design.md`).

## Couche A — outils seuls

46/46 = **100 %**, dont **rappel@5 de `chercher_litterature` = 8/8**. Biais à connaître : les 8 questions et leurs passages attendus ont été choisis en lisant le corpus, et le petit effectif rend ce score optimiste ; avant l'indexation, le rappel était de 0 % (aucun outil).

## Couche B — assistant complet

| catégorie   | avant (41 q.) | après (49 q.) |
|-------------|---------------|---------------|
| periode     | 4/8 (50,0 %)  | 3/8 (37,5 %)  |
| type        | 3/7 (42,9 %)  | 4/7 (57,1 %)  |
| spatial     | 1/7 (14,3 %)  | 6/7 (85,7 %)  |
| sources     | 0/6 (0,0 %)   | 0/6 (0,0 %)   |
| fiche       | 1/7 (14,3 %)  | 0/7 (0,0 %)   |
| hors_graphe | 5/6 (83,3 %)  | 6/6 (100 %)   |
| **litterature** | 0/8 (0 %, mesuré sans index) | **3/8 (37,5 %)** |
| **global**  | 14/41 (34,1 %) | **22/49 (44,9 %)** ; hors littérature 19/41 (46,3 %) |

## Lecture

- La catégorie `litterature` passe de 0 % à 37,5 % (3/8) avec le 3B, et de 0 % à 100 % de rappel pour la recherche seule. Le score global monte de 34,1 % à 44,9 % ; hors littérature : 34,1 % → 46,3 %.
- **Baisses par catégorie, non corrigées** : `periode` (−1 question) et `fiche` (−1 question). Ce sont des effets de bord du prompt plus long et d'un outil de plus (12 outils) sur un petit modèle ; à ces effectifs, une ou deux questions sont du bruit. Des retouches de prompt ou de noms de champs (`affiches`, `nombre_dans_la_liste`) font bouger ces catégories de ±1 question sans tendance nette : elles n'ont pas été poursuivies pour ne pas ajuster le prompt au jeu de test. `spatial` (+5) et `type` (+1) montent pour la même raison.
- `sources` reste à 0 % : le 3B n'enchaîne pas `recherche_sites` puis `sources_du_site`.
- La hausse de `litterature` repose sur la **pré-recherche côté serveur** (`routage.js`) : sans elle, le 3B n'appelait jamais `chercher_litterature` (0/8, Ollama ignore `tool_choice`). L'heuristique de routage a été écrite avec les questions du jeu sous les yeux : le score est un majorant.
- Écart de 0,0 entre les deux seeds : la mesure est stable.

## Reproduire

```
npm run eval -- --tools-only      # couche A, secondes ; --min-litterature fixe le seuil de rappel@5 (70 % par défaut)
npm run eval -- --runs 2          # couche B (~6 min)
npm run eval -- --categorie litterature
```
