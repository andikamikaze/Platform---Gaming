/* ==== count-master.js ==== */
/* Count Master — solo crowd runner with 3D effects, weapons, and combat.
   Satu jalur, tanpa bot lawan: arahkan kerumunan melewati gerbang terbaik,
   hindari palu, kalahkan squad musuh, lalu hadapi bos dengan sisa runner
   lebih banyak dari angka bos. */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- count-master (.cm-) ---- */
.cm-root{
  --cm-bg:#f4f4f5;--cm-track:#ffffff;--cm-line:#d4d4d8;--cm-grid:#e4e4e7;
  --cm-label:#a1a1aa;--cm-muted:#71717a;--cm-ink:#18181b;
  --cm-you:#a21caf;--cm-good:#047857;--cm-bad:#b91c1c;
  --cm-enemy:#e11d48;--cm-boss:#27272a;--cm-hammer:#d97706
}
:root[data-theme="dark"] .cm-root{
  --cm-bg:#18181b;--cm-track:#232328;--cm-line:#3f3f46;--cm-grid:#2e2e33;
  --cm-label:#71717a;--cm-muted:#a1a1aa;--cm-ink:#f4f4f5;
  --cm-you:#e879f9;--cm-good:#34d399;--cm-bad:#f87171;
  --cm-enemy:#fb7185;--cm-boss:#f4f4f5;--cm-hammer:#fbbf24
}
.game-window-content > .mgp-app.cm-root{background:var(--cm-bg);color:var(--cm-ink)}
.cm{width:100%;min-height:0;font-variant-numeric:tabular-nums}
.cm.game-fill > .game-panel[data-board]{
  position:relative;display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;
  flex:1 1 auto;min-width:0;min-height:0;aspect-ratio:auto;
  width:min(100%,520px);margin:0 auto;padding:0;
  border:1px solid var(--gui-line);border-radius:12px;
  background:var(--cm-bg);overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none
}
.cm.game-fill > .game-panel[data-board]:has(.gui-board-top){padding-top:11.667%}
.cm.game-fill > .game-panel[data-board]:not(:has(.gui-ov:not([hidden]))){flex:0 0 auto;aspect-ratio:480/676}
.cm.game-fill > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);padding-top:0}
.cm [data-board] .gui-board-top{z-index:3}
.cm [data-board] .gui-ov{z-index:4}
.cm .cm-svg{display:block;width:100%;flex:1 1 auto;min-height:0;height:auto;max-width:100%;max-height:100%;touch-action:none;user-select:none;-webkit-user-select:none}
.cm .cm-count{position:absolute;left:50%;top:40%;z-index:3;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none;text-align:center}
.cm .cm-count span{font:800 clamp(48px,10vw,76px)/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--cm-you);text-shadow:0 4px 16px rgba(0,0,0,.18)}
.cm .cm-count small{font:700 11px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;color:var(--cm-muted)}
.cm .gui-info .cm-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface);color:var(--gui-muted);font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:nowrap}
.cm .gui-info .cm-chip b{color:var(--gui-ink)}
.cm .cm-status-dot{width:7px;height:7px;border-radius:50%;background:var(--gui-green);flex:none}
.cm .cm-dot{width:8px;height:8px;border-radius:50%;flex:none}
.cm .cm-pop{font:800 13px/1 ui-monospace,SFMono-Regular,Menlo,monospace;text-anchor:middle;paint-order:stroke;stroke:var(--gui-surface);stroke-width:3px;pointer-events:none}
.cm .cm-res-title.win{color:var(--gui-green)}
.cm .cm-res-title.lose{color:var(--gui-red)}
.cm .cm-res-sub{margin:0 0 8px;font:600 11px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.cm .gui-pad.custom-pad{justify-content:center;margin-top:2px}
.cm .cm-pad{display:flex;justify-content:center;gap:14px;width:100%}
.cm .cm-pad button{display:grid;place-items:center;min-width:64px;min-height:48px;padding:0;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);touch-action:none;cursor:pointer}
.cm .cm-pad button:active,.cm .cm-pad button.on{border-color:var(--gui-accent);color:var(--gui-accent);background:var(--gui-accent-soft)}
@media (pointer:coarse){.cm .gui-pad.custom-pad{display:flex}}
@media (max-width:640px){
  .cm.game-fill > .game-panel[data-board]{width:100%}
  .cm.game-fill > .game-panel[data-board]:has(.gui-board-top){padding-top:13.333%}
  .cm.game-fill > .game-panel[data-board]:not(:has(.gui-ov:not([hidden]))){aspect-ratio:480/684}
  .cm.game-fill > .game-panel[data-board]:has(.gui-ov:not([hidden])){padding-top:0}
  .cm .cm-count span{font-size:clamp(40px,14vw,64px)}
}
`;


export const META = {
    id: "count-master",
    name: "Count Master",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Steer your armed crowd through gates, fight enemies with weapons, and defeat the boss!",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><defs><linearGradient id="cm-art-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffd700"/><stop offset="100%" stop-color="#ff8c00"/></linearGradient></defs><circle cx="14" cy="22" r="5" fill="url(#cm-art-g)" stroke="none"/><circle cx="24" cy="18" r="5" fill="url(#cm-art-g)" stroke="none"/><circle cx="34" cy="22" r="5" fill="url(#cm-art-g)" stroke="none"/><path d="M12 30l-2 10"/><path d="M20 28l-2 12"/><path d="M28 28l2 12"/><path d="M36 30l2 10"/><path d="M14 26l3-2M24 22l3-2M34 26l-3-2" stroke="#c0392b" stroke-width="2"/></svg>',
    bg: ["#2c3e50", "#34495e"],
    bestKey: "countMasterBest",
};

/* ================= pure logic ================= */
const W = 480, H = 620, PAD = 12, TW = W - PAD * 2;
const CROWD_Y = 505, SCALE = 0.32;   // smaller steps => more of the track visible ahead
const START = 10, MAX_CAP = 250;
const SPEED = 140, STEER = 250;
const COUNTDOWN = 3, MIN_GAP = 340;  // longer gaps between gates / traps / squads
const NS = "http://www.w3.org/2000/svg";
const C = {
    you: "var(--cm-you, #3498db)",
    good: "var(--cm-good, #2ecc71)",
    bad: "var(--cm-bad, #e74c3c)",
    enemy: "var(--cm-enemy, #e74c3c)",
    boss: "var(--cm-boss, #8e44ad)",
    hammer: "var(--cm-hammer, #7f8c8d)",
    gold: "#ffd700",
    silver: "#c0c0c0",
    sword: "#95a5a6",
    shield: "#7f8c8d",
    blood: "#c0392b",
    fire: "#e67e22",
    ice: "#3498db",
    lightning: "#f1c40f",
};

const WEAPON_TYPES = ["sword", "spear", "bow", "magic"];
const ATTACK_ANIMS = ["slash", "pierce", "shoot", "blast"];

const OFFS = [];
for (let i = 0; i < 36; i++) {
    const row = Math.floor(i / 6), col = i % 6;
    OFFS.push([(col - 2.5) * 13 + (row % 2 ? 4 : -2), 10 + row * 11]);
}

function rng(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function applyOp(n, op) {
    const k = parseInt(op.slice(1), 10);
    let v = n;
    if (op[0] === "+") v = n + k;
    else if (op[0] === "-") v = n - k;
    else if (op[0] === "x") v = n * k;
    else v = Math.floor(n / k);
    return Math.max(0, Math.min(MAX_CAP, v));
}
const isGoodOp = (op) => op[0] === "+" || op[0] === "x";
const fight = (n, enemy) => Math.max(0, n - enemy);

function bestRun(c) {
    let n = START;
    for (const g of c.gates) n = Math.max(applyOp(n, g.left), applyOp(n, g.right));
    for (const e of c.enemies) { n = fight(n, e.n); if (!n) return 0; }
    return n;
}
function shuffle(a, rnd) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t;
    }
}

/* Level acak dengan senjata dan variasi */
function makeCourse(rnd) {
    let last = null;
    for (let attempt = 0; attempt < 60; attempt++) {
        const forced = attempt >= 40;
        const dA = forced ? 1 : 1 + Math.floor(rnd() * 3);
        const dB = forced ? 4 : 4 + Math.floor(rnd() * 3);
        const gates = [];
        for (let i = 0; i < 8; i++) {
            const good = (i === dA || i === dB) ? "x2" : "+" + (forced ? 14 : 8 + Math.floor(rnd() * 7));
            const bad = rnd() < 0.35 ? "/2" : "-" + (5 + Math.floor(rnd() * 6));
            const flip = rnd() < 0.5;
            const weapon = WEAPON_TYPES[Math.floor(rnd() * WEAPON_TYPES.length)];
            gates.push({
                left: flip ? bad : good,
                right: flip ? good : bad,
                weapon: i === dA || i === dB ? weapon : null,
            });
        }
        const slots = [1, 2, 3, 4, 5, 6, 7, 8]; shuffle(slots, rnd);
        const extras = ["O", "O", "O", "O", "E", "E"]; shuffle(extras, rnd);
        const after = {};
        slots.slice(0, 6).forEach((sl, k) => { after[sl] = extras[k]; });
        const c = { gates: [], obstacles: [], enemies: [], boss: 0, len: 0 };
        let d = 300 + rnd() * 100, lastD = d;
        for (let i = 0; i < 8; i++) {
            c.gates.push({
                d: Math.round(d),
                left: gates[i].left,
                right: gates[i].right,
                weapon: gates[i].weapon,
            });
            lastD = d; d += MIN_GAP + rnd() * 90;
            const ex = after[i + 1];
            if (ex === "O") {
                c.obstacles.push({
                    d: Math.round(d),
                    x: Math.round(50 + rnd() * (TW - 100)),
                    type: rnd() < 0.5 ? "hammer" : "spinner",
                });
                lastD = d; d += MIN_GAP + rnd() * 90;
            } else if (ex === "E") {
                const enemyType = ["melee", "ranged", "armored"][Math.floor(rnd() * 3)];
                c.enemies.push({
                    d: Math.round(d),
                    n: forced ? 6 : 6 + Math.floor(rnd() * 9),
                    type: enemyType,
                });
                lastD = d; d += MIN_GAP + rnd() * 90;
            }
        }
        c.boss = forced ? 90 : 90 + Math.floor(rnd() * 31);
        c.bossType = ["fire", "ice", "shadow"][Math.floor(rnd() * 3)];
        c.len = Math.round(lastD + 380);
        last = c;
        if (bestRun(c) > c.boss + 12) return c;
    }
    return last;
}

/* ================= Particle System ================= */
class ParticleSystem {
    constructor() {
        this.particles = [];
        this.id = 0;
    }

    emit(x, y, count, config = {}) {
        const {
            color = C.gold,
            speed = 80,
            life = 1.0,
            size = 3,
            gravity = 200,
            spread = Math.PI * 2,
            angle = 0,
            type = "circle",
            bounce = 0,
            floor = null,
            grow = 0,
        } = config;

        for (let i = 0; i < count; i++) {
            const a = angle + (Math.random() - 0.5) * spread;
            const s = speed * (0.5 + Math.random() * 0.5);
            this.particles.push({
                id: this.id++,
                x, y,
                vx: Math.cos(a) * s,
                vy: Math.sin(a) * s,
                color,
                size: size * (0.5 + Math.random()),
                life: life * (0.7 + Math.random() * 0.6),
                maxLife: life,
                gravity,
                type,
                bounce,
                floor,
                grow,
                rotation: Math.random() * 360,
                rotSpeed: (Math.random() - 0.5) * 360,
            });
        }
    }

    update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += p.gravity * dt;
            p.vx *= 0.98;
            p.vy *= 0.98;
            p.life -= dt;
            p.rotation += p.rotSpeed * dt;
            // Simple ground collision: debris bounces, rolls and slows down.
            if (p.floor != null && p.y > p.floor) {
                p.y = p.floor;
                p.vy = -p.vy * p.bounce;
                p.vx *= 0.72;
                p.rotSpeed *= 0.65;
            }
            if (p.life <= 0) this.particles.splice(i, 1);
        }
    }

    render() {
        let out = "";
        for (const p of this.particles) {
            const alpha = clamp(p.life / p.maxLife, 0, 1);
            const s = p.size * (0.5 + alpha * 0.5);
            if (p.type === "circle") {
                out += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${s.toFixed(1)}" fill="${p.color}" opacity="${alpha.toFixed(2)}"/>`;
            } else if (p.type === "spark") {
                out += `<line x1="${(p.x - p.vx * 0.02).toFixed(1)}" y1="${(p.y - p.vy * 0.02).toFixed(1)}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" stroke="${p.color}" stroke-width="${s.toFixed(1)}" stroke-linecap="round" opacity="${alpha.toFixed(2)}"/>`;
            } else if (p.type === "star") {
                out += `<polygon points="${p.x.toFixed(1)},${(p.y - s).toFixed(1)} ${(p.x + s * 0.3).toFixed(1)},${(p.y - s * 0.3).toFixed(1)} ${(p.x + s).toFixed(1)},${(p.y - s * 0.3).toFixed(1)} ${(p.x + s * 0.4).toFixed(1)},${(p.y + s * 0.2).toFixed(1)} ${(p.x + s * 0.6).toFixed(1)},${(p.y + s).toFixed(1)} ${p.x.toFixed(1)},${(p.y + s * 0.5).toFixed(1)} ${(p.x - s * 0.6).toFixed(1)},${(p.y + s).toFixed(1)} ${(p.x - s * 0.4).toFixed(1)},${(p.y + s * 0.2).toFixed(1)} ${(p.x - s).toFixed(1)},${(p.y - s * 0.3).toFixed(1)} ${(p.x - s * 0.3).toFixed(1)},${(p.y - s * 0.3).toFixed(1)}" fill="${p.color}" opacity="${alpha.toFixed(2)}" transform="rotate(${p.rotation.toFixed(0)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})"/>`;
            } else if (p.type === "blood") {
                out += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${s.toFixed(1)}" fill="${C.blood}" opacity="${(alpha * 0.8).toFixed(2)}"/>`;
            } else if (p.type === "unit") {
                // knocked-out runner/enemy tumbling through the air
                out += `<g transform="rotate(${p.rotation.toFixed(0)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})">`
                    + `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${s.toFixed(1)}" fill="${p.color}" opacity="${alpha.toFixed(2)}"/>`
                    + `<circle cx="${(p.x - s * 0.3).toFixed(1)}" cy="${(p.y - s * 0.3).toFixed(1)}" r="${(s * 0.22).toFixed(1)}" fill="#fff" opacity="${(alpha * 0.7).toFixed(2)}"/>`
                    + `</g>`;
            } else if (p.type === "ring") {
                const radius = s + (p.maxLife - p.life) * p.grow;
                out += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${radius.toFixed(1)}" fill="none" stroke="${p.color}" stroke-width="${(s * 0.45).toFixed(1)}" opacity="${(alpha * 0.75).toFixed(2)}"/>`;
            }
        }
        return out;
    }
}

