---
name: ecrans
description: Les écrans et l'interface d'un jeu dessin2jeu — écran titre, game over (écran de mort), écran de victoire, pause, le titre du jeu, les icônes du score et des vies, le chrono, les messages à l'écran, et le jeu téléchargé à partager. Pour un jeune créateur, sans jargon. Suivre aussi le skill `jeu`.
---

# Les écrans

Suis la façon de parler et de travailler du skill `jeu`. Détails : `docs/JEU-JSON.md`, section « Les écrans ».

## Les trois grands écrans

```json
"ecrans": {
  "titre": { "texte": "La fée et les zèbres", "sousTitre": "Ramasse les bananes !", "image": "/out/…/sprite_01.png", "couleur": "#ffd43b", "fond": "#1b1530" },
  "perdu": { "texte": "Oh non…", "sousTitre": "Les zèbres ont gagné cette fois", "image": "…" },
  "gagne": { "texte": "🏆 Bravo !", "sousTitre": "…", "image": "…" }
}
```

- **Écran titre** : le nom du jeu en grand, une phrase qui dit le but, et souvent le héros (`image`). Fais-lui choisir le titre et la phrase : ce sont ses mots, ne les corrige pas (sauf s'il te le demande).
- **Game over** (`perdu`) : un texte, une phrase, et un dessin (le méchant qui rigole, le héros K.O.…). Propose d'enregistrer un cri pour `sons.perdu` (skill `sons`).
- **Victoire** (`gagne`) : pareil, avec des confettis automatiques.
- `couleur` = couleur du grand texte, `fond` = couleur derrière (`rgba(…, .8)` pour voir le jeu en transparence).
- `"pause": false` empêche la pause (sinon P ou Échap).

`titre: null` = pas d'écran titre dans l'éditeur (le jeu téléchargé en a toujours un).

## Le reste de l'interface

| Il dit | Changement |
|---|---|
| « des bananes au lieu des étoiles pour le score » | `hud.score: "🍌"` |
| « des cœurs verts » | `hud.vies: "💚"` |
| « un chrono » | `reglages.chrono: 60` (secondes ; à zéro : perdu, sauf règle `chrono-fini`) |
| « un message quand… » | effet `texte:Ton message` dans une règle |
| « le nom du niveau » | `nom` du niveau (affiché au début) |

## Partager le jeu

Le bouton 💾 « Télécharger » (éditeur ou page Jouer) crée **un seul fichier** qui marche sans internet, avec ses dessins et ses sons dedans. Pour le donner à quelqu'un : avec un adulte.

## Vérifier

`node tools/scratch-check/verifier.js <nom>` → regarde `1-titre.png` (écran titre) et `3-fin.png` (souvent l'écran de fin, quand le robot a perdu ou gagné). Le texte doit tenir sur l'écran : un titre de plus de ~30 lettres devient petit, propose plus court ou un sous-titre.
