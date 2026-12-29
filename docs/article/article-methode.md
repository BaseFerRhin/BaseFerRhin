---
title: "De la notice au site : extraire, nettoyer et réunir les inventaires de l'âge du Fer dans le Bas-Rhin"
author: "[Auteurs à compléter]"
lang: fr
abstract: |
  La *Carte archéologique de la Gaule* 67/1 décrit en texte continu les découvertes faites dans le Bas-Rhin jusqu'à la fin des années 1990. Nous en avons extrait 1 758 notices, puis nous les avons rapprochées de douze fichiers de recherche et d'inventaire portant sur la Protohistoire du Rhin supérieur. L'extraction conserve le texte, la page et la ligne d'origine. Le rapprochement s'appuie d'abord sur le numéro d'entité archéologique, puis sur le lieu-dit, la distance et la période. Il propose 710 regroupements et soumet 467 cas à l'archéologue. Quand on lui cache les numéros officiels, la comparaison des lieux et des périodes retrouve 62 % des correspondances, et 65 % de ses propositions portent le même numéro. Ces résultats montrent qu'un tel outil prépare la critique des sources sans la remplacer.

  **Mots-clés.** Âge du Fer, Alsace, carte archéologique, inventaire, doublons, base de données, critique des sources.

  **Abstract.** *Volume 67/1 of the* Carte archéologique de la Gaule *describes discoveries made in the Bas-Rhin up to the late 1990s as continuous text. We extracted 1,758 entries and compared them with twelve research and inventory files on the later prehistory of the Upper Rhine. Extraction preserves the original wording, page and line. Matching relies first on the national site number, then on place-name, distance and period. It proposes 710 groups and refers 467 cases to an archaeologist. With the official numbers hidden, comparison of places and periods recovers 62% of known matches, and 65% of its proposals share the same number. The groups have not yet been validated by an archaeologist.*
---

*Version de travail. Les regroupements présentés n'ont pas encore été validés par un archéologue ; les passages concernés le signalent.*

# Pourquoi réunir ces inventaires

Étudier le rythme de création et d'abandon des sites, leur densité ou leur altitude suppose de savoir combien il y en a. Or un même gisement figure souvent dans plusieurs inventaires, sous des noms différents. L'ensemble tumulaire de Haguenau « Fischerhübel – Kurzgeländ » en donne la mesure : il apparaît dans sept de nos sources, en huit fiches.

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

*Tableau 1. Un ensemble tumulaire, huit fiches. Regroupement proposé par le programme, à vérifier. Chaque source renvoie à sa fiche.*

Sans rapprochement, une carte de densité compterait huit points. Une fusion sans contrôle effacerait à l'inverse la différence entre une nécropole, un tumulus et une tombe.

# Les sources

## La Carte archéologique de la Gaule

Le volume 67/1 (Flotté, Fuchs 2000) est un pré-inventaire. Il dépouille la bibliographie, les archives du service régional de l'archéologie et les collections des musées, sans vérification systématique de chaque mention. Il décrit les découvertes par commune. Chaque notice commence par un rang (`1*`, `2*`) et, le plus souvent, par un numéro entre parenthèses.

Ce numéro est celui de l'entité dans l'inventaire national. Précédé du numéro de la commune, il forme une clé commune aux deux documents : la notice [`(004)` de Bœsenbiesen](fiche:cag67:67-053-004), commune 053, au lieu-dit Brunnenplatz, correspond à l'entité 67 053 0004. Le numéro de commune du volume est le code INSEE. Sur les 554 communes dont le code existe encore, 551 portent le même nom et trois ont été renommées.

## Les fichiers de recherche

