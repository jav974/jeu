/* dessin2jeu · moteur · jeu
   Le jeu lui-même : chargement d'un jeu.json, boucle, touches, règles « quand… alors… ».
   Le monde (niveaux, murs, caméra), les effets, le combat et les écrans s'ajoutent
   ensuite à la classe Game depuis leurs propres fichiers (D2J.mix). */
"use strict";
(D2J => {
  const { W, H, rand, pick, clamp, Actor, Sounds } = D2J;

  /* ------------------------------------------------------------- un jeu par défaut */
  const DEFAUT = D2J.DEFAUT = {
    version: 2, titre: "Mon jeu", type: "attrape",
    heros: [], animations: { attaque: [], saut: [], touche: [] },
    objets: [], ennemis: [], boss: null, decor: null,
    regles: [
      { si: "touche-objet", alors: ["point+1", "son", "ailleurs"] },
      { si: "touche-ennemi", alors: ["vie-1", "son", "tremble"] },
      { si: "score", n: 10, alors: ["gagne"] },
    ],
    reglages: { vitesse: 5, vitesseEnnemis: 4, nbObjets: 3, nbEnnemis: 2, vies: 3, tailleHeros: 26, tailleObjets: 12, tailleEnnemis: 20, saut: 5, pvEnnemis: 1, chrono: 0, gravite: 5, vitesseMarche: 5 },
    sons: {},
    style: { mode: "dessin", px: 6, palette: "dessin", contour: true },
    combat: { arme: "aucune", degats: 1, cadence: 5, portee: 5, projectile: null, couleur: "#ff7b00", epee: null, ennemisTirent: false, projectileEnnemi: null },
    niveaux: [], tuiles: {},
    ecrans: { titre: null, perdu: { texte: "Perdu…" }, gagne: { texte: "🏆 Gagné !" }, pause: true },
    effets: { ambiance: "aucune", poussiere: true },
    musique: null,
    hud: { score: "⭐", vies: "❤️" },
    modules: [],
  };
  const isObj = v => v && typeof v === "object" && !Array.isArray(v);
  D2J.normaliser = jeu => { // complète un jeu.json avec les valeurs par défaut (sans rien perdre)
    const j = structuredClone(DEFAUT), s = jeu || {};
    for (const [k, v] of Object.entries(s)) {
      if (v === undefined) continue;
      j[k] = isObj(v) && isObj(DEFAUT[k]) ? { ...DEFAUT[k], ...v } : v;
    }
    if (isObj(s.ecrans)) for (const k of ["perdu", "gagne"]) if (s.ecrans[k] !== undefined) j.ecrans[k] = s.ecrans[k] && { ...DEFAUT.ecrans[k], ...s.ecrans[k] };
    for (const k of ["attaque", "saut", "touche"]) j.animations[k] = j.animations[k] || [];
    if (!Array.isArray(j.regles)) j.regles = [];
    // anciennes adresses relatives à web/ (« ../out/… ») → adresses depuis la racine du projet
    const fix = v => typeof v === "string" && v.startsWith("../") ? v.slice(2) : v;
    for (const k of ["heros", "objets"]) j[k] = (j[k] || []).map(fix);
    j.ennemis = (j.ennemis || []).map(e => isObj(e) ? { ...e, image: fix(e.image) } : fix(e));
    j.decor = fix(j.decor);
    return j;
  };

  /* ------------------------------------------------------------- vocabulaire des règles */
  const EFFECTS = D2J.EFFECTS = {
    "point+1": "⭐ +1 point", "point+5": "🌟 +5 points", "point-1": "➖ -1 point",
    "vie-1": "💔 -1 vie", "vie+1": "❤️ +1 vie",
    "ailleurs": "🔀 il réapparaît ailleurs", "disparait": "💨 il disparaît",
    "son": "🔊 un son", "confettis": "🎉 des confettis", "tremble": "📳 l'écran tremble",
    "grandit": "⬆️ le héros grandit", "retrecit": "⬇️ le héros rétrécit", "accelere": "⚡ le héros accélère",
    "ennemi+1": "👾 un ennemi de plus", "ennemis-vite": "🏎️ les ennemis accélèrent", "objet+1": "⭐ un objet de plus",
    "etincelles": "✨ des étincelles", "explosion": "💥 une explosion", "fumee": "💨 de la fumée", "coeurs": "💕 des cœurs",
    "flash": "⚡ un éclair blanc", "ralenti": "🐌 ralenti", "invincible": "🛡️ invincible 5 secondes", "arme+": "🗡️ arme plus forte",
    "boss": "🐉 le boss arrive", "niveau-suivant": "🚪 niveau suivant", "recommence": "🔁 recommencer le niveau", "gagne": "🏆 gagné !", "perdu": "💀 perdu",
  };
  const CONDITIONS = D2J.CONDITIONS = {
    "touche-objet": "le héros touche un objet", "touche-ennemi": "le héros touche un ennemi",
    "score": "le score atteint", "ennemi-vaincu": "un ennemi est vaincu", "boss-vaincu": "le boss est vaincu",
    "tous-objets": "tous les objets sont pris", "temps": "le temps atteint (secondes)", "chrono-fini": "le chrono arrive à zéro",
    "porte": "le héros passe la porte", "touche-piege": "le héros touche un piège", "vies": "il reste (vies)",
  };
  const COND_N = new Set(["score", "temps", "vies"]); // conditions qui ont un nombre
  D2J.COND_N = COND_N;
  const effectOk = fx => typeof fx === "string" && (EFFECTS[fx] || D2J.EFFETS_MAISON[fx] || /^(point|vie)[+-]\d+$/.test(fx) || /^(son|texte|musique):./.test(fx));

  D2J.valider = (jeu, { fichiers } = {}) => { // ce qui ne va pas dans un jeu.json, en phrases simples
    const P = [], j = D2J.normaliser(jeu);
    if (!j.heros.length) P.push("Il n'y a pas de héros : « heros » doit contenir au moins une image.");
    if (!["attrape", "plateforme"].includes(j.type)) P.push(`Type de jeu inconnu « ${j.type} » : « attrape » (vue de dessus) ou « plateforme » (vue de côté).`);
    j.regles.forEach((r, i) => {
      if (!CONDITIONS[r.si] && !D2J.CONDITIONS_MAISON[r.si]) P.push(`Règle ${i + 1} : condition inconnue « ${r.si} ».`);
      if (!Array.isArray(r.alors)) P.push(`Règle ${i + 1} : « alors » doit être une liste d'effets.`);
      else r.alors.forEach(fx => { if (!effectOk(fx)) P.push(`Règle ${i + 1} : effet inconnu « ${fx} ».`); });
    });
    const COMP = ["promenade", "poursuit", "patrouille", "garde", "fonce", "saute", "vole", "fuit"];
    [...j.ennemis, ...(j.boss ? [j.boss] : [])].forEach((e, i) => {
      if (isObj(e)) { if (!e.image) P.push(`Ennemi ${i + 1} : il manque « image ».`); if (e.comportement && !COMP.includes(e.comportement)) P.push(`Ennemi ${i + 1} : comportement inconnu « ${e.comportement} » (${COMP.join(", ")}).`); }
    });
    if (j.boss && !isObj(j.boss)) P.push("« boss » doit être un objet { image, pv, … }.");
    j.niveaux.forEach((n, i) => {
      if (!Array.isArray(n.carte) || !n.carte.length) { P.push(`Niveau ${i + 1} : « carte » doit être une liste de lignes.`); return; }
      const w = n.carte[0].length; if (n.carte.some(l => l.length !== w)) P.push(`Niveau ${i + 1} : toutes les lignes de la carte doivent avoir la même longueur (${w}).`);
      const s = n.carte.join(""), nH = s.split("H").length - 1;
      if (!nH) P.push(`Niveau ${i + 1} : pas de « H » (départ du héros) sur la carte.`);
      if (nH > 1) P.push(`Niveau ${i + 1} : ${nH} « H » sur la carte ; un seul départ du héros (le premier est utilisé).`);
      const parRegle = j.regles.some(r => Array.isArray(r.alors) && r.alors.includes("niveau-suivant"));
      if (!s.includes("P") && !parRegle && i < j.niveaux.length - 1) P.push(`Niveau ${i + 1} : pas de porte « P » ni de règle « niveau-suivant » ; on ne pourra pas aller au niveau ${i + 2}.`);
      const bad = [...new Set(s.replace(/[.#=^PHoeBv~*]/g, ""))]; if (bad.length) P.push(`Niveau ${i + 1} : caractères inconnus sur la carte : ${bad.join(" ")}.`);
    });
    if (j.musique && !D2J.musiqueDe(j.musique)) P.push(`Musique inconnue « ${j.musique} » (${Object.keys(D2J.MUSIQUES).join(", ")}).`);
    for (const [k, v] of Object.entries(j.sons || {})) if (typeof v === "string" && v.startsWith("preset:") && !D2J.SONS[v.slice(7)]) P.push(`Son « ${k} » : bruitage inconnu « ${v} ».`);
    if (fichiers) for (const f of fichiers) P.push(f);
    return P;
  };

  /* ------------------------------------------------------------- la partie */
  class Game {
    constructor(canvas) {
      this.c = canvas; this.ctx = canvas.getContext("2d");
      this.keys = {}; this.pressed = {}; this.sounds = new Sounds(); this.setup = null; this.imgs = null; this.ready = false;
      this.particles = []; this.floats = []; this.projectiles = []; this.slashes = []; this.weather = [];
      this._onKey = e => this.onKey(e);
      addEventListener("keydown", this._onKey); addEventListener("keyup", this._onKey);
      addEventListener("blur", () => { this.keys = {}; });
      let last = performance.now();
      const loop = now => {
        const dt = Math.min(.05, (now - last) / 1000); last = now;
        try { if (this.ready) { this.update(dt); this.draw(); } else this.drawEmpty(); }
        catch (e) { if (!this._err) { this._err = true; console.error(e); } }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
    onKey(e) {
      const t = e.target && e.target.tagName;
      if (t === "INPUT" || t === "SELECT" || t === "TEXTAREA" || (e.target && e.target.isContentEditable)) return;
      const down = e.type === "keydown";
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(e.code)) e.preventDefault();
      if (down && !this.keys[e.code]) this.pressed[e.code] = true;
      this.keys[e.code] = down;
      if (!down || !this.ready) return;
      this.sounds.ctx(); // le navigateur n'autorise le son qu'après une touche
      if (this.state === "pret" && /^(Arrow|Key[WASDZQXKCL]|Space|Enter)/.test(e.code)) this.start();
      else if ((e.code === "Space" || e.code === "Enter") && (this.state === "gagne" || this.state === "perdu") && this.endTimer > .6) this.reset();
      else if ((e.code === "KeyP" || e.code === "Escape") && this.setup.ecrans.pause !== false && (this.state === "jeu" || this.state === "pause")) this.togglePause();
      else if (e.code === "KeyM") { this.sounds.muted = !this.sounds.muted; this.banner(this.sounds.muted ? "🔇 Son coupé" : "🔊 Son remis", 1); }
    }
    key(...codes) { return codes.some(c => this.keys[c]) ? 1 : 0; }
    hit(...codes) { return codes.some(c => this.pressed[c]) ? 1 : 0; } // touche appuyée à l'instant (pas maintenue)
    async configure(jeu) {
      const setup = D2J.normaliser(jeu); this.setup = setup; this.raw = jeu;
      this.sounds.sons = setup.sons || {};
      const one = async src => { if (!src) return null; try { return await D2J.loadImg(src); } catch (e) { (this.missing ||= []).push(e.message); return null; } };
      const many = async list => (await Promise.all((list || []).map(one))).filter(Boolean);
      this.missing = [];
      const ennemis = await Promise.all(setup.ennemis.map(async e => { const o = isObj(e) ? e : { image: e }; const img = await one(o.image); return img && { ...o, img }; }));
      const tuiles = {};
      for (const [k, v] of Object.entries(setup.tuiles || {})) if (v && v.image) tuiles[k] = await one(v.image);
      const [heros, objets, decor, attaque, saut, touche, projectile, epee, projEnnemi, bossImg, niveaux] = await Promise.all([
        many(setup.heros), many(setup.objets), one(setup.decor), many(setup.animations.attaque), many(setup.animations.saut), many(setup.animations.touche),
        one(setup.combat.projectile), one(setup.combat.epee), one(setup.combat.projectileEnnemi), one(setup.boss && setup.boss.image),
        Promise.all(setup.niveaux.map(n => one(n.decor))),
      ]);
      const E = setup.ecrans || {}, [eTitre, ePerdu, eGagne] = await Promise.all(["titre", "perdu", "gagne"].map(k => one(E[k] && E[k].image)));
      await this.loadModules(setup.modules);
      if (this.setup !== setup) return; // une configuration plus récente est arrivée entre-temps
      this.imgs = { heros, objets, ennemis: ennemis.filter(Boolean), decor, anims: { attaque, saut, touche }, projectile, epee, projEnnemi, boss: bossImg, tuiles, niveaux, ecrans: { titre: eTitre, perdu: ePerdu, gagne: eGagne } };
      this.ready = heros.length > 0;
      this._static = null; this._tiles = null;
      this.reset();
    }
    async loadModules(list) { // relit chaque module : s'il a changé, l'ancienne version est retirée et la nouvelle chargée
      const want = new Set(list || []), code = D2J._modulesCode ||= new Map();
      for (const src of [...code.keys()]) if (!want.has(src)) { D2J.oublierModule(src); code.delete(src); }
      for (const src of want) {
        let text;
        try { const r = await fetch(src, { cache: "no-store" }); if (!r.ok) throw 0; text = await r.text(); }
        catch { (this.missing ||= []).push("module introuvable : " + src); continue; }
        if (code.get(src) === text) continue;
        D2J.oublierModule(src); code.set(src, text);
        D2J._source = src;
        try { (0, eval)(text + "\n//# sourceURL=" + location.origin + src); }
        catch (e) { (this.missing ||= []).push(`le module ${src} a une erreur : ${e.message}`); console.error(e); }
        D2J._source = undefined;
      }
    }
    get R() { return this.setup.reglages; }
    get plat() { return this.setup.type === "plateforme"; }
    get pixelStyle() { const S = this.setup.style; return S && S.mode === "pixel" ? S : null; }
    reset() {
      if (!this.ready) return;
      const R = this.R;
      this.score = 0; this.vies = R.vies; this.state = "pret"; this.particles = []; this.floats = []; this.shake = 0;
      this.speedMul = 1; this.enemyMul = 1; this.endTimer = 0; this.timeScale = 1; this.slowT = 0; this.flashT = 0; this.bannerT = 0;
      this.levelIndex = 0; this.armeBonus = 0; this.totalTime = 0; this.morts = 0;
      this.sounds.stopMusic();
      this.startLevel(0);
      this.emit("reset");
    }
    start() { this.state = "jeu"; this.sounds.startMusic(this.musicFor()); this.emit("start"); }
    togglePause() {
      this.state = this.state === "pause" ? "jeu" : "pause";
      if (this.sounds.ac) this.state === "pause" ? this.sounds.ac.suspend() : this.sounds.ac.resume();
    }
    musicFor() { const n = this.level; return (n && n.musique) || this.setup.musique; }
    get level() { return this.setup.niveaux[this.levelIndex] || null; }
    startLevel(i) {
      this.levelIndex = i; this.scoreDebutNiveau = this.score; this.mortT = 0;
      this.fired = new Set(); this.prevTouch = new Set(); this.prevCond = new Map(); this.levelTime = 0;
      this.chrono = this.R.chrono || 0; this.projectiles = []; this.slashes = []; this.bossActor = null;
      this.buildWorld(); // monde.js : murs, plateformes, caméra, points d'apparition
      const R = this.R, T = D2J.T;
      this.hero = new Actor("heros", this.imgs.heros, H * R.tailleHeros / 100, { anims: this.imgs.anims, pv: 1 });
      const st = this.world.start; this.hero.x = st.x; this.hero.y = st.y; this.hero.onGround = true;
      this.objets = []; this.ennemis = [];
      const sp = this.world.spawns;
      if (this.imgs.objets.length) {
        if (sp) sp.objets.forEach(p => this.objets.push(this.spawn("objet", p)));
        else for (let i = 0; i < R.nbObjets; i++) this.objets.push(this.spawn("objet"));
      }
      if (this.imgs.ennemis.length) {
        if (sp) sp.ennemis.forEach(p => this.ennemis.push(this.spawn("ennemi", p)));
        else for (let i = 0; i < R.nbEnnemis; i++) this.ennemis.push(this.spawn("ennemi"));
      }
      if (sp && sp.boss.length && this.imgs.boss) sp.boss.forEach(p => this.spawnBoss(p));
      if (sp) sp.vies.forEach(p => this.objets.push(this.spawn("vie", p)));
      this.allTaken = false;
      this.snapCamera();
      if (i > 0 || this.setup.niveaux.length > 1) this.banner(this.level && this.level.nom ? this.level.nom : "Niveau " + (i + 1), 1.8);
      this.emit("niveau", { index: i });
    }
    mourir() { // le héros éclate, puis le niveau recommence depuis le début
      const hero = this.hero; if (this.mortT > 0 || this.state !== "jeu") return;
      this.mortT = .7; hero.mort = true; this.morts = (this.morts || 0) + 1;
      this.preset("explosion", hero.x, hero.y - hero.h / 2); this.shake = .3; this.sounds.play("aie");
      this.emit("mort", { morts: this.morts });
    }
    recommencer() {
      const keep = { vies: this.vies, morts: this.morts, score: this.scoreDebutNiveau ?? this.score };
      this.startLevel(this.levelIndex); Object.assign(this, keep); this.scoreDebutNiveau = this.score; this.mortT = 0;
    }
    nextLevel() {
      if (this.levelIndex + 1 >= this.setup.niveaux.length) return this.win();
      this.sounds.play("niveau");
      const keep = { score: this.score, vies: this.vies };
      this.startLevel(this.levelIndex + 1);
      Object.assign(this, keep); this.scoreDebutNiveau = this.score;
      this.sounds.startMusic(this.musicFor());
    }
    spawn(role, at) {
      const R = this.R;
      let a;
      if (role === "objet") a = new Actor("objet", [pick(this.imgs.objets)], H * R.tailleObjets / 100);
      else if (role === "vie") { a = new Actor("objet", [this.heartImg()], H * .07); a.coeur = true; }
      else {
        const e = pick(this.imgs.ennemis), pv = e.pv || R.pvEnnemis || 1;
        a = new Actor("ennemi", [e.img], H * (e.taille || R.tailleEnnemis) / 100,
          { pv, pvMax: pv, comportement: e.comportement || null, vitesse: e.vitesse ? e.vitesse / (R.vitesseEnnemis || 4) : 1,
            tir: e.tir === true ? 2.5 : +e.tir || (this.setup.combat.ennemisTirent ? 3 : 0), nom: e.nom || "", tirT: rand(1, 3) });
        if (a.comportement === "vole") a.flying = true;
      }
      if (at) { a.x = at.x; a.y = at.y; a.home = { x: at.x, y: at.y }; if (role !== "ennemi") a.y -= 8; }
      else this.place(a);
      return a;
    }
    heartImg() { // un cœur dessiné à la main… par le moteur
      if (!this._heart) {
        const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
        g.font = "56px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("❤️", 32, 36);
        c.naturalWidth = 64; c.naturalHeight = 64; this._heart = c;
      }
      return this._heart;
    }

    /* --- la boucle */
    update(dt) {
      D2J.PIX = this.pixelStyle;
      if (this.slowT > 0) { this.slowT -= dt; this.timeScale = .35; } else this.timeScale = 1;
      dt *= this.timeScale;
      this.updateEffects(dt); // effets.js
      for (const a of [this.hero, ...this.objets, ...this.ennemis]) a.animate(dt);
      if (this.bannerT > 0) this.bannerT -= dt;
      if (this.state === "gagne" || this.state === "perdu") this.endTimer += dt;
      if (this.state !== "jeu") { this.pressed = {}; this.updateCamera(dt); return; }
      this.levelTime += dt; this.totalTime += dt;
      if (this.chrono > 0) { this.chrono -= dt; if (this.chrono <= 0) this.chrono = -1; }

      this.updateHero(dt);
      this.updateCombat(dt);   // combat.js : attaques, projectiles
      this.updateEnemies(dt);  // combat.js : déplacements des ennemis
      this.updateRules();
      for (const m of D2J.MODULES) if (m.update) try { m.update(this, dt); } catch (e) { console.error(e); }
      this.objets = this.objets.filter(a => a.alive); this.ennemis = this.ennemis.filter(a => a.alive);
      if (this.vies <= 0 && this.state === "jeu") this.lose();
      this.updateCamera(dt);
      this.pressed = {};
    }
    updateHero(dt) {
      if (this.mortT > 0) { this.mortT -= dt; if (this.mortT <= 0) this.recommencer(); return; }
      const R = this.R, hero = this.hero;
      const speed = (70 + R.vitesse * 42) * this.speedMul;
      hero.frameTime = .6 / (R.vitesseMarche || 5); // vitesse de l'animation de marche
      const dx = this.key("ArrowRight", "KeyD") - this.key("ArrowLeft", "KeyA", "KeyQ");
      if (dx) hero.facing = dx;
      if (this.plat) {
        hero.vx = dx * speed + hero.kbx; hero.moving = dx !== 0 && hero.onGround;
        if (dx) { hero.dirX = dx; hero.dirY = 0; }
        if ((this.key("Space", "ArrowUp", "KeyW", "KeyZ") || this.hit("Space", "ArrowUp", "KeyW", "KeyZ")) && hero.onGround) {
          hero.vy = -(420 + R.saut * 75); hero.onGround = false; hero.inAir = true; this.sounds.play("saut"); this.emit("saut");
          if (this.setup.effets.poussiere !== false) this.preset("poussiere", hero.x, hero.y);
        }
        const wasAir = !hero.onGround;
        this.physics(hero, dt); // monde.js
        if (wasAir && hero.onGround) { hero.inAir = false; if (this.setup.effets.poussiere !== false) this.preset("poussiere", hero.x, hero.y); }
      } else {
        const dy = this.key("ArrowDown", "KeyS") - this.key("ArrowUp", "KeyW", "KeyZ");
        const n = Math.hypot(dx, dy) || 1;
        hero.moving = dx !== 0 || dy !== 0;
        if (hero.moving) { hero.dirX = dx / n; hero.dirY = dy / n; }
        this.moveTopDown(hero, (dx / n * speed + hero.kbx) * dt, (dy / n * speed * .75 + hero.kby) * dt); // monde.js
      }
      hero.kbx *= Math.pow(.002, dt); hero.kby *= Math.pow(.002, dt);
      hero.h += (H * R.tailleHeros / 100 * (hero.scale || 1) - hero.h) * Math.min(1, dt * 8);
    }

    /* --- les règles : chaque condition se déclenche une fois, au moment où elle devient vraie */
    updateRules() {
      if (this.mortT > 0) return;
      const hero = this.hero, now = new Set(), hit = new Map();
      const touches = a => { if (!hit.has(a.id)) hit.set(a.id, a.alive && D2J.touching(hero, a)); return hit.get(a.id); };
      const rules = this.rulesWithDefaults();
      rules.forEach((r, i) => {
        if (r.si === "touche-objet" || r.si === "touche-ennemi") {
          const group = r.si === "touche-objet" ? this.objets.filter(o => !o.coeur) : [...this.ennemis, ...this.projectiles.filter(p => p.enemy)];
          for (const a of group) {
            if (r.si === "touche-ennemi" && (hero.inv > 0 || a.dying)) continue;
            if (!touches(a)) continue;
            const k = i + ":" + a.id; now.add(k);
            if (!this.prevTouch.has(k)) this.apply(r.alors, a);
          }
          return;
        }
        if (r.si === "ennemi-vaincu" || r.si === "boss-vaincu") return; // déclenchées par combat.js
        const v = this.conditionTrue(r);
        const was = this.prevCond.get(i) || false; this.prevCond.set(i, v);
        if (v && !was) this.apply(r.alors, null);
      });
      // les cœurs posés sur la carte
      for (const o of this.objets) if (o.coeur && touches(o)) { o.alive = false; this.vies++; this.float("❤️", hero); this.sounds.play("bonus"); }
      this.prevTouch = now;
    }
    conditionTrue(r) {
      switch (r.si) {
        case "score": return this.score >= (r.n || 10);
        case "temps": return this.levelTime >= (r.n || 30);
        case "vies": return this.vies === (r.n ?? 1);
        case "chrono-fini": return this.chrono < 0;
        case "tous-objets": return this.imgs.objets.length > 0 && this.objets.filter(o => !o.coeur).length === 0;
        case "porte": return this.onDoor();             // monde.js
        case "touche-piege": return this.hero.inv <= 0 && this.onHazard(); // monde.js
        default: { const c = D2J.CONDITIONS_MAISON[r.si]; return !!(c && c.fn(this, r)); }
      }
    }
    rulesWithDefaults() { // ce que fait le jeu quand aucune règle n'est écrite pour une situation
      if (this._rulesFor === this.setup.regles && this._rulesLevel === this.levelIndex) return this._rules;
      const R = this.setup.regles.slice(), has = c => R.some(r => r.si === c), w = this.world;
      if (w.doors.length && !has("porte")) R.push({ si: "porte", alors: ["niveau-suivant"], auto: true });
      if (w.hazards.length && !has("touche-piege")) R.push({ si: "touche-piege", alors: ["vie-1", "tremble"], auto: true });
      if (this.R.chrono > 0 && !has("chrono-fini")) R.push({ si: "chrono-fini", alors: ["perdu"], auto: true });
      this._rulesFor = this.setup.regles; this._rulesLevel = this.levelIndex; this._rules = R;
      return R;
    }
    fire(cond, other) { // pour les conditions déclenchées par un événement (ennemi vaincu…)
      for (const r of this.setup.regles) if (r.si === cond) this.apply(r.alors, other);
      this.emit(cond, other);
    }
    apply(effects, other) {
      const at = other || this.hero, hero = this.hero;
      for (const fx of effects) {
        let m;
        if ((m = /^point([+-]\d+)$/.exec(fx))) { this.addScore(+m[1], at); continue; }
        if ((m = /^vie([+-]\d+)$/.exec(fx))) { const n = +m[1]; if (n < 0) this.hurt(-n, other); else { this.vies += n; this.float("❤️", hero); } continue; }
        if (fx.startsWith("son:")) { this.sounds.play(fx.slice(4)); continue; }
        if (fx.startsWith("texte:")) { this.banner(fx.slice(6), 2.2); continue; }
        if (fx.startsWith("musique:")) { this.sounds.startMusic(fx.slice(8)); continue; }
        switch (fx) {
          case "ailleurs": if (other) { if (other.role === "tir") other.alive = false; else this.place(other); } break;
          case "disparait": if (other) { other.alive = false; this.preset("fumee", other.x, other.y - other.h / 2); } break;
          case "son": this.sounds.play(other && (other.role === "ennemi" || other.enemy) ? "aie" : "miam"); break;
          case "confettis": this.burst(at.x, at.y - at.h / 2, 40); break;
          case "etincelles": case "explosion": case "fumee": case "coeurs": this.preset(fx, at.x, at.y - (at.h || 0) / 2); if (fx === "explosion") this.sounds.play("preset:explosion"); break;
          case "tremble": this.shake = .35; break;
          case "recommence": this.mourir(); break;
          case "flash": this.flashT = .35; break;
          case "ralenti": this.slowT = 1.6; break;
          case "invincible": hero.inv = 5; this.float("🛡️", hero, "#1971c2"); break;
          case "arme+": this.armeBonus++; this.float("🗡️+", hero, "#1971c2"); this.sounds.play("bonus"); break;
          case "grandit": hero.scale = Math.min(2.2, (hero.scale || 1) * 1.12); break;
          case "retrecit": hero.scale = Math.max(.4, (hero.scale || 1) / 1.12); break;
          case "accelere": this.speedMul = Math.min(2.5, this.speedMul * 1.1); break;
          case "ennemi+1": if (this.imgs.ennemis.length && this.ennemis.length < 14) this.ennemis.push(this.spawn("ennemi")); break;
          case "objet+1": if (this.imgs.objets.length && this.objets.length < 30) this.objets.push(this.spawn("objet")); break;
          case "ennemis-vite": this.enemyMul = Math.min(3, this.enemyMul * 1.15); break;
          case "boss": if (!this.bossActor && this.imgs.boss) this.spawnBoss(); break;
          case "niveau-suivant": if (this.state === "jeu") this.nextLevel(); break;
          case "gagne": this.win(); break;
          case "perdu": this.lose(); break;
          default: { const e = D2J.EFFETS_MAISON[fx]; if (e) try { e.fn(this, other); } catch (err) { console.error(err); } }
        }
      }
    }
    hurt(n, from) {
      const hero = this.hero;
      this.vies -= n; hero.inv = 1.3; this.float("💔", hero); this.emit("aie", from);
      if (from && from.x !== undefined) { const d = Math.sign(hero.x - from.x) || -hero.facing; hero.kbx = d * 380; if (!this.plat) hero.kby = Math.sign(hero.y - from.y) * 200; else if (hero.onGround) { hero.vy = -320; hero.onGround = false; } }
      if (from && from.enemy) from.alive = false;
      if (!from && this.plat) { hero.vy = -560; hero.onGround = false; hero.inAir = true; } // les piques font rebondir
    }
    win() { if (this.state !== "jeu") return; this.state = "gagne"; this.endTimer = 0; this.sounds.stopMusic(); this.sounds.play("gagne"); for (let i = 0; i < 5; i++) this.burst(this.cam.x + rand(100, W - 100), this.cam.y + rand(80, 300), 40); this.emit("gagne"); }
    lose() { if (this.state !== "jeu") return; this.state = "perdu"; this.endTimer = 0; this.sounds.stopMusic(); this.sounds.play("perdu"); this.emit("perdu"); }
    addScore(n, at) { this.score += n; this.float((n > 0 ? "+" : "") + n, at, n > 0 ? "#f08c00" : "#868e96"); }
    float(text, at, color = "#e03131") { this.floats.push({ text, x: at.x, y: at.y - (at.h || 0), life: .9, color }); }
    banner(text, t = 1.6) { this.bannerText = text; this.bannerT = t; this.bannerMax = t; }
    emit(name, data) { for (const m of D2J.MODULES) if (m.event) try { m.event(this, name, data); } catch (e) { console.error(e); } }

    /* --- le dessin : fond (fixe), monde (suit la caméra), puis l'interface */
    draw() {
      const S = D2J.PIX = this.pixelStyle, c = this.ctx, cam = this.cam;
      const sh = this.shake > 0 ? () => rand(-8, 8) * this.shake * 3 : () => 0;
      c.fillStyle = "#000"; c.fillRect(0, 0, W, H);
      if (!S) {
        c.save(); c.translate(sh(), sh());
        this.background(c);
        c.save(); c.translate(-Math.round(cam.x), -Math.round(cam.y));
        this.drawTiles(c, null); this.drawActors(c, null); this.drawCombat(c, null); this.drawParticles(c, null);
        for (const m of D2J.MODULES) if (m.draw) try { m.draw(this, c); } catch (e) { console.error(e); }
        c.restore();
        this.drawWeather(c, null);
        c.restore();
      } else {
        const px = S.px, bw = Math.ceil(W / px), bh = Math.ceil(H / px);
        if (!this.low || this.low.width !== bw || this.low.height !== bh) { this.low = document.createElement("canvas"); this.low.width = bw; this.low.height = bh; }
        const g = this.low.getContext("2d");
        g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, bw, bh); g.drawImage(this.staticLayer(S, bw, bh), 0, 0);
        const cx = Math.round(cam.x / px), cy = Math.round(cam.y / px);
        const tl = this.tileLayer(S); if (tl) g.drawImage(tl, -cx, -cy);
        g.setTransform(1 / px, 0, 0, 1 / px, -cx, -cy);
        this.drawActors(g, S); this.drawCombat(g, S); this.drawParticles(g, S);
        for (const m of D2J.MODULES) if (m.draw) try { m.draw(this, g); } catch (e) { console.error(e); }
        g.setTransform(1 / px, 0, 0, 1 / px, 0, 0);
        this.drawWeather(g, S);
        c.save(); c.imageSmoothingEnabled = false;
        const snap = v => Math.round(v / px) * px;
        c.drawImage(this.low, snap(sh()), snap(sh()), bw * px, bh * px);
        c.restore();
      }
      c.save(); c.translate(-Math.round(cam.x), -Math.round(cam.y)); this.drawFloats(c); c.restore();
      this.drawFlash(c);
      this.hud(c); // ecrans.js
      for (const m of D2J.MODULES) if (m.hud) try { m.hud(this, c); } catch (e) { console.error(e); }
    }
    drawActors(g, S) {
      const actors = [...this.objets, ...this.ennemis, this.hero].filter(a => this.visible(a));
      if (!this.plat) actors.sort((a, b) => a.y - b.y);
      for (const a of actors) {
        const shadow = !this.plat || (a.role !== "objet" && !a.flying);
        if (S) a.drawPixel(g, S.px, S, shadow); else a.draw(g, shadow);
      }
    }
    visible(a) { const cam = this.cam, m = 300; return a.x > cam.x - m && a.x < cam.x + W + m && a.y > cam.y - m && a.y < cam.y + H + m * 2; }
    staticLayer(S, bw, bh) { // le fond en gros pixels, recalculé seulement si le style ou le décor change
      const decor = this.decorImg(), key = [S.px, S.palette, this.plat, this.world.kind, decor ? decor.src : ""].join("|");
      if (this._static && this._static.key === key) return this._static.c;
      const c = document.createElement("canvas"); c.width = bw; c.height = bh;
      const g = c.getContext("2d"); g.imageSmoothingEnabled = false;
      const d = decor && D2J.pixelize(decor, bw, bh, S, true);
      g.setTransform(bw / W, 0, 0, bh / H, 0, 0); // couvre toute la petite image, bords compris
      this.background(g, S.palette === "console" ? D2J.BG.console : D2J.BG.dessin, d === decor ? d : null);
      if (d && d !== decor) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(d, 0, 0); }
      g.globalCompositeOperation = "destination-over"; g.setTransform(1, 0, 0, 1, 0, 0); // aucun trou transparent
      g.fillStyle = D2J.BG.dessin.grass[0]; g.fillRect(0, 0, bw, bh); g.globalCompositeOperation = "source-over";
      try { D2J.quantizeCanvas(c, S, !decor); } catch {}  // pas de trame sur un décor peint : ça ferait du bruit
      this._static = { key, c };
      return c;
    }
    drawFloats(g) {
      g.textAlign = "center"; g.textBaseline = "alphabetic"; g.font = "800 30px ui-rounded, system-ui, sans-serif";
      for (const f of this.floats) { g.globalAlpha = Math.min(1, f.life * 2); g.lineWidth = 5; g.strokeStyle = "#fff"; g.strokeText(f.text, f.x, f.y); g.fillStyle = f.color; g.fillText(f.text, f.x, f.y); }
      g.globalAlpha = 1;
    }
    drawEmpty() {
      const g = this.ctx; g.fillStyle = "#fffdf8"; g.fillRect(0, 0, W, H);
      g.fillStyle = "#7a7064"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "700 26px ui-rounded, system-ui, sans-serif"; g.fillText("Choisis un héros dans « Mes dessins » →", W / 2, H / 2 - 16);
      g.font = "18px ui-rounded, system-ui, sans-serif"; g.fillText("ou ajoute la photo d'un dessin", W / 2, H / 2 + 22);
    }
  }
  D2J.Game = Game;
  D2J.mix = methods => Object.assign(Game.prototype, methods);
  D2J.play = async (canvas, setup) => { const g = new Game(canvas); await g.configure(setup); canvas.focus(); return g; };
})(window.D2J);
