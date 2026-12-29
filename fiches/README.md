# Fiches des sites

5931 fiches issues de 13 sources, réparties sur 939 pages de commune. Elles se lisent ici, sans site web ni installation.

> **À vérifier.** Les fiches reprennent les sources. Les 710 regroupements sont des propositions du programme ; aucun n'a encore été validé par un archéologue.

## Consulter

- **Par commune** : listes ci-dessous. Une page donne les regroupements proposés, chaque fiche avec le texte de sa source, puis les cas à trancher.
- **Sur la carte** : [carte.geojson](donnees/carte.geojson), 1377 fiches dont la position est précise. Les notices du CAG n'ont pas de coordonnées et n'y figurent pas.
- **En tableau** : [regroupements.csv](donnees/regroupements.csv), [a-trancher.csv](donnees/a-trancher.csv), ou une source à la fois dans le tableau suivant. GitHub permet d'y chercher un mot.

## Réutiliser

[fiches.csv](donnees/fiches.csv) réunit toutes les fiches, texte compris (UTF-8, séparateur virgule). Il s'ouvre dans QGIS, R, Python ou un tableur. Coordonnées en Lambert 93 et en WGS 84, remplies seulement si la position est précise. Lien direct pour un programme :

```text
https://raw.githubusercontent.com/BaseFerRhin/BaseFerRhin/V2/fiches/donnees/fiches.csv
```

## Corriger

