# Interfaces web

L'interface principale est l'**explorateur React** (`web/`). Les interfaces Dash et
Kepler.gl précédentes sont **dépréciées** (conservées pour compatibilité, voir §3).

## 1. Explorateur React (`web/`)

### Stack

- **React 18** + **Vite 6** + **TypeScript**
- **MapLibre GL JS** — fond OpenStreetMap raster (sans clé API, sans filigrane),
  teinté sombre pour rester dans le thème. Option : clé CARTO via `VITE_CARTO_KEY`
  (`web/.env.local`) pour des tuiles dark-matter propres
- **Express** + **@duckdb/node-api** — API REST en lecture seule sur DuckDB
- Police **Inter**, thème sombre archéologique

### Installation et lancement

```bash
cd web
npm install
npm run db:build      # génère/mett à jour la base DuckDB (build_duckdb.py)
npm run dev           # dev  → http://localhost:5177 (proxy /api → :3001)
npm run build         # build de production → web/dist
npm start             # prod → http://localhost:3001 (Express sert dist + API)
```

La base DuckDB est partagée avec l'ancien viewer : chemin par défaut
`src/keplergl/data/sites.duckdb`, surchargeable via la variable d'environnement
`DUCKDB_PATH`. Les références de sources y sont nettoyées (chemins relatifs).

### Architecture des modules

```
web/
├── src/
│   ├── main.tsx                 Point d'entrée React
│   ├── App.tsx                  Layout : header (onglets) + sidebar + carte + frise + tableau + détail
│   ├── theme.ts                 Thème + palettes TypeSite / Période + sous-périodes
│   ├── types.ts                 Types TypeScript partagés (Site, Phase, Source, Stats…)
│   ├── index.css                Thème sombre (variables CSS)
│   ├── state/
│   │   └── FiltersContext.tsx   Filtres partagés (période / type / pays / coloration)
│   └── components/
│       ├── SiteMap.tsx          Carte MapLibre + couche GeoJSON (circle layer)
│       ├── FiltersSidebar.tsx   Filtres latéraux
│       ├── ChronologyStrip.tsx  Frise chronologique (Ha C → LT D)
│       ├── SitesTable.tsx       Tableau triable / filtrable / paginé (12 lignes)
│       ├── SiteDetailPanel.tsx  Panneau de détail offcanvas (~380px)
│       ├── QualityReview.tsx    Vue « Qualité & vérification » (revue + audit trail)
│       ├── Saisie.tsx           Vue « Saisie » (formulaire + import/export + provenance)
│       ├── SpatialAnalysis.tsx  Vue « Analyse spatiale » (heatmap, densité, altitude,
│       │                        proxy hydrologique, voisinage — lecture seule)
│       ├── StatisticsDashboard.tsx Vue « Statistiques » (répartitions, frise
│       │                        d'occupation, richesse en sources, indicateurs
│       │                        de qualité — lecture seule)
│       ├── GraphExplorer.tsx    Vue « Graphe » (graphe complet Neo4j sur canvas
│       │                        « Carte graphe » + sous-graphe force-directed
│       │                        en SVG, navigation du voisinage — lecture seule)
│       ├── HelpGuide.tsx        Fenêtre « ? Aide » : guide utilisateur complet
│       │                        (docs/guide.md) rendu par mini-rendu maison
│       └── Assistant.tsx        Panneau latéral assistant (Ollama + Neo4j)
├── server/
│   ├── index.js                 API Express sur DuckDB (lecture seule)
│   ├── saisie.js                Saisie : dépôt de propositions, validation, import, export
│   ├── assistant.js             Flux de conversation assistant (AI SDK + Ollama)
│   ├── graph.js                 Routes graphe Neo4j (lecture seule, garde MATCH/RETURN)
│   └── neo4j.js                 Client HTTP Neo4j (lecture seule) pour l'assistant
├── tests/
│   ├── e2e.test.js              Tests de bout en bout (toutes les fonctionnalités Saisie)
│   ├── spatial.test.js          Tests analyse spatiale (instance isolée, port 3098)
│   ├── dashboard.test.js        Tests tableau de bord statistique (instance isolée, port 3097)
│   ├── graph.test.js            Tests explorateur graphe (instance isolée, port 3096 ;
│   │                            conditionnels — sautent proprement si Neo4j est arrêté)
│   └── assistant.test.js        Tests assistant (Neo4j + chat llama)
├── package.json
├── vite.config.ts               Proxy /api → :3001, port dev 5177
└── tsconfig.json
```

