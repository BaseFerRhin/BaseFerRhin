## Why

L'assistant comprend déjà les requêtes paramétrées de base (période, type, rayon,
sources, fiche) mais pas le **vocabulaire chronologique** des archéologues (« Ha D »,
« Hallstatt final », « VIe s. av. J.-C. », « premier âge du Fer ») ni les **questions
spatiales** (rayon autour d'un site, le long d'un cours d'eau, entre deux localités).
La logique de normalisation existe déjà côté Python (`src/domain/normalizers/periode.py`,
`datation_parser.py`, référentiel `data/reference/periodes.json`) et la base DuckDB est
déjà ouverte en lecture seule avec des agrégations spatiales — il s'agit de l'exposer à
l'assistant sans réinventer rien.

## What Changes

- Nouvel outil `normaliser_periode` : expose la logique existante de normalisation
  chronologique. Les variantes d'une même période (« Ha D », « Hallstatt final »,
  « VIe s. av. J.-C. », « premier âge du Fer ») renvoient la **même période canonique**
  avec ses bornes en années. Étend le référentiel à la **notation en siècles** et à la
  **normalisation des accents** (absentes des motifs actuels).
- Nouvels outils spatiaux sur **DuckDB en lecture seule** : `sites_autour_de` (rayon
  autour d'un point *ou* d'un site), `sites_le_long_cours_eau` (distance au **proxy
  documenté** du Rhin — la base ne porte aucune couche rivières), `sites_entre_localites`
  (couloir entre deux localités). Réutilise `haversineM()` / `distanceAuRhinM()` /
  `RHIN_PROXY_LINE` déjà présents.
- Nouvel outil d'agrégation `agreger_sites` (comptes par période, type ou zone) avec
  **rendu en mini-graphique** (barres) dans le panneau assistant, sans dépendance ajoutée.
- Jeu d'évaluation étendu : questions chronologiques, spatiales et d'agrégation ;
  la borne de `assistant-eval` (30–50) est relevée pour les accueillir.
- **Lecture seule stricte** : aucune écriture dans DuckDB ni Neo4j (règle du projet) ;
  toute donnée absente (autre cours d'eau que le Rhin proxy, localité hors zone) est
  signalée « non documenté », jamais inventée.

## Capabilities

### New Capabilities
- `assistant-period-normalization` : outil `normaliser_periode` — variantes
  chronologiques → période canonique + bornes en années, siècles et accents gérés.
- `assistant-spatial-tools` : outils spatiaux DuckDB lecture seule — rayon autour d'un
  point ou d'un site, le long d'un cours d'eau (proxy documenté), entre deux localités.
- `assistant-aggregation` : outil `agreger_sites` — comptes par période/type/zone +
  mini-graphique dans le panneau assistant.

### Modified Capabilities
- `assistant-eval` : la borne du jeu de questions passe de 30–50 à 30–60 pour accueillir
  les questions chronologiques, spatiales et d'agrégation (les catégories existantes
  `periode` et `spatial` sont réutilisées ; aucune catégorie supprimée).

## Impact

- Code serveur : nouveau module `web/server/periods.js` (normalisation, lecture de
  `data/reference/periodes.json`) ; outils ajoutés dans `web/server/assistant-tools.js` ;
  requêtes DuckDB lecture seule dans `web/server/index.js` (ou module dédié).
- Interface : `web/src/components/Assistant.tsx` (mini-graphique d'agrégation) ;
  styles dans `web/src/index.css`.
- Référentiel : `data/reference/periodes.json` (motifs siècles + accents) — source unique
  partagée avec la logique Python.
- Tests : `web/tests/` (normalisation, outils spatiaux avec jeu de données connu,
  agrégation, lecture seule) ; `web/tests/eval/questions.yaml` (nouvelles questions).
- Dépendances : aucune (DuckDB `@duckdb/node-api` déjà présent ; mini-graphique en SVG
  maison). Neo4j et Ollama inchangés. Aucune écriture dans une base.