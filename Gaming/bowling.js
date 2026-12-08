/* ==== GAME: bowling.js ==== */
/* Minimal ten-pin bowling — polished edition.
   Perspective canvas renderer, deterministic impulse physics (ball / pin /
   kickback collisions, oil pattern, wobbling "messenger" pins), 10 frames,
   classic scoring. vs Bot (smart spare targeting) or vs friend (room,
   host-authoritative). Controls: aim (mouse / drag / arrows) + hold-release
   BOWL (space / button / click lane). Steer after release with mouse or
   joystick; steer events are part of the deterministic room state.
   Extras: synthesized sound (M to mute), pin-sweep & rack-drop animations,
   strike confetti + camera shake, live pin-deck indicator, physics-accurate
   guide (cheat), split / double / turkey banners. Gameplay styling is scoped
   under .bw via the shared UI kit style lifecycle. */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- bowling (.bw-) ---- */
.bw{--bw-ink:var(--gui-ink);--bw-mut:var(--gui-muted);--bw-line:var(--gui-line);--bw-p0:#8b93ff;--bw-p1:#ff8fa3;--bw-panel:#17161d;--bw-panel2:#131218;max-width:980px;width:100%;margin:0 auto;font-variant-numeric:tabular-nums;color:var(--gui-ink)}
.bw .game-panel[data-board]{position:relative;display:flex;flex-direction:column;gap:8px;min-height:0;padding:96px 8px 8px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface)}
.bw.game-fill > .bw-board{flex:1 1 auto;min-height:0;aspect-ratio:auto}
.bw.game-fill > .bw-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.bw .bw-score{flex:none;overflow-x:auto;border:1px solid var(--bw-line);border-radius:12px;background:linear-gradient(180deg,var(--bw-panel),var(--bw-panel2));margin:0;scrollbar-width:thin;user-select:none}
.bw .bw-grid{display:grid;grid-template-columns:96px repeat(10,minmax(30px,1fr)) 48px;min-width:560px;font-variant-numeric:tabular-nums}
.bw .bw-row{display:contents}
.bw .bw-hcell{font-size:9px;letter-spacing:.14em;color:var(--bw-mut);text-align:center;padding:7px 2px 5px;border-bottom:1px solid var(--bw-line)}
.bw .bw-name{display:flex;align-items:center;gap:7px;padding:8px 10px;font-size:11px;font-weight:600;letter-spacing:.05em;color:var(--bw-ink);border-bottom:1px solid var(--bw-line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bw .bw-dot{width:7px;height:7px;border-radius:50%;background:var(--c,#8b93ff);flex:none}
.bw .bw-you{font-size:8px;letter-spacing:.16em;color:var(--bw-mut);border:1px solid var(--bw-line);padding:1px 4px;border-radius:4px;flex:none}
.bw .bw-f{position:relative;padding:5px 3px 6px;text-align:center;border-left:1px solid var(--bw-line);border-bottom:1px solid var(--bw-line);min-height:44px}
.bw .bw-grid>:nth-last-child(-n+12){border-bottom:0}
.bw .bw-fr-rolls{display:flex;justify-content:flex-end;gap:2px;margin-bottom:3px;min-height:14px}
.bw .bw-rb{min-width:13px;height:14px;font-size:9.5px;line-height:13px;border:1px solid var(--bw-line);border-radius:3px;color:var(--bw-mut)}
.bw .bw-rb.x{color:#a5b4fc;border-color:transparent;font-weight:700}
.bw .bw-rb.sp{color:#fda4af;border-color:transparent;font-weight:700}
.bw .bw-rb.miss{color:#575563}
.bw .bw-rb.num{color:var(--bw-ink)}
.bw .bw-fr-cum{font-size:12px;font-weight:600;color:var(--bw-ink);min-height:14px}
.bw .bw-f.cur{background:rgba(139,147,255,.09)}
.bw .bw-f.cur::after{content:"";position:absolute;left:22%;right:22%;bottom:0;height:2px;border-radius:2px;background:var(--bw-p0)}
.bw .bw-total{display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;color:var(--bw-ink);border-left:1px solid var(--bw-line)}
.bw .bw-stage{position:relative;flex:1 1 auto;min-height:240px;overflow:hidden;border-radius:14px;border:1px solid var(--bw-line);background:#121116;touch-action:none;user-select:none;-webkit-user-select:none;cursor:crosshair}
.bw .bw-canvas{position:absolute;inset:0;display:block;width:100%;height:100%}
.bw .bw-banner{position:absolute;left:0;right:0;top:32%;display:flex;flex-direction:column;align-items:center;gap:7px;pointer-events:none;text-align:center;animation:bw-pop .9s cubic-bezier(.2,.9,.25,1) both}
.bw .bw-banner-word{font-size:clamp(26px,5.4vw,46px);font-weight:800;letter-spacing:.22em;padding-left:.22em;color:var(--bw-ink);text-shadow:0 2px 26px rgba(0,0,0,.6)}
.bw .bw-banner-sub{font-size:10px;letter-spacing:.3em;padding-left:.3em;color:var(--bw-mut);text-transform:uppercase}
.bw .bw-banner.tone-strike .bw-banner-word{color:#c7d2fe}
.bw .bw-banner.tone-strike .bw-banner-sub{color:var(--bw-p0)}
.bw .bw-banner.tone-spare .bw-banner-sub{color:var(--bw-p1)}
.bw .bw-banner.tone-warn .bw-banner-sub{color:#fbbf24}
@keyframes bw-pop{0%{opacity:0;transform:translateY(10px) scale(.92)}12%{opacity:1;transform:none}78%{opacity:1}100%{opacity:0;transform:translateY(-8px)}}
.bw .bw-actions{display:flex;align-items:center;justify-content:center;gap:18px;padding:12px 4px 2px;flex:none}
.bw .bw-power{width:170px;flex:none}
.bw .bw-power-top{display:flex;justify-content:space-between;font-size:9px;letter-spacing:.22em;color:var(--bw-mut);margin-bottom:5px}
.bw .bw-power-track{position:relative;height:6px;border-radius:4px;background:rgba(242,239,233,.09);overflow:hidden}
.bw .bw-power-sweet{position:absolute;top:0;bottom:0;left:68%;width:24%;background:rgba(139,147,255,.22)}
.bw .bw-power-fill{position:absolute;top:0;bottom:0;left:0;width:0;background:linear-gradient(90deg,#6d76f2,#a5b4fc)}
.bw .bw-power.sweet .bw-power-fill{background:linear-gradient(90deg,#8b93ff,#e0e7ff)}
.bw .bw-bowl{min-width:150px;padding:13px 34px;border-radius:999px;border:0;background:#6366f1;color:#fff;font-size:12px;font-weight:800;letter-spacing:.28em;cursor:pointer;box-shadow:0 6px 22px rgba(99,102,241,.35);transition:transform .12s ease,box-shadow .2s ease,opacity .2s ease;touch-action:none;user-select:none;-webkit-user-select:none}
.bw .bw-bowl:not(:disabled):active{transform:scale(.97)}
.bw .bw-bowl:disabled{opacity:.35;box-shadow:none;cursor:default}
.bw .bw-bowl.charging{animation:bw-pulse 1s ease-in-out infinite}
@keyframes bw-pulse{0%,100%{box-shadow:0 0 0 0 rgba(139,147,255,.45)}50%{box-shadow:0 0 0 10px rgba(139,147,255,0)}}
.bw .bw-hint{width:170px;flex:none;font-size:9px;letter-spacing:.24em;color:var(--bw-mut);text-align:right}
.bw .bw-deck{display:inline-flex;flex-direction:column;align-items:center;gap:2px;padding:5px 9px}
.bw .bw-deckrow{display:flex;gap:3px}
.bw .bw-deck i{width:4px;height:4px;border-radius:50%;background:var(--bw-ink);opacity:.85;transition:opacity .25s,transform .25s}
.bw .bw-deck i.down{opacity:.16;transform:scale(.7)}
.bw .bw-sound{cursor:pointer;display:inline-flex;align-items:center;gap:5px;background:none;border:1px solid var(--bw-line);color:var(--bw-mut);border-radius:999px;padding:4px 10px;font-size:9px;letter-spacing:.18em}
.bw .bw-sound svg{width:12px;height:12px}
.bw .bw-sound .off{display:none}
.bw .bw-sound.muted .on{display:none}
.bw .bw-sound.muted .off{display:inline}
.bw .bw-sound.muted{opacity:.6}
.bw .gui-pad.custom-pad{justify-content:center;align-items:center;gap:14px}
.bw .bw-joy{position:relative;width:132px;height:48px;border-radius:999px;border:1px solid var(--bw-line);background:rgba(242,239,233,.04);opacity:.4;transition:opacity .25s,border-color .25s;touch-action:none;margin:0 auto}
.bw .bw-joy.live{opacity:1;border-color:rgba(139,147,255,.45)}
.bw .bw-joyknob{position:absolute;top:3px;left:50%;margin-left:-20px;width:40px;height:40px;border-radius:50%;background:linear-gradient(180deg,#2a2933,#1d1c25);border:1px solid rgba(242,239,233,.16);box-shadow:0 3px 10px rgba(0,0,0,.4)}
.bw .bw-joylabel{display:block;text-align:center;font-size:8px;letter-spacing:.3em;color:var(--bw-mut);margin-top:6px}
.bw .bw-ovstats{display:block;margin-top:6px;font-size:10px;letter-spacing:.22em;color:var(--bw-mut)}
@media(max-width:760px){.bw .bw-hint{display:none}.bw .bw-power{width:120px}.bw .bw-actions{gap:12px}}
@media(max-width:640px){.bw .game-panel[data-board]{padding-top:112px}.bw .bw-grid{grid-template-columns:70px repeat(10,minmax(26px,1fr)) 48px;min-width:520px}.bw .bw-name{font-size:10px;padding:6px 7px}.bw .bw-you{display:none}.bw .bw-joy{width:120px;height:44px}}
@media (prefers-reduced-motion:reduce){.bw .bw-banner{animation:none}.bw .bw-bowl.charging{animation:none}}
`;


export const META = {
    id: "bowling",
    name: "Bowling",
    category: "sports",
    catLabel: "Sports",
    desc: "Minimal ten-pin bowling with real physics. Beat the bot or a friend over 10 frames.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="34" r="9"/><path d="M20 28c-2-6 0-9 1-12M28 28c2-6 0-9-1-12"/><circle cx="21.5" cy="14" r="1.6" fill="currentColor" stroke="none"/><circle cx="26.5" cy="14" r="1.6" fill="currentColor" stroke="none"/></svg>',
    bg: ["#a5b4fc", "#6366f1"],
    bestKey: "bowlingBest",
};

/* ================= pure rules & physics (deterministic) ================= */
const FRAMES = 10, PINS = 10;
const DT = 1 / 120, MAX_ROLL_T = 5.2;
const LANE_HALF = 100, AIM_LIMIT = 80;
const BALL_R = 11, PIN_R = 7, PIN_H = 44;
const HEAD_Z = 358, PIN_DX = 28, ROW_DZ = 30;
const ADVANCE_MS = 1000, SWEEP_MS = 460;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const allPins = () => Array.from({ length: PINS }, (_, i) => i);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* World coordinates: x lateral (0 = lane centre), z distance down the lane
   from the foul line, h height above the boards. */
const PIN_POS = [];
for (let row = 0; row < 4; row++)
    for (let c = 0; c <= row; c++)
        PIN_POS.push({ x: -(row * PIN_DX) / 2 + c * PIN_DX, z: HEAD_Z + row * ROW_DZ });
const PIN_ROW = [0, 1, 1, 2, 2, 2, 3, 3, 3, 3];

/* imul keeps the LCG in true 32-bit space (identical on every client). */
function lcg(seed) {
    let s = (seed | 0) & 0x7fffffff;
    return () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
}

/* Impulse-based circle physics on the lane plane with toppling pins.
   Fixed timestep => identical result on every client as long as the steer
   events (step -> value) are identical, which the host publishes in state.
   Additions vs v1: oil pattern (less friction early, hook "bites" late),
   pins that rock and recover on light contact (wob), impact / down counters
   used by the renderer for sound & the live pin-deck chip. */
function createSim(p, standing, cheat, arena = null) {
    const rnd = lcg(p.seed);
    let events = (p.steerEvents || []).slice();
    let evIdx = 0, steer = Number(p.steer) || 0, steps = 0;

    const ball = {
        x: p.x0, z: 0, h: BALL_R,
        vx: 0, vz: 140 + 660 * p.power,
        r: cheat ? 22 : BALL_R, m: cheat ? 30 : 12,
        hook: p.hook, active: true, gutter: false,
    };
    const pins = standing.map((i) => ({
        i, x: PIN_POS[i].x + (rnd() - .5) * .8, z: PIN_POS[i].z + (rnd() - .5) * .8,
        hx: PIN_POS[i].x, hz: PIN_POS[i].z, vx: 0, vz: 0,
        r: PIN_R, m: 1, down: false, active: true,
        tilt: 0, tx: 0, tz: 0, wob: 0, ph: rnd() * 6.283,
    }));
    let t = 0, done = false, impactMax = 0, downCount = 0;

    function collide(a, b, e) {
        const dx = b.x - a.x, dz = b.z - a.z, rr = a.r + b.r, d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr || d2 === 0) return 0;
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, ia = 1 / a.m, ib = 1 / b.m, ov = rr - d;
        a.x -= nx * ov * ia / (ia + ib); a.z -= nz * ov * ia / (ia + ib);
        b.x += nx * ov * ib / (ia + ib); b.z += nz * ov * ib / (ia + ib);
        const rvn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rvn < 0) {
            const j = -(1 + e) * rvn / (ia + ib);
            a.vx -= j * ia * nx; a.vz -= j * ia * nz;
            b.vx += j * ib * nx; b.vz += j * ib * nz;
            return -rvn;
        }
        return 0;
    }

    function step() {
        if (done) return;
        while (evIdx < events.length && events[evIdx].step <= steps) {
            steer = events[evIdx].v; evIdx++;
        }
        steps++; t += DT;

        if (ball.active) {
            if (!ball.gutter) {
                const biteMult = (arena && arena.bite) || 1;
                const bite = clamp((ball.z - 140) / 200, 0, 1) * biteMult;   /* hook builds on dry backend */
                ball.vx += (ball.hook * 330 * bite + steer * 420) * DT;
            }
            const sp = Math.hypot(ball.vx, ball.vz);
            const oilMult = (arena && arena.oil) || 1;
            const fr = ball.gutter ? 30 : ((ball.z < 280 ? 10 : 24) * oilMult); /* oiled heads, dry backend */
            if (sp > 0) { const f = Math.max(0, sp - fr * DT) / sp; ball.vx *= f; ball.vz *= f; }
            ball.x += ball.vx * DT; ball.z += ball.vz * DT;
            if (!ball.gutter) {
                if (ball.x - ball.r < -LANE_HALF) { ball.gutter = true; ball.x = -LANE_HALF - 13; ball.vx = 0; }
                else if (ball.x + ball.r > LANE_HALF) { ball.gutter = true; ball.x = LANE_HALF + 13; ball.vx = 0; }
            }
            if (ball.z > 520 || (sp < 20 && ball.z > 110)) ball.active = false;
        }

        for (const q of pins) {
            if (!q.active) continue;
            const sp = Math.hypot(q.vx, q.vz);
            if (sp > 0) { const f = Math.max(0, sp - 380 * DT) / sp; q.vx *= f; q.vz *= f; }
            q.x += q.vx * DT; q.z += q.vz * DT;
            if (q.z < HEAD_Z + 60) { /* kickback walls */
                if (q.x - q.r < -LANE_HALF - 18) { q.x = -LANE_HALF - 18 + q.r; q.vx = Math.abs(q.vx) * .6; }
                else if (q.x + q.r > LANE_HALF + 18) { q.x = LANE_HALF + 18 - q.r; q.vx = -Math.abs(q.vx) * .6; }
            }
            if (!q.down) {
                const disp = Math.hypot(q.x - q.hx, q.z - q.hz);
                if (disp > 12.5 || sp > 80) {
                    q.down = true; downCount++;
                    const m = sp || 1;
                    q.tx = q.vx / m; q.tz = (q.vz || 30) / m;
                } else if (disp > 2 && sp < 70) {
                    /* ringing pin: rock, then settle back onto its spot */
                    q.wob = Math.min(1, Math.max(q.wob, (disp - 2) / 10));
                    q.vx += (q.hx - q.x) * 5 * DT; q.vz += (q.hz - q.z) * 5 * DT;
                }
            }
            q.wob = Math.max(0, q.wob - 1.5 * DT);
            if (q.down && q.tilt < 1) q.tilt = Math.min(1, q.tilt + DT * (1.8 + sp * .012));
            if (q.x < -LANE_HALF - 30 || q.x > LANE_HALF + 30 || q.z > 520 || q.z < 300) {
                if (!q.down) downCount++;
                q.active = false; q.down = true;
            }
        }

        if (ball.active && !ball.gutter)
            for (const q of pins) if (q.active) {
                const imp = collide(ball, q, .55);
                if (imp > impactMax) impactMax = imp;
            }
        for (let a = 0; a < pins.length; a++)
            for (let b = a + 1; b < pins.length; b++)
                if (pins[a].active && pins[b].active) collide(pins[a], pins[b], .65);

        const moving = pins.some((q) => q.active && (Math.abs(q.vx) > 6 || Math.abs(q.vz) > 6))
            || (ball.active && !ball.gutter);
        if ((!ball.active || ball.z > 470) && !moving) done = true;
        if (t > MAX_ROLL_T) done = true;
    }

    return {
        ball, pins, step,
        get done() { return done; },
        get time() { return t; },
        get steps() { return steps; },
        get impact() { return impactMax; },
        get downCount() { return downCount; },
        setEvents(next) { events = (next || []).slice(); },
        knocked: () => cheat ? standing.slice()
            : pins.filter((q) => q.down).map((q) => q.i).sort((a, b) => a - b),
    };
}

/* ================= campaign levels (sports mechanic) =================
   100 handcrafted predefined levels (same-file static data), 101+ endless generator.
   Level = match/drill challenge: target score, AI params, arena modifier.
   Progress is versioned to reset old random/legacy progress. */
const CAMPAIGN_KEY = "bowlingCampaignV1";
const LEGACY_KEYS = ["bowlingBest", "bowlingProgress", "bowlingLevel"];

const LEVELS = [
  { id: 1,  name: "Open Lanes",        target: 40,  ai: { skill: 0.08, errX: 60, errP: 0.32, hook: 0.00 }, arena: { oil: 1.00, bite: 0.90 } },
  { id: 2,  name: "First Spare",       target: 55,  ai: { skill: 0.10, errX: 56, errP: 0.30, hook: 0.02 }, arena: { oil: 1.00, bite: 0.92 } },
  { id: 3,  name: "Straight Shot",     target: 65,  ai: { skill: 0.12, errX: 52, errP: 0.28, hook: 0.02 }, arena: { oil: 1.00, bite: 0.94 } },
  { id: 4,  name: "Pocket Practice",   target: 70,  ai: { skill: 0.14, errX: 48, errP: 0.27, hook: 0.04 }, arena: { oil: 1.00, bite: 0.96 } },
  { id: 5,  name: "Light Oil",         target: 75,  ai: { skill: 0.16, errX: 46, errP: 0.26, hook: 0.04 }, arena: { oil: 0.96, bite: 1.00 } },
  { id: 6,  name: "Pin Scatter",       target: 80,  ai: { skill: 0.18, errX: 44, errP: 0.25, hook: 0.05 }, arena: { oil: 0.98, bite: 1.00 } },
  { id: 7,  name: "Lane Warmup",       target: 85,  ai: { skill: 0.20, errX: 42, errP: 0.24, hook: 0.05 }, arena: { oil: 1.00, bite: 1.00 } },
  { id: 8,  name: "Steady Roll",       target: 90,  ai: { skill: 0.22, errX: 40, errP: 0.23, hook: 0.06 }, arena: { oil: 1.02, bite: 1.00 } },
  { id: 9,  name: "Corner Pin",        target: 95,  ai: { skill: 0.24, errX: 38, errP: 0.22, hook: 0.06 }, arena: { oil: 1.02, bite: 1.02 } },
  { id: 10, name: "First Match",       target: 100, ai: { skill: 0.26, errX: 36, errP: 0.21, hook: 0.08 }, arena: { oil: 1.04, bite: 1.02 } },
  { id: 11, name: "Alley Rookie",      target: 100, ai: { skill: 0.28, errX: 34, errP: 0.20, hook: 0.08 }, arena: { oil: 1.04, bite: 1.04 } },
  { id: 12, name: "Clean Frames",      target: 105, ai: { skill: 0.30, errX: 33, errP: 0.20, hook: 0.08 }, arena: { oil: 1.00, bite: 1.05 } },
  { id: 13, name: "Double Trouble",    target: 105, ai: { skill: 0.31, errX: 32, errP: 0.19, hook: 0.10 }, arena: { oil: 1.00, bite: 1.05 } },
  { id: 14, name: "Oil Slick",         target: 110, ai: { skill: 0.32, errX: 31, errP: 0.19, hook: 0.10 }, arena: { oil: 1.10, bite: 0.96 } },
  { id: 15, name: "Hook Lesson",       target: 110, ai: { skill: 0.33, errX: 30, errP: 0.18, hook: 0.12 }, arena: { oil: 1.06, bite: 1.08 } },
  { id: 16, name: "Split Watch",       target: 115, ai: { skill: 0.34, errX: 29, errP: 0.18, hook: 0.12 }, arena: { oil: 1.04, bite: 1.06 } },
  { id: 17, name: "Mid Lane",          target: 115, ai: { skill: 0.35, errX: 28, errP: 0.17, hook: 0.12 }, arena: { oil: 1.02, bite: 1.06 } },
  { id: 18, name: "Spare Hunt",        target: 120, ai: { skill: 0.36, errX: 27, errP: 0.17, hook: 0.14 }, arena: { oil: 1.02, bite: 1.06 } },
  { id: 19, name: "Dry Boards",        target: 120, ai: { skill: 0.37, errX: 27, errP: 0.16, hook: 0.14 }, arena: { oil: 0.92, bite: 1.12 } },
  { id: 20, name: "League Night",      target: 125, ai: { skill: 0.38, errX: 26, errP: 0.16, hook: 0.14 }, arena: { oil: 1.00, bite: 1.08 } },
  { id: 21, name: "Pin Deck",          target: 125, ai: { skill: 0.39, errX: 25, errP: 0.16, hook: 0.15 }, arena: { oil: 1.00, bite: 1.08 } },
  { id: 22, name: "Fast Approach",     target: 130, ai: { skill: 0.40, errX: 24, errP: 0.15, hook: 0.15 }, arena: { oil: 0.98, bite: 1.10 } },
  { id: 23, name: "Gutter Guard",      target: 130, ai: { skill: 0.41, errX: 24, errP: 0.15, hook: 0.15 }, arena: { oil: 1.06, bite: 1.00 } },
  { id: 24, name: "Seven-Ten Scare",   target: 132, ai: { skill: 0.42, errX: 23, errP: 0.15, hook: 0.16 }, arena: { oil: 1.04, bite: 1.04 } },
  { id: 25, name: "House Shot",        target: 135, ai: { skill: 0.43, errX: 22, errP: 0.14, hook: 0.16 }, arena: { oil: 1.00, bite: 1.10 } },
  { id: 26, name: "Amateur Cup",       target: 135, ai: { skill: 0.44, errX: 22, errP: 0.14, hook: 0.16 }, arena: { oil: 1.00, bite: 1.10 } },
  { id: 27, name: "Back End Bite",     target: 138, ai: { skill: 0.45, errX: 21, errP: 0.14, hook: 0.17 }, arena: { oil: 0.94, bite: 1.16 } },
  { id: 28, name: "Heavy Oil",         target: 138, ai: { skill: 0.46, errX: 21, errP: 0.13, hook: 0.17 }, arena: { oil: 1.14, bite: 0.94 } },
  { id: 29, name: "Pocket Angle",      target: 140, ai: { skill: 0.47, errX: 20, errP: 0.13, hook: 0.18 }, arena: { oil: 1.02, bite: 1.10 } },
  { id: 30, name: "Spin Control",      target: 140, ai: { skill: 0.48, errX: 20, errP: 0.13, hook: 0.18 }, arena: { oil: 1.06, bite: 1.08 } },
  { id: 31, name: "Frame Builder",     target: 142, ai: { skill: 0.49, errX: 19, errP: 0.13, hook: 0.18 }, arena: { oil: 1.00, bite: 1.10 } },
  { id: 32, name: "Clean Sheet",       target: 145, ai: { skill: 0.50, errX: 19, errP: 0.12, hook: 0.19 }, arena: { oil: 1.00, bite: 1.10 } },
  { id: 33, name: "Bumperless",        target: 145, ai: { skill: 0.51, errX: 18, errP: 0.12, hook: 0.19 }, arena: { oil: 1.08, bite: 1.02 } },
  { id: 34, name: "Strike Line",       target: 148, ai: { skill: 0.52, errX: 18, errP: 0.12, hook: 0.20 }, arena: { oil: 1.00, bite: 1.12 } },
  { id: 35, name: "Messenger Pin",     target: 150, ai: { skill: 0.53, errX: 17, errP: 0.12, hook: 0.20 }, arena: { oil: 1.02, bite: 1.12 } },
  { id: 36, name: "Alley Echo",        target: 150, ai: { skill: 0.54, errX: 17, errP: 0.11, hook: 0.20 }, arena: { oil: 1.04, bite: 1.10 } },
  { id: 37, name: "Pressure Frame",    target: 152, ai: { skill: 0.55, errX: 16, errP: 0.11, hook: 0.21 }, arena: { oil: 1.04, bite: 1.10 } },
  { id: 38, name: "Lane Shift",        target: 154, ai: { skill: 0.56, errX: 16, errP: 0.11, hook: 0.21 }, arena: { oil: 1.10, bite: 1.00 } },
  { id: 39, name: "Night Match",       target: 155, ai: { skill: 0.57, errX: 15, errP: 0.11, hook: 0.22 }, arena: { oil: 1.00, bite: 1.14 } },
  { id: 40, name: "Amateur Final",     target: 158, ai: { skill: 0.58, errX: 15, errP: 0.10, hook: 0.22 }, arena: { oil: 1.00, bite: 1.12 } },
  { id: 41, name: "League Opener",     target: 158, ai: { skill: 0.59, errX: 15, errP: 0.10, hook: 0.22 }, arena: { oil: 1.02, bite: 1.12 } },
  { id: 42, name: "Oil Pattern A",     target: 160, ai: { skill: 0.60, errX: 14, errP: 0.10, hook: 0.22 }, arena: { oil: 1.12, bite: 0.98 } },
  { id: 43, name: "Oil Pattern B",     target: 160, ai: { skill: 0.61, errX: 14, errP: 0.10, hook: 0.23 }, arena: { oil: 0.94, bite: 1.16 } },
  { id: 44, name: "Spare Master",      target: 162, ai: { skill: 0.62, errX: 14, errP: 0.10, hook: 0.23 }, arena: { oil: 1.04, bite: 1.10 } },
  { id: 45, name: "Strike Chase",      target: 164, ai: { skill: 0.63, errX: 13, errP: 0.09, hook: 0.23 }, arena: { oil: 1.00, bite: 1.14 } },
  { id: 46, name: "Split Conversion",  target: 165, ai: { skill: 0.64, errX: 13, errP: 0.09, hook: 0.24 }, arena: { oil: 1.06, bite: 1.08 } },
  { id: 47, name: "Power Roll",        target: 166, ai: { skill: 0.65, errX: 13, errP: 0.09, hook: 0.24 }, arena: { oil: 0.96, bite: 1.18 } },
  { id: 48, name: "Finesse Roll",      target: 168, ai: { skill: 0.66, errX: 12, errP: 0.09, hook: 0.24 }, arena: { oil: 1.08, bite: 1.04 } },
  { id: 49, name: "Lane Captain",      target: 170, ai: { skill: 0.67, errX: 12, errP: 0.09, hook: 0.25 }, arena: { oil: 1.02, bite: 1.12 } },
  { id: 50, name: "Halfway Hero",      target: 172, ai: { skill: 0.68, errX: 12, errP: 0.08, hook: 0.25 }, arena: { oil: 1.00, bite: 1.14 } },
  { id: 51, name: "League Pressure",   target: 172, ai: { skill: 0.69, errX: 12, errP: 0.08, hook: 0.25 }, arena: { oil: 1.04, bite: 1.10 } },
  { id: 52, name: "Ten Pin Test",      target: 174, ai: { skill: 0.70, errX: 11, errP: 0.08, hook: 0.26 }, arena: { oil: 1.00, bite: 1.14 } },
  { id: 53, name: "Kingpin Row",       target: 176, ai: { skill: 0.71, errX: 11, errP: 0.08, hook: 0.26 }, arena: { oil: 1.06, bite: 1.08 } },
  { id: 54, name: "Dry Heat",          target: 176, ai: { skill: 0.72, errX: 11, errP: 0.08, hook: 0.26 }, arena: { oil: 0.90, bite: 1.20 } },
  { id: 55, name: "League Final",      target: 178, ai: { skill: 0.73, errX: 11, errP: 0.08, hook: 0.26 }, arena: { oil: 1.00, bite: 1.14 } },
  { id: 56, name: "Pro Trial",         target: 180, ai: { skill: 0.74, errX: 10, errP: 0.07, hook: 0.27 }, arena: { oil: 1.02, bite: 1.14 } },
  { id: 57, name: "Pro Approach",      target: 182, ai: { skill: 0.75, errX: 10, errP: 0.07, hook: 0.27 }, arena: { oil: 1.04, bite: 1.12 } },
  { id: 58, name: "Oil Wall",          target: 182, ai: { skill: 0.76, errX: 10, errP: 0.07, hook: 0.27 }, arena: { oil: 1.16, bite: 0.96 } },
  { id: 59, name: "Sharp Hook",        target: 184, ai: { skill: 0.76, errX: 10, errP: 0.07, hook: 0.28 }, arena: { oil: 0.96, bite: 1.20 } },
  { id: 60, name: "Pro Circuit",       target: 185, ai: { skill: 0.77, errX: 9,  errP: 0.07, hook: 0.28 }, arena: { oil: 1.00, bite: 1.16 } },
  { id: 61, name: "Arena Lights",      target: 186, ai: { skill: 0.78, errX: 9,  errP: 0.07, hook: 0.28 }, arena: { oil: 1.02, bite: 1.16 } },
  { id: 62, name: "Crowd Noise",       target: 188, ai: { skill: 0.78, errX: 9,  errP: 0.07, hook: 0.28 }, arena: { oil: 1.06, bite: 1.10 } },
  { id: 63, name: "Precision Line",    target: 188, ai: { skill: 0.79, errX: 9,  errP: 0.06, hook: 0.29 }, arena: { oil: 1.00, bite: 1.18 } },
  { id: 64, name: "Power House",       target: 190, ai: { skill: 0.79, errX: 9,  errP: 0.06, hook: 0.29 }, arena: { oil: 0.94, bite: 1.22 } },
  { id: 65, name: "Pro Duel",          target: 192, ai: { skill: 0.80, errX: 8,  errP: 0.06, hook: 0.29 }, arena: { oil: 1.00, bite: 1.18 } },
  { id: 66, name: "Slick Track",       target: 192, ai: { skill: 0.80, errX: 8,  errP: 0.06, hook: 0.30 }, arena: { oil: 1.14, bite: 1.00 } },
  { id: 67, name: "Late Break",        target: 194, ai: { skill: 0.81, errX: 8,  errP: 0.06, hook: 0.30 }, arena: { oil: 1.08, bite: 1.12 } },
  { id: 68, name: "Full Rack",         target: 195, ai: { skill: 0.81, errX: 8,  errP: 0.06, hook: 0.30 }, arena: { oil: 1.00, bite: 1.18 } },
  { id: 69, name: "Pin Storm",         target: 196, ai: { skill: 0.82, errX: 8,  errP: 0.06, hook: 0.30 }, arena: { oil: 0.98, bite: 1.20 } },
  { id: 70, name: "Pro Final",         target: 198, ai: { skill: 0.82, errX: 7,  errP: 0.06, hook: 0.30 }, arena: { oil: 1.02, bite: 1.18 } },
  { id: 71, name: "Master Class",      target: 200, ai: { skill: 0.83, errX: 7,  errP: 0.05, hook: 0.31 }, arena: { oil: 1.00, bite: 1.20 } },
  { id: 72, name: "Iron Nerves",       target: 200, ai: { skill: 0.83, errX: 7,  errP: 0.05, hook: 0.31 }, arena: { oil: 1.06, bite: 1.14 } },
  { id: 73, name: "Tough Oil",         target: 202, ai: { skill: 0.84, errX: 7,  errP: 0.05, hook: 0.31 }, arena: { oil: 1.18, bite: 0.98 } },
  { id: 74, name: "Dry Thunder",       target: 204, ai: { skill: 0.84, errX: 7,  errP: 0.05, hook: 0.32 }, arena: { oil: 0.90, bite: 1.24 } },
  { id: 75, name: "Master Duel",       target: 205, ai: { skill: 0.85, errX: 7,  errP: 0.05, hook: 0.32 }, arena: { oil: 1.00, bite: 1.20 } },
  { id: 76, name: "Frame by Frame",    target: 206, ai: { skill: 0.85, errX: 6,  errP: 0.05, hook: 0.32 }, arena: { oil: 1.04, bite: 1.16 } },
  { id: 77, name: "No Mercy",          target: 208, ai: { skill: 0.86, errX: 6,  errP: 0.05, hook: 0.32 }, arena: { oil: 1.02, bite: 1.20 } },
  { id: 78, name: "Pinpoint",          target: 210, ai: { skill: 0.86, errX: 6,  errP: 0.05, hook: 0.33 }, arena: { oil: 1.00, bite: 1.22 } },
  { id: 79, name: "Crank Shot",        target: 210, ai: { skill: 0.87, errX: 6,  errP: 0.04, hook: 0.33 }, arena: { oil: 0.96, bite: 1.24 } },
  { id: 80, name: "Master Final",      target: 212, ai: { skill: 0.87, errX: 6,  errP: 0.04, hook: 0.33 }, arena: { oil: 1.00, bite: 1.22 } },
  { id: 81, name: "Champion Gate",     target: 214, ai: { skill: 0.88, errX: 6,  errP: 0.04, hook: 0.33 }, arena: { oil: 1.04, bite: 1.18 } },
  { id: 82, name: "Arena Pro",         target: 215, ai: { skill: 0.88, errX: 5,  errP: 0.04, hook: 0.34 }, arena: { oil: 1.02, bite: 1.20 } },
  { id: 83, name: "Cold Oil",          target: 216, ai: { skill: 0.89, errX: 5,  errP: 0.04, hook: 0.34 }, arena: { oil: 1.18, bite: 1.00 } },
  { id: 84, name: "Hot Lanes",         target: 218, ai: { skill: 0.89, errX: 5,  errP: 0.04, hook: 0.34 }, arena: { oil: 0.92, bite: 1.24 } },
  { id: 85, name: "Champion Duel",     target: 220, ai: { skill: 0.90, errX: 5,  errP: 0.04, hook: 0.34 }, arena: { oil: 1.00, bite: 1.22 } },
  { id: 86, name: "Grand Series",      target: 222, ai: { skill: 0.90, errX: 5,  errP: 0.04, hook: 0.35 }, arena: { oil: 1.06, bite: 1.18 } },
  { id: 87, name: "Pressure Cooker",   target: 224, ai: { skill: 0.91, errX: 5,  errP: 0.04, hook: 0.35 }, arena: { oil: 1.00, bite: 1.24 } },
  { id: 88, name: "Elite Oil",         target: 225, ai: { skill: 0.91, errX: 4,  errP: 0.03, hook: 0.35 }, arena: { oil: 1.14, bite: 1.06 } },
  { id: 89, name: "Elite Dry",         target: 226, ai: { skill: 0.92, errX: 4,  errP: 0.03, hook: 0.35 }, arena: { oil: 0.92, bite: 1.26 } },
  { id: 90, name: "Champion Run",      target: 228, ai: { skill: 0.92, errX: 4,  errP: 0.03, hook: 0.36 }, arena: { oil: 1.00, bite: 1.24 } },
  { id: 91, name: "Clutch Spare",      target: 230, ai: { skill: 0.92, errX: 4,  errP: 0.03, hook: 0.36 }, arena: { oil: 1.04, bite: 1.20 } },
  { id: 92, name: "Strike Storm",      target: 232, ai: { skill: 0.93, errX: 4,  errP: 0.03, hook: 0.36 }, arena: { oil: 0.98, bite: 1.26 } },
  { id: 93, name: "Golden Frame",      target: 234, ai: { skill: 0.93, errX: 4,  errP: 0.03, hook: 0.36 }, arena: { oil: 1.02, bite: 1.22 } },
  { id: 94, name: "Champion Final",    target: 236, ai: { skill: 0.94, errX: 3,  errP: 0.03, hook: 0.37 }, arena: { oil: 1.00, bite: 1.24 } },
  { id: 95, name: "Legend Entry",      target: 238, ai: { skill: 0.94, errX: 3,  errP: 0.03, hook: 0.37 }, arena: { oil: 1.06, bite: 1.18 } },
  { id: 96, name: "Legend Oil",        target: 240, ai: { skill: 0.95, errX: 3,  errP: 0.02, hook: 0.37 }, arena: { oil: 1.16, bite: 1.04 } },
  { id: 97, name: "Legend Dry",        target: 242, ai: { skill: 0.95, errX: 3,  errP: 0.02, hook: 0.38 }, arena: { oil: 0.90, bite: 1.28 } },
  { id: 98, name: "Perfect Pace",      target: 245, ai: { skill: 0.96, errX: 3,  errP: 0.02, hook: 0.38 }, arena: { oil: 1.00, bite: 1.26 } },
  { id: 99, name: "Almost Perfect",    target: 250, ai: { skill: 0.97, errX: 2,  errP: 0.02, hook: 0.38 }, arena: { oil: 1.02, bite: 1.24 } },
  { id: 100,name: "Perfect Game",      target: 260, ai: { skill: 0.98, errX: 2,  errP: 0.02, hook: 0.40 }, arena: { oil: 1.00, bite: 1.28 } },
];

function getLevelDef(n) {
  const num = Math.max(1, Math.floor(Number(n) || 1));
  if (num <= LEVELS.length) return LEVELS[num - 1];
  return generateLevel(num);
}

function generateLevel(n) {
  // Endless 101+: deterministic generator from level number (same input => same challenge).
  const k = Math.max(1, n - 100);
  const seed = ((n * 1103515245 + 12345) >>> 0);
  const rnd = lcg(seed);
  const wave = Math.floor((k - 1) / 10);
  const target = Math.min(285, 180 + Math.floor(k * 1.1) + Math.floor(rnd() * 18) + wave * 2);
  const skill = clamp(0.55 + k * 0.0025 + rnd() * 0.08, 0.55, 0.99);
  const errX = clamp(18 - k * 0.04 + rnd() * 4, 2, 20);
  const errP = clamp(0.12 - k * 0.0004 + rnd() * 0.02, 0.015, 0.14);
  const hook = clamp(0.18 + (k % 7) * 0.015 + rnd() * 0.05, 0.18, 0.45);
  const oil = clamp(0.88 + rnd() * 0.32, 0.88, 1.22);
  const bite = clamp(0.96 + rnd() * 0.34, 0.96, 1.32);
  const names = ["Endless League", "Endless Oil", "Endless Dry", "Endless Duel", "Endless Pro", "Endless Master"];
  return {
    id: n,
    name: `${names[k % names.length]} ${n}`,
    target,
    ai: { skill, errX, errP, hook },
    arena: { oil, bite },
    endless: true,
  };
}

function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      const level = Math.max(1, Math.floor(Number(d.level) || 1));
      const unlocked = Math.max(1, Math.floor(Number(d.unlocked) || level));
      const bestLevel = Math.max(0, Math.floor(Number(d.bestLevel) || 0));
      const bestScore = Math.max(0, Math.floor(Number(d.bestScore) || 0));
      return { v: 1, level, unlocked: Math.max(level, unlocked), bestLevel, bestScore };
    }
  } catch (e) { }
  // Versioned reset: wipe legacy keys so old random/progress does not leak in.
  try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch (e) { }
  return { v: 1, level: 1, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

function saveCampaign(c) {
  try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(c)); } catch (e) { }
}

/* classic ten-pin scoring; cum stays null until bonuses are known */
function scoreGame(rolls) {
    const frames = [];
    let total = 0, i = 0;
    for (let f = 0; f < 9; f++) {
        const a = rolls[i], b = rolls[i + 1];
        if (a === 10) {
            const b1 = rolls[i + 1], b2 = rolls[i + 2], known = b1 !== undefined && b2 !== undefined;
            if (known) total += 10 + b1 + b2;
            frames.push({ rolls: [10], cum: known ? total : null }); i += 1;
        } else if (a !== undefined && b !== undefined && a + b === 10) {
            const b2 = rolls[i + 2], known = b2 !== undefined;
            if (known) total += 10 + b2;
            frames.push({ rolls: [a, b], cum: known ? total : null }); i += 2;
        } else if (a !== undefined && b !== undefined) {
            total += a + b; frames.push({ rolls: [a, b], cum: total }); i += 2;
        } else {
            frames.push({ rolls: a !== undefined ? [a] : [], cum: null }); i += 2;
        }
    }
    const t = rolls.slice(i);
    const complete = (t.length === 2 && t[0] + t[1] < 10) || t.length === 3;
    if (complete) total += t.reduce((s, v) => s + v, 0);
    frames.push({ rolls: t, cum: complete ? total : null, tenth: true });
    return { frames, total, complete };
}

function currentFrameRolls(rolls, frame) {
    let i = 0;
    for (let f = 0; f < Math.min(frame, 9); f++) i += rolls[i] === 10 ? 1 : 2;
    return rolls.slice(i);
}
const tenthAllowed = (fr) =>
    fr[0] === 10 || (fr.length >= 2 && fr[0] + fr[1] === 10) ? 3 : 2;

/* Per-roll marks with rack-awareness (works for the tenth frame too):
   X on a full rack, / when the rest of the rack is cleaned up. */
function frameMarks(fr) {
    const out = []; let fresh = true, prev = 0;
    for (const r of fr.rolls) {
        if (fresh && r === 10) { out.push({ t: "X", c: "x" }); fresh = true; }
        else if (!fresh && prev + r === 10) { out.push({ t: "/", c: "sp" }); fresh = true; }
        else { out.push({ t: r === 0 ? "–" : String(r), c: r === 0 ? "miss" : "num" }); fresh = false; }
        prev = r;
    }
    return out;
}

/* A split: head pin down, two or more pins left that are not adjacent. */
function isSplit(remaining) {
    if (remaining.includes(0) || remaining.length < 2) return false;
    const seen = new Set([remaining[0]]), queue = [remaining[0]];
    while (queue.length) {
        const i = queue.pop();
        for (const j of remaining) {
            if (seen.has(j)) continue;
            const dx = PIN_POS[i].x - PIN_POS[j].x, dz = PIN_POS[i].z - PIN_POS[j].z;
            if (dx * dx + dz * dz <= 34 * 34) { seen.add(j); queue.push(j); }
        }
    }
    return seen.size < remaining.length;
}


/* ================= mount ================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"bowling"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);

    let state = null, destroyed = false;
    let animId = null, animRaf = null, meterRaf = null, animCtx = null;
    let aimX = 0, hookVal = 0, charging = false, chargeT0 = 0, powerVal = 0;
    let lastTurnKey = "", lastScoreKey = "", helpOpen = true, cheatsOpen = false, paused = false;
    let frozen = false, freezeAt = 0, clockShift = 0, perfShift = 0;
    let steerVal = 0, bannerShown = -1, joyActive = false;
    let fxRaf = null, fxLast = 0, shake = 0, rackFx = null, lastRackSig = "";
    const fx = [];
    const offs = [];
    const REDUCED = !!(globalThis.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const cheats = { guide: false, pocket: false, power: false, strike: false, weak: false };
    const CHEAT_ROWS = [
        ["guide", "Guide line (real prediction)"], ["pocket", "Pocket lock"], ["power", "Full power"],
        ["strike", "Auto strike"], ["weak", "Weak bot"],
    ];

    // Campaign (offline only). Room mode stays a normal free-play match.
    const campaignMode = !online;
    const campaign = loadCampaign();
    let levelNum = campaign.level || 1;
    let levelDef = getLevelDef(levelNum);
    let lastResult = null; // { win, target, score, levelNum }
    function currentLevelDef() { return levelDef; }
    function setLevel(n) {
        levelNum = Math.max(1, Math.floor(Number(n) || 1));
        levelDef = getLevelDef(levelNum);
        campaign.level = levelNum;
        if (campaign.unlocked < levelNum) campaign.unlocked = levelNum;
        saveCampaign(campaign);
        lastResult = null;
    }

    const dateNow = () => Date.now() - clockShift;
    const perfNow = () => performance.now() - perfShift;

    /* ---------- DOM (UI kit) ---------- */
    const ui = createGameShell(root, {
        prefix: "bw",
        category: context.category || META.category,
        hud: {
            keys: { best: "bestChip" },
            labels: {
                help: "Help", cheats: "Cheats", pause: "Pause", restart: "Restart", exit: "Exit game",
            },
            values: { round: "L1", score: "0", bestChip: "L1", time: "10F" },
        },
        info: [
            { raw: '<span class="gui-chip">LEVEL <b data-hud="level">1</b></span>' },
            { raw: '<span class="gui-chip">TARGET <b data-hud="target">60</b></span>' },
            { raw: '<span class="gui-chip">FRAME <b data-hud="frame">1/10</b></span>' },
            { raw: '<span class="gui-chip">TURN <b data-hud="turn" aria-live="polite">Ready</b></span>' },
            { raw: '<span class="gui-chip">YOU <b data-hud="p0">0</b></span>' },
            { raw: '<span class="gui-chip"><span data-hud="rivalLabel">BOT</span> <b data-hud="p1">0</b></span>' },
            {
                raw: '<span class="gui-chip bw-deck" title="Pins standing" aria-label="Pins standing">'
                    + '<span class="bw-deckrow"><i data-pin="6"></i><i data-pin="7"></i><i data-pin="8"></i><i data-pin="9"></i></span>'
                    + '<span class="bw-deckrow"><i data-pin="3"></i><i data-pin="4"></i><i data-pin="5"></i></span>'
                    + '<span class="bw-deckrow"><i data-pin="1"></i><i data-pin="2"></i></span>'
                    + '<span class="bw-deckrow"><i data-pin="0"></i></span></span>'
            },
            {
                raw: '<button type="button" class="bw-sound" data-act="mute" aria-label="Toggle sound" aria-pressed="false">'
                    + iconSVG("volume1", { size: 12, className: "on" })
                    + iconSVG("volumeX", { size: 12, className: "off" })
                    + '<span>SND</span></button>'
            },
        ],
        controls: [
            { icon: "arrowLeft", attrs: ' data-act="left" aria-label="Aim left"' },
            { icon: "rotateCcw", attrs: ' data-hook="-1" aria-label="Hook left"' },
            { icon: "arrowUp", attrs: ' data-hook="0" aria-label="Straight"' },
            { icon: "rotateCw", attrs: ' data-hook="1" aria-label="Hook right"' },
            { icon: "arrowRight", attrs: ' data-act="right" aria-label="Aim right"' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                mk("div", { class: "bw-score", "data-score": "" }, board);
                const stage = mk("div", { class: "bw-stage", "data-stage": "" }, board);
                mk("canvas", { class: "bw-canvas", "data-canvas": "", "aria-label": "Bowling lane" }, stage);
                mk("div", { class: "bw-banner", "data-banner": "", hidden: "", role: "status", "aria-live": "polite" }, stage);
                return {};
            },
        },
        pad: {
            build(padEl, { mk }) {
                const joy = mk("div", { class: "bw-joy", "data-joy": "", "aria-label": "Steer ball" }, padEl);
                mk("div", { class: "bw-joyknob", "data-joyknob": "" }, joy);
                mk("span", { class: "bw-joylabel", text: "STEER" }, padEl);
            },
        },
        overlays: {
            over: {
                title: '<span data-ov-title></span>',
                body: '<p data-ov-score></p><p class="gui-sub" data-ov-level></p>',
                footHTML: '<div class="gui-foot"><span class="gui-note" data-ov-note>10 frames completed</span><button class="gui-btn" type="button" data-exit>Exit</button><button class="gui-btn" type="button" data-act="rematch">Replay</button><button class="gui-btn gui-primary" type="button" data-act="next-level" hidden>Next level</button></div>',
            },
            pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
            cheat: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "ov-close",
                toggles: CHEAT_ROWS.map(([k, label]) => ({ key: "cheat", value: k, label })),
            },
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    {
                        title: "Desktop", items: [
                            "Move the mouse over the lane to aim, hold and release to set power. The bright band on the meter is the sweet spot.",
                            '<span class="gui-kbd">←</span> <span class="gui-kbd">→</span> aim · <span class="gui-kbd">A</span> <span class="gui-kbd">S</span> <span class="gui-kbd">D</span> hook left / straight / right.',
                            'While the ball rolls, move the mouse left / right to steer it (or use <span class="gui-kbd">←</span> <span class="gui-kbd">→</span>).',
                            '<span class="gui-kbd">Space</span> hold &amp; release to bowl · <span class="gui-kbd">Enter</span> play again.',
                        ]
                    },
                    {
                        title: "Mobile", items: [
                            "Drag on the lane to aim, then hold &amp; release BOWL to charge.",
                            "After the ball is released, drag the joystick to steer it.",
                        ]
                    },
                    {
                        title: "Rules", items: [
                            "Ten frames; two rolls per frame (three in the tenth with a strike or spare).",
                            "Strike = 10 + the next two rolls; spare = 10 + the next roll.",
                            "The hook bites harder on the dry back end of the lane — aim wide and let it curve into the pocket.",
                            "Your best game is saved locally. Cheats are available offline only.",
                            '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">M</span> sound · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart.',
                        ]
                    },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
        },
    });
    if (globalThis.matchMedia && (matchMedia("(pointer: coarse)").matches || matchMedia("(max-width: 720px)").matches))
        ui.app.classList.add("touch");

    /* BOWL action row: power meter + button + hint */
    const bowlWrap = document.createElement("div");
    bowlWrap.className = "gui-actions bw-actions";
    bowlWrap.innerHTML =
        '<div class="bw-power" data-meter><div class="bw-power-top"><span>POWER</span><span data-mpct>—</span></div>'
        + '<div class="bw-power-track"><i class="bw-power-sweet"></i><i class="bw-power-fill" data-mfill></i></div></div>'
        + '<button type="button" class="gui-btn gui-primary bw-bowl" data-act="bowl"><span class="gui-btn-label">BOWL</span></button>'
        + '<span class="bw-hint">HOLD &amp; RELEASE</span>';
    root.querySelector(".game-app").append(bowlWrap);

    const $ = (s) => root.querySelector(s);
    const setHud = (key, val) => {
        const node = root.querySelector('[data-hud="' + key + '"]');
        if (node && node.textContent !== String(val)) node.textContent = String(val);
    };
    const stageEl = $('[data-stage]'), canvasEl = $('[data-canvas]');
    const scoreEl = $('[data-score]'), bannerEl = $('[data-banner]');
    const meterEl = $('[data-meter]'), mfill = $('[data-mfill]'), mpct = $('[data-mpct]');
    const bowlBtn = $('[data-act="bowl"]'), bowlLabel = bowlBtn.querySelector(".gui-btn-label");
    const joyEl = $('[data-joy]'), knobEl = $('[data-joyknob]');
    const soundBtn = $('[data-act="mute"]');
    const ctx = canvasEl.getContext("2d");
    const ov = {
        over: $('[data-ov="over"]'), pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'), help: $('[data-ov="help"]'),
    };
    const ovTitle = $('[data-ov-title]'), ovScore = $('[data-ov-score]'), ovLevel = $('[data-ov-level]'), ovNote = $('[data-ov-note]');
    const nextLevelBtn = $('[data-act="next-level"]');
    const hud = {
        frame: $('[data-hud="frame"]'), turn: $('[data-hud="turn"]'),
        p0: $('[data-hud="p0"]'), p1: $('[data-hud="p1"]'),
        best: $('[data-hud="bestChip"]'), bestChip: $('[data-chip="bestChip"]'),
        rival: $('[data-hud="rivalLabel"]'),
        level: $('[data-hud="level"]'), target: $('[data-hud="target"]'),
    };
    const deckDots = [...root.querySelectorAll("[data-pin]")];
    const cheatBtns = [...root.querySelectorAll('[data-cheat]')];
    const hookBtns = [...root.querySelectorAll('[data-hook]')];
    const navBtns = [...root.querySelectorAll('.gui-controls [data-act]')];

    /* ---------- tiny synth (no assets, M to mute) ---------- */
    let AC = null, master = null, noiseBuf = null, rollSnd = null, muted = false;
    try { muted = localStorage.getItem("bowlingMuted") === "1"; } catch (e) { }
    function ensureAudio() {
        if (AC || destroyed) return;
        try {
            const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
            if (!Ctor) return;
            AC = new Ctor();
            master = AC.createGain(); master.gain.value = muted ? 0 : .5;
            master.connect(AC.destination);
            noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
            const d = noiseBuf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        } catch (e) { AC = null; }
    }
    function blip(freq, dur, type, vol, delay = 0, glide = 0) {
        if (!AC || muted) return;
        try {
            const t0 = AC.currentTime + delay;
            const o = AC.createOscillator(), g = AC.createGain();
            o.type = type; o.frequency.setValueAtTime(freq, t0);
            if (glide) o.frequency.exponentialRampToValueAtTime(glide, t0 + dur);
            g.gain.setValueAtTime(vol, t0);
            g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
            o.connect(g); g.connect(master);
            o.start(t0); o.stop(t0 + dur + .02);
        } catch (e) { }
    }
    function noiseBurst(dur, freq, vol, q = 1, delay = 0) {
        if (!AC || muted || !noiseBuf) return;
        try {
            const t0 = AC.currentTime + delay;
            const s = AC.createBufferSource(); s.buffer = noiseBuf;
            const f = AC.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
            const g = AC.createGain();
            g.gain.setValueAtTime(vol, t0);
            g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
            s.connect(f); f.connect(g); g.connect(master);
            s.start(t0); s.stop(t0 + dur + .02);
        } catch (e) { }
    }
    const sfx = {
        hit: (i) => { noiseBurst(.07, 1700, .22 * i, 1.2); blip(170, .12, "sine", .3 * i, 0, 60); },
        crash: (n) => { noiseBurst(.16, 950, Math.min(.5, .16 + n * .05), .8); noiseBurst(.08, 2400, .12, 2, .05); },
        strike: () => { blip(523, .16, "triangle", .2); blip(659, .16, "triangle", .2, .08); blip(784, .22, "triangle", .22, .16); noiseBurst(.25, 3200, .06, 1, .16); },
        spare: () => { blip(440, .14, "triangle", .18); blip(660, .2, "triangle", .2, .09); },
        gutter: () => blip(150, .3, "sine", .2, 0, 65),
        click: () => blip(900, .04, "square", .05),
    };
    function rollStart() {
        if (!AC || muted || rollSnd) return;
        try {
            const s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
            const f = AC.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 220;
            const g = AC.createGain(); g.gain.value = 0;
            s.connect(f); f.connect(g); g.connect(master); s.start();
            rollSnd = { s, f, g };
        } catch (e) { }
    }
    function rollUpdate(speed, gutter) {
        if (!rollSnd || !AC) return;
        try {
            const v = muted ? 0 : clamp(speed / 800, 0, 1) * (gutter ? .1 : .2);
            rollSnd.g.gain.setTargetAtTime(v, AC.currentTime, .06);
            rollSnd.f.frequency.setTargetAtTime(160 + speed * .35, AC.currentTime, .08);
        } catch (e) { }
    }
    function rollStop() {
        if (!rollSnd) return;
        const r = rollSnd; rollSnd = null;
        try {
            r.g.gain.setTargetAtTime(0, AC.currentTime, .05);
            setTimeout(() => { try { r.s.stop(); } catch (e) { } }, 250);
        } catch (e) { }
    }
    function setMuted(m) {
        muted = m;
        try { localStorage.setItem("bowlingMuted", m ? "1" : "0"); } catch (e) { }
        if (master && AC) try { master.gain.setTargetAtTime(m ? 0 : .5, AC.currentTime, .03); } catch (e) { }
        if (soundBtn) {
            soundBtn.classList.toggle("muted", m);
            soundBtn.setAttribute("aria-pressed", String(m));
        }
    }
    setMuted(muted);
    const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } };
    const wake = () => { ensureAudio(); if (AC && AC.state === "suspended" && !frozen) AC.resume().catch(() => { }); };

    /* ---------- freeze-aware timers ---------- */
    const timerIds = { ai: null, advance: null, banner: null };
    const timerJobs = { ai: null, advance: null, banner: null };
    function setTimer(key, delay, fn) {
        if (timerIds[key]) clearTimeout(timerIds[key]);
        timerJobs[key] = { due: dateNow() + delay, left: delay, fn };
        timerIds[key] = frozen ? null : setTimeout(() => runTimer(key), delay);
    }
    function runTimer(key) {
        timerIds[key] = null;
        const job = timerJobs[key]; timerJobs[key] = null;
        if (job && !frozen) job.fn();
    }
    function clearTimer(key) {
        if (timerIds[key]) clearTimeout(timerIds[key]);
        timerIds[key] = null; timerJobs[key] = null;
    }
    function suspendClocks() {
        for (const key of Object.keys(timerIds)) {
            if (timerIds[key] != null) {
                clearTimeout(timerIds[key]); timerIds[key] = null;
                if (timerJobs[key]) timerJobs[key].left = Math.max(0, timerJobs[key].due - dateNow());
            }
        }
        if (meterRaf) cancelAnimationFrame(meterRaf);
        meterRaf = null;
        if (animRaf) cancelAnimationFrame(animRaf);
        animRaf = null;
        if (fxRaf) cancelAnimationFrame(fxRaf);
        fxRaf = null;
        if (charging) { charging = false; mfill.style.width = "0"; mpct.textContent = "—"; bowlBtn.classList.remove("charging"); bowlLabel.textContent = "BOWL"; }
        if (AC) AC.suspend().catch(() => { });
    }
    function resumeClocks() {
        for (const key of Object.keys(timerIds)) {
            if (timerIds[key] == null && timerJobs[key])
                timerIds[key] = setTimeout(() => runTimer(key), timerJobs[key].left);
        }
        if (animCtx && !animRaf) {
            animCtx.last = performance.now();
            animRaf = requestAnimationFrame(animFrame);
        }
        if (AC) AC.resume().catch(() => { });
        startFxLoop();
        if (!destroyed && state) maybeAI();
    }
    function updateFreeze() {
        const want = paused || helpOpen || cheatsOpen;
        if (want === frozen) return;
        if (want) {
            frozen = true; freezeAt = Date.now(); suspendClocks();
        } else {
            const away = Date.now() - freezeAt;
            clockShift += away; perfShift += away;
            frozen = false; resumeClocks();
        }
    }

    /* ---------- 3D perspective renderer ---------- */
    let W = 1, H = 1, dpr = 1, camFollow = 0;
    let cam = { cx: 0, horizon: 0, f: 1, camY: 130, camZ: -180 };
    function fitCanvas() {
        const r = stageEl.getBoundingClientRect();
        dpr = Math.min(2, globalThis.devicePixelRatio || 1);
        W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
        canvasEl.width = Math.round(W * dpr); canvasEl.height = Math.round(H * dpr);
        cam = { cx: W / 2, horizon: Math.max(48, H * .16), f: H * 1.02, camY: 130, camZ: -180 };
    }
    const project = (x, z, h = 0) => {
        const s = cam.f / (z - cam.camZ);
        return { x: cam.cx + x * s, y: cam.horizon + (cam.camY - h) * s, s };
    };
    function quad(a, b, c, d, fill) {
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath();
        ctx.fillStyle = fill; ctx.fill();
    }
    function line3(x1, z1, x2, z2, color, width = 1) {
        const a = project(x1, z1), b = project(x2, z2);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    }
    const SEAT = ["#8b93ff", "#ff8fa3"], SEAT_DARK = ["#312e81", "#881337"];
    const seatColor = (s) => SEAT[s === 1 ? 1 : 0];
    const mySeat = () => (!state ? 0 : online ? (room.isHost ? state.seats.host : state.seats.guest) : 0);
    const authority = () => !online || room.isHost;
    const canAct = () => !!state && !frozen && state.phase === "aim" && !state.pending && state.turn === mySeat();
    const canSteer = () => !!state && !frozen && state.phase === "rolling" && !!state.pending
        && state.pending.by === mySeat() && !!animCtx && !animCtx.sim.done;

    const PIN_PROFILE = [
        [0.00, 4.3], [0.06, 5.2], [0.16, 6.5], [0.30, 7.0], [0.44, 6.4],
        [0.56, 4.9], [0.66, 3.5], [0.72, 3.2], [0.80, 3.5], [0.90, 3.9],
        [0.96, 3.2], [1.00, 1.5],
    ];
    function pinRadius(t) {
        const P = PIN_PROFILE;
        if (t <= 0) return P[0][1];
        for (let i = 1; i < P.length; i++) {
            if (t <= P[i][0]) {
                const t0 = P[i - 1][0], r0 = P[i - 1][1], t1 = P[i][0], r1 = P[i][1];
                const u = (t - t0) / (t1 - t0);
                return r0 + (r1 - r0) * (u * u * (3 - 2 * u));
            }
        }
        return P[P.length - 1][1];
    }
    function drawPin(q, alpha = 1, lift = 0) {
        if (!q.active) return;
        ctx.save();
        ctx.globalAlpha = alpha;

        const lying = !!q.down;
        const tilt = q.tilt || 1;
        const ax = lying ? (q.tx || 0) : 0;            /* arah rebah di bidang lintasan */
        const az = lying ? (q.tz || .2) : 0;
        const len = PIN_H * (lying ? tilt : 1);
        const h0 = lying ? PIN_R * .8 : lift;          /* tinggi garis tengah pin */
        const h1 = lying ? PIN_R * .8 : PIN_H + lift;
        const wob = lying ? 0 : (q.wob || 0) * Math.sin(performance.now() * .02 + (q.ph || 0)) * 5;

        /* bayangan: bulat saat berdiri, memanjang mengikuti arah saat rebah */
        const g0 = project(q.x, q.z, 0);
        if (lying) {
            const gm = project(q.x + ax * len * .5, q.z + az * len * .5, 0);
            const ge = project(q.x + ax * len, q.z + az * len, 0);
            ctx.beginPath();
            ctx.ellipse(gm.x, gm.y,
                Math.max(2, Math.hypot(ge.x - g0.x, ge.y - g0.y) * .5 + 3 * g0.s),
                Math.max(1, 3 * g0.s), Math.atan2(ge.y - g0.y, ge.x - g0.x), 0, Math.PI * 2);
            ctx.fillStyle = "rgba(0,0,0,.26)"; ctx.fill();
        } else {
            ctx.beginPath();
            ctx.ellipse(g0.x, g0.y, Math.max(1, 6.6 * g0.s), Math.max(1, 2.4 * g0.s), 0, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fill();
        }

        /* sumbu pin di layar + arah tegak lurusnya (untuk lebar siluet) */
        const b = project(q.x, q.z, h0);
        const e = project(q.x + wob + ax * len, q.z + az * len, h1);
        let dxs = e.x - b.x, dys = e.y - b.y;
        const dl = Math.hypot(dxs, dys) || 1; dxs /= dl; dys /= dl;
        const nx = -dys, ny = dxs;

        const cpt = (t) => project(q.x + wob * t + ax * len * t, q.z + az * len * t, h0 + (h1 - h0) * t);
        const N = PIN_PROFILE.length;
        const L = [], R = [], C = [];
        for (let i = 0; i < N; i++) {
            const t = PIN_PROFILE[i][0];
            const c = cpt(t);
            const w = Math.max(.7, PIN_PROFILE[i][1] * c.s);
            C.push(c);
            L.push({ x: c.x + nx * w, y: c.y + ny * w });
            R.push({ x: c.x - nx * w, y: c.y - ny * w });
        }

        /* siluet: sisi kiri naik -> mahkota membulat -> sisi kanan turun -> tutup base */
        ctx.beginPath();
        ctx.moveTo(L[0].x, L[0].y);
        for (let i = 1; i < N - 1; i++)
            ctx.quadraticCurveTo(L[i].x, L[i].y, (L[i].x + L[i + 1].x) / 2, (L[i].y + L[i + 1].y) / 2);
        ctx.lineTo(L[N - 1].x, L[N - 1].y);
        ctx.quadraticCurveTo(C[N - 1].x + dxs * 2.6 * C[N - 1].s, C[N - 1].y + dys * 2.6 * C[N - 1].s,
            R[N - 1].x, R[N - 1].y);
        for (let i = N - 2; i > 0; i--)
            ctx.quadraticCurveTo(R[i].x, R[i].y, (R[i].x + R[i - 1].x) / 2, (R[i].y + R[i - 1].y) / 2);
        ctx.lineTo(R[0].x, R[0].y);
        if (lying) ctx.quadraticCurveTo(b.x - dxs * 3.4 * b.s, b.y - dys * 3.4 * b.s, L[0].x, L[0].y);
        else ctx.quadraticCurveTo(b.x, b.y + 2.2 * b.s, L[0].x, L[0].y);
        ctx.closePath();

        /* shading melintang: terang di sepertiga kiri, gelap di tepi kanan */
        const cB = C[3], wB = PIN_PROFILE[3][1] * cB.s;
        const grad = ctx.createLinearGradient(cB.x - nx * wB, cB.y - ny * wB, cB.x + nx * wB, cB.y + ny * wB);
        grad.addColorStop(0, "#9d968a"); grad.addColorStop(.35, "#faf7f0"); grad.addColorStop(1, "#cfc8ba");
        ctx.fillStyle = grad; ctx.fill();

        /* dua stripe merah di leher, mengikuti lengkungan siluet */
        ctx.fillStyle = "#d84848";
        for (const [t0, t1] of [[.65, .70], [.75, .80]]) {
            const a0 = cpt(t0), a1 = cpt(t1);
            const w0 = Math.max(.6, pinRadius(t0) * a0.s), w1 = Math.max(.6, pinRadius(t1) * a1.s);
            ctx.beginPath();
            ctx.moveTo(a0.x + nx * w0, a0.y + ny * w0);
            ctx.lineTo(a1.x + nx * w1, a1.y + ny * w1);
            ctx.lineTo(a1.x - nx * w1, a1.y - ny * w1);
            ctx.lineTo(a0.x - nx * w0, a0.y - ny * w0);
            ctx.closePath(); ctx.fill();
        }
        ctx.restore();
    }

    function drawBall(x, z, r, seat, gutter) {
        const h = gutter ? -4 : r;
        const ground = project(x, z, 0), c = project(x, z, h), rad = Math.max(2, r * c.s);
        ctx.beginPath();
        ctx.ellipse(ground.x, ground.y, rad * .95, rad * .36, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,.34)"; ctx.fill();
        const g = ctx.createRadialGradient(c.x - rad * .35, c.y - rad * .4, rad * .1, c.x, c.y, rad);
        g.addColorStop(0, "#eef0ff"); g.addColorStop(.35, seatColor(seat)); g.addColorStop(1, SEAT_DARK[seat === 1 ? 1 : 0]);
        ctx.beginPath(); ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
        ctx.fillStyle = g; ctx.fill();
        ctx.fillStyle = "rgba(15,23,42,.55)";
        for (const [dx, dy] of [[-.28, -.3], [.05, -.42], [.28, -.12]]) {
            ctx.beginPath();
            ctx.arc(c.x + dx * rad, c.y + dy * rad, Math.max(.8, rad * .09), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    /* Accurate guide: run a ghost copy of the real sim (cached). */
    let guideCache = { key: "", path: null };
    function predictPath(power) {
        if (!state) return null;
        const standing = state.standing[state.turn];
        const pb = Math.round(power * 20) / 20;   /* 5% buckets keep the cache warm */
        const arena = (campaignMode && levelDef && levelDef.arena) ? levelDef.arena : null;
        const key = `${aimX.toFixed(1)}|${hookVal}|${pb}|${standing.join(",")}|${arena ? arena.oil + ":" + arena.bite : "d"}`;
        if (guideCache.key === key) return guideCache.path;
        const sim = createSim({ x0: aimX, hook: hookVal, power: pb, seed: 4242, steerEvents: [] }, standing, false, arena);
        const pts = [{ x: sim.ball.x, z: 0 }];
        let hit = false, gutter = false;
        for (let i = 0; i < 620 && !sim.done; i++) {
            sim.step();
            if (i % 4 === 0) pts.push({ x: sim.ball.x, z: sim.ball.z });
            if (sim.impact > 0) { hit = true; break; }
            if (sim.ball.gutter) { gutter = true; }
            if (!sim.ball.active) break;
        }
        pts.push({ x: sim.ball.x, z: sim.ball.z });
        guideCache = { key, path: { pts, hit, gutter } };
        return guideCache.path;
    }

    function drawGuide(ball) {
        const path = predictPath(charging ? powerVal : .85);
        if (!path) return;
        ctx.beginPath();
        const first = project(path.pts[0].x, path.pts[0].z);
        ctx.moveTo(first.x, first.y);
        for (const pt of path.pts) { const p = project(pt.x, pt.z); ctx.lineTo(p.x, p.y); }
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = "rgba(139,147,255,.6)"; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.setLineDash([]);
        const end = path.pts[path.pts.length - 1], e = project(end.x, end.z);
        ctx.beginPath();
        if (path.hit) {
            ctx.arc(e.x, e.y, Math.max(3, 5 * e.s), 0, Math.PI * 2);
            ctx.strokeStyle = "rgba(139,147,255,.9)"; ctx.lineWidth = 1.5; ctx.stroke();
        } else if (path.gutter) {
            const r = Math.max(3, 4 * e.s);
            ctx.moveTo(e.x - r, e.y - r); ctx.lineTo(e.x + r, e.y + r);
            ctx.moveTo(e.x + r, e.y - r); ctx.lineTo(e.x - r, e.y + r);
            ctx.strokeStyle = "rgba(155,152,166,.8)"; ctx.lineWidth = 1.5; ctx.stroke();
        }
    }

    function drawAimHint(ball) {
        const a = project(ball.x, 4), b = project(ball.x, 78);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = "rgba(242,239,233,.22)"; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(b.x, b.y - 4); ctx.lineTo(b.x - 3.5, b.y + 3); ctx.lineTo(b.x + 3.5, b.y + 3);
        ctx.closePath(); ctx.fillStyle = "rgba(242,239,233,.3)"; ctx.fill();
    }

    function drawFx() {
        for (const p of fx) {
            ctx.save();
            ctx.globalAlpha = clamp(p.life / .4, 0, 1) * .9;
            ctx.translate(p.x, p.y); ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.6);
            ctx.restore();
        }
    }
    function stepFx(dt) {
        shake *= Math.exp(-7 * dt);
        for (let i = fx.length - 1; i >= 0; i--) {
            const p = fx[i];
            p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
            p.rot += p.vr * dt; p.life -= dt;
            if (p.life <= 0) fx.splice(i, 1);
        }
    }
    function spawnConfetti(n, seat) {
        if (REDUCED) return;
        const o = project(0, HEAD_Z + 10, 26);
        const colors = [seatColor(seat), "#f2efe9", seatColor(seat), "#9b98a6"];
        for (let i = 0; i < n && fx.length < 80; i++) {
            fx.push({
                x: o.x + (Math.random() - .5) * 40, y: o.y + (Math.random() - .5) * 12,
                vx: (Math.random() - .5) * 280, vy: -130 - Math.random() * 230,
                life: .6 + Math.random() * .5, size: 2 + Math.random() * 3,
                color: colors[(Math.random() * colors.length) | 0],
                rot: Math.random() * 6.3, vr: (Math.random() - .5) * 10,
            });
        }
        startFxLoop();
    }
    const rackActive = () => rackFx && perfNow() - rackFx.t0 < 560;
    function startFxLoop() {
        if (fxRaf || animCtx || frozen || destroyed) return;
        if (!fx.length && shake <= .2 && !rackActive()) return;
        fxLast = performance.now();
        fxRaf = requestAnimationFrame(fxFrame);
    }
    function fxFrame(now) {
        fxRaf = null;
        if (destroyed || frozen || animCtx) return;
        const dt = Math.min(.05, (now - fxLast) / 1000); fxLast = now;
        stepFx(dt); repaint();
        if (fx.length || shake > .2 || rackActive()) fxRaf = requestAnimationFrame(fxFrame);
    }

    function renderScene(pins, ball, showGuide) {
        if (!W || !H) return;
        /* gentle camera dolly while the ball travels (visual only) */
        const target = (animCtx && state && state.phase === "rolling") ? clamp(animCtx.sim.ball.z / 480, 0, 1) : 0;
        camFollow += (target - camFollow) * .12;
        cam.camZ = -180 + camFollow * 44;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (shake > .2 && !REDUCED) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
        ctx.clearRect(-8, -8, W + 16, H + 16);
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#121116"); bg.addColorStop(1, "#191820");
        ctx.fillStyle = bg; ctx.fillRect(-8, -8, W + 16, H + 16);

        /* pit + surround */
        quad(project(-LANE_HALF - 28, -20), project(LANE_HALF + 28, -20),
            project(LANE_HALF + 28, 520), project(-LANE_HALF - 28, 520), "#0b0a0e");
        /* approach */
        quad(project(-LANE_HALF, -20), project(LANE_HALF, -20),
            project(LANE_HALF, 0), project(-LANE_HALF, 0), "#b3a284");
        /* lane: warm maple, oiled sheen toward the pins */
        const nL = project(-LANE_HALF, 0), nR = project(LANE_HALF, 0);
        const fR = project(LANE_HALF, 510), fL = project(-LANE_HALF, 510);
        const lane = ctx.createLinearGradient(0, fL.y, 0, nL.y);
        lane.addColorStop(0, "#cdbb98"); lane.addColorStop(.55, "#dccbaa"); lane.addColorStop(1, "#e6d9bd");
        quad(nL, nR, fR, fL, lane);
        for (let x = -80; x <= 80; x += 20) line3(x, 0, x, 505, "rgba(96,74,44,.10)", 1);
        /* pin deck tint + spots */
        quad(project(-LANE_HALF, 330), project(LANE_HALF, 330),
            project(LANE_HALF, 505), project(-LANE_HALF, 505), "rgba(255,252,244,.10)");
        for (const pp of PIN_POS) {
            const s = project(pp.x, pp.z);
            ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(1, 2.4 * s.s), 0, Math.PI * 2);
            ctx.fillStyle = "rgba(96,74,44,.16)"; ctx.fill();
        }
        /* gutters */
        quad(project(-LANE_HALF - 18, 0), project(-LANE_HALF, 0),
            project(-LANE_HALF, 505), project(-LANE_HALF - 18, 505), "#141318");
        quad(project(LANE_HALF, 0), project(LANE_HALF + 18, 0),
            project(LANE_HALF + 18, 505), project(LANE_HALF, 505), "#141318");
        /* range-finder arrows (7, in a V) + approach dots */
        for (let k = -3; k <= 3; k++) {
            const x = k * 20, z = 128 + (3 - Math.abs(k)) * 14;
            const p = project(x, z), s = Math.max(1.6, p.s);
            ctx.beginPath(); ctx.moveTo(p.x, p.y + 5 * s); ctx.lineTo(p.x - 3.6 * s, p.y - 4 * s);
            ctx.lineTo(p.x + 3.6 * s, p.y - 4 * s); ctx.closePath();
            ctx.fillStyle = "rgba(96,74,44,.34)"; ctx.fill();
        }
        for (let k = -3; k <= 3; k++) {
            const p = project(k * 20, 46);
            ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, 1.7 * p.s), 0, Math.PI * 2);
            ctx.fillStyle = "rgba(96,74,44,.28)"; ctx.fill();
        }
        /* foul line — glows while charging */
        line3(-LANE_HALF, 0, LANE_HALF, 0, charging ? `rgba(139,147,255,${.35 + powerVal * .5})` : "rgba(242,239,233,.35)", charging ? 2 : 1.5);

        if (state && state.phase === "aim" && state.turn === mySeat()) {
            if (showGuide) drawGuide(ball); else drawAimHint(ball);
        }

        /* motion trail */
        if (animCtx && animCtx.trail.length > 1) {
            const tr = animCtx.trail, col = seatColor(animCtx.p.by);
            for (let i = 0; i < tr.length; i++) {
                const p = project(tr[i].x, tr[i].z, BALL_R * .6);
                ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, 2.4 * p.s), 0, Math.PI * 2);
                ctx.globalAlpha = (i / tr.length) * .3;
                ctx.fillStyle = col; ctx.fill();
            }
            ctx.globalAlpha = 1;
        }

        /* pin sweep after the roll resolves */
        let sweepP = 0;
        if (animCtx && state && state.pending && state.pending.knocked != null) {
            const t0 = Math.max(animCtx.doneAt || 0, animCtx.knockedAt || 0);
            sweepP = clamp((perfNow() - t0 - 140) / SWEEP_MS, 0, 1);
        }
        const sorted = [...pins].sort((a, b) => b.z - a.z);
        for (const q of sorted)
            drawPin(q, (q.down ? 1 - sweepP : 1) * (q.alpha == null ? 1 : q.alpha), q.lift || 0);
        if (sweepP > 0 && sweepP < 1) {
            const z = 505 - sweepP * 190;
            quad(project(-LANE_HALF - 18, z), project(LANE_HALF + 18, z),
                project(LANE_HALF + 18, z + 13), project(-LANE_HALF - 18, z + 13), "#0d0c10");
            line3(-LANE_HALF - 18, z, LANE_HALF + 18, z, "rgba(242,239,233,.22)", 1);
        }

        if (ball) drawBall(ball.x, ball.z, ball.r || BALL_R, state ? state.turn : 0, ball.gutter);

        /* steer indicator */
        if (state && state.phase === "rolling") {
            const tw = Math.min(150, W * .34), cx0 = W / 2, by = H - 14;
            ctx.fillStyle = "rgba(242,239,233,.16)"; ctx.fillRect(cx0 - tw / 2, by, tw, 2);
            ctx.fillStyle = "rgba(242,239,233,.35)"; ctx.fillRect(cx0 - .5, by - 3, 1, 8);
            ctx.beginPath(); ctx.arc(cx0 + steerVal * tw / 2, by + 1, 3.4, 0, Math.PI * 2);
            ctx.fillStyle = seatColor(state.turn); ctx.fill();
        }

        drawFx();

        /* soft vignette */
        const v = ctx.createRadialGradient(W / 2, H * .42, Math.min(W, H) * .35, W / 2, H * .5, Math.max(W, H) * .78);
        v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.32)");
        ctx.fillStyle = v; ctx.fillRect(-8, -8, W + 16, H + 16);
    }

    function staticPins() {
        const standing = state ? state.standing[state.turn] : allPins();
        const now = perfNow();
        return standing.map((i) => {
            let lift = 0, alpha = 1;
            if (rackActive()) {
                const e = clamp((now - rackFx.t0) / 420 - PIN_ROW[i] * .06, 0, 1);
                const ease = 1 - Math.pow(1 - e, 3);
                lift = (1 - ease) * 30; alpha = .25 + ease * .75;
            }
            return { i, x: PIN_POS[i].x, z: PIN_POS[i].z, active: true, down: false, tilt: 0, wob: 0, lift, alpha };
        });
    }
    function repaint() {
        if (animCtx) return;
        const pins = staticPins();
        const mine = !!state && state.turn === mySeat() && state.phase === "aim";
        const ball = state && state.phase === "over" ? null
            : { x: mine ? aimX : 0, z: 0, r: BALL_R, hook: hookVal, gutter: false };
        renderScene(pins, ball, cheats.guide && mine);
    }

    const onResize = () => { fitCanvas(); repaint(); };
    fitCanvas();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    ro?.observe(stageEl);
    window.addEventListener("resize", onResize);

    /* ---------- scoreboard ---------- */
    function renderScore() {
        if (!state) return;
        const key = JSON.stringify([state.rolls, state.frame, state.turn, state.phase, state.names]);
        if (key === lastScoreKey) return;
        lastScoreKey = key;
        const me = mySeat();
        let h = '<div class="bw-grid"><div class="bw-row"><div class="bw-hcell" style="text-align:left;padding-left:10px">PLAYER</div>';
        for (let f = 0; f < 10; f++) h += `<div class="bw-hcell">${f + 1}</div>`;
        h += '<div class="bw-hcell">TOT</div></div>';
        for (let s = 0; s < 2; s++) {
            const sc = scoreGame(state.rolls[s]);
            h += `<div class="bw-row"><div class="bw-name"><i class="bw-dot" style="--c:${SEAT[s]}"></i>${esc(state.names[s])}${s === me ? '<span class="bw-you">YOU</span>' : ""}</div>`;
            sc.frames.forEach((fr, f) => {
                const cur = state.phase !== "over" && f === state.frame && s === state.turn;
                const boxes = frameMarks(fr).map((m) => `<span class="bw-rb ${m.c}">${m.t}</span>`).join("");
                h += `<div class="bw-f${cur ? " cur" : ""}"><div class="bw-fr-rolls">${boxes}</div><div class="bw-fr-cum">${fr.cum === null ? "" : fr.cum}</div></div>`;
            });
            h += `<div class="bw-total">${sc.total}</div></div>`;
        }
        h += "</div>";
        scoreEl.innerHTML = h;
    }

    function updateDeck() {
        if (!state) return;
        const standing = state.pending ? state.pending.standing : state.standing[state.turn];
        const downSet = new Set();
        if (animCtx && state.pending && animCtx.p.id === state.pending.id)
            for (const q of animCtx.sim.pins) if (q.down) downSet.add(q.i);
        for (const el of deckDots) {
            const i = Number(el.dataset.pin);
            el.classList.toggle("down", !standing.includes(i) || downSet.has(i));
        }
    }

    function syncOverlays() {
        if (!state) return;
        ov.over.hidden = state.phase !== "over" || frozen;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) { cbtn.classList.toggle("on", Object.values(cheats).some(Boolean)); cbtn.hidden = online; }
        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pbtn.disabled = (online && !room.isHost) || state.phase === "over";
        }
        const rbtn = root.querySelector("[data-restart]");
        if (rbtn) rbtn.disabled = online && !room.isHost;
        cheatBtns.forEach((b) => {
            const on = !!cheats[b.dataset.cheat];
            b.classList.toggle("on", on);
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }

    function renderStatus() {
        if (!state) return;
        const me = mySeat();
        const def = campaignMode ? levelDef : null;
        if (state.phase === "over") hud.turn.textContent = "Game over";
        else if (state.pending) hud.turn.textContent = `${state.names[state.pending.by]} rolls…`;
        else if (state.turn === me) hud.turn.textContent = "Your turn";
        else hud.turn.textContent = `${state.names[state.turn]} to bowl`;
        hud.frame.textContent = `${state.frame + 1}/10`;
        hud.p0.textContent = scoreGame(state.rolls[0]).total;
        hud.p1.textContent = scoreGame(state.rolls[1]).total;
        hud.rival.textContent = online ? "P2" : "BOT";
        if (hud.level) hud.level.textContent = campaignMode ? String(levelNum) : "—";
        if (hud.target) hud.target.textContent = campaignMode ? String(def.target) : "—";
        setHud("round", campaignMode ? `L${levelNum}` : hud.frame.textContent);
        setHud("score", String(hud.p0.textContent));
        setHud("time", Math.max(0, 10 - state.frame) + "F");
        const dis = !canAct();
        bowlBtn.disabled = dis;
        if (!charging) bowlLabel.textContent =
            state.phase === "rolling" ? (state.pending && state.pending.by === me ? "ROLLING" : "WAIT")
                : state.phase === "over" ? "DONE" : dis ? "WAIT" : "BOWL";
        navBtns.forEach((b) => (b.disabled = dis));
        hookBtns.forEach((b) => {
            b.disabled = dis;
            b.classList.toggle("on", Number(b.dataset.hook) === hookVal);
        });
        joyEl.classList.toggle("live", canSteer());
        updateDeck();
        if (state.phase === "over") {
            const a = scoreGame(state.rolls[0]).total, b = scoreGame(state.rolls[1]).total;
            const matchWin = a === b ? -1 : a > b ? 0 : 1;
            const my = scoreGame(state.rolls[me]).frames.flatMap((fr) => frameMarks(fr));
            const nx = my.filter((m) => m.c === "x").length, ns = my.filter((m) => m.c === "sp").length;
            const myScore = me === 0 ? a : b;
            let win = matchWin === me;
            let title = win ? "You win" : (matchWin === -1 ? "Draw" : `${state.names[matchWin]} wins`);
            if (campaignMode) {
                win = myScore >= def.target;
                title = win ? `Level ${levelNum} cleared!` : `Level ${levelNum} failed`;
                if (win) {
                    campaign.bestLevel = Math.max(campaign.bestLevel || 0, levelNum);
                    campaign.bestScore = Math.max(campaign.bestScore || 0, myScore);
                    campaign.unlocked = Math.max(campaign.unlocked || 1, levelNum + 1);
                    saveCampaign(campaign);
                } else {
                    campaign.bestScore = Math.max(campaign.bestScore || 0, myScore);
                    saveCampaign(campaign);
                }
                lastResult = { win, target: def.target, score: myScore, levelNum };
                if (ovLevel) ovLevel.textContent = `Target ${def.target} • Your score ${myScore} • ${def.name}${def.endless ? " (Endless)" : ""}`;
                if (ovNote) ovNote.textContent = win ? "Challenge cleared" : "Reach target score to clear";
                if (nextLevelBtn) { nextLevelBtn.hidden = !win; nextLevelBtn.disabled = !win; }
            } else {
                if (ovLevel) ovLevel.textContent = "";
                if (ovNote) ovNote.textContent = "10 frames completed";
                if (nextLevelBtn) { nextLevelBtn.hidden = true; nextLevelBtn.disabled = true; }
            }
            ovTitle.textContent = title;
            ovScore.innerHTML = `${esc(state.names[0])} <b>${a}</b> — <b>${b}</b> ${esc(state.names[1])}`
                + `<span class="bw-ovstats">YOU · ${nx} STRIKE${nx === 1 ? "" : "S"} · ${ns} SPARE${ns === 1 ? "" : "S"}${campaignMode ? ` · TARGET ${def.target}` : ""}</span>`;
        } else {
            if (nextLevelBtn) { nextLevelBtn.hidden = !campaignMode; nextLevelBtn.disabled = true; }
        }
        if (campaignMode) {
            if (hud.best) hud.best.textContent = `L${Math.max(campaign.unlocked || 1, 1)}`;
            if (hud.bestChip) hud.bestChip.hidden = false;
            setHud("bestChip", `L${Math.max(campaign.unlocked || 1, 1)}`);
        } else if (!online) {
            let best = 0;
            try { best = Number(localStorage.getItem(META.bestKey)) || 0; } catch (e) { }
            if (hud.best) hud.best.textContent = best ? String(best) : "—";
            if (hud.bestChip) hud.bestChip.hidden = false;
        } else if (hud.bestChip) hud.bestChip.hidden = true;
    }

    function refreshUI() { renderStatus(); syncOverlays(); }

    /* ---------- banners & celebrations ---------- */
    function banner(word, sub = "", tone = "", dur = 900) {
        setTimer("banner", dur, () => { bannerEl.hidden = true; });
        bannerEl.className = `bw-banner${tone ? " tone-" + tone : ""}`;
        bannerEl.innerHTML = `<div class="bw-banner-word">${esc(word)}</div>`
            + (sub ? `<div class="bw-banner-sub">${esc(sub)}</div>` : "");
        bannerEl.hidden = false;
        bannerEl.style.animation = "none";
        void bannerEl.offsetWidth;
        bannerEl.style.animation = "";
        bannerEl.style.animationDuration = dur + "ms";
    }
    function showRollBanner(p) {
        if (!p.knocked || bannerShown === p.id || !state) return;
        bannerShown = p.id;
        const n = p.knocked.length, full = p.standing.length === 10;
        if (n === 10 && full) {
            const rolls = state.rolls[p.by];
            let streak = 1;
            for (let i = rolls.length - 1; i >= 0 && rolls[i] === 10; i--) streak++;
            const word = streak >= 4 ? `${streak} IN A ROW` : streak === 3 ? "TURKEY" : streak === 2 ? "DOUBLE" : "STRIKE";
            banner(word, "+10 + next two rolls", "strike", 1400);
            spawnConfetti(26, p.by); shake = REDUCED ? 0 : 6;
            sfx.strike(); buzz([40, 60, 40]);
        } else if (n === p.standing.length && n > 0) {
            banner("SPARE", "clean pickup", "spare", 1150);
            spawnConfetti(14, p.by); shake = REDUCED ? 0 : 3;
            sfx.spare(); buzz(30);
        } else if (n === 0) {
            banner(p.gutter ? "GUTTER" : "MISS", p.gutter ? "into the channel" : "no count", "", 900);
        } else {
            const remaining = p.standing.filter((i) => !p.knocked.includes(i));
            const firstBall = currentFrameRolls(state.rolls[p.by], state.frame).length === 0;
            if (firstBall && isSplit(remaining)) banner("SPLIT", "tough leave", "warn", 1150);
            else banner(`${n} PIN${n > 1 ? "S" : ""}`, "down", "", 800);
        }
    }

    /* ---------- roll animation ---------- */
    function stopAnim() {
        if (animRaf) cancelAnimationFrame(animRaf);
        animRaf = null; animCtx = null;
        rollStop();
    }
    function animFrame(now) {
        const c = animCtx;
        if (!c || destroyed || animId !== c.p.id || frozen) { animRaf = null; return; }
        const dt = Math.min(.1, (now - c.last) / 1000);
        c.acc += dt; c.last = now;
        while (c.acc >= DT && !c.sim.done) {
            c.sim.step(); c.acc -= DT;
            if (c.sim.steps % 2 === 0 && c.sim.ball.active) {
                c.trail.push({ x: c.sim.ball.x, z: c.sim.ball.z });
                if (c.trail.length > 22) c.trail.shift();
            }
        }
        /* observation-only feedback (never feeds back into the sim) */
        if (c.sim.impact > c.seenImpact) {
            sfx.hit(clamp((c.sim.impact - c.seenImpact) / 650, .25, 1));
            c.seenImpact = c.sim.impact; buzz(12);
        }
        if (c.sim.downCount > c.seenDown) {
            sfx.crash(c.sim.downCount - c.seenDown);
            c.seenDown = c.sim.downCount; updateDeck();
        }
        if (c.sim.ball.gutter && !c.seenGutter) { c.seenGutter = true; sfx.gutter(); }
        rollUpdate(Math.hypot(c.sim.ball.vx, c.sim.ball.vz), c.sim.ball.gutter);
        stepFx(dt);
        renderScene(c.sim.pins, c.sim.ball, false);
        if (c.sim.done && !c.doneAt) {
            c.doneAt = perfNow(); rollStop();
            if (authority() && !c.reported) {
                c.reported = true;
                finishRoll(c.p, c.sim, c.sim.time);
            }
        }
        /* keep rendering after done for the sweep / confetti, until advance */
        animRaf = requestAnimationFrame(animFrame);
    }
    function startRollAnim(p) {
        stopAnim();
        animId = p.id;
        const arena = (campaignMode && levelDef && levelDef.arena) ? levelDef.arena : null;
        animCtx = {
            p, sim: createSim(p, p.standing, p.cheat, arena), acc: 0, last: performance.now(),
            reported: false, trail: [], seenImpact: 0, seenDown: 0, seenGutter: false,
            doneAt: 0, knockedAt: 0,
        };
        rollStart();
        animRaf = frozen ? null : requestAnimationFrame(animFrame);
    }
    function finishRoll(p, sim, dur) {
        if (!state || state.pending?.id !== p.id || destroyed) return;
        p.knocked = sim.knocked(); p.gutter = !!sim.ball.gutter; p.dur = dur;
        if (animCtx) animCtx.knockedAt = perfNow();
        publish();
        showRollBanner(p);
        setTimer("advance", ADVANCE_MS, advance);
    }

    /* ---------- steering ---------- */
    function pushSteer(v) {
        const p = state?.pending;
        if (!p || !animCtx || animCtx.p.id !== p.id || animCtx.sim.done) return;
        v = clamp(Number(v) || 0, -1, 1);
        steerVal = v;
        const last = p.steerEvents[p.steerEvents.length - 1];
        if (last && Math.abs(last.v - v) < .07) return;
        p.steerEvents.push({ step: animCtx.sim.steps, v });
        if (authority()) { animCtx.sim.setEvents(p.steerEvents); publish(); }
        else room.sendAction({ type: "steer", id: p.id, v }).catch(console.warn);
    }
    function onSteerMove(e) {
        if (!canSteer() || e.pointerType === "touch") return;
        const r = stageEl.getBoundingClientRect();
        pushSteer(((e.clientX - r.left) / r.width * 2 - 1) * .85);
    }
    const onJoyDown = (e) => {
        if (!canSteer()) return;
        e.preventDefault(); joyEl.setPointerCapture?.(e.pointerId);
        joyActive = true; onJoyMove(e);
    };
    function onJoyMove(e) {
        if (!joyActive || !canSteer()) return;
        const r = joyEl.getBoundingClientRect();
        const v = clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2), -1, 1);
        knobEl.style.transform = `translate(${(v * 32).toFixed(1)}px,0)`;
        pushSteer(v);
    }
    const onJoyUp = () => {
        if (!joyActive) return;
        joyActive = false;
        if (knobEl) knobEl.style.transform = "";
        pushSteer(0);
    };

    /* ---------- state ---------- */
    function newGame(prevNames) {
        const hostSeat = Math.random() < .5 ? 0 : 1;
        const names = prevNames || (online
            ? (hostSeat === 0 ? [playerName, "Player 2"] : ["Player 2", playerName])
            : [playerName, "Bot"]);
        const first = Math.random() < .5 ? 0 : 1;
        return {
            v: 3, seq: 0, seats: { host: hostSeat, guest: 1 - hostSeat },
            names, first, turn: first, frame: 0, phase: "aim",
            rolls: [[], []], standing: [allPins(), allPins()], pending: null,
        };
    }

    function publish() {
        sync();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    function sync() {
        if (destroyed || !state) return;
        renderScore(); renderStatus();
        const key = `${state.seq}:${state.turn}:${state.frame}`;
        if (key !== lastTurnKey) {
            lastTurnKey = key;
            if (canAct()) { aimX = cheats.pocket ? 7 : 0; hookVal = 0; steerVal = 0; }
        }
        /* rack-drop animation when a fresh rack appears */
        const sig = state.standing.map((a) => a.length).join(",");
        if (sig !== lastRackSig) {
            const hadFewer = lastRackSig !== "";
            lastRackSig = sig;
            if (hadFewer && state.standing[state.turn].length === PINS && !state.pending)
                rackFx = { t0: perfNow() };
        }
        if (state.pending) {
            if (state.pending.id !== animId) {
                startRollAnim(state.pending);
            } else if (animCtx) {
                animCtx.p = state.pending;
                animCtx.sim.setEvents(state.pending.steerEvents || []);
            }
            if (state.pending.knocked != null) {
                if (animCtx && !animCtx.knockedAt) animCtx.knockedAt = perfNow();
                showRollBanner(state.pending);
                /* only the authority advances; guests receive the next state */
                if (authority() && !timerIds.advance && !timerJobs.advance)
                    setTimer("advance", ADVANCE_MS, advance);
            }
        } else if (animId !== null) {
            animId = null; stopAnim(); repaint(); startFxLoop();
        } else { repaint(); startFxLoop(); }
        joyEl.classList.toggle("live", canSteer());
        maybeAI();
        syncOverlays();
    }

    function applyAction(a, actor) {
        if (!state || destroyed || !a) return;
        if (a.type === "hello") {
            state.names[actor] = String(a.name || "Player").slice(0, 18);
            publish(); return;
        }
        if (a.type === "steer") {
            const p = state.pending;
            if (!p || a.id !== p.id || p.by !== actor || !animCtx || animCtx.p.id !== p.id) return;
            steerVal = clamp(Number(a.v) || 0, -1, 1);
            p.steerEvents.push({ step: animCtx.sim.steps, v: steerVal });
            if (authority()) { animCtx.sim.setEvents(p.steerEvents); publish(); }
            return;
        }
        if (a.type === "restart") {
            if (online && !room.isHost) return;
            clearTimers(); stopAnim(); animId = null; bannerShown = -1; lastScoreKey = ""; lastRackSig = "";
            const names = state.names;
            helpOpen = false; cheatsOpen = false; paused = false;
            updateFreeze();
            state = newGame(names);
            lastTurnKey = "";
            publish();
            const msg = campaignMode ? `L${levelNum}: ${levelDef.name}` : `${state.names[state.first]} first`;
            banner(msg, campaignMode ? `Target ${levelDef.target}` : "good luck", "", 1200);
            return;
        }
        if (a.type === "rematch") {
            if (state.phase !== "over") return;
            clearTimers(); stopAnim(); animId = null; bannerShown = -1; lastScoreKey = ""; lastRackSig = "";
            const names = state.names;
            state = newGame(names);
            publish();
            const msg = campaignMode ? `L${levelNum}: ${levelDef.name}` : `${state.names[state.first]} first`;
            banner(msg, campaignMode ? `Target ${levelDef.target}` : "good luck", "", 1200);
            return;
        }
        if (a.type === "roll") {
            if (state.phase !== "aim" || state.pending || actor !== state.turn) return;
            const p = {
                id: ++state.seq, by: actor,
                x0: clamp(Number(a.x0) || 0, -AIM_LIMIT, AIM_LIMIT),
                hook: [-1, 0, 1].includes(a.hook) ? a.hook : 0,
                power: clamp(Number(a.power) || 0, 0, 1),
                seed: (Number(a.seed) || 1) | 0,
                cheat: !online && !!a.cheat,
                standing: state.standing[actor].slice(),
                steerEvents: [], steer: 0, knocked: null, gutter: false, dur: null,
            };
            state.pending = p;
            state.phase = "rolling";
            publish();
        }
    }

    function advance() {
        if (!state || !state.pending || destroyed || state.pending.knocked == null) return;
        const p = state.pending, by = p.by;
        state.standing[by] = state.standing[by].filter((i) => !p.knocked.includes(i));
        state.rolls[by].push(p.knocked.length);
        const fr = currentFrameRolls(state.rolls[by], state.frame);
        const done = state.frame < 9
            ? fr[0] === 10 || fr.length >= 2
            : fr.length >= tenthAllowed(fr);
        if (done) {
            state.standing[by] = allPins();
            if (state.turn === state.first) { state.turn = 1 - state.first; state.phase = "aim"; }
            else {
                state.frame++;
                if (state.frame >= FRAMES) state.phase = "over";
                else { state.turn = state.first; state.phase = "aim"; }
            }
        } else {
            if (state.frame === 9 && state.standing[by].length === 0) state.standing[by] = allPins();
            state.phase = "aim";
        }
        state.pending = null;
        if (state.phase === "over" && !online && !campaignMode) {
            const mine = scoreGame(state.rolls[0]).total;
            try {
                const best = Number(localStorage.getItem(META.bestKey)) || 0;
                if (mine > best) localStorage.setItem(META.bestKey, String(mine));
            } catch (e) { }
        }
        if (state.phase === "over" && campaignMode) {
            const me = mySeat();
            const myScore = scoreGame(state.rolls[me]).total;
            const def = levelDef;
            const win = myScore >= def.target;
            campaign.bestScore = Math.max(campaign.bestScore || 0, myScore);
            if (win) {
                campaign.bestLevel = Math.max(campaign.bestLevel || 0, levelNum);
                campaign.unlocked = Math.max(campaign.unlocked || 1, levelNum + 1);
                campaign.level = levelNum; // keep current; next-level action advances
            }
            saveCampaign(campaign);
            lastResult = { win, target: def.target, score: myScore, levelNum };
        }
        publish();
    }

    function submitAction(a) {
        if (online && !room.isHost) { room.sendAction(a).catch(console.warn); return; }
        applyAction(a, mySeat());
    }

    /* ---------- bot (aims at the pocket, then hunts spares) ---------- */
    function botPlan() {
        const standing = state.standing[1];
        const weak = cheats.weak;
        const ai = (campaignMode && levelDef && levelDef.ai) ? levelDef.ai : { skill: 0.72, errX: 12, errP: 0.08, hook: 0.22 };
        const skill = weak ? Math.min(ai.skill, 0.18) : ai.skill;
        const errX = weak ? Math.max(ai.errX, 50) : ai.errX;
        const errP = weak ? Math.max(ai.errP, 0.25) : ai.errP;
        const hookChance = weak ? 0.05 : (ai.hook || 0.2);
        let x0, hook = 0, power;
        if (standing.length === PINS) {
            hook = Math.random() < hookChance ? (Math.random() < .5 ? -1 : 1) : 0;
            // Skill biases toward pocket; error scales with (1-skill).
            const pocket = 7 - hook * 18;
            const miss = (Math.random() - .5) * errX * (1.2 - skill * 0.6);
            x0 = pocket + miss;
            power = clamp(0.72 + (Math.random() - .5) * errP * 2 + (skill - 0.5) * 0.08, 0.18, 0.99);
        } else {
            const cx = standing.reduce((s, i) => s + PIN_POS[i].x, 0) / standing.length;
            x0 = cx * (0.86 + skill * 0.1) + (Math.random() - .5) * errX * (1.1 - skill * 0.5);
            power = clamp(0.66 + (Math.random() - .5) * errP * 2, 0.2, 0.99);
            hook = Math.random() < hookChance * 0.4 ? (cx < 0 ? -1 : 1) : 0;
        }
        // Small chance of intentional imperfection for low skill to keep early levels fair.
        if (Math.random() > skill && standing.length === PINS) {
            x0 += (Math.random() - .5) * 18;
            power = clamp(power - Math.random() * 0.12, 0.18, 0.99);
        }
        return {
            x0: clamp(x0, -AIM_LIMIT, AIM_LIMIT), hook, power,
            seed: (Math.random() * 0x7fffffff) | 0,
        };
    }
    function maybeAI() {
        clearTimer("ai");
        if (frozen || online || !state || state.phase !== "aim" || state.pending || state.turn !== 1) return;
        setTimer("ai", 950, () => {
            if (destroyed || frozen || !state || state.phase !== "aim" || state.turn !== 1) return;
            applyAction({ type: "roll", ...botPlan() }, 1);
        });
    }

    /* ---------- overlay controls ---------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        updateFreeze();
        refreshUI();
    }
    function setCheats(on) {
        if (online) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        updateFreeze();
        refreshUI();
    }
    function setPaused(on) {
        if (!state || state.phase === "over" || (online && !room.isHost)) return;
        paused = typeof on === "boolean" ? on : !paused;
        updateFreeze();
        refreshUI();
    }
    function restartGame() {
        if (online && !room.isHost) return;
        submitAction({ type: "restart" });
    }

    /* ---------- input ---------- */
    function worldXAtFoul(clientX) {
        const r = stageEl.getBoundingClientRect();
        return ((clientX - r.left) / r.width * W - cam.cx) / (cam.f / -cam.camZ);
    }
    function setAim(x) {
        if (!canAct() || charging) return;
        aimX = clamp(x, -AIM_LIMIT, AIM_LIMIT);
        repaint();
    }
    function startCharge() {
        if (!canAct() || charging) return;
        wake();
        charging = true; chargeT0 = perfNow();
        meterEl.classList.remove("sweet");
        bowlBtn.classList.add("charging");
        bowlLabel.textContent = "RELEASE";
        const tick = () => {
            if (!charging || destroyed) return;
            powerVal = 1 - Math.abs(1 - (((perfNow() - chargeT0) / 550) % 2));
            mfill.style.width = (powerVal * 100).toFixed(1) + "%";
            mpct.textContent = Math.round(powerVal * 100) + "%";
            repaint();
            meterRaf = requestAnimationFrame(tick);
        };
        meterRaf = requestAnimationFrame(tick);
    }
    function releaseCharge() {
        if (!charging) return;
        charging = false;
        if (meterRaf) cancelAnimationFrame(meterRaf);
        meterRaf = null;
        const held = perfNow() - chargeT0;
        let power = held < 150 ? .85 : powerVal;
        meterEl.classList.toggle("sweet", power >= .68 && power <= .92);
        mfill.style.width = "0"; mpct.textContent = "—";
        bowlBtn.classList.remove("charging");
        bowlLabel.textContent = "BOWL";
        if (!canAct()) return;
        if (cheats.power) power = 1;
        if (cheats.pocket) aimX = 7;
        sfx.click();
        submitAction({
            type: "roll", x0: aimX, hook: hookVal, power,
            seed: (Math.random() * 0x7fffffff) | 0, cheat: cheats.strike,
        });
    }

    const onLaneDown = (e) => {
        wake();
        if (!canAct()) return;
        e.preventDefault();
        setAim(worldXAtFoul(e.clientX));
        if (e.pointerType === "mouse") { stageEl.setPointerCapture?.(e.pointerId); startCharge(); }
        else stageEl.setPointerCapture?.(e.pointerId);
    };
    const onLaneMove = (e) => {
        if (e.pointerType === "mouse" && !charging) setAim(worldXAtFoul(e.clientX));
        else if (e.pointerType !== "mouse" && e.buttons) setAim(worldXAtFoul(e.clientX));
    };
    const onBowlDown = (e) => { e.preventDefault(); wake(); bowlBtn.setPointerCapture?.(e.pointerId); startCharge(); };
    const onUp = () => { releaseCharge(); onJoyUp(); };

    stageEl.addEventListener("pointerdown", onLaneDown);
    stageEl.addEventListener("pointermove", onLaneMove);
    bowlBtn.addEventListener("pointerdown", onBowlDown);
    joyEl.addEventListener("pointerdown", onJoyDown);
    joyEl.addEventListener("pointermove", onJoyMove);
    window.addEventListener("pointermove", onSteerMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    stageEl.addEventListener("contextmenu", (e) => e.preventDefault());

    const onKeyDown = (e) => {
        if (destroyed || !state) return;
        wake();
        const c = e.code;
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!helpOpen) setCheats(); e.preventDefault(); return; }
        if (c === "KeyM") { setMuted(!muted); e.preventDefault(); return; }
        if (c === "KeyP") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) setCheats(false);
            else setPaused();
            e.preventDefault(); return;
        }
        if (c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) setCheats(false);
            else if (paused) setPaused(false);
            e.preventDefault(); return;
        }
        if (frozen) return;
        if (c === "KeyR") { restartGame(); e.preventDefault(); return; }
        if (state.phase === "rolling" && canSteer() && (c === "ArrowLeft" || c === "ArrowRight")) {
            e.preventDefault(); pushSteer(clamp(steerVal + (c === "ArrowLeft" ? -.2 : .2), -1, 1)); return;
        }
        if (c === "ArrowLeft" || c === "ArrowRight") {
            e.preventDefault(); setAim(aimX + (c === "ArrowLeft" ? -5 : 5));
        } else if (c === "Space") {
            e.preventDefault();
            if (state.phase === "over") { submitAction({ type: "rematch" }); return; }
            if (!e.repeat) startCharge();
        } else if (c === "KeyA") { if (canAct()) { hookVal = -1; renderStatus(); repaint(); } }
        else if (c === "KeyS") { if (canAct()) { hookVal = 0; renderStatus(); repaint(); } }
        else if (c === "KeyD") { if (canAct()) { hookVal = 1; renderStatus(); repaint(); } }
        else if (c === "Enter" && state.phase === "over") submitAction({ type: "rematch" });
    };
    const onKeyUp = (e) => { if (e.code === "Space") releaseCharge(); };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);

    function handleClick(e) {
        const btn = e.target.closest?.("button");
        if (!btn) return;
        if (btn.dataset.act === "mute") { wake(); setMuted(!muted); return; }
        if (btn.hasAttribute("data-help")) { toggleHelp(); return; }
        if (btn.hasAttribute("data-help-close")) { toggleHelp(false); return; }
        if (btn.hasAttribute("data-exit")) { onExit(); return; }
        if (btn.hasAttribute("data-cheats")) { setCheats(); return; }
        if (btn.hasAttribute("data-ov-close")) { setCheats(false); return; }
        if (btn.hasAttribute("data-pause")) { setPaused(); return; }
        if (btn.hasAttribute("data-resume")) { setPaused(false); return; }
        if (btn.hasAttribute("data-restart")) { restartGame(); return; }
        if (btn.dataset.act === "rematch") { submitAction({ type: "rematch" }); return; }
        if (btn.dataset.act === "next-level") {
            if (!campaignMode) return;
            const next = (lastResult && lastResult.win) ? (levelNum + 1) : levelNum;
            setLevel(next);
            submitAction({ type: "restart" });
            return;
        }
        if (btn.dataset.cheat && !online) {
            const k = btn.dataset.cheat;
            cheats[k] = !cheats[k];
            btn.classList.toggle("on", cheats[k]);
            if (k === "pocket" && cheats.pocket && canAct()) setAim(7);
            guideCache.key = "";
            repaint(); syncOverlays();
            return;
        }
        if (frozen) return;
        if (!canAct()) return;
        if (btn.dataset.act === "left") setAim(aimX - 5);
        else if (btn.dataset.act === "right") setAim(aimX + 5);
        else if (btn.dataset.hook !== undefined) {
            hookVal = Number(btn.dataset.hook); renderStatus(); repaint();
        }
    }
    root.addEventListener("click", handleClick);

    function clearTimers() { for (const key of Object.keys(timerIds)) clearTimer(key); }

    /* ---------- boot ---------- */
    updateFreeze();
    if (online) {
        const offRoom = room.onRoom(() => { });
        if (typeof offRoom === "function") offs.push(offRoom);
        if (room.isHost) {
            state = newGame();
            publish();
            banner(`${state.names[state.first]} first`, "good luck", "", 1100);
            const offAction = room.onAction((a) => applyAction(a, state ? state.seats.guest : 1));
            if (typeof offAction === "function") offs.push(offAction);
        } else {
            const offState = room.onState((s) => { if (s && !destroyed) { state = s; sync(); } });
            if (typeof offState === "function") offs.push(offState);
            room.sendAction({ type: "hello", name: playerName }).catch(console.warn);
        }
    } else {
        state = newGame();
        sync();
        banner(`L${levelNum}: ${levelDef.name}`, `Target ${levelDef.target}`, "", 1300);
    }
    refreshUI();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"bowling"));
            destroyed = true;
            clearTimers(); stopAnim(); ro?.disconnect();
            if (meterRaf) cancelAnimationFrame(meterRaf);
            meterRaf = null;
            if (fxRaf) cancelAnimationFrame(fxRaf);
            fxRaf = null;
            charging = false;
            if (AC) { try { AC.close(); } catch (e) { } AC = null; }
            root.removeEventListener("click", handleClick);
            stageEl.removeEventListener("pointerdown", onLaneDown);
            stageEl.removeEventListener("pointermove", onLaneMove);
            bowlBtn.removeEventListener("pointerdown", onBowlDown);
            joyEl.removeEventListener("pointerdown", onJoyDown);
            joyEl.removeEventListener("pointermove", onJoyMove);
            window.removeEventListener("pointermove", onSteerMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
            window.removeEventListener("resize", onResize);
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            offs.forEach((off) => { try { off(); } catch (e) { } });
            ui.app.classList.remove("touch");
            root.replaceChildren();
        },
    };
}