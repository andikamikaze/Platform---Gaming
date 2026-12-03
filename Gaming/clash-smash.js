import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
.cs.game-fill{gap:10px}
.cs.game-fill>.cs-board[data-board]{position:relative;flex:1 1 auto;min-height:0;width:min(100%,560px);margin:0 auto;padding:0;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:#1a3a1a}
.cs.game-fill>.cs-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.cs-canvas{display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none}
.cs-status{gap:6px}
.cs-status-dot{width:7px;height:7px;border-radius:50%;background:var(--gui-green);flex:none;display:inline-block}
.cs-hint{color:var(--gui-muted);font-size:11px}
@media (max-width:640px){
  .cs.game-fill>.cs-board[data-board]{flex:0 0 auto;width:100%;aspect-ratio:3/4;min-height:0}
  .cs.game-fill>.cs-board[data-board]:has(.gui-ov:not([hidden])){aspect-ratio:auto;min-height:min(70dvh,620px)}
}
`;

export const META = {
  id: "clash-smash",
  name: "Clash Smash",
  category: "action",
  catLabel: "Action",
  desc: "Drag to aim, release to dash-smash through arenas. Clear waves, beat the boss, and earn stars.",
  art: '<svg viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="8"/><path d="M24 4v8M24 36v8M4 24h8M36 24h8"/><path d="M10 10l6 6M32 32l6 6M38 10l-6 6M16 32l-6 6"/></svg>',
  bg: ["#6ee7b7", "#14532d"],
  bestKey: "clashSmashBest",
};

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { onExit = () => {} } = context;

  const W = 720;
  const H = 960;
  const SAVE_KEY = "clashSmashSave_v1";
  const TAU = Math.PI * 2;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  function loadSave() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
      return {
        coins: Math.max(0, raw.coins | 0),
        gems: Math.max(0, raw.gems | 0),
        stars: Array.isArray(raw.stars) ? raw.stars.slice(0, 5).map((n) => clamp(n | 0, 0, 3)) : [0, 0, 0, 0, 0],
        upHp: clamp(raw.upHp | 0, 0, 5),
        upDmg: clamp(raw.upDmg | 0, 0, 5),
      };
    } catch {
      return { coins: 0, gems: 0, stars: [0, 0, 0, 0, 0], upHp: 0, upDmg: 0 };
    }
  }
  function writeSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {}
  }

  const save = loadSave();

  const STAGES = [
    {
      name: "Bee Meadow",
      timeTarget: 45,
      gate: true,
      waves: [
        { enemies: [{ type: "bee", x: 360, y: 320 }, { type: "bee", x: 220, y: 420 }, { type: "bee", x: 500, y: 420 }] },
      ],
      obstacles: [],
    },
    {
      name: "Bushy Path",
      timeTarget: 55,
      gate: true,
      waves: [
        { enemies: [{ type: "bee", x: 200, y: 360 }, { type: "bee", x: 520, y: 360 }, { type: "bee", x: 360, y: 480 }] },
      ],
      obstacles: [
        { type: "bush", x: 360, y: 600, r: 58 },
        { type: "bush", x: 170, y: 520, r: 48 },
        { type: "bush", x: 550, y: 520, r: 48 },
      ],
    },
    {
      name: "Minion Mix",
      timeTarget: 70,
      gate: true,
      waves: [
        { enemies: [{ type: "bee", x: 180, y: 320 }, { type: "bee", x: 540, y: 320 }, { type: "minion", x: 360, y: 450 }] },
        { enemies: [{ type: "minion", x: 240, y: 360 }, { type: "minion", x: 480, y: 360 }, { type: "bee", x: 360, y: 280 }] },
      ],
      obstacles: [
        { type: "block", x: 360, y: 560, w: 90, h: 90, hp: 2 },
        { type: "bush", x: 140, y: 620, r: 44 },
        { type: "bush", x: 580, y: 620, r: 44 },
      ],
    },
    {
      name: "Hedge Maze",
      timeTarget: 85,
      gate: true,
      waves: [
        { enemies: [{ type: "minion", x: 180, y: 300 }, { type: "bee", x: 540, y: 300 }, { type: "bee", x: 360, y: 420 }] },
        { enemies: [{ type: "minion", x: 360, y: 300 }, { type: "bee", x: 160, y: 450 }, { type: "bee", x: 560, y: 450 }, { type: "minion", x: 360, y: 520 }] },
      ],
      obstacles: [
        { type: "wall", x: 360, y: 500, w: 320, h: 36 },
        { type: "wall", x: 180, y: 360, w: 36, h: 180 },
        { type: "wall", x: 540, y: 360, w: 36, h: 180 },
        { type: "block", x: 360, y: 360, w: 80, h: 80, hp: 2 },
        { type: "bush", x: 360, y: 640, r: 52 },
      ],
    },
    {
      name: "Spider Den",
      timeTarget: 100,
      gate: false,
      waves: [
        { enemies: [{ type: "bee", x: 180, y: 360 }, { type: "bee", x: 540, y: 360 }, { type: "minion", x: 360, y: 500 }] },
        { enemies: [{ type: "boss", x: 360, y: 260 }] },
      ],
      obstacles: [
        { type: "wall", x: 150, y: 560, w: 36, h: 200 },
        { type: "wall", x: 570, y: 560, w: 36, h: 200 },
        { type: "bush", x: 360, y: 620, r: 56 },
        { type: "block", x: 260, y: 420, w: 70, h: 70, hp: 2 },
        { type: "block", x: 460, y: 420, w: 70, h: 70, hp: 2 },
      ],
    },
  ];

  const ENEMY_DEF = {
    bee: { r: 22, hp: 28, speed: 145, dmg: 10, score: 20, coins: 4, color: "#facc15", knock: 1.1 },
    minion: { r: 26, hp: 55, speed: 95, dmg: 14, score: 35, coins: 7, color: "#a78bfa", knock: 0.9 },
    boss: { r: 52, hp: 320, speed: 60, dmg: 22, score: 250, coins: 40, color: "#7f1d1d", knock: 0.35 },
  };

  const ui = createGameShell(root, {
    prefix: "cs",
    category: context.category || META.category,
    info: [
      { raw: '<span class="gui-chip cs-status"><i class="cs-status-dot" data-status-dot></i><span data-status>Ready</span></span>' },
      { raw: '<span class="gui-chip cs-hint" data-hint>Drag anywhere to aim</span>' },
    ],
    board: { type: "canvas", width: W, height: H, className: "cs-canvas" },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close",
        closeAction: "help-close",
        sections: [
          { title: "Goal", items: ["Clear enemy waves and reach the gate, or defeat the boss.", "Earn up to 3 stars: clear, 50%+ HP, and beat the time target."] },
          { title: "Controls", items: ["Drag anywhere to aim (slingshot), release to dash-smash.", "Hit 3+ enemies in one dash for combo bonus.", "Dash gives a brief invulnerability window."] },
          { title: "Arena", items: ["Bushes give cover; dashing out gives bonus damage.", "Hedge walls block movement. Destructible blocks break after hits.", "Bees are fast, Minions chase, Spider Boss has phases."] },
        ],
        note: "Press H to reopen this guide. Cheats disable star saving for the run.",
        primary: "Got it",
        primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close",
        closeAction: "cheat-close",
        paragraphs: ["Cheats disable star/coin rewards for this run."],
        toggles: [
          { key: "cheat", value: "god", label: "God mode" },
        ],
        cardActions: [
          { key: "cheatact", value: "heal", label: "Full HP" },
          { key: "cheatact", value: "kill", label: "Kill all enemies" },
          { key: "cheatact", value: "skip", label: "Skip stage" },
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume",
        primaryAction: "resume",
      },
      over: {
        title: '<span data-over-title>Stage Clear</span>',
        body: '<p class="gui-note" data-over-note></p><div class="gui-stats"><div class="gui-stat-box"><u>Stars</u><b data-over-stars>0</b></div><div class="gui-stat-box"><u>Score</u><b data-over-score>0</b></div><div class="gui-stat-box"><u>Coins</u><b data-over-coins>0</b></div></div>',
        primary: "Next Stage",
        primaryAction: "next",
        actions: [
          { label: "Retry", variant: "ghost", attrs: ' data-ui-action="retry" data-retry' },
        ],
      },
    },
  });

  const canvas = ui.canvas;
  const ctx = canvas.getContext("2d");
  const board = ui.board;
  const statusEl = root.querySelector("[data-status]");
  const statusDot = root.querySelector("[data-status-dot]");
  const hintEl = root.querySelector("[data-hint]");
  const overTitle = root.querySelector("[data-over-title]");
  const overNote = root.querySelector("[data-over-note]");
  const overStars = root.querySelector("[data-over-stars]");
  const overScore = root.querySelector("[data-over-score]");
  const overCoins = root.querySelector("[data-over-coins]");

  let destroyed = false;
  let raf = 0;
  let lastT = 0;
  let state = null;
  let aim = null; // {id, startX,startY, curX,curY}
  let pointerDown = false;

  function heroMaxHp() { return 100 + save.upHp * 15; }
  function heroDmg() { return 24 + save.upDmg * 4; }

  function makeEnemy(def, x, y) {
    const base = ENEMY_DEF[def.type];
    return {
      type: def.type,
      x, y,
      vx: 0, vy: 0,
      r: base.r,
      hp: base.hp,
      maxHp: base.hp,
      speed: base.speed,
      dmg: base.dmg,
      score: base.score,
      coins: base.coins,
      color: base.color,
      knock: base.knock,
      dead: false,
      hitCd: 0,
      atkCd: rand(0.2, 0.8),
      phase: 0,
      webCd: 2.5,
      spawnCd: 4.5,
      wobble: rand(0, TAU),
      slow: 0,
    };
  }

  function makeObstacle(o) {
    if (o.type === "bush") return { type: "bush", x: o.x, y: o.y, r: o.r, dead: false };
    if (o.type === "wall") return { type: "wall", x: o.x, y: o.y, w: o.w, h: o.h, dead: false };
    if (o.type === "block") return { type: "block", x: o.x, y: o.y, w: o.w, h: o.h, hp: o.hp, maxHp: o.hp, dead: false };
    return { ...o, dead: false };
  }

  function spawnWave(index) {
    const stage = STAGES[state.stageIndex];
    const wave = stage.waves[index];
    if (!wave) return;
    for (const e of wave.enemies) {
      state.enemies.push(makeEnemy(e, e.x, e.y));
    }
    state.waveIndex = index;
  }

  function newRun(stageIndex) {
    const idx = clamp(stageIndex | 0, 0, STAGES.length - 1);
    state = {
      stageIndex: idx,
      stage: STAGES[idx],
      phase: "play", // play | over | win | lose
      time: 0,
      score: 0,
      coinsRun: 0,
      combo: 0,
      comboTimer: 0,
      comboHits: 0,
      waveIndex: 0,
      enemies: [],
      obstacles: STAGES[idx].obstacles.map(makeObstacle),
      particles: [],
      floaters: [],
      gateOpen: false,
      gate: { x: W / 2, y: 70, w: 140, h: 44 },
      cheated: anyCheatOn(),
      hero: {
        x: W / 2,
        y: H - 140,
        r: 24,
        hp: heroMaxHp(),
        maxHp: heroMaxHp(),
        vx: 0,
        vy: 0,
        dashCd: 0,
        dashTime: 0,
        dashing: false,
        iframe: 0,
        face: -Math.PI / 2,
        trail: [],
        inBush: false,
        bushBoost: 0,
      },
      starsEarned: 0,
      overReason: "",
    };
    spawnWave(0);
    aim = null;
    pointerDown = false;
    syncHud();
    syncOverlayState();
    setStatus("Fight!");
  }

  function anyCheatOn() {
    return !!(root.querySelector('[data-cheat="god"]')?.classList.contains("on"));
  }

  function setStatus(text, danger = false) {
    if (statusEl) statusEl.textContent = text;
    if (statusDot) statusDot.style.background = danger ? "var(--gui-red)" : "var(--gui-green)";
  }

  function syncHud() {
    if (!state) return;
    ui.setChip("level", String(state.stageIndex + 1));
    ui.setChip("score", String(state.score));
    ui.setChip("hp", Math.max(0, (state.hero.hp / state.hero.maxHp) * 100));
    ui.setChip("lives", "1");
    ui.setChip("combo", state.combo > 1 ? `x${state.combo.toFixed(1)}` : "—");
    if (hintEl) {
      if (state.stageIndex === 0 && state.time < 8) hintEl.textContent = "Drag from anywhere to aim";
      else if (state.hero.dashCd > 0.05) hintEl.textContent = "Dash cooldown...";
      else hintEl.textContent = "Drag to aim, release to smash";
    }
  }

  function syncOverlayState() {
    const paused = state?.phase === "pause";
    ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause", active: paused });
  }

  function showOver(win) {
    const s = state;
    s.phase = win ? "win" : "lose";
    const hpRatio = s.hero.maxHp > 0 ? s.hero.hp / s.hero.maxHp : 0;
    const timeOk = s.time <= s.stage.timeTarget;
    let stars = 0;
    if (win) {
      stars = 1;
      if (hpRatio >= 0.5) stars += 1;
      if (timeOk) stars += 1;
    }
    s.starsEarned = stars;

    const cheatedRun = s.cheated || anyCheatOn();
    let coinsEarned = 0;
    if (win && !cheatedRun) {
      coinsEarned = s.coinsRun + stars * 10;
      save.coins += coinsEarned;
      save.gems += stars === 3 ? 1 : 0;
      const prev = save.stars[s.stageIndex] | 0;
      if (stars > prev) save.stars[s.stageIndex] = stars;
      writeSave();
    }

    if (overTitle) overTitle.textContent = win ? "Stage Clear" : "Defeated";
    if (overNote) {
      const parts = [];
      parts.push(`Stage ${s.stageIndex + 1}: ${s.stage.name}`);
      if (win) parts.push(`Time ${s.time.toFixed(1)}s / Target ${s.stage.timeTarget}s`);
      else parts.push(s.overReason || "Your hero fell.");
      if (cheatedRun) parts.push("Cheats used: rewards not saved.");
      overNote.textContent = parts.join(" ");
    }
    if (overStars) overStars.textContent = win ? `${stars} / 3` : "0 / 3";
    if (overScore) overScore.textContent = String(s.score);
    if (overCoins) overCoins.textContent = String(coinsEarned);

    const primary = root.querySelector('[data-ov="over"] .gui-primary');
    if (primary) {
      if (win && s.stageIndex < STAGES.length - 1) {
        primary.textContent = "Next Stage";
        primary.setAttribute("data-ui-action", "next");
        primary.setAttribute("data-next", "");
      } else if (win) {
        primary.textContent = "Play Again";
        primary.setAttribute("data-ui-action", "restart-run");
        primary.removeAttribute("data-next");
      } else {
        primary.textContent = "Retry Stage";
        primary.setAttribute("data-ui-action", "retry");
        primary.removeAttribute("data-next");
      }
    }
    ui.show("over");
    setStatus(win ? "Victory!" : "Defeated", !win);
  }

  function hideOver() {
    ui.hide("over");
  }

  function togglePause() {
    if (!state || state.phase === "win" || state.phase === "lose") return;
    if (state.phase === "pause") {
      state.phase = "play";
      ui.hide("pause");
    } else if (state.phase === "play") {
      state.phase = "pause";
      ui.show("pause");
    }
    syncOverlayState();
  }

  function restartStage() {
    hideOver();
    ui.hide("pause");
    newRun(state ? state.stageIndex : 0);
  }

  function restartRun() {
    hideOver();
    ui.hide("pause");
    newRun(0);
  }

  function nextStage() {
    hideOver();
    ui.hide("pause");
    const idx = state ? Math.min(STAGES.length - 1, state.stageIndex + 1) : 0;
    newRun(idx);
  }

  function addFloater(x, y, text, color) {
    state.floaters.push({ x, y, text, color, life: 0.9, vy: -42 });
  }

  function addParticles(x, y, color, count = 8, speed = 120) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const sp = rand(speed * 0.3, speed);
      state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.25, 0.7), max: 0.7, r: rand(2, 5), color });
    }
  }

  function damageHero(amount) {
    const h = state.hero;
    if (h.iframe > 0) return;
    if (root.querySelector('[data-cheat="god"]')?.classList.contains("on")) return;
    h.hp -= amount;
    h.iframe = 0.35;
    addParticles(h.x, h.y, "#f87171", 10, 160);
    addFloater(h.x, h.y - 20, `-${Math.round(amount)}`, "#fca5a5");
    if (h.hp <= 0) {
      h.hp = 0;
      state.overReason = "HP reached 0.";
      showOver(false);
    }
  }

  function killEnemy(e, cause = "dash") {
    if (e.dead) return;
    e.dead = true;
    state.score += e.score;
    state.coinsRun += e.coins;
    addParticles(e.x, e.y, e.color, e.type === "boss" ? 28 : 12, e.type === "boss" ? 220 : 150);
    addFloater(e.x, e.y - e.r, `+${e.score}`, "#fde68a");
    if (cause === "dash") {
      state.comboHits += 1;
      const hits = state.comboHits;
      let mult = 1;
      if (hits >= 6) mult = 2.0;
      else if (hits >= 4) mult = 1.5;
      else if (hits >= 3) mult = 1.2;
      state.combo = mult;
      state.comboTimer = 1.2;
      if (hits >= 3) {
        const bonus = Math.round(e.coins * (mult - 1));
        if (bonus > 0) {
          state.coinsRun += bonus;
          addFloater(e.x, e.y - e.r - 18, `Combo x${mult.toFixed(1)}`, "#93c5fd");
        }
      }
    }
  }

  function applyDamageToEnemy(e, dmg, knockX, knockY, knockScale = 1) {
    if (e.dead) return;
    e.hp -= dmg;
    e.vx += knockX * knockScale * e.knock;
    e.vy += knockY * knockScale * e.knock;
    addParticles(e.x, e.y, "#fff", 4, 80);
    addFloater(e.x, e.y - e.r, `${Math.round(dmg)}`, "#fff");
    if (e.hp <= 0) killEnemy(e, "dash");
  }

  function circleRectResolve(cx, cy, r, rect) {
    const hw = rect.w / 2;
    const hh = rect.h / 2;
    const nx = clamp(cx, rect.x - hw, rect.x + hw);
    const ny = clamp(cy, rect.y - hh, rect.y + hh);
    const dx = cx - nx;
    const dy = cy - ny;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return null;
    let d = Math.sqrt(d2);
    let px = dx;
    let py = dy;
    if (d < 0.0001) {
      // center inside rect: push out along shortest axis
      const left = Math.abs(cx - (rect.x - hw));
      const right = Math.abs(rect.x + hw - cx);
      const top = Math.abs(cy - (rect.y - hh));
      const bottom = Math.abs(rect.y + hh - cy);
      const m = Math.min(left, right, top, bottom);
      if (m === left) { px = -1; py = 0; d = 1; }
      else if (m === right) { px = 1; py = 0; d = 1; }
      else if (m === top) { px = 0; py = -1; d = 1; }
      else { px = 0; py = 1; d = 1; }
    }
    const overlap = r - d;
    return { nx: px / d, ny: py / d, overlap };
  }

  function heroInBush() {
    const h = state.hero;
    for (const o of state.obstacles) {
      if (o.dead || o.type !== "bush") continue;
      if (dist2(h.x, h.y, o.x, o.y) <= (o.r - 8) * (o.r - 8)) return true;
    }
    return false;
  }

  function obstacleBlocks(o) {
    return !o.dead && (o.type === "wall" || o.type === "block");
  }

  function updateHero(dt) {
    const h = state.hero;
    h.dashCd = Math.max(0, h.dashCd - dt);
    h.iframe = Math.max(0, h.iframe - dt);
    h.bushBoost = Math.max(0, h.bushBoost - dt);

    if (h.dashing) {
      h.dashTime -= dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.trail.push({ x: h.x, y: h.y, life: 0.18 });
      if (h.trail.length > 18) h.trail.shift();
      if (h.dashTime <= 0) {
        h.dashing = false;
        h.vx = 0;
        h.vy = 0;
        h.dashCd = 0.7;
      }
    } else {
      // small friction / settle
      h.vx *= 0.001 ** dt;
      h.vy *= 0.001 ** dt;
      h.trail.forEach((t) => (t.life -= dt));
      h.trail = h.trail.filter((t) => t.life > 0);
    }

    // arena bounds
    const pad = 30;
    if (h.x < pad) { h.x = pad; if (h.dashing) h.vx = Math.abs(h.vx) * 0.6; }
    if (h.x > W - pad) { h.x = W - pad; if (h.dashing) h.vx = -Math.abs(h.vx) * 0.6; }
    if (h.y < pad) { h.y = pad; if (h.dashing) h.vy = Math.abs(h.vy) * 0.6; }
    if (h.y > H - pad) { h.y = H - pad; if (h.dashing) h.vy = -Math.abs(h.vy) * 0.6; }

    // obstacle collisions
    for (const o of state.obstacles) {
      if (!obstacleBlocks(o)) continue;
      const res = circleRectResolve(h.x, h.y, h.r, o);
      if (!res) continue;
      h.x += res.nx * res.overlap;
      h.y += res.ny * res.overlap;
      if (h.dashing) {
        // bounce
        const dot = h.vx * res.nx + h.vy * res.ny;
        h.vx -= 2 * dot * res.nx;
        h.vy -= 2 * dot * res.ny;
        h.vx *= 0.75;
        h.vy *= 0.75;
        if (o.type === "block") {
          o.hp -= 1;
          addParticles(o.x, o.y, "#d97706", 6, 100);
          if (o.hp <= 0) { o.dead = true; addParticles(o.x, o.y, "#f59e0b", 14, 180); }
        }
      }
    }

    const inBush = heroInBush();
    if (h.inBush && !inBush && !h.dashing) {
      // just left bush
    }
    if (!h.inBush && inBush) {
      // entered bush
    }
    if (h.inBush && !inBush && h.dashCd > 0.55) {
      h.bushBoost = 1.0; // dashed out recently
    }
    h.inBush = inBush;
  }

  function beginDash(dx, dy, power) {
    const h = state.hero;
    if (h.dashing || h.dashCd > 0 || state.phase !== "play") return;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const speed = lerp(500, 980, clamp(power, 0, 1));
    h.dashing = true;
    h.dashTime = lerp(0.16, 0.28, clamp(power, 0, 1));
    h.vx = nx * speed;
    h.vy = ny * speed;
    h.iframe = Math.max(h.iframe, 0.2);
    h.face = Math.atan2(ny, nx);
    h.trail = [];
    state.comboHits = 0;
    state.combo = 1;
    state.comboTimer = 0;
    if (h.inBush) h.bushBoost = 1.0;
    addParticles(h.x, h.y, "#93c5fd", 8, 120);
  }

  function updateEnemies(dt) {
    const h = state.hero;
    const heroHidden = h.inBush && !h.dashing;
    for (const e of state.enemies) {
      if (e.dead) continue;
      e.hitCd = Math.max(0, e.hitCd - dt);
      e.atkCd = Math.max(0, e.atkCd - dt);
      e.slow = Math.max(0, e.slow - dt);
      e.wobble += dt * 3;

      // knockback velocity decay
      e.vx *= 0.001 ** dt;
      e.vy *= 0.001 ** dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;

      const toHeroX = h.x - e.x;
      const toHeroY = h.y - e.y;
      const dHero = Math.hypot(toHeroX, toHeroY) || 1;
      const speedMul = e.slow > 0 ? 0.45 : 1;

      if (e.type === "bee") {
        const hover = 130;
        let mx = 0;
        let my = 0;
        if (!heroHidden) {
          if (dHero > hover) { mx += (toHeroX / dHero) * e.speed; my += (toHeroY / dHero) * e.speed; }
          else { mx += (toHeroX / dHero) * e.speed * 0.7; my += (toHeroY / dHero) * e.speed * 0.7; }
        }
        mx += Math.cos(e.wobble * 2.1) * 55;
        my += Math.sin(e.wobble * 1.7) * 55;
        e.x += mx * dt * speedMul * 0.6;
        e.y += my * dt * speedMul * 0.6;
      } else if (e.type === "minion") {
        if (!heroHidden) {
          e.x += (toHeroX / dHero) * e.speed * dt * speedMul;
          e.y += (toHeroY / dHero) * e.speed * dt * speedMul;
        } else {
          e.x += Math.cos(e.wobble) * 20 * dt;
          e.y += Math.sin(e.wobble) * 20 * dt;
        }
      } else if (e.type === "boss") {
        // phases at 100/66/33
        const hpRatio = e.hp / e.maxHp;
        e.phase = hpRatio > 0.66 ? 1 : hpRatio > 0.33 ? 2 : 3;
        const bossSpeed = e.speed + (e.phase - 1) * 18;
        if (!heroHidden) {
          const keep = 180;
          if (dHero > keep) {
            e.x += (toHeroX / dHero) * bossSpeed * dt * speedMul;
            e.y += (toHeroY / dHero) * bossSpeed * dt * speedMul;
          } else if (dHero < 130) {
            e.x -= (toHeroX / dHero) * bossSpeed * 0.7 * dt * speedMul;
            e.y -= (toHeroY / dHero) * bossSpeed * 0.7 * dt * speedMul;
          } else {
            e.x += Math.cos(e.wobble * 0.8) * bossSpeed * 0.7 * dt;
            e.y += Math.sin(e.wobble * 0.6) * bossSpeed * 0.3 * dt;
          }
        }
        e.webCd -= dt;
        e.spawnCd -= dt;
        if (e.webCd <= 0) {
          e.webCd = e.phase === 1 ? 3.2 : e.phase === 2 ? 2.4 : 1.8;
          // web shot: slow zone as particle marker - simple: apply slow if hero near impact point
          const tx = h.x + rand(-40, 40);
          const ty = h.y + rand(-40, 40);
          state.particles.push({ type: "web", x: tx, y: ty, r: 60, life: 2.2, max: 2.2, color: "rgba(255,255,255,0.25)" });
        }
        if (e.spawnCd <= 0 && state.enemies.filter((en) => !en.dead && en.type === "bee").length < 6) {
          e.spawnCd = e.phase === 3 ? 5.5 : 7.0;
          const side = Math.random() < 0.5 ? -1 : 1;
          state.enemies.push(makeEnemy({ type: "bee" }, clamp(e.x + side * 70, 60, W - 60), clamp(e.y + 60, 60, H - 60)));
        }
      }

      // bounds
      e.x = clamp(e.x, 30, W - 30);
      e.y = clamp(e.y, 30, H - 140);

      // obstacle collision
      for (const o of state.obstacles) {
        if (!obstacleBlocks(o)) continue;
        const res = circleRectResolve(e.x, e.y, e.r, o);
        if (!res) continue;
        e.x += res.nx * res.overlap;
        e.y += res.ny * res.overlap;
        e.vx += res.nx * 40;
        e.vy += res.ny * 40;
        // knockback into wall bonus
        if (Math.hypot(e.vx, e.vy) > 160) {
          e.hp -= 2 * dt * 60; // small bonus over time isn't right; do instant
        }
      }

      // contact with hero
      const rr = e.r + h.r;
      if (dist2(e.x, e.y, h.x, h.y) <= rr * rr) {
        if (h.dashing) {
          const dx = e.x - h.x;
          const dy = e.y - h.y;
          const dl = Math.hypot(dx, dy) || 1;
          const power = h.bushBoost > 0 ? 1.25 : 1;
          applyDamageToEnemy(e, heroDmg() * power, (dx / dl) * 280, (dy / dl) * 280, 1);
          e.hitCd = 0.2;
        } else if (e.hitCd <= 0 && h.iframe <= 0) {
          damageHero(e.dmg);
          e.hitCd = 0.8;
          const dx = h.x - e.x;
          const dy = h.y - e.y;
          const dl = Math.hypot(dx, dy) || 1;
          h.x += (dx / dl) * 18;
          h.y += (dy / dl) * 18;
        }
      }
    }

    // enemy separation (simple)
    for (let i = 0; i < state.enemies.length; i++) {
      const a = state.enemies[i];
      if (a.dead) continue;
      for (let j = i + 1; j < state.enemies.length; j++) {
        const b = state.enemies[j];
        if (b.dead) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const rr = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0 && d2 < rr * rr) {
          const d = Math.sqrt(d2);
          const overlap = (rr - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
          // knockback into other enemy bonus
          const rel = Math.hypot(a.vx - b.vx, a.vy - b.vy);
          if (rel > 140) {
            a.hp -= 4;
            b.hp -= 4;
            if (a.hp <= 0) killEnemy(a, "dash");
            if (b.hp <= 0) killEnemy(b, "dash");
          }
        }
      }
    }
  }

  function updateParticles(dt) {
    for (const p of state.particles) {
      p.life -= dt;
      if (p.type === "web") continue;
      p.x += (p.vx || 0) * dt;
      p.y += (p.vy || 0) * dt;
      if (p.vx) p.vx *= 0.92;
      if (p.vy) p.vy *= 0.92;
    }
    state.particles = state.particles.filter((p) => p.life > 0);

    for (const f of state.floaters) {
      f.life -= dt;
      f.y += f.vy * dt;
    }
    state.floaters = state.floaters.filter((f) => f.life > 0);

    // web slow zones affect hero
    const h = state.hero;
    for (const p of state.particles) {
      if (p.type !== "web") continue;
      if (dist2(h.x, h.y, p.x, p.y) <= p.r * p.r) {
        if (h.dashing) {
          h.vx *= 0.985;
          h.vy *= 0.985;
        }
      }
    }
  }

  function checkWaveProgress() {
    const alive = state.enemies.some((e) => !e.dead);
    if (alive) return;
    const nextWave = state.waveIndex + 1;
    if (nextWave < state.stage.waves.length) {
      spawnWave(nextWave);
      setStatus(`Wave ${nextWave + 1}/${state.stage.waves.length}`);
    } else {
      if (state.stage.gate) {
        state.gateOpen = true;
        setStatus("Gate open! Reach the exit.");
      } else {
        showOver(true);
      }
    }
  }

  function checkGate() {
    if (!state.gateOpen || !state.stage.gate) return;
    const h = state.hero;
    const g = state.gate;
    if (h.x > g.x - g.w / 2 && h.x < g.x + g.w / 2 && h.y > g.y - g.h / 2 && h.y < g.y + g.h / 2 + 30) {
      showOver(true);
    }
  }

  function update(dt) {
    if (!state) return;
    if (state.phase !== "play") return;
    const helpOv = ui.overlay("help");
    const cheatOv = ui.overlay("cheats");
    if ((helpOv && !helpOv.hidden) || (cheatOv && !cheatOv.hidden)) return;
    state.time += dt;

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) { state.combo = 1; state.comboHits = 0; }
    }

    updateHero(dt);
    updateEnemies(dt);
    updateParticles(dt);
    checkWaveProgress();
    checkGate();
    syncHud();
  }

  function toCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const sx = W / rect.width;
    const sy = H / rect.height;
    return { x: (clientX - rect.left) * sx, y: (clientY - rect.top) * sy };
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#2f6b2f");
    g.addColorStop(1, "#245424");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // subtle arena pattern
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.strokeStyle = "#d9f99d";
    ctx.lineWidth = 2;
    for (let y = 80; y < H; y += 80) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(W - 40, y);
      ctx.stroke();
    }
    for (let x = 80; x < W; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 80);
      ctx.lineTo(x, H - 40);
      ctx.stroke();
    }
    ctx.restore();

    // arena border
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, W - 40, H - 40);
  }

  function drawGate() {
    const g = state.gate;
    const open = state.gateOpen;
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.fillStyle = open ? "#fbbf24" : "#6b7280";
    ctx.strokeStyle = open ? "#fde68a" : "#9ca3af";
    ctx.lineWidth = 4;
    const w = g.w;
    const h = g.h;
    ctx.beginPath();
    ctx.moveTo(-w / 2, h / 2);
    ctx.lineTo(-w / 2, -h / 2 + 18);
    ctx.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + 18, -h / 2);
    ctx.lineTo(w / 2 - 18, -h / 2);
    ctx.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + 18);
    ctx.lineTo(w / 2, h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = open ? "#78350f" : "#374151";
    ctx.fillRect(-w / 2 + 10, -h / 2 + 14, w - 20, h - 10);
    if (open) {
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(-w / 2 + 14, -h / 2 + 18, w - 28, h - 18);
    }
    ctx.fillStyle = open ? "#fde68a" : "#d1d5db";
    ctx.font = "bold 16px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(open ? "GATE OPEN" : "GATE", 0, 2);
    ctx.restore();
  }

  function drawObstacles() {
    for (const o of state.obstacles) {
      if (o.dead) continue;
      if (o.type === "bush") {
        ctx.save();
        ctx.translate(o.x, o.y);
        ctx.fillStyle = "rgba(34,197,94,0.95)";
        ctx.beginPath();
        ctx.arc(0, 0, o.r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "rgba(134,239,172,0.35)";
        ctx.beginPath();
        ctx.arc(-o.r * 0.25, -o.r * 0.25, o.r * 0.45, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = "rgba(20,83,45,0.45)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      } else if (o.type === "wall") {
        ctx.save();
        ctx.translate(o.x, o.y);
        ctx.fillStyle = "#4b5563";
        ctx.strokeStyle = "#9ca3af";
        ctx.lineWidth = 4;
        ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
        ctx.strokeRect(-o.w / 2, -o.h / 2, o.w, o.h);
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 2;
        for (let x = -o.w / 2 + 12; x < o.w / 2; x += 24) {
          ctx.beginPath(); ctx.moveTo(x, -o.h / 2); ctx.lineTo(x, o.h / 2); ctx.stroke();
        }
        ctx.restore();
      } else if (o.type === "block") {
        ctx.save();
        ctx.translate(o.x, o.y);
        ctx.fillStyle = "#b45309";
        ctx.strokeStyle = "#fcd34d";
        ctx.lineWidth = 4;
        ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
        ctx.strokeRect(-o.w / 2, -o.h / 2, o.w, o.h);
        ctx.fillStyle = "rgba(0,0,0,0.15)";
        ctx.fillRect(-o.w / 2 + 6, -o.h / 2 + 6, o.w - 12, o.h - 12);
        ctx.fillStyle = "#fff7ed";
        ctx.font = "bold 14px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(o.hp), 0, 0);
        ctx.restore();
      }
    }
  }

  function drawEnemy(e) {
    if (e.dead) return;
    ctx.save();
    ctx.translate(e.x, e.y);

    // shadow
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.beginPath();
    ctx.ellipse(0, e.r * 0.8, e.r * 0.9, e.r * 0.45, 0, 0, TAU);
    ctx.fill();

    if (e.type === "bee") {
      ctx.fillStyle = "#facc15";
      ctx.beginPath(); ctx.arc(0, 0, e.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#1f2937";
      ctx.lineWidth = 4;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-e.r + 6, i * 7);
        ctx.lineTo(e.r - 6, i * 7);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.beginPath(); ctx.ellipse(-8, -12, 8, 5, -0.5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(8, -12, 8, 5, 0.5, 0, TAU); ctx.fill();
    } else if (e.type === "minion") {
      ctx.fillStyle = "#8b5cf6";
      ctx.beginPath(); ctx.arc(0, 0, e.r, 0, TAU); ctx.fill();
      ctx.fillStyle = "#c4b5fd";
      ctx.beginPath(); ctx.arc(0, -4, e.r * 0.55, 0, TAU); ctx.fill();
      ctx.fillStyle = "#1f2937";
      ctx.beginPath(); ctx.arc(-7, -4, 4, 0, TAU); ctx.arc(7, -4, 4, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#4c1d95";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 5, 8, 0, Math.PI); ctx.stroke();
    } else if (e.type === "boss") {
      ctx.fillStyle = "#7f1d1d";
      ctx.beginPath(); ctx.arc(0, 0, e.r, 0, TAU); ctx.fill();
      ctx.fillStyle = "#991b1b";
      ctx.beginPath(); ctx.arc(0, 5, e.r * 0.72, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#fca5a5";
      ctx.lineWidth = 5;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * e.r * 0.7, Math.sin(a) * e.r * 0.7);
        ctx.lineTo(Math.cos(a) * (e.r + 18), Math.sin(a) * (e.r + 18));
        ctx.stroke();
      }
      ctx.fillStyle = "#fee2e2";
      ctx.beginPath(); ctx.arc(-14, -10, 7, 0, TAU); ctx.arc(14, -10, 7, 0, TAU); ctx.fill();
      ctx.fillStyle = "#111827";
      ctx.beginPath(); ctx.arc(-14, -10, 3, 0, TAU); ctx.arc(14, -10, 3, 0, TAU); ctx.fill();
    }

    // hp bar
    const bw = e.r * 2.2;
    const bh = 7;
    const by = -e.r - 16;
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(-bw / 2, by, bw, bh);
    ctx.fillStyle = e.type === "boss" ? "#ef4444" : "#22c55e";
    ctx.fillRect(-bw / 2, by, bw * clamp(e.hp / e.maxHp, 0, 1), bh);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(-bw / 2, by, bw, bh);
    if (e.type === "boss") {
      ctx.fillStyle = "#fff";
      ctx.font = "bold 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`BOSS ${Math.ceil(e.hp)}`, 0, by - 8);
    }

    ctx.restore();
  }

  function drawHero() {
    const h = state.hero;
    // trail
    for (const t of h.trail) {
      ctx.fillStyle = `rgba(147,197,253,${clamp(t.life / 0.18, 0, 1) * 0.35})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, h.r * 0.9, 0, TAU);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(h.x, h.y);

    // aim ring
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, h.r + 10, 0, TAU);
    ctx.stroke();

    if (h.iframe > 0) {
      ctx.fillStyle = "rgba(147,197,253,0.18)";
      ctx.beginPath();
      ctx.arc(0, 0, h.r + 16, 0, TAU);
      ctx.fill();
    }

    // body
    ctx.fillStyle = h.dashing ? "#60a5fa" : "#3b82f6";
    ctx.beginPath();
    ctx.arc(0, 0, h.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#dbeafe";
    ctx.lineWidth = 4;
    ctx.stroke();

    // face direction
    ctx.rotate(h.face);
    ctx.fillStyle = "#eff6ff";
    ctx.beginPath();
    ctx.moveTo(h.r - 2, 0);
    ctx.lineTo(h.r - 14, -7);
    ctx.lineTo(h.r - 14, 7);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // hero HP mini bar
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(h.x - 28, h.y - h.r - 28, 56, 8);
    ctx.fillStyle = "#22c55e";
    ctx.fillRect(h.x - 28, h.y - h.r - 28, 56 * clamp(h.hp / h.maxHp, 0, 1), 8);
  }

  function drawAim() {
    if (!aim || !state || state.phase !== "play") return;
    const h = state.hero;
    if (h.dashing || h.dashCd > 0) return;
    const dx = aim.startX - aim.curX;
    const dy = aim.startY - aim.curY;
    const dist = Math.hypot(dx, dy);
    if (dist < 8) return;
    const maxPull = 180;
    const power = clamp(dist / maxPull, 0, 1);
    const len = lerp(60, 220, power);
    const nx = dx / dist;
    const ny = dy / dist;
    const tx = h.x + nx * len;
    const ty = h.y + ny * len;

    ctx.save();
    ctx.strokeStyle = "rgba(251,146,60,0.95)";
    ctx.fillStyle = "rgba(251,146,60,0.95)";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(h.x, h.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    // arrow head
    const ang = Math.atan2(ny, nx);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - Math.cos(ang - 0.45) * 22, ty - Math.sin(ang - 0.45) * 22);
    ctx.lineTo(tx - Math.cos(ang + 0.45) * 22, ty - Math.sin(ang + 0.45) * 22);
    ctx.closePath();
    ctx.fill();

    // power ring
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 34 + power * 20, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles() {
    for (const p of state.particles) {
      if (p.type === "web") {
        const a = clamp(p.life / p.max, 0, 1) * 0.35;
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${a + 0.15})`;
        ctx.lineWidth = 2;
        ctx.stroke();
        continue;
      }
      const a = clamp(p.life / (p.max || 0.7), 0, 1);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r || 3, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    for (const f of state.floaters) {
      ctx.globalAlpha = clamp(f.life / 0.9, 0, 1);
      ctx.fillStyle = f.color || "#fff";
      ctx.font = "bold 18px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }
  }

  function render() {
    if (!state) return;
    ctx.clearRect(0, 0, W, H);
    drawBackground();
    drawGate();
    drawObstacles();
    for (const e of state.enemies) drawEnemy(e);
    drawHero();
    drawAim();
    drawParticles();

    if (state.phase === "pause") {
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fillRect(0, 0, W, H);
    }
  }

  function isOverlayBlocking() {
    const ovs = ["help", "cheats", "pause", "over"];
    return ovs.some((n) => {
      const el = ui.overlay(n);
      return el && !el.hidden;
    });
  }

  function onPointerDown(e) {
    if (!state || destroyed) return;
    if (isOverlayBlocking()) return;
    if (state.phase !== "play") return;
    const h = state.hero;
    if (h.dashing || h.dashCd > 0) return;
    const p = toCanvasCoords(e.clientX, e.clientY);
    aim = { id: e.pointerId, startX: p.x, startY: p.y, curX: p.x, curY: p.y };
    pointerDown = true;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  }

  function onPointerMove(e) {
    if (!aim || e.pointerId !== aim.id) return;
    const p = toCanvasCoords(e.clientX, e.clientY);
    aim.curX = p.x;
    aim.curY = p.y;
  }

  function onPointerUp(e) {
    if (!aim || e.pointerId !== aim.id) return;
    const p = toCanvasCoords(e.clientX, e.clientY);
    aim.curX = p.x;
    aim.curY = p.y;
    const dx = aim.startX - aim.curX;
    const dy = aim.startY - aim.curY;
    const dist = Math.hypot(dx, dy);
    const maxPull = 180;
    if (dist > 12) {
      const power = clamp(dist / maxPull, 0, 1);
      beginDash(dx, dy, power);
    }
    aim = null;
    pointerDown = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
  }

  function setCheatToggle(key, on) {
    const el = root.querySelector(`[data-cheat="${key}"]`);
    if (!el) return;
    el.classList.toggle("on", on);
    const em = el.querySelector("em");
    if (em) em.textContent = on ? "ON" : "OFF";
    if (on) state.cheated = true;
  }

  function toggleCheat(key) {
    const el = root.querySelector(`[data-cheat="${key}"]`);
    if (!el) return;
    const on = !el.classList.contains("on");
    setCheatToggle(key, on);
  }

  function doCheatAction(action) {
    if (!state) return;
    state.cheated = true;
    if (action === "heal") {
      state.hero.hp = state.hero.maxHp;
      addFloater(state.hero.x, state.hero.y - 30, "FULL HP", "#86efac");
      setStatus("Cheat: full HP");
    } else if (action === "kill") {
      for (const e of state.enemies) {
        if (!e.dead) {
          e.hp = 0;
          killEnemy(e, "cheat");
        }
      }
      setStatus("Cheat: enemies cleared");
    } else if (action === "skip") {
      ui.hide("cheats");
      if (state.stageIndex < STAGES.length - 1) nextStage();
      else { showOver(true); }
      setStatus("Cheat: stage skipped");
    }
    syncHud();
  }

  function onClick(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;

    const cheatToggle = t.closest("[data-cheat]");
    if (cheatToggle) {
      toggleCheat(cheatToggle.getAttribute("data-cheat"));
      return;
    }
    const cheatAct = t.closest("[data-cheatact]");
    if (cheatAct) {
      doCheatAction(cheatAct.getAttribute("data-cheatact"));
      return;
    }

    const actionEl = t.closest("[data-ui-action]");
    if (!actionEl) return;
    const action = actionEl.getAttribute("data-ui-action");
    switch (action) {
      case "help":
        ui.show("help");
        break;
      case "help-close":
        ui.hide("help");
        break;
      case "cheats":
        ui.show("cheats");
        break;
      case "cheat-close":
        ui.hide("cheats");
        break;
      case "pause":
        togglePause();
        break;
      case "resume":
        if (state.phase === "pause") togglePause();
        break;
      case "restart":
        restartStage();
        break;
      case "retry":
        restartStage();
        break;
      case "next":
        nextStage();
        break;
      case "restart-run":
        restartRun();
        break;
      case "exit":
        onExit();
        break;
      default:
        break;
    }
  }

  function onKeyDown(e) {
    if (destroyed) return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const key = e.key.toLowerCase();
    if (key === "h") { e.preventDefault(); ui.show("help"); return; }
    if (key === "c") { e.preventDefault(); ui.show("cheats"); return; }
    if (key === "p" || key === "escape") {
      e.preventDefault();
      const help = ui.overlay("help");
      const cheats = ui.overlay("cheats");
      if (help && !help.hidden) { ui.hide("help"); return; }
      if (cheats && !cheats.hidden) { ui.hide("cheats"); return; }
      togglePause();
      return;
    }
    if (key === "r") { e.preventDefault(); restartStage(); }
  }

  function frame(ts) {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);
    if (!lastT) lastT = ts;
    let dt = (ts - lastT) / 1000;
    lastT = ts;
    if (dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;
    update(dt);
    render();
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  root.addEventListener("click", onClick);
  document.addEventListener("keydown", onKeyDown);

  newRun(0);
  ui.show("help");
  raf = requestAnimationFrame(frame);

  return {
    destroy() {
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      root.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKeyDown);
      removeGameStyle(META.id);
    },
  };
}