# Stratégie de dédoublonnage et de validation

## 1. Les sources

5 124 lignes lues dans 12 fichiers bruts donnent 4 115 enregistrements. Le CAG en donne 1 816 : 1 758 notices et 58 lieux numérotés à l'intérieur des notices.

| Source | Lignes | Enregistrements | N° officiel | Point précis |
|---|---|---|---|---|
| Patriarche âge du Fer | 836 | 836 | oui | non |
| ea_fr | 42 | 33 | oui | oui |
| Alsace-Bâle AF | 1 083 | 1 083 | non | 921 |
| BdD Proto Alsace | 1 127 | 909 | parfois | non |
| Nécropoles BF IIIb – Ha D3 | 339 | 278 | non | 243 |
| Mobilier des sépultures | 310 | 32 | non | 21 |
| BDD funéraire AFEAF 2024 | 400 | 20 | non | non |
| Inhumations en silos | 81 | 46 | non | 37 |
| Habitats et tombes riches | 107 | 91 | non | non |
| AFEAF 2026 | 27 | 27 | non | non |
| ADAB 2011 (Bade) | 656 | 655 | non | 122 |
| Loup-Bernard (Bade-Wurtemberg) | 116 | 105 | non | non |

Les tables à la tombe, à l'individu, à l'occupation ou à l'étape sont d'abord ramenées au lieu. Les trois fichiers `cag_68_*.doc` (Haut-Rhin) ne sont pas traités.

## 2. Les preuves, dans l'ordre

1. **Numéro officiel** : `67` + commune + `(NNN)`. C'est la seule clé qui identifie une entité et non un nom.
2. **Commune** : code INSEE du chef-lieu actuel, donc Altenstadt et Wissembourg se rencontrent.
3. **Lieu-dit** : graphies ramenées à une forme commune (Schlützenmatt = Schluetzenmatt), une faute tolérée par mot. Ne comptent pas : les noms de communes, les mots présents dans plus de 12 communes, les lieux seulement cités dans la notice.
4. **Distance**, entre deux points précis seulement : moins de 150 m rapproche, plus de 300 m sépare.
5. **Période** : deux phases sans recouvrement ne fusionnent pas.

Un nom porté par quatre entités d'une même source dans une commune (Koenigsbruck, Maegstub) désigne un massif : il ne suffit plus.

## 3. Les verdicts

| Verdict | Condition | Paires | Suite |
|---|---|---|---|
| `IDENTIQUE` | même numéro, rien contre | 255 | fusion proposée |
| `PROBABLE` | même lieu-dit, rien contre | 1 611 | fusion proposée |
| `A_ARBITRER` | preuves contraires ou incomplètes | 467 | question à l'archéologue |
| `MEME_LIEU` | même lieu, autre numéro, autre phase ou autre groupe | 1 130 | relier sans fusionner |

Les liens sont pris du plus fort au plus faible. Une fusion est refusée si elle réunit deux numéros officiels, deux notices du CAG sans numéro commun, ou deux points à plus de 300 m. 246 liens ont été refusés ainsi ; ils sont listés dans `summary.json`.

Résultat : **710 regroupements** de 1 857 enregistrements, dont 238 contiennent une notice du CAG. Le plus grand compte 10 fiches. De 5 931 enregistrements on passerait à 4 784 entités.

Pour les 313 notices de l'âge du Fer (`LU` ou `PROTOHISTOIRE`) : 173 ont au moins un équivalent proposé, 16 sont à arbitrer, 8 partagent seulement un lieu, 116 n'ont rien en face.

## 4. Ce que vaut la méthode

Les numéros officiels servent d'étalon : on les cache au programme, il juge sur le lieu, la distance et la période, puis on compare.

| Sources | Justes | Autre numéro | Manqués | Précision | Rappel |
|---|---|---|---|---|---|
| CAG × Patriarche | 82 | 57 | 77 | 59 % | 52 % |
| CAG × Proto Alsace | 26 | 13 | 13 | 67 % | 67 % |
| Patriarche × Proto Alsace | 31 | 18 | 13 | 63 % | 70 % |
| Patriarche × ea_fr | 29 | 1 | 3 | 97 % | 91 % |
| Total (avec deux croisements de 3 paires ou moins) | 170 | 91 | 106 | 65 % | 62 % |

Comment lire ce tableau :

- **C'est le cas difficile.** Quand le numéro est connu, il est utilisé, et ces erreurs n'ont pas lieu.
- **La précision est probablement sous-estimée.** Beaucoup de ces « erreurs » sont le même lieu-dit sous deux numéros d'opération (Niedernai Foegel, 0005 et 0024). Seul un archéologue peut dire si c'est un site ou deux.
- **Les règles ont été mises au point en regardant ces données.** Il n'y a pas de jeu de test indépendant : le lot de contrôle du § 5 en tiendra lieu.
- **Repère V1** : 40 « doublons probables » sur 98 comparables portaient le même numéro (41 %), et 40 des 136 liens officiels étaient classés doublons (29 %). Les périmètres diffèrent un peu.

**Alsace-Bâle et Proto Alsace ne sont pas indépendantes.** 334 de leurs 514 paires probables ont un libellé identique, ce qui indique une copie ou une source commune. Leur accord ne vaut pas confirmation.

## 5. La validation

Ouvrir `data/dedup/validation.html` dans un navigateur, sans installation ni connexion. Chaque question montre les deux fiches côte à côte, texte du CAG compris.

| Lot | Paires | But |
|---|---|---|
| 1. Contrôle | 120 | tirage au sort parmi les fusions proposées ; donne le taux d'erreur réel |
| 2. Même numéro, lieux différents | 26 | erreur de saisie ou notice mal découpée |
| 3. CAG et fichiers | 142 | trancher |
| 4. Fichiers entre eux | 299 | trancher |

**Commencer par le lot 1.** Il ne montre pas les motifs du programme, pour ne pas influencer la réponse. Il compte 40 paires `IDENTIQUE`, 40 `PROBABLE` avec le CAG et 40 `PROBABLE` entre fichiers. Le taux calculé pour `PROBABLE` mélange donc à parts égales deux groupes de tailles différentes (284 et 1 327 paires).

Seuils proposés, à discuter avec l'archéologue :

- au moins 38 paires justes sur 40 : la catégorie est acceptée, avec son taux d'erreur publié ;
- entre 32 et 37 : on corrige la règle fautive, puis on tire un nouveau lot ;
- en dessous : la catégorie entière passe en relecture.

Ensuite, enregistrer `decisions.csv`, le placer dans `data/dedup/` et relancer `cag-dedup`. Une décision humaine l'emporte sur toutes les règles.

**À ce jour, aucune paire n'a été validée par un archéologue.**
