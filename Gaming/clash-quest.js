/* ==== GAME: clash-quest.js ====
   Clash Quest - merge troops, deploy, auto-battle.
   Web MVP: solo, LocalStorage only, no backend.
*/
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "clash-quest",
  name: "Clash Quest",
  category: "strategy",
  catLabel: "Strategy",
  desc: "Merge troops on a grid, build your army, and win auto-battles across 9 levels.",
  bg: ["#fde68a", "#f59e0b"],
};

const SAVE_KEY = "clashQuestSave_v1";
const COLS = 5;
const ROWS = 4;
const MAX_TIER = 4;
const COMBO_WINDOW = 3000;
const COMBO_MAX = 5;
const BATTLE_LIMIT = 60;

const TROOPS = {
  barbarian: { name: "Barbarian", role: "Melee", cls: "cq-barb", hp: 110, atk: 24, spd: 1.2, range: 1, color: "#f97316" },
  archer: { name: "Archer", role: "Ranged", cls: "cq-arch", hp: 75, atk: 20, spd: 1.1, range: 3, color: "#22c55e" },
  giant: { name: "Giant", role: "Tank", cls: "cq-giant", hp: 220, atk: 14, spd: 0.7, range: 1, color: "#8b5cf6" },
  wizard: { name: "Wizard", role: "Splash", cls: "cq-wiz", hp: 70, atk: 28, spd: 0.9, range: 2, color: "#38bdf8", splash: true },
};
const TROOP_KEYS = Object.keys(TROOPS);

const WORLDS = [
  { id: 1, name: "Lava Isles", theme: "lava" },
  { id: 2, name: "Frost Ridge", theme: "ice" },
  { id: 3, name: "Jungle Ruins", theme: "jungle" },
];

function makeLevels() {
  const names = [
    "Red Hot Heights", "Magma Sunk", "Golem Gate",
    "Frozen Pass", "Ice Hollow", "Frost King",
    "Vine Trail", "Temple Steps", "Jungle Titan",
  ];
  const out = [];
  for (let i = 0; i < 9; i++) {
    const world = Math.floor(i / 3) + 1;
    const boss = (i + 1) % 3 === 0;
    const base = 1 + i * 0.45;
    const waves = boss
      ? [{ kind: "boss", count: 1, hp: Math.round(520 * base), atk: Math.round(28 * base), spd: 0.65, range: 1, name: ["Lava Golem", "Frost King", "Jungle Titan"][world - 1], splash: true }]
      : [
          { kind: "grunt", count: 3 + Math.floor(i / 2), hp: Math.round(70 * base), atk: Math.round(12 * base), spd: 1.0, range: 1, name: "Raider" },
          ...(i % 3 >= 1 ? [{ kind: "grunt", count: 2 + Math.floor(i / 3), hp: Math.round(55 * base), atk: Math.round(10 * base), spd: 1.15, range: 2, name: "Scout" }] : []),
        ];
    out.push({
      id: i + 1,
      world,
      name: names[i],
      boss,
      reward: 40 + i * 15 + (boss ? 60 : 0),
      waves,
    });
  }
  return out;
}
const LEVELS = makeLevels();

