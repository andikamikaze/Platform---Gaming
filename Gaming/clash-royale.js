import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "clash-royale",
  name: "Clash Royale",
  category: "strategy",
  catLabel: "Strategy",
  desc: "Deploy cards, spend elixir, and destroy enemy towers in a fast 1v1 arena battle.",
  bg: ["#1d4ed8", "#0f172a"],
  bestKey: "clashRoyaleBest",
};

const GAME_CSS = `
/* ---- clash-royale (.cr-) ---- */
.cr [data-board]{position:relative;overflow:hidden;min-height:min(72dvh,720px);padding:48px 0 0;background:linear-gradient(180deg,#0b1220,#111827)}
.cr [data-board]:has(.gui-ov:not([hidden])){min-height:min(76dvh,760px)}
.cr .cr-canvas{display:block;width:100%;height:auto;max-width:100%;margin:0 auto;border-radius:12px;touch-action:none;user-select:none}
.cr .gui-board-top{pointer-events:none}
.cr .gui-board-top .gui-chip{background:color-mix(in srgb,var(--gui-surface) 88%,transparent);backdrop-filter:blur(4px)}
.cr .cr-hand{position:absolute;left:10px;right:10px;bottom:10px;z-index:2;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;pointer-events:auto}
.cr .cr-card{appearance:none;border:1px solid var(--gui-line);background:color-mix(in srgb,var(--gui-surface) 92%,#0f172a);color:var(--gui-ink);border-radius:12px;padding:8px 6px;min-height:74px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer;box-shadow:0 6px 16px rgba(0,0,0,.18);transition:transform .12s,border-color .12s,background .12s}
.cr .cr-card:hover{border-color:var(--gui-accent)}
.cr .cr-card.sel{border-color:var(--gui-accent);background:var(--gui-accent-soft);transform:translateY(-2px)}
.cr .cr-card:disabled{opacity:.45;cursor:not-allowed;transform:none}
.cr .cr-card b{font-size:11px;line-height:1.2;text-align:center}
.cr .cr-card small{font-size:10px;color:var(--gui-muted);line-height:1.2;text-align:center}
.cr .cr-card .cr-cost{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:999px;background:#7c3aed;color:#fff;font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;margin-bottom:2px}
.cr .cr-card.next{opacity:.85}
.cr .cr-card.next .cr-cost{background:#475569}
.cr .cr-banner{position:absolute;left:50%;top:58px;transform:translateX(-50%);z-index:2;padding:6px 12px;border-radius:999px;background:rgba(15,23,42,.78);color:#fff;font:700 12px/1.2 system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .2s}
.cr .cr-banner.on{opacity:1}
@media (max-width:640px){
  .cr [data-board]{padding-top:44px;min-height:min(68dvh,620px)}
  .cr .cr-hand{gap:6px;bottom:8px;left:8px;right:8px}
  .cr .cr-card{min-height:68px;padding:6px 4px;border-radius:10px}
  .cr .cr-card b{font-size:10px}
  .cr .cr-card small{font-size:9px}
}
`;

