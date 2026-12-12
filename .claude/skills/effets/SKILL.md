---
name: effets
description: Les effets spéciaux et le style d'un jeu dessin2jeu — particules (étincelles, explosions, fumée, confettis, cœurs), météo (neige, pluie, feuilles, lucioles, bulles, étoiles), écran qui tremble, flash, ralenti, et le mode pixel art (rétro). Aussi les règles « quand … alors … » qui les déclenchent. Pour un jeune créateur, sans jargon. Suivre aussi le skill `jeu`.
---

# Les effets spéciaux

Suis la façon de parler et de travailler du skill `jeu`. Détails : `docs/JEU-JSON.md`, sections « Les règles », « Effets et ambiance », « Le style ».

## Les effets passent par des règles

Une règle = **quand** quelque chose arrive → **alors** des effets. Formule-la avec ses mots avant de l'écrire (« Quand tu bats un ennemi, il explose et tu gagnes 2 points, c'est ça ? »).

```json
{ "si": "ennemi-vaincu", "alors": ["explosion", "tremble", "point+2"] }
{ "si": "touche-objet", "alors": ["point+1", "etincelles", "son", "disparait"] }
{ "si": "score", "n": 30, "alors": ["ralenti", "flash", "texte:Mode turbo !", "accelere"] }
```

| Effet | Ça fait |
|---|---|
| `etincelles`, `explosion`, `fumee`, `confettis`, `coeurs` | des particules là où ça se passe |
| `tremble` | l'écran tremble |
| `flash` | éclair blanc |
| `ralenti` | ralenti 1,6 s (génial avant un boss ou pour un coup final) |
| `invincible` | 5 s d'invincibilité, le héros clignote |
| `grandit`, `retrecit`, `accelere` | le héros change |

Liste complète des conditions et effets : dans la doc. Attention à ne pas tout mettre partout : un effet fort (tremble, flash, ralenti) marque mieux s'il est rare.

## L'ambiance

- `effets.ambiance` : `neige`, `pluie`, `feuilles`, `lucioles`, `bulles`, `etoiles` (ou `aucune`). Propose selon le décor : la nuit → lucioles ou étoiles, sous l'eau → bulles.
- `effets.poussiere` : petit nuage quand on saute et atterrit (activé par défaut).

## Le pixel art

`style.mode: "pixel"` transforme tout le jeu en jeu rétro, ses dessins aussi :
- `px` : taille des gros pixels (4 = fin, 10 = très gros) ;
- `palette` : `"dessin"` (garde ses couleurs), `"console"` (16 couleurs de vieille console), `"gameboy"` (4 verts) ;
- `contour` : un trait noir autour des persos.

Fais-lui comparer : change, demande-lui de regarder, propose de revenir en arrière si ça ne lui plaît pas (`"mode": "dessin"`).

## Vérifier

`node tools/scratch-check/verifier.js <nom>` signale une règle mal écrite (« condition inconnue », « effet inconnu »). Les particules se voient rarement sur les captures : demande-lui de tester.
