## 1. Normalisation chronologique (assistant-period-normalization)

- [ ] 1.1 Étendre `data/reference/periodes.json` : motifs de siècles (« VIe s. av. J.-C. »…)
      et normalisation des accents — motifs existants conservés (additif, compatible).
- [ ] 1.2 Créer `web/server/periods.js` : normalisation lisant `periodes.json` (motifs +
      `sub_period_regex` + bornes), miroir de `periode.py`/`datation_parser.py` ; parsing des
      siècles → intervalle d'années → période contenante ; fold des accents avant comparaison.
- [ ] 1.3 Ajouter l'outil `normaliser_periode` dans `web/server/assistant-tools.js` (schéma Zod
      strict, lecture seule du référentiel, renvoie période canonique + sous-période + bornes).
- [ ] 1.4 Mettre à jour le prompt système de `assistant.js` (liste des outils + règle
      « variantes → même période canonique »).
- [ ] 1.5 Tests unitaires : variantes d'une même période → même résultat ; siècles ; accents ;
      texte inconnu → `indéterminé` sans bornes inventées.
- [ ] 1.6 Test de parité JS ↔ Python : mêmes variantes → même période/sous-période/bornes.

## 2. Outils spatiaux DuckDB (assistant-spatial-tools)

- [ ] 2.1 Module de requêtes DuckDB lecture seule (`web/server/` ou `index.js`) : rayon
      haversine (point/site), distance au proxy du Rhin, couloir entre deux points — en
      réutilisant `haversineM()` / `distanceAuRhinM()` / `RHIN_PROXY_LINE`.
- [ ] 2.2 Outil `sites_autour_de` : rayon autour d'un point (`latitude`/`longitude`) ou d'un
      `site_id` ; tri par distance ; `exclus_sans_coordonnees` compté à part.
- [ ] 2.3 Outil `sites_le_long_cours_eau` : distance au **proxy documenté** du Rhin ; label
      proxy explicite ; autre cours d'eau → « non documenté » (aucun tracé inventé).
- [ ] 2.4 Outil `sites_entre_localites` : couloir (buffer autour du segment [A, B], rayon
      paramétré) ; localité hors zone signalée.
- [ ] 2.5 Tests unitaires spatiaux sur **jeu de données connu figé** (coordonnées + distances
      attendues calculées indépendamment par haversine).
- [ ] 2.6 Test lecture seule : aucun mot-clé d'écriture dans les requêtes ; `READ_ONLY`.

## 3. Agrégation + mini-graphique (assistant-aggregation)

- [ ] 3.1 Outil `agreger_sites` (`groupe: periode | type | zone`) : `GROUP BY` DuckDB,
      `COUNT(DISTINCT site_id)` pour les périodes ; modalité sans donnée signalée (pas de zéro
      inventé).
- [ ] 3.2 Rendu mini-graphique dans `web/src/components/Assistant.tsx` : barres SVG inline
      (hauteur ∝ compte), `role="img"` + texte alternatif des comptes, accessible au clavier.
- [ ] 3.3 Tests : comptes par période/type/zone ; valeur absente signalée ; lecture seule.

## 4. Jeu d'évaluation (delta assistant-eval)

- [ ] 4.1 Relever la borne du validateur de `questions.yaml` de 30–50 à 30–60 (runner).
- [ ] 4.2 Ajouter des questions chronologiques (normalisation) avec `oracle`, `attendu` et
      `outil_attendu: normaliser_periode`.
- [ ] 4.3 Ajouter des questions spatiales (rayon point/site, cours d'eau proxy, entre
      localités) avec `oracle` et `attendu`.
- [ ] 4.4 Ajouter des questions d'agrégation (comptes par période/type/zone).
- [ ] 4.5 Relancer l'évaluation (couche A `--tools-only` + couche B `llama3.2:3b`) et
      consigner la nouvelle baseline dans `web/tests/eval/BASELINE.md`.

## 5. Vérification finale

- [ ] 5.1 `cd web && npm test` passe (y compris les nouveaux tests).
- [ ] 5.2 `npm run eval -- --tools-only` passe à 100 % sur la couche A (nouvelles questions
      incluses).
- [ ] 5.3 Invariant : aucune écriture dans DuckDB ni Neo4j (test dédié).
- [ ] 5.4 Mettre à jour `README.md` / docs de l'assistant (nouveaux outils, `npm run eval`).