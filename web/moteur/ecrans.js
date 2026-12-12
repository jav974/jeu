/* dessin2jeu · moteur · écrans
   L'interface par-dessus le jeu (score, cœurs, chrono, barre du boss, messages)
   et les écrans : titre, pause, perdu (game over), gagné. Textes et images réglables dans jeu.json → "ecrans". */
"use strict";
(D2J => {
  const { W, H } = D2J;
  const FONT = "ui-rounded, 'SF Pro Rounded', system-ui, sans-serif";
  function outlined(g, text, x, y, fill, stroke = "rgba(255,255,255,.95)", lw = 6) {
    g.lineJoin = "round"; g.lineWidth = lw; g.strokeStyle = stroke; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y);
  }
  function drawPicture(g, img, cx, cy, maxW, maxH, t = 0) {
    if (!img) return;
    const s = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
    g.save(); g.translate(cx, cy + Math.sin(t * 2.4) * 6); g.rotate(Math.sin(t * 1.7) * .04); g.drawImage(img, -w / 2, -h / 2, w, h); g.restore();
  }
  const ease = k => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);

  D2J.mix({
    keysHint() {
      const C = this.setup.combat || {}, arme = C.arme || "aucune";
      const move = this.plat ? "← → courir · Espace sauter" : "Flèches pour bouger";
      const atk = arme === "aucune" ? "" : arme === "les-deux" ? " · X épée · C tir" : arme === "tir" ? " · X tirer" : " · X attaquer";
      return move + atk;
    },
    hud(g) {
      const E = this.setup.ecrans || {}, HUD = this.setup.hud || {}, t = performance.now() / 1000;
      g.save();
      g.textBaseline = "top"; g.textAlign = "left"; g.font = `800 34px ${FONT}`;
      let x = 18; // à gauche : le score, puis le compteur de morts
      if (HUD.score !== false) { outlined(g, `${HUD.score || "⭐"} ${this.score}`, x, 14, "#2b2620"); x += g.measureText(`${HUD.score || "⭐"} ${this.score}`).width + 28; }
      if (HUD.morts) outlined(g, `${HUD.morts === true ? "💀" : HUD.morts} ${this.morts || 0}`, x, 14, "#2b2620");
      g.textAlign = "right"; g.font = `30px system-ui, sans-serif`;
      const heart = HUD.vies || "❤️";
      if (HUD.vies !== false) g.fillText(heart.repeat(Math.max(0, Math.min(this.vies, 10))) + (this.vies > 10 ? "+" : ""), W - 16, 16);
      if (this.R.chrono > 0 && this.state !== "pret") { // chrono
        const s = Math.max(0, Math.ceil(this.chrono)), low = s <= 10;
        g.textAlign = "center"; g.font = `800 ${low ? 38 + Math.sin(t * 10) * 3 : 34}px ${FONT}`;
        outlined(g, `⏱️ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`, W / 2, 14, low ? "#e03131" : "#2b2620");
      }
      const b = this.bossActor;
      if (b && b.alive && b.dying === undefined) { // barre de vie du boss
        const w = 420, x = (W - w) / 2, y = H - 46;
        g.fillStyle = "rgba(0,0,0,.55)"; g.beginPath(); g.roundRect(x - 6, y - 26, w + 12, 50, 12); g.fill();
        g.textAlign = "center"; g.textBaseline = "top"; g.font = `800 16px ${FONT}`; g.fillStyle = "#fff"; g.fillText(b.nom, W / 2, y - 22);
        g.fillStyle = "#495057"; g.fillRect(x, y, w, 14);
        g.fillStyle = b.enrage ? "#fa5252" : "#ff922b"; g.fillRect(x, y, w * Math.max(0, b.pv) / b.pvMax, 14);
      }
      if (this.bannerT > 0 && this.state !== "pret") { // message au milieu (nom du niveau, boss…)
        const k = this.bannerT / this.bannerMax, a = Math.min(1, k * 4, (1 - k) * 8);
        g.globalAlpha = a; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 44px ${FONT}`;
        outlined(g, this.bannerText, W / 2, 120 - (1 - ease((1 - k) * 4)) * 30, "#e8590c", "rgba(255,255,255,.95)", 8);
        g.globalAlpha = 1;
      }
      if (this.state === "pret") this.screenStart(g, E.titre, t);
      else if (this.state === "pause") this.screenPause(g);
      else if (this.state === "perdu") this.screenEnd(g, E.perdu || {}, false, t);
      else if (this.state === "gagne") this.screenEnd(g, E.gagne || {}, true, t);
      g.restore();
    },
    screenStart(g, T, t) {
      g.textAlign = "center"; g.textBaseline = "middle";
      if (!T) { // pas d'écran titre : juste une consigne
        g.font = `800 30px ${FONT}`;
        outlined(g, this.plat ? "Appuie sur ← → pour commencer" : "Appuie sur une flèche pour commencer", W / 2, 90, "#e8590c", "rgba(255,255,255,.95)", 7);
        return;
      }
      const bg = T.fond || "#1b1530";
      g.fillStyle = bg; g.globalAlpha = .88; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
      const img = this.imgs.ecrans && this.imgs.ecrans.titre || this.imgs.heros[0];
      drawPicture(g, img, W / 2, H * .44, 340, 210, t);
      g.font = `900 64px ${FONT}`; outlined(g, T.texte || this.setup.titre || "Mon jeu", W / 2, 92, T.couleur || "#ffd43b", "#2b2620", 10);
      if (T.sousTitre) { g.font = `700 24px ${FONT}`; g.fillStyle = "#e9ecef"; g.fillText(T.sousTitre, W / 2, 148); }
      if (Math.floor(t * 2) % 2 === 0) { g.font = `800 28px ${FONT}`; outlined(g, "Appuie sur Entrée pour jouer", W / 2, H - 92, "#ffffff", "#2b2620", 6); }
      g.font = `600 18px ${FONT}`; g.fillStyle = "#adb5bd"; g.fillText(this.keysHint() + " · P pause · M son", W / 2, H - 46);
    },
    screenPause(g) {
      g.fillStyle = "rgba(20,15,30,.55)"; g.fillRect(0, 0, W, H);
      g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 64px ${FONT}`;
      outlined(g, "⏸ Pause", W / 2, H / 2 - 20, "#ffffff", "#2b2620", 10);
      g.font = `700 22px ${FONT}`; g.fillStyle = "#e9ecef"; g.fillText("P pour reprendre · " + this.keysHint(), W / 2, H / 2 + 40);
    },
    screenEnd(g, E, won, t) {
      const k = ease(this.endTimer / .8);
      const tint = E.fond || (won ? "rgba(255, 250, 235, .85)" : "rgba(30, 10, 20, .78)");
      g.globalAlpha = k; g.fillStyle = tint; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
      const img = this.imgs.ecrans && this.imgs.ecrans[won ? "gagne" : "perdu"];
      const hasImg = !!img, ty = hasImg ? 110 : H / 2 - 30;
      if (hasImg) drawPicture(g, img, W / 2, H * .5, 300, 200, t);
      g.textAlign = "center"; g.textBaseline = "middle";
      const drop = (1 - ease(this.endTimer / .5)) * -80;
      g.font = `900 ${won ? 68 : 72}px ${FONT}`;
      outlined(g, E.texte || (won ? "🏆 Gagné !" : "Perdu…"), W / 2, ty + drop, E.couleur || (won ? "#e8590c" : "#ff6b6b"), won ? "#fff" : "#1b1020", 10);
      g.font = `700 24px ${FONT}`; g.fillStyle = won ? "#7a7064" : "#e9ecef";
      const sub = E.sousTitre || `${this.score} point${Math.abs(this.score) > 1 ? "s" : ""}`;
      g.fillText(sub, W / 2, hasImg ? H - 112 : H / 2 + 34);
      if (this.endTimer > .6 && Math.floor(t * 2) % 2 === 0) { g.font = `800 24px ${FONT}`; g.fillStyle = won ? "#2b2620" : "#ffffff"; g.fillText("Espace pour rejouer", W / 2, hasImg ? H - 70 : H / 2 + 80); }
    },
  });
})(window.D2J);
