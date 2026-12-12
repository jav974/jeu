---
name: niveau
description: Créer ou modifier les niveaux d'un jeu dessin2jeu — la carte (murs, plateformes, piques, eau, porte, départ, objets, ennemis, boss, cœurs), plusieurs niveaux qui s'enchaînent, le décor et la musique de chaque niveau. Pour un jeune créateur, sans jargon. Suivre aussi le skill `jeu`.
---

# Les niveaux

Suis la façon de parler et de travailler du skill `jeu`. Détails et légende : `docs/JEU-JSON.md`, section « Les niveaux ».

## Lui ou toi ?

- **Il veut dessiner lui-même** (souvent le plus fun) : envoie-le dans l'éditeur de niveaux `http://127.0.0.1:8765/web/niveaux.html?jeu=<nom>` : on peint les cases avec la souris, ▶ pour tester tout de suite.
- **Il décrit, tu construis** : « un niveau avec un grand trou et des piques, et le boss tout au bout ». Tu écris la carte, puis il teste et dit ce qu'il faut changer.

## Écrire une carte

- Une lettre = une case de 60 px. **Un écran = 16 × 9 cases.** Plus large = ça défile. Toutes les lignes ont la même longueur.
- Légende : `.` vide · `#` mur/sol · `=` plateforme fine · `^` piques · `~` eau · `P` porte · `H` départ (un seul) · `o` objet · `e` ennemi · `B` boss · `v` cœur.
- En vue de côté (`plateforme`) : un sol (`#`) sur la dernière ou les deux dernières lignes ; le saut monte d'environ 2–3 cases avec `saut: 5` (plus avec un saut plus fort) ; un trou de plus de 3 cases est très dur ; la porte `P` posée sur un sol ; le `H` posé juste au-dessus du sol.
- En vue de dessus (`attrape`) : des murs `#` tout autour, des couloirs d'au moins 2 cases de large, l'eau `~` est un mur.
- Un niveau qui n'est pas le dernier a besoin d'une porte `P`. Le dernier se gagne en passant sa porte, en battant le boss ou par une règle (score…).

Exemple d'un écran en vue de côté :
```
"................",
"................",
"......o.o.......",
".....=====....P.",
"...........e.###",
"H.....^^.....###",
"################",
"################",
"################"
```

## Le monde autour

- `nom` : affiché en grand au début du niveau (fais-le choisir).
- `decor` : un décor différent par niveau (`out/<photo>/decor.png`), sinon celui du jeu.
- `musique` : par exemple `"calme"` dans la forêt, `"boss"` pour le dernier niveau.
- `tuiles` : l'aspect des murs pour tout le jeu, avec un de ses dessins comme texture (`{"#": {"image": "…"}}`) ou des couleurs (`{"#": {"couleur": "#6b4f9a", "herbe": "#ff8fab"}}`).

## Vérifier

`node tools/scratch-check/verifier.js <nom> --niveau N` démarre directement au niveau N et fait des captures de chaque niveau (`niveau-N.png`) : **regarde-les**. Points à surveiller : le héros coincé (« n'a presque pas bougé »), une porte inaccessible, des ennemis enfermés dans un mur. Pour un niveau de plateforme, vérifie de tête que chaque saut est faisable (≤ 3 cases de haut, ≤ 4 de large avec `saut: 5`).