### API endpoints (Express)

| Route | Méthode | Description |
|---|---|---|
| `/api/sites` | GET | Tous les sites (JSON) |
| `/api/sites/geojson` | GET | GeoJSON FeatureCollection (WGS84) |
| `/api/phases` | GET | Toutes les phases |
| `/api/sources` | GET | Toutes les sources bibliographiques |
| `/api/stats` | GET | Statistiques agrégées (total, par type / période / pays / région administrative) |
| `/api/stats/sources` | GET | Richesse en sources : distribution du nombre de sources par site (lecture seule) |
| `/api/stats/quality` | GET | Indicateurs de qualité dérivés (% géolocalisé, % daté, % avec source) avec dénombrements — état figé de DuckDB |
| `/api/site/:siteId` | GET | Détail d'un site + phases + sources |
| `/api/review` | GET | Revue unifiée qualité/vérification (questions + sources + avant/après) |
| `/api/audit-trail` | GET | Audit trail (modifications + questions) |
| `/api/correction` | POST | Propose une correction de champ (avant/après) — journalisée, sans écrire dans DuckDB |
| `/api/saisie` | POST | Propose un **nouveau site** (provenance obligatoire) — statut « proposée » |
| `/api/import` | POST | Importe un fichier CSV / GeoJSON / JSON → propositions auditées (lignes valides / rejetées) |
| `/api/export` | GET | Exporte les sites en GeoJSON / CSV / JSON (lecture seule, périmètre `all`/`filtered`) |
| `/api/spatial/density` | GET | Densité de sites par `group=region\|periode\|type` (tri décroissant), filtres optionnels `periodes`/`types`/`pays` — lecture seule |
| `/api/spatial/altitude` | GET | Répartition par tranche d'altitude + sites **sans altitude signalés** (aucune valeur inventée) |
| `/api/spatial/hydro` | GET | Distance de chaque site au Rhin — **proxy documenté** (la base ne contient aucune donnée hydro) |
| `/api/spatial/neighbors` | GET | N sites les plus proches d'un site + distance (Lambert-93 ou haversine) |
| `/api/graph/health` | GET | Disponibilité Neo4j + comptages (nœuds par label, relations par type) — dégradation propre si l'instance est arrêtée |
| `/api/graph/subgraph` | GET | Sous-graphe d'un site + voisins (`site_id`, `depth=1\|2`) : phases, sources, références, vocabulaires — lecture seule |
| `/api/graph/neighbors` | GET | N nœuds voisins directs d'un site (`site_id`, `n`) — lecture seule |
| `/api/graph/all` | GET | Graphe complet (tous les nœuds + toutes les relations) pour la vue « Tous les sites » — lecture seule |

### Composants

#### Carte (`SiteMap.tsx`)

- MapLibre GL JS, fond OSM raster sans clé (teinte sombre par couche overlay ;
  CARTO dark-matter propre si `VITE_CARTO_KEY` est défini), centre 48.25°N / 7.7°E, zoom 7.5
- Couche GeoJSON native (circle layer), coloration selon le mode actif (type / période)
- Tooltip au survol (nom, type, période, commune, pays), clic → panneau de détail

#### Filtres (`FiltersSidebar.tsx` + `FiltersContext.tsx`)

| Filtre | Type | Comportement |
|---|---|---|
| Période | Checklist multi | Filtre par `periode` (vide = tous) |
| Type de site | Checklist multi | Filtre exact par `type_site` |
| Pays | Checklist (FR, DE, CH) | Filtre par `pays` (vide = tous) |
| Colorer par | Radio (type / période) | Change la coloration de la carte |

Les filtres mettent à jour carte + frise + tableau de façon synchrone (contexte React).

#### Frise chronologique (`ChronologyStrip.tsx`)

Barres horizontales pour 6 sous-périodes (Ha C, Ha D, LT A, LT B, LT C, LT D),
largeurs proportionnelles à la durée, couleurs Hallstatt / La Tène, compte de sites
par sous-période selon les filtres actifs.

#### Tableau des sites (`SitesTable.tsx`)