/* ================= mount ================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"count-master"), GAME_CSS);
    const { category, onExit = () => { } } = context;
    let state = null;
    const particles = new ParticleSystem();

    const shell = createGameShell(root, {
        prefix: "cm",
        category: category || META.category,
        hud: {
            hiddenChips: ["wave", "hp"],
            keys: { level: "dist", score: "you" },
            values: { dist: "0", you: "10", best: "–" },
        },
        info: [
            { raw: '<span class="cm-chip game-status"><i class="cm-status-dot"></i><span data-status>Ready</span></span>' },
            { raw: '<span class="cm-chip mode" data-match>Solo run · beat the boss</span>' },
            { raw: `<span class="cm-chip"><i class="cm-dot" style="background:${C.boss}"></i>Boss <b data-hud="boss">—</b></span>` },
            { raw: `<span class="cm-chip"><i class="cm-dot" style="background:${C.gold}"></i>Weapon <b data-hud="weapon">—</b></span>` },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                board.insertAdjacentHTML("beforeend", `
                    <svg class="cm-svg" data-svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Count Master 3D race track">
                        <defs>
                            <clipPath id="cm-clip"><rect x="0" y="0" width="${TW}" height="${H}" rx="14"/></clipPath>
                            <!-- 3D Gradients -->
                            <radialGradient id="cm-unit-grad" cx="35%" cy="30%">
                                <stop offset="0%" stop-color="#fff" stop-opacity="0.4"/>
                                <stop offset="50%" stop-color="var(--cm-you, #3498db)" stop-opacity="1"/>
                                <stop offset="100%" stop-color="#1a5276" stop-opacity="1"/>
                            </radialGradient>
                            <radialGradient id="cm-enemy-grad" cx="35%" cy="30%">
                                <stop offset="0%" stop-color="#ffaaaa" stop-opacity="0.3"/>
                                <stop offset="50%" stop-color="var(--cm-enemy, #e74c3c)" stop-opacity="1"/>
                                <stop offset="100%" stop-color="#641e16" stop-opacity="1"/>
                            </radialGradient>
                            <radialGradient id="cm-boss-grad" cx="30%" cy="25%">
                                <stop offset="0%" stop-color="#e8daef" stop-opacity="0.5"/>
                                <stop offset="40%" stop-color="var(--cm-boss, #8e44ad)" stop-opacity="1"/>
                                <stop offset="100%" stop-color="#1a0526" stop-opacity="1"/>
                            </radialGradient>
                            <linearGradient id="cm-track-grad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stop-color="#34495e"/>
                                <stop offset="100%" stop-color="#2c3e50"/>
                            </linearGradient>
                            <linearGradient id="cm-gate-good" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stop-color="#58d68d"/>
                                <stop offset="100%" stop-color="#27ae60"/>
                            </linearGradient>
                            <linearGradient id="cm-gate-bad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stop-color="#ec7063"/>
                                <stop offset="100%" stop-color="#c0392b"/>
                            </linearGradient>
                            <!-- Filters -->
                            <filter id="cm-shadow" x="-20%" y="-20%" width="140%" height="140%">
                                <feDropShadow dx="2" dy="4" stdDeviation="2" flood-color="#000" flood-opacity="0.4"/>
                            </filter>
                            <filter id="cm-glow" x="-50%" y="-50%" width="200%" height="200%">
                                <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur"/>
                                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
                            </filter>
                            <filter id="cm-glow-fire" x="-50%" y="-50%" width="200%" height="200%">
                                <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur"/>
                                <feColorMatrix in="blur" type="matrix" values="1 0 0 0 0.2  0 0.5 0 0 0  0 0 0.2 0 0  0 0 0 1 0"/>
                                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
                            </filter>
                        </defs>
                        <g data-g="world">
                            <g data-g="track"></g>
                            <g data-g="ents"></g>
                            <g data-g="crowd"></g>
                            <g data-g="particles"></g>
                            <g data-g="attacks"></g>
                            <g data-g="fx"></g>
                        </g>
                        <g data-g="ui"></g>
                    </svg>`);
                const count = mk("div", { class: "cm-count", "data-count": "", hidden: "" }, board);
                mk("span", { "data-count-num": "", text: "3" }, count);
                mk("small", { "data-count-note": "" }, count);
                return {};
            },
        },
        overlays: {
            result: {
                title: '<span data-res-title>Draw</span>',
                body: '<p class="cm-res-sub" data-res-sub></p><div class="gui-stats"><div class="gui-stat-box"><u>Crowd</u><b data-out="crowd" data-res-crowd>0</b></div><div class="gui-stat-box"><u>Boss</u><b data-out="boss" data-res-boss>–</b></div><div class="gui-stat-box"><u>Best</u><b data-out="best" data-res-best>–</b></div></div>',
                primary: "Race again", primaryAction: "restart",
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
            cheat: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheats-close",
                toggles: [
                    { key: "cheat", value: "plus", label: "+25 crowd" },
                    { key: "cheat", value: "double", label: "Double crowd" },
                    { key: "cheat", value: "inv", label: "Invincible" },
                    { key: "cheat", value: "slow", label: "Slow motion" },
                    { key: "cheat", value: "weapon", label: "All weapons" },
                    { key: "cheat", value: "skip", label: "Skip to boss" },
                ],
                note: "Press C to close · P to pause",
            },
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    {
                        title: "Desktop", items: [
                            '<span class="gui-kbd">← →</span> / <span class="gui-kbd">A D</span> steer your crowd.',
                            "Click or drag on the track to steer toward a gate.",
                            '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart.',
                        ]
                    },
                    {
                        title: "Mobile", items: [
                            "Use the LEFT / RIGHT buttons below the track.",
                            "Drag on the track to aim at the better gate.",
                        ]
                    },
                    {
                        title: "Rules", items: [
                            "One solo track: 8 math gates, hammers and enemy squads before the boss.",
                            "Green gates grow your crowd, red gates shrink it; pick the better side.",
                            "Some gates give weapons! Armed units deal bonus damage in fights.",
                            "Reach the boss with more runners than its number to win the run.",
                            "Losing every runner ends the run. Only clean wins count for your best score.",
                        ]
                    },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
        },
        pad: {
            build(padEl, { mk }) {
                const g = mk("div", { class: "cm-pad" }, padEl);
                for (const [dir, label, d] of [["left", "Steer left", "M15 6l-7 6 7 6"], ["right", "Steer right", "M9 6l7 6-7 6"]]) {
                    const b = mk("button", { type: "button", "data-vbtn": dir, "aria-label": label }, g);
                    b.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`);
                }
            },
        },
    });

    root.classList.add("cm-root");
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) shell.app.classList.add("touch");

    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    const svgEl = $("[data-svg]");
    const worldG = $('[data-g="world"]');
    const trackG = $('[data-g="track"]'), entsG = $('[data-g="ents"]'),
        crowdG = $('[data-g="crowd"]'), particleG = $('[data-g="particles"]'),
        attacksG = $('[data-g="attacks"]'), fxG = $('[data-g="fx"]'), uiG = $('[data-g="ui"]');
    const hud = {
        you: $('[data-hud="you"]'), dist: $('[data-hud="dist"]'),
        best: $('[data-hud="best"]'), boss: $('[data-hud="boss"]'),
        weapon: $('[data-hud="weapon"]'),
    };
    const statusEl = $("[data-status]"), matchEl = $("[data-match]");
    const countEl = $("[data-count]"), countNum = $("[data-count-num]"), countNote = $("[data-count-note]");
    const ov = {
        result: $('[data-ov="result"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const res = {
        title: $("[data-res-title]"), sub: $("[data-res-sub]"),
        crowd: $("[data-res-crowd]"), boss: $("[data-res-boss]"), best: $("[data-res-best]"),
    };
    const cheatsBtn = $("[data-cheats]"), pauseBtn = $("[data-pause]");
    const invBtn = $('[data-cheat="inv"]'), slowBtn = $('[data-cheat="slow"]');
    const invState = invBtn.querySelector("em"), slowState = slowBtn.querySelector("em");

    let helpOpen = true, cheatsOpen = false;

    /* ---------- util & lifecycle ---------- */
    const ac = new AbortController();
    const signal = ac.signal;
    let raf = null, lastT = 0, lastTargetT = 0;
    let frozen = false, freezeAt = 0;
    const liveTimers = new Set();
    function later(fn, ms) {
        const rec = { fn, due: Date.now() + ms, id: 0 };
        rec.arm = () => {
            rec.id = setTimeout(() => {
                rec.id = 0;
                if (frozen) return;
                liveTimers.delete(rec);
                fn();
            }, Math.max(0, rec.due - Date.now()));
        };
        liveTimers.add(rec);
        rec.arm();
        return rec;
    }
    const clearTimers = () => {
        liveTimers.forEach((rec) => { if (rec.id) clearTimeout(rec.id); });
        liveTimers.clear();
    };
    function freezeTimers() {
        if (freezeAt) return;
        freezeAt = Date.now();
        liveTimers.forEach((rec) => { if (rec.id) { clearTimeout(rec.id); rec.id = 0; } });
    }
    function thawTimers() {
        if (!freezeAt) return;
        const shift = Date.now() - freezeAt;
        freezeAt = 0;
        lastTargetT = Math.min(lastTargetT + shift, performance.now());
        liveTimers.forEach((rec) => { rec.due += shift; rec.arm(); });
    }
    function syncFreeze() {
        const next = Boolean((state && state.paused) || helpOpen || cheatsOpen);
        if (next === frozen) return;
        frozen = next;
        if (frozen) freezeTimers();
        else { thawTimers(); lastT = 0; lastV = null; updSteer(); }
    }
    let curSeed = null, prevPhase = null;
    const seenFx = new Set();
    let best = 0;
    try { best = parseInt(localStorage.getItem(META.bestKey) || "0", 10) || 0; } catch (e) { }

    /* ---------- state & reset ---------- */
    function resetGame() {
        const seed = (Math.random() * 4294967296) >>> 0;
        const rnd = rng(seed);
        const course = makeCourse(rnd);
        state = {
            seed, phase: "count", t: 0, paused: false, course,
            slow: false, inv: false, cheated: false, shake: 0,
            runner: {
                n: START, x: TW / 2, dist: 0, alive: true, finished: false, finishT: 0,
                steer: 0, target: null, gateIdx: 0, obstIdx: 0, enemyIdx: 0,
                hitT: -9, reason: "",
                weapons: { sword: 0, spear: 0, bow: 0, magic: 0 },
                attackAnim: null, attackT: 0,
                combo: 0,
                // springy offsets for every visible runner in the formation
                units: OFFS.map(() => ({ ox: 0, oy: 0, vx: 0, vy: 0 })),
            },
            fx: [], fxId: 1, winner: null,
            attacks: [],
        };
        particles.particles.length = 0;
    }

    function pushFx(s, text, color, extra = {}) {
        s.fx.push({ id: s.fxId++, text, color, t: s.t, x: s.runner.x, ...extra });
        if (s.fx.length > 12) s.fx.shift();
    }

    function emitParticles(x, y, type, count = 10) {
        if (type === "gate_good") {
            particles.emit(x, y, count, { color: C.good, speed: 100, life: 0.8, type: "star", gravity: 150 });
        } else if (type === "gate_bad") {
            particles.emit(x, y, count, { color: C.bad, speed: 60, life: 0.6, type: "spark", gravity: 300 });
        } else if (type === "hammer_hit") {
            particles.emit(x, y, count * 2, { color: C.hammer, speed: 120, life: 0.5, type: "spark", gravity: 400 });
            particles.emit(x, y, count, { color: "#fff", speed: 40, life: 0.3, size: 2, gravity: 0 });
        } else if (type === "blood") {
            particles.emit(x, y, count, { color: C.blood, speed: 80, life: 0.7, type: "blood", gravity: 350 });
        } else if (type === "gold") {
            particles.emit(x, y, count, { color: C.gold, speed: 90, life: 1.0, type: "star", gravity: 100 });
        } else if (type === "fire") {
            particles.emit(x, y, count * 2, { color: C.fire, speed: 60, life: 0.6, type: "circle", gravity: -100 });
            particles.emit(x, y, count, { color: "#ff6600", speed: 40, life: 0.4, size: 5, gravity: -80 });
        } else if (type === "ice") {
            particles.emit(x, y, count, { color: C.ice, speed: 70, life: 0.8, type: "star", gravity: 120 });
        } else if (type === "victory") {
            particles.emit(x, y, count * 3, { color: C.gold, speed: 150, life: 1.5, type: "star", gravity: 80, spread: Math.PI * 2 });
            particles.emit(x, y, count * 2, { color: "#fff", speed: 100, life: 1.2, type: "circle", gravity: 60, spread: Math.PI * 2 });
        } else if (type === "death") {
            particles.emit(x, y, count * 2, { color: C.blood, speed: 100, life: 1.0, type: "blood", gravity: 400 });
            particles.emit(x, y, count, { color: C.bad, speed: 50, life: 0.8, type: "spark", gravity: 200 });
        } else if (type === "impact") {
            // expanding shockwave + bouncing debris
            particles.emit(x, y, 1, { color: "#fff", speed: 0, life: 0.42, size: 4, gravity: 0, grow: 95, type: "ring" });
            particles.emit(x, y, count, { color: C.gold, speed: 150, life: 0.55, type: "spark", gravity: 520, bounce: 0.35, floor: CROWD_Y + 48 });
        } else if (type === "ragdoll_you" || type === "ragdoll_enemy") {
            const enemy = type === "ragdoll_enemy";
            particles.emit(x, y, count, {
                color: enemy ? "url(#cm-enemy-grad)" : "url(#cm-unit-grad)",
                speed: 170, life: 1.15, size: 5.5, gravity: 700,
                bounce: 0.42, floor: CROWD_Y + 48, type: "unit",
                spread: Math.PI * 0.9, angle: -Math.PI / 2,
            });
        }
    }

    function addShake(s, power) {
        s.shake = Math.min(14, Math.max(s.shake || 0, power));
    }

    // Give each runner in the formation an impulse; springs pull them back.
    function impulseUnits(r, dirX, power, lift = 0) {
        for (let i = 0; i < r.units.length; i++) {
            const u = r.units[i];
            const falloff = 1 - Math.abs(i - 17) / 40;
            u.vx += dirX * power * (0.7 + Math.random() * 0.6) * falloff + (Math.random() - 0.5) * power * 0.35;
            u.vy -= (lift + Math.random() * power * 0.45) * falloff;
        }
    }

    // Visual "bodies" that fly off, bounce on the floor and fade away.
    function scatterUnits(type, x, y, count) {
        if (count > 0) emitParticles(x, y, Math.min(count, 9), type);
    }

    function kill(s, r, reason) {
        r.alive = false; r.reason = reason;
        pushFx(s, "OUT!", C.bad);
        emitParticles(PAD + r.x, CROWD_Y, "death", 15);
    }

    /* ---------- simulasi ---------- */
    function getTotalWeapons(r) {
        return r.weapons.sword + r.weapons.spear + r.weapons.bow + r.weapons.magic;
    }

    function getBestWeapon(r) {
        const w = r.weapons;
        if (w.magic > 0) return "magic";
        if (w.spear > 0) return "spear";
        if (w.bow > 0) return "bow";
        if (w.sword > 0) return "sword";
        return null;
    }

    function resolve(s, r) {
        const c = s.course, inv = !!s.inv;
        while (r.gateIdx < c.gates.length && r.dist >= c.gates[r.gateIdx].d) {
            const g = c.gates[r.gateIdx];
            const op = r.x < TW / 2 ? g.left : g.right;
            const oldN = r.n;
            r.n = applyOp(r.n, op);

            // Weapon pickup
            if (g.weapon && isGoodOp(op)) {
                const gained = Math.max(1, Math.floor(r.n / 5));
                r.weapons[g.weapon] += gained;
                pushFx(s, `+${gained} ${g.weapon}!`, C.gold);
                emitParticles(PAD + r.x, CROWD_Y - 40, "gold", 8);
            }

            if (inv && r.n === 0) r.n = 1;
            pushFx(s, op + " → " + r.n, isGoodOp(op) ? C.good : C.bad);
            if (isGoodOp(op)) {
                emitParticles(PAD + r.x, CROWD_Y - 20, "gate_good", 12);
                impulseUnits(r, 0, 0, 95); // little celebratory jump
            } else {
                const knock = r.x < TW / 2 ? -1 : 1;
                emitParticles(PAD + r.x, CROWD_Y - 20, "gate_bad", 8);
                emitParticles(PAD + r.x, CROWD_Y, "impact", 8);
                impulseUnits(r, knock, 110, 70);
                scatterUnits("ragdoll_you", PAD + r.x, CROWD_Y, oldN - r.n);
                addShake(s, 5);
                r.hitT = s.t;
            }
            r.gateIdx++;
            if (r.n === 0) { kill(s, r, "A " + op + " gate erased everyone"); return; }
        }
        while (r.obstIdx < c.obstacles.length && r.dist >= c.obstacles[r.obstIdx].d) {
            const o = c.obstacles[r.obstIdx];
            if (!inv && Math.abs(r.x - o.x) < 40) {
                const lost = Math.ceil(r.n * 0.2);
                r.n = Math.max(0, r.n - lost);
                r.hitT = s.t;
                // Direction of the blow: crowd is flung away from the trap.
                const knock = Math.sign(r.x - o.x) || (Math.random() < 0.5 ? -1 : 1);
                pushFx(s, "-" + lost, C.bad);
                emitParticles(PAD + o.x, CROWD_Y, "hammer_hit", 12);
                emitParticles(PAD + o.x, CROWD_Y, "impact", 12);
                emitParticles(PAD + r.x, CROWD_Y - 20, "blood", 8);
                impulseUnits(r, knock, 240, 150);
                scatterUnits("ragdoll_you", PAD + r.x, CROWD_Y, lost);
                o.hitT = s.t; // trap recoils from the impact
                addShake(s, 11);
                if (r.n === 0) { kill(s, r, "The hammer wiped out the last runners"); return; }
            }
            r.obstIdx++;
        }
        while (r.enemyIdx < c.enemies.length && r.dist >= c.enemies[r.enemyIdx].d) {
            const e = c.enemies[r.enemyIdx];
            if (inv) {
                pushFx(s, "Cleared!", C.good);
                emitParticles(PAD + TW / 2, CROWD_Y, "gold", 15);
            } else {
                // Combat with weapon bonuses
                let bonus = 0;
                const weapon = getBestWeapon(r);
                if (weapon === "magic") bonus = Math.floor(r.n * 0.3);
                else if (weapon === "spear") bonus = Math.floor(r.n * 0.15);
                else if (weapon === "sword") bonus = Math.floor(r.n * 0.1);
                else if (weapon === "bow") bonus = Math.floor(e.n * 0.2);

                const effectiveN = r.n + bonus;
                const won = effectiveN > e.n;
                r.n = won ? Math.max(1, effectiveN - e.n) : 0;
                r.hitT = s.t;

                // Attack animation + recoil from the clash
                r.attackAnim = weapon || "punch";
                r.attackT = s.t;
                const dir = Math.sign(TW / 2 - r.x) || 1;
                const ey = clamp(entY(e.d, r.dist), CROWD_Y - 90, CROWD_Y + 20);
                impulseUnits(r, -dir * 0.6, 85, 50);
                emitParticles(PAD + TW / 2, ey, "impact", 12);
                scatterUnits("ragdoll_enemy", PAD + TW / 2, ey, Math.min(e.n, 14));
                addShake(s, won ? 7 : 13);
                s.attacks.push({
                    id: s.fxId++,
                    t: s.t,
                    x: r.x,
                    weapon: weapon,
                    type: e.type,
                    y: ey,
                });

                if (won) {
                    pushFx(s, "Won! -" + e.n + (bonus ? ` (+${bonus})` : ""), C.good);
                    emitParticles(PAD + TW / 2, CROWD_Y, "blood", 15);
                    r.combo++;
                    if (r.combo >= 3) {
                        pushFx(s, `${r.combo}x COMBO!`, C.gold);
                        emitParticles(PAD + r.x, CROWD_Y - 40, "gold", 10);
                    }
                } else {
                    pushFx(s, "Overrun!", C.bad);
                    emitParticles(PAD + r.x, CROWD_Y, "blood", 20);
                    scatterUnits("ragdoll_you", PAD + r.x, CROWD_Y, Math.min(e.n, 12));
                    impulseUnits(r, -dir, 260, 170);
                }
                if (r.n === 0) { kill(s, r, "An enemy squad of " + e.n + " overran you"); return; }
            }
            r.enemyIdx++;
        }
        if (r.dist >= c.len) {
            r.dist = c.len;
            if (r.n > c.boss || inv) {
                r.finished = true; r.finishT = s.t;
                pushFx(s, "Boss down!", C.good);
                emitParticles(PAD + TW / 2, CROWD_Y - 60, "victory", 30);
                emitParticles(PAD + TW / 2, CROWD_Y, c.bossType === "fire" ? "fire" : c.bossType === "ice" ? "ice" : "gold", 20);
                emitParticles(PAD + TW / 2, CROWD_Y - 40, "impact", 20);
                scatterUnits("ragdoll_enemy", PAD + TW / 2, CROWD_Y - 40, 14);
                impulseUnits(r, 0, 0, 130);
                addShake(s, 14);
            } else {
                emitParticles(PAD + TW / 2, CROWD_Y - 40, "impact", 14);
                scatterUnits("ragdoll_you", PAD + r.x, CROWD_Y, 12);
                addShake(s, 14);
                kill(s, r, "The boss (" + c.boss + ") was too strong");
            }
        }
    }

    function sim(dt) {
        const s = state;
        s.t += dt;
        if (s.phase === "count") {
            if (s.t >= COUNTDOWN) s.phase = "running";
            else return;
        }
        if (s.phase !== "running") return;
        const sp = SPEED * (s.slow ? 0.55 : 1);
        const r = s.runner;
        if (r.alive && !r.finished) {
            let vx = r.steer || 0;
            const tg = r.target ?? null;
            if (!vx && tg != null) {
                const dx = tg - r.x;
                if (Math.abs(dx) > 4) vx = dx > 0 ? 1 : -1;
            }
            r.x = clamp(r.x + vx * STEER * dt, 26, TW - 26);
            r.dist += sp * dt;
            resolve(s, r);
        }

        // Physics: debris integration (above) + springy crowd formation.
        particles.update(dt);
        for (const u of r.units) {
            u.vx += (-u.ox * 72 - u.vx * 9) * dt;
            u.vy += (-u.oy * 72 - u.vy * 9) * dt;
            u.ox += u.vx * dt;
            u.oy += u.vy * dt;
        }
        s.shake = Math.max(0, s.shake - dt * 32);

        // Cleanup old attacks
        s.attacks = s.attacks.filter((a) => s.t - a.t < 0.8);

        if (!r.alive || r.finished || s.t > 240) {
            if (r.alive && !r.finished) { r.alive = false; r.reason = "Time up"; }
            s.phase = "done";
            s.winner = r.finished;
        }
    }

    /* ---------- aksi ---------- */
    function applyAction(action) {
        if (!state || !action) return;
        const type = action.type;
        if (type === "restart") { resetGame(); return; }
        if (type === "pause") {
            state.paused = typeof action.on === "boolean" ? action.on : !state.paused;
            return;
        }
        if (state.phase === "done") return;
        const r = state.runner;
        if (type === "steer") {
            const v = Number(action.v);
            if (r.alive && !r.finished) r.steer = v === -1 || v === 1 ? v : 0;
        } else if (type === "target") {
            if (!r.alive || r.finished) return;
            r.target = action.x == null ? null : clamp(Number(action.x) || 0, 26, TW - 26);
        } else if (type === "cheat") {
            const id = action.id;
            if (id === "plus" && r.alive && !r.finished) {
                r.n = Math.min(MAX_CAP, r.n + 25); pushFx(state, "+25", C.good);
            } else if (id === "double" && r.alive && !r.finished) {
                r.n = Math.min(MAX_CAP, r.n * 2); pushFx(state, "x2", C.good);
            } else if (id === "inv") state.inv = !state.inv;
            else if (id === "slow") state.slow = !state.slow;
            else if (id === "weapon" && r.alive && !r.finished) {
                WEAPON_TYPES.forEach((w) => { r.weapons[w] += 10; });
                pushFx(state, "All weapons!", C.gold);
            } else if (id === "skip" && r.alive && !r.finished) {
                const c = state.course, nd = Math.max(r.dist, c.len - 380);
                while (r.gateIdx < c.gates.length && c.gates[r.gateIdx].d <= nd) r.gateIdx++;
                while (r.obstIdx < c.obstacles.length && c.obstacles[r.obstIdx].d <= nd) r.obstIdx++;
                while (r.enemyIdx < c.enemies.length && c.enemies[r.enemyIdx].d <= nd) r.enemyIdx++;
                r.dist = nd; pushFx(state, "Skip!", C.good);
            } else return;
            state.cheated = true;
        }
    }

    /* ---------- render helpers ---------- */
    const entY = (d, dist) => CROWD_Y - (d - dist) * SCALE;
    // Perspective: distant gates/traps/squads shrink toward the vanishing point.
    const depth = (y) => clamp((y + 140) / (CROWD_Y + 140), 0.42, 1.12);
    const opColor = (op) => (isGoodOp(op) ? C.good : C.bad);

    // Draw a 3D-styled unit with weapon
    function drawUnit(cx, cy, type, weapon = null, size = 1) {
        const s = 7 * size;
        let out = "";
        if (type === "you") {
            // 3D sphere with highlight
            out += `<circle cx="${cx}" cy="${cy}" r="${s}" fill="url(#cm-unit-grad)" filter="url(#cm-shadow)"/>`;
            // Eyes
            out += `<circle cx="${cx - s * 0.25}" cy="${cy - s * 0.15}" r="${s * 0.15}" fill="#fff"/>`;
            out += `<circle cx="${cx + s * 0.25}" cy="${cy - s * 0.15}" r="${s * 0.15}" fill="#fff"/>`;
            out += `<circle cx="${cx - s * 0.25}" cy="${cy - s * 0.15}" r="${s * 0.08}" fill="#000"/>`;
            out += `<circle cx="${cx + s * 0.25}" cy="${cy - s * 0.15}" r="${s * 0.08}" fill="#000"/>`;
            // Weapon
            if (weapon === "sword") {
                out += `<line x1="${cx + s * 0.6}" y1="${cy - s * 0.8}" x2="${cx + s * 1.2}" y2="${cy - s * 1.4}" stroke="${C.sword}" stroke-width="${s * 0.2}" stroke-linecap="round"/>`;
                out += `<line x1="${cx + s * 0.85}" y1="${cy - s * 1.1}" x2="${cx + s * 0.95}" y2="${cy - s * 0.9}" stroke="${C.silver}" stroke-width="${s * 0.25}" stroke-linecap="round"/>`;
            } else if (weapon === "spear") {
                out += `<line x1="${cx + s * 0.4}" y1="${cy - s * 1.2}" x2="${cx + s * 0.4}" y2="${cy + s * 0.8}" stroke="#8B4513" stroke-width="${s * 0.15}" stroke-linecap="round"/>`;
                out += `<polygon points="${cx + s * 0.4},${cy - s * 1.5} ${cx + s * 0.55},${cy - s * 1.2} ${cx + s * 0.25},${cy - s * 1.2}" fill="${C.sword}"/>`;
            } else if (weapon === "bow") {
                out += `<path d="M${cx - s * 0.8} ${cy - s * 0.5} Q${cx - s * 0.5} ${cy} ${cx - s * 0.8} ${cy + s * 0.5}" stroke="#8B4513" stroke-width="${s * 0.15}" fill="none"/>`;
                out += `<line x1="${cx - s * 0.8}" y1="${cy}" x2="${cx - s * 0.3}" y2="${cy}" stroke="${C.silver}" stroke-width="${s * 0.08}"/>`;
            } else if (weapon === "magic") {
                out += `<line x1="${cx + s * 0.3}" y1="${cy - s * 1.2}" x2="${cx + s * 0.3}" y2="${cy + s * 0.6}" stroke="#8B4513" stroke-width="${s * 0.15}" stroke-linecap="round"/>`;
                out += `<circle cx="${cx + s * 0.3}" cy="${cy - s * 1.3}" r="${s * 0.25}" fill="#9b59b6" filter="url(#cm-glow)"/>`;
            }
        } else if (type === "enemy") {
            out += `<circle cx="${cx}" cy="${cy}" r="${s}" fill="url(#cm-enemy-grad)" filter="url(#cm-shadow)"/>`;
            // Angry eyes
            out += `<line x1="${cx - s * 0.4}" y1="${cy - s * 0.3}" x2="${cx - s * 0.1}" y2="${cy - s * 0.15}" stroke="#000" stroke-width="${s * 0.15}"/>`;
            out += `<line x1="${cx + s * 0.4}" y1="${cy - s * 0.3}" x2="${cx + s * 0.1}" y2="${cy - s * 0.15}" stroke="#000" stroke-width="${s * 0.15}"/>`;
            // Fangs
            out += `<polygon points="${cx - s * 0.15},${cy + s * 0.2} ${cx - s * 0.08},${cy + s * 0.45} ${cx - s * 0.01},${cy + s * 0.2}" fill="#fff"/>`;
            out += `<polygon points="${cx + s * 0.15},${cy + s * 0.2} ${cx + s * 0.08},${cy + s * 0.45} ${cx + s * 0.01},${cy + s * 0.2}" fill="#fff"/>`;
        } else if (type === "boss") {
            out += `<circle cx="${cx}" cy="${cy}" r="${s}" fill="url(#cm-boss-grad)" filter="url(#cm-glow)"/>`;
            // Crown
            out += `<polygon points="${cx - s * 0.5},${cy - s * 0.8} ${cx - s * 0.4},${cy - s * 1.1} ${cx - s * 0.2},${cy - s * 0.9} ${cx},${cy - s * 1.2} ${cx + s * 0.2},${cy - s * 0.9} ${cx + s * 0.4},${cy - s * 1.1} ${cx + s * 0.5},${cy - s * 0.8}" fill="${C.gold}"/>`;
            // Evil eyes
            out += `<circle cx="${cx - s * 0.25}" cy="${cy - s * 0.1}" r="${s * 0.15}" fill="${C.fire}"/>`;
            out += `<circle cx="${cx + s * 0.25}" cy="${cy - s * 0.1}" r="${s * 0.15}" fill="${C.fire}"/>`;
        }
        return out;
    }

    /* ---------- render ---------- */
    function renderTrack() {
        const d = state.runner.dist, c = state.course;
        // 3D perspective track
        let out = `<g transform="translate(${PAD},0)">`
            + `<rect x="0" y="0" width="${TW}" height="${H}" rx="14" fill="url(#cm-track-grad)"/>`
            // Side walls (3D perspective)
            + `<path d="M0 0 L15 30 L15 ${H - 30} L0 ${H}" fill="#1a252f" opacity="0.5"/>`
            + `<path d="M${TW} 0 L${TW - 15} 30 L${TW - 15} ${H - 30} L${TW} ${H}" fill="#1a252f" opacity="0.5"/>`
            + `<g clip-path="url(#cm-clip)">`;

        // Track markings with 3D perspective
        for (let dd = 250; dd < c.len; dd += 250) {
            const y = entY(dd, d);
            if (y < -20 || y > H + 20) continue;
            const perspective = 1 - Math.abs(y - H / 2) / H * 0.15;
            out += `<line x1="${20 * perspective}" y1="${y}" x2="${TW - 20 * perspective}" y2="${y}" stroke="#4a6274" stroke-width="2" stroke-dasharray="8 10" opacity="${0.3 + perspective * 0.2}"/>`
                + `<text x="${TW - 15}" y="${y - 6}" text-anchor="end" font-size="9" font-weight="700" fill="#7f8c8d" opacity="0.6">${dd}m</text>`;
        }

        // Finish line
        const fy = entY(c.len, d);
        if (fy > -20 && fy < H + 20) {
            for (let bx = 2, k = 0; bx < TW - 2; bx += 12, k++) {
                out += `<rect x="${bx}" y="${fy - 5}" width="12" height="10" fill="${k % 2 ? "#fff" : "#000"}" opacity="0.9"/>`;
            }
            out += `<text x="${TW / 2}" y="${fy - 15}" text-anchor="middle" font-size="11" font-weight="800" fill="${C.gold}" letter-spacing="3">FINISH</text>`;
        }
        return out + `</g></g>`;
    }

    function renderEnts() {
        const s = state, r = s.runner, d = r.dist, c = s.course;
        let out = `<g transform="translate(${PAD},0)" clip-path="url(#cm-clip)">`;

        // Gates
        for (let gi = 0; gi < c.gates.length; gi++) {
            const g = c.gates[gi], y = entY(g.d, d);
            if (y < -80 || y > H + 40) continue;
            const done = gi < r.gateIdx, cl = opColor(g.left), cr = opColor(g.right);
            const opacity = done ? 0.25 : 1;

            // 3D Gate arches, scaled by distance so the track reads much longer
            const sc = depth(y);
            out += `<g opacity="${opacity}" transform="translate(${TW / 2} ${y.toFixed(1)}) scale(${sc.toFixed(3)}) translate(${-TW / 2} ${(-y).toFixed(1)})">`;
            // Left gate
            out += `<rect x="6" y="${y - 35}" width="${TW / 2 - 12}" height="70" rx="8" fill="${isGoodOp(g.left) ? 'url(#cm-gate-good)' : 'url(#cm-gate-bad)'}" filter="url(#cm-shadow)"/>`
                + `<rect x="8" y="${y - 33}" width="${TW / 2 - 16}" height="66" rx="6" fill="none" stroke="#fff" stroke-width="1.5" opacity="0.3"/>`;
            // Right gate
            out += `<rect x="${TW / 2 + 6}" y="${y - 35}" width="${TW / 2 - 12}" height="70" rx="8" fill="${isGoodOp(g.right) ? 'url(#cm-gate-good)' : 'url(#cm-gate-bad)'}" filter="url(#cm-shadow)"/>`
                + `<rect x="${TW / 2 + 8}" y="${y - 33}" width="${TW / 2 - 16}" height="66" rx="6" fill="none" stroke="#fff" stroke-width="1.5" opacity="0.3"/>`;
            // Operation text with 3D shadow
            out += `<text x="${TW * 0.25}" y="${y + 8}" text-anchor="middle" font-size="22" font-weight="900" fill="#000" opacity="0.4" transform="translate(2,2)">${g.left}</text>`
                + `<text x="${TW * 0.25}" y="${y + 8}" text-anchor="middle" font-size="22" font-weight="900" fill="#fff">${g.left}</text>`
                + `<text x="${TW * 0.75}" y="${y + 8}" text-anchor="middle" font-size="22" font-weight="900" fill="#000" opacity="0.4" transform="translate(2,2)">${g.right}</text>`
                + `<text x="${TW * 0.75}" y="${y + 8}" text-anchor="middle" font-size="22" font-weight="900" fill="#fff">${g.right}</text>`;
            // Center divider
            out += `<rect x="${TW / 2 - 3}" y="${y - 38}" width="6" height="76" rx="3" fill="#2c3e50" filter="url(#cm-shadow)"/>`;

            // Weapon icon if available
            if (g.weapon && !done) {
                const wx = isGoodOp(g.left) ? TW * 0.25 : TW * 0.75;
                out += `<text x="${wx}" y="${y - 20}" text-anchor="middle" font-size="10" font-weight="700" fill="${C.gold}">⚔ ${g.weapon.toUpperCase()}</text>`;
            }
            out += `</g>`;
        }

        // Obstacles with 3D spinning
        for (const o of c.obstacles) {
            const y = entY(o.d, d);
            if (y < -50 || y > H + 50) continue;
            const sc = depth(y);
            const recoilAge = o.hitT != null ? s.t - o.hitT : 99;
            const recoil = recoilAge >= 0 && recoilAge < 0.5
                ? Math.sin(recoilAge * 26) * 32 * (1 - recoilAge / 0.5) : 0;
            const ang = (((s.t * (o.type === "spinner" ? 360 : 200) + o.d) % 360) + recoil).toFixed(1);

            out += `<g transform="translate(${o.x} ${y.toFixed(1)}) scale(${sc.toFixed(3)}) translate(${-o.x} ${(-y).toFixed(1)})">`;
            // 3D pillar
            out += `<rect x="${o.x - 5}" y="${y - 35}" width="10" height="70" rx="4" fill="url(#cm-track-grad)" filter="url(#cm-shadow)"/>`
                + `<rect x="${o.x - 4}" y="${y - 34}" width="8" height="68" rx="3" fill="none" stroke="#5d6d7e" stroke-width="1" opacity="0.5"/>`;

            // Spinning hammer/blades
            out += `<g transform="rotate(${ang} ${o.x} ${y})">`;
            if (o.type === "spinner") {
                // Spinning blade
                for (let b = 0; b < 4; b++) {
                    const ba = b * 90;
                    out += `<g transform="rotate(${ba} ${o.x} ${y})">`
                        + `<path d="M${o.x} ${y} L${o.x + 35} ${y - 8} L${o.x + 40} ${y} L${o.x + 35} ${y + 8} Z" fill="${C.hammer}" filter="url(#cm-shadow)"/>`
                        + `</g>`;
                }
            } else {
                // Hammer
                out += `<rect x="${o.x - 45}" y="${y - 6}" width="90" height="12" rx="5" fill="#5d6d7e" filter="url(#cm-shadow)"/>`
                    + `<rect x="${o.x - 50}" y="${y - 12}" width="20" height="24" rx="3" fill="${C.hammer}" filter="url(#cm-shadow)"/>`
                    + `<rect x="${o.x + 30}" y="${y - 12}" width="20" height="24" rx="3" fill="${C.hammer}" filter="url(#cm-shadow)"/>`;
            }
            out += `<circle cx="${o.x}" cy="${y}" r="8" fill="#2c3e50" stroke="${C.hammer}" stroke-width="3"/>`
                + `</g>`;

            // Danger indicator
            out += `<text x="${o.x}" y="${y - 45}" text-anchor="middle" font-size="10" font-weight="800" fill="${C.bad}" opacity="${0.5 + Math.sin(s.t * 5) * 0.3}">⚠ DANGER</text>`;
            out += `</g>`;
        }

        // Enemy squads
        c.enemies.forEach((e, ei) => {
            if (ei < r.enemyIdx) return;
            const y = entY(e.d, d);
            if (y < -100 || y > H + 60) return;
            const sc = depth(y);
            out += `<g transform="translate(${TW / 2} ${y.toFixed(1)}) scale(${sc.toFixed(3)}) translate(${-TW / 2} ${(-y).toFixed(1)})">`;

            const show = Math.min(e.n, 20);
            for (let k = 0; k < show; k++) {
                const row = Math.floor(k / 5), col = k % 5;
                const ex = TW / 2 + (col - 2) * 15 + (row % 2 ? 5 : -3);
                const ey = y + 10 + row * 13;
                out += drawUnit(ex, ey, "enemy", null, 0.85);
            }

            // Enemy count badge
            out += `<rect x="${TW / 2 - 22}" y="${y - 22}" width="44" height="22" rx="11" fill="${C.enemy}" filter="url(#cm-shadow)"/>`
                + `<text x="${TW / 2}" y="${y - 7}" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">${e.n}</text>`;

            // Enemy type indicator
            const typeIcon = e.type === "armored" ? "🛡" : e.type === "ranged" ? "🏹" : "⚔";
            out += `<text x="${TW / 2 + 30}" y="${y - 10}" text-anchor="middle" font-size="12">${typeIcon}</text>`;
            out += `</g>`;
        });

        // Boss
        if (r.alive && !r.finished) {
            const y = entY(c.len, d);
            if (y > -100 && y < H + 100) {
                const sc = depth(y);
                out += `<g transform="translate(${TW / 2} ${y.toFixed(1)}) scale(${sc.toFixed(3)}) translate(${-TW / 2} ${(-y).toFixed(1)})">`;
                const bossSize = 30 + Math.sin(s.t * 2) * 3;
                const bossGrad = c.bossType === "fire" ? "fire" : c.bossType === "ice" ? "ice" : "shadow";
                const bossColor = c.bossType === "fire" ? "#e74c3c" : c.bossType === "ice" ? "#3498db" : "#8e44ad";

                // Boss aura
                out += `<circle cx="${TW / 2}" cy="${y}" r="${bossSize + 15}" fill="${bossColor}" opacity="${0.1 + Math.sin(s.t * 3) * 0.05}" filter="url(#cm-glow)"/>`;
                // Boss body
                out += drawUnit(TW / 2, y, "boss", null, bossSize / 7);
                // Boss number
                out += `<rect x="${TW / 2 - 25}" y="${y - 12}" width="50" height="24" rx="12" fill="#000" opacity="0.7"/>`
                    + `<text x="${TW / 2}" y="${y + 5}" text-anchor="middle" font-size="16" font-weight="900" fill="#fff">${c.boss}</text>`;
                // Boss label
                out += `<text x="${TW / 2}" y="${y - bossSize - 15}" text-anchor="middle" font-size="11" font-weight="800" fill="${C.gold}" letter-spacing="3">BOSS</text>`;
                // Boss type
                out += `<text x="${TW / 2}" y="${y - bossSize - 5}" text-anchor="middle" font-size="9" font-weight="700" fill="#fff" opacity="0.7">${c.bossType.toUpperCase()}</text>`;
                out += `</g>`;
            }
        }
        return out + `</g>`;
    }

    function renderCrowd() {
        const r = state.runner;
        const s = state;
        let out = `<g transform="translate(${PAD},0)" clip-path="url(#cm-clip)">`;

        if (!r.alive) {
            out += `<text x="${TW / 2}" y="${CROWD_Y}" text-anchor="middle" font-size="16" font-weight="800" fill="${C.bad}">💀 OUT</text>`;
        } else {
            let hitShake = 0;
            const dtHit = s.t - (r.hitT ?? -9);
            if (dtHit >= 0 && dtHit < 0.35) hitShake = Math.sin(dtHit * 50) * 6 * (1 - dtHit / 0.35);

            // Lunge toward the enemy during an attack
            let lungeX = 0, attackOffset = 0;
            if (r.attackAnim && s.t - r.attackT < 0.5) {
                const at = s.t - r.attackT;
                const dir = TW / 2 - r.x >= 0 ? 1 : -1;
                lungeX = dir * Math.sin(clamp(at / 0.34, 0, 1) * Math.PI) * 17;
                attackOffset = Math.sin(at * Math.PI * 2.5) * 5;
            }

            out += `<g transform="translate(${(hitShake + lungeX).toFixed(1)},${attackOffset.toFixed(1)})">`;

            const weapon = getBestWeapon(r);
            const show = Math.max(1, Math.min(r.n, 36));

            for (let k = 0; k < show; k++) {
                const [dx, dy] = OFFS[k];
                const u = r.units[k] || { ox: 0, oy: 0, vx: 0 };
                const ux = r.x + dx + u.ox, uy = CROWD_Y + dy + u.oy;
                const tilt = clamp(u.vx * 0.022, -20, 20);
                // Only some units get weapons (front row mostly)
                const unitWeapon = (k < 6 || (k % 3 === 0)) ? weapon : null;
                out += `<g transform="rotate(${tilt.toFixed(1)} ${ux.toFixed(1)} ${uy.toFixed(1)})">`
                    + drawUnit(ux, uy, "you", unitWeapon) + `</g>`;
            }

            // Crowd count badge
            out += `<rect x="${r.x - 24}" y="${CROWD_Y - 40}" width="48" height="22" rx="11" fill="${C.you}" filter="url(#cm-shadow)"/>`
                + `<text x="${r.x}" y="${CROWD_Y - 24}" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">${r.n}</text>`;

            // Combo indicator
            if (r.combo > 0) {
                out += `<text x="${r.x}" y="${CROWD_Y - 55}" text-anchor="middle" font-size="10" font-weight="700" fill="${C.gold}">${r.combo}x COMBO</text>`;
            }

            out += `</g>`;
        }
        return out + `</g>`;
    }

    function renderAttacks() {
        const s = state;
        let out = "";
        for (const atk of s.attacks) {
            const age = s.t - atk.t;
            if (age > 0.6) continue;
            const alpha = 1 - age / 0.6;
            const y = atk.y ?? (CROWD_Y - 30);
            const x = PAD + atk.x;
            const dir = atk.x < TW / 2 ? 1 : -1;

            if (atk.weapon === "sword") {
                // Slash effect
                const len = 30 + age * 60;
                out += `<line x1="${x - len / 2}" y1="${y}" x2="${x + len / 2}" y2="${y - len / 2}" stroke="#fff" stroke-width="${4 - age * 3}" stroke-linecap="round" opacity="${alpha}"/>`;
            } else if (atk.weapon === "spear") {
                // Pierce effect
                out += `<line x1="${x}" y1="${y - 40}" x2="${x}" y2="${y + 20}" stroke="${C.sword}" stroke-width="${3 - age * 2}" stroke-linecap="round" opacity="${alpha}"/>`
                    + `<circle cx="${x}" cy="${y - 40}" r="${5 - age * 3}" fill="${C.sword}" opacity="${alpha}"/>`;
            } else if (atk.weapon === "bow") {
                // Arrow effect
                const arrowX = x + dir * age * 130;
                out += `<line x1="${arrowX - dir * 15}" y1="${y}" x2="${arrowX}" y2="${y}" stroke="#8B4513" stroke-width="2" opacity="${alpha}"/>`
                    + `<polygon points="${arrowX + dir * 8},${y} ${arrowX - dir * 3},${y - 3} ${arrowX - dir * 3},${y + 3}" fill="${C.sword}" opacity="${alpha}"/>`;
            } else if (atk.weapon === "magic") {
                // Magic blast
                out += `<circle cx="${x}" cy="${y}" r="${10 + age * 40}" fill="none" stroke="#9b59b6" stroke-width="${3 - age * 2}" opacity="${alpha}" filter="url(#cm-glow)"/>`
                    + `<circle cx="${x}" cy="${y}" r="${5 + age * 20}" fill="#9b59b6" opacity="${alpha * 0.5}"/>`;
            } else {
                // Punch
                out += `<circle cx="${x}" cy="${y}" r="${5 + age * 15}" fill="${C.you}" opacity="${alpha * 0.7}"/>`;
            }
        }
        return out;
    }

    function renderHeader() {
        const r = state.runner;
        const prog = clamp(r.dist / state.course.len, 0, 1);
        const weapon = getBestWeapon(r);
        const totalW = getTotalWeapons(r);

        return `<g transform="translate(${PAD},0)">`
            + `<rect x="1" y="1" width="${TW - 2}" height="36" rx="18" fill="#1a252f" opacity="0.9" filter="url(#cm-shadow)"/>`
            // Unit icon
            + `<circle cx="22" cy="19" r="10" fill="url(#cm-unit-grad)"/>`
            + `<text x="22" y="23" text-anchor="middle" font-size="8" font-weight="800" fill="#fff">${r.n}</text>`
            // Progress bar
            + `<rect x="96" y="14" width="${TW - 180}" height="10" rx="5" fill="#0d1117" opacity="0.8"/>`
            + `<rect x="96" y="14" width="${((TW - 180) * prog).toFixed(1)}" height="10" rx="5" fill="url(#cm-gate-good)"/>`
            // Weapon indicator
            + (totalW > 0 ? `<text x="${TW - 70}" y="22" text-anchor="middle" font-size="9" font-weight="700" fill="${C.gold}">⚔ ${totalW}</text>` : "")
            + `</g>`;
    }

    function updateMatch() {
        matchEl.textContent = "Solo run · beat the boss";
        hud.boss.textContent = state ? String(state.course.boss) : "—";
        hud.weapon.textContent = state ? getBestWeapon(state.runner) || "—" : "—";
    }

    function maybeSaveBest() {
        const r = state.runner;
        if (state.winner && r.finished && !state.cheated && r.n > best) {
            best = r.n;
            try { localStorage.setItem(META.bestKey, String(best)); } catch (e) { }
        }
    }

    function syncControls() {
        const paused = Boolean(state && state.paused);
        const label = pauseBtn.querySelector(".gui-btn-label");
        if (label) label.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        const cheatsLabel = cheatsBtn.querySelector(".gui-btn-label");
        if (cheatsLabel) cheatsLabel.textContent = cheatsOpen ? "Close" : "Cheats";
        cheatsBtn.setAttribute("aria-label", cheatsOpen ? "Close cheats" : "Cheats");
        cheatsBtn.classList.toggle("on", cheatsOpen);
    }

    function renderFrame() {
        const s = state;
        if (!s) return;
        syncFreeze();
        if (s.seed !== curSeed) {
            curSeed = s.seed;
            seenFx.clear(); fxG.innerHTML = "";
            updateMatch();
        }
        for (const f of s.fx || []) {
            if (seenFx.has(f.id)) continue;
            seenFx.add(f.id);
            if (s.t - f.t > 1.2) continue;
            const el = document.createElementNS(NS, "text");
            el.setAttribute("x", (PAD + f.x).toFixed(1));
            el.setAttribute("y", CROWD_Y - 55);
            el.setAttribute("class", "cm-pop");
            el.setAttribute("fill", f.color);
            el.setAttribute("font-weight", "800");
            el.setAttribute("font-size", "14");
            el.textContent = f.text;
            fxG.appendChild(el);
            later(() => el.remove(), 1000);
        }
        const sh = s.shake || 0;
        worldG.setAttribute("transform", sh > 0.15
            ? `translate(${((Math.random() * 2 - 1) * sh).toFixed(1)} ${((Math.random() * 2 - 1) * sh).toFixed(1)})`
            : "");
        trackG.innerHTML = `<rect width="${W}" height="${H}" fill="var(--cm-bg, #ecf0f1)"/>` + renderTrack();
        entsG.innerHTML = renderEnts();
        crowdG.innerHTML = renderCrowd();
        particleG.innerHTML = particles.render();
        attacksG.innerHTML = renderAttacks();
        uiG.innerHTML = renderHeader();

        hud.you.textContent = s.runner.n;
        hud.dist.textContent = Math.floor(Math.min(s.runner.dist, s.course.len)) + "/" + s.course.len;
        hud.best.textContent = best > 0 ? String(best) : "–";
        hud.boss.textContent = String(s.course.boss);
        hud.weapon.textContent = getBestWeapon(s.runner) || "—";
        statusEl.textContent = s.paused ? "Paused"
            : s.phase === "count" ? "Starting"
                : s.phase === "running" ? "Racing"
                    : s.winner ? "You won!" : "You lost";

        const blocked = helpOpen || cheatsOpen || Boolean(s.paused);
        const showCount = s.phase === "count" || (s.phase === "running" && s.t < COUNTDOWN + 0.6);
        countEl.hidden = !showCount || blocked;
        if (!countEl.hidden) {
            countNum.textContent = s.phase === "count"
                ? Math.max(1, Math.ceil(COUNTDOWN - s.t)) : "GO!";
            countNote.textContent = "";
        }

        if (s.phase === "done") {
            const r = s.runner;
            res.title.textContent = s.winner ? "🏆 Victory!" : "💀 Defeat";
            res.title.className = "cm-res-title" + (s.winner ? " win" : " lose");
            let sub = "Crowd " + r.n + " · Boss " + s.course.boss;
            if (s.cheated) sub += " · cheats used";
            if (!r.alive && r.reason) sub += " — " + r.reason;
            res.sub.textContent = sub;
            res.crowd.textContent = r.n;
            res.boss.textContent = s.course.boss;
            res.best.textContent = best > 0 ? String(best) : "–";
        }
        ov.result.hidden = s.phase !== "done" || blocked;
        ov.pause.hidden = !s.paused || helpOpen || cheatsOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        syncControls();

        invBtn.classList.toggle("on", !!s.inv); invState.textContent = s.inv ? "ON" : "OFF";
        slowBtn.classList.toggle("on", !!s.slow); slowState.textContent = s.slow ? "ON" : "OFF";

        if (s.phase === "done" && prevPhase !== "done") maybeSaveBest();
        prevPhase = s.phase;
    }

    /* ---------- input ---------- */
    const held = { left: false, right: false };
    let lastV = null, dragging = false;

    function updSteer() {
        if (frozen) return;
        const v = (held.right ? 1 : 0) - (held.left ? 1 : 0);
        if (v !== lastV) { lastV = v; applyAction({ type: "steer", v }); }
    }
    function canSteer() {
        const s = state;
        if (!s || s.phase === "done" || frozen) return false;
        return s.runner.alive && !s.runner.finished;
    }
    function boardX(e) {
        const rect = svgEl.getBoundingClientRect();
        const sc = Math.min(rect.width / W, rect.height / H) || 1;
        const ox = (rect.width - W * sc) / 2;
        return (e.clientX - rect.left - ox) / sc;
    }
    function sendTarget(e, force) {
        if (!canSteer()) return;
        const now = performance.now();
        if (!force && now - lastTargetT < 60) return;
        lastTargetT = now;
        const lx = clamp(boardX(e) - PAD, 26, TW - 26);
        applyAction({ type: "target", x: Math.round(lx) });
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncFreeze();
        renderFrame();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        syncFreeze();
        renderFrame();
    }
    function togglePause(on) {
        const paused = Boolean(state && state.paused);
        applyAction({ type: "pause", on: typeof on === "boolean" ? on : !paused });
        if (typeof on !== "boolean" && paused) cheatsOpen = false;
        syncFreeze();
        renderFrame();
    }

    function onKeyDown(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        const c = e.code;
        if (c === "KeyH") { if (!e.repeat) toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!e.repeat && !helpOpen && !(state && state.paused)) toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (!e.repeat) {
                if (helpOpen) toggleHelp(false);
                else if (cheatsOpen) toggleCheats(false);
                else togglePause();
            }
            e.preventDefault();
            return;
        }
        if (c === "KeyR") {
            if (!e.repeat && !frozen) applyAction({ type: "restart" });
            e.preventDefault();
            return;
        }
        if (c === "Enter") {
            if (!e.repeat) {
                if (helpOpen) toggleHelp(false);
                else if (cheatsOpen) toggleCheats(false);
                else if (state && state.paused) togglePause(false);
                else if (state && state.phase === "done") applyAction({ type: "restart" });
            }
            e.preventDefault();
            return;
        }
        if (frozen) { e.preventDefault(); return; }
        if (c === "ArrowLeft" || c === "KeyA") { held.left = true; updSteer(); e.preventDefault(); }
        else if (c === "ArrowRight" || c === "KeyD") { held.right = true; updSteer(); e.preventDefault(); }
        else if (c === "ArrowUp" || c === "ArrowDown" || c === "Space") e.preventDefault();
    }
    function onKeyUp(e) {
        if (e.code === "ArrowLeft" || e.code === "KeyA") { held.left = false; updSteer(); }
        if (e.code === "ArrowRight" || e.code === "KeyD") { held.right = false; updSteer(); }
    }
    document.addEventListener("keydown", onKeyDown, { signal });
    document.addEventListener("keyup", onKeyUp, { signal });

    svgEl.addEventListener("pointerdown", (e) => {
        if (!canSteer()) return;
        e.preventDefault(); dragging = true;
        try { svgEl.setPointerCapture(e.pointerId); } catch (err) { }
        sendTarget(e, true);
    }, { signal });
    svgEl.addEventListener("pointermove", (e) => { if (dragging) sendTarget(e, false); }, { signal });
    const endDrag = () => { if (!dragging) return; dragging = false; applyAction({ type: "target", x: null }); };
    svgEl.addEventListener("pointerup", endDrag, { signal });
    svgEl.addEventListener("pointercancel", endDrag, { signal });

    root.querySelectorAll("[data-vbtn]").forEach((b) => {
        const dir = b.dataset.vbtn;
        const on = (e) => {
            e.preventDefault(); held[dir] = true; updSteer();
            try { b.setPointerCapture(e.pointerId); } catch (err) { }
        };
        const off = () => { held[dir] = false; updSteer(); };
        b.addEventListener("pointerdown", on, { signal });
        b.addEventListener("pointerup", off, { signal });
        b.addEventListener("pointercancel", off, { signal });
        b.addEventListener("lostpointercapture", off, { signal });
    });

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]") || t.closest('[data-act="restart"]')) {
            applyAction({ type: "restart" }); return;
        }
        const ch = t.closest("[data-cheat]");
        if (ch) applyAction({ type: "cheat", id: ch.dataset.cheat });
    }
    root.addEventListener("click", handleClick, { signal });

    /* ---------- main loop ---------- */
    function frame(t) {
        raf = requestAnimationFrame(frame);
        if (!lastT) { lastT = t; renderFrame(); return; }
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        if (frozen) { renderFrame(); return; }
        if (state) sim(dt);
        renderFrame();
    }

    /* ---------- init ---------- */
    resetGame();
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"count-master"));
            if (raf) cancelAnimationFrame(raf);
            raf = null;
            ac.abort();
            clearTimers();
            root.replaceChildren();
        },
    };
}