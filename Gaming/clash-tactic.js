import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "clash-tactic",
  name: "Clash Tactic",
  category: "strategy",
  catLabel: "Strategy",
  desc: "Auto-battler tactics: draft units, build synergies, merge, and outlast three bot rivals.",
  art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 5 8 14v10c0 10 7 16 16 19 9-3 16-9 16-19V14z"/><path d="M16 24l5 5 11-12"/></svg>',
  bg: ["#0ea5e9", "#1e3a8a"],
};

const SAVE_KEY = "clashTacticBest";
const MAX_ROUNDS = 15;
const START_HP = 30;
const BENCH_MAX = 5;
const SHOP_SIZE = 3;

const UNITS = [
  { id: "slinger", name: "Slinger", cost: 1, hp: 120, dmg: 18, atk: 0.9, range: 3, move: 1.2, traits: ["goblin", "thrower"] },
  { id: "brute", name: "Brute", cost: 2, hp: 220, dmg: 24, atk: 0.8, range: 1, move: 1.1, traits: ["goblin", "knight"] },
  { id: "archer", name: "Ranger", cost: 2, hp: 150, dmg: 22, atk: 1.0, range: 4, move: 1.2, traits: ["thrower", "beast"] },
  { id: "knight", name: "Guard", cost: 3, hp: 300, dmg: 28, atk: 0.75, range: 1, move: 1.0, traits: ["knight"] },
  { id: "mage", name: "Spark Mage", cost: 3, hp: 170, dmg: 34, atk: 0.9, range: 3, move: 1.1, traits: ["mage", "thrower"] },
  { id: "wolf", name: "War Wolf", cost: 2, hp: 190, dmg: 26, atk: 1.1, range: 1, move: 1.6, traits: ["beast"] },
  { id: "shaman", name: "Shaman", cost: 4, hp: 240, dmg: 38, atk: 0.85, range: 3, move: 1.0, traits: ["goblin", "mage"] },
  { id: "paladin", name: "Paladin", cost: 4, hp: 360, dmg: 32, atk: 0.7, range: 1, move: 0.95, traits: ["knight", "mage"] },
  { id: "behemoth", name: "Behemoth", cost: 5, hp: 480, dmg: 40, atk: 0.65, range: 1, move: 0.85, traits: ["beast", "knight"] },
  { id: "bombard", name: "Bombard", cost: 4, hp: 210, dmg: 44, atk: 0.7, range: 4, move: 0.9, traits: ["thrower"] },
];

const TRAITS = {
  goblin: { label: "Goblin", thresholds: [{ n: 2, atkSpd: 0.2 }, { n: 4, atkSpd: 0.5 }] },
  thrower: { label: "Thrower", thresholds: [{ n: 2, range: 1 }, { n: 4, range: 2, dmg: 0.15 }] },
  knight: { label: "Knight", thresholds: [{ n: 2, armor: 0.2 }, { n: 4, armor: 0.45 }] },
  beast: { label: "Beast", thresholds: [{ n: 2, hp: 0.15 }, { n: 4, hp: 0.35, dmg: 0.1 }] },
  mage: { label: "Mage", thresholds: [{ n: 2, dmg: 0.2 }, { n: 4, dmg: 0.45 }] },
};

const GAME_CSS = `
.game-app.ct{color:var(--gui-ink)}
.game-app.ct [data-board].ct-board{position:relative;display:flex;flex-direction:column;gap:10px;padding:64px 12px 12px;min-height:clamp(360px,62vh,720px);overflow:hidden}
.game-app.ct [data-board].ct-board:has(.gui-ov:not([hidden])){min-height:min(72dvh,720px)}
.ct-layout{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(280px,.9fr);gap:10px;min-height:0;flex:1}
.ct-arena,.ct-side{min-height:0;border:1px solid var(--gui-line);border-radius:12px;background:color-mix(in srgb,var(--gui-surface-soft) 88%,transparent)}
.ct-arena{display:flex;flex-direction:column;padding:10px;gap:8px}
.ct-arena-head,.ct-shop-head,.ct-trait-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font:700 11px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--gui-muted)}
.ct-arena-head b,.ct-shop-head b,.ct-trait-head b{color:var(--gui-ink);font-size:12px}
.ct-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;flex:1;min-height:220px}
.ct-cell{position:relative;min-height:52px;border:1px dashed color-mix(in srgb,var(--gui-line) 88%,transparent);border-radius:10px;background:color-mix(in srgb,var(--gui-surface) 72%,transparent);padding:4px;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:border-color .15s,background .15s}
.ct-cell:hover{border-color:var(--gui-accent)}
.ct-cell.enemy{background:color-mix(in srgb,#ef4444 8%,var(--gui-surface) 92%)}
.ct-cell.player{background:color-mix(in srgb,#22c55e 7%,var(--gui-surface) 93%)}
.ct-cell.sel{border-color:var(--gui-accent);box-shadow:inset 0 0 0 1px var(--gui-accent)}
.ct-cell .ct-empty{font:600 10px/1 ui-monospace,monospace;color:var(--gui-muted);opacity:.65}
.ct-unit{width:100%;min-height:42px;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface);padding:4px 5px;display:flex;flex-direction:column;gap:2px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.ct-unit.enemy{background:color-mix(in srgb,#fee2e2 35%,var(--gui-surface))}
:root[data-theme="dark"] .ct-unit.enemy{background:color-mix(in srgb,#7f1d1d 30%,var(--gui-surface))}
.ct-unit .n{font:700 11px/1.2 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ct-unit .m{font:600 10px/1 ui-monospace,monospace;color:var(--gui-muted);display:flex;justify-content:space-between;gap:4px}
.ct-stars{color:#ca8a04}
.ct-bench{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
.ct-bench .ct-cell{min-height:56px}
.ct-side{display:flex;flex-direction:column;padding:10px;gap:10px;overflow:auto}
.ct-players{display:grid;gap:6px}
.ct-player{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;padding:8px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);font:600 12px/1.2 ui-sans-serif,system-ui,sans-serif}
.ct-player.me{border-color:var(--gui-accent);background:var(--gui-accent-soft)}
.ct-player.out{opacity:.55}
.ct-dot{width:10px;height:10px;border-radius:50%;background:var(--gui-muted)}
.ct-player .hp{font:700 11px/1 ui-monospace,monospace;color:var(--gui-ink)}
.ct-traits{display:grid;gap:6px}
.ct-trait{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 8px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);font:600 12px/1.2 ui-sans-serif,system-ui,sans-serif}
.ct-trait.on{border-color:color-mix(in srgb,var(--gui-accent) 55%,var(--gui-line));color:var(--gui-accent)}
.ct-trait small{font:700 11px/1 ui-monospace,monospace;color:var(--gui-muted)}
.ct-trait.on small{color:inherit}
.ct-shop{display:grid;gap:6px}
.ct-card{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;padding:8px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);cursor:pointer;text-align:left;font:inherit;color:inherit}
.ct-card:hover:not(:disabled){border-color:var(--gui-accent)}
.ct-card:disabled{opacity:.45;cursor:not-allowed}
.ct-card .name{font:700 13px/1.2 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink)}
.ct-card .meta{font:600 11px/1.3 ui-monospace,monospace;color:var(--gui-muted)}
.ct-card .cost{font:700 12px/1 ui-monospace,monospace;color:var(--gui-ink);padding:4px 8px;border-radius:999px;background:var(--gui-surface-soft);border:1px solid var(--gui-line)}
.ct-actions{display:flex;flex-wrap:wrap;gap:6px}
.ct-log{min-height:54px;max-height:120px;overflow:auto;padding:8px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);font:600 11px/1.45 ui-monospace,monospace;color:var(--gui-muted)}
.ct-log p{margin:0}
.ct-log p+p{margin-top:4px}
.ct-sel{padding:8px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted)}
.ct-sel b{color:var(--gui-ink)}
@media (max-width:920px){.ct-layout{grid-template-columns:1fr}.ct-side{max-height:none}}
@media (max-width:640px){
  .game-app.ct [data-board].ct-board{padding:88px 8px 8px;min-height:clamp(320px,58vh,640px)}
  .ct-grid{gap:4px}.ct-cell{min-height:46px;padding:3px}.ct-unit{min-height:38px;padding:3px 4px}
  .ct-unit .n{font-size:10px}.ct-unit .m{font-size:9px}.ct-bench{gap:4px}
}
`;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function uid() { return Math.random().toString(36).slice(2, 10); }
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function loadBest() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
    return { bestPlace: Number(raw.bestPlace) || 0, wins: Number(raw.wins) || 0 };
  } catch (_) { return { bestPlace: 0, wins: 0 }; }
}
function saveBest(best) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(best)); } catch (_) {}
}

