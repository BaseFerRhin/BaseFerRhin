# BaseFerRhin

Inventaire normalisé des sites de l'**âge du Fer** du **Rhin supérieur** — pipeline ETL Python avec 16 sources hétérogènes, extraction OCR Gallica, géocodage multi-fournisseur et un explorateur web React interactif. Coordonnées internes en **Lambert-93 (EPSG:2154)**.

### Explorateur React (`web/`)

Carte MapLibre GL JS + filtres (période, type, pays, coloration) + frise chronologique +
tableau des sites + panneau de détail, adossé à une API Express/DuckDB en lecture seule.
Six onglets : **Explorateur**, **Qualité & vérification**, **Saisie** (propositions de
nouvelles données ou corrections, import/export — voir ci-dessous), **Analyse spatiale**
(heatmap/densité, altitude, proxy hydrologique, voisinage — voir ci-dessous),
**Statistiques** (répartitions, frise d'occupation, richesse en sources, indicateurs de
qualité — voir ci-dessous), **Graphe** (graphe Neo4j complet « Tous les sites » sur
canvas + sous-graphe force-directed, navigation du voisinage — voir ci-dessous), plus
un panneau **Assistant** (Ollama + Neo4j). Thème sombre
archéologique. Documentation complète : [docs/UI.md](docs/UI.md).

```bash
cd web && npm install && npm run dev    # → http://localhost:5177
```

### Saisie de données (onglet « Saisie »)

Enrichir la base **sans jamais écrire dans DuckDB** : chaque saisie ou import produit une
**proposition auditée** (statut « proposée », provenance obligatoire), validable ensuite par
une étape déterministe distincte. L'onglet propose :

- **Nouveau site** — formulaire (identification, localisation avec mini-carte MapLibre,
  description, phases, sources) → `POST /api/saisie` ;
- **Corriger un site** — modification d'un site existant avec valeurs avant/après →
  `POST /api/correction` ;
- **Import** — fichier CSV / GeoJSON / JSON validé ligne à ligne (zone du Rhin supérieur),
  propositions créées pour les lignes valides, rejetées listées avec motif → `POST /api/import` ;
- **Export** — lecture seule en GeoJSON / CSV / JSON, périmètre « tous » ou « sélection
  filtrée » → `GET /api/export`.

Les propositions vont dans `data/output/site_proposals.json` / `corrections.json` +
`data/output/audit_trail.json`. Maquette : `docs/saisie-mockup.png`. Tests de bout en bout :
`cd web && npm test` (instance isolée, données réelles jamais écrites).

### Analyse spatiale (onglet « Analyse spatiale »)

Comprendre la distribution des sites — **DuckDB en lecture seule**, aucune écriture,
aucune donnée inventée (les absences sont signalées) :

- **Heatmap de densité** — couche `heatmap` MapLibre superposable aux points, rayon et
  intensité ajustables, légende, points colorés par type et filtrés par `FiltersContext` ;
- **Densité par région** — `GET /api/spatial/density?group=region|periode|type` (tri
  décroissant), croisée avec les filtres actifs (période/type/pays) ;
- **Altitude** — `GET /api/spatial/altitude` : tranches de 100 m ; les sites **sans
  altitude sont explicitement signalés** (à ce jour : aucun site renseigné) ;
- **Hydrologie (proxy)** — `GET /api/spatial/hydro` : distance de chaque site au Rhin.
  **Limite** : la base ne contient aucune donnée hydrologique ; la distance est un
  **proxy documenté** (approximation grossière du tracé du Rhin supérieur, Bâle →
  Mannheim) — ce n'est pas une donnée mesurée ;
- **Voisinage** — `GET /api/spatial/neighbors?site_id=&n=` : N sites les plus proches +
  distance (Lambert-93 ou haversine WGS84).

Tests : `cd web && node --test tests/spatial.test.js` (instance isolée, port 3098,
invariant « DuckDB inchangé — 503 sites » revérifié).

### Tableau de bord statistique (onglet « Statistiques »)

Vue d'ensemble de la base — **DuckDB en lecture seule**, graphiques en **SVG maison**
(aucune dépendance lourde), aucune donnée inventée :

- **Répartitions** — `GET /api/stats` (enrichi de `by_region`) : barres par
  **période / type / pays / région administrative** (`region_admin`/`pays`),
  couleurs réutilisées de `theme.ts` ;
