/* dessin2jeu · moteur · combat
   Attaques du héros (épée, tir), projectiles, points de vie, comportements des ennemis, boss.
   Touches : X ou K = attaque (et Espace en vue de dessus) ; C ou L = tir quand le héros a les deux armes. */
"use strict";
(D2J => {
  const { W, H, T, rand, clamp } = D2J;

  class Shot { // un projectile : boule de feu du héros, ou tir d'un ennemi
    constructor(o) { Object.assign(this, { id: "s" + Math.random(), role: "tir", alive: true, r: 0, facing: 1, t: 0 }, o); }
    get img() { return this.image || null; }
    get w() { return this.image ? this.h * this.image.naturalWidth / this.image.naturalHeight : this.h; }
    get mirrored() { return false; }
    pix() { const S = D2J.PIX; if (!S || !this.image) return null; const p = D2J.pixelize(this.image, 0, Math.max(3, Math.round(this.h / S.px)), S); return p === this.image ? null : p; }
    box() { const w = this.w; return { x: this.x - w / 2, y: this.y - this.h / 2, w, h: this.h }; }
  }
  D2J.Shot = Shot;

  D2J.mix({
    /* --- le héros attaque */
    updateCombat(dt) {
      const C = this.setup.combat, hero = this.hero, arme = C.arme || "aucune";
      this.atkCd = (this.atkCd || 0) - dt;
      if (arme !== "aucune") {
        const primary = this.hit("KeyX", "KeyK") || (!this.plat && this.hit("Space"));
        const secondary = this.hit("KeyC", "KeyL");
        const holdShoot = this.key("KeyC", "KeyL") || (arme === "tir" && (this.key("KeyX", "KeyK") || (!this.plat && this.key("Space"))));
        const cd = Math.max(.12, .6 - (C.cadence || 5) * .045);
        if (this.atkCd <= 0) {
          if ((arme === "epee" && (primary || secondary)) || (arme === "les-deux" && primary)) { this.swing(); this.atkCd = cd; }
          else if ((arme === "tir" && (primary || holdShoot)) || (arme === "les-deux" && (secondary || holdShoot))) { this.shoot(); this.atkCd = cd; }
        }
      }
      // coups d'épée en cours
      for (const s of this.slashes) {
        s.t -= dt; const r = this.slashRect(s);
        for (const e of this.ennemis) if (!s.hit.has(e.id) && !e.dying && D2J.boxHits(r, e)) { s.hit.add(e.id); this.damage(e, (C.degats || 1) + this.armeBonus, hero); }
      }
      this.slashes = this.slashes.filter(s => s.t > 0);
      // projectiles
      for (const p of this.projectiles) {
        p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.spin) p.r += p.spin * dt;
        if (p.t > p.life || p.x < -100 || p.y < -200 || p.x > this.world.w + 100 || p.y > this.world.h + 200) { p.alive = false; continue; }
        if (this.solidAtPoint(p.x, p.y)) { p.alive = false; this.preset("fumee", p.x, p.y); continue; }
        if (!p.enemy) for (const e of this.ennemis) if (!e.dying && D2J.touching(p, e)) { p.alive = false; this.damage(e, (C.degats || 1) + this.armeBonus, p); break; }
      }
      this.projectiles = this.projectiles.filter(p => p.alive);
    },
    reach() { return this.hero.h * .55 * ((this.setup.combat.portee || 5) / 5); },
    swing() {
      const hero = this.hero, dx = this.plat ? hero.facing : hero.dirX, dy = this.plat ? 0 : hero.dirY;
      hero.attackT = hero.attackDur = .25;
      this.slashes.push({ t: .2, max: .2, dx: dx || hero.facing, dy, hit: new Set() });
      this.sounds.play("attaque"); this.emit("attaque");
    },
    slashRect(s) { // la zone que l'épée touche, devant le héros
      const hero = this.hero, R = this.reach(), cx = hero.x, cy = hero.y - hero.h * .5;
      if (this.plat) return { x: s.dx > 0 ? cx : cx - R - hero.w * .2, y: hero.y - hero.h * .95, w: R + hero.w * .2, h: hero.h * .9 };
      const mx = cx + s.dx * R * .6, my = cy + s.dy * R * .6;
      return { x: mx - R * .6, y: my - R * .6, w: R * 1.2, h: R * 1.2 };
    },
    shoot() {
      const hero = this.hero, C = this.setup.combat;
      let dx = this.plat ? hero.facing : hero.dirX, dy = this.plat ? 0 : hero.dirY;
      if (!dx && !dy) dx = hero.facing;
      const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
      const size = Math.max(18, hero.h * .24), speed = 640;
      this.projectiles.push(new Shot({ x: hero.x + dx * hero.w * .35, y: hero.y - hero.h * .55 + dy * hero.h * .2, vx: dx * speed, vy: dy * speed, h: size,
        image: this.imgs.projectile, color: C.couleur || "#ff7b00", life: .35 + (C.portee || 5) * .12, ang: Math.atan2(dy, dx), facing: dx < 0 ? -1 : 1 }));
      hero.attackT = hero.attackDur = .18;
      this.sounds.play("tir"); this.emit("tir");
    },
    damage(e, n, from) {
      e.pv -= n; e.hitT = .18;
      const d = Math.sign(e.x - (from ? from.x : this.hero.x)) || 1, kb = e.boss ? 120 : 340;
      e.kbx = d * kb; if (!this.plat && from) e.kby = Math.sign(e.y - from.y) * kb * .6; else if (this.plat && e.onGround && !e.boss) { e.vy = -260; e.onGround = false; }
      this.preset("etincelles", e.x, e.y - e.h / 2);
      if (e.pv <= 0) this.defeat(e);
      else { this.sounds.play("preset:bip"); if (e.boss && e.pv <= e.pvMax / 2 && !e.enrage) { e.enrage = true; e.vitesse *= 1.5; this.flashT = .25; this.banner("😡 " + (e.nom || "Le boss") + " est furieux !", 1.4); } }
    },
    defeat(e) {
      e.dying = .35; e.kbx = 0; e.kby = 0;
      this.preset(e.boss ? "explosion" : "fumee", e.x, e.y - e.h / 2);
      this.sounds.play("vaincu");
      if (e.boss) {
        this.slowT = 1.2; this.shake = .6; this.bossActor = null;
        for (let i = 0; i < 4; i++) setTimeout(() => this.preset("explosion", e.x + rand(-60, 60), e.y - rand(0, e.h)), i * 180);
        this.fire("boss-vaincu", e);
        if (!this.setup.regles.some(r => r.si === "boss-vaincu")) this.win(); // sans règle, battre le boss fait gagner
      } else this.fire("ennemi-vaincu", e);
    },

    /* --- les ennemis bougent */
    updateEnemies(dt) {
      const R = this.R, hero = this.hero;
      for (const e of this.ennemis) {
        if (e.dying !== undefined) { e.dying -= dt; e.h *= Math.max(0, 1 - dt * 4); e.hitT = .1; if (e.dying <= 0) e.alive = false; continue; }
        const es = (25 + R.vitesseEnnemis * 22) * this.enemyMul * (e.vitesse || 1);
        const dx = hero.x - e.x, dy = (hero.y - hero.h / 2) - (e.y - e.h / 2), dist = Math.hypot(dx, dy);
        e.moving = true; e.hitWall = false;
        if (this.plat) this.enemyPlat(e, dt, es, dx, dy, dist); else this.enemyTop(e, dt, es, dx, dy, dist);
        e.kbx *= Math.pow(.003, dt); e.kby *= Math.pow(.003, dt);
        // tir
        if (e.tir > 0) {
          e.tirT -= dt;
          if (e.tirT <= 0 && dist < 760 && this.visible(e)) {
            e.tirT = e.tir * (e.enrage ? .6 : 1) * rand(.8, 1.2);
            const n = e.boss ? 3 : 1;
            for (let i = 0; i < n; i++) {
              const a = Math.atan2(dy, dx) + (i - (n - 1) / 2) * .28, sp = e.boss ? 330 : 280, size = Math.max(16, e.h * (e.boss ? .16 : .25));
              this.projectiles.push(new Shot({ enemy: true, x: e.x + Math.cos(a) * e.w * .3, y: e.y - e.h * .5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, h: size, image: this.imgs.projEnnemi, color: "#e03131", life: 4, ang: a, facing: Math.cos(a) < 0 ? -1 : 1 }));
            }
            this.sounds.play(e.boss ? "preset:boule" : "preset:tir");
          }
        }
      }
    },
    enemyTop(e, dt, es, dx, dy, dist) { // vue de dessus
      const world = this.world, c = e.comportement || "promenade";
      let vx = 0, vy = 0;
      const toward = (k = 1) => { vx = dx / (dist || 1) * es * k; vy = dy / (dist || 1) * es * k; };
      const wander = () => {
        if (!e.target || Math.hypot(e.target.x - e.x, e.target.y - e.y) < 10 || e.stuck > .5) {
          e.stuck = 0;
          if (world.open) e.target = { x: rand(60, W - 60), y: rand(H * .38 + e.h * .5, H - 16) };
          else { const near = world.free.filter(p => Math.hypot(p.x - e.x, p.y - e.y) < 360); const p = D2J.pick(near.length ? near : world.free); e.target = p ? { x: p.x, y: p.y } : { x: e.x, y: e.y }; }
        }
        const tx = e.target.x - e.x, ty = e.target.y - e.y, d = Math.hypot(tx, ty) || 1; vx = tx / d * es; vy = ty / d * es;
      };
      switch (c) {
        case "poursuit": if (dist < 430) toward(); else wander(); break;
        case "fuit": if (dist < 300) toward(-1); else wander(); break;
        case "garde": e.moving = false; break;
        case "patrouille": { const home = e.home || (e.home = { x: e.x, y: e.y }); if (e.hitWall || Math.abs(e.x - home.x) > 170) e.dir = Math.sign(home.x - e.x) || -e.dir; vx = e.dir * es; break; }
        case "fonce":
          e.charge = (e.charge || 0) - dt;
          if (e.charge > 0) { vx = e.cvx; vy = e.cvy; }
          else if (e.charge > -1) e.moving = false;
          else if (dist < 360) { e.charge = .8; e.cvx = dx / dist * es * 3; e.cvy = dy / dist * es * 3; }
          else wander();
          break;
        case "vole": case "saute": case "promenade": default: wander();
      }
      const ox = e.x, oy = e.y;
      if (c === "vole") { e.x += (vx + e.kbx) * dt; e.y += (vy * .75 + e.kby) * dt; e.flying = true; }
      else this.moveTopDown(e, (vx + e.kbx) * dt, (vy * .75 + e.kby) * dt);
      if (Math.hypot(e.x - ox, e.y - oy) < es * dt * .3 && e.moving) e.stuck = (e.stuck || 0) + dt; else e.stuck = 0;
      if (c === "garde") e.facing = Math.sign(dx) || e.facing; else if (Math.abs(vx) > 2) e.facing = Math.sign(vx);
    },
    enemyPlat(e, dt, es, dx, dy, dist) { // vue de côté
      const c = e.comportement || "patrouille";
      if (c === "vole") {
        e.flying = true; const home = e.home || (e.home = { x: e.x, y: e.y - T });
        home.x += clamp(dx, -1, 1) * es * .35 * dt;
        e.x += ((home.x + Math.sin(e.t * 1.3) * 90) - e.x) * Math.min(1, dt * 2) + e.kbx * dt;
        e.y = home.y + Math.sin(e.t * 2.6) * 30; e.facing = Math.sign(dx) || e.facing;
        return;
      }
      let dir = e.dir;
      if (c === "garde") { dir = 0; e.moving = false; e.facing = Math.sign(dx) || e.facing; }
      else if ((c === "poursuit" && dist < 520) || (c === "fonce" && Math.abs(dy) < 80 && dist < 420)) dir = Math.sign(dx) || dir;
      e.vx = dir * es * (c === "fonce" && Math.abs(dy) < 80 && dist < 420 ? 2.6 : 1) + e.kbx;
      if (c === "saute" && e.onGround) { e.jumpT = (e.jumpT ?? rand(1, 2.5)) - dt; if (e.jumpT <= 0) { e.vy = -rand(520, 720); e.onGround = false; e.jumpT = rand(1.2, 2.8); } }
      this.physics(e, dt);
      if (dir) e.facing = dir;
      if (e.onGround && c !== "garde") {
        const chase = (c === "poursuit" || c === "fonce") && dist < 520 && Math.abs(dy) < 120;
        if (e.hitWall || (!chase && !this.groundAhead(e, e.dir))) e.dir = -e.dir;
        e.hitWall = false;
      }
    },
    spawnBoss(at) {
      const B = this.setup.boss || {}, R = this.R, pv = B.pv || 10;
      const a = new D2J.Actor("ennemi", [this.imgs.boss], H * (B.taille || 40) / 100,
        { boss: true, pv, pvMax: pv, comportement: B.comportement || (this.plat ? "saute" : "poursuit"), vitesse: (B.vitesse || 3) / (R.vitesseEnnemis || 4),
          tir: B.tir === true ? 1.8 : +B.tir || 0, tirT: 2, nom: B.nom || "Le boss" });
      if (at) { a.x = at.x; a.y = at.y; }
      else if (this.plat) { a.x = this.hero.x < this.world.w / 2 ? Math.min(this.world.w - 120, this.cam.x + W - 140) : Math.max(120, this.cam.x + 140); a.y = this.hero.y - 200; a.vy = 0; }
      else { a.x = this.hero.x < this.cam.x + W / 2 ? this.cam.x + W - 150 : this.cam.x + 150; a.y = this.cam.y + H * .6; }
      this.ennemis.push(a); this.bossActor = a;
      this.shake = .5; this.banner("⚠️ " + a.nom + " ⚠️", 2); this.sounds.play("boss");
      if (B.musique || this.sounds.music) this.sounds.startMusic(B.musique || "boss");
      return a;
    },

    /* --- dessin */
    drawCombat(g, S) {
      const hero = this.hero, px = S ? S.px : 0, snap = v => px ? Math.round(v / px) * px : v;
      for (const s of this.slashes) { // l'arc de l'épée
        const k = 1 - s.t / s.max, R = this.reach(), cx = hero.x, cy = hero.y - hero.h * .5;
        const base = this.plat ? (s.dx > 0 ? 0 : Math.PI) : Math.atan2(s.dy, s.dx), sweep = 2.2, a0 = base - sweep / 2, a = a0 + sweep * Math.min(1, k * 1.4);
        g.save(); g.globalAlpha = Math.max(0, 1 - k) * .9;
        g.fillStyle = D2J.paletteColor(this.setup.combat.couleurEpee || "#ffffff", S) || "#fff";
        g.beginPath(); g.arc(cx, cy, R, a0, a); g.arc(cx, cy, R * .55, a, a0, true); g.closePath(); g.fill();
        g.globalAlpha = 1;
        const sw = this.imgs.epee;
        if (sw) { // le dessin de l'arme, qui tourne
          const L = R * .95, sh = L, ww = sh * sw.naturalWidth / sw.naturalHeight;
          g.translate(cx, cy); g.rotate(a + Math.PI / 2); g.drawImage(S ? (D2J.pixelize(sw, 0, Math.max(4, Math.round(sh / px)), S)) : sw, -ww / 2, -sh, ww, sh);
        }
        g.restore();
      }
      for (const p of this.projectiles) {
        if (!this.visible(p)) continue;
        const im = p.pix() || p.img;
        if (im) {
          const w = p.w, h = p.h;
          g.save(); g.translate(snap(p.x), snap(p.y));
          if (p.facing < 0) g.scale(-1, 1); // une boule de feu dessinée vers la droite repart vers la gauche
          if (!this.plat && Math.abs(p.vy) > Math.abs(p.vx) * .3) g.rotate(p.facing < 0 ? Math.PI - p.ang : p.ang);
          g.drawImage(im, -w / 2, -h / 2, w, h); g.restore();
        } else { // une boule lumineuse
          const r = p.h / 2, col = D2J.paletteColor(p.color, S);
          if (S) { const s = Math.max(px, snap(p.h * .8)); g.fillStyle = col; g.fillRect(snap(p.x - s / 2), snap(p.y - s / 2), s, s); g.fillStyle = "#fff"; g.fillRect(snap(p.x - px / 2), snap(p.y - px / 2), px, px); }
          else { g.fillStyle = col; g.globalAlpha = .35; g.beginPath(); g.arc(p.x, p.y, r * 1.6, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(p.x, p.y, r * .45, 0, Math.PI * 2); g.fill(); }
        }
      }
      for (const e of this.ennemis) { // petite barre de vie au-dessus des ennemis blessés
        if (e.boss || e.pvMax <= 1 || e.pv >= e.pvMax || e.dying !== undefined) continue;
        const w = Math.max(30, e.w * .6), x = snap(e.x - w / 2), y = snap(e.y - e.h - 14), h = Math.max(px, 6);
        g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(x, y, snap(w), h);
        g.fillStyle = D2J.paletteColor("#ff6b6b", S); g.fillRect(x, y, snap(w * e.pv / e.pvMax), h);
      }
    },
  });
})(window.D2J);
