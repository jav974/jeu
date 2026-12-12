# Les modules maison

Quand une idée ne rentre pas dans `jeu.json` (un double saut, une pièce qui attire les objets, un ennemi qui se divise en deux, un compteur de combo…), on l'écrit dans un **module** : un petit fichier JavaScript propre au jeu. Le moteur (`web/moteur/`) n'est jamais modifié pour un seul jeu.

```
mes-jeux/<nom>/modules/double-saut.js
```

et dans `jeu.json` :

```json
"modules": ["/mes-jeux/<nom>/modules/double-saut.js"]
```

Les pages relisent les modules à chaque changement de `jeu.json`. Un module modifié est rechargé à chaud : tout ce que l'ancienne version avait ajouté est retiré avant de charger la nouvelle. Le jeu téléchargé (💾) embarque les modules.

## Ce qu'un module peut ajouter

### Un effet (pour les règles)

```js
D2J.effet("pluie-de-pieces", "💰 une pluie d'objets", (game, autre) => {
  for (let i = 0; i < 5; i++) game.spawn("objets");
  game.preset("etoiles", game.hero.x, game.hero.y - game.hero.h);
});
```

S'utilise ensuite comme les autres : `{ "si": "score", "n": 15, "alors": ["pluie-de-pieces"] }`. `autre` est l'objet ou l'ennemi concerné par la règle, ou `null`.

### Une condition (pour les règles)

```js
D2J.condition("tout-en-haut", "le héros est tout en haut de l'écran", (game, regle) => game.hero.y < 120);
```

Elle est vérifiée à chaque image et la règle se déclenche quand elle **devient** vraie. `regle.n` est disponible si la règle en a un.

### Des crochets

```js
D2J.module({
  nom: "double-saut",
  update(game, dt) { … },   // à chaque image, pendant la partie (dt en secondes)
  draw(game, g) { … },      // dessine dans le monde (coordonnées du monde, la caméra est déjà appliquée)
  hud(game, g) { … },       // dessine par-dessus, en coordonnées de l'écran (960 × 540)
  event(game, nom, info) { … }, // ce qui arrive dans le jeu (liste plus bas)
});
```

En pixel art, `draw` dessine sur la petite toile pixelisée : les dessins y deviennent des gros pixels tout seuls.

Événements reçus par `event` : `reset`, `start`, `niveau` (`{ index }`), `saut`, `attaque`, `tir`, `aie` (le héros perd une vie ; `info` = ce qui l'a touché, ou rien pour un piège), `gagne`, `perdu`, et le nom de chaque condition qui se déclenche par un événement : `ennemi-vaincu`, `boss-vaincu` (`info` = l'ennemi).

## Ce qu'on trouve dans `game`

| Quoi | Description |
|---|---|
| `game.state` | `"pret"` (écran titre), `"jeu"`, `"pause"`, `"gagne"`, `"perdu"` |
| `game.hero` | le héros : `x`, `y` (le bas des pieds), `w`, `h`, `vx`, `vy`, `facing` (1 ou -1), `onGround`, `inv` (secondes d'invincibilité) |
| `game.objets`, `game.ennemis` | les acteurs en jeu (mêmes champs que le héros ; ennemis : `pv`, `comportement`, `vitesse`) |
| `game.bossActor` | le boss s'il est là |
| `game.projectiles` | les tirs (`x`, `y`, `vx`, `vy`, `enemy` = tir ennemi) |
| `game.score`, `game.vies`, `game.levelIndex`, `game.levelTime` | |
| `game.plat` | `true` en vue de côté |
| `game.world` | le niveau : `w`, `h` (en px), `solids` (murs), `doors`, `hazards` |
| `game.setup` | le `jeu.json` complété ; `game.R` = `game.setup.reglages` |
| `game.cam` | la caméra (`x`, `y`) |
| `game.key("KeyV")` | 1 si la touche est enfoncée ; `game.hit("KeyV")` : 1 seulement à l'image où on l'appuie |

Actions :

| Appel | Effet |
|---|---|
| `game.spawn("objets" \| "ennemis", {x, y}?)` | fait apparaître un objet ou un ennemi |
| `game.addScore(n, at)`, `game.hurt(n, from?)`, `game.win()`, `game.lose()` | score, vies, fin de partie |
| `game.damage(ennemi, n, from)` | blesse un ennemi (il est vaincu à 0 PV) |
| `game.apply(["tremble", "son:magie"], autre)` | lance n'importe quels effets de règle |
| `game.preset("explosion", x, y)` | particules : `confettis`, `etincelles`, `explosion`, `fumee`, `coeurs`, `etoiles`, `poussiere`, `magie` |
| `game.float("+1", at, couleur?)`, `game.banner("Combo !")` | petit texte qui monte / grand message |
| `game.sounds.play("magie")` | un bruitage (ou un moment : `"miam"`, `"aie"`…) |
| `game.solidAtPoint(x, y)` | y a-t-il un mur à cet endroit ? |

`D2J.W`, `D2J.H` (960 × 540) et `D2J.T` (60, la taille d'une case) sont les dimensions de l'écran.

## Exemple complet : double saut

```js
// mes-jeux/<nom>/modules/double-saut.js : on peut sauter une deuxième fois en l'air
D2J.module({
  nom: "double-saut",
  event(game, nom) {
    if (nom === "saut") game.hero.vientDeSauter = true; // le saut normal, depuis le sol
  },
  update(game) {
    const h = game.hero;
    if (!game.plat || game.state !== "jeu") return;
    if (h.onGround) h.sautsEnAir = 0;
    else if (game.hit("Space", "ArrowUp", "KeyW", "KeyZ") && !h.vientDeSauter && (h.sautsEnAir || 0) < 1) {
      h.sautsEnAir = (h.sautsEnAir || 0) + 1;
      h.vy = -(420 + game.R.saut * 60);
      game.preset("poussiere", h.x, h.y);
      game.sounds.play("saut");
    }
    h.vientDeSauter = false;
  },
});
```

## Bonnes habitudes

- Un module = une idée, un nom de fichier qui la dit.
- Ranger son état sur `game` ou sur l'acteur (`h.sautsEnAir`), pas dans des variables globales, et le remettre à zéro sur l'événement `reset`.
- Une erreur dans un module est affichée dans la console et le reste du jeu continue. `node tools/scratch-check/verifier.js <nom>` la signale.
- Si une idée sert à beaucoup de jeux, elle a sa place dans le moteur, avec une option dans `jeu.json`.