const W = 540, H = 960;
const RIVER_Y = H / 2;
const BRIDGE_W = 92;
const BRIDGES = [W * 0.28, W * 0.72];
const MATCH_TIME = 180;
const DOUBLE_TIME = 60;
const OVERTIME_TIME = 120;
const TICK = 1 / 60;
const MAX_ELIXIR = 10;
const START_ELIXIR = 5;
const ELIXIR_RATE = 1 / 2.8;
const ELIXIR_RATE_X2 = 1 / 1.4;
const BEST_KEY = META.bestKey;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, "0")}`;
};

const CARDS = {
  knight:   { id:"knight",   name:"Knight",   type:"troop",    cost:3, hp:420, dmg:45,  hit:1.1, speed:42, range:24, radius:16, color:"#60a5fa", desc:"Tough melee fighter." },
  archers:  { id:"archers",  name:"Archers",  type:"troop",    cost:3, hp:160, dmg:28,  hit:1.0, speed:44, range:120,radius:13, color:"#f472b6", count:2, desc:"Two ranged shooters." },
  spears:   { id:"spears",   name:"Spearmen", type:"troop",    cost:2, hp:140, dmg:22,  hit:0.9, speed:58, range:22, radius:12, color:"#34d399", count:3, desc:"Fast cheap swarm." },
  giant:    { id:"giant",    name:"Giant",    type:"troop",    cost:5, hp:980, dmg:70,  hit:1.5, speed:28, range:24, radius:20, color:"#fb923c", towerOnly:true, desc:"Slow tower crusher." },
  bomber:   { id:"bomber",   name:"Bomber",   type:"troop",    cost:3, hp:170, dmg:65,  hit:1.4, speed:40, range:95, radius:14, color:"#f87171", splash:45, desc:"Area damage thrower." },
  fireball: { id:"fireball", name:"Fireball", type:"spell",    cost:4, dmg:170, radius:58, color:"#f97316", desc:"Area spell damage." },
  arrows:   { id:"arrows",   name:"Arrows",   type:"spell",    cost:3, dmg:95,  radius:72, color:"#a78bfa", desc:"Wide area spell." },
  cannon:   { id:"cannon",   name:"Cannon",   type:"building", cost:3, hp:420, dmg:55,  hit:0.9, range:125,radius:22, life:24, color:"#94a3b8", desc:"Defensive building." },
};
const DECK = ["knight","archers","spears","giant","bomber","fireball","arrows","cannon"];

function cardById(id) { return CARDS[id]; }

function makeTower(side, kind, x, y) {
  const isKing = kind === "king";
  return {
    id: `${side}-${kind}-${x}`,
    side, kind, x, y,
    hp: isKing ? 2400 : 1400,
    maxHp: isKing ? 2400 : 1400,
    range: isKing ? 130 : 120,
    dmg: isKing ? 55 : 45,
    hit: 0.9,
    cd: 0,
    active: !isKing,
    dead: false,
    radius: isKing ? 34 : 28,
  };
}

function initialTowers() {
  return [
    makeTower("player", "princess", W * 0.22, H - 210),
    makeTower("player", "king", W * 0.5, H - 105),
    makeTower("player", "princess", W * 0.78, H - 210),
    makeTower("enemy", "princess", W * 0.22, 210),
    makeTower("enemy", "king", W * 0.5, 105),
    makeTower("enemy", "princess", W * 0.78, 210),
  ];
}

function shuffle(arr, rand=Math.random) {
  const a = arr.slice();
  for (let i=a.length-1;i>0;i--) { const j=Math.floor(rand()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}

function newMatch() {
  const deck = shuffle(DECK);
  const botDeck = shuffle(DECK);
  return {
    phase: "play", // play | overtime | over
    timeLeft: MATCH_TIME,
    overtime: false,
    elixir: START_ELIXIR,
    botElixir: START_ELIXIR,
    crowns: { player: 0, enemy: 0 },
    towers: initialTowers(),
    units: [],
    buildings: [],
    effects: [],
    deckQueue: deck.slice(4),
    hand: deck.slice(0,4),
    next: deck[4],
    botQueue: botDeck.slice(4),
    botHand: botDeck.slice(0,4),
    botNext: botDeck[4],
    selected: null,
    winner: null,
    reason: "",
    botTimer: 1.2,
    frozen: false,
    lastTick: 0,
  };
}

function sideSign(side) { return side === "player" ? -1 : 1; }
function enemySide(side) { return side === "player" ? "enemy" : "player"; }
function inOwnHalf(side, y) { return side === "player" ? y > RIVER_Y - 10 : y < RIVER_Y + 10; }
function laneForX(x) { return x < W / 2 ? "left" : "right"; }
function bridgeX(lane) { return lane === "left" ? BRIDGES[0] : BRIDGES[1]; }
function deployLimitY(side) {
  // if enemy princess on that lane is dead, allow some forward placement
  return side === "player" ? RIVER_Y + 8 : RIVER_Y - 8;
}

function canDeploy(state, side, cardId, x, y) {
  const card = cardById(cardId);
  if (!card || state.phase === "over") return false;
  const el = side === "player" ? state.elixir : state.botElixir;
  if (el < card.cost) return false;
  x = clamp(x, 40, W - 40);
  y = clamp(y, 60, H - 60);
  if (card.type === "spell") return true;
  // deployment side rules
  const lane = laneForX(x);
  const enemyPrincessDead = state.towers.some(t => t.side === enemySide(side) && t.kind === "princess" && t.dead && ((lane === "left" && t.x < W/2) || (lane === "right" && t.x > W/2)));
  if (side === "player") {
    const limit = enemyPrincessDead ? RIVER_Y - 70 : RIVER_Y + 8;
    if (y < limit) return false;
  } else {
    const limit = enemyPrincessDead ? RIVER_Y + 70 : RIVER_Y - 8;
    if (y > limit) return false;
  }
  return true;
}

function spendElixir(state, side, amount) {
  if (side === "player") state.elixir = clamp(state.elixir - amount, 0, MAX_ELIXIR);
  else state.botElixir = clamp(state.botElixir - amount, 0, MAX_ELIXIR);
}

function cycleHand(state, side, cardId) {
  const hand = side === "player" ? state.hand : state.botHand;
  const queue = side === "player" ? state.deckQueue : state.botQueue;
  const idx = hand.indexOf(cardId);
  if (idx < 0) return;
  const next = queue.shift();
  queue.push(cardId);
  hand[idx] = next;
  if (side === "player") state.next = state.deckQueue[0] || cardId;
  else state.botNext = state.botQueue[0] || cardId;
}

function spawnTroop(state, side, card, x, y) {
  const count = card.count || 1;
  for (let i = 0; i < count; i++) {
    const ox = count === 1 ? 0 : (i - (count - 1) / 2) * 18;
    const oy = count === 1 ? 0 : (i % 2 === 0 ? -8 : 8);
    state.units.push({
      id: Math.random().toString(36).slice(2,9),
      side, card: card.id,
      x: clamp(x + ox, 30, W - 30),
      y: clamp(y + oy, 40, H - 40),
      hp: card.hp, maxHp: card.hp,
      dmg: card.dmg, hit: card.hit, cd: Math.random() * 0.3,
      speed: card.speed, range: card.range, radius: card.radius,
      splash: card.splash || 0, towerOnly: !!card.towerOnly,
      color: card.color, lane: laneForX(x),
    });
  }
}

function spawnBuilding(state, side, card, x, y) {
  state.buildings.push({
    id: Math.random().toString(36).slice(2,9),
    side, card: card.id,
    x: clamp(x, 40, W - 40), y: clamp(y, 60, H - 60),
    hp: card.hp, maxHp: card.hp,
    dmg: card.dmg, hit: card.hit, cd: 0,
    range: card.range, radius: card.radius, life: card.life, color: card.color,
  });
}

function damageTower(state, tower, dmg) {
  if (tower.dead) return;
  tower.hp -= dmg;
  if (tower.kind === "king" && !tower.active) tower.active = true;
  if (tower.hp <= 0) {
    tower.hp = 0; tower.dead = true;
    state.crowns[tower.side === "player" ? "enemy" : "player"] += 1;
    state.effects.push({ type:"ring", x:tower.x, y:tower.y, r:20, maxR:70, life:0.8, color:"#fbbf24" });
    if (tower.kind === "princess") {
      const king = state.towers.find(t => t.side === tower.side && t.kind === "king");
      if (king) king.active = true;
    }
    if (tower.kind === "king") {
      const winner = tower.side === "player" ? "enemy" : "player";
      endMatch(state, winner, "King tower destroyed");
    }
  }
}

function applySpell(state, side, card, x, y) {
  const foe = enemySide(side);
  for (const u of state.units) {
    if (u.side !== foe) continue;
    if (dist(x,y,u.x,u.y) <= card.radius) u.hp -= card.dmg;
  }
  for (const b of state.buildings) {
    if (b.side !== foe) continue;
    if (dist(x,y,b.x,b.y) <= card.radius + b.radius) b.hp -= card.dmg;
  }
  for (const t of state.towers) {
    if (t.side !== foe || t.dead) continue;
    if (dist(x,y,t.x,t.y) <= card.radius + t.radius) damageTower(state, t, card.dmg);
  }
  state.effects.push({ type:"ring", x, y, r:10, maxR:card.radius, life:0.45, color:card.color });
}

function deployCard(state, side, cardId, x, y) {
  if (!canDeploy(state, side, cardId, x, y)) return false;
  const card = cardById(cardId);
  spendElixir(state, side, card.cost);
  cycleHand(state, side, cardId);
  if (card.type === "spell") applySpell(state, side, card, x, y);
  else if (card.type === "building") spawnBuilding(state, side, card, x, y);
  else spawnTroop(state, side, card, x, y);
  state.effects.push({ type:"pulse", x, y, r:8, maxR:28, life:0.3, color: side === "player" ? "#60a5fa" : "#f87171" });
  return true;
}

function targetFor(unit, state) {
  const foe = enemySide(unit.side);
  let best = null, bestD = Infinity;
  const consider = (obj, type) => {
    const d = dist(unit.x, unit.y, obj.x, obj.y) - (obj.radius || 0);
    if (d < bestD) { bestD = d; best = { obj, type }; }
  };
  if (!unit.towerOnly) {
    for (const u of state.units) if (u.side === foe && u.hp > 0) consider(u, "unit");
    for (const b of state.buildings) if (b.side === foe && b.hp > 0) consider(b, "building");
  }
  for (const t of state.towers) if (t.side === foe && !t.dead && (t.kind !== "king" || t.active)) consider(t, "tower");
  // if king inactive and no princess targets, include it? no, only when active
  if (!best) {
    for (const t of state.towers) if (t.side === foe && !t.dead) consider(t, "tower");
  }
  return best;
}

function moveUnit(unit, state, dt) {
  const target = targetFor(unit, state);
  if (!target) return;
  const obj = target.obj;
  const d = dist(unit.x, unit.y, obj.x, obj.y) - (obj.radius || 0);
  if (d <= unit.range) return;
  // pathing: move toward bridge when on own side and need to cross river
  let tx = obj.x, ty = obj.y;
  const needBridge = (unit.side === "player" && unit.y > RIVER_Y && obj.y < RIVER_Y) || (unit.side === "enemy" && unit.y < RIVER_Y && obj.y > RIVER_Y);
  if (needBridge) {
    const bx = bridgeX(unit.lane || laneForX(unit.x));
    const onBridgeY = unit.side === "player" ? RIVER_Y + 20 : RIVER_Y - 20;
    const pastBridgeY = unit.side === "player" ? RIVER_Y - 20 : RIVER_Y + 20;
    const atBridgeX = Math.abs(unit.x - bx) < 26;
    if (!atBridgeX) { tx = bx; ty = onBridgeY; }
    else if ((unit.side === "player" && unit.y > pastBridgeY) || (unit.side === "enemy" && unit.y < pastBridgeY)) { tx = bx; ty = obj.y; }
  }
  const dx = tx - unit.x, dy = ty - unit.y;
  const len = Math.hypot(dx, dy) || 1;
  unit.x = clamp(unit.x + (dx / len) * unit.speed * dt, 24, W - 24);
  unit.y = clamp(unit.y + (dy / len) * unit.speed * dt, 24, H - 24);
}

function attackTarget(state, attacker, target, dt, isTower=false) {
  attacker.cd -= dt;
  if (attacker.cd > 0) return;
  const obj = target.obj;
  const d = dist(attacker.x, attacker.y, obj.x, obj.y) - (obj.radius || 0);
  const range = attacker.range + (isTower ? 0 : 0);
  if (d > range) return;
  attacker.cd = attacker.hit;
  if (target.type === "unit") {
    obj.hp -= attacker.dmg;
    if (attacker.splash) {
      for (const u of state.units) {
        if (u.side !== obj.side || u === obj) continue;
        if (dist(obj.x, obj.y, u.x, u.y) <= attacker.splash) u.hp -= attacker.dmg * 0.7;
      }
    }
  } else if (target.type === "building") {
    obj.hp -= attacker.dmg;
  } else if (target.type === "tower") {
    damageTower(state, obj, attacker.dmg);
  }
  state.effects.push({ type:"hit", x:obj.x, y:obj.y, life:0.18, color: attacker.color || "#fff" });
}

function updateUnits(state, dt) {
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    const target = targetFor(u, state);
    if (target) {
      const d = dist(u.x,u.y,target.obj.x,target.obj.y) - (target.obj.radius||0);
      if (d <= u.range) attackTarget(state, u, target, dt);
      else moveUnit(u, state, dt);
    } else {
      u.y += sideSign(u.side) * u.speed * dt;
    }
  }
  state.units = state.units.filter(u => u.hp > 0);
}

function updateBuildings(state, dt) {
  for (const b of state.buildings) {
    b.life -= dt;
    if (b.life <= 0) { b.hp = 0; continue; }
    b.cd -= dt;
    if (b.cd > 0) continue;
    const foe = enemySide(b.side);
    let best=null, bestD=Infinity;
    for (const u of state.units) {
      if (u.side !== foe || u.hp <= 0) continue;
      const d = dist(b.x,b.y,u.x,u.y);
      if (d <= b.range && d < bestD) { bestD=d; best={obj:u,type:"unit"}; }
    }
    if (best) { b.cd = b.hit; best.obj.hp -= b.dmg; state.effects.push({type:"hit",x:best.obj.x,y:best.obj.y,life:0.15,color:b.color}); }
  }
  state.buildings = state.buildings.filter(b => b.hp > 0);
}

function updateTowers(state, dt) {
  for (const t of state.towers) {
    if (t.dead || !t.active) continue;
    t.cd -= dt;
    if (t.cd > 0) continue;
    const foe = enemySide(t.side);
    let best=null, bestD=Infinity;
    const consider = (obj,type) => {
      const d = dist(t.x,t.y,obj.x,obj.y);
      if (d <= t.range && d < bestD) { bestD=d; best={obj,type}; }
    };
    for (const u of state.units) if (u.side === foe && u.hp > 0) consider(u,"unit");
    for (const b of state.buildings) if (b.side === foe && b.hp > 0) consider(b,"building");
    if (best) { t.cd = t.hit; if (best.type === "unit") best.obj.hp -= t.dmg; else if (best.type === "building") best.obj.hp -= t.dmg; state.effects.push({type:"hit",x:best.obj.x,y:best.obj.y,life:0.15,color:"#fde68a"}); }
  }
  state.units = state.units.filter(u => u.hp > 0);
  state.buildings = state.buildings.filter(b => b.hp > 0);
}

function endMatch(state, winner, reason) {
  if (state.phase === "over") return;
  state.phase = "over";
  state.winner = winner; // "player" | "enemy" | "draw"
  state.reason = reason;
}

function checkTimerEnd(state) {
  if (state.phase === "over") return;
  if (state.timeLeft > 0) return;
  if (!state.overtime) {
    if (state.crowns.player !== state.crowns.enemy) {
      endMatch(state, state.crowns.player > state.crowns.enemy ? "player" : "enemy", "Time over");
      return;
    }
    state.overtime = true;
    state.phase = "overtime";
    state.timeLeft = OVERTIME_TIME;
    return;
  }
  // overtime ended: tiebreak by lowest tower HP remaining total? PRD says lowest-HP tower has more HP loses; simplified: compare lowest remaining tower hp, else draw
  const lowest = (side) => {
    const hs = state.towers.filter(t => t.side === side && !t.dead).map(t => t.hp);
    return hs.length ? Math.min(...hs) : 0;
  };
  const lp = lowest("player"), le = lowest("enemy");
  if (lp === le) endMatch(state, "draw", "Draw");
  else endMatch(state, lp > le ? "player" : "enemy", "Tiebreaker");
}

function updateElixir(state, dt) {
  const rate = (state.timeLeft <= DOUBLE_TIME || state.overtime) ? ELIXIR_RATE_X2 : ELIXIR_RATE;
  state.elixir = clamp(state.elixir + rate * dt, 0, MAX_ELIXIR);
  state.botElixir = clamp(state.botElixir + rate * dt, 0, MAX_ELIXIR);
}

function botThink(state, dt) {
  state.botTimer -= dt;
  if (state.botTimer > 0 || state.phase === "over") return;
  state.botTimer = 0.9 + Math.random() * 0.9;
  const playable = state.botHand.filter(id => cardById(id).cost <= state.botElixir);
  if (!playable.length) { state.botTimer = 0.4; return; }
  // simple priorities: defend if enemy near bot towers, else push
  let threat = null, threatD = Infinity;
  for (const u of state.units) {
    if (u.side !== "player") continue;
    if (u.y < RIVER_Y) { const d = RIVER_Y - u.y; if (d < threatD) { threatD=d; threat=u; } }
  }
  let cardId = playable[Math.floor(Math.random()*playable.length)];
  // prefer cheap defense or giant push
  if (threat) {
    const def = playable.find(id => ["cannon","spears","archers","knight","bomber","arrows","fireball"].includes(id));
    if (def) cardId = def;
  } else {
    const push = playable.find(id => ["giant","knight","archers","bomber"].includes(id));
    if (push && state.botElixir >= 5) cardId = push;
  }
  const card = cardById(cardId);
  let x = W * (0.3 + Math.random()*0.4), y = 260;
  if (card.type === "spell") {
    // target player cluster near bridge or tower
    let tx=W/2, ty=H-260, best=0;
    for (const u of state.units) if (u.side==="player") { let n=0; for (const o of state.units) if (o.side==="player" && dist(u.x,u.y,o.x,o.y)<card.radius) n++; if (n>best){best=n;tx=u.x;ty=u.y;} }
    if (best===0) { tx = W/2; ty = H-220; }
    x=tx; y=ty;
  } else if (threat) {
    x = clamp(threat.x + (Math.random()-0.5)*40, 60, W-60);
    y = clamp(threat.y - 40, 120, RIVER_Y - 30);
    if (card.type === "building") y = clamp(threat.y - 70, 140, RIVER_Y - 40);
  } else {
    const lane = Math.random() < 0.5 ? "left" : "right";
    x = bridgeX(lane) + (Math.random()-0.5)*30;
    y = card.type === "building" ? 300 : 260;
    if (card.id === "giant") y = 170;
  }
  deployCard(state, "enemy", cardId, x, y);
}

function updateEffects(state, dt) {
  for (const e of state.effects) {
    e.life -= dt;
    if (e.type === "ring" || e.type === "pulse") e.r = lerp(e.r, e.maxR, 0.18);
  }
  state.effects = state.effects.filter(e => e.life > 0);
}

function step(state, dt) {
  if (state.phase === "over") return;
  if (!state.frozen) state.timeLeft -= dt;
  if (state.timeLeft <= 0) { state.timeLeft = 0; checkTimerEnd(state); }
  updateElixir(state, dt);
  botThink(state, dt);
  updateUnits(state, dt);
  updateBuildings(state, dt);
  updateTowers(state, dt);
  updateEffects(state, dt);
  // sudden death: first tower in overtime wins (any tower destroyed gives crown; if crowns changed in overtime and unequal, winner)
  if (state.overtime && state.phase !== "over") {
    if (state.crowns.player !== state.crowns.enemy) {
      endMatch(state, state.crowns.player > state.crowns.enemy ? "player" : "enemy", "Sudden death tower");
    }
  }
}

function drawArena(ctx, state) {
  ctx.clearRect(0,0,W,H);
  // background
  const g = ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,"#7f1d1d"); g.addColorStop(0.48,"#7f1d1d");
  g.addColorStop(0.48,"#1e3a8a"); g.addColorStop(0.52,"#1e3a8a");
  g.addColorStop(0.52,"#14532d"); g.addColorStop(1,"#14532d");
  ctx.fillStyle = g; ctx.fillRect(0,0,W,H);
  // lanes ground
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  ctx.fillRect(0,0,W*0.5-46,H);
  ctx.fillRect(W*0.5+46,0,W*0.5-46,H);
  // river
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(0,RIVER_Y-22,W,44);
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  for (let i=0;i<8;i++){ ctx.fillRect(i*80+((Date.now()/40)%80), RIVER_Y-4, 36, 3); }
  // bridges
  for (const bx of BRIDGES) {
    ctx.fillStyle = "#92400e";
    ctx.fillRect(bx-BRIDGE_W/2, RIVER_Y-30, BRIDGE_W, 60);
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(bx-BRIDGE_W/2+6, RIVER_Y-24, BRIDGE_W-12, 48);
  }
  // mid line
  ctx.strokeStyle = "rgba(255,255,255,0.15)";
  ctx.setLineDash([8,8]); ctx.beginPath(); ctx.moveTo(0,RIVER_Y); ctx.lineTo(W,RIVER_Y); ctx.stroke(); ctx.setLineDash([]);
  // deploy limit hint
  if (state.selected && state.phase !== "over") {
    ctx.fillStyle = "rgba(96,165,250,0.08)";
    ctx.fillRect(0,RIVER_Y,W,H-RIVER_Y);
  }
}

function drawTower(ctx, t) {
  if (t.dead) return;
  ctx.save();
  ctx.translate(t.x,t.y);
  ctx.fillStyle = t.side === "player" ? "#2563eb" : "#dc2626";
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 2;
  const r = t.radius;
  ctx.beginPath();
  ctx.moveTo(-r, r); ctx.lineTo(-r, -r*0.3); ctx.lineTo(-r*0.5, -r); ctx.lineTo(r*0.5, -r); ctx.lineTo(r, -r*0.3); ctx.lineTo(r, r); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = t.kind === "king" ? "#fbbf24" : "#e5e7eb";
  ctx.fillRect(-r*0.45, -r*0.2, r*0.9, r*0.7);
  if (t.kind === "king" && !t.active) {
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(-r, -r, r*2, r*2);
  }
  // hp
  const w=54,hpW=w*(t.hp/t.maxHp);
  ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillRect(-w/2, -r-18, w, 7);
  ctx.fillStyle = t.side === "player" ? "#22c55e" : "#f97316"; ctx.fillRect(-w/2, -r-18, hpW, 7);
  ctx.strokeStyle="rgba(255,255,255,0.5)"; ctx.strokeRect(-w/2,-r-18,w,7);
  ctx.restore();
}

function drawUnit(ctx, u) {
  ctx.save();
  ctx.translate(u.x,u.y);
  ctx.fillStyle = u.color;
  ctx.strokeStyle = u.side === "player" ? "#bfdbfe" : "#fecaca";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0,0,u.radius,0,Math.PI*2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#111827";
  ctx.font = "bold 10px system-ui,sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const icon = u.card === "giant" ? "G" : u.card === "archers" ? "A" : u.card === "knight" ? "K" : u.card === "spears" ? "S" : "B";
  ctx.fillText(icon,0,1);
  const w=28, hpW=w*(u.hp/u.maxHp);
  ctx.fillStyle="rgba(0,0,0,0.45)"; ctx.fillRect(-w/2,-u.radius-12,w,4);
  ctx.fillStyle="#4ade80"; ctx.fillRect(-w/2,-u.radius-12,hpW,4);
  ctx.restore();
}

function drawBuilding(ctx, b) {
  ctx.save();
  ctx.translate(b.x,b.y);
  ctx.fillStyle = b.color;
  ctx.strokeStyle = b.side === "player" ? "#bfdbfe" : "#fecaca";
  ctx.lineWidth = 2;
  ctx.fillRect(-b.radius,-b.radius,b.radius*2,b.radius*2);
  ctx.strokeRect(-b.radius,-b.radius,b.radius*2,b.radius*2);
  ctx.fillStyle="#111827"; ctx.font="bold 10px system-ui,sans-serif"; ctx.textAlign="center"; ctx.textBaseline="middle";
  ctx.fillText("C",0,0);
  const w=34,hpW=w*(b.hp/b.maxHp);
  ctx.fillStyle="rgba(0,0,0,0.45)"; ctx.fillRect(-w/2,-b.radius-12,w,4);
  ctx.fillStyle="#4ade80"; ctx.fillRect(-w/2,-b.radius-12,hpW,4);
  ctx.restore();
}

function drawEffects(ctx, state) {
  for (const e of state.effects) {
    const a = clamp(e.life / 0.5, 0, 1);
    if (e.type === "ring" || e.type === "pulse") {
      ctx.globalAlpha = a;
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(e.x,e.y,e.r,0,Math.PI*2); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (e.type === "hit") {
      ctx.globalAlpha = a;
      ctx.fillStyle = e.color;
      ctx.beginPath(); ctx.arc(e.x,e.y,8,0,Math.PI*2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function render(ctx, state) {
  drawArena(ctx, state);
  for (const b of state.buildings) drawBuilding(ctx,b);
  for (const t of state.towers) drawTower(ctx,t);
  for (const u of state.units) drawUnit(ctx,u);
  drawEffects(ctx,state);
  // crowns/timer overlay on canvas for clarity
  ctx.fillStyle = "rgba(15,23,42,0.55)";
  ctx.fillRect(W/2-58, 8, 116, 30);
  ctx.fillStyle = "#fff"; ctx.font = "700 16px ui-monospace,SFMono-Regular,Menlo,monospace"; ctx.textAlign="center"; ctx.textBaseline="middle";
  ctx.fillText(fmtTime(state.timeLeft), W/2, 23);
  ctx.fillStyle = "#fde68a"; ctx.font = "700 14px system-ui,sans-serif";
  ctx.textAlign = "right"; ctx.fillText(String(state.crowns.enemy), W-18, 24);
  ctx.textAlign = "left"; ctx.fillText(String(state.crowns.player), 18, H-24);
  if (state.overtime || state.timeLeft <= DOUBLE_TIME) {
    ctx.fillStyle = "#a78bfa"; ctx.font = "700 12px system-ui,sans-serif"; ctx.textAlign="center";
    ctx.fillText(state.overtime ? "SUDDEN DEATH" : "x2 ELIXIR", W/2, 48);
  }
}

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch {}
  let trophies = best;
  let state = newMatch();
  let raf = 0, last = 0, acc = 0;
  let destroyed = false;
  let bannerTimer = 0;

  const ui = createGameShell(root, {
    prefix: "cr",
    category: context.category || META.category,
    hud: {
      keys: { turn: "phase", gold: "elixir", score: "crowns", best: "best" },
      values: { phase: "3:00", elixir: "5/10", crowns: "0 - 0", best: String(best) },
    },
    info: [
      { key: "next", label: "NEXT" },
      { key: "mode", label: "MODE" },
    ],
    controls: [],
    board: { type: "canvas", width: W, height: H, className: "cr-canvas" },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
          { title: "Goal", paragraphs: ["Destroy more enemy towers before time runs out. Destroy the King Tower for an instant win."] },
          { title: "Controls", items: [
            "Select a card in your hand, then click/tap your side of the arena to deploy it.",
            "Spells can be cast anywhere. Troops and buildings deploy on your side.",
            "Press H for help, C for cheats, P to pause, R to restart.",
          ] },
          { title: "Rules", items: [
            "Elixir regenerates up to 10. Last minute is double elixir.",
            "Princess Towers attack nearby enemies; King Tower activates after damage.",
            "Overtime is sudden death: first tower destroyed wins.",
          ] },
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        toggles: [
          { key: "cheat", value: "freeze", label: "Freeze timer" },
        ],
        cardActions: [
          { key: "cheatact", value: "elixir", label: "Full elixir" },
          { key: "cheatact", value: "spawn", label: "Spawn Knight" },
          { key: "cheatact", value: "tower", label: "Damage enemy tower" },
        ],
        note: "Cheats are for local testing only.",
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
      over: {
        title: "Battle over",
        stats: [
          { label: "Crowns", key: "crowns" },
          { label: "Trophies", key: "trophies" },
          { label: "Best", key: "best" },
        ],
        primary: "Play again", primaryAction: "restart",
      },
    },
  });

  const canvas = ui.canvas;
  const ctx = canvas.getContext("2d");
  const board = ui.board;

  // hand UI
  const handEl = document.createElement("div");
  handEl.className = "cr-hand";
  handEl.dataset.hand = "";
  board.append(handEl);
  const banner = document.createElement("div");
  banner.className = "cr-banner";
  board.append(banner);

  function showBanner(text, sec=1.6) {
    banner.textContent = text;
    banner.classList.add("on");
    bannerTimer = sec;
  }

  function saveBest() {
    if (trophies > best) {
      best = trophies;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch {}
    }
  }

  function updateHud() {
    const phase = state.phase === "over" ? "Over" : state.overtime ? "OT" : fmtTime(state.timeLeft);
    ui.setChip("phase", phase);
    ui.setChip("elixir", `${Math.floor(state.elixir)}/10`);
    ui.setChip("crowns", `${state.crowns.player} - ${state.crowns.enemy}`);
    ui.setChip("best", String(best));
    ui.setChip("next", cardById(state.next)?.name || "—");
    ui.setChip("mode", state.timeLeft <= DOUBLE_TIME || state.overtime ? "x2" : "1v1");
  }

  function renderHand() {
    handEl.replaceChildren();
    state.hand.forEach((id, i) => {
      const card = cardById(id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cr-card" + (state.selected === i ? " sel" : "");
      btn.disabled = state.phase === "over" || state.elixir < card.cost;
      btn.dataset.cardIdx = String(i);
      const cost = document.createElement("span");
      cost.className = "cr-cost";
      cost.textContent = String(card.cost);
      const name = document.createElement("b");
      name.textContent = card.name;
      const type = document.createElement("small");
      type.textContent = card.type;
      btn.append(cost, name, type);
      handEl.append(btn);
    });
    const next = document.createElement("div");
    next.className = "cr-card next";
    const nc = document.createElement("span"); nc.className = "cr-cost"; nc.textContent = String(cardById(state.next)?.cost ?? "-");
    const nn = document.createElement("b"); nn.textContent = cardById(state.next)?.name || "Next";
    const nt = document.createElement("small"); nt.textContent = "Next";
    next.append(nc, nn, nt);
    handEl.append(next);
  }

  function syncOver() {
    if (state.phase !== "over") { ui.hide("over"); return; }
    const win = state.winner === "player";
    const draw = state.winner === "draw";
    ui.overlay("over").querySelector(".gui-head h3").textContent = draw ? "Draw" : win ? "Victory" : "Defeat";
    ui.overlay("over").querySelector('[data-out="crowns"]').textContent = `${state.crowns.player} - ${state.crowns.enemy}`;
    ui.overlay("over").querySelector('[data-out="trophies"]').textContent = String(trophies);
    ui.overlay("over").querySelector('[data-out="best"]').textContent = String(best);
    ui.show("over");
  }

  function finishIfOver() {
    if (state.phase !== "over" || state._scored) return;
    state._scored = true;
    if (state.winner === "player") trophies += 30;
    else if (state.winner === "enemy") trophies = Math.max(0, trophies - 20);
    saveBest();
    showBanner(state.winner === "player" ? "Victory!" : state.winner === "enemy" ? "Defeat" : "Draw", 2.2);
    syncOver();
    renderHand();
    updateHud();
  }

  function restart() {
    state = newMatch();
    state.frozen = ui.overlay("cheats").querySelector('[data-cheat="freeze"]')?.classList.contains("on") || false;
    ui.hide("over"); ui.hide("pause"); ui.hide("help"); ui.hide("cheats");
    ui.setButton("pause", { label: "Pause", icon: "pause" });
    renderHand(); updateHud(); syncOver();
    showBanner("Battle!", 1.2);
  }

  function togglePause(force) {
    if (state.phase === "over") return;
    const ov = ui.overlay("pause");
    const next = typeof force === "boolean" ? force : ov.hidden;
    if (next) { ui.show("pause"); ui.setButton("pause", { label: "Resume", icon: "play" }); }
    else { ui.hide("pause"); ui.setButton("pause", { label: "Pause", icon: "pause" }); }
  }

  function toggleHelp(force) {
    const ov = ui.overlay("help");
    const next = typeof force === "boolean" ? force : ov.hidden;
    if (next) { ui.show("help"); ui.hide("cheats"); }
    else ui.hide("help");
  }
  function toggleCheats(force) {
    const ov = ui.overlay("cheats");
    const next = typeof force === "boolean" ? force : ov.hidden;
    if (next) { ui.show("cheats"); ui.hide("help"); }
    else ui.hide("cheats");
  }

  function boardPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: clamp((e.clientX - r.left) / r.width * W, 0, W),
      y: clamp((e.clientY - r.top) / r.height * H, 0, H),
    };
  }

  function onBoardPointer(e) {
    if (state.phase === "over" || !ui.overlay("pause").hidden) return;
    if (state.selected == null) return;
    const { x, y } = boardPos(e);
    const cardId = state.hand[state.selected];
    if (!cardId) return;
    if (deployCard(state, "player", cardId, x, y)) {
      state.selected = null;
      renderHand(); updateHud();
    } else {
      showBanner("Invalid placement", 0.8);
    }
  }

  function onClick(e) {
    const exitBtn = e.target.closest("[data-exit],[data-ui-action='exit']");
    if (exitBtn) { context.onExit?.(); return; }
    const uiAct = e.target.closest("[data-ui-action]");
    if (uiAct) {
      const act = uiAct.dataset.uiAction;
      if (act === "help") toggleHelp();
      else if (act === "cheats") toggleCheats();
      else if (act === "pause") togglePause();
      else if (act === "restart") restart();
      else if (act === "help-close") toggleHelp(false);
      else if (act === "cheat-close") toggleCheats(false);
      else if (act === "resume") togglePause(false);
      return;
    }
    const cheatToggle = e.target.closest("[data-cheat]");
    if (cheatToggle) {
      const v = cheatToggle.dataset.cheat;
      if (v === "freeze") {
        const on = !cheatToggle.classList.contains("on");
        cheatToggle.classList.toggle("on", on);
        const em = cheatToggle.querySelector("em");
        if (em) em.textContent = on ? "ON" : "OFF";
        state.frozen = on;
        showBanner(on ? "Timer frozen" : "Timer resumed", 1);
      }
      return;
    }
    const cheatAct = e.target.closest("[data-cheatact]");
    if (cheatAct) {
      const v = cheatAct.dataset.cheatact;
      if (v === "elixir") { state.elixir = MAX_ELIXIR; showBanner("Elixir full", 1); }
      else if (v === "spawn") {
        const y = H - 260, x = W * 0.5;
        if (state.elixir < CARDS.knight.cost) state.elixir = CARDS.knight.cost;
        deployCard(state, "player", "knight", x, y);
        showBanner("Knight spawned", 1);
      } else if (v === "tower") {
        const target = state.towers.find(t => t.side === "enemy" && !t.dead && t.kind === "princess") || state.towers.find(t => t.side === "enemy" && !t.dead);
        if (target) { damageTower(state, target, 500); showBanner("Enemy tower damaged", 1); }
      }
      renderHand(); updateHud(); syncOver();
      return;
    }
    const cardBtn = e.target.closest("[data-card-idx]");
    if (cardBtn) {
      const idx = Number(cardBtn.dataset.cardIdx);
      if (state.selected === idx) state.selected = null;
      else state.selected = idx;
      renderHand();
      return;
    }
  }

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target?.tagName?.toLowerCase();
    if (tag === "input" || tag === "textarea" || e.target?.isContentEditable) return;
    const k = e.key.toLower();
    if (k === "h") { e.preventDefault(); toggleHelp(); }
    else if (k === "c") { e.preventDefault(); toggleCheats(); }
    else if (k === "p" || k === "escape") {
      if (!ui.overlay("help").hidden) { toggleHelp(false); e.preventDefault(); return; }
      if (!ui.overlay("cheats").hidden) { toggleCheats(false); e.preventDefault(); return; }
      e.preventDefault(); togglePause();
    } else if (k === "r") { e.preventDefault(); restart(); }
  }

  function frame(ts) {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) banner.classList.remove("on"); }
    const paused = !ui.overlay("pause").hidden || !ui.overlay("help").hidden || !ui.overlay("cheats").hidden;
    if (!paused) {
      acc += dt;
      while (acc >= TICK) { step(state, TICK); acc -= TICK; }
      finishIfOver();
    } else {
      acc = 0;
    }
    render(ctx, state);
    updateHud();
  }

  canvas.addEventListener("pointerdown", onBoardPointer);
  root.addEventListener("click", onClick);
  document.addEventListener("keydown", onKey);

  renderHand();
  updateHud();
  showBanner("Battle!", 1.2);
  raf = requestAnimationFrame(frame);

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", onBoardPointer);
      root.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      removeGameStyle(META.id);
      root.replaceChildren();
    },
  };
}
