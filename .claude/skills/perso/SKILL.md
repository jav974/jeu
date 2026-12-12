---
name: perso
description: Ajouter ou changer un personnage du jeu dessin2jeu — le héros, les objets à attraper, les ennemis, le boss — avec ses dessins, leur taille, leur vitesse, leur façon de bouger, et leurs animations (marche, attaque, saut, touché). Pour un jeune créateur, sans jargon. Suivre aussi le skill `jeu` (façon de parler, vérification).
---

# Les persos

Suis la façon de parler et de travailler du skill `jeu` (une question à la fois, vérifier avec `node tools/scratch-check/verifier.js <nom>`, montrer le résultat). Détails des clés : `docs/JEU-JSON.md`, section « Les personnages ».

## D'abord, regarder les dessins

Avant de proposer un dessin, **regarde-le** (outil Read sur le PNG) pour savoir ce qu'il représente. Dessins disponibles : `out/manifest.js` et `mes-jeux/<nom>/images/`. Propose 2–3 dessins qui collent à son idée, en les décrivant (« la fée avec la couronne », « le gros oiseau bleu »).

## Ce qu'il dit → ce que tu changes

| Il dit | Dans `jeu.json` |
|---|---|
| « mon héros c'est … » | `heros: ["…"]` |
| « il marche en bougeant les jambes » (plusieurs dessins) | `heros: [img1, img2, …]` (s'enchaînent quand il bouge) |
| « quand il frappe / saute / a mal, il fait cette tête » | `animations.attaque` / `.saut` / `.touche` |
| « plus grand / plus petit » | `reglages.tailleHeros` / `tailleObjets` / `tailleEnnemis` (en % de l'écran), ou `taille` sur un ennemi |
| « plus rapide » | `reglages.vitesse` (héros) / `vitesseEnnemis`, ou `vitesse` sur un ennemi |
| « un ennemi qui vole / qui me suit / qui fonce / qui saute / qui fuit / qui garde » | `comportement` sur l'ennemi (tableau dans la doc) |
| « un ennemi plus costaud » | `pv` sur l'ennemi |
| « un ennemi qui lance des trucs » | `tir: true` (ou secondes entre deux tirs) |
| « un boss » | `boss: { image, nom, pv, taille, comportement, tir, musique }` — voir plus bas |
| « des pièces / des fruits à ramasser » | `objets` + une règle `touche-objet` |
| « le décor / le fond » | `decor` (souvent `out/<photo>/decor.png`), ou `decor` d'un niveau |

Un ennemi s'écrit soit comme une image (`"…/sprite_01.png"`), soit comme un objet quand il a des réglages à lui :
```json
{ "image": "/out/bluecrownedmotmot/sprite_01.png", "nom": "Bleuet", "comportement": "vole", "pv": 2, "taille": 15 }
```

## Le boss

Un boss a besoin : d'une image, d'un nom (fais-le choisir, c'est le moment fun), de PV (8–20), d'une taille (30–45). Il arrive :
- placé sur la carte d'un niveau (`B`), ou
- par une règle : `{ "si": "score", "n": 20, "alors": ["boss", "tremble", "texte:Le boss arrive !"] }`.

Le battre fait gagner, sauf si une règle `boss-vaincu` dit autre chose. À mi-vie, il devient plus rapide et plus rouge. `musique: "boss"` change la musique quand il arrive.

## Retoucher un dessin

Pour retourner, recolorer, ajouter un contour, effacer un bout, faire des variantes de couleurs (trois ennemis de couleurs différentes avec un seul dessin) ou monter une animation image par image : envoie-le dans le **studio** : `http://127.0.0.1:8765/web/studio.html?jeu=<nom>&image=<adresse du dessin>`. Ce qu'il enregistre là va dans `mes-jeux/<nom>/images/`.

## Vérifier

Après le changement : `node tools/scratch-check/verifier.js <nom>`, puis regarde la capture `2-partie.png` : le perso a-t-il une taille raisonnable ? Un héros de plus de 40 % ou un objet de moins de 6 % sont rarement agréables : propose d'ajuster.
