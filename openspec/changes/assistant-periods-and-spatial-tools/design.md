## Context

L'assistant (`web/server/assistant.js` + `assistant-tools.js`) expose des outils
paramétrés Zod en lecture seule (Neo4j pour le graphe, DuckDB pour la base principale).
Deux richesses existent déjà et ne sont pas exposées à l'assistant :

1. **La normalisation chronologique** : `src/domain/normalizers/periode.py`
   (`PeriodeNormalizer`) et `datation_parser.py` (`DatationParser`) convertissent un
   texte brut en `(Periode, sous_periode, debut, fin)`. Elles s'appuient sur un
   référentiel JSON unique : `data/reference/periodes.json` (périodes, sous-périodes
   avec bornes en années, motifs FR/DE, `sub_period_regex`). Ce référentiel couvre déjà
   « premier âge du Fer », « Hallstatt final », « Ha D », « LT D »… mais **pas la
   notation en siècles** (« VIe s. av. J.-C. ») ni les variantes **sans accents**.
2. **Le spatial DuckDB** : `web/server/index.js` ouvre `sites.duckdb` en `READ_ONLY`
   (`@duckdb/node-api`) avec `haversineM()`, `distanceAuRhinM()` et `RHIN_PROXY_LINE`
   (proxy **documenté** du Rhin, Bâle → Mannheim). Des endpoints `/api/spatial/*`
   (density, altitude, hydro, neighbors) existent déjà. **La base ne porte aucune couche
   rivières** : « le long d'un cours d'eau » ne peut être qu'un proxy, à labeler comme
   tel — jamais une donnée hydro mesurée inventée.

Contraintes du projet : aucune écriture DuckDB/Neo4j depuis l'UI ni l'assistant ; aucune
donnée inventée ; mini-rendu maison (pas de dépendance lourde) ; test de référence avec
`llama3.2:3b`.

## Goals / Non-Goals

**Goals:**
- Exposer la normalisation chronologique existante à l'assistant (variants → période
  canonique + bornes), siècles et accents compris.
- Exposer des outils spatiaux DuckDB lecture seule (rayon point/site, cours d'eau proxy,
  entre localités) avec des tests sur jeu de données connu.
- Exposer un outil d'agrégation avec mini-graphique dans le panneau assistant.
- Étendre le jeu d'évaluation (questions chronologiques, spatiales, agrégation).

**Non-Goals:**
- Couche rivières réelle (donnée hydro mesurée) — hors périmètre, la base n'en a pas.
- Changement de modèle, RAG, écriture dans une base.
- Refonte des outils existants (`sites_dans_rayon` Neo4j est conservé).

## Decisions

### D1 — `normaliser_periode` : module Node lisant `periodes.json` (pas de pont Python)

L'assistant est Node ; la logique existante est Python mais **les deux lisent le même
référentiel JSON** (`periodes.json`). Décision : un module `web/server/periods.js` qui
lit ce référentiel et implémente la normalisation (motifs + `sub_period_regex` + bornes),
miroir fidèle de `periode.py`/`datation_parser.py`.

- *Pourquoi pas un pont Python (subprocess/HTTP)* : latence (200–300 ms/appel), nouvelle
  dépendance runtime, complexité. Le module Node est natif et instantané.
- *Pourquoi pas réécrire librement* : `periodes.json` reste la **source unique** ; les
  bornes sont identiques par construction. Une **parité testée** (JS vs Python sur les
  mêmes variantes) élimine le risque de divergence.
- **Alternatives écartées** : pont Python (rejetté pour la latence/dépendance) ;
  précalcul (impossible : entrées en texte libre non bornées).

### D2 — Extension du référentiel : siècles + accents

Les motifs actuels ne couvrent ni « VIe s. av. J.-C. » ni « premier age du fer » (sans
accent). Décision : étendre `periodes.json` (et le miroir JS) :
- **Siècles** : parsing « {roman} s. av. J.-C. / J.-C. » → intervalle d'années → période
  contenant l'intervalle (ex. « VIe s. av. J.-C. » = −600…−501 → Hallstatt, sous-période
  Ha D2/D3). Le résultat porte la période canonique + bornes, sans inventer de sous-période
  si le siècle déborde.
- **Accents** : normalisation (fold) des motifs et de l'entrée avant comparaison, pour que
  « age du fer » matche « âge du Fer ».

### D3 — Outils spatiaux : DuckDB lecture seule, proxy assumé