Seuls les administrateurs du dépôt peuvent modifier les fichiers. Toute personne ayant un compte GitHub peut [signaler une erreur](https://github.com/BaseFerRhin/BaseFerRhin/issues/new) en citant l'identifiant de la fiche. Les pages sont produites par `cargo run --release -p cag-dedup` : une correction se fait dans les sources ou dans `data/dedup/decisions.csv`, pas dans les pages.

## Sources

| Source | Fiches | Tableau | Fichier d'origine |
|---|---|---|---|
| CAG 67/1 | 1816 | [cag67.csv](donnees/par-source/cag67.csv) | [sites.jsonl](../data/cag67/sites.jsonl) |
| Patriarche, âge du Fer | 836 | [patriarche.csv](donnees/par-source/patriarche.csv) | [20250806_Patriarche_ageFer.xlsx](../data/input/20250806_Patriarche_ageFer.xlsx) |
| ea_fr | 33 | [ea_fr.csv](donnees/par-source/ea_fr.csv) | [ea_fr.dbf](../data/input/ea_fr.dbf) |
| Alsace-Bâle AF | 1083 | [alsace_bale.csv](donnees/par-source/alsace_bale.csv) | [Alsace_Basel_AF (1).xlsx](../data/input/Alsace_Basel_AF%20%281%29.xlsx) |
| BdD Proto Alsace | 909 | [proto_alsace.csv](donnees/par-source/proto_alsace.csv) | [BdD_Proto_Alsace (1).xlsx](../data/input/BdD_Proto_Alsace%20%281%29.xlsx) |
| Nécropoles BF IIIb – Ha D3 | 278 | [necropoles.csv](donnees/par-source/necropoles.csv) | [20250324_necropoles_BFIIIb-HaD3_Als-Lor (1).xlsx](../data/input/20250324_necropoles_BFIIIb-HaD3_Als-Lor%20%281%29.xlsx) |
| Inhumations en silos | 46 | [silos.csv](donnees/par-source/silos.csv) | [20240419_Inhumations silos (1).xlsx](../data/input/20240419_Inhumations%20silos%20%281%29.xlsx) |
| Habitats et tombes riches | 91 | [tombes_riches.csv](donnees/par-source/tombes_riches.csv) | [20240425_habitats-tombes riches_Als-Lor (1).xlsx](../data/input/20240425_habitats-tombes%20riches_Als-Lor%20%281%29.xlsx) |
| Mobilier des sépultures | 32 | [mobilier_sepult.csv](donnees/par-source/mobilier_sepult.csv) | [20240425_mobilier_sepult_def (1).ods](../data/input/20240425_mobilier_sepult_def%20%281%29.ods) |
| BDD funéraire AFEAF 2024 | 20 | [tombes_afeaf24.csv](donnees/par-source/tombes_afeaf24.csv) | [BDD-fun_AFEAF24-total_04.12 (1).xlsx](../data/input/BDD-fun_AFEAF24-total_04.12%20%281%29.xlsx) |
| AFEAF 2026 | 27 | [afeaf_2026.csv](donnees/par-source/afeaf_2026.csv) | [2026_afeaf_lineaire.dbf](../data/input/2026_afeaf_lineaire.dbf) |
| ADAB 2011 (Bade) | 655 | [adab_2011.csv](donnees/par-source/adab_2011.csv) | [20250806_ADAB2011_ArkeoGis.csv](../data/input/20250806_ADAB2011_ArkeoGis.csv) |
| Loup-Bernard (Bade-Wurtemberg) | 105 | [loup_bernard.csv](donnees/par-source/loup_bernard.csv) | [20250806_LoupBernard_ArkeoGis.csv](../data/input/20250806_LoupBernard_ArkeoGis.csv) |

## Bas-Rhin

<details><summary>363 communes</summary>

| Commune | Regroupements | Fiches |
|---|---|---|
| [Achenheim](bas-rhin/achenheim.md) | 11 | 41 |
| [Altenheim](bas-rhin/altenheim.md) | 0 | 2 |
| [Altorf](bas-rhin/altorf.md) | 1 | 23 |
| [Altwiller](bas-rhin/altwiller.md) | 0 | 4 |
| [Artolsheim](bas-rhin/artolsheim.md) | 0 | 3 |
| [Asswiller](bas-rhin/asswiller.md) | 0 | 2 |
| [Avolsheim](bas-rhin/avolsheim.md) | 0 | 4 |
| [Baerendorf](bas-rhin/baerendorf.md) | 0 | 1 |
| [Balbronn](bas-rhin/balbronn.md) | 0 | 2 |
| [Baldenheim](bas-rhin/baldenheim.md) | 0 | 5 |
| [Barr](bas-rhin/barr.md) | 2 | 17 |
| [Batzendorf](bas-rhin/batzendorf.md) | 0 | 3 |
| [Beinheim](bas-rhin/beinheim.md) | 1 | 5 |
| [Benfeld](bas-rhin/benfeld.md) | 1 | 71 |
| [Bergbieten](bas-rhin/bergbieten.md) | 1 | 5 |
| [Bernolsheim](bas-rhin/bernolsheim.md) | 1 | 23 |
| [Berstett](bas-rhin/berstett.md) | 1 | 12 |
| [Berstheim](bas-rhin/berstheim.md) | 0 | 7 |
| [Betschdorf](bas-rhin/betschdorf.md) | 0 | 2 |
| [Bettwiller](bas-rhin/bettwiller.md) | 0 | 4 |
| [Bietlenheim](bas-rhin/bietlenheim.md) | 0 | 4 |
| [Bilwisheim](bas-rhin/bilwisheim.md) | 0 | 2 |
| [Bindernheim](bas-rhin/bindernheim.md) | 1 | 4 |
| [Bischheim](bas-rhin/bischheim.md) | 1 | 10 |
| [Bischoffsheim](bas-rhin/bischoffsheim.md) | 7 | 42 |
| [Bischwiller](bas-rhin/bischwiller.md) | 1 | 10 |
| [Blaesheim](bas-rhin/blaesheim.md) | 1 | 10 |
| [Blienschwiller](bas-rhin/blienschwiller.md) | 0 | 2 |
| [Bœrsch](bas-rhin/boersch.md) | 0 | 1 |
| [Bœsenbiesen](bas-rhin/boesenbiesen.md) | 2 | 7 |
| [Bolsenheim](bas-rhin/bolsenheim.md) | 0 | 5 |
| [Boofzheim](bas-rhin/boofzheim.md) | 0 | 3 |
| [Bootzheim](bas-rhin/bootzheim.md) | 0 | 1 |
| [Bossendorf](bas-rhin/bossendorf.md) | 0 | 0 |
| [Bourgheim](bas-rhin/bourgheim.md) | 1 | 27 |
| [Bouxwiller](bas-rhin/bouxwiller.md) | 0 | 4 |
| [Breuschwickersheim](bas-rhin/breuschwickersheim.md) | 3 | 20 |
| [Brumath](bas-rhin/brumath.md) | 8 | 138 |
| [Burbach](bas-rhin/burbach.md) | 0 | 3 |
| [Butten](bas-rhin/butten.md) | 1 | 5 |
| [Châtenois](bas-rhin/chatenois.md) | 1 | 6 |
| [Cleebourg](bas-rhin/cleebourg.md) | 0 | 1 |
| [Cosswiller](bas-rhin/cosswiller.md) | 0 | 1 |
| [Crastatt](bas-rhin/crastatt.md) | 1 | 8 |
| [Dachstein](bas-rhin/dachstein.md) | 4 | 23 |
| [Dahlenheim](bas-rhin/dahlenheim.md) | 0 | 2 |
| [Dambach](bas-rhin/dambach.md) | 0 | 2 |
| [Dambach-la-Ville](bas-rhin/dambach-la-ville.md) | 1 | 3 |
| [Dangolsheim](bas-rhin/dangolsheim.md) | 0 | 5 |
| [Dehlingen](bas-rhin/dehlingen.md) | 1 | 13 |
| [Dettwiller](bas-rhin/dettwiller.md) | 0 | 1 |
| [Diedendorf](bas-rhin/diedendorf.md) | 0 | 1 |
| [Diemeringen](bas-rhin/diemeringen.md) | 0 | 6 |
| [Dimbsthal](bas-rhin/dimbsthal.md) | 0 | 1 |
| [Dingsheim](bas-rhin/dingsheim.md) | 7 | 27 |
| [Dinsheim-sur-Bruche](bas-rhin/dinsheim-sur-bruche.md) | 0 | 7 |
| [Domfessel](bas-rhin/domfessel.md) | 3 | 17 |
| [Dorlisheim](bas-rhin/dorlisheim.md) | 0 | 3 |
| [Dossenheim-Kochersberg](bas-rhin/dossenheim-kochersberg.md) | 2 | 7 |
| [Dossenheim-sur-Zinsel](bas-rhin/dossenheim-sur-zinsel.md) | 0 | 1 |
| [Drachenbronn-Birlenbach](bas-rhin/drachenbronn-birlenbach.md) | 0 | 2 |
| [Drusenheim](bas-rhin/drusenheim.md) | 0 | 2 |
| [Duntzenheim](bas-rhin/duntzenheim.md) | 5 | 25 |
| [Duppigheim](bas-rhin/duppigheim.md) | 1 | 9 |
| [Durningen](bas-rhin/durningen.md) | 0 | 2 |
| [Durstel](bas-rhin/durstel.md) | 0 | 3 |
| [Duttlenheim](bas-rhin/duttlenheim.md) | 4 | 17 |
| [Eberbach-Seltz](bas-rhin/eberbach-seltz.md) | 1 | 2 |
| [Ebersheim](bas-rhin/ebersheim.md) | 0 | 3 |
| [Ebersmunster](bas-rhin/ebersmunster.md) | 1 | 6 |
| [Eckartswiller](bas-rhin/eckartswiller.md) | 0 | 3 |
| [Eckbolsheim](bas-rhin/eckbolsheim.md) | 2 | 16 |
| [Eckwersheim](bas-rhin/eckwersheim.md) | 6 | 23 |
| [Elsenheim](bas-rhin/elsenheim.md) | 5 | 19 |
| [Engwiller](bas-rhin/engwiller.md) | 0 | 1 |
| [Entzheim](bas-rhin/entzheim.md) | 3 | 12 |
| [Epfig](bas-rhin/epfig.md) | 0 | 5 |
| [Erckartswiller](bas-rhin/erckartswiller.md) | 0 | 2 |
| [Ergersheim](bas-rhin/ergersheim.md) | 0 | 7 |
| [Ernolsheim-Bruche](bas-rhin/ernolsheim-bruche.md) | 0 | 8 |
| [Ernolsheim-lès-Saverne](bas-rhin/ernolsheim-les-saverne.md) | 1 | 11 |
| [Erstein](bas-rhin/erstein.md) | 7 | 48 |
| [Eschau](bas-rhin/eschau.md) | 2 | 9 |
| [Eschbach](bas-rhin/eschbach.md) | 2 | 5 |
| [Eschbourg](bas-rhin/eschbourg.md) | 0 | 1 |
| [Eschwiller](bas-rhin/eschwiller.md) | 0 | 1 |
| [Ettendorf](bas-rhin/ettendorf.md) | 2 | 6 |
| [Eywiller](bas-rhin/eywiller.md) | 0 | 1 |
| [Fegersheim](bas-rhin/fegersheim.md) | 4 | 18 |
| [Fessenheim-le-Bas](bas-rhin/fessenheim-le-bas.md) | 4 | 18 |
| [Flexbourg](bas-rhin/flexbourg.md) | 0 | 1 |
| [Forstfeld](bas-rhin/forstfeld.md) | 1 | 7 |
| [Fort-Louis](bas-rhin/fort-louis.md) | 0 | 1 |
| [Friesenheim](bas-rhin/friesenheim.md) | 1 | 31 |
| [Frœschwiller](bas-rhin/froeschwiller.md) | 0 | 1 |
| [Furchhausen](bas-rhin/furchhausen.md) | 0 | 1 |
| [Furdenheim](bas-rhin/furdenheim.md) | 7 | 25 |
| [Gambsheim](bas-rhin/gambsheim.md) | 1 | 8 |
| [Geispolsheim](bas-rhin/geispolsheim.md) | 10 | 48 |
| [Gerstheim](bas-rhin/gerstheim.md) | 5 | 19 |
| [Geudertheim](bas-rhin/geudertheim.md) | 0 | 6 |
| [Gœrlingen](bas-rhin/goerlingen.md) | 0 | 1 |
| [Gœrsdorf](bas-rhin/goersdorf.md) | 0 | 1 |
| [Gottesheim](bas-rhin/gottesheim.md) | 0 | 2 |
| [Gougenheim](bas-rhin/gougenheim.md) | 2 | 8 |
| [Goxwiller](bas-rhin/goxwiller.md) | 1 | 5 |
| [Grandfontaine](bas-rhin/grandfontaine.md) | 1 | 9 |
| [Grassendorf](bas-rhin/grassendorf.md) | 0 | 2 |
| [Gresswiller](bas-rhin/gresswiller.md) | 1 | 3 |
| [Gries](bas-rhin/gries.md) | 0 | 8 |
| [Griesheim-près-Molsheim](bas-rhin/griesheim-pres-molsheim.md) | 0 | 5 |
| [Griesheim-sur-Souffel](bas-rhin/griesheim-sur-souffel.md) | 1 | 8 |
| [Gumbrechtshoffen](bas-rhin/gumbrechtshoffen.md) | 0 | 5 |
| [Gundershoffen](bas-rhin/gundershoffen.md) | 0 | 3 |
| [Gunstett](bas-rhin/gunstett.md) | 0 | 2 |
| [Haegen](bas-rhin/haegen.md) | 2 | 15 |
| [Haguenau](bas-rhin/haguenau.md) | 13 | 100 |
| [Handschuheim](bas-rhin/handschuheim.md) | 2 | 6 |
| [Hangenbieten](bas-rhin/hangenbieten.md) | 2 | 10 |
| [Harskirchen](bas-rhin/harskirchen.md) | 0 | 1 |
| [Hatten](bas-rhin/hatten.md) | 4 | 15 |
| [Hattmatt](bas-rhin/hattmatt.md) | 0 | 2 |
| [Hegeney](bas-rhin/hegeney.md) | 0 | 2 |
| [Heidolsheim](bas-rhin/heidolsheim.md) | 7 | 29 |
| [Heiligenstein](bas-rhin/heiligenstein.md) | 2 | 6 |
| [Herbitzheim](bas-rhin/herbitzheim.md) | 0 | 5 |
| [Herbsheim](bas-rhin/herbsheim.md) | 2 | 18 |
| [Herrlisheim](bas-rhin/herrlisheim.md) | 1 | 17 |
| [Hessenheim](bas-rhin/hessenheim.md) | 0 | 10 |
| [Hilsenheim](bas-rhin/hilsenheim.md) | 2 | 14 |
| [Hindisheim](bas-rhin/hindisheim.md) | 3 | 16 |
| [Hipsheim](bas-rhin/hipsheim.md) | 4 | 16 |
| [Hirschland](bas-rhin/hirschland.md) | 2 | 6 |
| [Hochfelden](bas-rhin/hochfelden.md) | 2 | 27 |
| [Hœnheim](bas-rhin/hoenheim.md) | 3 | 20 |
| [Hœrdt](bas-rhin/hoerdt.md) | 1 | 8 |
| [Hoffen](bas-rhin/hoffen.md) | 0 | 1 |
| [Hohengœft](bas-rhin/hohengoeft.md) | 0 | 1 |
| [Hohfrankenheim](bas-rhin/hohfrankenheim.md) | 0 | 2 |
| [Holtzheim](bas-rhin/holtzheim.md) | 7 | 22 |
| [Hunspach](bas-rhin/hunspach.md) | 0 | 2 |
| [Hurtigheim](bas-rhin/hurtigheim.md) | 1 | 9 |
| [Huttenheim](bas-rhin/huttenheim.md) | 0 | 2 |
| [Ichtratzheim](bas-rhin/ichtratzheim.md) | 1 | 5 |
| [Illkirch-Graffenstaden](bas-rhin/illkirch-graffenstaden.md) | 4 | 17 |
| [Ingenheim](bas-rhin/ingenheim.md) | 1 | 3 |
| [Ingwiller](bas-rhin/ingwiller.md) | 0 | 16 |
| [Innenheim](bas-rhin/innenheim.md) | 0 | 5 |
| [Ittenheim](bas-rhin/ittenheim.md) | 4 | 26 |
| [Kauffenheim](bas-rhin/kauffenheim.md) | 0 | 4 |
| [Kertzfeld](bas-rhin/kertzfeld.md) | 0 | 4 |
| [Keskastel](bas-rhin/keskastel.md) | 1 | 6 |
| [Kesseldorf](bas-rhin/kesseldorf.md) | 1 | 7 |
| [Kienheim](bas-rhin/kienheim.md) | 1 | 3 |
| [Kilstett](bas-rhin/kilstett.md) | 0 | 2 |
| [Kintzheim](bas-rhin/kintzheim.md) | 0 | 3 |
| [Kirchheim](bas-rhin/kirchheim.md) | 0 | 5 |
| [Knœrsheim](bas-rhin/knoersheim.md) | 0 | 1 |
| [Kolbsheim](bas-rhin/kolbsheim.md) | 3 | 15 |
| [Krautergersheim](bas-rhin/krautergersheim.md) | 0 | 10 |
| [Kriegsheim](bas-rhin/kriegsheim.md) | 0 | 1 |
| [Kurtzenhouse](bas-rhin/kurtzenhouse.md) | 0 | 2 |
| [Kuttolsheim](bas-rhin/kuttolsheim.md) | 0 | 9 |
| [Kutzenhausen](bas-rhin/kutzenhausen.md) | 0 | 1 |
| [La Petite-Pierre](bas-rhin/la-petite-pierre.md) | 0 | 5 |
| [La Wantzenau](bas-rhin/la-wantzenau.md) | 1 | 7 |
| [Lalaye](bas-rhin/lalaye.md) | 0 | 1 |
| [Lampertheim](bas-rhin/lampertheim.md) | 3 | 18 |
| [Lampertsloch](bas-rhin/lampertsloch.md) | 0 | 3 |
| [Langensoultzbach](bas-rhin/langensoultzbach.md) | 0 | 6 |
| [Lauterbourg](bas-rhin/lauterbourg.md) | 1 | 6 |
| [Lembach](bas-rhin/lembach.md) | 1 | 13 |
| [Leutenheim](bas-rhin/leutenheim.md) | 5 | 24 |
| [Limersheim](bas-rhin/limersheim.md) | 0 | 2 |
| [Lingolsheim](bas-rhin/lingolsheim.md) | 4 | 20 |
| [Lipsheim](bas-rhin/lipsheim.md) | 0 | 6 |
| [Littenheim](bas-rhin/littenheim.md) | 1 | 4 |
| [Lixhausen](bas-rhin/lixhausen.md) | 0 | 1 |
| [Lochwiller](bas-rhin/lochwiller.md) | 0 | 1 |
| [Lohr](bas-rhin/lohr.md) | 0 | 6 |
| [Lorentzen](bas-rhin/lorentzen.md) | 0 | 5 |
| [Lupstein](bas-rhin/lupstein.md) | 1 | 3 |
| [Mackenheim](bas-rhin/mackenheim.md) | 1 | 8 |
| [Mackwiller](bas-rhin/mackwiller.md) | 0 | 18 |
| [Maisonsgoutte](bas-rhin/maisonsgoutte.md) | 0 | 3 |
| [Marckolsheim](bas-rhin/marckolsheim.md) | 4 | 22 |
| [Marlenheim](bas-rhin/marlenheim.md) | 9 | 50 |
| [Marmoutier](bas-rhin/marmoutier.md) | 1 | 7 |
| [Matzenheim](bas-rhin/matzenheim.md) | 3 | 11 |
| [Meistratzheim](bas-rhin/meistratzheim.md) | 5 | 30 |
| [Merkwiller-Pechelbronn](bas-rhin/merkwiller-pechelbronn.md) | 0 | 1 |
| [Mertzwiller](bas-rhin/mertzwiller.md) | 1 | 8 |
| [Mietesheim](bas-rhin/mietesheim.md) | 1 | 4 |
| [Minversheim](bas-rhin/minversheim.md) | 0 | 2 |
| [Mittelhausbergen](bas-rhin/mittelhausbergen.md) | 1 | 3 |
| [Mittelschaeffolsheim](bas-rhin/mittelschaeffolsheim.md) | 1 | 3 |
| [Mollkirch](bas-rhin/mollkirch.md) | 0 | 1 |
| [Molsheim](bas-rhin/molsheim.md) | 0 | 14 |
| [Mommenheim](bas-rhin/mommenheim.md) | 1 | 5 |
| [Monswiller](bas-rhin/monswiller.md) | 1 | 7 |
| [Morsbronn-les-Bains](bas-rhin/morsbronn-les-bains.md) | 0 | 9 |
| [Morschwiller](bas-rhin/morschwiller.md) | 0 | 1 |
| [Munchhausen](bas-rhin/munchhausen.md) | 0 | 1 |
| [Mundolsheim](bas-rhin/mundolsheim.md) | 6 | 29 |
| [Mussig](bas-rhin/mussig.md) | 4 | 24 |
| [Muttersholtz](bas-rhin/muttersholtz.md) | 3 | 7 |
| [Mutzenhouse](bas-rhin/mutzenhouse.md) | 0 | 2 |
| [Mutzig](bas-rhin/mutzig.md) | 1 | 6 |
| [Neewiller-près-Lauterbourg](bas-rhin/neewiller-pres-lauterbourg.md) | 3 | 11 |
| [Neubois](bas-rhin/neubois.md) | 1 | 4 |
| [Neuve-Église](bas-rhin/neuve-eglise.md) | 0 | 2 |
| [Neuwiller-lès-Saverne](bas-rhin/neuwiller-les-saverne.md) | 0 | 1 |
| [Niederbronn-les-Bains](bas-rhin/niederbronn-les-bains.md) | 4 | 55 |
| [Niederhaslach](bas-rhin/niederhaslach.md) | 0 | 3 |
| [Niederhausbergen](bas-rhin/niederhausbergen.md) | 1 | 4 |
| [Niedermodern](bas-rhin/niedermodern.md) | 1 | 3 |
| [Niedernai](bas-rhin/niedernai.md) | 3 | 22 |
| [Niederrœdern](bas-rhin/niederroedern.md) | 0 | 12 |
| [Niedersteinbach](bas-rhin/niedersteinbach.md) | 1 | 2 |
| [Nordheim](bas-rhin/nordheim.md) | 1 | 3 |
| [Nordhouse](bas-rhin/nordhouse.md) | 4 | 42 |
| [Obenheim](bas-rhin/obenheim.md) | 4 | 20 |
| [Oberbronn](bas-rhin/oberbronn.md) | 0 | 19 |
| [Oberdorf-Spachbach](bas-rhin/oberdorf-spachbach.md) | 0 | 3 |
| [Oberhaslach](bas-rhin/oberhaslach.md) | 2 | 9 |
| [Oberhoffen-sur-Moder](bas-rhin/oberhoffen-sur-moder.md) | 0 | 2 |
| [Oberlauterbach](bas-rhin/oberlauterbach.md) | 0 | 1 |
| [Obermodern-Zutzendorf](bas-rhin/obermodern-zutzendorf.md) | 0 | 5 |
| [Obernai](bas-rhin/obernai.md) | 6 | 40 |
| [Oberschaeffolsheim](bas-rhin/oberschaeffolsheim.md) | 1 | 14 |
| [Obersteinbach](bas-rhin/obersteinbach.md) | 0 | 2 |
| [Odratzheim](bas-rhin/odratzheim.md) | 0 | 7 |
| [Oermingen](bas-rhin/oermingen.md) | 1 | 15 |
| [Offwiller](bas-rhin/offwiller.md) | 1 | 3 |
| [Ohlungen](bas-rhin/ohlungen.md) | 0 | 7 |
| [Ohnenheim](bas-rhin/ohnenheim.md) | 4 | 19 |
| [Olwisheim](bas-rhin/olwisheim.md) | 0 | 6 |
| [Orschwiller](bas-rhin/orschwiller.md) | 0 | 3 |
| [Osthoffen](bas-rhin/osthoffen.md) | 0 | 5 |
| [Osthouse](bas-rhin/osthouse.md) | 2 | 9 |
| [Ostwald](bas-rhin/ostwald.md) | 1 | 6 |
| [Ottersthal](bas-rhin/ottersthal.md) | 0 | 2 |
| [Otterswiller](bas-rhin/otterswiller.md) | 0 | 1 |
| [Ottrott](bas-rhin/ottrott.md) | 1 | 8 |
| [Ottwiller](bas-rhin/ottwiller.md) | 0 | 1 |
| [Petersbach](bas-rhin/petersbach.md) | 0 | 3 |
| [Pfulgriesheim](bas-rhin/pfulgriesheim.md) | 4 | 17 |
| [Plobsheim](bas-rhin/plobsheim.md) | 0 | 11 |
| [Preuschdorf](bas-rhin/preuschdorf.md) | 0 | 1 |
| [Quatzenheim](bas-rhin/quatzenheim.md) | 6 | 13 |
| [Ratzwiller](bas-rhin/ratzwiller.md) | 1 | 3 |
| [Reichshoffen](bas-rhin/reichshoffen.md) | 1 | 18 |
| [Reichstett](bas-rhin/reichstett.md) | 4 | 14 |
| [Reinhardsmunster](bas-rhin/reinhardsmunster.md) | 1 | 4 |
| [Reipertswiller](bas-rhin/reipertswiller.md) | 0 | 1 |
| [Rexingen](bas-rhin/rexingen.md) | 0 | 1 |
| [Rhinau](bas-rhin/rhinau.md) | 0 | 1 |
| [Richtolsheim](bas-rhin/richtolsheim.md) | 0 | 3 |
| [Rimsdorf](bas-rhin/rimsdorf.md) | 0 | 1 |
| [Rittershoffen](bas-rhin/rittershoffen.md) | 1 | 7 |
| [Rœschwoog](bas-rhin/roeschwoog.md) | 2 | 12 |
| [Rohrwiller](bas-rhin/rohrwiller.md) | 0 | 4 |
| [Romanswiller](bas-rhin/romanswiller.md) | 0 | 5 |
| [Rosenwiller](bas-rhin/rosenwiller.md) | 0 | 1 |
| [Rosheim](bas-rhin/rosheim.md) | 14 | 77 |
| [Rossfeld](bas-rhin/rossfeld.md) | 2 | 8 |
| [Rothbach](bas-rhin/rothbach.md) | 0 | 1 |
| [Rott](bas-rhin/rott.md) | 0 | 1 |
| [Rountzenheim-Auenheim](bas-rhin/rountzenheim-auenheim.md) | 0 | 12 |
| [Saales](bas-rhin/saales.md) | 0 | 3 |
| [Saasenheim](bas-rhin/saasenheim.md) | 1 | 4 |
| [Saessolsheim](bas-rhin/saessolsheim.md) | 0 | 5 |
| [Saint-Jean-Saverne](bas-rhin/saint-jean-saverne.md) | 1 | 11 |
| [Saint-Martin](bas-rhin/saint-martin.md) | 0 | 2 |
| [Saint-Nabor](bas-rhin/saint-nabor.md) | 1 | 3 |
| [Saint-Pierre](bas-rhin/saint-pierre.md) | 1 | 3 |
| [Saint-Pierre-Bois](bas-rhin/saint-pierre-bois.md) | 0 | 1 |
| [Salmbach](bas-rhin/salmbach.md) | 0 | 2 |
| [Sand](bas-rhin/sand.md) | 1 | 12 |
| [Sarre-Union](bas-rhin/sarre-union.md) | 0 | 18 |
| [Sarrewerden](bas-rhin/sarrewerden.md) | 0 | 9 |
| [Saverne](bas-rhin/saverne.md) | 1 | 36 |
| [Schaeffersheim](bas-rhin/schaeffersheim.md) | 2 | 12 |
| [Schaffhouse-près-Seltz](bas-rhin/schaffhouse-pres-seltz.md) | 0 | 3 |
| [Schalkendorf](bas-rhin/schalkendorf.md) | 1 | 2 |
| [Scharrachbergheim-Irmstett](bas-rhin/scharrachbergheim-irmstett.md) | 0 | 3 |
| [Scheibenhard](bas-rhin/scheibenhard.md) | 0 | 3 |
| [Scherlenheim](bas-rhin/scherlenheim.md) | 0 | 1 |
| [Scherwiller](bas-rhin/scherwiller.md) | 1 | 5 |
| [Schiltigheim](bas-rhin/schiltigheim.md) | 3 | 26 |
| [Schirmeck](bas-rhin/schirmeck.md) | 0 | 1 |
| [Schirrhein](bas-rhin/schirrhein.md) | 2 | 9 |
| [Schirrhoffen](bas-rhin/schirrhoffen.md) | 0 | 3 |
| [Schnersheim](bas-rhin/schnersheim.md) | 1 | 8 |
| [Schœnau](bas-rhin/schoenau.md) | 0 | 1 |
| [Schweighouse-sur-Moder](bas-rhin/schweighouse-sur-moder.md) | 3 | 22 |
| [Schwenheim](bas-rhin/schwenheim.md) | 0 | 1 |
| [Schwindratzheim](bas-rhin/schwindratzheim.md) | 1 | 4 |
| [Seebach](bas-rhin/seebach.md) | 0 | 2 |
| [Sélestat](bas-rhin/selestat.md) | 5 | 29 |
| [Seltz](bas-rhin/seltz.md) | 4 | 56 |
| [Sermersheim](bas-rhin/sermersheim.md) | 1 | 9 |
| [Sessenheim](bas-rhin/sessenheim.md) | 3 | 12 |
| [Sommerau](bas-rhin/sommerau.md) | 0 | 1 |
| [Souffelweyersheim](bas-rhin/souffelweyersheim.md) | 4 | 24 |
| [Soufflenheim](bas-rhin/soufflenheim.md) | 4 | 32 |
| [Soultz-les-Bains](bas-rhin/soultz-les-bains.md) | 1 | 4 |
| [Soultz-sous-Forêts](bas-rhin/soultz-sous-forets.md) | 1 | 6 |
| [Sparsbach](bas-rhin/sparsbach.md) | 0 | 7 |
| [Steinbourg](bas-rhin/steinbourg.md) | 2 | 5 |
| [Steinseltz](bas-rhin/steinseltz.md) | 0 | 1 |
| [Still](bas-rhin/still.md) | 0 | 2 |
| [Stotzheim](bas-rhin/stotzheim.md) | 1 | 2 |
| [Strasbourg](bas-rhin/strasbourg.md) | 11 | 56 |
| [Stutzheim-Offenheim](bas-rhin/stutzheim-offenheim.md) | 2 | 19 |
| [Sundhouse](bas-rhin/sundhouse.md) | 0 | 9 |
| [Surbourg](bas-rhin/surbourg.md) | 0 | 2 |
| [Thal-Drulingen](bas-rhin/thal-drulingen.md) | 0 | 1 |
| [Thal-Marmoutier](bas-rhin/thal-marmoutier.md) | 0 | 1 |
| [Traenheim](bas-rhin/traenheim.md) | 0 | 1 |
| [Triembach-au-Val](bas-rhin/triembach-au-val.md) | 0 | 1 |
| [Truchtersheim](bas-rhin/truchtersheim.md) | 4 | 27 |
| [Uhlwiller](bas-rhin/uhlwiller.md) | 0 | 5 |
| [Uttenheim](bas-rhin/uttenheim.md) | 0 | 5 |
| [Uttenhoffen](bas-rhin/uttenhoffen.md) | 0 | 1 |
| [Val-de-Moder](bas-rhin/val-de-moder.md) | 0 | 1 |
| [Valff](bas-rhin/valff.md) | 2 | 7 |
| [Vendenheim](bas-rhin/vendenheim.md) | 5 | 20 |
| [Villé](bas-rhin/ville.md) | 0 | 3 |
| [Vœllerdingen](bas-rhin/voellerdingen.md) | 2 | 29 |
| [Volksberg](bas-rhin/volksberg.md) | 0 | 1 |
| [Wahlenheim](bas-rhin/wahlenheim.md) | 0 | 4 |
| [Walbourg](bas-rhin/walbourg.md) | 0 | 2 |
| [Waldhambach](bas-rhin/waldhambach.md) | 0 | 3 |
| [Waltenheim-sur-Zorn](bas-rhin/waltenheim-sur-zorn.md) | 0 | 2 |
| [Wangen](bas-rhin/wangen.md) | 0 | 2 |
| [Wangenbourg-Engenthal](bas-rhin/wangenbourg-engenthal.md) | 0 | 2 |
| [Wasselonne](bas-rhin/wasselonne.md) | 2 | 22 |
| [Weislingen](bas-rhin/weislingen.md) | 0 | 1 |
| [Weitbruch](bas-rhin/weitbruch.md) | 0 | 4 |
| [Weiterswiller](bas-rhin/weiterswiller.md) | 0 | 1 |
| [Westhoffen](bas-rhin/westhoffen.md) | 0 | 3 |
| [Westhouse](bas-rhin/westhouse.md) | 4 | 18 |
| [Westhouse-Marmoutier](bas-rhin/westhouse-marmoutier.md) | 0 | 2 |
| [Weyersheim](bas-rhin/weyersheim.md) | 1 | 9 |
| [Willgottheim](bas-rhin/willgottheim.md) | 1 | 3 |
| [Wilwisheim](bas-rhin/wilwisheim.md) | 1 | 5 |
| [Wingen](bas-rhin/wingen.md) | 0 | 2 |
| [Wingen-sur-Moder](bas-rhin/wingen-sur-moder.md) | 0 | 3 |
| [Wingersheim les Quatre Bans](bas-rhin/wingersheim-les-quatre-bans.md) | 8 | 34 |
| [Wintzenbach](bas-rhin/wintzenbach.md) | 0 | 2 |
| [Wintzenheim-Kochersberg](bas-rhin/wintzenheim-kochersberg.md) | 0 | 7 |
| [Wissembourg](bas-rhin/wissembourg.md) | 1 | 28 |
| [Witternheim](bas-rhin/witternheim.md) | 2 | 5 |
| [Wiwersheim](bas-rhin/wiwersheim.md) | 1 | 5 |
| [Wœrth](bas-rhin/woerth.md) | 0 | 4 |
| [Wolfisheim](bas-rhin/wolfisheim.md) | 1 | 11 |
| [Wolfskirchen](bas-rhin/wolfskirchen.md) | 0 | 6 |
| [Wolxheim](bas-rhin/wolxheim.md) | 1 | 3 |
| [Zehnacker](bas-rhin/zehnacker.md) | 0 | 4 |
| [Zeinheim](bas-rhin/zeinheim.md) | 0 | 2 |
| [Zellwiller](bas-rhin/zellwiller.md) | 0 | 2 |
| [Zinswiller](bas-rhin/zinswiller.md) | 0 | 4 |

</details>

## Haut-Rhin

<details><summary>172 communes</summary>

| Commune | Regroupements | Fiches |
|---|---|---|
| [Algolsheim](haut-rhin/algolsheim.md) | 2 | 12 |
| [Altkirch](haut-rhin/altkirch.md) | 0 | 2 |
| [Ammerschwihr](haut-rhin/ammerschwihr.md) | 0 | 3 |
| [Andolsheim](haut-rhin/andolsheim.md) | 1 | 10 |
| [Appenwihr](haut-rhin/appenwihr.md) | 1 | 8 |
| [Artzenheim](haut-rhin/artzenheim.md) | 1 | 5 |
| [Aspach-le-Bas](haut-rhin/aspach-le-bas.md) | 0 | 2 |
| [Aspach-Michelbach](haut-rhin/aspach-michelbach.md) | 0 | 5 |
| [Baldersheim](haut-rhin/baldersheim.md) | 0 | 5 |
| [Balgau](haut-rhin/balgau.md) | 0 | 6 |
| [Ballersdorf](haut-rhin/ballersdorf.md) | 0 | 1 |
| [Bantzenheim](haut-rhin/bantzenheim.md) | 0 | 5 |
| [Bartenheim](haut-rhin/bartenheim.md) | 0 | 1 |
| [Battenheim](haut-rhin/battenheim.md) | 1 | 9 |
| [Beblenheim](haut-rhin/beblenheim.md) | 1 | 4 |
| [Bellemagny](haut-rhin/bellemagny.md) | 0 | 1 |
| [Bennwihr](haut-rhin/bennwihr.md) | 0 | 2 |
| [Berentzwiller](haut-rhin/berentzwiller.md) | 0 | 1 |
| [Bergheim](haut-rhin/bergheim.md) | 1 | 5 |
| [Bernwiller](haut-rhin/bernwiller.md) | 1 | 4 |
| [Bettendorf](haut-rhin/bettendorf.md) | 0 | 2 |
| [Biederthal](haut-rhin/biederthal.md) | 0 | 1 |
| [Biesheim](haut-rhin/biesheim.md) | 2 | 12 |
| [Bischwihr](haut-rhin/bischwihr.md) | 1 | 5 |
| [Bisel](haut-rhin/bisel.md) | 1 | 2 |
| [Blodelsheim](haut-rhin/blodelsheim.md) | 0 | 6 |
| [Blotzheim](haut-rhin/blotzheim.md) | 0 | 2 |
| [Bollwiller](haut-rhin/bollwiller.md) | 0 | 4 |
| [Bouxwiller](haut-rhin/bouxwiller.md) | 0 | 1 |
| [Brinckheim](haut-rhin/brinckheim.md) | 0 | 1 |
| [Bruebach](haut-rhin/bruebach.md) | 2 | 9 |
| [Brunstatt-Didenheim](haut-rhin/brunstatt-didenheim.md) | 8 | 38 |
| [Buhl](haut-rhin/buhl.md) | 0 | 8 |
| [Burnhaupt-le-Bas](haut-rhin/burnhaupt-le-bas.md) | 0 | 2 |
| [Burnhaupt-le-Haut](haut-rhin/burnhaupt-le-haut.md) | 0 | 2 |
| [Carspach](haut-rhin/carspach.md) | 0 | 1 |
| [Cernay](haut-rhin/cernay.md) | 0 | 1 |
| [Colmar](haut-rhin/colmar.md) | 12 | 63 |
| [Dannemarie](haut-rhin/dannemarie.md) | 0 | 2 |
| [Dessenheim](haut-rhin/dessenheim.md) | 1 | 11 |
| [Dietwiller](haut-rhin/dietwiller.md) | 0 | 8 |
| [Durrenentzen](haut-rhin/durrenentzen.md) | 0 | 3 |
| [Eguisheim](haut-rhin/eguisheim.md) | 13 | 45 |
| [Elbach](haut-rhin/elbach.md) | 0 | 1 |
| [Ensisheim](haut-rhin/ensisheim.md) | 9 | 65 |
| [Eschentzwiller](haut-rhin/eschentzwiller.md) | 2 | 7 |
| [Fessenheim](haut-rhin/fessenheim.md) | 1 | 8 |
| [Fislis](haut-rhin/fislis.md) | 0 | 4 |
| [Flaxlanden](haut-rhin/flaxlanden.md) | 0 | 2 |
| [Fortschwihr](haut-rhin/fortschwihr.md) | 0 | 1 |
| [Frœningen](haut-rhin/froeningen.md) | 0 | 4 |
| [Galfingue](haut-rhin/galfingue.md) | 0 | 2 |
| [Geispitzen](haut-rhin/geispitzen.md) | 1 | 5 |
| [Gildwiller](haut-rhin/gildwiller.md) | 0 | 2 |
| [Grussenheim](haut-rhin/grussenheim.md) | 0 | 7 |
| [Guémar](haut-rhin/guemar.md) | 0 | 3 |
| [Gundolsheim](haut-rhin/gundolsheim.md) | 2 | 5 |
| [Habsheim](haut-rhin/habsheim.md) | 11 | 47 |
| [Hagenthal-le-Bas](haut-rhin/hagenthal-le-bas.md) | 0 | 1 |
| [Hagenthal-le-Haut](haut-rhin/hagenthal-le-haut.md) | 0 | 1 |
| [Hartmannswiller](haut-rhin/hartmannswiller.md) | 1 | 2 |
| [Hattstatt](haut-rhin/hattstatt.md) | 2 | 7 |
| [Hégenheim](haut-rhin/hegenheim.md) | 3 | 8 |
| [Heidwiller](haut-rhin/heidwiller.md) | 0 | 1 |
| [Heiteren](haut-rhin/heiteren.md) | 0 | 9 |
| [Herrlisheim-près-Colmar](haut-rhin/herrlisheim-pres-colmar.md) | 1 | 6 |
| [Hésingue](haut-rhin/hesingue.md) | 0 | 1 |
| [Hirtzfelden](haut-rhin/hirtzfelden.md) | 2 | 4 |
| [Hochstatt](haut-rhin/hochstatt.md) | 1 | 2 |
| [Hombourg](haut-rhin/hombourg.md) | 0 | 6 |
| [Horbourg-Wihr](haut-rhin/horbourg-wihr.md) | 1 | 13 |
| [Houssen](haut-rhin/houssen.md) | 8 | 32 |
| [Illfurth](haut-rhin/illfurth.md) | 4 | 16 |
| [Illhaeusern](haut-rhin/illhaeusern.md) | 1 | 4 |
| [Illzach](haut-rhin/illzach.md) | 2 | 12 |
| [Issenheim](haut-rhin/issenheim.md) | 0 | 2 |
| [Jebsheim](haut-rhin/jebsheim.md) | 0 | 5 |
| [Kappelen](haut-rhin/kappelen.md) | 0 | 3 |
| [Kaysersberg Vignoble](haut-rhin/kaysersberg-vignoble.md) | 0 | 2 |
| [Kembs](haut-rhin/kembs.md) | 0 | 8 |
| [Kingersheim](haut-rhin/kingersheim.md) | 1 | 4 |
| [Kœstlach](haut-rhin/koestlach.md) | 1 | 3 |
| [Kœtzingue](haut-rhin/koetzingue.md) | 0 | 1 |
| [Kunheim](haut-rhin/kunheim.md) | 2 | 8 |
| [Landser](haut-rhin/landser.md) | 1 | 6 |
| [Largitzen](haut-rhin/largitzen.md) | 0 | 1 |
| [Lautenbach](haut-rhin/lautenbach.md) | 0 | 1 |
| [Le Bonhomme](haut-rhin/le-bonhomme.md) | 1 | 2 |
| [Leimbach](haut-rhin/leimbach.md) | 0 | 1 |
| [Leymen](haut-rhin/leymen.md) | 0 | 1 |
| [Liebsdorf](haut-rhin/liebsdorf.md) | 0 | 1 |
| [Logelheim](haut-rhin/logelheim.md) | 0 | 4 |
| [Lucelle](haut-rhin/lucelle.md) | 0 | 2 |
| [Luemschwiller](haut-rhin/luemschwiller.md) | 0 | 1 |
| [Lutterbach](haut-rhin/lutterbach.md) | 0 | 2 |
| [Merxheim](haut-rhin/merxheim.md) | 6 | 19 |
| [Metzeral](haut-rhin/metzeral.md) | 0 | 2 |
| [Meyenheim](haut-rhin/meyenheim.md) | 3 | 15 |
| [Michelbach-le-Bas](haut-rhin/michelbach-le-bas.md) | 0 | 2 |
| [Mœrnach](haut-rhin/moernach.md) | 0 | 0 |
| [Montreux-Vieux](haut-rhin/montreux-vieux.md) | 0 | 1 |
| [Morschwiller-le-Bas](haut-rhin/morschwiller-le-bas.md) | 6 | 18 |
| [Mulhouse](haut-rhin/mulhouse.md) | 4 | 19 |
| [Munchhouse](haut-rhin/munchhouse.md) | 0 | 6 |
| [Munwiller](haut-rhin/munwiller.md) | 1 | 5 |
| [Nambsheim](haut-rhin/nambsheim.md) | 0 | 5 |
| [Niederentzen](haut-rhin/niederentzen.md) | 1 | 3 |
| [Niederhergheim](haut-rhin/niederhergheim.md) | 3 | 10 |
| [Niffer](haut-rhin/niffer.md) | 0 | 3 |
| [Oberentzen](haut-rhin/oberentzen.md) | 1 | 10 |
| [Oberhergheim](haut-rhin/oberhergheim.md) | 1 | 7 |
| [Oberlarg](haut-rhin/oberlarg.md) | 0 | 1 |
| [Obersaasheim](haut-rhin/obersaasheim.md) | 0 | 6 |
| [Oltingue](haut-rhin/oltingue.md) | 0 | 4 |
| [Ostheim](haut-rhin/ostheim.md) | 1 | 3 |
| [Ottmarsheim](haut-rhin/ottmarsheim.md) | 0 | 9 |
| [Petit-Landau](haut-rhin/petit-landau.md) | 0 | 10 |
| [Pfaffenheim](haut-rhin/pfaffenheim.md) | 0 | 1 |
| [Porte du Ried](haut-rhin/porte-du-ried.md) | 0 | 6 |
| [Pulversheim](haut-rhin/pulversheim.md) | 0 | 7 |
| [Raedersheim](haut-rhin/raedersheim.md) | 0 | 1 |
| [Ranspach-le-Haut](haut-rhin/ranspach-le-haut.md) | 0 | 1 |
| [Rantzwiller](haut-rhin/rantzwiller.md) | 0 | 2 |
| [Réguisheim](haut-rhin/reguisheim.md) | 2 | 8 |
| [Reiningue](haut-rhin/reiningue.md) | 1 | 6 |
| [Retzwiller](haut-rhin/retzwiller.md) | 0 | 2 |
| [Ribeauvillé](haut-rhin/ribeauville.md) | 0 | 5 |
| [Richwiller](haut-rhin/richwiller.md) | 0 | 3 |
| [Riedisheim](haut-rhin/riedisheim.md) | 3 | 22 |
| [Riquewihr](haut-rhin/riquewihr.md) | 0 | 3 |
| [Rixheim](haut-rhin/rixheim.md) | 7 | 23 |
| [Rodern](haut-rhin/rodern.md) | 1 | 2 |
| [Rorschwihr](haut-rhin/rorschwihr.md) | 1 | 4 |
| [Rouffach](haut-rhin/rouffach.md) | 5 | 19 |
| [Ruelisheim](haut-rhin/ruelisheim.md) | 1 | 4 |
| [Rumersheim-le-Haut](haut-rhin/rumersheim-le-haut.md) | 1 | 3 |
| [Saint-Hippolyte](haut-rhin/saint-hippolyte.md) | 1 | 2 |
| [Saint-Louis](haut-rhin/saint-louis.md) | 2 | 14 |
| [Sainte-Croix-en-Plaine](haut-rhin/sainte-croix-en-plaine.md) | 4 | 32 |
| [Sausheim](haut-rhin/sausheim.md) | 4 | 15 |
| [Schlierbach](haut-rhin/schlierbach.md) | 1 | 6 |
| [Schweighouse-Thann](haut-rhin/schweighouse-thann.md) | 1 | 5 |
| [Sierentz](haut-rhin/sierentz.md) | 5 | 22 |
| [Soultz-Haut-Rhin](haut-rhin/soultz-haut-rhin.md) | 0 | 3 |
| [Soultzmatt](haut-rhin/soultzmatt.md) | 0 | 1 |
| [Spechbach](haut-rhin/spechbach.md) | 1 | 4 |
| [Staffelfelden](haut-rhin/staffelfelden.md) | 0 | 1 |
| [Steinbrunn-le-Bas](haut-rhin/steinbrunn-le-bas.md) | 0 | 1 |
| [Sternenberg](haut-rhin/sternenberg.md) | 0 | 3 |
| [Stetten](haut-rhin/stetten.md) | 0 | 1 |
| [Sundhoffen](haut-rhin/sundhoffen.md) | 1 | 4 |
| [Turckheim](haut-rhin/turckheim.md) | 0 | 3 |
| [Uffheim](haut-rhin/uffheim.md) | 1 | 5 |
| [Uffholtz](haut-rhin/uffholtz.md) | 1 | 4 |
| [Ungersheim](haut-rhin/ungersheim.md) | 3 | 14 |
| [Urschenheim](haut-rhin/urschenheim.md) | 0 | 7 |
| [Vogelgrun](haut-rhin/vogelgrun.md) | 0 | 2 |
| [Volgelsheim](haut-rhin/volgelsheim.md) | 1 | 7 |
| [Walheim](haut-rhin/walheim.md) | 0 | 1 |
| [Wattwiller](haut-rhin/wattwiller.md) | 0 | 3 |
| [Weckolsheim](haut-rhin/weckolsheim.md) | 0 | 1 |
| [Wettolsheim](haut-rhin/wettolsheim.md) | 4 | 18 |
| [Wickerschwihr](haut-rhin/wickerschwihr.md) | 0 | 2 |
| [Widensolen](haut-rhin/widensolen.md) | 0 | 2 |
| [Willer](haut-rhin/willer.md) | 0 | 1 |
| [Wintzenheim](haut-rhin/wintzenheim.md) | 3 | 10 |
| [Wittelsheim](haut-rhin/wittelsheim.md) | 1 | 5 |
| [Wittenheim](haut-rhin/wittenheim.md) | 2 | 13 |
| [Wolfgantzen](haut-rhin/wolfgantzen.md) | 5 | 16 |
| [Wolschwiller](haut-rhin/wolschwiller.md) | 0 | 1 |
| [Zillisheim](haut-rhin/zillisheim.md) | 1 | 2 |
| [Zimmersheim](haut-rhin/zimmersheim.md) | 1 | 6 |

</details>

## Autres communes (Allemagne, Suisse, Lorraine, noms non rattachés)

<details><summary>404 communes</summary>

| Commune | Regroupements | Fiches |
|---|---|---|
| [Aalen-Unterkochen](autres-communes/aalen-unterkochen.md) | 0 | 1 |
| [Achern](autres-communes/achern.md) | 1 | 29 |
| [Aesch](autres-communes/aesch.md) | 0 | 1 |
| [Aesch BL](autres-communes/aesch-bl.md) | 1 | 3 |
| [Albestroff](autres-communes/albestroff.md) | 0 | 1 |
| [Albstadt-Laufen](autres-communes/albstadt-laufen.md) | 0 | 1 |
| [Allschwil](autres-communes/allschwil.md) | 0 | 5 |
| [Altenburg](autres-communes/altenburg.md) | 0 | 1 |
| [Altenckendorf](autres-communes/altenckendorf.md) | 0 | 2 |
| [Altrippe](autres-communes/altrippe.md) | 0 | 1 |
| [Amanty](autres-communes/amanty.md) | 0 | 1 |
| [Ambacourt](autres-communes/ambacourt.md) | 0 | 2 |
| [Amneville](autres-communes/amneville.md) | 0 | 1 |
| [Anselfingen](autres-communes/anselfingen.md) | 0 | 1 |
| [Anwil](autres-communes/anwil.md) | 0 | 1 |
| [Appenweier](autres-communes/appenweier.md) | 0 | 28 |
| [Arboldswil](autres-communes/arboldswil.md) | 0 | 1 |
| [Argancy](autres-communes/argancy.md) | 1 | 3 |
| [Arisdorf](autres-communes/arisdorf.md) | 0 | 4 |
| [Arlesheim](autres-communes/arlesheim.md) | 0 | 4 |
| [Asperg](autres-communes/asperg.md) | 0 | 1 |
| [Augny](autres-communes/augny.md) | 0 | 1 |
| [Augst](autres-communes/augst.md) | 0 | 5 |
| [Aulnoy](autres-communes/aulnoy.md) | 0 | 1 |
| [Autigny La Tour](autres-communes/autigny-la-tour.md) | 0 | 1 |
| [Auzainvillers](autres-communes/auzainvillers.md) | 0 | 1 |
| [Bad-Dürkheim](autres-communes/bad-durkheim.md) | 0 | 1 |
| [Bad krozingen](autres-communes/bad-krozingen.md) | 0 | 3 |
| [Bad Krozingen-Hausen an der Möhlin](autres-communes/bad-krozingen-hausen-an-der-mohlin.md) | 0 | 1 |
| [Bad Krozingen-Schlatt](autres-communes/bad-krozingen-schlatt.md) | 0 | 1 |
| [Baden-Baden](autres-communes/baden-baden.md) | 2 | 12 |
| [Bahlingen](autres-communes/bahlingen.md) | 0 | 4 |
| [Balingen](autres-communes/balingen.md) | 0 | 1 |
| [Baronville](autres-communes/baronville.md) | 0 | 1 |
| [Basel](autres-communes/basel.md) | 1 | 32 |
| [Beaufremont](autres-communes/beaufremont.md) | 0 | 1 |
| [Bebing](autres-communes/bebing.md) | 0 | 1 |
| [Beney-en-Woëvre](autres-communes/beney-en-woevre.md) | 0 | 1 |
| [Berghülen](autres-communes/berghulen.md) | 0 | 1 |
| [Betting-Saint-Avold](autres-communes/betting-saint-avold.md) | 0 | 1 |
| [Bezange La Grande](autres-communes/bezange-la-grande.md) | 0 | 1 |
| [Biberach](autres-communes/biberach.md) | 0 | 2 |
| [Biederthal 1](autres-communes/biederthal-1.md) | 0 | 1 |
| [Biederthal 2](autres-communes/biederthal-2.md) | 0 | 1 |
| [Binningen](autres-communes/binningen.md) | 0 | 2 |
| [Birsfelden](autres-communes/birsfelden.md) | 0 | 5 |
| [Bischoffingen](autres-communes/bischoffingen.md) | 0 | 0 |
| [Bischoffingen](autres-communes/bischoffingen-vogtsburg-im-kaiserstuhl.md) | 2 | 9 |
| [Blaubeuren](autres-communes/blaubeuren.md) | 0 | 1 |
| [Blauen](autres-communes/blauen.md) | 1 | 2 |
| [Boofsheim](autres-communes/boofsheim.md) | 0 | 1 |
| [Bopfingen](autres-communes/bopfingen.md) | 0 | 1 |
| [Bottmingen](autres-communes/bottmingen.md) | 0 | 1 |
| [Bötzingen](autres-communes/botzingen.md) | 0 | 3 |
| [Bouxières-Sous-Froidemont](autres-communes/bouxieres-sous-froidemont.md) | 1 | 2 |
| [Bouxurulles](autres-communes/bouxurulles.md) | 0 | 1 |
| [Bouzemont](autres-communes/bouzemont.md) | 0 | 1 |
| [Breisach](autres-communes/breisach.md) | 1 | 2 |
| [Breisach-am-Rhein](autres-communes/breisach-am-rhein.md) | 1 | 23 |
| [Breisach-Hochstetten](autres-communes/breisach-hochstetten.md) | 0 | 1 |
| [Bruchsal-Stettfeld](autres-communes/bruchsal-stettfeld.md) | 0 | 1 |
| [Bruchsal-Untergrombach](autres-communes/bruchsal-untergrombach.md) | 0 | 2 |
| [Bubendorf](autres-communes/bubendorf.md) | 0 | 2 |
| [Buchheim](autres-communes/buchheim.md) | 0 | 1 |
| [Burg im Leimental](autres-communes/burg-im-leimental.md) | 0 | 2 |
| [Buus](autres-communes/buus.md) | 0 | 1 |
| [Calw](autres-communes/calw.md) | 0 | 1 |
| [Chaillon](autres-communes/chaillon.md) | 1 | 3 |
| [Champigneulles](autres-communes/champigneulles.md) | 0 | 1 |
| [Chaudeney-Sur-Moselle](autres-communes/chaudeney-sur-moselle.md) | 0 | 1 |
| [Chaumousey](autres-communes/chaumousey.md) | 0 | 1 |
| [Cherisey](autres-communes/cherisey.md) | 1 | 2 |
| [Clayeures](autres-communes/clayeures.md) | 1 | 4 |
| [Contrexeville](autres-communes/contrexeville.md) | 0 | 1 |
| [Cronenbourg](autres-communes/cronenbourg.md) | 0 | 1 |
| [Cutry](autres-communes/cutry.md) | 0 | 1 |
| [Damas-Aux-Bois](autres-communes/damas-aux-bois.md) | 0 | 1 |
| [Denzlingen](autres-communes/denzlingen.md) | 0 | 2 |
| [Dettingen](autres-communes/dettingen.md) | 0 | 1 |
| [Diarville](autres-communes/diarville.md) | 0 | 11 |
| [Diegten](autres-communes/diegten.md) | 0 | 4 |
| [Diepflingen](autres-communes/diepflingen.md) | 0 | 1 |
| [Dieue-Sur-Meuse](autres-communes/dieue-sur-meuse.md) | 0 | 1 |
| [Dingsheim Stutzheim-Offenheim](autres-communes/dingsheim-stutzheim-offenheim.md) | 0 | 0 |
| [Dittingen](autres-communes/dittingen.md) | 0 | 1 |
| [Dombrot-Le-Sec](autres-communes/dombrot-le-sec.md) | 0 | 1 |
| [Donzdorf](autres-communes/donzdorf.md) | 0 | 1 |
| [Ebingen](autres-communes/ebingen.md) | 0 | 1 |
| [Efringen-Kirchen](autres-communes/efringen-kirchen.md) | 0 | 1 |
| [Efringen-Kirchen, Wintersweiler](autres-communes/efringen-kirchen-wintersweiler.md) | 0 | 1 |
| [Egesheim](autres-communes/egesheim.md) | 0 | 2 |
| [Ehl](autres-communes/ehl.md) | 0 | 1 |
| [Ehrenstein](autres-communes/ehrenstein.md) | 0 | 1 |
| [Emmendingen](autres-communes/emmendingen.md) | 1 | 3 |
| [Endingen](autres-communes/endingen.md) | 0 | 6 |
| [Endingen am Kaiserstuhl](autres-communes/endingen-am-kaiserstuhl.md) | 0 | 4 |
| [Ennery](autres-communes/ennery.md) | 0 | 1 |
| [Entringen](autres-communes/entringen.md) | 0 | 1 |
| [Eptingen](autres-communes/eptingen.md) | 0 | 1 |
| [Ernolsheim](autres-communes/ernolsheim.md) | 0 | 1 |
| [Ernolsheim s/Bruche](autres-communes/ernolsheim-s-bruche.md) | 0 | 2 |
| [Ernolsheim-sur- Bruche](autres-communes/ernolsheim-sur-bruche.md) | 0 | 5 |
| [Ettenheim](autres-communes/ettenheim.md) | 0 | 10 |
| [Ettingen](autres-communes/ettingen.md) | 0 | 1 |
| [Fameck](autres-communes/fameck.md) | 1 | 3 |
| [Fellbach](autres-communes/fellbach.md) | 0 | 1 |
| [Forchheim](autres-communes/forchheim.md) | 3 | 23 |
| [Frankenhardt-Frankenhardt-Oberspeltach](autres-communes/frankenhardt-frankenhardt-oberspeltach.md) | 0 | 1 |
| [Freiberg/Geisingen-Ludwigsburg](autres-communes/freiberg-geisingen-ludwigsburg.md) | 0 | 1 |
| [Freiburg](autres-communes/freiburg.md) | 0 | 2 |
| [Freiburg-Hochdorf](autres-communes/freiburg-hochdorf.md) | 0 | 1 |
| [Freiburg im Breisgau](autres-communes/freiburg-im-breisgau.md) | 0 | 6 |
| [Freiburg-Tiengen](autres-communes/freiburg-tiengen.md) | 0 | 2 |
| [Fridingen](autres-communes/fridingen.md) | 0 | 1 |
| [Füllinsdorf](autres-communes/fullinsdorf.md) | 0 | 1 |
| [Gazoduc](autres-communes/gazoduc.md) | 0 | 1 |
| [Gelterkinden](autres-communes/gelterkinden.md) | 0 | 12 |
| [Gengenbach](autres-communes/gengenbach.md) | 0 | 4 |
| [Gertsheim](autres-communes/gertsheim.md) | 0 | 1 |
| [Girmont](autres-communes/girmont.md) | 0 | 1 |
| [Glottertal](autres-communes/glottertal.md) | 0 | 1 |
| [Gomadingen](autres-communes/gomadingen.md) | 0 | 1 |
| [Gondreville](autres-communes/gondreville.md) | 0 | 1 |
| [Gönningen](autres-communes/gonningen.md) | 0 | 1 |
| [Gosheim](autres-communes/gosheim.md) | 0 | 1 |
| [Gottenheim](autres-communes/gottenheim.md) | 0 | 1 |
| [Grabenstetten](autres-communes/grabenstetten.md) | 0 | 1 |
| [Grafenberg](autres-communes/grafenberg.md) | 0 | 1 |
| [Grandvillars](autres-communes/grandvillars.md) | 0 | 1 |
| [Grellingen](autres-communes/grellingen.md) | 0 | 2 |
| [Grenzach-Wyhlen](autres-communes/grenzach-wyhlen.md) | 0 | 1 |
| [Grosbliederstroff](autres-communes/grosbliederstroff.md) | 0 | 2 |
| [Gundelfingen](autres-communes/gundelfingen.md) | 1 | 4 |
| [Gündlingen](autres-communes/gundlingen.md) | 0 | 2 |
| [Hagondange](autres-communes/hagondange.md) | 0 | 1 |
| [Haroué](autres-communes/haroue.md) | 1 | 2 |
| [Harthouse](autres-communes/harthouse.md) | 0 | 2 |
| [Hausach](autres-communes/hausach.md) | 0 | 1 |
| [Hayingen-Indelhausen](autres-communes/hayingen-indelhausen.md) | 0 | 1 |
| [Heidenheim-Schnaitheim](autres-communes/heidenheim-schnaitheim.md) | 0 | 1 |
| [Herbolzheim](autres-communes/herbolzheim.md) | 1 | 26 |
| [Herbolzheim-Bleichheim](autres-communes/herbolzheim-bleichheim.md) | 0 | 1 |
| [Herbrechtingen](autres-communes/herbrechtingen.md) | 0 | 3 |
| [Hermaringen](autres-communes/hermaringen.md) | 0 | 1 |
| [Hésingue – Saint Louis](autres-communes/hesingue-saint-louis.md) | 1 | 2 |
| [Heubach](autres-communes/heubach.md) | 0 | 1 |
| [Hochdorf](autres-communes/hochdorf.md) | 0 | 1 |
| [Hohberg](autres-communes/hohberg.md) | 0 | 6 |
| [Hohenstaufen](autres-communes/hohenstaufen.md) | 0 | 1 |
| [Hügelsheim](autres-communes/hugelsheim.md) | 0 | 2 |
| [Hülben](autres-communes/hulben.md) | 0 | 1 |
| [Hundersingen](autres-communes/hundersingen.md) | 0 | 1 |
| [Iffezheim](autres-communes/iffezheim.md) | 0 | 5 |
| [Ihringen](autres-communes/ihringen.md) | 3 | 24 |
| [Ihringen-Gündlingen](autres-communes/ihringen-gundlingen.md) | 1 | 4 |
| [Ihringen-Wasenweiler](autres-communes/ihringen-wasenweiler.md) | 0 | 1 |
| [Illkirch](autres-communes/illkirch.md) | 0 | 1 |
| [Immendingen](autres-communes/immendingen.md) | 0 | 1 |
| [Inzigkofen](autres-communes/inzigkofen.md) | 0 | 1 |
| [Istein](autres-communes/istein.md) | 0 | 1 |
| [Itingen](autres-communes/itingen.md) | 0 | 1 |
| [Jaillon](autres-communes/jaillon.md) | 0 | 1 |
| [Jechtingen](autres-communes/jechtingen.md) | 0 | 3 |
| [Jouy-Aux-Arches](autres-communes/jouy-aux-arches.md) | 0 | 1 |
| [Kaiseraugst](autres-communes/kaiseraugst.md) | 0 | 1 |
| [Kalhausen](autres-communes/kalhausen.md) | 0 | 1 |
| [Kappel am Rhein](autres-communes/kappel-am-rhein.md) | 0 | 2 |
| [Kappel-Grafenhausen](autres-communes/kappel-grafenhausen.md) | 0 | 11 |
| [Karlsruhe-Neureut](autres-communes/karlsruhe-neureut.md) | 0 | 1 |
| [Kayh](autres-communes/kayh.md) | 0 | 1 |
| [Kehl](autres-communes/kehl.md) | 1 | 33 |
| [Kemplich](autres-communes/kemplich.md) | 0 | 1 |
| [Kenzingen](autres-communes/kenzingen.md) | 0 | 3 |
| [Kerling-les-Sierck](autres-communes/kerling-les-sierck.md) | 0 | 1 |
| [Kippenheim](autres-communes/kippenheim.md) | 0 | 8 |
| [Kirchhofen](autres-communes/kirchhofen.md) | 0 | 1 |
| [Kirchzarten](autres-communes/kirchzarten.md) | 0 | 1 |
| [Kirschnaumen](autres-communes/kirschnaumen.md) | 0 | 1 |
| [Koeslach](autres-communes/koeslach.md) | 0 | 1 |
| [Koeur-la-Petite](autres-communes/koeur-la-petite.md) | 0 | 1 |
| [Konstanz](autres-communes/konstanz.md) | 0 | 1 |
| [Kornwestheim-Ludwigsburg](autres-communes/kornwestheim-ludwigsburg.md) | 0 | 1 |
| [Kösingen](autres-communes/kosingen.md) | 0 | 1 |
| [Krautergershei m](autres-communes/krautergershei-m.md) | 0 | 5 |
| [Kressbronn](autres-communes/kressbronn.md) | 0 | 1 |
| [Lacroix-sur-Meuse](autres-communes/lacroix-sur-meuse.md) | 0 | 1 |
| [Lahr/Schwarzwald](autres-communes/lahr-schwarzwald.md) | 0 | 22 |
| [Laimont](autres-communes/laimont.md) | 0 | 1 |
| [Laneuvelotte](autres-communes/laneuvelotte.md) | 0 | 1 |
| [Langenau](autres-communes/langenau.md) | 1 | 2 |
| [Langenenslingen](autres-communes/langenenslingen.md) | 0 | 1 |
| [Languinberg](autres-communes/languinberg.md) | 0 | 1 |
| [Laufen](autres-communes/laufen.md) | 0 | 2 |
| [Laufen an der Eyach](autres-communes/laufen-an-der-eyach.md) | 0 | 1 |
| [Lausen](autres-communes/lausen.md) | 0 | 4 |
| [Lauwil](autres-communes/lauwil.md) | 0 | 1 |
| [Le Bonhomme 1](autres-communes/le-bonhomme-1.md) | 0 | 1 |
| [Le Bonhomme 2](autres-communes/le-bonhomme-2.md) | 0 | 1 |
| [Lesmenils Pont-à-Mouson](autres-communes/lesmenils-pont-a-mouson.md) | 1 | 2 |
| [Leyviller](autres-communes/leyviller.md) | 0 | 1 |
| [Lichtenau](autres-communes/lichtenau.md) | 0 | 12 |
| [Liestal](autres-communes/liestal.md) | 0 | 6 |
| [Liffol Le Grand](autres-communes/liffol-le-grand.md) | 0 | 1 |
| [Ligny-en-Barrois](autres-communes/ligny-en-barrois.md) | 0 | 1 |
| [Limey-Remenauville](autres-communes/limey-remenauville.md) | 0 | 1 |
| [Liverdun](autres-communes/liverdun.md) | 0 | 2 |
| [Lixing-les-Saint-Avold](autres-communes/lixing-les-saint-avold.md) | 0 | 1 |
| [Loison](autres-communes/loison.md) | 0 | 1 |
| [Lörrach](autres-communes/lorrach.md) | 0 | 1 |
| [Loudrefing](autres-communes/loudrefing.md) | 0 | 1 |
| [Lupsingen](autres-communes/lupsingen.md) | 0 | 1 |
| [Mahlberg](autres-communes/mahlberg.md) | 0 | 25 |
| [Malterdingen](autres-communes/malterdingen.md) | 0 | 1 |
| [Malzeville](autres-communes/malzeville.md) | 0 | 1 |
| [Manom](autres-communes/manom.md) | 0 | 1 |
| [Marainville-sur-Madon](autres-communes/marainville-sur-madon.md) | 1 | 2 |
| [March](autres-communes/march.md) | 1 | 7 |
| [March-Buchheim](autres-communes/march-buchheim.md) | 1 | 6 |
| [March-Hugstetten](autres-communes/march-hugstetten.md) | 0 | 3 |
| [Marsal](autres-communes/marsal.md) | 0 | 3 |
| [Martigny-Les-Bains](autres-communes/martigny-les-bains.md) | 0 | 1 |
| [Martigny-Les-Gerbonvaux](autres-communes/martigny-les-gerbonvaux.md) | 0 | 1 |
| [Médonville](autres-communes/medonville.md) | 0 | 1 |
| [Meißenheim](autres-communes/meissenheim.md) | 0 | 13 |
| [Mengen](autres-communes/mengen.md) | 0 | 2 |
| [Merdingen](autres-communes/merdingen.md) | 2 | 15 |
| [Merten](autres-communes/merten.md) | 0 | 1 |
| [Messein - Richardmenil](autres-communes/messein-richardmenil.md) | 1 | 2 |
| [Metz](autres-communes/metz.md) | 1 | 3 |
| [Modenheim](autres-communes/modenheim.md) | 0 | 1 |
| [Moncel-sur Seille](autres-communes/moncel-sur-seille.md) | 0 | 2 |
| [Mondelange](autres-communes/mondelange.md) | 1 | 3 |
| [Montigny-Les-Metz](autres-communes/montigny-les-metz.md) | 0 | 1 |
| [Montzeville](autres-communes/montzeville.md) | 0 | 1 |
| [Moyenvic](autres-communes/moyenvic.md) | 0 | 1 |
| [Mühlhausen](autres-communes/muhlhausen.md) | 0 | 1 |
| [Müllheim](autres-communes/mullheim.md) | 0 | 1 |
| [Müllheim-Dattingen](autres-communes/mullheim-dattingen.md) | 0 | 1 |
| [Münchenstein](autres-communes/munchenstein.md) | 0 | 1 |
| [Münsingen](autres-communes/munsingen.md) | 0 | 1 |
| [Munzingen](autres-communes/munzingen.md) | 0 | 1 |
| [Mussig à vérif fin 90 et 2000](autres-communes/mussig-a-verif-fin-90-et-2000.md) | 0 | 1 |
| [Muttenz](autres-communes/muttenz.md) | 0 | 25 |
| [Mutttenz](autres-communes/mutttenz.md) | 0 | 1 |
| [Nagold](autres-communes/nagold.md) | 0 | 1 |
| [Neckargröningen](autres-communes/neckargroningen.md) | 0 | 1 |
| [Neuenbürg](autres-communes/neuenburg.md) | 0 | 1 |
| [Neuried](autres-communes/neuried.md) | 0 | 52 |
| [Neuvilly-en-Argonne](autres-communes/neuvilly-en-argonne.md) | 0 | 1 |
| [Niedeck](autres-communes/niedeck.md) | 0 | 1 |
| [Nonnenweier](autres-communes/nonnenweier.md) | 0 | 2 |
| [Norroy](autres-communes/norroy.md) | 0 | 1 |
| [Nunningen](autres-communes/nunningen.md) | 0 | 1 |
| [Nusshof](autres-communes/nusshof.md) | 0 | 1 |
| [Oberbetschdorf](autres-communes/oberbetschdorf.md) | 0 | 1 |
| [Oberkirch](autres-communes/oberkirch.md) | 0 | 2 |
| [Obermodern](autres-communes/obermodern.md) | 0 | 3 |
| [Oberndorf](autres-communes/oberndorf.md) | 0 | 1 |
| [Oberrimsingen](autres-communes/oberrimsingen.md) | 0 | 1 |
| [Oberwil](autres-communes/oberwil.md) | 0 | 2 |
| [Oberwil BL](autres-communes/oberwil-bl.md) | 0 | 2 |
| [Offenburg](autres-communes/offenburg.md) | 0 | 13 |
| [Offingen](autres-communes/offingen.md) | 0 | 1 |
| [Oggelshausen](autres-communes/oggelshausen.md) | 0 | 1 |
| [Oltingen](autres-communes/oltingen.md) | 0 | 2 |
| [Onstmettingen](autres-communes/onstmettingen.md) | 0 | 1 |
| [Ormalingen](autres-communes/ormalingen.md) | 0 | 1 |
| [Ortenberg](autres-communes/ortenberg.md) | 0 | 1 |
| [Ortenberg-Ohlsbach](autres-communes/ortenberg-ohlsbach.md) | 1 | 4 |
| [Ortenberg-Ohlsbach](autres-communes/ortenberg-ohlsbach-ortenberg-ohlsbach.md) | 0 | 0 |
| [Ottange](autres-communes/ottange.md) | 0 | 1 |
| [Ottersweier](autres-communes/ottersweier.md) | 1 | 4 |
| [Ottrot](autres-communes/ottrot.md) | 1 | 3 |
| [Owen](autres-communes/owen.md) | 0 | 1 |
| [Pfaffenhoffen](autres-communes/pfaffenhoffen.md) | 0 | 2 |
| [Pfeffingen](autres-communes/pfeffingen.md) | 0 | 5 |
| [Pfuhlgriesheim](autres-communes/pfuhlgriesheim.md) | 0 | 1 |
| [Phlin](autres-communes/phlin.md) | 0 | 1 |
| [Pierrefite](autres-communes/pierrefite.md) | 0 | 1 |
| [Pillon](autres-communes/pillon.md) | 0 | 1 |
| [Pont-les-Bonfays](autres-communes/pont-les-bonfays.md) | 0 | 1 |
| [Pratteln](autres-communes/pratteln.md) | 1 | 10 |
| [Quincy-Landzecourt](autres-communes/quincy-landzecourt.md) | 0 | 1 |
| [Recicourt](autres-communes/recicourt.md) | 0 | 1 |
| [Reinach](autres-communes/reinach.md) | 0 | 9 |
| [Reinach BL](autres-communes/reinach-bl.md) | 0 | 9 |
| [REININGUE](autres-communes/reiningue.md) | 0 | 0 |
| [Renchen](autres-communes/renchen.md) | 0 | 7 |
| [Reusten](autres-communes/reusten.md) | 0 | 1 |
| [Reutlingen](autres-communes/reutlingen.md) | 0 | 1 |
| [Rheinau](autres-communes/rheinau.md) | 0 | 44 |
| [Rheinhausen](autres-communes/rheinhausen.md) | 0 | 5 |
| [Rheinmünster](autres-communes/rheinmunster.md) | 1 | 5 |
| [Riedböhringen](autres-communes/riedbohringen.md) | 0 | 1 |
| [Riedwhir](autres-communes/riedwhir.md) | 0 | 1 |
| [Riegel](autres-communes/riegel.md) | 1 | 13 |
| [Riegel am Kaiserstuhl](autres-communes/riegel-am-kaiserstuhl.md) | 0 | 1 |
| [Riehen](autres-communes/riehen.md) | 0 | 5 |
| [Riesbürg-Goldburghausen](autres-communes/riesburg-goldburghausen.md) | 0 | 1 |
| [Rimling](autres-communes/rimling.md) | 0 | 1 |
| [Ringsheim](autres-communes/ringsheim.md) | 0 | 6 |
| [Robert-Espagne](autres-communes/robert-espagne.md) | 0 | 1 |
| [Rorschwhir](autres-communes/rorschwhir.md) | 0 | 1 |
| [Röschenz](autres-communes/roschenz.md) | 0 | 1 |
| [Rothenfluh](autres-communes/rothenfluh.md) | 0 | 1 |
| [Rottenburg](autres-communes/rottenburg.md) | 0 | 1 |
| [Roussy-Le-Village](autres-communes/roussy-le-village.md) | 0 | 1 |
| [Rouvrois-Sur-Meuse](autres-communes/rouvrois-sur-meuse.md) | 0 | 1 |
| [Rupt-En-Woevre](autres-communes/rupt-en-woevre.md) | 0 | 1 |
| [Rust](autres-communes/rust.md) | 0 | 8 |
| [Rustroff](autres-communes/rustroff.md) | 0 | 1 |
| [Sachsenheim-Ludwigsburg](autres-communes/sachsenheim-ludwigsburg.md) | 0 | 1 |
| [Sailly-Achatel](autres-communes/sailly-achatel.md) | 0 | 1 |
| [Saint-Avold](autres-communes/saint-avold.md) | 0 | 1 |
| [Saint-Croix-en-Plaine](autres-communes/saint-croix-en-plaine.md) | 0 | 4 |
| [Saint-Hilaire-En-Woevre](autres-communes/saint-hilaire-en-woevre.md) | 0 | 1 |
| [Saint-Julien-Sous-Les-Côtes](autres-communes/saint-julien-sous-les-cotes.md) | 0 | 1 |
| [Saint-Louis-la-Chaussée](autres-communes/saint-louis-la-chaussee.md) | 1 | 3 |
| [Saint-Ouen -Les Parey](autres-communes/saint-ouen-les-parey.md) | 0 | 1 |
| [Samogneux](autres-communes/samogneux.md) | 0 | 1 |
| [Sarraltroff](autres-communes/sarraltroff.md) | 0 | 1 |
| [Sarreinsming](autres-communes/sarreinsming.md) | 0 | 1 |
| [Sasbach](autres-communes/sasbach.md) | 1 | 3 |
| [Saulvaux](autres-communes/saulvaux.md) | 0 | 2 |
| [Sauville](autres-communes/sauville.md) | 0 | 1 |
| [Schalbach](autres-communes/schalbach.md) | 0 | 1 |
| [Schalckendorf/Obermodern](autres-communes/schalckendorf-obermodern.md) | 0 | 1 |
| [Schlackendorf](autres-communes/schlackendorf.md) | 0 | 1 |
| [Schliegen-Mauchen](autres-communes/schliegen-mauchen.md) | 0 | 1 |
| [Schönenbuch](autres-communes/schonenbuch.md) | 0 | 1 |
| [Schuttertal](autres-communes/schuttertal.md) | 0 | 2 |
| [Schutterwald](autres-communes/schutterwald.md) | 0 | 4 |
| [Schwäbisch Hall](autres-communes/schwabisch-hall.md) | 0 | 1 |
| [Schwanau](autres-communes/schwanau.md) | 0 | 22 |
| [Schweighouse-sur-Moder](autres-communes/schweighouse-sur-moder.md) | 0 | 0 |
| [Schwindratzhei m](autres-communes/schwindratzhei-m.md) | 0 | 1 |
| [Singen](autres-communes/singen.md) | 0 | 1 |
| [Sinsheim-Hügelsheim](autres-communes/sinsheim-hugelsheim.md) | 0 | 2 |
| [Sinzheim](autres-communes/sinzheim.md) | 0 | 20 |
| [Sissach](autres-communes/sissach.md) | 1 | 15 |
| [Site](autres-communes/site.md) | 0 | 1 |
| [Söllingen-Rheinmünster](autres-communes/sollingen-rheinmunster.md) | 0 | 3 |
| [Sommelone](autres-communes/sommelone.md) | 0 | 1 |
| [Soultz](autres-communes/soultz.md) | 0 | 1 |
| [Soulz](autres-communes/soulz.md) | 0 | 1 |
| [Spaichingen](autres-communes/spaichingen.md) | 0 | 1 |
| [St. Peter](autres-communes/st-peter.md) | 0 | 1 |
| [Stainville](autres-communes/stainville.md) | 0 | 1 |
| [Steinach](autres-communes/steinach.md) | 0 | 3 |
| [Stuttgart-Feuerbach](autres-communes/stuttgart-feuerbach.md) | 1 | 2 |
| [Stuttgart-Mühlhausen](autres-communes/stuttgart-muhlhausen.md) | 0 | 1 |
| [Stuttgart-Stammheim](autres-communes/stuttgart-stammheim.md) | 0 | 1 |
| [Stutzheim](autres-communes/stutzheim.md) | 0 | 1 |
| [Tailfingen](autres-communes/tailfingen.md) | 0 | 1 |
| [Tecknau](autres-communes/tecknau.md) | 0 | 1 |
| [Teningen](autres-communes/teningen.md) | 4 | 24 |
| [Teterchen](autres-communes/teterchen.md) | 0 | 1 |
| [Thal](autres-communes/thal.md) | 0 | 1 |
| [Therwil](autres-communes/therwil.md) | 0 | 3 |
| [Thürnen](autres-communes/thurnen.md) | 0 | 2 |
| [Tilly-Sur-Meuse](autres-communes/tilly-sur-meuse.md) | 0 | 1 |
| [Tomblaine](autres-communes/tomblaine.md) | 0 | 1 |
| [Troyon](autres-communes/troyon.md) | 0 | 2 |
| [Tübingen](autres-communes/tubingen.md) | 0 | 1 |
| [Turkheim](autres-communes/turkheim.md) | 0 | 4 |
| [Ugny-Sur-Meuse](autres-communes/ugny-sur-meuse.md) | 0 | 1 |
| [Umkirch](autres-communes/umkirch.md) | 0 | 1 |
| [Urspring](autres-communes/urspring.md) | 0 | 1 |
| [Vandieres](autres-communes/vandieres.md) | 1 | 3 |
| [Vaucouleurs](autres-communes/vaucouleurs.md) | 0 | 3 |
| [Veckersviller](autres-communes/veckersviller.md) | 0 | 2 |
| [Vellberg](autres-communes/vellberg.md) | 0 | 1 |
| [Verrenberg](autres-communes/verrenberg.md) | 0 | 1 |
| [Villers-Les-Nancy](autres-communes/villers-les-nancy.md) | 0 | 2 |
| [Villers-Sous-Pareid](autres-communes/villers-sous-pareid.md) | 0 | 1 |
| [Villey-Saint-Etienne](autres-communes/villey-saint-etienne.md) | 0 | 3 |
| [Villiers-Le-Sec](autres-communes/villiers-le-sec.md) | 0 | 1 |
| [Villingen-Schwenningen](autres-communes/villingen-schwenningen.md) | 0 | 1 |
| [Vittel](autres-communes/vittel.md) | 0 | 1 |
| [Vogstburg-Niederrotweil](autres-communes/vogstburg-niederrotweil.md) | 0 | 1 |
| [Vogtsburg-Burkheim](autres-communes/vogtsburg-burkheim.md) | 0 | 1 |
| [Waldenburg](autres-communes/waldenburg.md) | 0 | 3 |
| [Waldkirch](autres-communes/waldkirch.md) | 0 | 2 |
| [Wasseralfingen](autres-communes/wasseralfingen.md) | 0 | 1 |
| [Weil der Stadt](autres-communes/weil-der-stadt.md) | 0 | 1 |
| [Weilheim](autres-communes/weilheim.md) | 0 | 1 |
| [Wenslingen](autres-communes/wenslingen.md) | 0 | 3 |
| [Widensohlen](autres-communes/widensohlen.md) | 1 | 2 |
| [Willstätt](autres-communes/willstatt.md) | 0 | 22 |
| [Windschlaeg](autres-communes/windschlaeg.md) | 0 | 1 |
| [Wittlingen](autres-communes/wittlingen.md) | 0 | 1 |
| [Woimbey](autres-communes/woimbey.md) | 0 | 1 |
| [Woippy](autres-communes/woippy.md) | 1 | 3 |
| [Wolfach](autres-communes/wolfach.md) | 0 | 1 |
| [Wurmlingen](autres-communes/wurmlingen.md) | 0 | 1 |
| [Würtingen](autres-communes/wurtingen.md) | 0 | 1 |
| [Würtingen-Bleichstetten](autres-communes/wurtingen-bleichstetten.md) | 0 | 1 |
| [Wyhl am Kaiserstuhl](autres-communes/wyhl-am-kaiserstuhl.md) | 0 | 3 |
| [Xouaxange](autres-communes/xouaxange.md) | 0 | 1 |
| [Xouaxanges](autres-communes/xouaxanges.md) | 0 | 2 |
| [Zeglingen](autres-communes/zeglingen.md) | 0 | 1 |
| [Zunzgen](autres-communes/zunzgen.md) | 0 | 1 |
| [Zwiefalten-Upflamör](autres-communes/zwiefalten-upflamor.md) | 0 | 1 |
| [Zwingen](autres-communes/zwingen.md) | 0 | 1 |

</details>
