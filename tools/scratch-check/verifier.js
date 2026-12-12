// Vérifie un jeu après une modification : jeu.json lisible ? problèmes ? une partie se joue sans erreur ?
// Un petit robot joue quelques secondes (il court, saute, attaque), puis chaque niveau est visité.
// Des captures d'écran sont écrites pour qu'on puisse regarder le résultat.
//
//   node tools/scratch-check/verifier.js <nom-du-jeu> [--niveau N] [--secondes 6] [--captures dossier]
//
// Prérequis : le serveur (`uv run d2j-editeur --sans-navigateur`) tourne sur le port 8765.
// Code de sortie : 0 si tout va bien, 1 s'il y a des problèmes.
const fs = require("fs");
const os = require("os");
const path = require("path");
const puppeteer = require("puppeteer-core");

const ROOT = path.resolve(__dirname, "../..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = "http://127.0.0.1:8765";
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : def; };
const nom = args.find((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  if (!nom) { console.log("Usage : node tools/scratch-check/verifier.js <nom-du-jeu> [--niveau N] [--secondes 6]"); process.exit(2); }
  const file = path.join(ROOT, "mes-jeux", nom, "jeu.json");
  if (!fs.existsSync(file)) { console.log(`✗ ${path.relative(ROOT, file)} n'existe pas. Jeux : ${fs.readdirSync(path.join(ROOT, "mes-jeux")).join(", ")}`); process.exit(1); }
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) { console.log(`✗ jeu.json n'est pas du JSON valide : ${e.message}`); process.exit(1); }
  try { await fetch(BASE + "/api/jeux"); }
  catch { console.log("✗ Le serveur ne répond pas. Lance-le : uv run d2j-editeur --sans-navigateur  (en arrière-plan)"); process.exit(1); }

  const shots = path.resolve(opt("captures", path.join(os.tmpdir(), "d2j-verif", nom)));
  fs.mkdirSync(shots, { recursive: true });
  for (const f of fs.readdirSync(shots)) if (f.endsWith(".png")) fs.unlinkSync(path.join(shots, f));
  const secondes = +opt("secondes", 6), niveau = +opt("niveau", 1);

  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1000, height: 600, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("requestfailed", r => errors.push("fichier introuvable : " + r.url().replace(BASE, "")));
  page.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("favicon.ico")) errors.push(`fichier introuvable (${r.status()}) : ${r.url().replace(BASE, "")}`); });
  await page.goto(`${BASE}/web/jouer.html?jeu=${encodeURIComponent(nom)}&test=1&niveau=${niveau}`);
  try { await page.waitForFunction(() => window.D2J_PRET, { timeout: 15000 }); }
  catch { console.log("✗ Le jeu ne démarre pas."); for (const e of errors) console.log("  · " + e); await browser.close(); process.exit(1); }
  const canvas = await page.$("#game");
  const snap = async name => { await canvas.screenshot({ path: path.join(shots, name) }); return path.join(shots, name); };

  const info = await page.evaluate(raw => ({
    problemes: D2J.valider(raw), manquants: game.missing || [], pret: game.ready, type: game.setup.type,
    niveaux: game.setup.niveaux.length, arme: game.setup.combat.arme, boss: !!game.imgs.boss,
    objets: game.objets.length, ennemis: game.ennemis.length, monde: game.world.kind, taille: [game.world.w, game.world.h],
  }), raw);
  const images = [await snap("1-titre.png")];

  // une partie : le robot joue
  await canvas.click(); await page.keyboard.press("Enter"); await sleep(200);
  const start = await page.evaluate(() => ({ x: game.hero.x, y: game.hero.y }));
  const plat = info.type === "plateforme", t0 = Date.now(); let shots2 = false, moved = 0, attacks = 0;
  let dir = "ArrowRight";
  await page.keyboard.down(dir);
  while (Date.now() - t0 < secondes * 1000) {
    const st = await page.evaluate(() => ({ state: game.state, x: game.hero.x, y: game.hero.y, vies: game.vies }));
    if (st.state !== "jeu" && st.state !== "pause") break;
    const k = Math.floor((Date.now() - t0) / 400);
    if (plat && k % 3 === 0) { await page.keyboard.press("Space"); }
    if (!plat && k % 5 === 2) { await page.keyboard.up(dir); dir = dir === "ArrowDown" ? "ArrowRight" : "ArrowDown"; await page.keyboard.down(dir); }
    if (info.arme !== "aucune" && k % 2 === 0) { await page.keyboard.press("KeyX"); attacks++; }
    if (k % 6 === 5 && plat) { await page.keyboard.up(dir); dir = dir === "ArrowRight" ? "ArrowLeft" : "ArrowRight"; await page.keyboard.down(dir); }
    if (!shots2 && Date.now() - t0 > secondes * 500) { images.push(await snap("2-partie.png")); shots2 = true; }
    await sleep(150);
  }
  await page.keyboard.up(dir);
  const end = await page.evaluate(() => ({ state: game.state, score: game.score, vies: game.vies, niveau: game.levelIndex + 1, x: game.hero.x, y: game.hero.y,
    objets: game.objets.length, ennemis: game.ennemis.length, tirs: game.projectiles.length, boss: !!game.bossActor }));
  moved = Math.hypot(end.x - start.x, end.y - start.y);
  images.push(await snap("3-fin.png"));

  // chaque niveau démarre-t-il ?
  const levels = [];
  for (let i = 0; i < info.niveaux; i++) {
    const r = await page.evaluate(async i => {
      try { game.reset(); game.startLevel(i); game.start(); await new Promise(r => setTimeout(r, 500));
        return { ok: true, objets: game.objets.length, ennemis: game.ennemis.length, boss: !!game.bossActor, portes: game.world.doors.length, taille: [game.world.cols, game.world.rows] }; }
      catch (e) { return { ok: false, err: e.message }; }
    }, i);
    await sleep(300); images.push(await snap(`niveau-${i + 1}.png`));
    levels.push(r);
  }
  await browser.close();

  // le rapport
  const problems = [...info.problemes, ...info.manquants, ...[...new Set(errors)]];
  console.log(`Jeu « ${raw.titre || nom} » (${plat ? "plateforme" : "vue de dessus"}, ${info.niveaux ? info.niveaux + " niveau(x)" : "terrain libre"}, arme : ${info.arme})`);
  console.log(`Au départ : ${info.objets} objet(s), ${info.ennemis} ennemi(s)${info.boss ? ", un boss prêt" : ""}.`);
  console.log(`Partie de ${secondes} s : état « ${end.state} », score ${end.score}, vies ${end.vies}, niveau ${end.niveau}, le héros a bougé de ${Math.round(moved)} px${attacks ? `, ${attacks} attaques` : ""}.`);
  if (moved < 30 && end.state === "jeu") problems.push("Le héros n'a presque pas bougé : il est peut-être coincé (départ H dans un mur ?).");
  levels.forEach((l, i) => console.log(l.ok
    ? `Niveau ${i + 1} : ${l.taille[0]}×${l.taille[1]} cases, ${l.objets} objet(s), ${l.ennemis} ennemi(s)${l.boss ? ", boss" : ""}, ${l.portes} porte(s).`
    : `✗ Niveau ${i + 1} : erreur « ${l.err} »`));
  levels.forEach((l, i) => { if (!l.ok) problems.push(`Le niveau ${i + 1} plante.`); });
  if (problems.length) { console.log("\n✗ À corriger :"); for (const p of problems) console.log("  · " + p); }
  else console.log("\n✓ Aucun problème.");
  console.log("\nCaptures :"); for (const f of images) console.log("  " + f);
  process.exit(problems.length ? 1 : 0);
})().catch(e => { console.log("✗ " + e.message); process.exit(1); });
