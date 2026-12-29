# Autocritique de l'extraction du CAG 67/1

Le PDF n'était pas accessible pendant ce travail. L'extracteur a donc été rejoué sur `lines.jsonl`, les lignes brutes lues dans le PDF par la V1. Contrôle préalable : le programme d'origine, rejoué ainsi, redonne les 1 758 mêmes identifiants, et 1 757 textes identiques au caractère près. Les corrections ci-dessous sont donc mesurées sur toutes les notices.

Ce que cela ne vérifie pas : la lecture du PDF elle-même (mots coupés, colonnes mal ordonnées, images).

## 1. Ce qui était faux

| Défaut | Mesure | État |
|---|---|---|
| « village » était lu comme « villa », donc romain | 100 notices sur 843 classées romaines à tort, dont 46 sans autre période | corrigé |
| Même cause pour le type : « village » donnait « habitat » | 62 notices sur 441 | corrigé |
| « dépôt de la S.R.A. », « dépôts organiques » pris pour des dépôts archéologiques | 60 notices « dépôt », 24 après correction | corrigé |
| Numéros de page restés dans le texte (« en bronze, 163 deux fragments ») | 342 notices | corrigé |
| Numéros officiels multiples en tête, `(001, 002)`, ignorés | 24 notices sans numéro alors qu'il est imprimé | corrigé |
| Plusieurs lieux numérotés dans une notice, confondus | 58 lieux dans 37 notices | corrigé : champ `parts` |
| « protohistorique » compté comme « âge du Fer » | 39 notices n'ont que ce mot | corrigé : statut à part |
| Notices que l'inventaire national range à l'âge du Fer, écartées sans trace | 67 sur les 154 reliées par leur numéro | corrigé en partie, voir § 2 |

Les identifiants des notices n'ont pas changé.

## 2. L'erreur de fond : une notice sans date n'est pas une notice hors sujet

La V1 répondait oui ou non à « âge du Fer ? » selon les mots de la notice. Un tumulus signalé sans datation, un enclos vu d'avion « d'époque indéterminée » sortaient donc du corpus. L'inventaire national les range pourtant en « âge du bronze – âge du fer ».

Le statut a maintenant quatre valeurs :

| Statut | Sens | Notices |
|---|---|---|
| `LU` | Hallstatt, La Tène ou « âge du Fer » est écrit | 274 |
| `PROTOHISTOIRE` | seul « protohistorique » est écrit | 39 |
| `POSSIBLE` | vestige non daté d'un genre souvent protohistorique, ou monnaie gauloise | 260 |
| `NON` | aucun indice | 1 185 |

Sur les 154 notices portant un numéro que l'inventaire national classe à l'âge du Fer, 87 étaient reconnues par la V1. Avec la V2, 141 ont un statut autre que `NON`. Les 13 restantes sont à lire.

`POSSIBLE` est une liste de travail, pas une datation.

## 3. Relecture d'un échantillon

L'assistant IA a relu le début (520 caractères) de 44 notices tirées au sort. **Ce n'est pas une validation d'archéologue**, et l'échantillon est petit.

| Statut | Relues | Statut justifié | Exemples d'erreur |
|---|---|---|---|
| `LU` | 12 | 11 | 67-485-008 : voie romaine, les fosses de La Tène sont celles du site voisin |
| `PROTOHISTOIRE` | 6 | 5 | 67-021-008 : l'auteur cite l'hypothèse pour la rejeter |
| `POSSIBLE` | 12 | 7 | 67-302-003 : « empereurs gaulois » ; 67-542-002 : stèle de Mercure |
| `NON` | 14 | 14 | |

Cette lecture a fait resserrer la règle sur « gaulois » et « celtique » : 17 notices retenues par ce motif au lieu de 48. Trois des cinq erreurs `POSSIBLE` ont ainsi disparu. Le taux n'a pas été remesuré sur un nouveau tirage.

## 4. Ce qui reste faux ou inconnu

- **Négation et citation.** « Interprété à tort comme celtique » et « à proximité du site de La Tène » comptent encore comme des indices.
- **Siècles non convertis.** « VIIIe-Xe siècle », « antoniniens » ou « sigillée » ne donnent aucune période.
- **Un seul type par notice.** Une notice avec habitat et tombes reçoit le premier type de la liste. 684 notices restent `INDETERMINE`.
- **Lieux non numérotés.** « Au lieu-dit X… Au lieu-dit Y… » dans une même notice n'est pas découpé.
- **Notices longues** (Brumath, Saverne, Strasbourg) : le plan interne a), b), 1., 2. n'est pas exploité.
- **Lecture du PDF** : quelques mots coupés (« ex iste »), tableaux mêlés au texte (67-067-005), 230 légendes sans image.
- **Test sur le PDF** : `achenheim_albe_fig28` se termine sans rien vérifier quand le PDF est absent. Il est donc vert ici sans avoir contrôlé quoi que ce soit.

## 5. Deux corrections aux documents antérieurs

- Le numéro de commune du CAG **est** le code INSEE. Sur les 554 communes dont le code existe encore, 551 portent le même nom et les 3 autres ont changé de nom. Les notes de travail doutaient de cette égalité et conseillaient de comparer les noms, ce qui laisse 57 communes sans correspondance dans la liste actuelle.
- Le numéro `(NNN)` d'une notice **est** le numéro de l'entité dans l'inventaire national. L'archéologue l'avait indiqué ; la V1 ne s'en servait pas.
