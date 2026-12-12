/* dessin2jeu · moteur · monde
   Les niveaux sont des cartes en texte, une lettre par case de 60 px (un écran = 16 × 9 cases) :
     .  vide            #  mur / bloc         =  plateforme (on passe dessous)   ^  piques
     ~  eau             P  porte (sortie)     H  départ du héros                  o  objet
     e  ennemi          B  boss               v  cœur (une vie)                   *  objet
   Sans niveau, on garde l'ancien terrain : un pré (vue de dessus) ou des plateformes (vue de côté).
   La caméra suit le héros quand la carte est plus grande que l'écran. */
"use strict";
(D2J => {
  const { W, H, T, rand, pick, clamp } = D2J;
  const DEFAULT_PLATFORMS = [ // y = dessus de la plateforme
    { x: 0, y: H - 26, w: W, h: 26, kind: "sol" },
    { x: 90, y: 395, w: 230 }, { x: 410, y: 320, w: 200 }, { x: 700, y: 400, w: 210 },
    { x: 590, y: 200, w: 180 }, { x: 180, y: 215, w: 170 },
  ].map(p => ({ h: 22, kind: "plateforme", oneWay: true, ...p, ...(p.kind === "sol" ? { oneWay: false } : {}) }));
  const SOLID = "#~", ONEWAY = "=";
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  D2J.mix({
    buildWorld() {
      const lvl = this.level;
      if (!lvl || !Array.isArray(lvl.carte) || !lvl.carte.length) {
        this.world = this.plat
          ? { kind: "plat", w: W, h: H, solids: DEFAULT_PLATFORMS, hazards: [], doors: [], grid: null, spawns: null, start: { x: W / 2, y: H - 26 } }
          : { kind: "dessus", w: W, h: H, solids: [], hazards: [], doors: [], grid: null, spawns: null, start: { x: W / 2, y: H - 40 }, open: true };
        return;
      }
      const rows = lvl.carte.map(String), cols = Math.max(...rows.map(r => r.length));
      const grid = rows.map(r => r.padEnd(cols, "."));
      const w = cols * T, h = rows.length * T;
      const world = { kind: this.plat ? "plat-niveau" : "dessus-niveau", w, h, grid, cols, rows: rows.length, solids: [], hazards: [], doors: [],
        spawns: { objets: [], ennemis: [], boss: [], vies: [] }, start: { x: T * 1.5, y: h - T }, free: [] };
      const at = (x, y) => (grid[y] || "")[x] || (this.plat && y >= grid.length ? "." : "#");
      for (let y = 0; y < grid.length; y++) {
        let run = null;
        const flush = () => { if (run) { world.solids.push(run); run = null; } };
        for (let x = 0; x <= cols; x++) {
          const ch = x < cols ? grid[y][x] : null;
          const kind = ch === "#" ? "bloc" : ch === "~" ? (this.plat ? null : "eau") : ch === "=" ? "plateforme" : null;
          if (kind && run && run.kind === kind) run.w += T;
          else { flush(); if (kind) run = { x: x * T, y: y * T, w: T, h: kind === "plateforme" ? T * .35 : T, kind, oneWay: kind === "plateforme" && this.plat }; }
          if (ch === null) continue;
          const cx = x * T + T / 2, foot = (y + 1) * T;
          if (ch === "^") world.hazards.push({ x: x * T + 6, y: y * T + T * .45, w: T - 12, h: T * .55 });
          if (ch === "~" && this.plat) world.hazards.push({ x: x * T, y: y * T + T * .3, w: T, h: T * .7, eau: true });
          if (ch === "P") world.doors.push({ x: x * T + 8, y: y * T, w: T - 16, h: T });
          if (ch === "H") world.start = { x: cx, y: foot };
          if (ch === "o" || ch === "*") world.spawns.objets.push({ x: cx, y: foot - (this.plat ? T * .2 : 0) });
          if (ch === "e") world.spawns.ennemis.push({ x: cx, y: foot });
          if (ch === "B") world.spawns.boss.push({ x: cx, y: foot });
          if (ch === "v") world.spawns.vies.push({ x: cx, y: foot - (this.plat ? T * .2 : 0) });
          // cases libres où un objet peut réapparaître (posé sur quelque chose en vue de côté)
          if (!"#~=^P".includes(ch) && (!this.plat || "#=".includes(at(x, y + 1)))) world.free.push({ x: cx, y: foot });
        }
        flush();
      }
      this.world = world;
    },
    decorImg() { return (this.imgs.niveaux && this.imgs.niveaux[this.levelIndex]) || this.imgs.decor; },

    /* --- déplacements */
    physics(a, dt) { // gravité + murs + plateformes (vue de côté)
      const g = 2200 * (this.R.gravite || 5) / 5, world = this.world;
      if (!a.flying) a.vy = Math.min(a.vy + g * dt, 1500);
      // horizontal : le corps bute contre les blocs
      a.x += a.vx * dt;
      let b = a.body(); b = { x: b.x, y: b.y + 2, w: b.w, h: b.h - 4 };
      for (const s of world.solids) {
        if (s.oneWay || !overlap(b, s)) continue;
        if (a.x < s.x + s.w / 2) a.x -= b.x + b.w - s.x; else a.x += s.x + s.w - b.x;
        a.hitWall = true; b = a.body(); b = { x: b.x, y: b.y + 2, w: b.w, h: b.h - 4 };
      }
      const half = a.body().w / 2;
      if (a.x < half) { a.x = half; a.hitWall = true; }
      if (a.x > world.w - half) { a.x = world.w - half; a.hitWall = true; }
      // vertical : on atterrit sur le dessus, on se cogne la tête dessous
      const prev = a.y, bh = a.body().h; a.y += a.vy * dt; a.onGround = false;
      const bx = a.body(), feetX0 = bx.x + bx.w * .1, feetX1 = bx.x + bx.w * .9;
      for (const s of world.solids) {
        if (feetX1 <= s.x || feetX0 >= s.x + s.w) continue;
        if (a.vy >= 0 && prev <= s.y + 1 && a.y >= s.y) { a.y = s.y; a.vy = 0; a.onGround = true; a.platform = s; }
        else if (!s.oneWay && a.vy < 0 && prev - bh >= s.y + s.h - 1 && a.y - bh < s.y + s.h) { a.y = s.y + s.h + bh; a.vy = 0; }
      }
      if (a.onGround && a.role === "heros" && this.groundAhead(a, 1, T * .75) && this.groundAhead(a, -1, T * .75)) a.safe = { x: a.x, y: a.y }; // un endroit sûr, pas au bord du vide
      if (a.y > world.h + 250) { // tombé dans un trou
        if (a.role === "heros") {
          if (world.kind === "plat") { a.y = world.solids[0].y; a.vy = 0; }
          else {
            const regles = this.rulesWithDefaults().filter(r => r.si === "touche-piege");
            if (regles.length) regles.forEach(r => this.apply(r.alors, null)); else this.hurt(1, null);
            if (this.mortT > 0) { a.vy = 0; return; } // il recommence le niveau
            const s = a.safe || world.start; a.x = s.x; a.y = s.y - 4; a.vy = 0; a.kbx = 0; this.snapCamera();
          }
        } else a.alive = false;
      }
    },
    moveTopDown(a, dx, dy) { // vue de dessus : les pieds butent contre les murs
      const world = this.world;
      if (world.open) {
        a.x = clamp(a.x + dx, a.w / 2, W - a.w / 2);
        a.y = clamp(a.y + dy, H * .3 + a.h * .3, H - 6);
        return;
      }
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (T / 4)));
      for (let i = 0; i < steps; i++) {
        a.x += dx / steps; let f = a.feet();
        for (const s of world.solids) if (overlap(f, s)) { a.x += dx > 0 ? s.x - (f.x + f.w) : s.x + s.w - f.x; a.hitWall = true; f = a.feet(); }
        a.y += dy / steps; f = a.feet();
        for (const s of world.solids) if (overlap(f, s)) { a.y += dy > 0 ? s.y - (f.y + f.h) : s.y + s.h - f.y; a.hitWall = true; f = a.feet(); }
      }
      a.x = clamp(a.x, a.feet().w / 2, world.w - a.feet().w / 2);
      a.y = clamp(a.y, a.feet().h, world.h);
    },
    place(a) { // une position au hasard, pas trop près du héros
      const world = this.world;
      for (let k = 0; k < 20; k++) {
        if (world.free) {
          const p = pick(world.free); a.x = p.x; a.y = p.y - (a.role === "objet" && this.plat ? T * .2 : 0);
        } else if (this.plat) {
          const plats = world.solids.filter(p => a.role !== "ennemi" || p.w > a.w + 20);
          const p = pick(plats.length ? plats : world.solids);
          a.platform = p; a.x = rand(p.x + a.w / 2 + 4, Math.max(p.x + a.w / 2 + 5, p.x + p.w - a.w / 2 - 4)); a.y = p.y;
          if (a.role === "objet") a.y = p.y - 8;
        } else {
          a.x = rand(60, W - 60); a.y = rand(H * .38 + a.h * .5, H - 16); a.target = null;
        }
        if (!this.hero || Math.hypot(a.x - this.hero.x, a.y - this.hero.y) > 220) break;
      }
      a.vy = 0;
    },
    onDoor() { const f = this.plat ? this.hero.body() : this.hero.feet(); return this.world.doors.some(d => overlap(f, d)); },
    onHazard() { const f = this.hero.feet(); return this.world.hazards.some(d => overlap(f, d)); },
    solidAtPoint(x, y) { return this.world.solids.some(s => !s.oneWay && x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h); },
    groundAhead(a, dir, marge = 4) { // y a-t-il du sol juste devant ? (pour que les ennemis ne tombent pas)
      const x = a.x + dir * (a.body().w / 2 + marge);
      return this.world.solids.some(s => x >= s.x && x < s.x + s.w && Math.abs(s.y - a.y) < 6);
    },

    /* --- caméra */
    camTarget() {
      const h = this.hero, world = this.world;
      let x = h.x - W / 2, y = this.plat ? h.y - H * .62 : h.y - h.h / 2 - H / 2;
      x = world.w <= W ? (world.w - W) / 2 : clamp(x, 0, world.w - W);
      y = world.h <= H ? (world.h - H) / 2 : clamp(y, 0, world.h - H);
      return { x, y };
    },
    snapCamera() { this.cam = this.camTarget(); },
    updateCamera(dt) {
      const t = this.camTarget(), k = Math.min(1, dt * 7);
      this.cam.x += (t.x - this.cam.x) * k; this.cam.y += (t.y - this.cam.y) * k;
      const S = this.pixelStyle; if (S) { this.cam.x = Math.round(this.cam.x / S.px) * S.px; this.cam.y = Math.round(this.cam.y / S.px) * S.px; }
    },

    /* --- dessin du fond (fixe) et des cases (suivent la caméra) */
    background(g, C = D2J.BG.dessin, decor = this.decorImg()) {
      // le fond est toujours peint en entier (sinon l'image d'avant reste à l'écran),
      // puis le décor par-dessus : un dessin détouré laisse voir le ciel à travers
      g.fillStyle = C.grass[0]; g.fillRect(0, 0, W, H);
      if (this.world.kind === "dessus-niveau") { // vue de dessus avec une carte : tout l'écran est du sol
        const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, C.grass[0]); gr.addColorStop(1, C.grass[1]);
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
      } else {
        const horizon = this.plat ? H * .72 : H * .38;
        let gr = g.createLinearGradient(0, 0, 0, horizon); gr.addColorStop(0, C.sky[0]); gr.addColorStop(1, C.sky[1]);
        g.fillStyle = gr; g.fillRect(0, 0, W, horizon);
        if (this.plat) { // collines
          g.fillStyle = C.hills; g.beginPath(); g.moveTo(0, horizon);
          for (let x = 0; x <= W; x += 40) g.lineTo(x, horizon - 40 - Math.sin(x / 130) * 30);
          g.lineTo(W, H); g.lineTo(0, H); g.fill();
        }
        gr = g.createLinearGradient(0, horizon, 0, H); gr.addColorStop(0, C.grass[0]); gr.addColorStop(1, C.grass[1]);
        g.fillStyle = gr; g.fillRect(0, horizon + (this.plat ? 30 : 0), W, H);
      }
      if (decor) {
        const s = Math.max(W / decor.naturalWidth, H / decor.naturalHeight);
        g.drawImage(decor, (W - decor.naturalWidth * s) / 2, (H - decor.naturalHeight * s) / 2, decor.naturalWidth * s, decor.naturalHeight * s);
      }
    },
    drawTiles(g, S, all = false) {
      const world = this.world;
      if (!world.grid) { if (this.plat) for (const p of world.solids) this.drawPlatform(g, p); return; }
      const cam = this.cam, x0 = all ? 0 : Math.max(0, Math.floor(cam.x / T)), x1 = all ? world.cols : Math.min(world.cols, Math.ceil((cam.x + W) / T) + 1);
      const y0 = all ? 0 : Math.max(0, Math.floor(cam.y / T)), y1 = all ? world.rows : Math.min(world.rows, Math.ceil((cam.y + H) / T) + 1);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const ch = world.grid[y][x]; if ("#=^~P".includes(ch)) this.drawTile(g, ch, x, y);
      }
    },
    drawPlatform(g, p) { // le terrain par défaut (vue de côté, sans carte)
      if (p.kind === "sol") {
        g.fillStyle = "rgba(120, 80, 40, .55)"; g.fillRect(p.x, p.y, p.w, H - p.y);
        g.fillStyle = "#69b34c"; g.fillRect(p.x, p.y - 4, p.w, 8);
        return;
      }
      g.fillStyle = "rgba(255, 255, 255, .78)"; g.strokeStyle = "rgba(60, 40, 10, .35)"; g.lineWidth = 2;
      g.beginPath(); g.roundRect(p.x, p.y, p.w, 22, 11); g.fill(); g.stroke();
      g.fillStyle = "#69b34c"; g.beginPath(); g.roundRect(p.x, p.y - 2, p.w, 8, 4); g.fill();
    },
    drawTile(g, ch, cx, cy) {
      const x = cx * T, y = cy * T, grid = this.world.grid, look = (this.setup.tuiles || {})[ch] || {}, img = this.imgs.tuiles[ch];
      const above = cy > 0 ? grid[cy - 1][cx] : ".";
      if (img) { // un dessin comme texture
        const s = Math.max(T / img.naturalWidth, T / img.naturalHeight), sw = T / s, sh = T / s;
        g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, ch === "=" ? T : T, ch === "=" ? T * .35 : T);
        return;
      }
      switch (ch) {
        case "#":
          if (this.plat) {
            g.fillStyle = look.couleur || "#a0703c"; g.fillRect(x, y, T, T);
            g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(x, y + T - 6, T, 6); g.fillRect(x + T - 4, y, 4, T);
            if (above !== "#") { g.fillStyle = look.herbe || "#69b34c"; g.fillRect(x, y, T, 12); g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(x, y, T, 3); }
          } else {
            g.fillStyle = look.couleur || "#8d7b68"; g.fillRect(x, y, T, T);
            g.fillStyle = "rgba(255,255,255,.22)"; g.fillRect(x, y, T, T * .72);
            g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, T - 2, T - 2);
          }
          break;
        case "=":
          g.fillStyle = look.couleur || "rgba(255, 255, 255, .85)"; g.strokeStyle = "rgba(60, 40, 10, .35)"; g.lineWidth = 2;
          g.beginPath(); g.roundRect(x + 1, y, T - 2, T * .35, 8); g.fill(); g.stroke();
          g.fillStyle = "#69b34c"; g.fillRect(x + 1, y - 2, T - 2, 7);
          break;
        case "^":
          g.fillStyle = look.couleur || "#adb5bd"; g.strokeStyle = "#495057"; g.lineWidth = 2;
          for (let i = 0; i < 3; i++) { const sx = x + i * T / 3; g.beginPath(); g.moveTo(sx + 2, y + T); g.lineTo(sx + T / 6, y + T * .45); g.lineTo(sx + T / 3 - 2, y + T); g.closePath(); g.fill(); g.stroke(); }
          break;
        case "~": {
          g.fillStyle = look.couleur || "#4dabf7"; g.fillRect(x, y + (this.plat ? T * .25 : 0), T, this.plat ? T * .75 : T);
          g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 3; g.beginPath();
          const wy = y + (this.plat ? T * .35 : T * .4); g.moveTo(x, wy); g.quadraticCurveTo(x + T / 4, wy - 6, x + T / 2, wy); g.quadraticCurveTo(x + 3 * T / 4, wy + 6, x + T, wy); g.stroke();
          break;
        }
        case "P":
          g.fillStyle = look.couleur || "#8b5a2b"; g.beginPath(); g.moveTo(x + 8, y + T); g.lineTo(x + 8, y + 22); g.arc(x + T / 2, y + 22, T / 2 - 8, Math.PI, 0); g.lineTo(x + T - 8, y + T); g.closePath(); g.fill();
          g.strokeStyle = "#5c3a1a"; g.lineWidth = 3; g.stroke();
          g.fillStyle = "#ffd43b"; g.beginPath(); g.arc(x + T - 18, y + T * .6, 4, 0, Math.PI * 2); g.fill();
          break;
      }
    },
    tileLayer(S) { // les cases en gros pixels (une seule image pour tout le niveau)
      const world = this.world;
      if (!world.grid && !this.plat) return null;
      const px = S.px, key = [px, S.palette, this.levelIndex, world.kind, world.w, world.h, JSON.stringify(this.setup.tuiles || {})].join("|");
      if (this._tiles && this._tiles.key === key) return this._tiles.c;
      const c = document.createElement("canvas"); c.width = Math.ceil(world.w / px); c.height = Math.ceil(world.h / px);
      const g = c.getContext("2d"); g.imageSmoothingEnabled = false; g.setTransform(1 / px, 0, 0, 1 / px, 0, 0);
      this.drawTiles(g, S, true);
      try { D2J.quantizeCanvas(c, S, false); } catch {}
      this._tiles = { key, c };
      return c;
    },
  });
})(window.D2J);
