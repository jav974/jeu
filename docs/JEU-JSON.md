# Le format `jeu.json`

Un jeu = un dossier `mes-jeux/<nom>/` :

```
mes-jeux/<nom>/
  jeu.json        tout le jeu (ce fichier)
  images/         dessins propres à ce jeu (studio des persos, PNG déposés)
  sons/           voix enregistrées
  modules/        code maison (voir MODULES.md), optionnel
```

Les pages (`web/editeur.html`, `studio.html`, `sons.html`, `niveaux.html`, `jouer.html`) relisent `jeu.json` toutes les secondes : **modifier le fichier suffit pour que le jeu change à l'écran**. Toute clé absente prend sa valeur par défaut (`D2J.DEFAUT` dans `web/moteur/jeu.js`) ; on peut donc n'écrire que ce qui change.

Vérifier un jeu après une modification :

```bash
node tools/scratch-check/verifier.js <nom>          # problèmes du jeu.json + partie simulée + captures
```

## Adresses des fichiers

Toujours depuis la racine du projet, avec un `/` au début :
- dessins détourés : `/out/<photo>/sprite_01.png`, décors : `/out/<photo>/decor.png` (liste dans `out/manifest.js`) ;
- fichiers du jeu : `/mes-jeux/<nom>/images/feu.png`, `/mes-jeux/<nom>/sons/miam.webm`.

## Vue d'ensemble

```json
{
  "version": 2,
  "titre": "Mon jeu",
  "type": "attrape",
  "heros": ["/out/fee/sprite_01.png"],
  "animations": { "attaque": [], "saut": [], "touche": [] },
  "objets": ["/out/banane/sprite_01.png"],
  "ennemis": ["/out/zebre/sprite_01.png"],
  "boss": null,
  "decor": null,
  "regles": [ … ],
  "reglages": { … },
  "combat": { … },
  "niveaux": [],
  "tuiles": {},
  "ecrans": { … },
  "effets": { "ambiance": "aucune", "poussiere": true },
  "musique": null,
  "sons": {},
  "style": { "mode": "dessin", "px": 6, "palette": "dessin", "contour": true },
  "hud": { "score": "⭐", "vies": "❤️" },
  "modules": []
}
```

## Les personnages

| Clé | Valeur |
|---|---|
| `type` | `"attrape"` = vue de dessus (on se déplace dans les 4 directions) ; `"plateforme"` = vue de côté (gravité, saut) |
| `heros` | liste d'images. Plusieurs images = animation de marche (elles s'enchaînent quand il bouge) |
| `animations.attaque` / `.saut` / `.touche` | images du héros qui frappe / en l'air (1re = monte, 2e = descend) / qui a mal |
| `objets` | images des objets à attraper (une au hasard pour chaque objet) |
| `ennemis` | liste ; chaque ennemi est une image **ou** un objet (ci-dessous) |
| `boss` | `null` ou un objet ennemi, avec en plus `nom` et `musique` |
| `decor` | image de fond (couvre l'écran ; un dessin détouré laisse voir le ciel) |

Ennemi détaillé :

```json
{ "image": "/out/dragon/sprite_01.png", "nom": "Draco", "pv": 3, "taille": 25, "vitesse": 6, "comportement": "poursuit", "tir": 2 }
```

- `pv` : coups à prendre avant d'être vaincu (défaut : `reglages.pvEnnemis`).
- `taille` : hauteur en % de l'écran (défaut : `reglages.tailleEnnemis` ; boss : 40).
- `vitesse` : 1 à 10 (défaut : `reglages.vitesseEnnemis`).
- `tir` : `true` ou un nombre de secondes entre deux tirs (vise le héros). Le boss tire 3 boules en éventail.
- `comportement` :

| Comportement | Vue de dessus | Vue de côté |
|---|---|---|
| `promenade` (défaut du dessus) | se promène au hasard | — |
| `patrouille` (défaut de côté) | va et vient | marche, fait demi-tour au bord ou contre un mur |
| `poursuit` | fonce sur le héros quand il est proche | marche vers le héros |
| `fuit` | s'enfuit quand le héros approche | — |
| `garde` | reste sur place et regarde le héros | idem |
| `fonce` | charge d'un coup quand le héros est près | court vite quand le héros est à sa hauteur |
| `saute` | — | patrouille en sautant (défaut du boss en vue de côté) |
| `vole` | traverse les murs | vole en ondulant au-dessus du sol |

## Les règles

Chaque règle : **quand** (`si`) → **alors** une liste d'effets. Elle se déclenche une fois, au moment où la condition devient vraie (un contact compte une fois tant qu'on reste collé).

```json
{ "si": "touche-objet", "alors": ["point+1", "son", "ailleurs"] }
{ "si": "score", "n": 20, "alors": ["boss", "tremble"] }
```

Conditions (`si`) :