Tableau triable (clic sur les en-têtes), recherche texte native, pagination 12 lignes.
Clic sur une ligne → panneau de détail. Dédoublonnage par `site_id`.

#### Panneau de détail (`SiteDetailPanel.tsx`)

Offcanvas latéral (~380px) déclenché par clic carte ou tableau. Affiche tous les champs :
nom, variantes, type, commune, pays, coordonnées L93 et WGS84, précision, description,
surface, altitude, statut de fouille, phases (période, sous-période, datation) et sources
bibliographiques (références nettoyées). Fetch `/api/site/:siteId`.

Bouton **« Donnée brute (DuckDB) »** : ouvre une fenêtre modale (Échap ou clic sur
l'overlay pour fermer) montrant les **lignes DuckDB complètes** du site — tables
`sites` / `phases` / `sources` (`SELECT *`), valeurs absentes affichées telles
quelles (`null`), rien n'est inventé — plus le JSON brut repliable. Lecture
seule ; réutilisé partout où la fiche s'ouvre (carte, tableau, graphe).

#### Vue « Qualité & vérification » (`QualityReview.tsx`)

Bascule d'onglet dans le header (Explorateur / Qualité & vérification). Affiche :
- **Synthèse** : total sites, questions ouvertes, modifications, comptes par verdict ;
- **Filtres** : nature et période (extraites des métadonnées des sources) ;
- **Questions de revue** : chaque carte porte le site, la catégorie (coordonnées /
  géolocalisation / référence / période), le statut (`open`/`resolved`), la question,
  les lignes **avant → après**, les fichiers sources, et une **carte par source**
  (cag67 / cag68 / arkeogis / geo / source) avec toutes ses données : fichier,
  géocodeur, précision, distance, badges métadonnées (méthode, années, auteurs,
  occupation) et texte complet dépliable ;
- **Comparaison des notices CAG** : les notices cag67/cag68 d'une même commune côte
  à côte (4 max, le reste dans les cartes) ;
- **Correction** : formulaire sous la question avec sélecteur « d'après la ligne »
  (la source retenue est enregistrée dans `based_on`) ;
- **Suggestions de l'assistant** — bouton « ✨ Suggestion » sur chaque question :
  fenêtre qui interroge Ollama (`POST /api/suggest`) — le modèle propose des
  corrections de données **étayées uniquement par les sources fournies** (ligne
  brute DuckDB + références CAG / ArkeoGIS), avec justification et source citée.
  Il n'écrit rien : valider une suggestion enregistre une correction proposée via
  `POST /api/correction` (statut « proposée », piste d'audit) ; DuckDB reste en
  lecture seule. Sans source étayée, la fenêtre dit « aucune suggestion étayée »
  (rien n'est inventé). Une carte dont le site a une proposition en attente porte
  le badge « **proposition en attente** » : la question reste `open` tant que la
  correction n'est pas appliquée (étape déterministe distincte) ;
- **Audit trail** : les modifications déterministes appliquées (avant → après, resolved).

Lecture seule : aucune donnée n'est réécrite depuis cette vue. Fetch `/api/review` et
`/api/audit-trail`. Générés par `python -m src.quality --review`.

Le panneau de détail de l'explorateur affiche aussi une section « Vérification &
métadonnées » (verdict, références et badges) via `/api/site/:siteId`.

#### Vue « Saisie » (`Saisie.tsx`)

Troisième onglet du header (Explorateur / Qualité & vérification / **Saisie**). Permet
d'enrichir la base **sans jamais écrire dans DuckDB** : chaque saisie ou import produit
une **proposition auditée** (statut « proposée »), validable ensuite par une étape
déterministe distincte. Maquette de référence : `docs/saisie-mockup.png`.

Deux modes via une bascule :

- **Nouveau site** — formulaire en 5 sections : *Identification* (nom, variantes, commune,
  pays, région, type), *Localisation* (latitude / longitude / précision / altitude +
  **mini-carte MapLibre** — clic pour positionner le point), *Description & état*
  (description, surface, statut de fouille, commentaire qualité), *Phases d'occupation*
  (liste dynamique : période, sous-période, datation début/fin, méthode), *Sources*
  (liste dynamique : référence, type, URL, confiance). Enregistrement via `POST /api/saisie`.
- **Corriger un site** — recherche d'un site existant (nom ou commune), fiche chargée via
  `GET /api/site/:siteId`, champs modifiables ; chaque modification est proposée avec ses
  valeurs avant/après via `POST /api/correction`.

Colonne droite :

- **Import & export** — export en lecture seule (format GeoJSON / CSV / JSON, périmètre
  « tous les sites » ou « sélection filtrée » des filtres de l'explorateur) via
  `GET /api/export` ; import d'un fichier CSV / GeoJSON / JSON qui valide chaque ligne
  (champs requis, coordonnées dans la zone du Rhin supérieur) puis crée une proposition
  par ligne valide via `POST /api/import`. Les lignes rejetées sont listées avec motif.
- **Provenance & audit** — badge « Statut : proposée », rappel que DuckDB n'est pas modifié,
  champ **provenance obligatoire** (« Source de la saisie »), boutons « Enregistrer la
  proposition » / « Annuler ».

Règles respectées : **provenance obligatoire** (refus sans source), **aucune donnée
inventée** (valeurs absentes laissées vides), **DuckDB en lecture seule** (les propositions
vont dans `data/output/site_proposals.json` / `corrections.json` + `data/output/audit_trail.json`).

#### Vue « Analyse spatiale » (`SpatialAnalysis.tsx`)

Quatrième onglet du header (Explorateur / Qualité & vérification / Saisie /
**Analyse spatiale**). Comprend la distribution des sites — **DuckDB en lecture
seule**, aucune écriture, aucune donnée inventée :

- **Heatmap de densité** — couche `heatmap` native MapLibre superposable aux points
  (coloration par type conservée), avec bascule, **rayon et intensité ajustables**
  (recalcul immédiat, sans requête) et légende. Les points affichés suivent les
  filtres actifs de l'explorateur (`FiltersContext`).
- **Densité par région** — `GET /api/spatial/density?group=region|periode|type` :
  comptage par région administrative (`region_admin`/`pays`), période ou type, trié
  par densité décroissante. **Croisé avec les filtres actifs** (période/type/pays) :
  sans filtre, la base entière est comptée.
- **Répartition par altitude** — `GET /api/spatial/altitude` : tranches de 100 m.
  Les sites **sans altitude sont explicitement signalés** (compte dédié) ; à ce jour
  aucun site de la base ne dispose d'une altitude renseignée — les absences sont
  signalées, jamais inventées.
- **Hydrologie (proxy)** — `GET /api/spatial/hydro` : distance de chaque site au
  Rhin. **Limite du proxy** : la base ne contient aucune couche rivières ni donnée
  hydrologique ; la distance est calculée vis-à-vis d'une approximation grossière du
  tracé du Rhin supérieur (Bâle → Mannheim, sommets WGS84 documentés dans
  `server/index.js`). Ce n'est **pas** une donnée hydro mesurée. Les sites sans
  coordonnées sont explicitement signalés.
- **Voisinage** — `GET /api/spatial/neighbors?site_id=&n=` : N sites les plus proches
  d'un site sélectionné avec leur distance (Lambert-93 via `x_l93`/`y_l93` si
  disponible, sinon haversine WGS84). Le site lui-même est exclu ; un site sans
  coordonnées renvoie une note explicite (rien n'est calculé).

#### Vue « Statistiques » (`StatisticsDashboard.tsx`)

Cinquième onglet du header (Explorateur / Qualité & vérification / Saisie /
Analyse spatiale / **Statistiques**). Tableau de bord de la base — **DuckDB en
lecture seule**, graphiques en **SVG maison** (aucune dépendance lourde), thème
sombre existant. Toutes les vues décrivent la **base entière** (pas de
croisement avec les filtres actifs — le croisement existe déjà dans « Analyse
spatiale ») :

- **Indicateurs de qualité** — `GET /api/stats/quality` : chaque métrique porte
  son **dénombrement** (numérateur / dénominateur) et sa formule :
  - *Sites géolocalisés* = sites avec latitude **et** longitude non nulles / total ;
  - *Sites datés* = sites avec au moins une phase dont `datation_debut` ou
    `datation_fin` est non nulle / total ;
  - *Sites avec au moins une source* = sites avec ≥ 1 référence dans `sources` / total.

  Ces indicateurs reflètent l'**état figé de DuckDB** : les corrections proposées
  mais non appliquées (`corrections.json`) n'y sont pas reflétées.
- **Répartitions** — `GET /api/stats` (enrichi de `by_region`) : barres SVG par
  **période** (couleurs `colorForPeriode`), **type** (`colorForType`), **pays**
  et **région administrative** (`region_admin`/`pays`).
- **Frise d'occupation chronologique** (Ha C → LT D) — sites distincts par
  sous-période dans l'ordre chronologique (`SUB_PERIODS` de `theme.ts`,
  couleurs Hallstatt / La Tène) ; les sites sans sous-période ou en transition
  (« Ha D3 / LT A ») ne sont rattachés à aucune catégorie (signalé, jamais inventé).
- **Richesse en sources** — `GET /api/stats/sources` : distribution du nombre de
  sources par site (buckets 0–5 exacts puis 6–10, 11–20, 21+), avec médiane,
  maximum et compte des sites avec au moins une source.

#### Vue « Graphe » (`GraphExplorer.tsx`)

Sixième onglet du header (Explorateur / Qualité & vérification / Saisie /
Analyse spatiale / Statistiques / **Graphe**). Exploration interactive du
**graphe Neo4j dédié** (`data/neo4j`, ports 7476/7689 — jamais l'instance
Homebrew ni celle de UniversalCdisc) — **LECTURE SEULE**, aucune écriture,
aucune donnée inventée :

- **Deux vues** — « **Carte graphe** » (défaut) : le graphe **complet**
  (~5 004 nœuds / ~14 212 relations) rendu sur **canvas** — les sites à leur
  **position géographique réelle** (le corridor du Rhin émerge), taille du
  point ∝ nombre de relations ; vue d'ensemble propre (au zoom bas, seuls les
  sites), clic sur un Site → sa « **fleur** » (voisins : phases, sources,
  références, vocabulaires) s'ouvre + zoom dessus + fiche ; fondu
  « Toutes les relations » pour tout tracer ; pan/zoom à la molette — là où un
  SVG force-directed O(n²) fige l'interface. Les sites sans coordonnées sont
  signalés (placés sous la carte), jamais inventés. « **Sous-graphe (1 site)** » :
  layout de forces simple maison (répulsion + ressorts + gravité, aucune
  dépendance lourde — pas vis.js / cytoscape) pour un site + ses voisins.
  Nœuds colorés par type (Site / Phase / Source / Ref / vocabulaires),
  relations tracées.
- **Navigation du voisinage** — sélection d'un site → `GET
  /api/graph/subgraph?site_id=&depth=` (profondeur **1–2 sauts**) : phases,
  sources, références, puis vocabulaires des références (nature, période,
  auteurs, méthode, années, occupation). `GET /api/graph/neighbors?site_id=&n=`
  renvoie les N voisins directs. `GET /api/graph/all` renvoie le graphe
  complet (vue « Tous les sites »).
- **Clic sur un nœud Site** → ouvre la fiche du site (`SiteDetailPanel`
  réutilisé) ; clic sur un nœud Source/Ref/vocabulaire → affiche ses
  métadonnées.
- **Filtres** — type de nœud (cases à cocher), site (sélecteur + recherche),
  profondeur (1–2).
- **Santé & dégradation** — `GET /api/graph/health` (disponibilité + comptages) ;
  si Neo4j est arrêté, message **« Graphe indisponible »** (dégradation propre,
  comme l'assistant) — sans erreur bloquante.
- **Garde lecture seule** — seules des requêtes `MATCH`/`RETURN` sont exécutées ;
  toute requête d'écriture (CREATE/MERGE/SET/DELETE/REMOVE/DROP) est refusée
  (`server/graph.js`). **Pas de champ « Cypher libre »** côté UI : uniquement la
  navigation par voisinage (routes paramétrées — aucune injection possible).

Le graphe est reconstruit par `python -m src.graph` ; il reflète l'**état figé**
des données (les corrections proposées mais non appliquées n'y sont pas
reflétées). Prérequis : `python -m src.graph start` (ou `all`).

### Palettes de couleurs (`theme.ts`)

Alignées avec `src/ui/archaeo_palettes.py` pour la cohérence inter-interfaces.

#### TypeSite

| Type | Hex |
|---|---|
| oppidum | `#E31A1C` |
| habitat | `#1F78B4` |
| nécropole | `#6A3D9A` |
| dépôt | `#FF7F00` |
| sanctuaire | `#33A02C` |
| atelier | `#B15928` |
| tumulus | `#FB9A99` |
| voie | `#A6CEE3` |
| indéterminé | `#B2DF8A` |

#### Période

| Période | Hex |
|---|---|
| Hallstatt | `#D95F02` |
| La Tène | `#1B9E77` |
| Hallstatt/La Tène (transition) | `#7570B3` |
| indéterminé | `#999999` |

### Thème

Thème sombre : background `#0f0f1a`, surface `#16182d`, bordures `#2a2d50`,
accent bronze `#C47D3B`, police Inter (défini dans `web/src/index.css`).

### Tests

```bash
cd web && npm test    # node --test tests/ — assistant + bout en bout
```

- `tests/e2e.test.js` — valide **toutes les fonctionnalités** de l'onglet Saisie contre une
  instance de serveur **isolée** (port dédié + `DATA_OUTPUT` temporaire) : saisie d'un
  nouveau site, provenance obligatoire, correction, import (lignes valides / rejetées avec
  motif), export (GeoJSON / CSV / JSON, périmètres `all`/`filtered`), et l'invariant
  « DuckDB inchangé (503 sites) ». Les données réelles ne sont jamais écrites.
- `tests/spatial.test.js` — valide les 4 routes `/api/spatial/*` (densité, altitude,
  proxy hydrologique, voisinage) contre une instance **isolée** (port 3098 +
  `DATA_OUTPUT` temporaire), et revérifie l'invariant « DuckDB inchangé (503 sites) ».
- `tests/dashboard.test.js` — valide les routes d'agrégation du tableau de bord
  (`/api/stats` avec `by_region`, `/api/stats/sources`, `/api/stats/quality`) contre
  une instance **isolée** (port 3097 + `DATA_OUTPUT` temporaire), et revérifie
  l'invariant « DuckDB inchangé (503 sites) ».
- `tests/graph.test.js` — valide les routes `/api/graph/*` (santé, sous-graphe,
  voisinage, **graphe complet `/api/graph/all`**) + la garde lecture seule contre
  une instance **isolée** (port 3096 + `DATA_OUTPUT` temporaire). **Tests
  conditionnels** : Neo4j est vérifié (port 7689) ; s'il est arrêté, les tests
  HTTP sautent proprement sans faire échouer. Revérifie l'invariant « graphe
  inchangé (comptages identiques) ».
- `tests/assistant.test.js` — outils Neo4j + un échange réel avec `llama3.2:3b` (Ollama).

## 2. Audit qualité des données (`src/quality`)

Audit des données exportées (`data/output/sites.geojson` + `sites.csv`) :
valeurs manquantes, bornes de coordonnées, nettoyage des `source_references`,
vocabulaire des périodes. Aucune donnée n'est inventée — seules réécritures sûres
et signalements.

```bash
python -m src.quality           # audit en lecture seule → rapports
python -m src.quality --fix     # applique les corrections sûres (source_references)
```

Rapports produits :

| Fichier | Contenu |
|---|---|
| `data/output/quality_report.json` | Rapport machine (comptes + relevés par site) |
| `data/output/quality_report.md` | Rapport lisible (synthèse + tableaux) |

La correction sûre `--fix` réécrit les `source_references` absolus en chemins
relatifs (sauvegarde `sites.csv.bak` préservée une fois). Idempotent.

## 3. Interfaces dépréciées

- **Dash** (`src/ui/`) — **déprécié**, remplacé par l'explorateur React. Conservé pour
  compatibilité ; un avertissement s'affiche au lancement (`python -m src.ui`).
- **Viewer Kepler.gl** (`src/keplergl/`) — **déprécié**, remplacé par `web/`.
  ⚠️ `src/keplergl/scripts/build_duckdb.py` et `src/keplergl/data/sites.duckdb` sont
  **conservés** car réutilisés par `web/` (chemin DuckDB partagé). Ne pas supprimer ce
  répertoire tant que `web/` en dépend. Cleanup futur : déplacer `build_duckdb.py` +
  la base vers `web/` puis retirer le viewer.