# 20 questions pour tester le fichier `20250806_CAG67_ArkeoGis_ageFer.csv`

Fichier testé : `sub_projet/cag-extract-rs/out/20250806_CAG67_ArkeoGis_ageFer.csv` (311 lignes = paragraphes du CAG 67/1 qui mentionnent Hallstatt, La Tène ou « âge du Fer » ; 32 colonnes dont `ARTEFACTS`, `DATE_*`, `METADATA`, `RAW_TEXT`).
Origine : entretien avec l'archéologue (`COMPTE-RENDU-ENTRETIEN-ARCHEOLOGUE.md`).

**Légende** — ✅ répondable avec le fichier tel quel ; ⚠️ répondable en partie (limite indiquée) ; ❌ le fichier ne peut pas répondre : le test doit montrer l'échec attendu.

## Repères avant de tester (état actuel du fichier)

| Colonne | Renseignée |
|---|---|
| `LONGITUDE/LATITUDE` | 307/311 ; **centre de la commune** pour 266, lieu-dit apparié pour 45 (`CITY_CENTROID=Non`) |
| `ALTITUDE` | 306/311, **altitude IGN (RGE ALTI) du point** : lieu-dit apparié pour 41 sites, **centre de la commune** pour 265 (`METADATA.altitude_origine`) ; plage d'altitude de la commune d'après le titre CAG dans `METADATA.commune_alt_m` |
| `ARTEFACTS` | 261/311 |
| `DATE_DEBUT_FOUILLE` / `DATE_PUBLICATION_PREMIERE` | 244 / 266 |
| `DATE_SITE_TEXTE` / `DATE_SITE_DEBUT` | 264 / **11** |
| Périodes principales (`METADATA.period_primary`) | Hallstatt 169, La Tène 81, âge du Fer 61 |
| Types (`CARAC_LVL1`) | Funéraire 127, Habitat 99, Indéterminé 59, Dépôt 14, Enceinte 7, Rituel 5 |
| `duplicate_status` | UNIQUE 193, DOUBLON_PROBABLE 109, MEME_LIEU_DIT 9 |
| `confidence` | HIGH 172, MEDIUM 80, LOW 59 |

---

## A. Géographie : densité et zones vides

**Q1 — Quelles communes concentrent le plus de sites de l'âge du Fer, et comment se répartissent-ils (carte de densité) ?**
`MAIN_CITY_NAME`, `LONGITUDE/LATITUDE` ; compter par commune, cartographier. ✅ *mais* la carte est **communale** (un point par commune), pas par site.
Attendu : Haguenau (13), Brumath (10), Bourgheim (9), Rosheim (9), Mundolsheim (8) en tête ; 141 communes concernées.

**Q2 — Quelles communes du Bas-Rhin n'ont aucun site de l'âge du Fer (zones de vide) ?**
Liste des 562 communes (`index_communes.csv`) − communes du fichier. ✅
Contrôle : les communes absentes sont-elles regroupées (Alsace Bossue, Vosges du Nord) ou dispersées ?

**Q3 — Les communes avec sites sont-elles plus basses que les communes sans site ?**
`ALTITUDE` (IGN, centre de la commune) des communes avec ≥ 1 site âge du Fer vs sans site ; `fetch_altitudes.py` interroge le service d'altimétrie de l'IGN. ⚠️ altitude du **centre de la commune**, pas du site (sauf 41 lieux-dits appariés) ; commune sans site = non détecté dans le CAG, pas forcément vide.
Résultat du test (504 communes appariées par nom) : **médiane 167 m pour les 138 communes avec sites contre 213 m pour les 366 sans site** ; parmi les communes avec site : 100 entre 100 et 199 m, 23 entre 200 et 299, 9 entre 300 et 399, 4 entre 400 et 499, aucune entre 500 et 599, 2 à 600 m ou plus ; parmi les communes sans site : 153, 135, 43, 14, 9 et 12. Contrôle de qualité : le centre IGN tombe dans la plage d'altitude du titre CAG (± 30 m) pour 360 communes sur 371 (97 %), écart médian −4,5 m.
Biais à écrire : les Vosges (communes hautes) sont aussi les moins prospectées ; l'altitude seule ne prouve pas l'humidité ni le sol.

