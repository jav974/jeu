// Test de bout en bout de l'éditeur de jeu dans un Chrome invisible (n'interfère pas avec l'écran).
// Prérequis : `uv run d2j-editeur --sans-navigateur` lancé. Usage :
//   node tools/scratch-check/editeur-test.js [dossier-captures]
const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");

const BASE = "http://127.0.0.1:8765";
const NOM = "test-e2e";
const SHOTS = path.resolve(process.argv[2] || "test-captures");
const ROOT = path.resolve(__dirname, "../..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failures = 0;
const JEU = () => JSON.parse(fs.readFileSync(path.join(ROOT, "mes-jeux", NOM, "jeu.json"), "utf8"));
const api = (url, body) => fetch(BASE + url, { method: "POST", body: JSON.stringify(body) }).then(r => r.json());
const check = (ok, msg) => { console.log(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) failures++; };

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const errors = []; page.on("pageerror", e => errors.push(e.message)); page.on("console", m => m.type() === "error" && errors.push(m.text()));
  for (const n of [NOM, NOM + "-niveaux"]) fs.rmSync(path.join(ROOT, "mes-jeux", n), { recursive: true, force: true });
  await api("/api/jeux", { titre: "Test", nom: NOM });
  await page.goto(`${BASE}/web/editeur.html?jeu=${NOM}`); await sleep(1500);

  const lib = await page.evaluate(() => library.length);
  check(lib > 0, `bibliothèque chargée (${lib} dessins)`);
  const tabs = await page.$$eval("#tabs a", as => as.map(a => a.getAttribute("href")));
  check(tabs.length >= 5 && tabs.every(h => h.includes("jeu=" + NOM)), `onglets vers les autres pages (${tabs.length})`);

  // distribution connue
  await page.evaluate(() => {
    const find = s => library.find(l => l.src.includes(s)).src;
    setup.heros = [find("tooth-fairy")]; setup.objets = [find("happy-banana")]; setup.ennemis = [find("bistr-zebri")]; setup.decor = null;
    setup.type = "attrape"; renderRoles(); renderLibrary(); renderType(); return game.configure(setup);
  });
  await sleep(400);
  check(await page.evaluate(() => game.state === "pret"), "le jeu attend une touche avant de commencer");
  await page.screenshot({ path: `${SHOTS}/1-pret.png` });

  // déplacement
  await page.click("#game");
  const x0 = await page.evaluate(() => game.hero.x);
  await page.keyboard.down("ArrowRight"); await sleep(700); await page.keyboard.up("ArrowRight");
  const st = await page.evaluate(() => ({ x: game.hero.x, state: game.state, facing: game.hero.facing }));
  check(st.state === "jeu" && st.x > x0 + 50, `le héros avance à droite (x ${x0.toFixed(0)} → ${st.x.toFixed(0)})`);
  await page.keyboard.down("ArrowLeft"); await sleep(250); await page.keyboard.up("ArrowLeft");
  check(await page.evaluate(() => game.hero.facing === -1), "il se retourne vers la gauche");
  await page.screenshot({ path: `${SHOTS}/2-attrape.png` });

  // règle « touche un objet → +1 point, réapparaît ailleurs »
  const r = await page.evaluate(async () => {
    game.ennemis = []; game.score = 0; const o = game.objets[0];
    game.objets.slice(1).forEach(b => { b.x = -999; b.y = -999; }); const before = { x: o.x, y: o.y };
    game.hero.x = o.x; game.hero.y = o.y; await new Promise(r => setTimeout(r, 150));
    return { score: game.score, moved: Math.hypot(o.x - before.x, o.y - before.y) > 5 };
  });
  check(r.score === 1 && r.moved, `attraper un objet : score ${r.score}, l'objet réapparaît ailleurs`);

  // règle « touche un ennemi → -1 vie »
  const v = await page.evaluate(async () => {
    game.reset(); game.state = "jeu"; const e = game.ennemis[0]; const vies = game.vies;
    game.hero.x = e.x; game.hero.y = e.y; e.target = { x: e.x, y: e.y };
    await new Promise(r => setTimeout(r, 150)); return { avant: vies, apres: game.vies, inv: game.hero.inv > 0 };
  });
  check(v.apres === v.avant - 1 && v.inv, `toucher un ennemi : vies ${v.avant} → ${v.apres}, héros invincible un instant`);

  // gagner
  const g = await page.evaluate(async () => { game.score = 10; await new Promise(r => setTimeout(r, 100)); return game.state; });
  check(g === "gagne", "score 10 → gagné");
  await sleep(300); await page.screenshot({ path: `${SHOTS}/3-gagne.png` });

  // plateforme
  await page.click('#type button[data-type="plateforme"]'); await sleep(500);
  await page.click("#game"); await page.keyboard.press("ArrowRight");
  const y0 = await page.evaluate(() => game.hero.y);
  await page.keyboard.down("Space"); await sleep(180);
  const jump = await page.evaluate(() => ({ y: game.hero.y, plat: game.plat }));
  await page.screenshot({ path: `${SHOTS}/4-plateforme-saut.png` });
  await page.keyboard.up("Space"); await sleep(1200);
  const landed = await page.evaluate(() => game.hero.onGround);
  check(jump.plat && jump.y < y0 - 40 && landed, `plateforme : saut (y ${y0.toFixed(0)} → ${jump.y.toFixed(0)}) puis retour au sol`);

  // pixel art : bascule par l'interface, puis palette console
  await page.click('#style button[data-mode="pixel"]'); await sleep(300);
  await page.select("#palette", "console"); await sleep(400);
  const pix = await page.evaluate(() => ({ mode: setup.style.mode, low: !!game.low && game.low.width, opts: !document.getElementById("pixelOpts").hidden,
    saved: null }));
  await sleep(900); pix.saved = JEU().style.palette;
  check(pix.mode === "pixel" && pix.low === Math.ceil(960 / 6) && pix.opts && pix.saved === "console", `pixel art : rendu sur une grille de ${pix.low} gros pixels de large, palette enregistrée dans jeu.json`);

  // un réglage « en direct » change la partie en cours sans la relancer
  const liveOk = await page.evaluate(async () => {
    const st = game.state, sl = [...document.querySelectorAll("#sliders input[type=range]")].find(i => /vitesse/i.test(i.closest("label, .row, div").textContent));
    if (!sl) return "pas de curseur vitesse";
    sl.value = 9; sl.dispatchEvent(new Event("input")); await new Promise(r => setTimeout(r, 50));
    return game.setup.reglages.vitesse === 9 && game.state === st ? true : JSON.stringify(game.setup.reglages);
  });
  check(liveOk === true, "un curseur de réglage agit tout de suite sur la partie" + (liveOk === true ? "" : " : " + liveOk));

  // le fichier jeu.json modifié à la main → la page suit
  await sleep(1000); // laisse partir l'enregistrement du curseur
  const disk = JEU(); disk.titre = "Changé à la main"; disk.style.mode = "dessin";
  fs.writeFileSync(path.join(ROOT, "mes-jeux", NOM, "jeu.json"), JSON.stringify(disk, null, 2)); await sleep(2200);
  const live = await page.evaluate(() => ({ titre: document.getElementById("titre").value, mode: setup.style.mode }));
  check(live.titre === "Changé à la main" && live.mode === "dessin", `jeu.json modifié sur le disque → l'éditeur se met à jour (« ${live.titre} »)`);

  // combat : l'épée bat un ennemi, la boule de feu aussi
  const fight = await page.evaluate(async () => {
    setup.type = "attrape"; setup.combat.arme = "les-deux"; setup.reglages.pvEnnemis = 1; await game.configure(setup); game.start();
    const e = game.ennemis[0], h = game.hero; h.inv = 9; e.comportement = "garde"; e.x = h.x + 70; e.y = h.y; h.facing = 1;
    h.dirX = 1; h.dirY = 0; game.swing(); await new Promise(r => setTimeout(r, 300)); const epee = e.pv <= 0;
    const f = game.ennemis[0]; f.comportement = "garde"; f.x = h.x + 300; f.y = h.y; f.vx = f.vy = 0;
    game.shoot(); await new Promise(r => setTimeout(r, 900)); const tir = f.pv <= 0;
    return { epee, tir, score: game.score };
  });
  check(fight.epee && fight.tir, `combat : un coup d'épée (${fight.epee ? "✓" : "✗"}) et une boule de feu (${fight.tir ? "✓" : "✗"}) battent un ennemi`);
  await page.screenshot({ path: `${SHOTS}/4c-combat.png` });
  await page.screenshot({ path: `${SHOTS}/4b-pixel-art.png` });

  // pas de traînée : avec un dessin détouré (transparent) en décor, l'image après un déplacement
  // doit être la même que celle dessinée sur un écran vide, en mode dessin comme en pixel art
  const traces = await page.evaluate(async () => {
    const saved = JSON.stringify(setup), out = [];
    setup.decor = library.find(l => !/decor\.png/.test(l.src)).src;
    for (const [mode, type, px, palette] of [["dessin", "plateforme", 6, "dessin"], ["pixel", "attrape", 7, "dessin"], ["pixel", "plateforme", 8, "gameboy"]]) {
      Object.assign(setup.style, { mode, px, palette }); setup.type = type;
      await game.configure(setup); game.shake = 0;
      const g = game.c.getContext("2d"), img = () => g.getImageData(0, 0, game.c.width, game.c.height).data;
      g.fillStyle = "#f0f"; g.fillRect(0, 0, 960, 540); game.hero.x = 200; game.draw(); game.hero.x = 700; game.draw(); const a = img();
      g.fillStyle = "#0f0"; g.fillRect(0, 0, 960, 540); game.draw(); const b = img();
      let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
      out.push(n);
    }
    Object.assign(setup, JSON.parse(saved)); await game.configure(setup);
    return out;
  });
  check(traces.every(n => n === 0), `pas de traînée derrière le héros avec un décor transparent (pixels en trop : ${traces.join(", ")})`);

  // niveaux : le jeu d'exemple (carte, porte, boss)
  await api("/api/jeux", { depuis: "exemples/demo", nom: NOM + "-niveaux" });
  const lv = await page.evaluate(async nom => {
    const j = D2J.normaliser(await (await fetch(`/mes-jeux/${nom}/jeu.json`)).json()); await game.configure(j); game.start();
    const d = game.world.doors[0]; game.hero.x = d.x + d.w / 2; game.hero.y = d.y + d.h; await new Promise(r => setTimeout(r, 500));
    const niveau = game.levelIndex, boss = !!game.bossActor; const B = game.bossActor;
    for (let i = 0; i < 40 && B && B.pv > 0; i++) game.damage(B, 1, game.hero);
    await new Promise(r => setTimeout(r, 2500));
    const out = { kind: game.world.kind, niveau, boss, fin: game.state };
    await game.configure(setup); return out;
  }, NOM + "-niveaux");
  check(lv.kind === "plat-niveau" && lv.niveau === 1 && lv.boss && lv.fin === "gagne", `niveaux : la porte mène au niveau 2, le boss arrive, le battre fait gagner (${JSON.stringify(lv)})`);

  // nouvelle règle via l'interface
  const nRules = await page.evaluate(() => setup.regles.length);
  await page.click("#addRule");
  check(await page.evaluate(() => setup.regles.length) === nRules + 1, "« + Nouvelle règle » ajoute une règle");
  await page.evaluate(() => { setup.regles.pop(); renderRules(); });

  // envoi d'une photo → détourage par le serveur
  const before = await page.evaluate(() => library.length);
  const input = await page.$("#file");
  const sample = path.join(ROOT, "samples/raw/child-art-mom.jpg");
  const tmp = path.join(SHOTS, "photo-de-test-ete.jpg"); fs.copyFileSync(sample, tmp);
  await input.uploadFile(tmp); await sleep(4000);
  const after = await page.evaluate(() => library.length);
  check(after > before, `photo envoyée → détourée : ${after - before} nouveau(x) dessin(s)`);
  await page.screenshot({ path: `${SHOTS}/5-apres-photo.png` });

  // export : un HTML autonome qui marche
  const client = await page.createCDPSession();
  await client.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: SHOTS });
  await page.evaluate(() => { document.getElementById("titre").value = "La fée et le zèbre"; setup.titre = "La fée et le zèbre"; setup.combat.arme = "tir"; });
  await page.click("#export"); await sleep(2500);
  const file = path.join(SHOTS, "la-fee-et-le-zebre.html");
  check(fs.existsSync(file), `jeu téléchargé (${fs.existsSync(file) ? (fs.statSync(file).size / 1e6).toFixed(1) + " Mo" : "absent"})`);
  if (fs.existsSync(file)) {
    const p2 = await browser.newPage(); await p2.setViewport({ width: 1100, height: 760 });
    const err2 = []; p2.on("pageerror", e => err2.push(e.message));
    await p2.goto("file://" + file); await sleep(1200);
    await p2.click("canvas"); await p2.keyboard.down("ArrowRight"); await sleep(500); await p2.keyboard.up("ArrowRight");
    await p2.screenshot({ path: `${SHOTS}/6-jeu-exporte.png` });
    await p2.keyboard.press("Enter"); await p2.keyboard.press("KeyX"); await sleep(300);
    const ok = await p2.evaluate(() => !!window.D2J && window.game && game.state === "jeu" && game.imgs.heros.length > 0);
    check(ok && !err2.length, "le jeu exporté se lance tout seul (écran titre, puis on joue)" + (err2.length ? " : " + err2.join(" | ") : ""));
  }
  // nettoyage : la photo de test ne doit pas rester dans la bibliothèque
  for (const d of ["photos", "out"]) for (const f of fs.readdirSync(path.join(ROOT, d)))
    if (f.startsWith("photo-de-test-ete")) fs.rmSync(path.join(ROOT, d, f), { recursive: true, force: true });
  fs.rmSync(tmp, { force: true });
  for (const n of [NOM, NOM + "-niveaux"]) fs.rmSync(path.join(ROOT, "mes-jeux", n), { recursive: true, force: true });
  require("child_process").execSync(`uv run python -c "from pathlib import Path; from dessin2jeu.detourage import write_manifest; write_manifest(Path('out'))"`, { cwd: ROOT });
  check(!errors.length, "aucune erreur JavaScript" + (errors.length ? " : " + errors.join(" | ") : ""));
  await browser.close();
  console.log(failures ? `\n${failures} échec(s)` : "\nTout est bon.");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
