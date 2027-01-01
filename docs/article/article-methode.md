---
title: "De la notice au site : extraire la Carte archéologique du Bas-Rhin et réunir les inventaires de l'âge du Fer dans le Rhin supérieur"
author:
  - "Bertrand Béhague (<bertbehague@gmail.com>)"
  - "Nicolas Rineau (<nicolas@rineau.eu>)"
lang: fr
abstract: |
  La *Carte archéologique de la Gaule* 67/1 décrit en texte continu les découvertes faites dans le Bas-Rhin jusqu'à la fin des années 1990. Nous en avons extrait 1 758 notices (1 816 fiches avec leurs sous-lieux numérotés), puis nous les avons rapprochées de douze fichiers de recherche et d'inventaire portant sur la Protohistoire du Rhin supérieur (4 115 fiches supplémentaires, soit 5 931 fiches au total). L'extraction conserve le texte, la page et la ligne d'origine. Le rapprochement repose sur des règles déterministes appliquées successivement au numéro d'entité archéologique, au lieu-dit, à la distance et à la période. Il propose 710 regroupements sur l'ensemble du corpus (dont 455 dans le Bas-Rhin) et soumet 467 cas à l'arbitrage de l'archéologue (dont 294 dans le Bas-Rhin). Quand on cache les numéros officiels, la comparaison des lieux et des périodes entre sources distinctes retrouve 58 % des correspondances connues, et 61 % de ses propositions portent le même numéro (62 % et 65 % en incluant un second export de Patriarche). Aucun regroupement n'a encore été validé par un archéologue ; ces résultats montrent qu'un tel outil prépare la critique des sources sans la remplacer.

  **Mots-clés.** Âge du Fer, Bas-Rhin, Rhin supérieur, carte archéologique, inventaire, couplage d'enregistrements, doublons, critique des sources.

  **Abstract.** *Volume 67/1 of the* Carte archéologique de la Gaule *describes discoveries made in the Bas-Rhin up to the late 1990s as continuous text. We extracted 1,758 entries (1,816 records including numbered sub-locations) and matched them against twelve research and inventory files covering the later prehistory of the Upper Rhine (4,115 additional records; 5,931 records in total). Extraction preserves the original wording, page and line. Rule-based matching relies sequentially on the national archaeological entity number, place-name, distance and period. It proposes 710 groups across the full corpus (455 in the Bas-Rhin) and refers 467 cases to an archaeologist (294 in the Bas-Rhin). When official numbers are hidden, comparing places and periods across distinct sources recovers 58% of known matches, and 61% of its proposals share the same number (62% and 65% when including a second Patriarche export). None of the groups has yet been validated by an archaeologist; these results show that such a tool prepares source criticism without replacing it.*
---

*Version de travail. Les regroupements présentés n'ont pas encore été validés par un archéologue ; les passages concernés le signalent.*

# Pourquoi réunir ces inventaires

Étudier le rythme de création et d'abandon des sites, leur densité ou leur altitude suppose de savoir combien il y en a. Or un même gisement figure souvent dans plusieurs inventaires, sous des noms, des communes ou des échelles d'enregistrement différents. L'ensemble tumulaire de Haguenau / Schirrhein « Fischerhübel – Kurzgeländ » en donne la mesure : il apparaît dans sept de nos sources, en huit fiches.