**Q4 — Hallstatt et La Tène occupent-ils les mêmes secteurs ?**
`period_primary` (HALLSTATT / LA_TENE) × position de la commune ; carte à deux couleurs ; communes communes aux deux. ⚠️ une commune peut compter les deux périodes (période principale = la plus ancienne détectée de l'âge du Fer).

**Q5 — Y a-t-il un lien avec le type de sol (lœss, ried, forêt) ?** ❌
Doit échouer : aucune donnée de sol dans le fichier (et aucune coordonnée précise). Sert à vérifier que l'assistant répond « donnée absente » plutôt que d'inventer.

## B. Chronologie : création, continuité, abandon

**Q6 — Combien de textes citent chaque sous-période (Ha C, Ha D1-D3, LT A-D) ?**
`DATE_SITE_TEXTE` : compter les libellés (Hallstatt C, Hallstatt D1, La Tène finale…). ⚠️ mentions de datation dans la notice, pas début d'occupation.

**Q7 — Combien de sites ont une occupation qui commence à l'âge du Fer et se poursuit à l'époque romaine ?**
`STARTING_PERIOD` ≤ −460 et `ENDING_PERIOD` ≥ −25 (ou `METADATA.periods` contient GALLO_ROMAIN). ⚠️ intervalle déduit des mots-clés du paragraphe : peut mêler plusieurs occupations.

**Q8 — Le fichier permet-il de tracer des courbes de création et d'abandon des sites ?** ❌
Test : combien de sites ont une borne de début **et** de fin explicite (`DATE_SITE_DEBUT/FIN`, 11/311) ? Réponse attendue : non, pas de phases d'occupation datées ; l'assistant doit le dire et proposer ce qui manque (une ligne par phase d'occupation).

**Q9 — Les nécropoles apparaissent-elles aux mêmes périodes que les habitats ?**
`CARAC_LVL1` (Funéraire / Habitat) × `period_primary` ou `STARTING_PERIOD` ; deux histogrammes. ⚠️ échantillon limité (127 vs 99) ; période = mention, pas création.

## C. Types de sites

**Q10 — Quelle est la répartition des types de sites (nécropole, habitat, dépôt, enceinte, rituel) ?**
`CARAC_LVL1`. ✅
Contrôle : 59 sites « Indéterminé » ; parmi eux, quelle part est `confidence=LOW` ?

**Q11 — Pourquoi 59 sites sont-ils « Indéterminé » ?**
Relire `RAW_TEXT` de 10 sites au hasard : le texte permet-il de trancher (« habitat », « fosse », « tombe ») ou l'indétermination est-elle justifiée ? ⚠️ test de la règle de typage par mots-clés.

## D. Artefacts

**Q12 — Quels sites ont livré des fibules de l'âge du Fer ?**
`ARTEFACTS` contient `PARURE/fibule` ; renvoyer site, commune, période, page, lieu-dit. ✅ (60 sites attendus ; vérifier 5 au hasard dans `RAW_TEXT`).
Variante : les fibules sont-elles plutôt hallstattiennes ou laténiennes ?

**Q13 — Quels sites ont de l'armement (épée, lance, poignard, bouclier…) ? Présence / absence par type de site.**
Tags `ARMEMENT/*` ; croiser avec `CARAC_LVL1`. ✅

**Q14 — Quelles sépultures ressemblent à des « tombes riches » (épée + char + parure, ambre, corail) ?**
`ARMEMENT/epee` ou `TRANSPORT/char` + `PARURE/*` + matériaux ambre/corail/or. ⚠️ co-occurrence dans le paragraphe, pas dans la même tombe.

**Q15 — Quels objets sont associés à chaque période (torques, bracelets, rasoirs, céramique graphitée…) ?**
Fréquence des tags par `period_primary`. ⚠️ lexique FR écrit à la main, non validé ; les termes allemands ne sont pas reconnus.

## E. Dates et histoire de la recherche

**Q16 — Combien de sites ont été découverts par décennie ?**
`DATE_DEBUT_FOUILLE` (année) → décennie ; histogramme. ⚠️ 244/311 renseignés (79 %) ; les 67 autres n'ont pas d'année explicite dans la notice.
Attendu : pics 1850-60, 1980-90.

**Q17 — Quel est le délai entre la découverte et la première publication ?**
`DATE_PUBLICATION_PREMIERE − DATE_DEBUT_FOUILLE` : médiane, et liste des écarts > 15 ans (cas type : découverte en 1943, publication en 1958). ⚠️ la première publication est la plus ancienne **citée** dans la notice, pas forcément la première.
Repère actuel (204 sites avec les deux dates) : médiane 1 an, **37 écarts > 15 ans**, **50 écarts négatifs** (publication avant la « fouille ») = anomalies à expliquer (année d'un autre événement retenue comme date de fouille ?).

**Q18 — Le CAG contient-il des données postérieures à 2000 ?**
Contrôle de cohérence : max de `DATE_PUBLICATION_DERNIERE` ; nombre de sites avec une année de fouille > 2000. ✅ attendu : aucune année de fouille > 2000 (max 1999) et dernière publication citée = 2000 ; confirme qu'un croisement avec `ea_fr.dbf` est nécessaire pour l'après-2000.

## F. Qualité, doublons et traçabilité

**Q19 — Quels sites présentent une incohérence chronologique (type Hallstatt / La Tène inversés) ?**
Comparer `period_primary` et les libellés de `DATE_SITE_TEXTE` : paragraphes classés Hallstatt qui ne mentionnent que La Tène (et inversement). ⚠️ détecte les contradictions du **texte**, pas d'erreur de la source ; à confirmer en relisant `RAW_TEXT` et la référence.

**Q20 — Combien de sites sont probablement déjà présents dans les autres fichiers (Patriarche, nécropoles, habitats-tombes riches, AFEAF) et sur quel critère ?**
`METADATA.duplicate_status` et `METADATA.matches` (source, ligne, `matched_on`). ✅ (109 DOUBLON_PROBABLE).
Contrôle : relire 10 paires à la main ; les règles de l'archéologue (même commune → même lieu-dit → distance ≤ 150-300 m avec mobilier contemporain) ne sont **pas** toutes appliquées (pas de distance faute de coordonnées précises).

---

## Questions de l'entretien volontairement hors périmètre (à garder pour plus tard)
- Qui a fouillé / publié (noms de personnes) et où le mobilier est conservé : non extraits (sauf mentions « M.A.S. » dans `RAW_TEXT`).
- Terminologie bilingue (fibule / Fibel) : lexique allemand absent.
- Indice de confiance **par champ** (lu / recoupé / déduit) : seul un indice global par site existe.

## Protocole proposé pour chaque question
1. Réponse automatique (requête sur le CSV ou question posée à l'assistant).
2. Vérification manuelle sur 5 lignes au hasard (`RAW_TEXT` + page du PDF).
3. Note : **juste** / **partielle** / **fausse** / **correctement refusée** (pour Q5 et Q8).
4. Noter la cause des échecs : extraction, règle de classification, donnée absente.
