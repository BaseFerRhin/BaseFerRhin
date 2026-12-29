## ADDED Requirements

### Requirement: Extraction des communes
Le programme SHALL détecter chaque commune à partir de son titre `NNN - Nom (S ha ; alt. …)` et produire un enregistrement avec numéro, nom, superficie, altitude, texte d'introduction et pages.

#### Scenario: Première commune
- **WHEN** le PDF est traité
- **THEN** la commune `001 - Achenheim` (603 ha, alt. 145 à 190 m) est produite avec son introduction (« La commune est située dans la plaine… », mention de 735)

#### Scenario: Commune sans découverte
- **WHEN** la commune `003 - Albé` ne contient que « Aucune découverte archéologique… »
- **THEN** elle est produite avec zéro site

### Requirement: Extraction des sites
Le programme SHALL produire un enregistrement par site (`N* (NNN)` ou `(NNN)`) avec texte complet dé-césuré, y compris lorsqu'il traverse colonnes ou pages, dans l'ordre de lecture deux colonnes, sans en-têtes ni pieds de page.

#### Scenario: Sites d'Achenheim
- **WHEN** la commune 001 est traitée
- **THEN** les sites 1* (001) à 10* (019) ressortent avec leur lieu-dit, texte et références bibliographiques, et le site 5* (005) continue sur la page suivante

### Requirement: Extraction des images et légendes
Le programme SHALL extraire les images JPEG embarquées sans perte, les enregistrer sous `images/` et lier chaque légende `Fig. NN - …` à l'image, à la commune et, si citée, au site.

#### Scenario: Fibules d'Achenheim
- **WHEN** la page 155 est traitée
- **THEN** l'image de la fig. 28 est écrite avec sa légende « Achenheim : Auswarts der Linde et Todtenallee… » et rattachée à Achenheim

### Requirement: Normalisation archéologique
Chaque site SHALL porter période, type normalisé (OPPIDUM, HABITAT, NECROPOLE, DEPOT, SANCTUAIRE, INDETERMINE), niveau de confiance (HIGH, MEDIUM, LOW) et source (fichier, page). Aucune coordonnée ne SHALL être inventée.

#### Scenario: Site hallstattien
- **WHEN** un site mentionne « Hallstatt D » et des fosses d'habitat
- **THEN** période = Hallstatt, type = HABITAT, confiance ≥ MEDIUM

### Requirement: Rapport de qualité
Le programme SHALL écrire un rapport listant les totaux et anomalies (numérotation non consécutive, titres introuvables).

#### Scenario: Run complet
- **WHEN** l'extraction se termine
- **THEN** `report.json` contient nombre de communes, sites, images et anomalies