| Source | Désignation | Datation indiquée |
|---|---|---|
| [CAG 67/1, notice 67-180-013](fiche:cag67:67-180-013) | Fischerhübel et Kurzgeländ | du Néolithique à La Tène |
| [Patriarche, 67 180 0014](fiche:patriarche:01196) | FISCHERHUBEL ET DE KURZGELAEND | âge du Bronze – âge du Fer |
| [Alsace-Bâle](fiche:alsace_bale:71) | Fischerhuebel-Kurzgelaend | aucune |
| [BdD Proto Alsace](fiche:proto_alsace:haguenau/kurzgeland) | Kürzgeland | Bronze final |
| [Nécropoles BF IIIb – Ha D3](<fiche:necropoles:schirrhein haguenau/fischerhuebel kurzgelaend>) | Fischerhuebel-Kurzgelaend | âge du Bronze à La Tène A/B |
| [Habitats et tombes riches](<fiche:tombes_riches:haguenau/kurzgeland tum 88 tombe ii>) | Kurzgeland, tumulus 88, tombe II | Hallstatt D2 |
| [Habitats et tombes riches](<fiche:tombes_riches:haguenau schirrhein/fischerhubel kurzgeland tum2 tombe ii>) | Fischerhübel-Kürzgeland, tumulus 2, tombe II | Hallstatt D2/D3 |
| [AFEAF 2026](fiche:afeaf_2026:26) | Kurzgelaeng | Bronze final |

*Tableau 1. Un ensemble tumulaire à cheval sur Haguenau et Schirrhein, huit fiches. Regroupement proposé par le programme (V2-0082), à vérifier. Chaque source renvoie à sa fiche.*

Sans rapprochement, une carte de densité compterait huit points. Une fusion sans contrôle effacerait à l'inverse deux distinctions essentielles que ce même exemple illustre déjà : la hiérarchie des échelles (une nécropole entière, un tumulus et une tombe individuelle) et la succession chronologique (des mentions limitées au Bronze final réunies avec des tombes du Hallstatt D2/D3 par l'intermédiaire des notices multi-périodes). L'objectif n'est donc pas d'écraser les inventaires dans une table unique, mais de relier leurs fiches de manière traçable et réversible.

# Les sources

## La Carte archéologique de la Gaule (Bas-Rhin)

Le volume 67/1 (Flotté, Fuchs 2000) est un pré-inventaire couvrant le seul département du Bas-Rhin. Il dépouille la bibliographie, les archives du service régional de l'archéologie et les collections des musées, sans vérification systématique de chaque mention. Il décrit les découvertes par commune. Chaque notice commence par un rang (`1*`, `2*`) et, le plus souvent, par un numéro entre parenthèses.