| `si` | `n` | Quand |
|---|---|---|
| `touche-objet` | | le héros touche un objet (l'effet porte sur cet objet : `ailleurs`, `disparait`) |
| `touche-ennemi` | | le héros touche un ennemi **ou un tir ennemi** (pas pendant l'invincibilité) |
| `score` | oui | le score atteint `n` |
| `ennemi-vaincu` | | un ennemi est vaincu (à l'épée ou au tir) |
| `boss-vaincu` | | le boss est vaincu (sans règle : battre le boss fait gagner) |
| `tous-objets` | | il ne reste plus d'objet (mettre `disparait` sur `touche-objet`) |
| `temps` | oui | `n` secondes depuis le début du niveau |
| `chrono-fini` | | le chrono (`reglages.chrono`) arrive à zéro (sans règle : perdu) |
| `porte` | | le héros passe une porte `P` (sans règle : niveau suivant) |
| `touche-piege` | | le héros touche des piques `^`, tombe dans l'eau `~` ou dans un trou (sans règle : -1 vie) |
| `vies` | oui | il reste exactement `n` vies |

Effets (`alors`) :

| Effet | Ce qui se passe |
|---|---|
| `point+1`, `point+5`, `point-1`… (`point+N` / `point-N`) | score |
| `vie+1`, `vie-1`… (`vie+N` / `vie-N`) | vies (perdre une vie rend invincible 1,3 s et repousse le héros) |
| `ailleurs` / `disparait` | l'objet ou l'ennemi touché réapparaît ailleurs / disparaît |
| `son` | « miam » pour un objet, « aïe » pour un ennemi |
| `son:<bruitage>` | un bruitage précis, ex. `son:explosion` (liste plus bas) |
| `texte:<message>` | un message au milieu de l'écran, ex. `texte:Attention !` |
| `musique:<morceau>` | change la musique, ex. `musique:boss` |
| `confettis`, `etincelles`, `explosion`, `fumee`, `coeurs` | particules |
| `tremble`, `flash`, `ralenti` | l'écran tremble / éclair blanc / ralenti 1,6 s |
| `grandit`, `retrecit`, `accelere`, `invincible`, `arme+` | le héros change (invincible = 5 s ; arme+ = +1 dégât) |
| `ennemi+1`, `objet+1`, `ennemis-vite` | plus d'ennemis, plus d'objets, ennemis plus rapides |
| `boss` | le boss arrive (il faut un `boss` avec une image) |
| `niveau-suivant`, `gagne`, `perdu` | fin du niveau ou de la partie |
| `recommence` | le héros éclate et le niveau recommence depuis le départ (score du début du niveau, sans perdre de vie) |

Un module maison peut ajouter des conditions et des effets (voir `MODULES.md`).

## Les réglages

```json
"reglages": { "vitesse": 5, "vitesseEnnemis": 4, "nbObjets": 3, "nbEnnemis": 2, "vies": 3,
              "tailleHeros": 26, "tailleObjets": 12, "tailleEnnemis": 20, "saut": 5, "gravite": 5,
              "pvEnnemis": 1, "chrono": 0, "vitesseMarche": 5 }
```

Vitesses, saut et gravité : 1 à 10. `vitesseMarche` (1 à 10, défaut 5) : vitesse à laquelle les images de marche du héros s'enchaînent. Tailles : hauteur en % de l'écran. `nbObjets` / `nbEnnemis` : seulement sans niveau (avec une carte, ce sont les `o` et `e` qui comptent). `chrono` : secondes (0 = pas de chrono).

## Le combat

```json
"combat": { "arme": "tir", "degats": 1, "cadence": 5, "portee": 5,
            "projectile": "/out/feu/sprite_01.png", "couleur": "#ff7b00", "epee": null,
            "ennemisTirent": false, "projectileEnnemi": null, "couleurEpee": "#ffffff" }
```

- `arme` : `"aucune"`, `"epee"` (coup en arc devant le héros), `"tir"` (projectile, on peut laisser la touche enfoncée), `"les-deux"`.
- Touches : **X** (ou K) attaque ; **C** (ou L) tire quand le héros a les deux armes ; en vue de dessus, **Espace** attaque aussi.
- `degats` 1–5, `cadence` 1–10 (vitesse d'attaque), `portee` 1–10.
- `projectile` : le dessin de la boule de feu (dessiné vers la droite) ; sans dessin, une boule lumineuse de couleur `couleur`.
- `epee` : le dessin de l'arme, qui tourne pendant le coup.
- `ennemisTirent` : tous les ennemis tirent (sinon, seulement ceux qui ont `tir`).

## Les niveaux

Une carte en texte, une lettre par case de 60 px. **Un écran = 16 cases de large, 9 de haut.** Une carte plus grande défile (la caméra suit le héros). Toutes les lignes doivent avoir la même longueur.

| Lettre | Case |
|---|---|
| `.` | vide |
| `#` | mur / bloc (sol en vue de côté) |
| `=` | plateforme fine (on saute à travers par-dessous) |
| `^` | piques (piège) |
| `~` | eau (piège en vue de côté, mur en vue de dessus) |
| `P` | porte : passer au niveau suivant (le dernier niveau → gagné) |
| `H` | départ du héros (obligatoire) |
| `o` ou `*` | un objet |
| `e` | un ennemi (un des `ennemis`, au hasard) |
| `B` | le boss |
| `v` | un cœur (+1 vie) |

```json
"niveaux": [
  { "nom": "La forêt", "decor": "/out/foret/decor.png", "musique": "calme",
    "carte": [
      "................",
      "......o.o.......",
      ".....=====....P.",
      "...........e.###",
      "H.....^^.....###",
      "################"
    ] }
]
```

Le score et les vies passent d'un niveau à l'autre. `decor` et `musique` d'un niveau remplacent ceux du jeu. Sans aucun niveau, le jeu garde le terrain libre (un pré, ou des plateformes par défaut).

`tuiles` change l'aspect des cases : `{ "#": { "image": "/out/brique/sprite_01.png" } }` (le dessin devient la texture des blocs) ou `{ "#": { "couleur": "#6b4f9a", "herbe": "#ff8fab" } }`.

## Les écrans

```json
"ecrans": {
  "titre": { "texte": "Mon super jeu", "sousTitre": "Attrape toutes les étoiles", "image": "/out/heros/sprite_01.png", "couleur": "#ffd43b", "fond": "#1b1530" },
  "perdu": { "texte": "Game over", "sousTitre": "Essaie encore !", "image": "…", "couleur": "#ff6b6b", "fond": "rgba(30,10,20,.78)" },
  "gagne": { "texte": "🏆 Bravo !", "image": "…" },
  "pause": true
}
```

`titre: null` = pas d'écran titre dans l'éditeur (le jeu téléchargé en a toujours un). Touches : **Entrée** pour commencer, **P** ou Échap pause, **M** couper le son, **Espace** rejouer.

`hud` : ce qui s'affiche en haut de l'écran. `score` et `vies` : leur icône (ex. `{ "score": "🍌", "vies": "💚" }`), ou `false` pour les cacher. `morts` : un compteur de morts (`true` pour 💀, ou une autre icône), utile avec l'effet `recommence`.

## Effets et ambiance

`effets.ambiance` : `aucune`, `neige`, `pluie`, `feuilles`, `lucioles`, `bulles`, `etoiles`. `effets.poussiere` : petit nuage quand on saute et atterrit.

## Sons et musique

`sons` associe un moment du jeu à un son :

| Moment | Par défaut |
|---|---|
| `miam` (on attrape), `aie` (on est touché), `saut`, `attaque` (coup d'épée), `tir` | `miam`, `aie`, `saut`, `coup`, `boule` |
| `vaincu` (ennemi vaincu), `boss` (le boss arrive), `niveau` (porte), `bonus` | `vaincu`, `boss`, `porte`, `powerup` |
| `gagne`, `perdu` | `gagne`, `perdu` |

Valeur : le nom d'un bruitage synthétisé (`"explosion"`), un fichier (`"/mes-jeux/<nom>/sons/miam.webm"`), un bruitage modifié (`{ "preset": "saut", "hauteur": 1.5, "duree": 0.8, "volume": 1 }`), `"aucun"`, ou un bruitage fabriqué de toutes pièces (c'est ce qu'écrit la fabrique du labo des sons) :

```json
{ "o": "square", "n": [523, 784, 1046], "d": 0.07, "s": 1.2, "v": 0.1, "b": 0, "f": 2000, "fe": 400 }
```

`o` : forme de l'onde (`square`, `triangle`, `sawtooth`, `sine`) ; `n` : les notes jouées l'une après l'autre, en Hz (440 = la) ; `d` : durée de chaque note (s) ; `s` : glissade (1 = aucune, 2 = monte d'une octave, 0.5 = descend) ; `v` : volume (0.05 à 0.2) ; `b` : part de souffle (0 à 1) ; `f` → `fe` : le souffle va de l'aigu au grave (Hz).

Bruitages : `piece`, `miam`, `saut`, `tir`, `boule`, `coup`, `explosion`, `degat`, `aie`, `vaincu`, `powerup`, `vie`, `gagne`, `perdu`, `boss`, `porte`, `bip`, `rebond`, `magie`, `clic`.

`musique` : un morceau tout prêt (`aventure`, `calme`, `rapide`, `boss`, `mystere`, `fete`) ou un morceau composé :

```json
"musique": { "tempo": 140, "instrument": "carre",
             "melodie": "C5 - E5 G5 - E5 C5 -", "basse": "C3 - - - G2 - - -", "batterie": "k-h-s-h-" }
```

Une note par pas (une croche) ; `-` = silence ; `C5` = do aigu, `A4` = la, `F#4` = fa dièse. Batterie : `k` grosse caisse, `s` caisse claire, `h` charleston. Instruments : `carre`, `triangle`, `dent`, `sinus`. Chaque piste boucle sur sa propre longueur.

## Le style

`style.mode` : `"dessin"` ou `"pixel"`. En pixel art : `px` 3–16 (taille des gros pixels), `palette` `"dessin"` (ses couleurs), `"console"` (16 couleurs) ou `"gameboy"` (4 verts), `contour` (contour noir d'un pixel).