- **Frise d'occupation** — sites distincts par sous-période, ordre chronologique
  Ha C → LT D (`SUB_PERIODS`) ;
- **Richesse en sources** — `GET /api/stats/sources` : distribution du nombre de
  sources par site (0–5 exacts, puis 6–10, 11–20, 21+), médiane et maximum ;
- **Indicateurs de qualité** — `GET /api/stats/quality`, avec **dénombrements**
  (numérateur / dénominateur) et formules :
  - *géolocalisé* = sites avec latitude **et** longitude non nulles / total ;
  - *daté* = sites avec ≥ 1 phase dont `datation_debut` ou `datation_fin` est non nulle / total ;
  - *avec source* = sites avec ≥ 1 référence dans `sources` / total.

  Ces indicateurs reflètent l'**état figé de DuckDB** : les corrections proposées
  mais non appliquées n'y sont pas reflétées. Les répartitions décrivent la base
  entière (le croisement avec les filtres actifs existe dans « Analyse spatiale »).

Tests : `cd web && node --test tests/dashboard.test.js` (instance isolée, port 3097,
invariant « DuckDB inchangé — 503 sites » revérifié).

### Explorateur de graphe (onglet « Graphe »)

Explorer les relations du **graphe Neo4j dédié** (`data/neo4j`, ports 7476/7689 —
jamais l'instance Homebrew ni celle de UniversalCdisc) — **LECTURE SEULE**, aucune
écriture, aucune donnée inventée :

- **Deux vues** — « **Carte graphe** » (défaut) : le graphe **complet**
  (~5 004 nœuds / ~14 212 relations) sur **canvas** — les sites à leur
  **position géographique réelle** (le corridor du Rhin émerge), taille du
  point ∝ nombre de relations ; vue d'ensemble propre, clic sur un Site → sa
  « fleur » (voisins) s'ouvre + zoom + fiche ; fondu « Toutes les relations » ;
  pan/zoom à la molette — là où un SVG force-directed O(n²) fige l'interface ;
  les sites sans coordonnées sont signalés, jamais inventés. « **Sous-graphe
  (1 site)** » : layout de forces simple maison (répulsion + ressorts, aucune
  dépendance lourde) pour un site + ses voisins ; nœuds colorés par type
  (Site / Phase / Source / Ref / vocabulaires), relations tracées ;
- **Navigation du voisinage** — `GET /api/graph/subgraph?site_id=&depth=1|2`
  (phases, sources, références, vocabulaires), `GET
  /api/graph/neighbors?site_id=&n=` (voisins directs) et `GET /api/graph/all`
  (graphe complet — vue « Carte graphe ») ;
- **Clic sur un nœud Site** → ouvre la fiche du site (`SiteDetailPanel` réutilisé) ;
- **Filtres** — type de nœud, site, profondeur (1–2) ;
- **Dégradation propre** — `GET /api/graph/health` ; si Neo4j est arrêté, message
  « Graphe indisponible » (comme l'assistant), sans erreur bloquante ;
- **Garde lecture seule** — uniquement `MATCH`/`RETURN` (CREATE/MERGE/SET/DELETE/
  REMOVE refusés) ; **pas de Cypher libre** exposé au front, seulement la navigation
  par voisinage.

Prérequis : `python -m src.graph start` (instance dédiée). Le graphe reflète l'**état
figé** reconstruit (les corrections non appliquées n'y sont pas reflétées).

Tests : `cd web && node --test tests/graph.test.js` (instance isolée, port 3096 ;
**conditionnels** — sautent proprement si Neo4j est arrêté ; invariant « graphe
inchangé (comptages identiques) » revérifié).

### Audit qualité des données (`src/quality`)

Audit des données exportées : valeurs manquantes, bornes de coordonnées, nettoyage des
références de sources, vocabulaire des périodes. Rapports JSON + Markdown. Aucune donnée
n'est inventée — seules réécritures sûres et signalements.

```bash
python -m src.quality           # audit en lecture seule
python -m src.quality --fix     # applique les corrections sûres
```

> **Interfaces dépréciées** : Dash (`src/ui/`) et le viewer Kepler.gl (`src/keplergl/`)
> sont conservés pour compatibilité mais remplacés par l'explorateur React.
> `src/keplergl/scripts/build_duckdb.py` et `src/keplergl/data/sites.duckdb` sont
> réutilisés par `web/` (chemin DuckDB partagé, variable `DUCKDB_PATH`).

## Périmètre

### Géographique

| Région | Département/Canton | Pays |
|---|---|---|
| Alsace | Bas-Rhin (67), Haut-Rhin (68) | FR |
| Bade-Wurtemberg | Südbaden, Nordbaden | DE |
| Canton de Bâle | Bâle-Ville, Bâle-Campagne | CH |

### Chronologique

| Période | Datation | Sous-périodes |
|---|---|---|
| Hallstatt | env. -800 à -450 | Ha C, Ha D1, Ha D2, Ha D3 |
| La Tène | env. -450 à -25 | LT A, LT B1, LT B2, LT C1, LT C2, LT D1, LT D2 |

### Types de sites

Oppidum, habitat, nécropole, dépôt, sanctuaire, atelier, voie, tumulus.

## Sources de données (16)

### Tier 1 — Sources primaires

| Source | Type | Extracteur | Records |
|---|---|---|---|
| ArkeoGIS LoupBernard | CSV | `ArkeoGISExtractor` | Bade-Wurtemberg |
| ArkeoGIS ADAB 2011 | CSV | `ArkeoGISExtractor` | Nordbaden (filtre âge du Fer) |
| Patriarche DRAC | XLSX + DBF | `PatriarcheExtractor` | Base nationale + coords `ea_fr.dbf` |
| ea_fr.dbf | DBF | `DBFExtractor` | Coordonnées et chrono Patriarche |
| Alsace-Basel | XLSX multi-feuilles | `AlsaceBaselExtractor` | Base relationnelle (sites, occupations, mobilier) |
| BdD Proto Alsace | XLSX | `BdDProtoAlsaceExtractor` | Inventaire proto, filtrage Bronze/Fer |
| Nécropoles BFIIIb-HaD3 | XLSX | `NecropoleExtractor` | Alsace-Lorraine, coords L93 |
| Inhumations en silos | XLSX | `InhumationsSilosExtractor` | Agrégation individus → sites, 14C |
| Habitats-tombes riches | XLSX | `HabitatsTombesRichesExtractor` | Alsace-Lorraine, pays FR/DE/CH |

### Tier 2 — Enrichissement

| Source | Type | Extracteur | Rôle |
|---|---|---|---|
| AFEAF funéraire | XLSX | `AFEAFExtractor` | Header hiérarchique 2 niveaux |
| AFEAF linéaire | DBF | `DBFExtractor` | Données linéaires |
| Mobilier sépultures | ODS | `ODSExtractor` | Coordonnées Lambert-93 |
| CAG 68 texte | DOC | `_CAGDocExtractor` | Notices par commune et lieu-dit |
| CAG 68 index/biblio | DOC | `DocExtractor` | Index et bibliographie |
| CAG 67 Bas-Rhin | PDF texte | `sub_projet/cag-extract-rs` | Voir `docs/CAG-BAS-RHIN.md` |
| Gallica (BnF) | OCR/SRU | `GallicaExtractor` | CAG 67/68, Cahiers alsaciens |
| Golden set | CSV | `CSVExtractor` | 20 sites de référence validés |

### Résultats du pipeline

| Métrique | Valeur |
|---|---|
| Records bruts ingérés | 2 007 (après filtre chrono/géo) |
| Sites normalisés | 1 589 |
| Sites après déduplication | **503** |
| Sites géolocalisés | 500 / 503 |
| Phases d'occupation | 795 |
| Sources bibliographiques | 1 298 |
| Répartition par pays | FR : 288, DE : 215 |
| Répartition par période | Hallstatt : 246, La Tène : 242, indét. : 307 |
| Types dominants | habitat : 132, nécropole : 131, oppidum : 88 |

## Installation

```bash
pip install -e ".[dev,rawdata]"
```

Groupes optionnels :

```bash
pip install -e ".[ui]"      # Interface web Dash (dépréciée)
pip install -e ".[viz]"     # Visualisation Kepler.gl (Jupyter)
pip install -e ".[rawdata]" # Extraction RawData (dbfread, odfpy)
```

L'explorateur React principal (`web/`) ne dépend pas de Python — il s'installe avec npm :

```bash
cd web && npm install
```

Prérequis système :

```bash
# macOS
brew install tesseract antiword

# Ubuntu/Debian
sudo apt install tesseract-ocr tesseract-ocr-fra tesseract-ocr-deu antiword
```

- `tesseract` avec packs `fra` et `deu` — OCR Gallica et CAG 67 PDF
- `antiword` — extraction `.doc` OLE2 (CAG 68)

## Utilisation

### Pipeline ETL complet

```bash
python -m src --config config.yaml
```

8 étapes séquentielles avec checkpoints idempotents :

```
DISCOVER → INGEST → EXTRACT → NORMALIZE → DEDUPLICATE → GEOCODE → VALIDATE → EXPORT
```

Reprise depuis une étape :

```bash
python -m src --config config.yaml --start-from NORMALIZE
```

### Explorateur React (`web/`) — interface principale

```bash
cd web
npm install
npm run db:build    # Génère/mett à jour la base DuckDB (depuis EXPORT.json)
npm run dev         # dev  → http://localhost:5177 (proxy /api → :3001)
npm start           # prod → http://localhost:3001 (Express sert dist + API)
```

Carte MapLibre GL JS + filtres + frise chronologique + tableau + panneau de détail.
API Express/DuckDB en lecture seule. Voir [docs/UI.md](docs/UI.md).

### Audit qualité des données

```bash
python -m src.quality           # audit en lecture seule → data/output/quality_report.*
python -m src.quality --fix     # applique les corrections sûres (source_references)
```

### Vérification croisée des points (`src/verify`)

Recoupe chaque point stocké avec des références indépendantes (exports ArkeoGIS locaux,
notices CAG 68/67, géocodeurs publics) et produit un verdict par site — sans jamais
réécrire de coordonnée. Stratégie détaillée : [docs/VALIDATION.md](docs/VALIDATION.md).

```bash
python -m src.verify            # vérification → data/output/verification_report.*
python -m src.verify --skip-geocode   # sans appel réseau (ArkeoGIS + CAG 68 seuls)
python -m src.verify --ocr-cag67      # OCR reprenable du CAG 67 (tâche de fond)

# Source ouverte ArkeOpen (arkeopen.org, CSV interopérable) :
#   dépose un export dans RawData/GrosFichiers - Béhague/arkeopen.csv
#   ou ARKEOPEN_CSV=<chemin|URL> python -m src.verify
# Miroir géographique geo.api.gouv.fr (communes + centroïde) : intégré et caché
#   dans data/processed/geo_api_cache.json.
```

### Revue & audit trail (React)

```bash
python -m src.quality --review  # revue unifiée → review_report.* + audit_trail.*
```

La vue « Qualité & vérification » de l'app React liste chaque question avec ses data
sources et les lignes **avant → après**, plus l'audit trail des modifications et questions.

### Interfaces dépréciées

```bash
python -m src.ui                # Dash (dépréciée) → http://127.0.0.1:8050
cd src/keplergl && npm start    # Viewer Kepler.gl (déprécié) → http://localhost:3001
```

⚠️ `src/keplergl/scripts/build_duckdb.py` et `src/keplergl/data/sites.duckdb` sont
réutilisés par `web/` — ne pas supprimer ce répertoire tant que `web/` en dépend.

## Exports

| Format | Fichier | Description |
|---|---|---|
| GeoJSON | `data/output/sites.geojson` | Points EPSG:4326 (reprojection auto depuis L93) |
| CSV | `data/output/sites.csv` | UTF-8 BOM, colonnes `x_l93`/`y_l93` (EPSG:2154) |
| SQLite | `data/output/sites.sqlite` | Tables `sites`, `phases`, `sources` avec FK |
| DuckDB | `src/keplergl/data/sites.duckdb` | 4 tables + 2 vues (lat/lon WGS84 calculés) |

## Architecture

```
web/                     Explorateur React (interface principale) — Vite + React 18 + MapLibre GL JS + Express/DuckDB
src/
├── domain/              18 fichiers — modèles, normalisation, validation, filtres, déduplication
│   ├── models/          Site, PhaseOccupation, Source, RawRecord, 7 enums
│   ├── normalizers/     Type, période, datation, toponymie (FR/DE), composite
│   ├── validators/      Cohérence chronologique et géographique
│   ├── filters/         Filtre chrono (âge du Fer vs Bronze) et géo (départements, pays)
│   └── deduplication/   Scoring fuzzy (identifiants + nom + coords), union-find, merge
├── infrastructure/      32 fichiers — extracteurs, géocodage, persistance
│   ├── extractors/      16 extracteurs : Gallica, ArkeoGIS, Patriarche, Alsace-Basel, CAG...
│   ├── geocoding/       BAN, Nominatim, GeoAdmin, multi-provider, reprojector, cache
│   └── persistence/     Export CSV, GeoJSON, SQLite, stats Rich
├── application/         5 fichiers — pipeline ETL 8 étapes, config YAML, review queue
├── quality/             Audit qualité des données — valeurs manquantes, bornes coordonnées, source_references, périodes + CLI
├── verify/              Vérification croisée des points — ArkeoGIS, CAG 68/67, géocodeurs + verdicts + CLI
├── keplergl/            (déprécié) Viewer Kepler.gl — build_duckdb.py + sites.duckdb réutilisés par web/
└── ui/                  (déprécié) App Dash — remplacée par web/
```

**~90 fichiers Python** | **14 modules de test** | **Python ≥ 3.11** | **Hatchling** | **React 18 / Vite 6 (web/)**

## Tests

```bash
pytest                    # 140 tests Python, ~4s
cd web && npm test        # tests JS : assistant (Neo4j + llama) + bout en bout Saisie + analyse spatiale
```

Les tests de bout en bout (`web/tests/e2e.test.js`) valident toutes les fonctionnalités de
l'onglet Saisie (saisie, provenance obligatoire, correction, import, export) contre une
instance de serveur **isolée** — les données réelles ne sont jamais écrites, DuckDB reste
en lecture seule (invariant 503 sites). Les tests de l'analyse spatiale
(`web/tests/spatial.test.js`, port 3098) valident les 4 routes `/api/spatial/*` sur la
même instance isolée et revérifient l'invariant « DuckDB inchangé (503 sites) ». Le
tableau de bord statistique (`web/tests/dashboard.test.js`, port 3097) valide les routes
d'agrégation (`/api/stats` + `by_region`, `/api/stats/sources`, `/api/stats/quality`)
avec le même invariant. L'explorateur de graphe (`web/tests/graph.test.js`, port 3096)
valide les routes `/api/graph/*` (dont le graphe complet `/api/graph/all`) + la garde
lecture seule ; **conditionnel** : il saute
proprement si Neo4j est arrêté et revérifie l'invariant « graphe inchangé (comptages
identiques) ».

| Module | Couverture |
|---|---|
| `test_chrono_filter.py` | Filtre âge du Fer, exclusion Bronze pur, filtre département |
| `test_datation_parser.py` | Parsing dates composites, formats hétérogènes |
| `test_models.py` | Modèles Pydantic, contraintes, validateurs |
| `test_normalizers.py` | Normalisation type/période/toponymie |
| `test_validators.py` | Cohérence chrono/géo |
| `test_deduplication.py` | Scoring, exact ID match, merge, review queue |
| `test_arkeogis_extractor.py` | ArkeoGIS CSV, filtre chrono, pays DE |
| `test_patriarche_extractor.py` | Patriarche XLSX + DBF coords + chrono EUR |
| `test_dbf_extractor.py` | DBF extraction, encoding, column mapping |
| `test_reprojector.py` | Reprojection multi-EPSG, bounds check, NaN/inf |
| `test_thematic_xlsx.py` | Proto, Nécropoles, Inhumations, Habitats riches |
| `test_tier2_extractors.py` | AFEAF, ODS, DOC/antiword, Alsace-Basel |
| `test_export.py` | Export CSV, GeoJSON, SQLite (FK) |

## Documentation

| Document | Contenu |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | Clean Architecture, diagrammes de flux, inventaire code, dépendances |
| [Domaine](docs/DOMAIN.md) | Modèles Pydantic, enums, normalisation, validation, déduplication |
| [Pipeline](docs/PIPELINE.md) | 8 étapes ETL, 16 extracteurs, filtrage, géocodage, configuration |
| [Sources de données](docs/DATA-SOURCES.md) | Catalogue des 16 sources, formats, champs, extracteurs |
| [Interface web](docs/UI.md) | Application Dash + Kepler.gl, composants, palettes, thème |
| [Guide utilisateur](docs/guide.md) | Guide complet avec copies d'écran (public archéologue, niveau informatique débutant) — aussi accessible via le bouton « ? Aide » de l'application |

## Licence

MIT

## Assistant et graphe Neo4j

Les métadonnées (sites, phases, sources, références CAG 67/68 et ArkeoGIS, natures, périodes, auteurs, méthodes, années, occupations) sont aussi chargées dans une base **Neo4j dédiée** (`data/neo4j`, ports 7476/7689 ; jamais l'instance Homebrew ni celle de UniversalCdisc). Le bouton **✨ Assistant** de l'explorateur ouvre un panneau latéral qui interroge ce graphe via Ollama (assistant-ui + AI SDK). Il agit sur l'interface : il met des sites en évidence et cadre la carte, ouvre une fiche, applique des filtres, et connaît le site sélectionné et les filtres actifs. Les `site_id` cités sont cliquables.

```bash
python -m src.graph all      # démarre Neo4j, applique le schéma, charge (idempotent)
python -m src.graph verify   # comptages
python -m src.graph ask 'MATCH (s:Site) RETURN count(s)'
python -m src.graph stop
cd web && npm run dev        # bouton « Assistant » dans l'en-tête
```

Variables : `OLLAMA_BASE_URL` (défaut `http://127.0.0.1:11434`), `OLLAMA_MODEL` (défaut `qwen4:35b-a3b-nvfp4`), `OLLAMA_MODELS`, `NEO4J_HTTP_URL`.
Les tests (`cd web && npm test`, `pytest tests/test_graph.py`) utilisent `llama3.2:3b` (`ollama pull llama3.2:3b`) : rapide, contrairement aux qwen de 17 à 35 Go. Le graphe est en lecture seule pour l'assistant.

### Fiabilité de l'assistant (outils paramétrés, citations, évaluation)

L'assistant n'expose plus de Cypher libre : cinq outils paramétrés en lecture seule
(`sites_par_periode`, `sites_par_type`, `sites_dans_rayon`, `sources_du_site`,
`fiche_site`) + les outils d'interface (`recherche_sites`, `notice_text`,
`apercu_graphe`, `sites_par_critere`, `ouvrir_site`, `filtrer_carte`), chacun avec un
schéma Zod strict. Toute réponse factuelle doit citer un `site_id` ou une source issue
des résultats d'outils du tour ; sinon l'assistant répond « non documenté ». Chaque
site cité porte un badge de confiance (datation large, site « probable », doublon
fusionné), calculé côté serveur par des règles déterministes.

```bash
cd web && npm run eval                  # évaluation bout en bout (llama3.2:3b)
cd web && npm run eval -- --tools-only  # couche A : outils seuls, déterministe (oracle)
```

Baseline et lecture des scores : `web/tests/eval/BASELINE.md`. Le jeu de questions versionné (`web/tests/eval/questions.yaml`, 49 questions, 7
catégories dont `litterature`) fige les réponses attendues tirées du graphe ; le runner produit un score
par catégorie et écrit un rapport JSON dans `web/tests/eval/results/` (ignoré par git).

### Littérature (CAG 67/68) comme source de contexte

Les textes OCR (CAG Bas-Rhin, CAG Haut-Rhin) sont indexés **localement** dans `data/literature/`
(ignoré par git) : passages tracés (document, page ou notice, offsets exacts), plein texte et, quand le
modèle d'embedding est disponible, vecteurs Ollama. Rien n'est écrit dans DuckDB ni dans le graphe Neo4j.

```bash
.venv/bin/python -m src.literature index     # passages + index plein texte (idempotent)
.venv/bin/python -m src.literature link      # liens passage → site_id (EXTRACTED / AMBIGUOUS)
ollama pull bge-m3 && .venv/bin/python -m src.literature embed   # vecteurs multilingues (recherche hybride)
.venv/bin/python -m src.literature extract [--llm --model <modèle local> --limit N]   # relations « à vérifier »
.venv/bin/python -m src.literature stats
```

L'outil `chercher_litterature` renvoie des extraits avec `passage_id`, document et page ;
`GET /api/literature/passages/:id` rend le passage complet. Dans l'interface, un **fait du graphe**
(puce `site_id`, badge de confiance) est distinct d'un **extrait de texte, à vérifier** (carte en pointillés,
badges EXTRACTED / INFERRED / AMBIGUOUS). Les relations extraites vivent dans `data/literature/relations.sqlite`,
séparées du graphe de référence et jamais promues en faits. Détails, limites et décisions :
`openspec/changes/assistant-literature-rag/design.md`.