Douze fichiers ont été retenus, soit 5 124 lignes. Ils sont [décrits et téléchargeables](depot:fiches/README.md#sources) dans le dépôt. Ils n'ont ni la même unité ni la même précision. L'extrait de Patriarche compte une ligne par entité. D'autres tables comptent une ligne par occupation, par étape chronologique, par tombe ou par individu. Les bases allemandes diffusées par ArkeoGIS donnent souvent les coordonnées du centre de la commune.

Deux de ces fichiers, Alsace-Bâle et BdD Proto Alsace, partagent des libellés identiques dans 334 des 514 paires probables qui les relient. L'un a sans doute servi à l'autre, ou tous deux à une même source. Leur accord ne constitue donc pas une confirmation.

# Extraire le texte du PDF

## Lire la page

Le PDF contient une couche de texte : la reconnaissance optique de caractères est inutile. Un programme écrit en Rust lit chaque ligne avec sa position et la hauteur de ses caractères, puis rétablit l'ordre des deux colonnes. La hauteur distingue les titres de commune, le corps du texte et les légendes. Une notice s'ouvre sur un rang suivi d'une étoile ou sur un numéro entre parenthèses, en début de paragraphe. Les mots coupés en fin de ligne sont recollés, sauf dans des composés comme « gallo-romain ».

Quatre états du texte sont conservés : la ligne telle qu'elle est imprimée, la notice brute, la notice recollée et les champs interprétés. Toute valeur peut ainsi être ramenée à sa page.

## Interpréter sans inventer

Les périodes et les types de vestiges sont repérés par des mots écrits dans la notice. Aucune date n'est calculée. Aucune coordonnée n'est attribuée à un site que le volume ne localise pas.

Une notice muette pose un problème particulier. « Un tumulus a été repéré » ne dit rien de sa date, alors que l'inventaire national classe d'ordinaire ces monuments en « âge du bronze – âge du fer ». Les écarter revenait à faire disparaître une partie du paysage funéraire. Nous distinguons donc quatre situations.

| Statut | Critère | Notices |
|---|---|---|
| Lu | Hallstatt, La Tène ou âge du Fer est écrit | 274 |
| Protohistoire | « protohistorique », sans autre précision | 39 |
| Possible | tumulus, enclos ou fosses non datés, monnaies gauloises | 260 |
| Non | aucun indice | 1 185 |

*Tableau 2. Statut des 1 758 notices au regard de l'âge du Fer. Liste : [cag67.csv](depot:fiches/donnees/par-source/cag67.csv), colonne « statut_age_du_fer », où les 58 lieux numérotés à l'intérieur des notices forment des lignes supplémentaires.*

Le statut « possible » désigne des notices à relire. Il ne date rien.

# Nettoyer : ce que les erreurs enseignent

La première version de l'extraction a été reprise à partir des lignes conservées, ce qui a permis de mesurer chaque correction sur l'ensemble des notices.

- **Un mot dans un autre.** Le programme cherchait « villa » et le trouvait dans « village ». Cent notices sur 843 étaient ainsi classées romaines sans que le texte le dise, comme les [inhumations mérovingiennes d'Altenheim](fiche:cag67:67-006-002).
- **Un mot pour un autre.** Le « dépôt de la S.R.A. » est un lieu de conservation ([exemple](fiche:cag67:67-156-004)). Le nombre de dépôts archéologiques est passé de 60 à 24.
- **Un adjectif trompeur.** Les « [empereurs gaulois](fiche:cag67:67-302-003) », les « [lieues gauloises](fiche:cag67:67-310-009) » et les amphores de type « [Gauloise 4](fiche:cag67:67-388-003) » appartiennent à l'époque romaine.
- **La mise en page dans le texte.** Des numéros de page s'étaient glissés dans 342 notices.
- **Plusieurs lieux dans une notice.** Trente-sept notices contiennent 58 lieux qui ont leur propre numéro, par exemple [à Bischoffsheim](fiche:cag67:67-045-004). Ils sont désormais séparés.

Aucune de ces erreurs n'était visible dans un tableau de résultats. La comparaison avec l'inventaire national et la lecture des textes les ont révélées. Sur les 154 notices dont le numéro figure à l'âge du Fer dans Patriarche, 87 seulement étaient reconnues au départ. Après correction, 141 sont signalées comme lues, protohistoriques ou possibles.

# Réunir les fiches

## Ce qu'est un même site

La règle vient d'un entretien avec un archéologue spécialiste de la période. On part de la commune, puis du lieu-dit. On regarde ensuite la distance : au-delà d'environ 300 m, deux découvertes sont tenues pour deux sites. En deçà, elles n'en forment un que si le mobilier est contemporain. Nous avons ajouté un seuil de 150 m, sous lequel la proximité devient un argument positif.

## Quatre preuves

**Le numéro d'entité** est la preuve la plus forte. Il relie 159 fois le volume à Patriarche. Dans 19 cas, une autre preuve contredit le numéro ; ils sont [soumis à l'archéologue](depot:fiches/donnees/a-trancher.csv).

**Le lieu-dit** demande plus de prudence. Les graphies varient entre français, allemand et alsacien : *Schlützenmatt*, *Schlutzenmatt* ([Nordhouse](fiche:patriarche:011341)). Elles sont ramenées à une forme commune. À l'inverse, un nom partagé n'indique pas toujours un même lieu. [Koenigsbruck](fiche:patriarche:01139) et [Maegstub](fiche:patriarche:011403) désignent des massifs forestiers qui comptent plusieurs groupes de tumulus. Un nom porté par quatre entités d'une même source, dans une commune, ne suffit donc plus à les réunir. De même, un lieu cité en passant dans une notice ne situe pas la découverte.

**La distance** n'est calculée qu'entre deux points précis. Le centre d'une commune n'est pas l'emplacement d'un site.

**La période** peut séparer deux fiches du même lieu. Un habitat du Hallstatt D et une occupation de La Tène finale sont reliés, mais restent distincts.

## Quatre réponses

La démarche relève du couplage d'enregistrements : des indices partiels sont pesés, et une zone d'incertitude est laissée au jugement humain (Fellegi, Sunter 1969). Chaque paire reçoit un verdict accompagné de ses motifs : *identique* (255), *probable* (1 611), [*à arbitrer*](depot:fiches/donnees/a-trancher.csv) (467) ou *même lieu* (1 130). Seules les deux premières catégories donnent lieu à une proposition de fusion.

Réunir A avec B, puis B avec C, peut conduire à confondre deux sites éloignés. Une fusion est donc refusée si elle rassemble deux numéros officiels, deux notices que les auteurs du volume ont séparées, ou deux points distants de plus de 300 m. Ce contrôle a écarté 246 liens.

Le programme propose [710 regroupements](depot:fiches/donnees/regroupements.csv), qui réunissent 1 857 fiches. Aucune fiche n'est supprimée. Dans le site proposé, chaque valeur reste accompagnée de sa source, et les désaccords de datation restent visibles.

# Évaluer et faire valider

## Une épreuve à l'aveugle

Les numéros officiels permettent un premier contrôle. On les cache au programme, qui se prononce sur le lieu, la distance et la période. On compare ensuite sa réponse au numéro.

| Sources comparées | Même numéro, retrouvé | Autre numéro, proposé à tort | Même numéro, manqué | Précision | Rappel |
|---|---|---|---|---|---|
| CAG et Patriarche | 82 | 57 | 77 | 59 % | 52 % |
| CAG et Proto Alsace | 26 | 13 | 13 | 67 % | 67 % |
| Patriarche et Proto Alsace | 31 | 18 | 13 | 63 % | 70 % |
| Patriarche et ea_fr | 29 | 1 | 3 | 97 % | 91 % |
| Ensemble | 170 | 91 | 106 | 65 % | 62 % |

*Tableau 3. Rapprochement sans les numéros officiels ([détail](depot:data/dedup/evaluation.json)). L'ensemble inclut deux croisements de trois paires ou moins. La précision est la part des propositions qui portent le même numéro ; le rappel, la part des numéros communs retrouvés.*

Ces chiffres appellent deux réserves. Un même lieu peut avoir reçu deux numéros à l'occasion de deux opérations, comme Foegel à Niedernai ([0005](fiche:patriarche:015126) et [0024](fiche:patriarche:018433)) : l'écart compté comme une erreur n'en est pas toujours une. Par ailleurs, les règles ont été ajustées sur ces mêmes données, ce qui peut rendre le résultat trop favorable.

L'enseignement principal est que le nom de lieu seul ne suffit pas. Près de quatre correspondances sur dix lui échappent, surtout lorsque l'inventaire et la notice ne retiennent pas le même toponyme.

## Le jugement de l'archéologue

La validation se fait sur [une page](depot:data/dedup/validation.html), à télécharger puis à ouvrir dans un navigateur, qui présente les deux fiches côte à côte, avec le texte de la notice. Le relecteur répond « même site », « deux sites distincts » ou « je ne peux pas trancher ».

Un premier lot de 120 paires est tiré au sort parmi les fusions proposées. Les motifs du programme y sont masqués afin de ne pas orienter la réponse. Il donnera le taux d'erreur de chaque catégorie. Les 467 cas à arbitrer viennent ensuite. Les décisions sont enregistrées, l'emportent sur les règles automatiques et servent à refaire les regroupements.

**Cette validation n'a pas encore eu lieu.** *[À compléter : relecteur, nombre de paires relues, taux par catégorie et intervalle de confiance.]*

# Portée et limites

Le corpus hérite des limites de ses sources. Le volume s'arrête à la fin des années 1990 ; les opérations préventives récentes n'y figurent pas. Une commune sans notice est une commune sans mention publiée, non une commune sans occupation.

D'autres limites tiennent à la méthode :

- les notices du volume n'ont pas de coordonnées, donc la distance ne sert qu'entre les autres fichiers ;
- les siècles et les types de mobilier ne sont pas convertis en périodes ;
- une hypothèse que l'auteur rejette peut encore être prise pour un indice ;
- les longues notices urbaines, comme Brumath, Saverne ou Strasbourg, restent peu découpées ;
- le volume du Haut-Rhin n'a pas été traité.

Sur les 313 notices de l'âge du Fer ou protohistoriques, 173 ont un équivalent proposé dans un autre fichier et 116 n'en ont aucun. Ces dernières méritent l'attention : elles peuvent signaler des sites absents des bases actuelles, ou des rapprochements que la méthode n'a pas su faire.

# Consulter et vérifier les données

Toutes les fiches sont publiées dans le dépôt GitHub du projet et se lisent sans site web ni installation.

| Pour | Ouvrir |
|---|---|
| Lire les fiches d'une commune, avec le texte de la source | [index des communes](depot:fiches/README.md) |
| Contrôler les 710 regroupements | [regroupements.csv](depot:fiches/donnees/regroupements.csv) |
| Voir les 467 cas à trancher | [a-trancher.csv](depot:fiches/donnees/a-trancher.csv) |
| Situer les 1 377 fiches à position précise | [carte.geojson](depot:fiches/donnees/carte.geojson) |
| Refaire ses propres cartes et graphiques | [fiches.csv](depot:fiches/donnees/fiches.csv) |
| Relire les erreurs connues | [autocritique de l'extraction](depot:docs/AUTOCRITIQUE-V2.md) |

*Tableau 4. Où vérifier.*

Chaque fiche indique son identifiant, sa source et, pour le volume, la page du PDF. Seuls les administrateurs du dépôt peuvent modifier les fichiers. Une personne extérieure peut [signaler une erreur](depot:issues) ou copier les données pour ses propres analyses.

# Conclusion

La fusion d'inventaires est un travail de critique des sources. Le programme en prend en charge la part répétitive : lire, aligner les graphies, comparer, refuser les enchaînements douteux. Il expose ses motifs et conserve le texte. La décision qui fait de deux mentions un seul site reste à l'archéologue.

# Données et programmes {-}

Les programmes, les notices extraites, les paires et la fiche de validation se trouvent dans la branche `V2` du dépôt <https://github.com/BaseFerRhin/BaseFerRhin>. Les programmes et ce texte ont été préparés avec l'aide d'un assistant d'intelligence artificielle. Les périodes, les types et les rapprochements résultent de règles écrites et reproductibles, sans interprétation des notices par un modèle de langage.

# Bibliographie {-}

Fellegi I. P., Sunter A. B. 1969 : « A Theory for Record Linkage », *Journal of the American Statistical Association*, 64, 328, p. 1183-1210.

Flotté P., Fuchs M. 2000 : *Le Bas-Rhin*, Carte archéologique de la Gaule 67/1, Paris, Académie des Inscriptions et Belles-Lettres.

*[À compléter : références des bases Patriarche, ArkeoGIS et des fichiers de recherche, selon les indications de leurs auteurs.]*
