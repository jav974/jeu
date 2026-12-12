---
name: sons
description: Les bruitages et la musique d'un jeu dessin2jeu — choisir un son pour chaque moment (attraper, se faire toucher, sauter, attaquer, gagner…), enregistrer sa voix, fabriquer un bruitage, choisir ou composer une musique, musique du boss ou d'un niveau. Pour un jeune créateur, sans jargon. Suivre aussi le skill `jeu`.
---

# Les sons et la musique

Suis la façon de parler et de travailler du skill `jeu`. Détails : `docs/JEU-JSON.md`, section « Sons et musique ».

## Lui ou toi ?

Le son, ça s'écoute : **envoie-le dans le labo des sons** `http://127.0.0.1:8765/web/sons.html?jeu=<nom>` pour écouter, choisir, enregistrer sa voix (🎙️) et composer. Toi, tu ne peux pas écouter : quand tu choisis un son pour lui, décris-le (« un petit “bling” aigu », « une grosse explosion ») et demande-lui de l'écouter dans le jeu.

## Les bruitages

`sons` associe un moment à un son :
```json
"sons": { "miam": "piece", "aie": "/mes-jeux/<nom>/sons/aie.webm", "saut": { "preset": "saut", "hauteur": 1.4 }, "tir": "magie" }
```
Moments : `miam` (attraper), `aie` (touché), `saut`, `attaque`, `tir`, `vaincu`, `boss`, `niveau`, `bonus`, `gagne`, `perdu`. Bruitages tout prêts : `piece`, `miam`, `saut`, `tir`, `boule`, `coup`, `explosion`, `degat`, `aie`, `vaincu`, `powerup`, `vie`, `gagne`, `perdu`, `boss`, `porte`, `bip`, `rebond`, `magie`, `clic`. `hauteur` > 1 = plus aigu, `duree` > 1 = plus long. `"aucun"` = silence.

Un son à un moment précis d'une règle : l'effet `son:explosion`.

Sa voix : il l'enregistre dans le labo ou l'éditeur (🎙️), le fichier arrive dans `mes-jeux/<nom>/sons/` et le labo le branche au bon moment. Les cris enregistrés, c'est souvent le plus drôle : propose-le.

## La musique

- Toute prête : `"musique": "aventure"` (aussi `calme`, `rapide`, `boss`, `mystere`, `fete`). Décris l'ambiance de chacune pour l'aider à choisir.
- Par niveau : `niveaux[i].musique` ; pour le boss : `boss.musique`.
- Composée : dans le labo (grille de notes, c'est le plus simple pour lui), ou à la main :
  ```json
  "musique": { "tempo": 140, "instrument": "carre",
               "melodie": "C5 - E5 G5 - E5 C5 - D5 - F5 A5 - F5 D5 -",
               "basse": "C3 - - - G2 - - - F2 - - - G2 - - -",
               "batterie": "k-h-s-h-k-h-s-h-" }
  ```
  Une note par pas, `-` = silence, `C5` do aigu, `A4` la, `F#4` fa dièse. Batterie : `k` grosse caisse, `s` caisse claire, `h` charleston. Pour qu'il chantonne son idée : demande-lui si ça monte ou descend, si c'est joyeux ou inquiétant, rapide ou lent, puis propose et fais-le écouter.

## Vérifier

`node tools/scratch-check/verifier.js <nom>` signale un fichier de son introuvable. Ensuite c'est lui qui écoute : demande-lui si ça lui plaît.