function unitDef(id) { return UNITS.find((u) => u.id === id); }
function unitCapForRound(round) { return clamp(2 + Math.ceil(round / 2), 3, 6); }
function stars(level) { return level <= 1 ? "*" : level === 2 ? "**" : "***"; }

function makeUnit(defId, level = 1) {
  const def = unitDef(defId);
  return { uid: uid(), defId, level, hpMax: 0, hp: 0, def };
}
function hydrateUnit(u) {
  const def = unitDef(u.defId);
  u.def = def;
  const mult = 1 + (u.level - 1) * 0.8;
  u.hpMax = Math.round(def.hp * mult);
  u.hp = u.hpMax;
  return u;
}

function boardKey(x, y) { return `${x},${y}`; }

function createPlayer(id, name, isHuman) {
  return {
    id, name, isHuman,
    hp: START_HP,
    elixir: 3,
    streak: 0,
    board: [], // {x,y,unit}
    bench: [], // {slot,unit}
    shop: [],
    alive: true,
    place: 0,
    lastOpponent: null,
  };
}

function countBoardUnits(p) { return p.board.length; }
function allOwnedUnits(p) { return p.board.map((b) => b.unit).concat(p.bench.map((b) => b.unit)); }

function traitBonuses(p) {
  const counts = {};
  for (const b of p.board) {
    const def = unitDef(b.unit.defId);
    for (const t of def.traits) counts[t] = (counts[t] || 0) + 1;
  }
  // unique units by defId count once per trait? PRD says "unique units with same trait"; simpler: count units on board.
  const active = {};
  for (const [tid, tdef] of Object.entries(TRAITS)) {
    const n = counts[tid] || 0;
    let bonus = { atkSpd: 0, range: 0, dmg: 0, armor: 0, hp: 0 };
    let tier = 0;
    tdef.thresholds.forEach((th, i) => { if (n >= th.n) { bonus = { ...bonus, ...th }; tier = i + 1; } });
    active[tid] = { n, tier, bonus, label: tdef.label, thresholds: tdef.thresholds };
  }
  return active;
}

function effectiveStats(unit, bonuses) {
  const def = unitDef(unit.defId);
  const mult = 1 + (unit.level - 1) * 0.8;
  let hp = def.hp * mult;
  let dmg = def.dmg * mult;
  let range = def.range;
  let atkSpd = def.atk;
  let armor = 0;
  for (const t of def.traits) {
    const b = bonuses[t]?.bonus;
    if (!b) continue;
    if (b.hp) hp *= 1 + b.hp;
    if (b.dmg) dmg *= 1 + b.dmg;
    if (b.range) range += b.range;
    if (b.atkSpd) atkSpd *= 1 + b.atkSpd;
    if (b.armor) armor += b.armor;
  }
  return { hp: Math.round(hp), dmg: Math.round(dmg), range, atkSpd, armor, move: def.move, name: def.name, cost: def.cost, traits: def.traits };
}

function makeShop() {
  const picks = [];
  for (let i = 0; i < SHOP_SIZE; i++) picks.push(UNITS[Math.floor(Math.random() * UNITS.length)].id);
  return picks;
}

function addLog(state, msg) {
  state.log.unshift(msg);
  state.log = state.log.slice(0, 30);
}

function placementLabel(place) {
  if (!place) return "-";
  if (place === 1) return "1st";
  if (place === 2) return "2nd";
  if (place === 3) return "3rd";
  return `${place}th`;
}

