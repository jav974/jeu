// Vérifie un .sb3 avec le moteur officiel de Scratch (scratch-vm), sans interface :
//   chargement du projet, drapeau vert, flèches simulées, le héros doit bouger.
// Usage : node tools/scratch-check/check.js jeux/*.sb3
const fs = require("fs");
const path = require("path");
const VM = require("scratch-vm");
const ScratchStorage = require("scratch-storage").ScratchStorage || require("scratch-storage").default || require("scratch-storage");

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function check(file) {
  const vm = new VM();
  vm.attachStorage(new ScratchStorage());
  await vm.loadProject(fs.readFileSync(file));
  const hero = vm.runtime.targets.find(t => t.sprite && t.sprite.name === "Héros" && t.isOriginal);
  if (!hero) throw new Error("pas de sprite « Héros »");
  const report = {
    sprites: vm.runtime.targets.filter(t => !t.isStage && t.isOriginal).map(t =>
      `${t.sprite.name} (${t.sprite.costumes.length} costume(s), ${Object.keys(t.blocks._blocks).length} blocs)`),
  };
  vm.start();
  vm.greenFlag();
  await sleep(300);
  const x0 = hero.x, y0 = hero.y;
  const press = async (key, ms) => {
    vm.postIOData("keyboard", { key, isDown: true });
    await sleep(ms);
    vm.postIOData("keyboard", { key, isDown: false });
  };
  await press("ArrowRight", 400);
  const x1 = hero.x, dir1 = hero.direction;
  await press("ArrowLeft", 200);
  const dir2 = hero.direction;
  await press("ArrowUp", 200);
  const y1 = hero.y;
  vm.stopAll(); vm.quit();
  const ok = x1 > x0 + 20 && dir1 === 90 && dir2 === -90 && y1 > y0 + 10;
  report.depart = [x0, y0];
  report.mouvement = `→ x ${x0} → ${x1.toFixed(0)}, ← direction ${dir2}, ↑ y ${y0} → ${y1.toFixed(0)}`;
  return { ok, report };
}

(async () => {
  let fail = 0;
  for (const f of process.argv.slice(2)) {
    try {
      const { ok, report } = await check(f);
      console.log(`${ok ? "✓" : "✗"} ${path.basename(f)} | ${report.sprites.join(" ; ")} | ${report.mouvement}`);
      if (!ok) fail++;
    } catch (e) { console.log(`✗ ${path.basename(f)} : ${e.message}`); fail++; }
  }
  process.exit(fail ? 1 : 0);
})();