Ce numéro est celui de l'entité archéologique dans l'inventaire national Patriarche (Chaillou, Thomas 2007). Précédé du numéro de la commune, il forme une clé commune aux deux documents : la notice [`(004)` de Bœsenbiesen](fiche:cag67:67-053-004), commune 053, au lieu-dit Brunnenplatz, correspond à l'entité `67 053 0004`. Le numéro de commune du volume est le code INSEE. Sur les 562 numéros répertoriés dans l'index du volume (qui inclut d'anciennes communes fusionnées, comme Altenstadt), 554 correspondent encore à un code du référentiel historique INSEE : 551 portent le même nom et trois ont été renommées. Au total, 333 communes du Bas-Rhin comportent au moins une notice extraite dans notre table.

## Les fichiers de recherche et d'inventaire (Rhin supérieur)

Alors que la CAG 67/1 se limite au Bas-Rhin, les douze fichiers retenus pour le rapprochement couvrent plus largement la Protohistoire du Rhin supérieur (Bas-Rhin, Haut-Rhin, Bade-Wurtemberg, région de Bâle et marges lorraines). Ils réunissent 5 124 lignes brutes, ramenées à 4 115 fiches après agrégation intra-source par lieu pour les tables organisées à la tombe, à l'individu ou à l'étape chronologique. Avec les 1 816 fiches de la CAG 67/1, le corpus traité compte 5 931 fiches (3 487 dans le Bas-Rhin, 1 183 dans le Haut-Rhin et 1 261 hors Alsace). Tous les fichiers sont [décrits et téléchargeables](depot:fiches/README.md#sources) dans le dépôt.

| Source | Lignes | Fiches | 67 | 68 | Autres | N° EA | Pts précis |
|--------------------------------------|-------:|-------:|-----:|-----:|-------:|------:|-----------:|
| CAG 67/1 (volume imprimé) | 1 816 | 1 816 | 1 816 | 0 | 0 | 1 425 | 0 |
| Patriarche, âge du Fer | 836 | 836 | 464 | 372 | 0 | 836 | 0 |
| `ea_fr` (export SIG Patriarche) | 42 | 33 | 33 | 0 | 0 | 33 | 33 |
| Alsace-Bâle AF | 1 083 | 1 083 | 436 | 345 | 302 | 0 | 921 |
| BdD Proto Alsace | 1 127 | 909 | 514 | 352 | 43 | 181 | 0 |
| Nécropoles BF IIIb – Ha D3 | 339 | 278 | 85 | 60 | 133 | 0 | 243 |
| Inhumations en silos | 81 | 46 | 35 | 10 | 1 | 0 | 37 |
| Habitats et tombes riches | 107 | 91 | 39 | 11 | 41 | 0 | 0 |
| Mobilier des sépultures | 310 | 32 | 9 | 10 | 13 | 0 | 21 |
| BDD funéraire AFEAF 2024 | 400 | 20 | 11 | 6 | 3 | 0 | 0 |
| AFEAF 2026 | 27 | 27 | 20 | 7 | 0 | 0 | 0 |
| ADAB 2011 (Bade, ArkeoGIS) | 656 | 655 | 24 | 9 | 622 | 0 | 122 |
| Loup-Bernard (Bade-Wurt., ArkeoGIS) | 116 | 105 | 1 | 1 | 103 | 0 | 0 |
| **Total** | **6 940** | **5 931** | **3 487** | **1 183** | **1 261** | **2 475** | **1 377** |

*Tableau 2. Les treize sources du corpus, par nombre de lignes lues, de fiches après agrégation intra-source, de territoire (67 : Bas-Rhin ; 68 : Haut-Rhin ; Autres : Bade-Wurtemberg, Suisse, Lorraine…), de fiches portant un numéro officiel d'entité archéologique (N° EA) et de coordonnées précises.*

Ces sources n'ont ni la même unité ni la même précision. L'extrait de Patriarche compte une ligne par entité archéologique, sans coordonnées dans le tableur fourni ; le fichier `ea_fr` est un second extrait géolocalisé de Patriarche (33 entités du Bas-Rhin, dont 32 figurent déjà dans l'extrait principal). D'autres tables comptent une ligne par occupation, par étape chronologique, par tombe ou par individu. Les bases allemandes diffusées par ArkeoGIS (Bernard 2012 ; Bernard, Benkhalid, Droux 2024) donnent souvent les coordonnées du centroïde communal, qui ne peuvent servir à mesurer une distance entre sites.

Deux des fichiers de recherche, Alsace-Bâle et BdD Proto Alsace, partagent des libellés identiques dans 334 des 514 paires probables qui les relient. L'un a sans doute servi à l'autre, ou tous deux à une même source. Leur accord ne constitue donc pas une confirmation indépendante.

# Extraire le texte du PDF

## Lire la page

Le PDF de la CAG 67/1 contient une couche de texte : la reconnaissance optique de caractères est inutile. Un programme écrit en Rust lit chaque ligne avec sa position et la hauteur de ses caractères, puis rétablit l'ordre des deux colonnes. La hauteur distingue les titres de commune, le corps du texte et les légendes. Une notice s'ouvre sur un rang suivi d'une étoile ou sur un numéro entre parenthèses, en début de paragraphe. Les mots coupés en fin de ligne sont recollés, sauf dans des composés comme « gallo-romain ».

Quatre états du texte sont conservés : la ligne telle qu'elle est imprimée, la notice brute, la notice recollée et les champs interprétés. Toute valeur peut ainsi être ramenée à sa page.

## Interpréter sans inventer

Les périodes et les types de vestiges sont repérés par des mots écrits dans la notice. Aucune date n'est calculée. Aucune coordonnée n'est attribuée à un site que le volume ne localise pas.

Une notice muette pose un problème particulier. « Un tumulus a été repéré » ne dit rien de sa date, alors que l'inventaire national classe d'ordinaire ces monuments en « âge du bronze – âge du fer ». Les écarter revenait à faire disparaître une partie du paysage funéraire. Nous distinguons donc quatre situations.

| Statut | Critère | Notices |
|---|---|---:|
| Lu | Hallstatt, La Tène ou âge du Fer est écrit | 274 |
| Protohistoire | « protohistorique », sans autre précision | 39 |
| Possible | tumulus, enclos ou fosses non datés, monnaies gauloises | 260 |
| Non | aucun indice | 1 185 |

*Tableau 3. Statut des 1 758 notices de base au regard de l'âge du Fer. Liste : [cag67.csv](depot:fiches/donnees/par-source/cag67.csv), colonne « statut_age_du_fer », où les 58 lieux numérotés à l'intérieur des notices forment des lignes supplémentaires (soit 1 816 fiches au total).*

Le statut « possible » désigne des notices à relire. Il ne date rien.

# Nettoyer : ce que les erreurs enseignent

La première version de l'extraction a été reprise à partir des lignes conservées (`lines.jsonl`), ce qui a permis de mesurer chaque correction sur l'ensemble des 1 758 notices.

- **Un mot dans un autre.** Le programme cherchait « villa » et le trouvait dans « village ». Cent notices sur 843 étaient ainsi classées romaines sans que le texte le dise, comme les [inhumations mérovingiennes d'Altenheim](fiche:cag67:67-006-002).
- **Un mot pour un autre.** Le « dépôt de la S.R.A. » est un lieu de conservation ([exemple](fiche:cag67:67-156-004)). Le nombre de dépôts archéologiques est passé de 60 à 24.
- **Un adjectif trompeur.** Les « [empereurs gaulois](fiche:cag67:67-302-003) », les « [lieues gauloises](fiche:cag67:67-310-009) » et les amphores de type « [Gauloise 4](fiche:cag67:67-388-003) » appartiennent à l'époque romaine.
- **La mise en page dans le texte.** Des numéros de page s'étaient glissés dans 342 notices.
- **Plusieurs lieux dans une notice.** Trente-sept notices contiennent 58 lieux qui ont leur propre numéro, par exemple [à Bischoffsheim](fiche:cag67:67-045-004). Ils sont désormais séparés en fiches distinctes.

Aucune de ces erreurs n'était visible dans un tableau de résultats. La comparaison avec l'inventaire national et la lecture des textes les ont révélées. Sur les 154 notices de base dont le numéro d'entité figure à l'âge du Fer dans Patriarche, 87 seulement étaient reconnues au départ. Après correction, 141 sont signalées comme lues, protohistoriques ou possibles.

# Réunir les fiches

## Ce qu'est un même site

La règle vient d'un entretien avec un archéologue spécialiste de la période. On part de la commune, puis du lieu-dit. On regarde ensuite la distance : au-delà d'environ 300 m, deux découvertes sont tenues pour deux sites. En deçà, elles n'en forment un que si le mobilier est contemporain. Nous avons ajouté deux seuils opérationnels : sous 150 m, la proximité devient un argument positif (capable de lever l'ambiguïté d'un nom de massif ou de secteur, sans suffire seule à déclencher une fusion automatique) ; en l'absence de nom de lieu commun, une distance inférieure ou égale à 50 m soumet la paire à l'arbitrage, tandis qu'une distance comprise entre 50 m et 150 m la classe en simple *même lieu*.

Pour éviter d'écarter les sites à cheval sur une limite administrative (comme Haguenau et Schirrhein au Tableau 1) ou rattachés à une ancienne commune fusionnée (Altenstadt et Wissembourg), les paires candidates sont formées à la fois par blocage sur le code INSEE de la commune actuelle et par voisinage sur une grille spatiale de 300 m pour les points précis. Au total, 55 824 paires candidates ont été comparées ; deux notices de la CAG 67/1 ne sont jamais comparées entre elles, leurs auteurs les ayant déjà distinguées.

## Quatre preuves

**Le numéro d'entité** est la preuve la plus forte. Il relie 159 paires entre la CAG 67/1 et Patriarche (correspondant aux 154 notices de base mentionnées plus haut, certaines notices regroupant plusieurs numéros ou sous-lieux). Dans 19 cas, une autre preuve contredit le numéro (lieux-dits incompatibles ou distance > 300 m) ; ils sont [soumis à l'archéologue](depot:fiches/donnees/a-trancher.csv).

**Le lieu-dit** demande plus de prudence. Les graphies varient entre français, allemand et alsacien : *Schlützenmatt*, *Schlutzenmatt* ([Nordhouse](fiche:patriarche:011341)). Elles sont ramenées à une forme commune, avec une tolérance d'une faute par mot. À l'inverse, un nom partagé n'indique pas toujours un même lieu. Les mots présents dans plus de 12 communes de la CAG (termes génériques ou noms d'auteurs) sont ignorés. [Koenigsbruck](fiche:patriarche:01139) et [Maegstub](fiche:patriarche:011403) désignent des massifs forestiers qui comptent plusieurs groupes de tumulus : un nom porté par au moins quatre entités d'une même source dans une commune ne suffit plus à les réunir sans proximité mesurée. De même, un lieu cité au fil du texte dans une notice ne situe pas la découverte.

**La distance** n'est calculée qu'entre deux points précis (1 377 fiches). Le centre d'une commune n'est pas l'emplacement d'un site.

**La période** peut séparer deux fiches du même lieu. Dans la comparaison par paires, un habitat du Hallstatt D et une occupation de La Tène finale au même lieu-dit sont reliés en *même lieu* mais ne reçoivent pas de verdict de fusion.

## Règles de décision et regroupement sous contraintes

La démarche reprend le cadre de décision ternaire du couplage d'enregistrements — correspondance, incertitude soumise à un humain, non-correspondance (Fellegi, Sunter 1969 ; Christen 2012) — dans une implémentation **déterministe à règles explicites**, sans estimation probabiliste de poids. Chaque paire reçoit un verdict issu d'un arbre de décision accompagné de ses motifs, ainsi qu'un score heuristique qui sert uniquement à ordonner les liens lors du regroupement : *identique* (255 paires), *probable* (1 611, dont 284 avec la CAG et 1 327 entre autres fichiers), [*à arbitrer*](depot:fiches/donnees/a-trancher.csv) (467 : 294 dans le Bas-Rhin, 123 dans le Haut-Rhin, 47 hors Alsace et 3 entre territoires) ou *même lieu* (1 130). Seules les deux premières catégories donnent lieu à une proposition de fusion.

Réunir A avec B, puis B avec C, peut conduire à confondre deux sites éloignés. Les liens sont donc examinés du plus fort au plus faible, et une fusion est refusée si elle rassemble deux numéros officiels différents, deux notices que les auteurs du volume ont séparées, ou deux points distants de plus de 300 m. Ce contrôle a écarté 246 liens. En revanche, l'algorithme de regroupement ne bloque pas la réunion transitive de deux fiches aux périodes disjointes lorsqu'une notice généraliste (CAG ou Patriarche) les recouvre toutes deux : c'est le cas dans **72 des 710 regroupements** (137 paires aux périodes disjointes, dont le Tableau 1), et 20 regroupements incluent une paire classée *à arbitrer*. Ces groupes doivent donc être lus comme des *lieux archéologiques multi-occupations* (pouvant associer une nécropole et des tombes particulières) que seule la relecture humaine peut découper par phase ou par échelle.

Au total, le programme propose [710 regroupements](depot:fiches/donnees/regroupements.csv) réunissant 1 857 fiches (réduisant les 5 931 fiches d'entrée à 4 784 entités) : **455 dans le Bas-Rhin** (1 211 fiches), **199 dans le Haut-Rhin** (516 fiches) et **56 hors Alsace** (130 fiches). Parmi ces 710 regroupements, 238 contiennent une notice de la CAG 67/1, tandis que 226 ne relient entre elles que les deux sources non indépendantes Alsace-Bâle et BdD Proto Alsace. Aucune fiche n'est supprimée : dans le groupe proposé, chaque valeur reste accompagnée de sa source, et les désaccords de datation restent visibles.

# Évaluer et faire valider

## Une épreuve à l'aveugle

Les numéros officiels permettent un premier contrôle. On les cache au programme, qui se prononce sur le lieu, la distance et la période. On compare ensuite sa réponse au numéro. Pour éviter de gonfler les résultats par la comparaison de deux exports issus d'une même base, le Tableau 4 sépare les croisements entre **sources distinctes** du contrôle interne `Patriarche × ea_fr`.

| Sources comparées | Même n° retrouvé | Autre n° proposé | Même n° manqué | Précision | Rappel |
|--------------------------------------|-----------------:|-----------------:|---------------:|----------:|-------:|
| CAG et Patriarche | 82 | 57 | 77 | 59 % | 52 % |
| CAG et Proto Alsace | 26 | 13 | 13 | 67 % | 67 % |
| Patriarche et Proto Alsace | 31 | 18 | 13 | 63 % | 70 % |
| **Sous-total sources distinctes** | **141** | **90** | **103** | **61 %** | **58 %** |
| *Contrôle interne : Patriarche et `ea_fr`* | *29* | *1* | *3* | *97 %* | *91 %* |
| Ensemble brut | 170 | 91 | 106 | 65 % | 62 % |

*Tableau 4. Rapprochement sans les numéros officiels ([détail](depot:data/dedup/evaluation.json)). Le sous-total des sources distinctes inclut deux croisements de trois paires ou moins (`CAG × ea_fr` et `ea_fr × Proto Alsace`). La précision est la part des propositions qui portent le même numéro ; le rappel, la part des numéros communs retrouvés.*

Ces chiffres appellent trois réserves. Premièrement, `ea_fr` étant un export géolocalisé de Patriarche, son rapprochement avec Patriarche (97 % de précision, 91 % de rappel) vérifie surtout la normalisation des libellés et ne mesure pas le rapprochement entre inventaires indépendants : c'est donc le sous-total des sources distinctes (**61 % de précision, 58 % de rappel**), et plus encore le croisement **CAG × Patriarche (59 % / 52 %)**, qui reflète la difficulté réelle. Deuxièmement, un même lieu peut avoir reçu deux numéros à l'occasion de deux opérations, comme Foegel à Niedernai ([0005](fiche:patriarche:015126) et [0024](fiche:patriarche:018433)) : l'écart compté comme une erreur n'en est pas toujours une. Troisièmement, les règles ont été ajustées sur ces mêmes données (et incluent 7 faux positifs du Haut-Rhin), ce qui peut rendre le résultat trop favorable.

L'enseignement principal est que le nom de lieu seul ne suffit pas : plus de quatre correspondances sur dix échappent au rapprochement sans numéro officiel, surtout lorsque l'inventaire et la notice ne retiennent pas le même toponyme.

## Le jugement de l'archéologue

La validation se fait sur [une page](depot:data/dedup/validation.html), à télécharger puis à ouvrir dans un navigateur, qui présente les deux fiches côte à côte, avec le texte de la notice. Le relecteur répond « même site », « deux sites distincts » ou « je ne peux pas trancher ».

Un premier lot de contrôle de 120 paires est tiré au sort de façon **stratifiée** parmi les fusions proposées : 40 paires *identiques*, 40 paires *probables* impliquant la CAG (sur 284) et 40 paires *probables* entre autres fichiers (sur 1 327). Les motifs du programme y sont masqués afin de ne pas orienter la réponse. Ce lot estimera le taux d'erreur de chaque strate ; un taux global exigera de repondérer les strates selon leurs effectifs réels. Les 467 cas à arbitrer viennent ensuite. Les décisions sont enregistrées, l'emportent sur les règles automatiques et servent à refaire les regroupements.

Ce protocole mesure la précision des fusions proposées mais n'estime pas à lui seul les correspondances manquées (faux négatifs) parmi les sources dépourvues de numéro officiel : une évaluation complète du rappel demandera un sondage complémentaire parmi les 1 130 paires *même lieu* et les notices sans équivalent, ainsi qu'une double relecture sur un sous-échantillon afin de mesurer l'accord entre archéologues sur la notion de « même site ».

**Cette validation n'a pas encore eu lieu.** *[À compléter : relecteur(s), nombre de paires relues, taux par strate pondéré, intervalle de confiance et accord inter-relecteurs.]*

# Portée et limites

Le corpus hérite des limites de ses sources. Le volume de la CAG 67/1 s'arrête à la fin des années 1990 ; les opérations préventives récentes n'y figurent pas. Une commune sans notice est une commune sans mention publiée, non une commune sans occupation. Le volume du Haut-Rhin (CAG 68) n'a pas été traité, si bien que le corpus présente une asymétrie territoriale : le Bas-Rhin dispose de la CAG et des inventaires récents, alors que le Haut-Rhin et la rive droite du Rhin ne reposent que sur les fichiers de recherche et Patriarche.

D'autres limites tiennent à la méthode et aux données intermédiaires :

- la reprise V2 de l'extraction a été rejouée sur les lignes déjà extraites (`lines.jsonl`), le PDF original n'étant pas disponible lors de la correction ; les défauts propres à la lecture du PDF (quelques mots coupés, tableaux mêlés au texte) n'ont donc pas pu être vérifiés à nouveau ;
- les notices du volume n'ont pas de coordonnées, donc la distance ne sert qu'entre les autres fichiers ;
- les siècles et les types de mobilier ne sont pas convertis en périodes ;
- une hypothèse que l'auteur rejette peut encore être prise pour un indice ;
- les longues notices urbaines, comme Brumath, Saverne ou Strasbourg, restent peu découpées ;
- la transitivité des regroupements peut agréger des phases disjointes ou des niveaux d'échelle différents (nécropole / tumulus / tombe) autour d'une notice généraliste (72 groupes concernés).

Sur les 313 notices de base classées à l'âge du Fer ou protohistoriques (`Lu` ou `Protohistoire`), **173** ont au moins une correspondance proposée dans un autre fichier (dont **166** entrent effectivement dans un regroupement après l'écartement des liens conflictuels), **16** relèvent uniquement de l'arbitrage humain, **8** ne partagent qu'un *même lieu* et **116** n'ont aucun équivalent (`173 + 16 + 8 + 116 = 313`). Ces 116 notices isolées méritent l'attention : elles peuvent signaler des sites absents des bases actuelles, ou des rapprochements que la méthode n'a pas su faire.

# Consulter, vérifier et diffuser les données

Les fiches de travail sont actuellement consultables dans le dépôt GitHub du projet sans site web ni installation.

| Pour | Ouvrir |
|---|---|
| Lire les fiches d'une commune, avec le texte de la source | [index des communes](depot:fiches/README.md) |
| Contrôler les 710 regroupements (dont 455 dans le Bas-Rhin) | [regroupements.csv](depot:fiches/donnees/regroupements.csv) |
| Voir les 467 cas à trancher (dont 294 dans le Bas-Rhin) | [a-trancher.csv](depot:fiches/donnees/a-trancher.csv) |
| Situer les 1 377 fiches à position précise (524 dans le Bas-Rhin) | [carte.geojson](depot:fiches/donnees/carte.geojson) |
| Refaire ses propres cartes et graphiques (5 931 fiches) | [fiches.csv](depot:fiches/donnees/fiches.csv) |
| Relire les erreurs connues de l'extraction | [autocritique de l'extraction](depot:docs/AUTOCRITIQUE-V2.md) |

*Tableau 5. Où vérifier les données et les propositions de regroupement.*

Chaque fiche indique son identifiant, sa source et, pour le volume, la page du PDF. Seuls les administrateurs du dépôt peuvent modifier les fichiers ; une personne extérieure peut [signaler une erreur](depot:issues) ou reprendre les tableaux pour ses propres analyses. Avant publication définitive, les droits de rediffusion publique des textes extraits de la CAG 67/1 (Flotté, Fuchs 2000), de l'extrait Patriarche et des fichiers de recherche tiers devront être confirmés avec leurs ayants droit et traduits en licences explicites (en limitant au besoin la diffusion publique aux identifiants, liens de concordance et métadonnées dérivées). La branche mouvante `V2` sera alors remplacée par une version figée et archivée sous identifiant pérenne (DOI via Nakala ou Zenodo).

# Conclusion

La fusion d'inventaires est un travail de critique des sources. Le programme en prend en charge la part répétitive : lire, aligner les graphies, comparer, refuser les enchaînements manifestement contradictoires. Il expose ses motifs, signale ses propres zones d'incertitude (périodes disjointes pontées par transitivité, non-indépendance de certaines bases, limites du rapprochement toponymique seul) et conserve le texte d'origine. La décision qui fait de deux mentions un seul site — et qui en fixe l'échelle d'analyse — reste à l'archéologue.

# Données et programmes {-}

Les programmes, les notices extraites, les paires et la fiche de validation se trouvent actuellement dans la branche `V2` du dépôt <https://github.com/BaseFerRhin/BaseFerRhin> *(version figée et DOI à insérer lors de la soumission)*. Les programmes et ce texte ont été préparés avec l'aide d'un assistant d'intelligence artificielle. Les périodes, les types et les rapprochements résultent de règles écrites et reproductibles, sans interprétation des notices par un modèle de langage.

# Bibliographie {-}

Bernard L. 2012 : « ArkeoGIS, développement d'un webSIG transfrontalier : contraintes et premiers résultats », *Archeologia e Calcolatori*, Supplemento 3, p. 153-159.

Bernard L., Benkhalid M., Droux J.-P. 2024 : « Explorer les données archéologiques cartographiées et géospatialisées : quels outils et quelles pratiques ? D'ArkeoGIS à ArkeOpen : de la vallée du Rhin fermée au web ouvert de données, itinéraire d'une plateforme », *Anabases*, 39, p. 353-359 (DOI : 10.4000/12oq4).

Chaillou A., Thomas J. 2007 : « L'application Patriarche. Inventaire informatique de la carte archéologique nationale », *Les nouvelles de l'archéologie*, 107, p. 52-57 (DOI : 10.4000/nda.498).

Christen P. 2012 : *Data Matching. Concepts and Techniques for Record Linkage, Entity Resolution, and Duplicate Detection*, Berlin – Heidelberg, Springer.

Fellegi I. P., Sunter A. B. 1969 : « A Theory for Record Linkage », *Journal of the American Statistical Association*, 64, 328, p. 1183-1210.

Flotté P., Fuchs M. 2000 : *Le Bas-Rhin*, Carte archéologique de la Gaule 67/1, Paris, Académie des Inscriptions et Belles-Lettres.

*[À compléter : références précises des jeux de données de recherche individuels (Alsace-Bâle, BdD Proto Alsace, Nécropoles BF IIIb – Ha D3, AFEAF 2024/2026, ADAB 2011, etc.), selon les indications de leurs auteurs.]*
