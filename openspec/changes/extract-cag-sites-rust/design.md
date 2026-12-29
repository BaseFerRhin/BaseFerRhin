## Context

Le PDF a une couche texte (InDesign, non scanné) en deux colonnes, polices à coupures de mots (« ter-/rasse »). Page 154 = début (commune 001 Achenheim) ; la p. 155 contient la fig. 28 (JPEG gris 735×581). Titres de commune en gras sans-serif plus grands ; sites numérotés `N* (NNN)` ou `(NNN)` ; entêtes de page « CAG 67/1 / Communes 002 à 006 ».

## Goals / Non-Goals

**Goals:** extraire tous les sites de toutes les communes, texte fidèle + images + légendes, ordre de lecture correct, sortie normalisée et traçable (page).
**Non-Goals:** OCR, géocodage précis (centroïde commune ultérieur), interface, filtrage âge du Fer (fait en aval).

## Decisions

- **Mise en œuvre retenue** : `pdftotext -bbox-layout` et `pdfimages` (poppler) pilotés par le binaire Rust, sans dépendance pdfium. Identifiant de site = rang dans la commune (`67-NNN-RRR`) ; `N*` et `(NNN)` conservés comme champs séparés car non séquentiels.
- **Extraction texte avec coordonnées (option initiale écartée)** via `pdfium-render` (fournit caractères + bbox + taille/gras) plutôt que `pdftotext` : permet colonnes et détection des titres. Alternative `lopdf` : trop bas niveau pour le texte. Repli : `pdftotext -bbox-layout`.
- **Colonnes** : séparation par x médian de la page (≈ 50 % largeur) ; lecture colonne gauche puis droite ; les pages à légende/figure restent traitées par blocs.
- **Titres de commune** : regex `^(\d{3}) - (.+?) \((\d+) ha ?; ?alt\.? (.+?)\)` sur lignes à police plus grande ; ID stable `67-NNN`.
- **Sites** : début de paragraphe `^(\d+\*\s*)?\((\d{3})\)`; le paragraphe se prolonge sur les colonnes/pages suivantes jusqu'au prochain marqueur ou titre. ID : `67-NNN-SSS`. Dé-césure des mots (`-\n`) en fin de ligne.
- **Images** : extraction des XObject JPEG (DCTDecode) sans ré-encodage, nommées `pPPP_iK.jpg` ; légende `Fig. NN - …` rattachée par proximité verticale ; fig. liée au site de la même page dont le texte cite « fig. NN », sinon à la commune.
- **Normalisation** : mots-clés FR/DE → type de site, période (Hallstatt C/D, La Tène, gallo-romain, etc.) ; confiance MEDIUM par défaut, HIGH si période et type explicites, LOW sinon. Pas de coordonnées inventées.
- **Sorties JSONL** (streaming, reprise possible) + `report.json` (compte par commune, anomalies : numéros de site non consécutifs, commune sans titre).

## Risks / Trade-offs

- [Titres mal détectés selon police] → seuil de taille configurable + test sur communes 001–006.
- [Légende coupée/figure sur page suivante] → rattachement par page, marqué LOW si ambigu.
- [pdfium binaire à installer] → script de téléchargement, repli `pdftotext`.
- [Sites à cheval sur 2 pages] → machine à états conservée entre pages.

## Open Questions

- Plage de pages à traiter (154–660 ?) : par défaut détection automatique par titres.
- Garder le texte brut non dé-césuré en plus ?