const GAME_CSS = `
.cq{--cq-bg:#0f172a;--cq-panel:#111827;--cq-line:#334155;--cq-ink:#e2e8f0;--cq-mut:#94a3b8;--cq-acc:#f59e0b;--cq-good:#22c55e;--cq-bad:#ef4444}
.cq .cq-board{position:relative;display:flex;flex-direction:column;gap:10px;padding:58px 10px 10px;min-height:420px;box-sizing:border-box;overflow:hidden}
.cq .gui-board-top{z-index:3}
.cq .gui-ov{z-index:4}
.cq.game-fill > .game-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(72dvh,640px)}
.cq .cq-wrap{display:flex;flex-direction:column;gap:10px;min-height:0;flex:1}
.cq .cq-status{display:flex;flex-wrap:wrap;gap:8px;align-items:center;color:var(--gui-muted,var(--cq-mut));font:600 12px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace}
.cq .cq-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border:1px solid var(--gui-line,var(--cq-line));border-radius:999px;background:var(--gui-surface-soft,rgba(255,255,255,.04));color:var(--gui-ink,var(--cq-ink));white-space:nowrap}
.cq .cq-pill b{color:var(--gui-accent,var(--cq-acc))}
.cq .cq-arena{display:grid;grid-template-columns:1fr 1fr;gap:10px;min-height:110px}
.cq .cq-side{border:1px solid var(--gui-line,var(--cq-line));border-radius:12px;padding:8px;background:var(--gui-surface-soft,rgba(255,255,255,.03))}
.cq .cq-side h4{margin:0 0 6px;font:700 11px/1 ui-monospace,monospace;letter-spacing:.08em;color:var(--gui-muted,var(--cq-mut));text-transform:uppercase}
.cq .cq-units{display:flex;flex-wrap:wrap;gap:6px;min-height:52px;align-content:flex-start}
.cq .cq-unit{position:relative;width:48px;height:48px;border-radius:10px;border:1px solid rgba(255,255,255,.12);display:flex;flex-direction:column;align-items:center;justify-content:center;font:700 10px/1 ui-monospace,monospace;color:#fff;box-shadow:inset 0 -10px 18px rgba(0,0,0,.2)}
.cq .cq-unit small{font-size:8px;opacity:.85;margin-top:2px}
.cq .cq-hp{position:absolute;left:4px;right:4px;bottom:3px;height:4px;border-radius:999px;background:rgba(0,0,0,.35);overflow:hidden}
.cq .cq-hp i{display:block;height:100%;background:#22c55e}
.cq .cq-unit.dead{opacity:.25;filter:grayscale(.8)}
.cq .cq-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;width:min(100%,520px);margin:0 auto}
.cq .cq-cell{position:relative;aspect-ratio:1/1;border:1px dashed var(--gui-line,var(--cq-line));border-radius:12px;background:var(--gui-surface-soft,rgba(255,255,255,.02));display:flex;align-items:center;justify-content:center;user-select:none;touch-action:none;overflow:hidden}
.cq .cq-cell.sel{outline:2px solid var(--gui-accent,var(--cq-acc));outline-offset:1px}
.cq .cq-cell.target{border-color:var(--gui-accent,var(--cq-acc));background:rgba(245,158,11,.12)}
.cq .cq-cell.drop{background:rgba(56,189,248,.12);border-color:#38bdf8}
.cq .cq-card{width:calc(100% - 8px);height:calc(100% - 8px);border-radius:10px;border:1px solid rgba(255,255,255,.16);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;color:#fff;font:700 11px/1 ui-monospace,monospace;cursor:grab;box-shadow:0 4px 12px rgba(0,0,0,.2)}
.cq .cq-card:active{cursor:grabbing}
.cq .cq-card .cq-tier{font-size:9px;opacity:.9}
.cq .cq-card .cq-role{font-size:8px;opacity:.75}
.cq .cq-barb{background:linear-gradient(180deg,#fb923c,#ea580c)}
.cq .cq-arch{background:linear-gradient(180deg,#4ade80,#16a34a)}
.cq .cq-giant{background:linear-gradient(180deg,#a78bfa,#7c3aed)}
.cq .cq-wiz{background:linear-gradient(180deg,#67e8f9,#0284c7)}
.cq .cq-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.cq .cq-actions .gui-btn{min-width:110px}
.cq .cq-note{margin:0;text-align:center;font:600 12px/1.5 ui-monospace,monospace;color:var(--gui-muted,var(--cq-mut))}
.cq .cq-map{display:grid;gap:8px}
.cq .cq-world{border:1px solid var(--gui-line,var(--cq-line));border-radius:12px;padding:10px;background:var(--gui-surface-soft,rgba(255,255,255,.02))}
.cq .cq-world h4{margin:0 0 8px;font:700 11px/1 ui-monospace,monospace;letter-spacing:.08em;color:var(--gui-muted,var(--cq-mut));text-transform:uppercase}
.cq .cq-levels{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.cq .cq-lvl{padding:10px 8px;border:1px solid var(--gui-line,var(--cq-line));border-radius:10px;background:var(--gui-surface,#111827);color:var(--gui-ink,var(--cq-ink));font:700 11px/1.2 ui-monospace,monospace;cursor:pointer;text-align:center}
.cq .cq-lvl[disabled]{opacity:.45;cursor:not-allowed}
.cq .cq-lvl .cq-stars{display:block;margin-top:4px;color:#f59e0b;font-size:11px;min-height:14px}
.cq .cq-lvl .cq-lname{display:block;margin-top:4px;font-weight:600;font-size:10px;color:var(--gui-muted,var(--cq-mut));line-height:1.3}
.cq .cq-lvl.is-cur{border-color:var(--gui-accent,var(--cq-acc));box-shadow:0 0 0 1px var(--gui-accent,var(--cq-acc))}
.cq .cq-banner{padding:10px 12px;border-radius:12px;border:1px solid var(--gui-line,var(--cq-line));background:var(--gui-surface-soft,rgba(255,255,255,.03));font:600 12px/1.5 ui-monospace,monospace;color:var(--gui-ink,var(--cq-ink))}
.cq .cq-banner.win{border-color:rgba(34,197,94,.45)}
.cq .cq-banner.lose{border-color:rgba(239,68,68,.45)}
.cq .cq-float{position:absolute;right:12px;top:64px;padding:4px 8px;border-radius:999px;background:rgba(245,158,11,.18);color:#fbbf24;font:700 11px/1 ui-monospace,monospace;pointer-events:none;opacity:0;transform:translateY(0);transition:opacity .2s,transform .2s}
.cq .cq-float.show{opacity:1;transform:translateY(-4px)}
@media (max-width:640px){
.cq .cq-board{padding-top:56px;min-height:360px}
.cq .cq-arena{grid-template-columns:1fr;min-height:0}
.cq .cq-unit{width:42px;height:42px}
.cq .cq-grid{gap:6px}
.cq .cq-actions .gui-btn{min-width:0;flex:1}
}
`;
export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { onExit = () => {}, category = META.category } = context;

  const ui = createGameShell(root, {
    prefix: "cq",
    category,
    hud: {},
    info: [],
    controls: [
      { label: "Recruit", icon: "plus", attrs: { "data-act": "recruit" } },
      { label: "Battle", icon: "swords", attrs: { "data-act": "battle" }, variant: "primary" },
      { label: "Map", icon: "map", attrs: { "data-act": "map" } },
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        const wrap = mk("div", { class: "cq-wrap", "data-wrap": "" }, board);
        const status = mk("div", { class: "cq-status", "data-status": "" }, wrap);
        const arena = mk("div", { class: "cq-arena", "data-arena": "" }, wrap);
        const pSide = mk("div", { class: "cq-side" }, arena);
        mk("h4", { text: "Your Army" }, pSide);
        mk("div", { class: "cq-units", "data-punits": "" }, pSide);
        const eSide = mk("div", { class: "cq-side" }, arena);
        mk("h4", { text: "Enemies" }, eSide);
        mk("div", { class: "cq-units", "data-eunits": "" }, eSide);
        const grid = mk("div", { class: "cq-grid", "data-grid": "", role: "grid", "aria-label": "Troop grid" }, wrap);
        for (let i = 0; i < COLS * ROWS; i++) {
          const cell = mk("button", { type: "button", class: "cq-cell", "data-cell": String(i), "aria-label": `Cell ${i + 1}` }, grid);
          cell.dataset.idx = String(i);
        }
        const note = mk("p", { class: "cq-note", "data-note": "" }, wrap);
        const float = mk("div", { class: "cq-float", "data-float": "" }, board);
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close",
        closeAction: "help-close",
        sections: [
          { title: "Goal", items: ["Merge troops, build a stronger army, and defeat all enemies before 60 seconds ends."] },
          { title: "Deploy", items: ["Drag a troop onto an identical troop of the same tier to merge.", "Merges create the next tier up to Tier 4.", "Tap Recruit to add random Tier 1 troops to empty slots.", "Press Battle when your army is ready."] },
          { title: "Combo & Battle", items: ["Merge within 3 seconds to build combo: +20% attack per level, max x5.", "Battles are automatic. Troops target nearest enemies.", "Boss levels appear every 3rd level."] },
        ],
        note: "Press H to reopen this guide. C opens cheats.",
        primary: "Got it",
        primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close",
        closeAction: "cheat-close",
        cardActions: [
          { key: "cheatact", value: "coins", label: "+500 Coins" },
          { key: "cheatact", value: "spawn", label: "Spawn High Tier" },
          { key: "cheatact", value: "refill", label: "Refill Grid" },
          { key: "cheatact", value: "win", label: "Instant Win" },
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume",
        primaryAction: "resume",
      },
      over: {
        title: "Battle Result",
        stats: [
          { label: "Stars", key: "stars", value: "0" },
          { label: "Coins", key: "coins", value: "0" },
          { label: "Score", key: "score", value: "0" },
        ],
        primary: "Continue",
        primaryAction: "over-primary",
        actions: [{ label: "Map", attrs: ' data-act="map"' }],
      },
    },
  });

  const $ = (s, r = root) => r.querySelector(s);
  const $$ = (s, r = root) => Array.from(r.querySelectorAll(s));
  const wrap = $("[data-wrap]");
  const statusEl = $("[data-status]");
  const pUnitsEl = $("[data-punits]");
  const eUnitsEl = $("[data-eunits]");
  const gridEl = $("[data-grid]");
  const noteEl = $("[data-note]");
  const floatEl = $("[data-float]");
  const cellEls = $$("[data-cell]");

  let save = loadSave();
  let screen = "map"; // map | play
  let levelId = Math.max(1, save.unlocked || 1);
  let grid = emptyGrid();
  let phase = "deploy"; // deploy | battle | win | lose
  let combo = 0;
  let maxCombo = 0;
  let lastMergeAt = 0;
  let battleTime = BATTLE_LIMIT;
  let battleTick = 0;
  let timerId = 0;
  let battleUnits = { player: [], enemy: [] };
  let sel = -1;
  let dragIdx = -1;
  let floatTimer = 0;
  let paused = false;
  let helpOpen = false;
  let cheatsOpen = false;
  let overOpen = false;
  let lastResult = null;
  let seenTutorial = !!save.tutorialSeen;

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return { coins: 0, unlocked: 1, stars: {}, best: 0, tutorialSeen: false };
      const s = JSON.parse(raw);
      return {
        coins: Number(s.coins) || 0,
        unlocked: Math.min(9, Math.max(1, Number(s.unlocked) || 1)),
        stars: s && typeof s.stars === "object" && s.stars ? s.stars : {},
        best: Number(s.best) || 0,
        tutorialSeen: !!s.tutorialSeen,
      };
    } catch {
      return { coins: 0, unlocked: 1, stars: {}, best: 0, tutorialSeen: false };
    }
  }
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {}
  }
  function emptyGrid() { return Array(COLS * ROWS).fill(null); }
  function levelById(id) { return LEVELS.find(l => l.id === id) || LEVELS[0]; }
  function starsText(n) { const k = Math.max(0, Math.min(3, Number(n) || 0)); return "★".repeat(k) + "☆".repeat(3 - k); }
  function armyPower() {
    let p = 0;
    for (const c of grid) if (c) p += troopPower(c.type, c.tier);
    return p;
  }
  function troopPower(type, tier) {
    const t = TROOPS[type]; const m = Math.pow(2, tier - 1);
    return Math.round((t.hp * 0.6 + t.atk * 2.2) * m);
  }
  function comboMult() { return 1 + Math.min(COMBO_MAX, combo) * 0.2; }
  function showFloat(msg) {
    floatEl.textContent = msg;
    floatEl.classList.add("show");
    clearTimeout(floatTimer);
    floatTimer = setTimeout(() => floatEl.classList.remove("show"), 900);
  }

  function setHud() {
    const lv = levelById(levelId);
    ui.setChip("turn", screen === "map" ? "Map" : (phase === "deploy" ? `W${lv.world}-${((lv.id - 1) % 3) + 1}` : phase === "battle" ? "Battle" : phase.toUpperCase()));
    ui.setChip("gold", save.coins);
    ui.setChip("score", screen === "play" ? armyPower() : (save.best || 0));
    ui.setChip("best", save.best || 0);
  }

  function renderMap() {
    screen = "map";
    phase = "deploy";
    stopBattle();
    overOpen = false; ui.hide("over");
    wrap.dataset.screen = "map";
    statusEl.innerHTML = "";
    pUnitsEl.innerHTML = ""; eUnitsEl.innerHTML = "";
    gridEl.style.display = "none";
    noteEl.textContent = "Pick a level. Merge troops, then press Battle. Boss every 3rd level.";
    // Build map in statusEl
    const map = document.createElement("div");
    map.className = "cq-map";
    for (const w of WORLDS) {
      const wb = document.createElement("div");
      wb.className = "cq-world";
      const h = document.createElement("h4");
      h.textContent = `World ${w.id}: ${w.name}`;
      wb.appendChild(h);
      const lvls = document.createElement("div");
      lvls.className = "cq-levels";
      for (const lv of LEVELS.filter(x => x.world === w.id)) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cq-lvl" + (lv.id === levelId ? " is-cur" : "");
        btn.dataset.act = "start-level";
        btn.dataset.level = String(lv.id);
        const locked = lv.id > save.unlocked;
        btn.disabled = locked;
        const st = save.stars[String(lv.id)] || 0;
        btn.innerHTML = `<span>Lv ${lv.id}${lv.boss ? " Boss" : ""}</span><span class="cq-stars">${locked ? "Locked" : starsText(st)}</span><span class="cq-lname">${lv.name}</span>`;
        lvls.appendChild(btn);
      }
      wb.appendChild(lvls);
      map.appendChild(wb);
    }
    statusEl.appendChild(map);
    updateControls();
    setHud();
  }
  function startLevel(id) {
    levelId = Math.max(1, Math.min(9, Number(id) || 1));
    if (levelId > save.unlocked) levelId = save.unlocked;
    screen = "play";
    phase = "deploy";
    grid = emptyGrid();
    combo = 0; maxCombo = 0; lastMergeAt = 0;
    battleTime = BATTLE_LIMIT;
    battleUnits = { player: [], enemy: [] };
    sel = -1; dragIdx = -1; overOpen = false; lastResult = null;
    stopBattle();
    ui.hide("over");
    seedGrid();
    gridEl.style.display = "";
    if (!seenTutorial && levelId <= 2) {
      seenTutorial = true; save.tutorialSeen = true; persist();
      helpOpen = true; ui.show("help");
    }
    renderPlay();
  }

  function seedGrid() {
    // Start with a small set of T1 troops.
    const count = 6;
    for (let i = 0; i < count; i++) spawnRandomTroop(1);
  }
  function randomTroopType() { return TROOP_KEYS[Math.floor(Math.random() * TROOP_KEYS.length)]; }
  function spawnRandomTroop(tier) {
    const empties = [];
    for (let i = 0; i < grid.length; i++) if (!grid[i]) empties.push(i);
    if (!empties.length) return false;
    const idx = empties[Math.floor(Math.random() * empties.length)];
    grid[idx] = { type: randomTroopType(), tier: Math.max(1, Math.min(MAX_TIER, tier)) };
    return true;
  }
  function recruit() {
    if (screen !== "play" || phase !== "deploy") { showFloat("Recruit in deploy phase"); return; }
    let added = 0;
    for (let i = 0; i < 3; i++) if (spawnRandomTroop(1)) added++;
    if (!added) showFloat("Grid is full");
    else showFloat(`+${added} troops`);
    renderPlay();
  }

  function renderPlay() {
    const lv = levelById(levelId);
    statusEl.innerHTML = "";
    const info = document.createElement("div");
    info.className = "cq-banner";
    info.innerHTML = `<b>Lv ${lv.id}: ${lv.name}</b> · World ${lv.world} ${WORLDS[lv.world - 1].name}` +
      ` · ${lv.boss ? "Boss" : "Wave"} · ${phase === "battle" ? `Time ${Math.ceil(battleTime)}s` : "Deploy phase"}` +
      ` · Combo <b>x${Math.max(1, comboMult().toFixed(1).replace(/\.0$/, ""))}</b>`;
    statusEl.appendChild(info);
    renderArena();
    renderGrid();
    const hint = phase === "deploy"
      ? "Drag one troop onto the same type and tier to merge. Build combo by merging within 3 seconds."
      : phase === "battle"
      ? "Auto-battle in progress... Troops attack nearest enemies."
      : lastResult ? lastResult.msg : "";
    noteEl.textContent = hint;
    updateControls();
    setHud();
  }

  function renderArena() {
    pUnitsEl.innerHTML = "";
    eUnitsEl.innerHTML = "";
    const mkUnit = (u, side) => {
      const d = document.createElement("div");
      const t = u.type ? TROOPS[u.type] : null;
      d.className = "cq-unit" + (u.hp <= 0 ? " dead" : "") + (t ? ` ${t.cls}` : "");
      if (!t) d.style.background = "linear-gradient(180deg,#64748b,#334155)";
      const pct = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100));
      d.innerHTML = `<span>${u.label}</span><small>${u.sub || ""}</small><span class="cq-hp"><i style="width:${pct}%"></i></span>`;
      d.title = `${u.name} ${Math.max(0, Math.ceil(u.hp))}/${u.maxHp}`;
      return d;
    };
    const pu = battleUnits.player.length ? battleUnits.player : grid.filter(Boolean).map(g => gridToBattleUnit(g));
    const eu = battleUnits.enemy.length ? battleUnits.enemy : previewEnemies();
    for (const u of pu) pUnitsEl.appendChild(mkUnit(u, "p"));
    for (const u of eu) eUnitsEl.appendChild(mkUnit(u, "e"));
  }

  function gridToBattleUnit(g) {
    const t = TROOPS[g.type];
    const m = Math.pow(2, g.tier - 1);
    return { name: t.name, label: t.name.slice(0, 3), sub: `T${g.tier}`, type: g.type, tier: g.tier, hp: Math.round(t.hp * m), maxHp: Math.round(t.hp * m), atk: Math.round(t.atk * m), spd: t.spd, range: t.range, splash: !!t.splash, cd: 0 };
  }
  function previewEnemies() {
    const lv = levelById(levelId);
    const arr = [];
    for (const w of lv.waves) {
      for (let i = 0; i < w.count; i++) {
        arr.push({ name: w.name, label: w.kind === "boss" ? "BOSS" : w.name.slice(0, 3), sub: w.kind === "boss" ? "Boss" : "", hp: w.hp, maxHp: w.hp, atk: w.atk, spd: w.spd, range: w.range, splash: !!w.splash, cd: 0 });
      }
    }
    return arr;
  }

  function renderGrid() {
    for (let i = 0; i < cellEls.length; i++) {
      const cell = cellEls[i];
      const g = grid[i];
      cell.className = "cq-cell" + (i === sel ? " sel" : "");
      cell.innerHTML = "";
      if (g) {
        const t = TROOPS[g.type];
        const card = document.createElement("div");
        card.className = `cq-card ${t.cls}`;
        card.draggable = phase === "deploy";
        card.dataset.idx = String(i);
        card.innerHTML = `<span>${t.name.slice(0, 3).toUpperCase()}</span><span class="cq-tier">Tier ${g.tier}</span><span class="cq-role">${t.role}</span>`;
        cell.appendChild(card);
      }
    }
  }
  function doMerge(from, to) {
    const a = grid[from], b = grid[to];
    if (!a || !b) return false;
    if (a.type !== b.type || a.tier !== b.tier || a.tier >= MAX_TIER) return false;
    const now = Date.now();
    if (lastMergeAt && (now - lastMergeAt) <= COMBO_WINDOW) combo = Math.min(COMBO_MAX, combo + 1);
    else combo = 1;
    lastMergeAt = now;
    maxCombo = Math.max(maxCombo, combo);
    grid[to] = { type: a.type, tier: a.tier + 1 };
    grid[from] = null;
    sel = -1;
    showFloat(`Merge! T${a.tier + 1} x${comboMult().toFixed(1).replace(/\.0$/, "")}`);
    renderPlay();
    return true;
  }
  function doMoveOrSwap(from, to) {
    if (from === to) { sel = -1; renderGrid(); return; }
    const a = grid[from], b = grid[to];
    if (!a) return;
    if (b && a.type === b.type && a.tier === b.tier && a.tier < MAX_TIER) { doMerge(from, to); return; }
    // swap or move
    grid[to] = a;
    grid[from] = b;
    sel = -1;
    renderPlay();
  }

  function startBattle() {
    if (screen !== "play" || phase !== "deploy") return;
    const players = grid.filter(Boolean).map(gridToBattleUnit);
    if (!players.length) { showFloat("Add troops first"); return; }
    battleUnits.player = players;
    battleUnits.enemy = previewEnemies();
    phase = "battle";
    battleTime = BATTLE_LIMIT;
    battleTick = 0;
    sel = -1;
    lastMergeAt = 0; // combo frozen for battle bonus
    renderPlay();
    stopBattle();
    timerId = setInterval(tickBattle, 250);
  }

  function stopBattle() {
    if (timerId) { clearInterval(timerId); timerId = 0; }
  }

  function alive(arr) { return arr.filter(u => u.hp > 0); }
  function tickBattle() {
    if (phase !== "battle" || paused || helpOpen || cheatsOpen || overOpen) return;
    battleTime -= 0.25;
    if (battleTime < 0) battleTime = 0;
    const dt = 0.25;
    const pAlive = alive(battleUnits.player);
    const eAlive = alive(battleUnits.enemy);
    // attacks
    for (const u of pAlive) {
      u.cd -= dt;
      if (u.cd > 0) continue;
      const targets = alive(battleUnits.enemy);
      if (!targets.length) break;
      const dmg = Math.round(u.atk * comboMult());
      const t = targets[0];
      t.hp -= dmg;
      if (u.splash && targets[1]) targets[1].hp -= Math.round(dmg * 0.55);
      u.cd = 1 / Math.max(0.3, u.spd);
    }
    for (const u of eAlive) {
      u.cd -= dt;
      if (u.cd > 0) continue;
      const targets = alive(battleUnits.player);
      if (!targets.length) break;
      const t = targets[0];
      t.hp -= u.atk;
      if (u.splash && targets[1]) targets[1].hp -= Math.round(u.atk * 0.55);
      u.cd = 1 / Math.max(0.3, u.spd);
    }
    for (const u of battleUnits.player) if (u.hp < 0) u.hp = 0;
    for (const u of battleUnits.enemy) if (u.hp < 0) u.hp = 0;

    const pLeft = alive(battleUnits.player).length;
    const eLeft = alive(battleUnits.enemy).length;
    if (eLeft <= 0) { endBattle(true); return; }
    if (pLeft <= 0 || battleTime <= 0) { endBattle(false); return; }
    renderPlay();
  }

  function endBattle(win) {
    stopBattle();
    const lv = levelById(levelId);
    const pTotal = battleUnits.player.length || 1;
    const pLeft = alive(battleUnits.player).length;
    let stars = 0;
    let coins = 0;
    let scoreGain = 0;
    if (win) {
      stars = 1;
      if (pLeft > pTotal * 0.5) stars = 2;
      if (maxCombo >= 3) stars = 3;
      coins = lv.reward + pLeft * 5 + maxCombo * 8;
      scoreGain = armyPower() + coins + stars * 50;
      const key = String(lv.id);
      save.stars[key] = Math.max(save.stars[key] || 0, stars);
      save.coins += coins;
      save.unlocked = Math.max(save.unlocked, Math.min(9, lv.id + 1));
      save.best = Math.max(save.best || 0, scoreGain);
      persist();
      phase = "win";
      lastResult = { win: true, stars, coins, scoreGain, msg: `Victory! ${starsText(stars)} +${coins} coins.` };
    } else {
      coins = Math.max(5, Math.floor(lv.reward * 0.15));
      scoreGain = Math.max(0, armyPower());
      save.coins += coins;
      save.best = Math.max(save.best || 0, scoreGain);
      persist();
      phase = "lose";
      const reason = battleTime <= 0 ? "Time ran out." : "Your army was defeated.";
      lastResult = { win: false, stars: 0, coins, scoreGain, msg: `${reason} Try merging to higher tiers before battle.` };
    }
    showOver(lastResult);
    renderPlay();
  }

  function showOver(res) {
    overOpen = true;
    const t = $("[data-ov='over'] .gui-head h3");
    if (t) t.textContent = res.win ? "Victory" : "Defeat";
    const setStat = (k, v) => { const el = $(`[data-ov='over'] [data-out='${k}']`); if (el) el.textContent = v; };
    setStat("stars", res.win ? starsText(res.stars) : "—");
    setStat("coins", `+${res.coins}`);
    setStat("score", res.scoreGain);
    const primary = $("[data-ov='over'] [data-ui-action='over-primary'], [data-ov='over'] [data-over-primary]");
    if (primary) primary.textContent = res.win ? (levelId < 9 ? "Next Level" : "Map") : "Retry";
    ui.show("over");
  }

  function closeOverlays() {
    helpOpen = false; cheatsOpen = false; paused = false;
    ui.hide("help"); ui.hide("cheats"); ui.hide("pause");
  }
  function toggleHelp(force) {
    helpOpen = typeof force === "boolean" ? force : !helpOpen;
    if (helpOpen) { cheatsOpen = false; paused = false; ui.hide("cheats"); ui.hide("pause"); ui.show("help"); }
    else ui.hide("help");
  }
  function toggleCheats(force) {
    cheatsOpen = typeof force === "boolean" ? force : !cheatsOpen;
    if (cheatsOpen) { helpOpen = false; paused = false; ui.hide("help"); ui.hide("pause"); ui.show("cheats"); }
    else ui.hide("cheats");
  }
  function togglePause(force) {
    if (screen !== "play") return;
    paused = typeof force === "boolean" ? force : !paused;
    if (paused) { helpOpen = false; cheatsOpen = false; ui.hide("help"); ui.hide("cheats"); ui.show("pause"); }
    else ui.hide("pause");
  }

  function updateControls() {
    const inPlay = screen === "play";
    const deploy = inPlay && phase === "deploy";
    const recruitBtn = $("[data-act='recruit']");
    const battleBtn = $("[data-act='battle']");
    if (recruitBtn) recruitBtn.disabled = !deploy;
    if (battleBtn) {
      battleBtn.disabled = !inPlay || phase === "battle";
      const label = battleBtn.querySelector(".gui-btn-label, span");
      if (label) label.textContent = phase === "battle" ? "Fighting" : "Battle";
    }
  }
  function onCellClick(idx) {
    if (screen !== "play" || phase !== "deploy" || paused || helpOpen || cheatsOpen || overOpen) return;
    const g = grid[idx];
    if (sel < 0) {
      if (g) { sel = idx; renderGrid(); }
      return;
    }
    if (sel === idx) { sel = -1; renderGrid(); return; }
    doMoveOrSwap(sel, idx);
  }

  function handleCheat(val) {
    if (val === "coins") { save.coins += 500; persist(); showFloat("+500 coins"); }
    else if (val === "spawn") {
      if (screen !== "play") startLevel(levelId);
      const empties = grid.map((g, i) => g ? -1 : i).filter(i => i >= 0);
      if (!empties.length) { showFloat("No empty slot"); }
      else {
        const idx = empties[Math.floor(Math.random() * empties.length)];
        const type = randomTroopType();
        grid[idx] = { type, tier: 4 };
        showFloat(`Spawned T4 ${TROOPS[type].name}`);
      }
    } else if (val === "refill") {
      if (screen !== "play") startLevel(levelId);
      for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = { type: randomTroopType(), tier: 1 };
      showFloat("Grid refilled");
    } else if (val === "win") {
      if (screen !== "play") startLevel(levelId);
      stopBattle();
      battleUnits.player = grid.filter(Boolean).map(gridToBattleUnit);
      if (!battleUnits.player.length) { spawnRandomTroop(2); battleUnits.player = grid.filter(Boolean).map(gridToBattleUnit); }
      battleUnits.enemy = [];
      phase = "battle";
      battleTime = Math.max(1, battleTime);
      maxCombo = Math.max(maxCombo, 3);
      endBattle(true);
      return;
    }
    if (screen === "play") renderPlay(); else { updateControls(); setHud(); }
  }

  function restart() {
    if (screen === "play") startLevel(levelId);
    else renderMap();
  }

  function onOverPrimary() {
    ui.hide("over"); overOpen = false;
    if (lastResult && lastResult.win) {
      if (levelId < 9) startLevel(levelId + 1);
      else renderMap();
    } else {
      startLevel(levelId);
    }
  }

  function handleClick(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;

    const cheatAct = t.closest("[data-cheatact]");
    if (cheatAct) { handleCheat(cheatAct.getAttribute("data-cheatact")); return; }

    const uiAct = t.closest("[data-ui-action]");
    if (uiAct) {
      const a = uiAct.getAttribute("data-ui-action");
      if (a === "help" || a === "help-close") { toggleHelp(a === "help" ? undefined : false); return; }
      if (a === "cheats" || a === "cheat-close") { toggleCheats(a === "cheats" ? undefined : false); return; }
      if (a === "pause" || a === "resume") { togglePause(a === "pause" ? undefined : false); return; }
      if (a === "restart") { restart(); return; }
      if (a === "exit") { onExit(); return; }
      if (a === "over-primary") { onOverPrimary(); return; }
    }

    const act = t.closest("[data-act]");
    if (act) {
      const a = act.getAttribute("data-act");
      if (a === "recruit") { recruit(); return; }
      if (a === "battle") { startBattle(); return; }
      if (a === "map") { ui.hide("over"); overOpen = false; renderMap(); return; }
      if (a === "start-level") { startLevel(Number(act.getAttribute("data-level") || 1)); return; }
    }

    const cell = t.closest("[data-cell]");
    if (cell) { onCellClick(Number(cell.getAttribute("data-cell"))); return; }
  }

  function onKey(e) {
    if (e.key === "Escape") {
      if (helpOpen) { toggleHelp(false); e.preventDefault(); return; }
      if (cheatsOpen) { toggleCheats(false); e.preventDefault(); return; }
      if (paused) { togglePause(false); e.preventDefault(); return; }
    }
    if (e.key === "h" || e.key === "H") { toggleHelp(); e.preventDefault(); return; }
    if (e.key === "c" || e.key === "C") { toggleCheats(); e.preventDefault(); return; }
    if (e.key === "p" || e.key === "P") { togglePause(); e.preventDefault(); return; }
    if (e.key === "r" || e.key === "R") { if (!helpOpen && !cheatsOpen) { restart(); e.preventDefault(); } return; }
  }

  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", onKey);

  renderMap();
  // Auto-show tutorial for first-time players
  if (!seenTutorial) { toggleHelp(true); }

  return {
    destroy() {
      stopBattle();
      clearTimeout(floatTimer);
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", onKey);
      removeGameStyle(META.id);
    },
  };
}
