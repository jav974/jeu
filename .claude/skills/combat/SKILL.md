---
name: combat
description: Donner une arme au héros d'un jeu dessin2jeu (épée, tir, boules de feu, les deux), régler les dégâts, la cadence, la portée, les PV des ennemis, les ennemis qui tirent, et l'équilibrage (trop dur / trop facile). Pour un jeune créateur, sans jargon. Suivre aussi le skill `jeu`.
---

# Le combat

Suis la façon de parler et de travailler du skill `jeu`. Détails : `docs/JEU-JSON.md`, section « Le combat ».

## Choisir l'arme

Demande comment son héros se bat, avec 3 choix : 🗡️ au corps à corps (épée, bâton, poings…), 🔥 à distance (boules de feu, flèches, bulles…), ⚔️ les deux. Puis demande **quel dessin** c'est : un de ses dessins devient l'arme (`combat.epee`) ou le projectile (`combat.projectile`, dessiné tourné vers la droite). Sans dessin, une boule lumineuse de la couleur `combat.couleur`.

```json
"combat": { "arme": "les-deux", "degats": 1, "cadence": 6, "portee": 5,
            "projectile": "/out/boat/sprite_02.png", "epee": null }
```

Touches à lui dire : **X** pour attaquer (et Espace en vue de dessus) ; avec les deux armes, **C** pour tirer. On peut laisser X enfoncé pour tirer en rafale.

## Ce qu'il dit → ce que tu changes

| Il dit | Changement |
|---|---|
| « plus fort » | `combat.degats` (1–5), ou une règle avec l'effet `arme+` (un power-up) |
| « ça tire plus vite » | `combat.cadence` (1–10) |
| « ça va plus loin » | `combat.portee` (1–10) |
| « les ennemis meurent trop vite » | `pv` sur l'ennemi, ou `reglages.pvEnnemis` pour tous |
| « les ennemis tirent aussi » | `tir: 2` sur un ennemi (une fois toutes les 2 s), ou `combat.ennemisTirent: true` pour tous ; `combat.projectileEnnemi` = leur dessin |
| « quand je bats un ennemi, je gagne des points / il explose » | règle `{ "si": "ennemi-vaincu", "alors": ["point+2", "explosion"] }` |
| « un power-up » | un objet + règle `touche-objet` → `["arme+", "son:powerup", "texte:Plus fort !"]` ou `invincible` |

## Équilibrer

Après un changement de combat, le vérificateur fait jouer un petit robot. Si le robot meurt en quelques secondes (`vies 0`) ou gagne tout seul, en parler :
- trop dur : moins d'ennemis, ennemis plus lents (`vitesseEnnemis`), plus de vies, cœurs (`v`) sur la carte ;
- trop facile : ennemis plus costauds, qui tirent, un boss.

Demande-lui de tester et de dire si c'est « trop dur », « trop facile » ou « parfait » : c'est lui le testeur. Change **un seul** réglage à la fois.
