# Méthode de travail et autocritique — extraction du CAG 67/1 Bas-Rhin

Document de travail, daté de l'état du dépôt après l'export ArkeoGIS et la recherche de doublons.
Il décrit **comment** nous avons travaillé (partie A), puis évalue **honnêtement** le résultat (partie B)
et fixe la suite (partie C). Fiche de la source : [`CAG-BAS-RHIN.md`](CAG-BAS-RHIN.md).

---

## A. Méthode de travail

### A1. Principes suivis

1. **Partir de la source, pas des hypothèses.** Avant de coder : `pdfinfo`, `pdftotext -layout`, `pdfimages -list`
   sur les pages 154-160 pour constater que le PDF a une couche texte (et non un scan : la doc existante se trompait).
2. **Spécifier avant d'implémenter (OpenSpec).** Change `extract-cag-sites-rust` : `proposal.md` → `design.md` →
   `specs/` (scénarios testables tirés des deux captures d'écran Achenheim) → `tasks.md`.
3. **Cas d'or.** Achenheim (001) et Albé (003) servent de référence : 10 sites, 0 site, fig. 28 rattachée.
   Ils sont codés en test (`split::tests::achenheim_albe_fig28`).
4. **Itérer sur les anomalies.** Chaque passage complet écrit `report.json` (anomalies de numérotation, communes sans site…).
   Les bugs ont été trouvés ainsi : faux titre `518`, index final avalé par la rubrique 999, étoiles de renvoi
   (`25*, 26*…`) prises pour des débuts de site, sites sans `(NNN)`.
5. **Conserver le brut et séparer le dérivé.** `lines.jsonl` (ligne par ligne, avec page, colonne, coordonnées, type)
   → `text_raw` → `text` (dé-césuré) → champs normalisés. On peut toujours revenir à la ligne du PDF.
6. **Ne rien inventer.** Pas de coordonnées de site : centroïde communal signalé (`CITY_CENTROID=Oui`), ou coordonnées
   d'une autre source avec leur origine dans `METADATA`. Les incertitudes sont des champs (confiance, statut), pas des silences.
7. **Ne rien supprimer silencieusement.** Doublons : signalés (`duplicate_status`, `matches`), jamais retirés.

### A2. Chaîne de traitement

```
CAG Bas-Rhin.pdf
  │  pdftotext -bbox-layout / pdfimages / pdfinfo (poppler)
  ▼
cag-extract (Rust, sub_projet/cag-extract-rs/src)
  layout.rs     lignes + bbox, retrait en-têtes/folios, ordre de lecture 2 colonnes
  split.rs      communes (titre ≥ 13 pt), sites (`N*`, `(NNN)`), légendes (< 10,3 pt), arrêt à l'index (p. 661)
  normalize.rs  périodes, type de site, confiance (mots-clés FR)
  images.rs     extraction des JPEG par page, rattachement légende ↔ image ↔ site
  ▼
out/ communes.jsonl · sites.jsonl · figures.jsonl · lines.jsonl · images/ · report.json
  │
  ├─ export_tables.py     CSV / XLSX
  ├─ dedup_sources.py     comparaison aux fichiers RawData (20*.xlsx/.ods/.csv, ea_fr.dbf, afeaf .dbf)
  │                        → duplicates_report.csv · site_matches.json · reference_sources.jsonl
  └─ export_arkeogis.py   23 colonnes ArkeoGIS + METADATA + RAW_TEXT
                           → 20250806_CAG67_ArkeoGis.csv (+ _ageFer.csv)
```

### A3. Règles de lecture du PDF (apprises)

| Élément | Règle appliquée |
|---|---|
| Titre de commune | ligne ≥ 13 pt, `NNN - Nom`, numéro croissant (≤ +40) ; titre continué si parenthèse ou `[notice` ouvert |
| Site | début de paragraphe : `N* (NNN)`, `N*` seul ou `(NNN[ AA])` seul ; accepté si paragraphe neuf **ou** `N* = dernier + 1` |
| Renvoi interne | `25*, 26*` ≠ site : l'étoile doit être suivie d'un espace ou d'une parenthèse |
| Légende | ligne < 10,3 pt commençant par `Fig. NN`, lignes suivantes de même corps |
| Dé-césure | `-` fin de ligne + minuscule → recollé, sauf `gallo-`, `post-`, `anglo-`, `franco-` |
| Fin du pré-inventaire | première page dont l'en-tête est `Index` (p. 661) |
| Identifiant de site | `67-<commune>-<rang>` ; `index_star` et `code` conservés à part (non séquentiels) |

### A4. Règles de normalisation (ArkeoGIS)

- **Période** : mots-clés → `PALEOLITHIQUE … MOYEN_AGE` ; intervalle `début:fin` (bornes du fichier ArkeoGIS d'exemple) ;
  `STARTING_PERIOD` = plus ancienne détectée, `ENDING_PERIOD` = plus récente.
- **Type** : `OPPIDUM, SANCTUAIRE, DEPOT, NECROPOLE, HABITAT, INDETERMINE` (ordre de priorité) → `CARAC_NAME/LVL1/LVL2`
  avec le vocabulaire observé dans les deux fichiers ArkeoGIS fournis.
- **Coordonnées** : centroïde communal (`geo.api.gouv.fr`, appariement par nom normalisé ; préfixe unique pour les noms composés) ;
  remplacé par les coordonnées d'un lieu-dit apparié si les points sont à < ~1,5 km les uns des autres.
- **Doublons** : même commune + lieu-dit de l'autre source retrouvé dans le texte CAG ; `DOUBLON_PROBABLE` si les familles
  de période (bronze / fer / romain / mérovingien / néolithique) se recoupent, `MEME_LIEU_DIT` sinon.

### A5. Reproduire

```bash
cd sub_projet/cag-extract-rs
cargo build --release && cargo test
./target/release/cag-extract --pdf "../../RawData/GrosFichiers - Béhague/CAG Bas-Rhin.pdf" --out out   # ≈ 30 s
python3 export_tables.py out
python3 dedup_sources.py out
python3 export_arkeogis.py out [--iron-age-only]
```

Dépendances : Rust, poppler, Python 3 avec `pandas`, `pyproj`, `openpyxl`, `odfpy`.

---

## B. Autocritique

### B1. Ce qui est solide

- Détection des communes : 558 numéros sur 562 + rubrique 999 ; titres, superficies, altitudes cohérents sur les pages vérifiées.
- Sites : 1 758 ; Achenheim et Altorf relus à la main (numérotation `N*`/`(NNN)`, pages, texte). 9 anomalies de numérotation
  résiduelles, listées dans `report.json` (non toutes expliquées).
- Traçabilité : chaque site porte sa page, son texte brut, ses lignes sources ; les exports sont reproductibles par script.
- Fidélité : aucune coordonnée inventée ; périodes et types accompagnés d'une confiance ; doublons signalés plutôt que supprimés.

### B2. Erreurs commises et corrigées en cours de route

| Erreur | Effet | Correction |
|---|---|---|
| Faux titre `518 - …` (ligne de légende en grande taille) | 1 580 sites rattachés à une fausse commune | regex stricte (`NNN` + espace + tiret + majuscule), fenêtre de numérotation |
| Index final (p. 661-735) traité comme du texte de commune | 10 faux « sites » dans la rubrique 999 | arrêt sur l'en-tête `Index` |
| Étoiles de renvoi (`25*, 26*`) prises pour des sites | numérotation incohérente (~70 anomalies) | contrôle du caractère suivant et de la séquence |
| Hypothèse « un site = `N* (NNN)` » | sites sans code `(NNN)` ignorés (ex. Altorf) | marqueur facultatif, rang séquentiel comme identifiant |
| Mot-clé générique `bronze ` pour l'âge du Bronze | **280 sites « Bronze » dont 188 faux** (objets en bronze d'époque romaine) ; faussait aussi le recoupement de période des doublons | corrigé : 92 sites Bronze, relancé tout le pipeline |
| Mot-clé `autel` ⇒ sanctuaire | un habitat à fosses (67-001-003) classé sanctuaire | mot retiré |
| Plage de communes écrite « 001–558 » dans la doc | faux (001–562, 4 numéros manquants) | docs corrigées |
| Affirmation « 102, 175, 533, 551 absents de la source » | **faux** : titres en lettres espacées (`5 51 - W o l f i s h e i m`) ou répartis sur plusieurs lignes ; leurs sites étaient rattachés à la commune précédente (Dorlisheim, Gumbrechtshoffen, Willgottheim, Wœrth) | corrigé : titres reconnus grâce à l'index des communes (562 communes + rubrique 999) |

### B3. Défauts connus non corrigés

**Extraction**
- ~~4 communes manquantes~~ : corrigé (voir B2). La détection dépend désormais de l'index des communes pour les titres déformés ; une commune absente de l'index et au titre déformé resterait invisible.
- **Numéro de page parasite** dans le texte (ex. « 154 » au milieu du site 67-001-003) : folio positionné dans la colonne.
- **Communes monographiques** (Ottrott/Mur païen, Saverne, Brumath, Strasbourg…) : un seul enregistrement très long,
  structure interne (a/b/1./2.) non exploitée.
- **Images** : 585 légendes pour 355 images ; **230 figures sans image n'ont pas été examinées** (figure vectorielle ?
  image < 100 px filtrée ? échec d'extraction ?). Le rattachement légende ↔ image repose sur l'ordre ou la taille
  (vérifié visuellement uniquement pour la fig. 28). Les légendes `a -` / `b -` (fig. 30) sont dupliquées par suffixe de page.
- **Légendes tronquées** (« … Musée archéologique de ») : la coupure est dans le PDF, mais non signalée par un drapeau.
- **Lieu-dit** : regex sur le début du paragraphe ; renvoie parfois une liste (« Bei der Mühle, Mühlgaessel, Village et… »).

**Classification**
- **Aucune vérité terrain.** Seuls Achenheim (10 sites) et quelques cas d'Altorf ont été relus. Aucune précision/rappel mesurés.
  Le « niveau de confiance » est une règle arbitraire (type unique + période ⇒ HIGH), pas une probabilité.
- **Types** : 612 sites `INDETERMINE` sur 1 758 (35 %) et 637 de confiance `LOW`. « fosse » ⇒ habitat, « tombe » ⇒ nécropole
  ignorent le contexte (une tombe mérovingienne reste « NECROPOLE », un habitat avec une sépulture isolée aussi).
- **Périodes** : les siècles (« IIe siècle », « VIe siècle ») ne sont pas convertis ; `ROMAIN` est ajouté en plus de
  `GALLO_ROMAIN` (redondant) et capte « Route des romains », « légion », « villa » ; les paragraphes multi-périodes
  produisent un intervalle `début:fin` très large (ex. La Tène → Moyen Âge).
- **Références bibliographiques** : les mots de période situés dans les références (« Coupe hallstattienne… ») comptent
  comme périodes du site. Contrôle partiel : 4 sites âge du Fer sur 312 n'ont leurs mots-clés que dans la partie références.
- **Plages chronologiques** : reprises des fichiers ArkeoGIS d'exemple (Hallstatt −800:−461, La Tène −460:−26), donc décalées de
  1 an par rapport à `data/reference/periodes.json` du dépôt (−800/−450, −450/−25).

**Doublons**
- **Méthode heuristique, non évaluée** : pas de mesure de précision/rappel ; contrôle visuel de 14 paires seulement.
- **Liste d'exclusion de mots génériques ad hoc** (`sans précision`, `groupe`, `étape`…), ajustée au fil de l'eau ;
  seuil de longueur (≥ 4 lettres) modifié sans test de sensibilité.
- **Faux négatifs** : orthographes divergentes (Baechel / Bächel), lieu-dit absent de l'autre fichier, noms de communes disparues
  (Gingsheim, Mittelhausen, Pfaffenhoffen…) ; 6 + 28 + 4 lignes de référence sans commune CAG.
- **Remplacement des coordonnées** par celles du lieu-dit apparié : un lieu-dit homonyme dans la même commune
  (« Hardt », « Dorf ») peut donner un mauvais point. Seul garde-fou : dispersion < 1,5 km ; l'origine est notée dans `METADATA`.
- Fichiers hors de la liste demandée **non comparés** : `Alsace_Basel_AF`, `BdD_Proto_Alsace`, `BDD-fun_AFEAF24`
  (recouvrements probables).

**Export ArkeoGIS**
- Format **déduit de deux fichiers d'exemple**, jamais validé par un import réel dans ArkeoGIS : listes de valeurs
  (`CARAC_*`, `STATE_OF_KNOWLEDGE`), période en intervalle, `SITE_AKG_ID` vide, colonnes supplémentaires
  `METADATA`/`RAW_TEXT` (multi-lignes, JSON) peuvent être refusées ou tronquées par l'outil.
- `BIBLIOGRAPHY` ne reprend que la queue après le dernier « : » : références en milieu de texte perdues (conservées dans `RAW_TEXT`).
- `STATE_OF_KNOWLEDGE` déduit de mots (« fouill », « prospection ») ; défaut « Littérature » ; `OCCUPATION` toujours « Non renseigné ».
- XLSX : cellules tronquées à 32 000 caractères (les CSV/JSONL sont complets).

### B4. Défauts de démarche

1. **Réutilisation insuffisante de l'existant.** Le dépôt contenait déjà `data/reference/periodes.json`, `types_sites.json`,
   une implémentation Python (`implement-cag-bas-rhin`) et des analyses des fichiers ArkeoGIS. Je les ai découverts
   *après* avoir écrit mes propres règles : le vocabulaire de types/périodes diverge (ex. `enceinte` ⇒ OPPIDUM dans
   `types_sites.json`, pas dans mon code). Aucune comparaison de résultats Rust vs Python n'a été faite.
2. **Cases cochées en bloc.** Les 13 tâches ont été cochées d'un coup (`sed`) alors que 4.2 (légendes) et 5.3 (relecture des anomalies)
   n'étaient vérifiées que partiellement. Le suivi OpenSpec ne reflète donc pas la réalité.
3. **Artefacts désynchronisés.** Le `proposal.md` annonçait `lopdf`/`pdfium` alors que l'implémentation utilise poppler
   (corrigé a posteriori ; `design.md` mis à jour mais pas relu en entier).
4. **Chiffres affirmés trop vite.** « 998 communes » (repris d'une doc ancienne), « numéros absents de la source »,
   « 559 communes » sans rappel immédiat des 4 manquantes : chacune a dû être corrigée. Règle à suivre : toute affirmation
   chiffrée doit être accompagnée de sa commande de vérification.
5. **Peu de tests automatisés.** 4 tests unitaires ; les bugs ont été trouvés par inspection de `report.json`, pas par des tests de non-régression.
6. **Correctifs de données non annoncés au bon moment.** Le retrait de `autel` et le correctif `bronze` modifient les sorties ;
   le premier n'a été signalé qu'en passant, le second ici.
7. **Dépendances Python non déclarées.** `pandas`, `pyproj`, `odfpy` utilisées par les scripts ne figurent pas dans `requirements.txt`.
8. **Chemins relatifs en dur** (`../../RawData/…`) dans `dedup_sources.py` et dans un test (le test saute silencieusement si le PDF est absent).
9. **Droits d'usage.** Le texte brut reproduit une œuvre publiée (AIBL, 2000). Avant toute diffusion, vérifier le droit de
   rediffuser `RAW_TEXT` ; le garder interne en attendant.
10. **« Mémoire » interprétée.** La demande « mettre à jour la mémoire » a été traitée comme documentation du dépôt
    (`docs/`, `README.md`), faute de fichier de mémoire identifié ; non validé avec vous.

---

## C. Plan d'amélioration (par priorité)

1. **Valider sur un échantillon** : tirer 50 sites au hasard (stratifié par taille de commune), les relire contre le PDF,
   mesurer l'exactitude de période / type / lieu-dit ; calibrer la « confiance » sur ces mesures.
2. **Aligner sur l'existant** : charger `periodes.json` et `types_sites.json` au lieu de dictionnaires en dur ;
   comparer les sorties Rust à celles de la base DuckDB Python (même commune, même nombre de sites).
3. ~~Retrouver les 4 communes manquantes~~ : fait (titres déformés reconnus via l'index des communes).
4. **Isoler la partie narrative** (avant les références) pour la détection des périodes, et convertir les siècles.
5. **Auditer les 230 figures sans image** ; marquer les légendes tronquées ; ajouter le test visuel d'un échantillon.
6. **Mesurer les doublons** : annoter à la main 100 paires du rapport pour obtenir précision/rappel ; ajouter
   `Alsace_Basel_AF`, `BdD_Proto_Alsace` et `BDD-fun_AFEAF24` ; ne remplacer les coordonnées qu'après validation.
7. **Tester l'import ArkeoGIS** sur 20 lignes (avec et sans `METADATA`/`RAW_TEXT`), puis ajuster les valeurs de liste et
   l'encodage ; envisager une ligne par période pour les sites multi-occupations.
8. **Tests automatiques** : cas d'or (Achenheim, Altorf, Strasbourg), non-régression sur `report.json`, test de rendu des exports.
9. **Hygiène** : `requirements.txt`, chemins configurables, mise à jour honnête de `tasks.md`, décision sur le droit de rediffusion.

---

## D. Ajout : bibliographie, artefacts, dates (`enrich_sites.py`, `biblio.py`)

### D1. Méthode

| Sortie | Règle |
|---|---|
| **Bibliographie générale** (`bibliography.jsonl/.csv`) | pages 11-79 du PDF : en-têtes d'auteur (`Adam A.-M.,`) puis entrées `1996a = titre…` ; 2 400 entrées, clé `auteur|année+lettre` ; sigles de revues pp. 7-11 (45 reconnus) |
| **Citations par site** (`site_references.jsonl/.csv`) | regex `I. Nom, AAAA[a], p. …` (co-auteurs, années supplémentaires après `;`) + revues (`Gallia, 1978`, `B.S.C.M.H.A., II.15, 1892`) ; 5 258 citations |
| **Résolution** | auteur + année (+ lettre) → entrée de la bibliographie ; secours sur les co-auteurs, les années en plage (`1860-1861a`) ; si plusieurs candidats : `bib_candidates` sans choix arbitraire |
| **`ARTEFACTS`** | lexique de ~95 termes en catégories `CERAMIQUE, PARURE, ARMEMENT, OUTIL, MONNAIE, LITHIQUE, VERRE, OS, CONSTRUCTION, SCULPTURE_EPIGRAPHIE, METALLURGIE, TRANSPORT, MATERIAU, TEXTILE` ; tags `CATEGORIE/terme` séparés par `|` (occurrences dans `METADATA.artefacts`) ; recherche dans le texte **sans les citations** |
| **`DATE_DEBUT_FOUILLE`** | plus ancienne année 1700-2010 **écrite dans le texte, dans une phrase qui parle de découverte / fouille / travaux** (hors citations) ; sinon vide. Toutes les années retenues sont dans `METADATA.annees_fouille` |
| **`DATE_PUBLICATION_PREMIERE/DERNIERE`** | plus petite / plus grande année des citations du paragraphe (1500-2001) |
| **`DATE_SITE_TEXTE`** | libellés de datation **recopiés tels qu'écrits** (« Hallstatt D1 », « IIe siècle », « gallo-romaine précoce »…) ; aucune conversion en années |
| **`DATE_SITE_DEBUT/FIN`** | uniquement les années **écrites en toutes lettres avec « av./apr. J.-C. »** (« 707 av. J.-C. ») ; vide sinon (39 sites) |
| **`BIBLIOGRAPHY`** | citations complètes résolues (`Forrer R. 1903b = titre…`) ; non résolues : citation brute |

### D2. Résultats (1 758 paragraphes)

- Bibliographie : 2 400 entrées ; 5 258 citations dont **3 869 résolues (74 %)** ; 303 ambiguës (plusieurs candidats) ; le reste n'a pas d'entrée correspondante dans la liste (ex. Sigrist 1990) ou une revue hors sigles.
- Années de fouille explicites : 1 313 sites ; publication : 1 425 ; libellé de datation dans le texte : 924 ; bornes numériques explicites : 39.
- Artefacts : 1 321 sites avec au moins un tag (les plus fréquents : céramique, tuile, monnaie, tesson, ossement, sigillée).

### D3. Limites (non mesurées)

- **Aucune validation sur échantillon** : seuls les sites d'Achenheim ont été relus (1890 → fouille du site 003, 1903-1985 → publications, `Hallstatt C ; Hallstatt D ; La Tène finale ; gallo-romain précoce`).
- **Date de début de fouille = année écrite, rattachée à la phrase par mots-clés** (fouill-, découv-, travaux, sondage…) ; peut retenir une année qui concerne un autre événement de la même phrase. Pas de distinction entre découverte fortuite, fouille et prospection.
- **Date de publication ≠ date de la notice** : c'est l'année des références citées ; une publication ultérieure non citée n'est pas vue.
- **Date du site** : plus aucune date calculée. Les libellés listent toutes les mentions du paragraphe (y compris d'occupations différentes) ; ils ne disent pas laquelle concerne quelle structure.
- **Artefacts** : lexique écrit à la main, non évalué. Faux positifs probables (`coupe`, `pot`, `lame`, `bol`, `lampe`), faux négatifs (pluriels rares, termes allemands, descriptions sans le nom). Les matériaux (`bronze`, `fer`, `grès`) sont des tags, pas des objets. Aucune quantité ni association objet/structure.
- **Bibliographie** : l'analyse des en-têtes d'auteur peut se tromper (auteur rattaché à l'entrée précédente) ; les titres multi-lignes peuvent être coupés ; 26 % des citations restent non résolues ; la liste des sigles de revues est incomplète (45).
- **Format ArkeoGIS** : les 7 colonnes ajoutées s'ajoutent à `METADATA` et `RAW_TEXT` ; aucun test d'import réel n'a été fait.

### D4. Reproduire

```bash
cd sub_projet/cag-extract-rs
python3 enrich_sites.py out        # lit sites.jsonl + le PDF ; écrit bibliography/site_references/sites_enriched
python3 export_tables.py out
python3 export_arkeogis.py out [--iron-age-only]
```

Le fichier historique `out/67-001_sites.csv` (premier export manuel) est **périmé** : utiliser `20250806_CAG67_ArkeoGis.csv`.

---

## E. Index du CAG (pages 661-735) — `index_extract.py`

| Fichier (`out/`) | Contenu | Volume |
|---|---|---|
| `index.csv` | index alphabétique, thématique (I à VIII + sous-thèmes) et des lieux-dits : une ligne par (terme, commune, n° `N*`) ; colonnes `term`, `term_base`, `qualifier` (ex. `ambre (perle)`), `commune_id`, `star`, **`site_id`** (jointure avec `sites.jsonl`), `tab` (`[tab. N]`), `incertain` (`?`), `plage` (`9* à 13*` développé), `page`, `entry` (texte brut) | 23 961 lignes dont 12 934 reliées à un site |
| `index_communes.csv` | `NNN - Nom (carte)` | 562 communes |
| `index_figures.csv` | `Fig. N` + suffixe/groupe, légende, page du livre | 587 figures sur 589 (386 et 483 non retrouvées) |
| `index_tableaux.csv` | 31 tableaux (mobilier des tumulus, sépultures mérovingiennes) | 31 |
| `index_inscriptions.csv` | divinités, bornes, épitaphes, fragments, cachets : commune, `N*`, références C.I.L. / Espérandieu | 249 lignes (partie B « supports divers » : parsée approximativement) |
| `table_des_matieres.csv` | table des matières imprimée | 40 lignes |
| `index_entries.jsonl` | entrées brutes avant éclatement par commune | |

Usage de l'index :
- **Autorité pour les titres déformés** : `index_communes.csv` est lu par le Rust (`--out`/`index_communes.csv`) pour reconnaître les titres de commune en lettres espacées ; il faut donc lancer `index_extract.py` **avant** `cag-extract` (le fichier est réutilisé s'il existe).
- **Contrôle croisé** : les mentions `commune (N*)` de l'index donnent une vérité terrain partielle pour valider les artefacts / types détectés (non exploitée à ce jour).

Limites : l'index suppose que `N*` = `index_star` du site ; sites sans étoile (communes à notices courtes) restent au niveau de la commune ; `incertain` ne reprend que `?` ; les renvois « cf. aussi » sont conservés dans `term`.

Ordre d'exécution :
```bash
python3 index_extract.py out      # 1) index (crée index_communes.csv)
./target/release/cag-extract ... --out out
python3 index_extract.py out      # 2) relance pour relier les index aux site_id
python3 enrich_sites.py out && python3 export_tables.py out && python3 dedup_sources.py out && python3 export_arkeogis.py out
```

---

## F. Bibliographie du CAG en fichiers de liaison (`biblio.py`, `enrich_sites.py`)

Source : `out/lines.jsonl` (pages 7 à 79). Un paragraphe commence quand l'interligne dépasse 4 pt ; une entrée commence par `AAAA[a] =` (années espacées « 19 0 0 = » comprises, listes `1804, 1813 =`, `C.I.L., XIII =`, auteurs en ligne `Anonyme 1836 =`, `Collectif`).

| Fichier (`out/`, CSV virgule + JSONL) | Contenu |
|---|---|
| `bibliography.csv` | **2 415 références** : `id` (B0000…), `section` (bibliographie / annexe_rapports p. 71-79), `authors_raw`, `authors`, `year`, `year_first/last`, `year_letter`, `a_paraitre`, `anonyme`, `title`, `in_source`, `journal_sigle`, `volume`, `in_book_editor`, `pages`, `n_pages`, `text`, `citation`, `key`, `page`, **`n_citations`, `site_ids`, `commune_ids`** (qui cite cette référence) |
| `bibliography_links.csv` | **5 366 citations** trouvées dans les notices → `site_id`, `commune_id`, `kind` (auteur/revue), `authors_cites`, `year`, `pages`, `citation_brute`, `bib_id`, `bib_candidates`, `citation_complete` |
| `bibliography_unresolved.csv` | citations d'auteur non résolues, regroupées (246) : nombre de citations/sites, candidats éventuels |
| `bibliography_sigles.csv` | 165 sigles et revues (`C.A.A.A.H.` → titre) |
| `bibliography_sources_antiques.csv` | 8 sources littéraires (César, Ammien Marcellin, Grégoire de Tours…) |

Résolution : auteur + année (+ lettre) ; co-auteurs ; plage d'années (`Espérandieu, 1918` → recueil 1907-1938) ; plusieurs candidats → `bib_candidates` sans choix arbitraire. Résultat : **3 787 citations d'auteur sur 4 456 reliées (85 %)**, 323 ambiguës, le reste absent de la liste du livre (ex. Schnitzler 1979, Schweighaeuser 1828) ; 994 références sur 2 415 sont citées au moins une fois dans les notices.

Utilisation pour relier les données :
- `site_id` ↔ `bib_id` via `bibliography_links.csv` ; `commune_ids` dans `bibliography.csv` pour remonter aux communes ;
- `key` (`auteur|année`) pour rapprocher d'autres bases (Patriarche, AFEAF…) ;
- `journal_sigle` + `volume` + `pages` pour retrouver l'article dans les sigles.

Limites : `title` coupé au premier « dans » (monographies : segment jusqu'à la première virgule, approximatif) ; césures conservées (« topogra- phisch ») ; sigles : certaines lignes de continuation (« misch-Germanisches… ») sont des fragments, quelques sigles manquent ; non relue manuellement sur échantillon.

---

## G. Chargement Neo4j et DuckDB (`sub_projet/cag-load-rs`) et altitudes IGN

- **Altitudes** : `fetch_altitudes.py` interroge l'altimétrie IGN (RGE ALTI) pour les 552 points distincts (centres de communes et lieux-dits appariés) ; résultat en cache `out/altitudes_ign.json`, colonne `ALTITUDE` de l'export ArkeoGIS et `METADATA.altitude_origine`. Validation : 360/371 centres de communes (97 %) dans la plage d'altitude du titre CAG ± 30 m. C'est l'altitude du **centre de la commune**, sauf 41 sites à lieu-dit apparié.
- **Neo4j** (`cag-neo4j`) et **DuckDB** (`cag-duckdb`) : voir `sub_projet/cag-load-rs/README.md`. Dernier chargement : 311 sites, 755 phases, 1 630 sources, 79 artefacts, 3 015 termes d'index (4 121 mentions de sites + 11 020 de communes), 2 415 références, 585 figures dans Neo4j ; base DuckDB : 814 sites (503 anciens + 311 CAG), 1 550 phases, 2 928 sources, 2 318 raw_records, plus les tables `cag_*` complètes (1 758 sites).
- **Limites** : `Journal` (citations de revues sans entrée bibliographique) non chargées dans Neo4j ; `ExternalRecord` identifie une ligne par fichier et numéro de ligne (non stable si le fichier source change) ; les sites CAG hors âge du Fer ne sont pas dans les tables de l'application (seulement dans `cag_*`) ; les phases incluent aussi les périodes non fer détectées (Bronze, gallo-romain…), à filtrer si l'interface ne les attend pas ; conversion WGS84 → Lambert-93 implémentée à la main (comparée à `pyproj` sur Achenheim : écart < 1 m ; un seul point comparé).
