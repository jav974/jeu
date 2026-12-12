# dessin2jeu

Des dessins sur papier transformés en jeu vidéo : détourage des photos (Python, `src/dessin2jeu/`), moteur de jeu web (`web/moteur/`), pages outils (`web/*.html`), un jeu = `mes-jeux/<nom>/jeu.json`.

- **Quelqu'un veut créer ou modifier un jeu** (souvent un jeune créateur, sans vocabulaire technique) → skill `jeu`, qui renvoie vers `perso`, `combat`, `niveau`, `sons`, `ecrans`, `effets`, `invente`.
- Format d'un jeu : `docs/JEU-JSON.md`. Modules maison (idées propres à un jeu) : `docs/MODULES.md`.
- Serveur local : `uv run d2j-editeur [--jeu <nom>] [--sans-navigateur]` → http://127.0.0.1:8765. Les pages relisent `jeu.json` et les modules toutes les secondes.
- Vérifier un jeu : `node tools/scratch-check/verifier.js <nom>` (serveur lancé). Test de bout en bout de l'éditeur : `NODE_PATH=tools/scratch-check/node_modules node tools/scratch-check/editeur-test.js <dossier-captures>`.
- Tests navigateur : Chrome invisible via puppeteer-core (`tools/scratch-check/node_modules`), jamais le navigateur de l'utilisateur.
- `mes-jeux/`, `photos/`, `out/` sont privés (non suivis par git) : ils contiennent les dessins et les jeux de la personne.
- Moteur : fichiers listés dans `D2J.FICHIERS` (`web/moteur/base.js`), chargés dans cet ordre ; les méthodes de `Game` sont ajoutées par mixins (`D2J.mix`). Le moteur est générique : rien de propre à un seul jeu.
- Pendant les sessions de création (skill `jeu`), les changements restent en local : jamais de commit ni de push, et pas de vocabulaire git avec la personne. Le moteur peut évoluer pour ses idées, de façon générique et documentée. Commit et push seulement sur demande explicite du mainteneur.
- Pas de mention d'attribution Claude dans les commits.
