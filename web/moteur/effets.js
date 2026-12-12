/* dessin2jeu · moteur · effets
   Particules (confettis, étincelles, explosion, fumée…), météo d'ambiance, éclair blanc, ralenti. */
"use strict";
(D2J => {
  const { W, H, rand, pick } = D2J;
  const P = (o) => ({ r: 0, vr: 0, g: 900, drag: 0, grow: 0, shape: "rect", ...o, max: o.life });
  // chaque recette : (x, y) → liste de particules
  const RECETTES = D2J.PARTICULES = {
    confettis: (x, y, n = 40, colors = ["#ff6b6b", "#ffd43b", "#69db7c", "#4dabf7", "#da77f2", "#ff922b"]) =>
      Array.from({ length: n }, () => P({ x, y, vx: rand(-260, 260), vy: rand(-520, -120), r: rand(0, 6), vr: rand(-8, 8), life: rand(.7, 1.4), c: pick(colors), s: rand(5, 10) })),
    etincelles: (x, y) => Array.from({ length: 16 }, () => { const a = rand(0, Math.PI * 2), v = rand(180, 420); return P({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 300, drag: 3, life: rand(.25, .5), c: pick(["#fff3bf", "#ffd43b", "#ffa94d", "#ffffff"]), s: rand(3, 6) }); }),
    explosion: (x, y) => [
      ...Array.from({ length: 26 }, () => { const a = rand(0, Math.PI * 2), v = rand(60, 330); return P({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: -40, drag: 4, grow: 30, life: rand(.35, .7), c: pick(["#ffd43b", "#ff922b", "#fa5252", "#fff3bf"]), s: rand(8, 18), shape: "circle" }); }),
      ...Array.from({ length: 10 }, () => P({ x: x + rand(-20, 20), y: y + rand(-20, 20), vx: rand(-40, 40), vy: rand(-90, -30), g: -30, drag: 1, grow: 26, life: rand(.7, 1.2), c: pick(["#868e96", "#adb5bd", "#495057"]), s: rand(10, 18), shape: "circle", fade: .6 })),
    ],
    fumee: (x, y) => Array.from({ length: 12 }, () => P({ x: x + rand(-14, 14), y: y + rand(-10, 10), vx: rand(-40, 40), vy: rand(-80, -20), g: -20, drag: 1.5, grow: 22, life: rand(.6, 1.1), c: pick(["#dee2e6", "#ced4da", "#f1f3f5"]), s: rand(8, 16), shape: "circle", fade: .7 })),
    coeurs: (x, y) => Array.from({ length: 7 }, () => P({ x: x + rand(-30, 30), y, vx: rand(-40, 40), vy: rand(-160, -80), g: -30, life: rand(.8, 1.3), shape: "text", text: "❤️", s: rand(18, 28) })),
    etoiles: (x, y) => Array.from({ length: 9 }, () => P({ x, y, vx: rand(-220, 220), vy: rand(-380, -120), g: 500, vr: rand(-6, 6), life: rand(.7, 1.2), shape: "text", text: "⭐", s: rand(16, 26) })),
    poussiere: (x, y) => Array.from({ length: 7 }, () => P({ x: x + rand(-14, 14), y: y - 3, vx: rand(-110, 110), vy: rand(-60, -10), g: 120, drag: 4, grow: 10, life: rand(.25, .45), c: pick(["#d8c8a8", "#c8b48c", "#e9e0cc"]), s: rand(5, 9), shape: "circle", fade: .8 })),
    magie: (x, y) => Array.from({ length: 18 }, () => { const a = rand(0, Math.PI * 2), v = rand(40, 200); return P({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: -60, drag: 2, life: rand(.5, 1), c: pick(["#cc5de8", "#74c0fc", "#ffffff", "#f783ac"]), s: rand(3, 7), twinkle: true }); }),
    sang: (x, y) => Array.from({ length: 10 }, () => P({ x, y, vx: rand(-160, 160), vy: rand(-260, -60), life: rand(.3, .6), c: pick(["#7950f2", "#9775fa"]), s: rand(4, 7), shape: "circle" })), // « sang » violet de monstre, pas de gore
  };
  // météo : particules attachées à l'écran (pas au monde)
  const METEO = D2J.METEO = {
    aucune: null,
    neige: { label: "❄️ neige", rate: 40, make: () => ({ x: rand(-20, W), y: -10, vx: rand(-15, 25), vy: rand(30, 70), s: rand(2, 5), c: "#ffffff", life: 20, sway: rand(0, 6), shape: "circle" }) },
    pluie: { label: "🌧️ pluie", rate: 120, make: () => ({ x: rand(-40, W), y: -20, vx: -60, vy: rand(650, 850), s: rand(10, 18), c: "rgba(120,160,220,.7)", life: 2, shape: "line" }) },
    feuilles: { label: "🍂 feuilles", rate: 6, make: () => ({ x: rand(0, W + 100), y: -20, vx: rand(-60, -20), vy: rand(30, 60), s: rand(16, 22), text: pick(["🍂", "🍁", "🍃"]), life: 20, sway: rand(0, 6), r: rand(0, 6), vr: rand(-2, 2), shape: "text" }) },
    lucioles: { label: "✨ lucioles", rate: 3, make: () => ({ x: rand(0, W), y: rand(H * .3, H), vx: rand(-15, 15), vy: rand(-15, 15), s: rand(2.5, 4), c: "#ffe066", life: rand(3, 6), twinkle: true, shape: "circle", glow: true }) },
    bulles: { label: "🫧 bulles", rate: 5, make: () => ({ x: rand(0, W), y: H + 10, vx: 0, vy: rand(-70, -35), s: rand(4, 10), c: "rgba(255,255,255,.6)", life: 12, sway: rand(0, 6), shape: "ring" }) },
    etoiles: { label: "🌟 étoiles", rate: 2, make: () => ({ x: rand(0, W), y: rand(0, H * .5), vx: 0, vy: 0, s: rand(1.5, 3), c: "#ffffff", life: rand(2, 4), twinkle: true, shape: "circle" }) },
  };

  D2J.mix({
    updateEffects(dt) {
      this.particles = this.particles.filter(p => (p.life -= dt) > 0);
      for (const p of this.particles) {
        p.vy += p.g * dt; if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; if (p.grow) p.s += p.grow * dt;
      }
      this.floats = this.floats.filter(f => (f.life -= dt) > 0);
      for (const f of this.floats) f.y -= 50 * dt;
      if (this.shake > 0) this.shake -= dt;
      if (this.flashT > 0) this.flashT -= dt;
      // météo
      const M = METEO[(this.setup.effets || {}).ambiance];
      if (M) {
        this._wacc = (this._wacc || 0) + M.rate * dt;
        while (this._wacc >= 1 && this.weather.length < 260) { this._wacc--; this.weather.push({ r: 0, vr: 0, ...M.make(), t: 0 }); }
      } else this.weather = [];
      this.weather = this.weather.filter(p => (p.life -= dt) > 0 && p.y < H + 40 && p.y > -60 && p.x > -60 && p.x < W + 140);
      for (const p of this.weather) { p.t += dt; p.x += (p.vx + (p.sway ? Math.sin(p.t * 1.5 + p.sway) * 20 : 0)) * dt; p.y += p.vy * dt; p.r += p.vr * dt; }
    },
    burst(x, y, n, colors) { this.particles.push(...RECETTES.confettis(x, y, n, colors)); },
    preset(name, x, y) {
      const f = RECETTES[name]; if (!f) return;
      this.particles.push(...f(x, y));
      if (name === "explosion") this.shake = Math.max(this.shake, .25);
      if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);
    },
    drawParticles(g, S) {
      for (const p of this.particles) this.drawParticle(g, S, p, Math.min(1, p.life / Math.max(.01, p.max * (p.fade ? 1 : .5))));
    },
    drawParticle(g, S, p, alpha) {
      const px = S ? S.px : 0, snap = v => px ? Math.round(v / px) * px : v;
      g.globalAlpha = Math.max(0, Math.min(1, alpha * (p.twinkle ? .55 + .45 * Math.sin((p.t || p.life) * 18) : 1)));
      if (p.shape === "text") {
        g.save(); g.translate(snap(p.x), snap(p.y)); g.rotate(p.r || 0); g.font = `${Math.round(p.s)}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(p.text, 0, 0); g.restore();
      } else if (S) {
        const s = Math.max(px, snap(p.s)); g.fillStyle = D2J.paletteColor(p.c, S); g.fillRect(snap(p.x - s / 2), snap(p.y - s / 2), s, p.shape === "line" ? s * 2 : s);
      } else if (p.shape === "circle" || p.shape === "ring") {
        if (p.glow) { g.fillStyle = "rgba(255,230,100,.25)"; g.beginPath(); g.arc(p.x, p.y, p.s * 3, 0, Math.PI * 2); g.fill(); }
        g.beginPath(); g.arc(p.x, p.y, p.s, 0, Math.PI * 2);
        if (p.shape === "ring") { g.strokeStyle = p.c; g.lineWidth = 1.5; g.stroke(); } else { g.fillStyle = p.c; g.fill(); }
      } else if (p.shape === "line") {
        g.strokeStyle = p.c; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + p.vx * .02, p.y + p.vy * .02); g.stroke();
      } else {
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
      }
      g.globalAlpha = 1;
    },
    drawWeather(g, S) { for (const p of this.weather) this.drawParticle(g, S, p, Math.min(1, p.life * 2, p.t * 2)); },
    drawFlash(c) { if (this.flashT > 0) { c.fillStyle = `rgba(255,255,255,${Math.min(.85, this.flashT * 2.4)})`; c.fillRect(0, 0, W, H); } },
  });
})(window.D2J);