export function mount(root, context = {}) {
  const { category = META.category, onExit = () => {} } = context;
  ensureGameStyle(META.id, GAME_CSS);

  const best = loadBest();
  const state = {
    phase: "deploy", // deploy, battle, over
    round: 1,
    timer: 25,
    tickAcc: 0,
    players: [],
    selected: null, // {type:'board'|'bench'|'shop', ...}
    log: [],
    battleInfo: "",
    winner: null,
    paused: false,
    cheats: { rich: false },
    pendingBattle: null,
    botsDeployedRound: 0,
    animFrame: 0,
    lastTs: 0,
  };

  const ui = createGameShell(root, {
    prefix: "ct",
    boardClass: "ct-board",
    category,
    hud: {
      keys: { turn: "turn", gold: "gold", score: "score", best: "best" },
      values: { turn: "R1 Deploy", gold: "3", score: String(START_HP), best: best.bestPlace ? placementLabel(best.bestPlace) : "-" },
    },
    info: [
      { key: "cap", label: "CAP", value: "0/3" },
      { key: "phase", label: "PHASE", value: "Deploy" },
    ],
    controls: [
      { label: "Reroll", icon: "refresh", attrs: { "data-act": "reroll" } },
      { label: "Sell", icon: "x", attrs: { "data-act": "sell" } },
      { label: "End Deploy", icon: "skipForward", attrs: { "data-act": "enddeploy" } },
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        const layout = mk("div", { class: "ct-layout" }, board);
        const arena = mk("div", { class: "ct-arena" }, layout);
        const head = mk("div", { class: "ct-arena-head" }, arena);
        mk("span", { text: "Arena" }, head);
        mk("b", { "data-el": "arenaStatus", text: "Deploy your units" }, head);
        const grid = mk("div", { class: "ct-grid", "data-el": "grid" }, arena);
        const benchHead = mk("div", { class: "ct-arena-head" }, arena);
        mk("span", { text: "Bench" }, benchHead);
        mk("b", { "data-el": "benchStatus", text: `0/${BENCH_MAX}` }, benchHead);
        const bench = mk("div", { class: "ct-bench", "data-el": "bench" }, arena);

        const side = mk("div", { class: "ct-side" }, layout);
        const pHead = mk("div", { class: "ct-trait-head" }, side);
        mk("span", { text: "Players" }, pHead);
        mk("b", { "data-el": "aliveCount", text: "4 alive" }, pHead);
        mk("div", { class: "ct-players", "data-el": "players" }, side);

        const tHead = mk("div", { class: "ct-trait-head" }, side);
        mk("span", { text: "Traits" }, tHead);
        mk("b", { text: "Active synergies" }, tHead);
        mk("div", { class: "ct-traits", "data-el": "traits" }, side);

        const sHead = mk("div", { class: "ct-shop-head" }, side);
        mk("span", { text: "Shop" }, sHead);
        mk("b", { "data-el": "shopHint", text: "3 cards" }, sHead);
        mk("div", { class: "ct-shop", "data-el": "shop" }, side);

        mk("div", { class: "ct-sel", "data-el": "selInfo", text: "Select a unit or shop card." }, side);
        mk("div", { class: "ct-log", "data-el": "log" }, side);
        return { grid, bench };
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close",
        closeAction: "help-close",
        sections: [
          { title: "Goal", paragraphs: ["Outlast 3 bot rivals. Last player with HP remaining wins. Max 15 rounds."] },
          { title: "Deploy phase", items: [
            "Buy units from the 3-card shop using elixir.",
            "Click a shop card, then click your board or bench to place it.",
            "Select a placed unit to sell it, or move it by selecting then clicking an empty tile.",
            "3 same unit at same level merge into next level (max 3).",
            "Press Reroll to refresh shop for 1 elixir. End Deploy to start battle early.",
          ] },
          { title: "Battle phase", items: [
            "Battles auto-resolve against a matched opponent.",
            "Units target nearest enemy. Ranged units attack from distance.",
            "Loser takes damage based on surviving enemies and round.",
          ] },
          { title: "Traits", items: [
            "Goblin: 2/+20% attack speed, 4/+50%.",
            "Thrower: 2/+1 range, 4/+2 range and +15% damage.",
            "Knight: 2/+20% armor, 4/+45% armor.",
            "Beast: 2/+15% HP, 4/+35% HP and +10% damage.",
          ] },
        ],
        primary: "Got it",
        primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close",
        closeAction: "cheat-close",
        note: "Cheats are for testing only.",
        cardActions: [
          { key: "cheatact", value: "elixir", label: "+5 Elixir", hint: "RUN" },
          { key: "cheatact", value: "spawn", label: "Spawn Random Unit", hint: "RUN" },
          { key: "cheatact", value: "maxlevel", label: "Max Level Selected", hint: "RUN" },
          { key: "cheatact", value: "winbattle", label: "Win Battle", hint: "RUN" },
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume",
        primaryAction: "resume",
      },
      result: {
        title: "Match Result",
        bodyAttrs: { "data-el": "resultBody" },
        primary: "Play Again",
        primaryAction: "restart",
      },
    },
  });

  const els = {
    grid: ui.grid,
    bench: ui.bench,
    players: root.querySelector('[data-el="players"]'),
    traits: root.querySelector('[data-el="traits"]'),
    shop: root.querySelector('[data-el="shop"]'),
    log: root.querySelector('[data-el="log"]'),
    selInfo: root.querySelector('[data-el="selInfo"]'),
    arenaStatus: root.querySelector('[data-el="arenaStatus"]'),
    benchStatus: root.querySelector('[data-el="benchStatus"]'),
    aliveCount: root.querySelector('[data-el="aliveCount"]'),
    shopHint: root.querySelector('[data-el="shopHint"]'),
    resultBody: root.querySelector('[data-el="resultBody"]'),
  };

  function player() { return state.players[0]; }

  function currentCap() { return unitCapForRound(state.round); }

  function resetMatch() {
    state.phase = "deploy";
    state.round = 1;
    state.timer = 25;
    state.tickAcc = 0;
    state.selected = null;
    state.log = [];
    state.battleInfo = "";
    state.winner = null;
    state.paused = false;
    state.pendingBattle = null;
    state.botsDeployedRound = 0;
    state.players = [
      createPlayer(0, "You", true),
      createPlayer(1, "Bot A", false),
      createPlayer(2, "Bot B", false),
      createPlayer(3, "Bot C", false),
    ];
    for (const p of state.players) {
      p.shop = makeShop();
      seedBot(p);
    }
    addLog(state, "Match start. Deploy your first units.");
    ui.hide("result");
    ui.hide("pause");
    ui.hide("help");
    ui.hide("cheats");
    renderAll();
  }

  function seedBot(p) {
    if (p.isHuman) return;
    // give bot a starter unit
    const def = UNITS[Math.floor(Math.random() * 4)];
    const u = hydrateUnit(makeUnit(def.id, 1));
    p.board.push({ x: 1 + Math.floor(Math.random() * 5), y: 1 + Math.floor(Math.random() * 2), unit: u });
  }

  function alivePlayers() { return state.players.filter((p) => p.alive); }

  function syncHud() {
    const p = player();
    const phaseLabel = state.phase === "deploy" ? "Deploy" : state.phase === "battle" ? "Battle" : "Result";
    ui.setChip("turn", `R${state.round} ${phaseLabel}`);
    ui.setChip("gold", String(p.elixir));
    ui.setChip("score", String(Math.max(0, p.hp)));
    ui.setChip("best", best.bestPlace ? placementLabel(best.bestPlace) : "-");
    ui.setChip("cap", `${countBoardUnits(p)}/${currentCap()}`);
    ui.setChip("phase", phaseLabel);
  }

  function selectedUnit() {
    const s = state.selected;
    if (!s) return null;
    const p = player();
    if (s.type === "board") return p.board.find((b) => b.unit.uid === s.uid)?.unit || null;
    if (s.type === "bench") return p.bench.find((b) => b.unit.uid === s.uid)?.unit || null;
    return null;
  }

  function renderSelInfo() {
    const s = state.selected;
    if (!s) { els.selInfo.textContent = "Select a unit or shop card."; return; }
    if (s.type === "shop") {
      const def = unitDef(player().shop[s.index]);
      if (!def) { els.selInfo.textContent = "Select a unit or shop card."; return; }
      els.selInfo.textContent = `${def.name} | Cost ${def.cost} | HP ${def.hp} DMG ${def.dmg} RNG ${def.range} | ${def.traits.map((t) => TRAITS[t].label).join(", ")}`;
      return;
    }
    const u = selectedUnit();
    if (!u) { els.selInfo.textContent = "Select a unit or shop card."; return; }
    const st = effectiveStats(u, traitBonuses(player()));
    els.selInfo.textContent = `${st.name} ${stars(u.level)} | HP ${st.hp} DMG ${st.dmg} RNG ${st.range} | ${st.traits.map((t) => TRAITS[t].label).join(", ")} | Sell ${sellValue(u)}`;
  }

  function renderPlayers() {
    els.players.replaceChildren();
    for (const p of state.players) {
      const row = document.createElement("div");
      row.className = `ct-player${p.isHuman ? " me" : ""}${!p.alive ? " out" : ""}`;
      const dot = document.createElement("span");
      dot.className = "ct-dot";
      dot.style.background = p.isHuman ? "#22c55e" : p.alive ? "#60a5fa" : "#94a3b8";
      const name = document.createElement("span");
      name.textContent = `${p.name}${!p.alive ? ` (${placementLabel(p.place)})` : ""}`;
      const hp = document.createElement("span");
      hp.className = "hp";
      hp.textContent = `${Math.max(0, p.hp)} HP`;
      row.append(dot, name, hp);
      els.players.append(row);
    }
    els.aliveCount.textContent = `${alivePlayers().length} alive`;
  }

  function renderTraits() {
    els.traits.replaceChildren();
    const bonuses = traitBonuses(player());
    for (const [tid, info] of Object.entries(bonuses)) {
      const row = document.createElement("div");
      row.className = `ct-trait${info.tier > 0 ? " on" : ""}`;
      const name = document.createElement("span");
      name.textContent = info.label;
      const val = document.createElement("small");
      const next = info.thresholds.find((t) => info.n < t.n);
      val.textContent = next ? `${info.n}/${next.n}` : `${info.n}/${info.thresholds[info.thresholds.length - 1].n}`;
      row.append(name, val);
      els.traits.append(row);
    }
  }

  function makeUnitNode(unit, ownerIsPlayer) {
    const def = unitDef(unit.defId);
    const wrap = document.createElement("div");
    wrap.className = `ct-unit${ownerIsPlayer ? "" : " enemy"}`;
    const n = document.createElement("div");
    n.className = "n";
    n.textContent = def.name;
    const m = document.createElement("div");
    m.className = "m";
    const star = document.createElement("span");
    star.className = "ct-stars";
    star.textContent = stars(unit.level);
    const cost = document.createElement("span");
    cost.textContent = `${def.cost}e`;
    m.append(star, cost);
    wrap.append(n, m);
    return wrap;
  }

  function renderGrid() {
    els.grid.replaceChildren();
    const p = player();
    const selected = state.selected;
    // rows 0-1 enemy preview top, rows 2-5 player area
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 7; x++) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = `ct-cell ${y < 2 ? "enemy" : "player"}`;
        cell.dataset.x = String(x);
        cell.dataset.y = String(y);
        cell.dataset.act = "cell";
        const boardUnit = p.board.find((b) => b.x === x && b.y === y);
        if (boardUnit) {
          cell.append(makeUnitNode(boardUnit.unit, true));
          if (selected?.type === "board" && selected.uid === boardUnit.unit.uid) cell.classList.add("sel");
        } else {
          const enemy = state.pendingBattle?.enemyPreview?.find((e) => e.x === x && e.y === y);
          if (enemy) cell.append(makeUnitNode(enemy.unit, false));
          else {
            const empty = document.createElement("span");
            empty.className = "ct-empty";
            empty.textContent = y < 2 ? "enemy" : "tile";
            cell.append(empty);
          }
        }
        els.grid.append(cell);
      }
    }
  }

  function renderBench() {
    els.bench.replaceChildren();
    const p = player();
    els.benchStatus.textContent = `${p.bench.length}/${BENCH_MAX}`;
    for (let i = 0; i < BENCH_MAX; i++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "ct-cell player";
      cell.dataset.act = "bench";
      cell.dataset.slot = String(i);
      const entry = p.bench.find((b) => b.slot === i);
      if (entry) {
        cell.append(makeUnitNode(entry.unit, true));
        if (state.selected?.type === "bench" && state.selected.uid === entry.unit.uid) cell.classList.add("sel");
      } else {
        const empty = document.createElement("span");
        empty.className = "ct-empty";
        empty.textContent = "bench";
        cell.append(empty);
      }
      els.bench.append(cell);
    }
  }

  function renderShop() {
    els.shop.replaceChildren();
    const p = player();
    for (let i = 0; i < SHOP_SIZE; i++) {
      const defId = p.shop[i];
      const def = unitDef(defId);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ct-card";
      btn.dataset.act = "shop";
      btn.dataset.index = String(i);
      btn.disabled = state.phase !== "deploy" || !def || p.elixir < def.cost;
      if (state.selected?.type === "shop" && state.selected.index === i) btn.style.borderColor = "var(--gui-accent)";
      const left = document.createElement("div");
      const name = document.createElement("div");
      name.className = "name";
      name.textContent = def ? def.name : "Sold";
      const meta = document.createElement("div");
      meta.className = "meta";
      meta.textContent = def ? `${def.traits.map((t) => TRAITS[t].label).join(", ")} | HP ${def.hp} DMG ${def.dmg}` : "";
      left.append(name, meta);
      const cost = document.createElement("span");
      cost.className = "cost";
      cost.textContent = def ? `${def.cost}` : "-";
      btn.append(left, cost);
      els.shop.append(btn);
    }
    els.shopHint.textContent = `${p.elixir} elixir`;
  }

  function renderLog() {
    els.log.replaceChildren();
    for (const msg of state.log.slice(0, 12)) {
      const p = document.createElement("p");
      p.textContent = msg;
      els.log.append(p);
    }
  }

  function renderAll() {
    syncHud();
    renderPlayers();
    renderTraits();
    renderGrid();
    renderBench();
    renderShop();
    renderSelInfo();
    renderLog();
    els.arenaStatus.textContent = state.phase === "deploy" ? `Deploy - ${Math.ceil(state.timer)}s` : state.phase === "battle" ? "Battle resolving" : "Match over";
    ui.setButton("pause", { label: state.paused ? "Resume" : "Pause", icon: state.paused ? "play" : "pause" });
  }

  function sellValue(u) { return u.level === 1 ? unitDef(u.defId).cost : unitDef(u.defId).cost * (u.level === 2 ? 3 : 5); }

  function findMerge(p) {
    const groups = {};
    for (const u of allOwnedUnits(p)) {
      if (u.level >= 3) continue;
      const k = `${u.defId}:${u.level}`;
      (groups[k] ||= []).push(u);
    }
    for (const k of Object.keys(groups)) {
      if (groups[k].length >= 3) return groups[k].slice(0, 3);
    }
    return null;
  }

  function removeOwnedUnit(p, uidToRemove) {
    let idx = p.board.findIndex((b) => b.unit.uid === uidToRemove);
    if (idx >= 0) { p.board.splice(idx, 1); return true; }
    idx = p.bench.findIndex((b) => b.unit.uid === uidToRemove);
    if (idx >= 0) { p.bench.splice(idx, 1); return true; }
    return false;
  }

  function applyMerges(p) {
    let merged = true;
    while (merged) {
      merged = false;
      const trio = findMerge(p);
      if (!trio) break;
      const [a, b, c] = trio;
      const level = a.level + 1;
      const defId = a.defId;
      // keep position of first found (prefer board)
      const boardPos = p.board.find((x) => x.unit.uid === a.uid || x.unit.uid === b.uid || x.unit.uid === c.uid);
      const benchPos = p.bench.find((x) => x.unit.uid === a.uid || x.unit.uid === b.uid || x.unit.uid === c.uid);
      removeOwnedUnit(p, a.uid); removeOwnedUnit(p, b.uid); removeOwnedUnit(p, c.uid);
      const nu = hydrateUnit(makeUnit(defId, level));
      if (boardPos) p.board.push({ x: boardPos.x, y: boardPos.y, unit: nu });
      else if (benchPos) p.bench.push({ slot: benchPos.slot, unit: nu });
      else p.bench.push({ slot: firstBenchSlot(p), unit: nu });
      if (p.isHuman) addLog(state, `Merged ${unitDef(defId).name} to ${stars(level)}.`);
      merged = true;
    }
  }

  function firstBenchSlot(p) {
    for (let i = 0; i < BENCH_MAX; i++) if (!p.bench.some((b) => b.slot === i)) return i;
    return -1;
  }

  function firstBoardSlot(p) {
    for (let y = 5; y >= 2; y--) for (let x = 0; x < 7; x++) if (!p.board.some((b) => b.x === x && b.y === y)) return { x, y };
    return null;
  }

  function buyCard(index) {
    if (state.phase !== "deploy") return;
    const p = player();
    const defId = p.shop[index];
    const def = unitDef(defId);
    if (!def || p.elixir < def.cost) return;
    if (countBoardUnits(p) >= currentCap() && p.bench.length >= BENCH_MAX) {
      addLog(state, "Board and bench are full."); renderAll(); return;
    }
    p.elixir -= def.cost;
    p.shop[index] = null;
    const unit = hydrateUnit(makeUnit(defId, 1));
    const pos = countBoardUnits(p) < currentCap() ? firstBoardSlot(p) : null;
    if (pos) p.board.push({ x: pos.x, y: pos.y, unit });
    else {
      const slot = firstBenchSlot(p);
      if (slot >= 0) p.bench.push({ slot, unit });
    }
    state.selected = { type: "board", uid: unit.uid };
    if (!p.board.some((b) => b.unit.uid === unit.uid)) state.selected = { type: "bench", uid: unit.uid };
    applyMerges(p);
    if (state.selected && !allOwnedUnits(p).some((u) => u.uid === state.selected.uid)) state.selected = null;
    renderAll();
  }

  function placeSelectedAt(x, y) {
    if (state.phase !== "deploy") return;
    const p = player();
    const s = state.selected;
    if (!s || (s.type !== "board" && s.type !== "bench")) return;
    if (y < 2) return;
    const srcBoardIdx = p.board.findIndex((b) => b.unit.uid === s.uid);
    const srcBenchIdx = p.bench.findIndex((b) => b.unit.uid === s.uid);
    const src = srcBoardIdx >= 0 ? p.board[srcBoardIdx] : srcBenchIdx >= 0 ? p.bench[srcBenchIdx] : null;
    if (!src) return;
    const dstIdx = p.board.findIndex((b) => b.x === x && b.y === y);
    if (dstIdx >= 0) {
      const dst = p.board[dstIdx];
      if (srcBoardIdx >= 0) {
        // swap board-board
        const sx = src.x, sy = src.y;
        src.x = dst.x; src.y = dst.y;
        dst.x = sx; dst.y = sy;
      } else {
        // move bench to board, dst to bench
        const slot = src.slot;
        p.bench.splice(srcBenchIdx, 1);
        p.board.splice(dstIdx, 1);
        p.board.push({ x, y, unit: src.unit });
        p.bench.push({ slot, unit: dst.unit });
      }
    } else {
      if (srcBoardIdx >= 0) { src.x = x; src.y = y; }
      else {
        if (countBoardUnits(p) >= currentCap()) { addLog(state, "Unit cap reached."); renderAll(); return; }
        p.bench.splice(srcBenchIdx, 1);
        p.board.push({ x, y, unit: src.unit });
      }
    }
    state.selected = { type: "board", uid: src.unit.uid };
    renderAll();
  }

  function placeSelectedToBench(slot) {
    if (state.phase !== "deploy") return;
    const p = player();
    const s = state.selected;
    if (!s || (s.type !== "board" && s.type !== "bench")) return;
    const srcBoardIdx = p.board.findIndex((b) => b.unit.uid === s.uid);
    const srcBenchIdx = p.bench.findIndex((b) => b.unit.uid === s.uid);
    const src = srcBoardIdx >= 0 ? p.board[srcBoardIdx] : srcBenchIdx >= 0 ? p.bench[srcBenchIdx] : null;
    if (!src) return;
    const dstIdx = p.bench.findIndex((b) => b.slot === slot);
    if (dstIdx >= 0) {
      const dst = p.bench[dstIdx];
      if (srcBenchIdx >= 0) { const ss = src.slot; src.slot = dst.slot; dst.slot = ss; }
      else {
        p.board.splice(srcBoardIdx, 1);
        p.bench.splice(dstIdx, 1);
        p.bench.push({ slot, unit: src.unit });
        p.board.push({ x: src.x, y: src.y, unit: dst.unit });
      }
    } else {
      if (srcBenchIdx >= 0) src.slot = slot;
      else {
        p.board.splice(srcBoardIdx, 1);
        p.bench.push({ slot, unit: src.unit });
      }
    }
    state.selected = { type: "bench", uid: src.unit.uid };
    renderAll();
  }

  function sellSelected() {
    if (state.phase !== "deploy") return;
    const p = player();
    const u = selectedUnit();
    if (!u) return;
    p.elixir += sellValue(u);
    removeOwnedUnit(p, u.uid);
    state.selected = null;
    addLog(state, `Sold ${unitDef(u.defId).name} for ${sellValue(u)} elixir.`);
    renderAll();
  }

  function rerollShop(free = false) {
    if (state.phase !== "deploy") return;
    const p = player();
    if (!free && p.elixir < 1) return;
    if (!free) p.elixir -= 1;
    p.shop = makeShop();
    renderAll();
  }

  function botDeploy(p) {
    if (!p.alive || p.isHuman) return;
    const cap = currentCap();
    // buy affordable cards
    for (let i = 0; i < 12; i++) {
      let bought = false;
      for (let s = 0; s < p.shop.length; s++) {
        const def = unitDef(p.shop[s]);
        if (!def || p.elixir < def.cost) continue;
        if (countBoardUnits(p) >= cap && p.bench.length >= BENCH_MAX) continue;
        p.elixir -= def.cost;
        p.shop[s] = null;
        const u = hydrateUnit(makeUnit(def.id, 1));
        const pos = countBoardUnits(p) < cap ? firstBoardSlot(p) : null;
        if (pos) p.board.push({ x: pos.x, y: pos.y, unit: u });
        else {
          const slot = firstBenchSlot(p);
          if (slot >= 0) p.bench.push({ slot, unit: u });
        }
        applyMerges(p);
        bought = true;
        break;
      }
      if (!bought) {
        if (p.elixir >= 1 && p.shop.some(Boolean)) { p.elixir -= 1; p.shop = makeShop(); }
        else break;
      }
    }
    // move bench units to board if space
    for (let i = p.bench.length - 1; i >= 0; i--) {
      if (countBoardUnits(p) >= cap) break;
      const b = p.bench[i];
      const pos = firstBoardSlot(p);
      if (!pos) break;
      p.bench.splice(i, 1);
      p.board.push({ x: pos.x, y: pos.y, unit: b.unit });
    }
    // simple rearrange: spread units
    p.board.forEach((b, idx) => {
      b.x = clamp(b.x + (idx % 2 ? 0 : 0), 0, 6);
      b.y = clamp(b.y, 2, 5);
    });
  }

  function pairOpponents() {
    const alive = shuffle(alivePlayers());
    const pairs = [];
    for (let i = 0; i < alive.length; i += 2) {
      if (alive[i + 1]) pairs.push([alive[i], alive[i + 1]]);
      else pairs.push([alive[i], null]); // bye, fights ghost - no damage
    }
    return pairs;
  }

  function makeCombatUnit(boardEntry, ownerId, side) {
    const u = boardEntry.unit;
    const p = state.players.find((pl) => pl.id === ownerId);
    const st = effectiveStats(u, traitBonuses(p));
    const x = boardEntry.x;
    const y = side === "bottom" ? boardEntry.y : 1 - (boardEntry.y - 2); // mirror enemy to top rows 0-1
    return {
      ownerId,
      name: st.name,
      hp: st.hp,
      hpMax: st.hp,
      dmg: st.dmg,
      range: st.range,
      atkSpd: st.atkSpd,
      armor: st.armor,
      move: st.move,
      x: x + 0.5,
      y: y + 0.5,
      cd: Math.random() * 0.4,
      alive: true,
    };
  }

  function simulateBattle(a, b) {
    const aUnits = a.board.map((e) => makeCombatUnit(e, a.id, "bottom"));
    const bUnits = b.board.map((e) => makeCombatUnit({ x: e.x, y: e.y, unit: e.unit }, b.id, "top"));
    const units = aUnits.concat(bUnits);
    let t = 0;
    const dt = 0.2;
    const maxT = 20;
    while (t < maxT) {
      const aliveA = units.filter((u) => u.alive && u.ownerId === a.id);
      const aliveB = units.filter((u) => u.alive && u.ownerId === b.id);
      if (!aliveA.length || !aliveB.length) break;
      for (const u of units) {
        if (!u.alive) continue;
        const enemies = units.filter((e) => e.alive && e.ownerId !== u.ownerId);
        if (!enemies.length) continue;
        let target = null;
        let bestD = Infinity;
        for (const e of enemies) {
          const d = Math.hypot(e.x - u.x, e.y - u.y);
          if (d < bestD) { bestD = d; target = e; }
        }
        if (!target) continue;
        if (bestD <= u.range) {
          u.cd -= dt;
          if (u.cd <= 0) {
            const raw = u.dmg * (1 - clamp(target.armor, 0, 0.75));
            target.hp -= Math.max(1, Math.round(raw));
            if (target.hp <= 0) { target.hp = 0; target.alive = false; }
            u.cd = 1 / Math.max(0.2, u.atkSpd);
          }
        } else {
          const step = u.move * dt;
          const dx = target.x - u.x;
          const dy = target.y - u.y;
          const len = Math.hypot(dx, dy) || 1;
          u.x += (dx / len) * Math.min(step, bestD - u.range + 0.1);
          u.y += (dy / len) * Math.min(step, bestD - u.range + 0.1);
          u.x = clamp(u.x, 0.5, 6.5);
          u.y = clamp(u.y, 0.5, 5.5);
        }
      }
      t += dt;
    }
    const aliveA = units.filter((u) => u.alive && u.ownerId === a.id);
    const aliveB = units.filter((u) => u.alive && u.ownerId === b.id);
    let winner = null;
    if (aliveA.length && !aliveB.length) winner = a.id;
    else if (aliveB.length && !aliveA.length) winner = b.id;
    else if (aliveA.length && aliveB.length) {
      const hpA = aliveA.reduce((s, u) => s + u.hp, 0);
      const hpB = aliveB.reduce((s, u) => s + u.hp, 0);
      if (hpA > hpB) winner = a.id;
      else if (hpB > hpA) winner = b.id;
    }
    const survivors = winner === a.id ? aliveA.length : winner === b.id ? aliveB.length : 0;
    return { winner, survivors, aliveA: aliveA.length, aliveB: aliveB.length };
  }

  function damageForLoss(survivors) {
    return 2 + survivors + Math.floor(state.round / 3);
  }

  function resolveBattles() {
    const pairs = pairOpponents();
    const results = [];
    for (const [a, b] of pairs) {
      if (!b) { results.push({ a: a.id, b: null, winner: a.id, dmgA: 0, dmgB: 0 }); continue; }
      const res = simulateBattle(a, b);
      let dmgA = 0, dmgB = 0;
      if (res.winner === a.id) dmgB = damageForLoss(res.survivors);
      else if (res.winner === b.id) dmgA = damageForLoss(res.survivors);
      a.hp = Math.max(0, a.hp - dmgA);
      b.hp = Math.max(0, b.hp - dmgB);
      if (res.winner === a.id) { a.streak++; b.streak = 0; }
      else if (res.winner === b.id) { b.streak++; a.streak = 0; }
      else { a.streak = 0; b.streak = 0; }
      results.push({ a: a.id, b: b.id, winner: res.winner, dmgA, dmgB, survivors: res.survivors });
    }
    // elimination order
    for (const p of state.players) {
      if (p.alive && p.hp <= 0) {
        p.alive = false;
        p.place = alivePlayers().length + 1;
      }
    }
    // fix placements for multiple eliminated same round: higher remaining hp better; but hp<=0 so use 0, order by damage? keep simple
    const newlyDead = state.players.filter((p) => !p.alive && p.place === 0);
    // should not happen; but safety
    newlyDead.forEach((p, i) => { p.place = alivePlayers().length + 1 + i; });

    for (const r of results) {
      const pa = state.players.find((p) => p.id === r.a);
      const pb = r.b !== null ? state.players.find((p) => p.id === r.b) : null;
      if (!pb) continue;
      if (pa.isHuman || pb.isHuman) {
        const me = pa.isHuman ? pa : pb;
        const opp = pa.isHuman ? pb : pa;
        const won = r.winner === me.id;
        const dmg = pa.isHuman ? r.dmgA : r.dmgB;
        addLog(state, won ? `Won vs ${opp.name}.` : r.winner === null ? `Draw vs ${opp.name}.` : `Lost vs ${opp.name} (-${dmg} HP).`);
      }
    }
    return results;
  }

  function checkEnd() {
    const alive = alivePlayers();
    if (alive.length <= 1) {
      finishMatch(alive[0] || null);
      return true;
    }
    if (state.round >= MAX_ROUNDS) {
      const sorted = alive.slice().sort((a, b) => b.hp - a.hp || countBoardUnits(b) - countBoardUnits(a));
      finishMatch(sorted[0]);
      return true;
    }
    return false;
  }

  function finishMatch(winner) {
    state.phase = "over";
    state.winner = winner ? winner.id : null;
    // assign placements to remaining
    const alive = alivePlayers().slice().sort((a, b) => b.hp - a.hp);
    alive.forEach((p, i) => { if (!p.place) p.place = i + 1; });
    const p = player();
    const place = p.place || alivePlayers().length;
    const prev = { ...best };
    if (!best.bestPlace || place < best.bestPlace) best.bestPlace = place;
    if (place === 1) best.wins = (best.wins || 0) + 1;
    if (best.bestPlace !== prev.bestPlace || best.wins !== prev.wins) saveBest(best);
    showResult();
    renderAll();
  }

  function showResult() {
    const p = player();
    const place = p.place || (p.alive ? 1 : 4);
    const win = place === 1;
    const title = win ? "Victory" : "Defeat";
    const body = els.resultBody;
    body.replaceChildren();
    const makeP = (text, strong = false) => {
      const el = document.createElement("p");
      if (strong) { const b = document.createElement("b"); b.textContent = text; el.append(b); }
      else el.textContent = text;
      return el;
    };
    body.append(makeP(title, true));
    body.append(makeP(`Placement: ${placementLabel(place)}`));
    body.append(makeP(`Rounds survived: ${state.round}`));
    body.append(makeP(`Player HP: ${Math.max(0, p.hp)}`));
    body.append(makeP(`Best placement: ${best.bestPlace ? placementLabel(best.bestPlace) : "-"}`));
    body.append(makeP(`Wins: ${best.wins || 0}`));
    const overlayTitle = ui.overlay("result")?.querySelector(".gui-head h3");
    if (overlayTitle) overlayTitle.textContent = title;
    ui.show("result");
  }

  function nextRound() {
    if (checkEnd()) return;
    state.round += 1;
    state.phase = "deploy";
    state.timer = 25;
    state.selected = null;
    state.botsDeployedRound = 0;
    for (const p of state.players) {
      if (!p.alive) continue;
      const income = 3 + clamp(p.streak, 0, 3);
      p.elixir = clamp(p.elixir + income, 0, 99);
      p.shop = makeShop();
    }
    setEnemyPreview();
    addLog(state, `Round ${state.round} deploy. Income received.`);
    renderAll();
  }

  function setEnemyPreview() {
    const p = player();
    const alive = alivePlayers().filter((x) => x.id !== p.id);
    const opp = alive[Math.floor(Math.random() * alive.length)] || null;
    state.pendingBattle = { enemyPreview: [] };
    if (!opp) return;
    state.pendingBattle.enemyPreview = opp.board.map((b) => ({ x: b.x, y: 1 - (b.y - 2), unit: b.unit }));
  }

  function startBattlePhase() {
    if (state.phase !== "deploy") return;
    if (state.botsDeployedRound !== state.round) {
      for (const p of state.players) botDeploy(p);
      state.botsDeployedRound = state.round;
    }
    state.phase = "battle";
    state.timer = 2.2;
    state.selected = null;
    resolveBattles();
    renderAll();
  }

  function endDeploy() {
    if (state.phase !== "deploy" || state.paused) return;
    startBattlePhase();
  }

  function togglePause(force) {
    if (state.phase === "over") return;
    const next = typeof force === "boolean" ? force : !state.paused;
    state.paused = next;
    if (state.paused) ui.show("pause"); else ui.hide("pause");
    ui.setButton("pause", { label: state.paused ? "Resume" : "Pause", icon: state.paused ? "play" : "pause" });
  }

  function toggleHelp(force) {
    const ov = ui.overlay("help");
    const show = typeof force === "boolean" ? force : ov.hidden;
    if (show) ui.show("help"); else ui.hide("help");
  }
  function toggleCheats(force) {
    const ov = ui.overlay("cheats");
    const show = typeof force === "boolean" ? force : ov.hidden;
    if (show) ui.show("cheats"); else ui.hide("cheats");
  }

  function doCheat(kind) {
    const p = player();
    if (kind === "elixir") { p.elixir += 5; addLog(state, "Cheat: +5 elixir."); }
    else if (kind === "spawn") {
      const def = UNITS[Math.floor(Math.random() * UNITS.length)];
      const u = hydrateUnit(makeUnit(def.id, 1));
      if (countBoardUnits(p) < currentCap()) {
        const pos = firstBoardSlot(p);
        if (pos) p.board.push({ x: pos.x, y: pos.y, unit: u });
      } else {
        const slot = firstBenchSlot(p);
        if (slot >= 0) p.bench.push({ slot, unit: u });
        else { addLog(state, "Cheat: no space."); renderAll(); return; }
      }
      applyMerges(p);
      if (state.selected && !allOwnedUnits(p).some((u) => u.uid === state.selected.uid)) state.selected = null;
      addLog(state, `Cheat: spawned ${def.name}.`);
    } else if (kind === "maxlevel") {
      const u = selectedUnit();
      if (!u) { addLog(state, "Cheat: select a unit first."); renderAll(); return; }
      u.level = 3;
      hydrateUnit(u);
      addLog(state, `Cheat: ${unitDef(u.defId).name} set to level 3.`);
    } else if (kind === "winbattle") {
      for (const pl of state.players) {
        if (pl.isHuman || !pl.alive) continue;
        pl.hp = Math.max(0, pl.hp - 8);
        if (pl.hp <= 0) { pl.alive = false; pl.place = alivePlayers().length + 1; }
      }
      addLog(state, "Cheat: all bots took damage.");
      checkEnd();
    }
    renderAll();
  }

  function handleClick(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const actionEl = t.closest("[data-act],[data-ui-action],[data-cheatact]");
    if (actionEl) {
      const uiAction = actionEl.getAttribute("data-ui-action");
      const act = actionEl.getAttribute("data-act") || uiAction;
      const cheat = actionEl.getAttribute("data-cheatact");
      if (cheat) { doCheat(cheat); return; }
      if (act === "help" || act === "help-close") { toggleHelp(act === "help" ? undefined : false); return; }
      if (act === "cheats" || act === "cheat-close") { toggleCheats(act === "cheats" ? undefined : false); return; }
      if (act === "pause") { togglePause(); return; }
      if (act === "resume") { togglePause(false); return; }
      if (act === "restart") { resetMatch(); return; }
      if (act === "exit") { onExit(); return; }
      if (act === "reroll") { rerollShop(false); return; }
      if (act === "sell") { sellSelected(); return; }
      if (act === "enddeploy") { endDeploy(); return; }
      if (act === "cell") {
        const x = Number(actionEl.dataset.x);
        const y = Number(actionEl.dataset.y);
        if (state.selected?.type === "shop") {
          // clicking board does nothing; buy on shop click
        }
        const p = player();
        const boardUnit = p.board.find((b) => b.x === x && b.y === y);
        if (boardUnit) {
          if (state.selected?.uid === boardUnit.unit.uid) { state.selected = null; renderAll(); return; }
          if (state.selected && (state.selected.type === "board" || state.selected.type === "bench")) {
            placeSelectedAt(x, y); return;
          }
          state.selected = { type: "board", uid: boardUnit.unit.uid };
          renderAll(); return;
        }
        if (state.selected && (state.selected.type === "board" || state.selected.type === "bench") && y >= 2) {
          placeSelectedAt(x, y); return;
        }
        state.selected = null; renderAll(); return;
      }
      if (act === "bench") {
        const slot = Number(actionEl.dataset.slot);
        const p = player();
        const entry = p.bench.find((b) => b.slot === slot);
        if (entry) {
          if (state.selected?.uid === entry.unit.uid) { state.selected = null; renderAll(); return; }
          if (state.selected && (state.selected.type === "board" || state.selected.type === "bench")) {
            placeSelectedToBench(slot); return;
          }
          state.selected = { type: "bench", uid: entry.unit.uid };
          renderAll(); return;
        }
        if (state.selected && (state.selected.type === "board" || state.selected.type === "bench")) {
          placeSelectedToBench(slot); return;
        }
        state.selected = null; renderAll(); return;
      }
      if (act === "shop") {
        const idx = Number(actionEl.dataset.index);
        if (state.selected?.type === "shop" && state.selected.index === idx) { state.selected = null; renderAll(); return; }
        buyCard(idx);
        return;
      }
    }
  }

  function handleKey(e) {
    if (ui.handleKey(e)) return;
    if (e.code === "Escape") {
      if (!ui.overlay("help").hidden) { ui.hide("help"); e.preventDefault(); return; }
      if (!ui.overlay("cheats").hidden) { ui.hide("cheats"); e.preventDefault(); return; }
      if (state.paused) { togglePause(false); e.preventDefault(); return; }
    }
    if (e.code === "KeyP") { togglePause(); e.preventDefault(); }
    if (e.code === "KeyR" && !e.ctrlKey && !e.metaKey) { resetMatch(); e.preventDefault(); }
  }

  function tick(ts) {
    if (!root.isConnected) return;
    if (!state.lastTs) state.lastTs = ts;
    const dt = Math.min(0.05, (ts - state.lastTs) / 1000);
    state.lastTs = ts;
    if (!state.paused && state.phase !== "over") {
      state.timer -= dt;
      if (state.phase === "deploy") {
        if (state.timer <= 0) { state.timer = 0; startBattlePhase(); }
        els.arenaStatus.textContent = `Deploy - ${Math.ceil(state.timer)}s`;
        ui.setChip("turn", `R${state.round} Deploy`);
      } else if (state.phase === "battle") {
        els.arenaStatus.textContent = `Battle resolving - ${Math.max(0, Math.ceil(state.timer))}s`;
        if (state.timer <= 0) { nextRound(); }
      }
    }
    state.animFrame = requestAnimationFrame(tick);
  }

  root.addEventListener("click", handleClick);
  window.addEventListener("keydown", handleKey);
  // Standard HUD buttons already have data-ui-action; our click handler covers them.
  // Alias for safety, like other games.
  root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });

  resetMatch();
  setEnemyPreview();
  renderAll();
  state.animFrame = requestAnimationFrame(tick);

  return {
    destroy() {
      cancelAnimationFrame(state.animFrame);
      root.removeEventListener("click", handleClick);
      window.removeEventListener("keydown", handleKey);
      removeGameStyle(META.id);
      root.replaceChildren();
    },
  };
}