Trois outils dans `assistant-tools.js`, requêtes DuckDB `READ_ONLY` :
- `sites_autour_de` : rayon autour d'un **point** (`latitude`/`longitude`) **ou d'un
  site** (`site_id` → ses coordonnées). Distance `haversineM()`, tri par distance,
  `exclus_sans_coordonnees` compté à part (jamais supprimé en silence).
- `sites_le_long_cours_eau` : distance au **proxy documenté** du Rhin
  (`distanceAuRhinM()` / `RHIN_PROXY_LINE`). La réponse **porte explicitement** qu'il s'agit
  d'un proxy ; pour un autre cours d'eau (Ill, Neckar…) la base n'a pas de donnée →
  « non documenté » (jamais inventé).
- `sites_entre_localites` : **couloir** entre deux localités — buffer autour du segment
  [A, B] avec un rayon configurable (voir Open Questions).

- *Relation avec `sites_dans_rayon` (Neo4j)* : conservé (il fonctionne, testé). Les nouveaux
  outils DuckDB sont ceux de l'assistant pour le rayon site/cours d'eau/localités ; une
  éventuelle fusion est reportée (hors périmètre).

### D4 — Agrégation + mini-graphique sans dépendance

`agreger_sites` (`groupe: periode | type | zone`) : `GROUP BY` DuckDB (motif déjà présent
dans `/api/spatial/density`), `COUNT(DISTINCT site_id)` pour les périodes (un site avec
plusieurs phases d'une même période compte une fois). Rendu dans `Assistant.tsx` :
**barres SVG inline** (hauteur ∝ compte), aucune dépendance (cohérent avec le mini-rendu
maison du guide). Les valeurs absentes (zone inconnue) sont signalées, jamais zéro inventé.

### D5 — Tests spatiaux sur jeu de données connu

Les requêtes spatiales sont testées unitaires sur un **jeu connu figé** (quelques sites aux
coordonnées et distances attendues calculées à la main / par haversine indépendante), plus
des questions d'évaluation. La lecture seule est vérifiée (`access_mode: READ_ONLY` déjà
posée ; aucun mot-clé d'écriture dans les requêtes).

## Risks / Trade-offs

- [Divergence JS ↔ Python] → `periodes.json` source unique + test de parité sur les mêmes
  variantes ; bornes identiques par construction.
- [« Cours d'eau » hors Rhin proxy] → réponse « non documenté » + label proxy explicite ;
  jamais de tracé inventé.
- [« Entre deux localités » ambigu] → couloir paramétré proposé ; voir Open Questions.
- [Siècles débordant sur deux périodes] → la période canonique est celle qui contient le
  siècle ; si ambigu, la plus large + aucune sous-période inventée.
- [Mini-graphique lisible au clavier] → barres SVG avec `role="img"` + texte alternatif
  (comptes), comme les badges de confiance.

## Migration Plan

Additif : nouveaux outils + module `periods.js` + extension de `periodes.json`. Aucun
changement destructif (`sites_dans_rayon` conservé). Rollback : retirer les outils de la
liste de l'assistant. Le référentiel étendu reste compatible (motifs ajoutés, aucun
motif supprimé).

## Décisions retenues (valeurs par défaut)

Les questions ouvertes sont tranchées par les valeurs par défaut recommandées :

1. **« Entre deux localités » → couloir.** `sites_entre_localites` renvoie les sites dont la
   distance au **segment [A, B]** est inférieure au rayon (buffer autour du segment), triés par
   distance au segment. Le rayon est paramétré (borné). Une zone rectangulaire ou « le long de
   l'itinéraire » n'est pas retenue (le couloir est la lecture la plus fidèle de « entre deux
   localités »).
2. **Cours d'eau → proxy du Rhin uniquement.** La base ne portant aucune couche rivières,
   « le long d'un cours d'eau » = distance au **proxy documenté** du Rhin (`RHIN_PROXY_LINE`),
   avec label proxy explicite. Pour un autre cours d'eau (Ill, Neckar…) : **« non documenté »**,
   aucun tracé ni distance inventé.
3. **Parité JS ↔ Python → test unitaire Node.** Le test de parité (mêmes variantes → même
   période/sous-période/bornes) suffit en test unitaire Node ; il exécute la logique Python
   (via `python3`) pour comparer. Pas de job CI dédié (la parité est vérifiée à chaque `npm test`).
4. **`agreger_sites` par zone → `region_admin` / `pays`.** « Zone » = les colonnes existantes
   `region_admin`/`pays` de DuckDB. Les zones archéologiques (hors base) ne sont pas retenues.