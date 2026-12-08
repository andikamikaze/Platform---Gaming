import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- hexa-polis (.hx-app / .hx-panel) ---- */
.game-app.hx-app{color:var(--gui-ink);font:12px/1.45 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.game-app.hx-app > .hx-panel[data-board]{position:relative;flex:1 1 auto;min-height:min(56dvh,520px);aspect-ratio:auto;padding:0;border:1px solid var(--gui-line);border-radius:12px;overflow:hidden;background:var(--gui-surface-soft)}
.game-app.hx-app > .hx-panel[data-board]:has(.gui-board-top){padding-top:52px}
.game-app.hx-app > .hx-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;height:min(70dvh,620px);min-height:min(70dvh,620px)}
.game-app.hx-app > .hx-panel[data-board] > .gui-board-top{z-index:3}
.game-app.hx-app > .hx-panel[data-board] > .gui-ov{z-index:4}
.hx-main{display:grid;grid-template-columns:minmax(0,1fr) 268px;height:100%;min-height:0}
.hx-mapwrap{position:relative;display:grid;place-items:center;min-width:0;min-height:0;overflow:hidden}
.hx-mapwrap [data-el="map"]{display:block;width:100%;height:100%}
.hx-mapwrap [data-g="hexes"] [data-key]{cursor:pointer}
.hx-done{opacity:.45}
.hx-toast{position:absolute;left:50%;top:10px;z-index:2;transform:translateX(-50%);max-width:calc(100% - 20px);padding:6px 10px;border:1px solid var(--gui-line);border-radius:999px;background:color-mix(in srgb,var(--gui-surface) 92%,transparent);color:var(--gui-ink);box-shadow:var(--gui-shadow);font-size:11px;font-weight:700;text-align:center;pointer-events:none}
.hx-toast:empty{display:none}
.hx-side{min-width:0;min-height:0;overflow:auto;padding:12px;border-left:1px solid var(--gui-line);background:var(--gui-surface);color:var(--gui-ink);scrollbar-width:thin}
.hx-ptitle{margin:0 0 8px;color:var(--gui-ink);font:700 11px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;text-transform:uppercase}
.hx-ptitle + .hx-ptitle{margin-top:14px}
.hx-note{margin:0 0 8px;color:var(--gui-muted);font-size:11px;line-height:1.5}
.hx-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-bottom:10px}
.hx-stat{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface-soft)}
.hx-stat span{color:var(--gui-muted);font:600 9px/1 ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase}
.hx-stat b{color:var(--gui-ink);font-size:11px;font-variant-numeric:tabular-nums}
.hx-bar{height:6px;margin-bottom:8px;border-radius:3px;background:var(--gui-line);overflow:hidden}
.hx-bar i{display:block;height:100%}
.hx-train{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:12px}
.hx-brow{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}
.hx-brow b{display:block;font-size:11px}
.hx-brow small{display:block;color:var(--gui-muted);font-size:10px}
.game-app.hx-app button:not(.gui-btn){color:var(--gui-ink);background:var(--gui-surface);border:1px solid var(--gui-line);border-radius:8px;padding:7px 9px;font:inherit;cursor:pointer;touch-action:manipulation}
.game-app.hx-app button:not(.gui-btn):hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent)}
.game-app.hx-app button:not(.gui-btn):disabled{opacity:.45;cursor:not-allowed}
.hx-btn small{display:block;margin-top:2px;color:var(--gui-muted);font-size:9px}
.hx-legend{display:grid;gap:4px;margin:10px 0 12px;padding-top:10px;border-top:1px solid var(--gui-line)}
.hx-leg{display:flex;align-items:center;gap:7px;color:var(--gui-muted);font-size:10px}
.hx-leg i{flex:none;width:12px;height:12px;border:1px solid var(--gui-line);border-radius:3px}
.hx-dot{display:inline-block;flex:none;width:8px;height:8px;border-radius:50%}
.hx-factions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.hx-faction{display:flex;flex-direction:column;align-items:flex-start;gap:4px;width:100%;min-height:64px;text-align:left}
.hx-faction .nm{display:flex;align-items:center;gap:6px;font-weight:700}
.hx-faction small{color:var(--gui-muted);font-size:10px;line-height:1.4}
.game-app.hx-app .gui-pad.custom-pad{align-items:center;justify-content:space-between;gap:12px;margin-top:0;padding:10px 14px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface)}
.game-app.hx-app.touch .gui-pad.custom-pad{display:flex}
@media (pointer:coarse){.game-app.hx-app .gui-pad.custom-pad{display:flex}}
@media (max-width:640px){
  .game-app.hx-app > .hx-panel[data-board]:has(.gui-board-top){padding-top:84px}
  .hx-main{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) auto}
  .hx-side{border-left:0;border-top:1px solid var(--gui-line);max-height:38dvh}
  .hx-factions{grid-template-columns:1fr}
  .hx-toast{font-size:10px}
}
`;


/*
  Hexa Polis — minimalist hex civilization strategy.
  Inspired by Hexapolis: Civilization Wars.
  1. META.id must match the filename (hexa-polis.js).
  2. Pure rules live at the top (no DOM); rendering/input live in mount().
  3. Regenerate the manifest: node tools/build-games-manifest.mjs
*/

export const META = {
    id: "hexa-polis",
    name: "Hexa Polis",
    category: "strategy",
    catLabel: "Strategy",
    desc: "Explore a fogged hex realm, grow your cities and capture the enemy capital.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 4l15 8.7v17.4L24 38.8 9 30.1V12.7z"/><path d="M16 33V20h3v-4h3v4h2v-6h4v6h2v-4h3v4h2v13"/><path d="M13 33h24"/><path d="M21 33v-6h4v6"/></svg>',
    bg: ["#93c5fd", "#3b82f6"],
};

/* ================= pure rules (no DOM above mount) ================= */

const MAP_R = 5;                 /* 91 hexes */
const START_GOLD = 20;
const CITY_INCOME = 2;
const CAP_INCOME = 3;
const HEAL = 8;                  /* hp restored on a friendly city */
const WALL_MUL = 1.5;            /* defense multiplier inside walls */
const FOG_UNIT = 2;
const FOG_CITY = 3;
const BOT_CAP = 8;               /* max units a bot keeps */
const NEUTRAL = "n";

const UNITS = {
    warrior: { label: "Warrior", glyph: "W", atk: 5, def: 3, hp: 20, move: 2, range: 1, cost: 15 },
    archer: { label: "Archer", glyph: "A", atk: 4, def: 1, hp: 12, move: 2, range: 2, cost: 25 },
    rider: { label: "Rider", glyph: "R", atk: 6, def: 2, hp: 16, move: 3, range: 1, cost: 30 },
};

const FACTIONS = {
    imperia: { name: "Imperia", color: "#3b82f6", bonus: "+1 gold from every city." },
    crimson: { name: "Crimson Clan", color: "#ef4444", bonus: "+1 attack for all units." },
    sylvari: { name: "Sylvari", color: "#10b981", bonus: "Forests cost only 1 move." },
    nomad: { name: "Nomad Riders", color: "#f59e0b", bonus: "+1 movement for all units." },
};

const BUILDINGS = {
    farm: { label: "Farm", max: 3, base: 20, effect: "+1 gold per turn" },
    wall: { label: "Wall", max: 1, base: 25, effect: "+50% defense here" },
};

const KEY = (q, r) => q + "," + r;

function hexNeighbors(q, r) {
    return [[q + 1, r], [q + 1, r - 1], [q, r - 1], [q - 1, r], [q - 1, r + 1], [q, r + 1]];
}
function hexDist(a, b) {
    const dq = a[0] - b[0], dr = a[1] - b[1];
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}
function terrainMul(t) { return t === "f" ? 1.25 : t === "h" ? 1.4 : 1; }
function baseMoveCost(t) { return t === "f" ? 2 : (t === "w" || t === "m") ? Infinity : 1; }
function moveCostFor(state, owner, t) {
    if (t === "f" && owner !== NEUTRAL && state.players[owner] &&
        state.players[owner].faction === "sylvari") return 1;
    return baseMoveCost(t);
}
/* Polytopia-style punchy combat: fights end in 2-3 hits */
function dmg(atk, defEff) { return Math.max(1, Math.round((4.5 * atk * atk) / (atk + defEff))); }
function counterDmg(d) { return Math.max(1, Math.round(d / 2)); }
function atkOf(state, u) {
    return UNITS[u.kind].atk +
        (u.owner !== NEUTRAL && state.players[u.owner].faction === "crimson" ? 1 : 0);
}
function moveOf(state, u) {
    return UNITS[u.kind].move +
        (u.owner !== NEUTRAL && state.players[u.owner].faction === "nomad" ? 1 : 0);
}
function compass(q, r) {
    const x = Math.sqrt(3) * (q + r / 2), y = 1.5 * r;
    const a = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    return ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"][Math.round(a / 45) % 8];
}

/* ================= campaign: 100 handcrafted levels + 101+ endless ================= */
const CAMPAIGN_KEY = "hexaPolisCampaign_v1";
const LEGACY_PROGRESS_KEYS = ["hexaPolisCampaign", "hexa-polis-campaign", "hexaPolisBest", "hexa_polis_campaign"];

function loadCampaign() {
    try {
        const raw = localStorage.getItem(CAMPAIGN_KEY);
        if (raw) {
            const p = JSON.parse(raw);
            if (p && p.v === 1) {
                return {
                    v: 1,
                    unlocked: Math.max(1, Math.min(100000, p.unlocked | 0)),
                    last: Math.max(1, (p.last | 0) || 1),
                };
            }
        }
    } catch (_) {}
    /* reset old/foreign progress so random legacy state never leaks into campaign */
    try { LEGACY_PROGRESS_KEYS.forEach((k) => localStorage.removeItem(k)); } catch (_) {}
    return { v: 1, unlocked: 1, last: 1 };
}
function saveCampaign(prog) {
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ v: 1, unlocked: prog.unlocked, last: prog.last })); } catch (_) {}
}
function clearLegacyProgress() {
    try { LEGACY_PROGRESS_KEYS.forEach((k) => localStorage.removeItem(k)); } catch (_) {}
}

/* 100 handcrafted predefined levels (static). Strategy shape: map/setup, objective, AI params.
   Objective for all levels: capture the enemy capital. Par/pressure rises via economy, AI cap/aggression, and extra forces. */
const LEVELS = [
    { id:1, name:"First Claim", seed:126664, playerFaction:"imperia", botFaction:"sylvari", startGold:34, botStartGold:11, botCap:2, botAggro:0.31, extraEnemy:0, extraPlayer:1, targetTurns:40, neutralGuards:true },
    { id:2, name:"Border Post", seed:252319, playerFaction:"crimson", botFaction:"nomad", startGold:33, botStartGold:12, botCap:2, botAggro:0.32, extraEnemy:0, extraPlayer:1, targetTurns:39, neutralGuards:true },
    { id:3, name:"Green March", seed:377974, playerFaction:"sylvari", botFaction:"imperia", startGold:32, botStartGold:13, botCap:2, botAggro:0.33, extraEnemy:0, extraPlayer:1, targetTurns:39, neutralGuards:true },
    { id:4, name:"River Watch", seed:503629, playerFaction:"nomad", botFaction:"crimson", startGold:31, botStartGold:14, botCap:3, botAggro:0.34, extraEnemy:0, extraPlayer:0, targetTurns:38, neutralGuards:true },
    { id:5, name:"Hill Camp", seed:564249, playerFaction:"imperia", botFaction:"sylvari", startGold:30, botStartGold:15, botCap:3, botAggro:0.35, extraEnemy:0, extraPlayer:0, targetTurns:38, neutralGuards:true },
    { id:6, name:"Twin Paths", seed:689904, playerFaction:"crimson", botFaction:"nomad", startGold:29, botStartGold:16, botCap:3, botAggro:0.36, extraEnemy:0, extraPlayer:0, targetTurns:37, neutralGuards:true },
    { id:7, name:"Forest Edge", seed:82456, playerFaction:"sylvari", botFaction:"imperia", startGold:28, botStartGold:17, botCap:3, botAggro:0.37, extraEnemy:0, extraPlayer:0, targetTurns:37, neutralGuards:true },
    { id:8, name:"Stone Gate", seed:208111, playerFaction:"nomad", botFaction:"crimson", startGold:27, botStartGold:18, botCap:4, botAggro:0.38, extraEnemy:0, extraPlayer:0, targetTurns:36, neutralGuards:true },
    { id:9, name:"Scout Run", seed:333766, playerFaction:"imperia", botFaction:"sylvari", startGold:26, botStartGold:19, botCap:4, botAggro:0.39, extraEnemy:0, extraPlayer:0, targetTurns:36, neutralGuards:true },
    { id:10, name:"Capital Road", seed:394386, playerFaction:"crimson", botFaction:"nomad", startGold:25, botStartGold:20, botCap:4, botAggro:0.4, extraEnemy:0, extraPlayer:0, targetTurns:35, neutralGuards:true },
    { id:11, name:"Amber Ford", seed:520041, playerFaction:"sylvari", botFaction:"imperia", startGold:28, botStartGold:18, botCap:3, botAggro:0.41, extraEnemy:0, extraPlayer:0, targetTurns:38, neutralGuards:true },
    { id:12, name:"Cold Ridge", seed:645696, playerFaction:"nomad", botFaction:"crimson", startGold:28, botStartGold:19, botCap:3, botAggro:0.42, extraEnemy:0, extraPlayer:0, targetTurns:38, neutralGuards:true },
    { id:13, name:"Misty Woods", seed:771351, playerFaction:"imperia", botFaction:"sylvari", startGold:27, botStartGold:19, botCap:3, botAggro:0.42, extraEnemy:0, extraPlayer:0, targetTurns:37, neutralGuards:true },
    { id:14, name:"Broken Pass", seed:163903, playerFaction:"crimson", botFaction:"nomad", startGold:27, botStartGold:20, botCap:3, botAggro:0.43, extraEnemy:0, extraPlayer:0, targetTurns:37, neutralGuards:true },
    { id:15, name:"Iron Hook", seed:224523, playerFaction:"sylvari", botFaction:"imperia", startGold:27, botStartGold:20, botCap:4, botAggro:0.44, extraEnemy:0, extraPlayer:0, targetTurns:37, neutralGuards:true },
    { id:16, name:"Red Creek", seed:350178, playerFaction:"nomad", botFaction:"crimson", startGold:26, botStartGold:21, botCap:4, botAggro:0.45, extraEnemy:0, extraPlayer:0, targetTurns:36, neutralGuards:true },
    { id:17, name:"Sun Mesa", seed:475833, playerFaction:"imperia", botFaction:"sylvari", startGold:26, botStartGold:21, botCap:4, botAggro:0.46, extraEnemy:0, extraPlayer:0, targetTurns:36, neutralGuards:true },
    { id:18, name:"Wolf Den", seed:601488, playerFaction:"crimson", botFaction:"nomad", startGold:26, botStartGold:22, botCap:4, botAggro:0.46, extraEnemy:0, extraPlayer:0, targetTurns:36, neutralGuards:true },
    { id:19, name:"Pine Wall", seed:727143, playerFaction:"sylvari", botFaction:"imperia", startGold:25, botStartGold:22, botCap:4, botAggro:0.47, extraEnemy:0, extraPlayer:0, targetTurns:35, neutralGuards:true },
    { id:20, name:"East Watch", seed:787763, playerFaction:"nomad", botFaction:"crimson", startGold:25, botStartGold:23, botCap:5, botAggro:0.48, extraEnemy:1, extraPlayer:0, targetTurns:35, neutralGuards:true },
    { id:21, name:"Dust Trail", seed:180315, playerFaction:"imperia", botFaction:"sylvari", startGold:25, botStartGold:23, botCap:5, botAggro:0.49, extraEnemy:1, extraPlayer:0, targetTurns:35, neutralGuards:true },
    { id:22, name:"Storm Hill", seed:305970, playerFaction:"crimson", botFaction:"nomad", startGold:24, botStartGold:24, botCap:5, botAggro:0.5, extraEnemy:1, extraPlayer:0, targetTurns:34, neutralGuards:true },
    { id:23, name:"Quiet Valley", seed:431625, playerFaction:"sylvari", botFaction:"imperia", startGold:24, botStartGold:24, botCap:5, botAggro:0.5, extraEnemy:1, extraPlayer:0, targetTurns:34, neutralGuards:true },
    { id:24, name:"Granite Step", seed:557280, playerFaction:"nomad", botFaction:"crimson", startGold:24, botStartGold:25, botCap:5, botAggro:0.51, extraEnemy:1, extraPlayer:0, targetTurns:34, neutralGuards:true },
    { id:25, name:"Fallen Bridge", seed:617900, playerFaction:"imperia", botFaction:"sylvari", startGold:23, botStartGold:25, botCap:6, botAggro:0.52, extraEnemy:1, extraPlayer:0, targetTurns:33, neutralGuards:true },
    { id:26, name:"North Bend", seed:743555, playerFaction:"crimson", botFaction:"nomad", startGold:24, botStartGold:22, botCap:4, botAggro:0.53, extraEnemy:1, extraPlayer:0, targetTurns:35, neutralGuards:true },
    { id:27, name:"Silver Grove", seed:869210, playerFaction:"sylvari", botFaction:"imperia", startGold:24, botStartGold:23, botCap:4, botAggro:0.53, extraEnemy:1, extraPlayer:0, targetTurns:35, neutralGuards:true },
    { id:28, name:"Ash Field", seed:261762, playerFaction:"nomad", botFaction:"crimson", startGold:24, botStartGold:23, botCap:4, botAggro:0.54, extraEnemy:1, extraPlayer:0, targetTurns:35, neutralGuards:true },
    { id:29, name:"Long March", seed:387417, playerFaction:"imperia", botFaction:"sylvari", startGold:23, botStartGold:24, botCap:4, botAggro:0.54, extraEnemy:1, extraPlayer:0, targetTurns:34, neutralGuards:true },
    { id:30, name:"Twin Rivers", seed:448037, playerFaction:"crimson", botFaction:"nomad", startGold:23, botStartGold:24, botCap:5, botAggro:0.55, extraEnemy:1, extraPlayer:0, targetTurns:34, neutralGuards:true },
    { id:31, name:"Crow Pass", seed:573692, playerFaction:"sylvari", botFaction:"imperia", startGold:23, botStartGold:25, botCap:5, botAggro:0.56, extraEnemy:1, extraPlayer:0, targetTurns:34, neutralGuards:true },
    { id:32, name:"Fog Basin", seed:699347, playerFaction:"nomad", botFaction:"crimson", startGold:23, botStartGold:25, botCap:5, botAggro:0.56, extraEnemy:1, extraPlayer:0, targetTurns:34, neutralGuards:true },
    { id:33, name:"Ironwood", seed:825002, playerFaction:"imperia", botFaction:"sylvari", startGold:22, botStartGold:26, botCap:5, botAggro:0.57, extraEnemy:1, extraPlayer:0, targetTurns:33, neutralGuards:true },
    { id:34, name:"High Saddle", seed:950657, playerFaction:"crimson", botFaction:"nomad", startGold:22, botStartGold:26, botCap:5, botAggro:0.57, extraEnemy:1, extraPlayer:0, targetTurns:33, neutralGuards:true },
    { id:35, name:"Dry Ford", seed:278174, playerFaction:"sylvari", botFaction:"imperia", startGold:22, botStartGold:27, botCap:6, botAggro:0.58, extraEnemy:1, extraPlayer:0, targetTurns:33, neutralGuards:true },
    { id:36, name:"Blue Crag", seed:403829, playerFaction:"nomad", botFaction:"crimson", startGold:22, botStartGold:27, botCap:6, botAggro:0.59, extraEnemy:1, extraPlayer:0, targetTurns:33, neutralGuards:true },
    { id:37, name:"Thorn Field", seed:529484, playerFaction:"imperia", botFaction:"sylvari", startGold:21, botStartGold:28, botCap:6, botAggro:0.59, extraEnemy:1, extraPlayer:0, targetTurns:32, neutralGuards:true },
    { id:38, name:"Old Quarry", seed:655139, playerFaction:"crimson", botFaction:"nomad", startGold:21, botStartGold:28, botCap:6, botAggro:0.6, extraEnemy:1, extraPlayer:0, targetTurns:32, neutralGuards:true },
    { id:39, name:"Wind Gate", seed:780794, playerFaction:"sylvari", botFaction:"imperia", startGold:21, botStartGold:29, botCap:6, botAggro:0.6, extraEnemy:1, extraPlayer:0, targetTurns:32, neutralGuards:true },
    { id:40, name:"Ember Rise", seed:841414, playerFaction:"nomad", botFaction:"crimson", startGold:21, botStartGold:29, botCap:7, botAggro:0.61, extraEnemy:1, extraPlayer:0, targetTurns:32, neutralGuards:true },
    { id:41, name:"Shale Road", seed:967069, playerFaction:"imperia", botFaction:"sylvari", startGold:20, botStartGold:26, botCap:5, botAggro:0.61, extraEnemy:0, extraPlayer:0, targetTurns:32, neutralGuards:true },
    { id:42, name:"Bramble Line", seed:359621, playerFaction:"crimson", botFaction:"nomad", startGold:20, botStartGold:27, botCap:5, botAggro:0.61, extraEnemy:0, extraPlayer:0, targetTurns:32, neutralGuards:true },
    { id:43, name:"Stone Market", seed:485276, playerFaction:"sylvari", botFaction:"imperia", startGold:20, botStartGold:27, botCap:5, botAggro:0.62, extraEnemy:0, extraPlayer:0, targetTurns:32, neutralGuards:true },
    { id:44, name:"Frost Hollow", seed:610931, playerFaction:"nomad", botFaction:"crimson", startGold:20, botStartGold:28, botCap:5, botAggro:0.62, extraEnemy:0, extraPlayer:0, targetTurns:32, neutralGuards:true },
    { id:45, name:"Sunken Pass", seed:671551, playerFaction:"imperia", botFaction:"sylvari", startGold:19, botStartGold:28, botCap:6, botAggro:0.63, extraEnemy:0, extraPlayer:0, targetTurns:31, neutralGuards:true },
    { id:46, name:"Raven Hill", seed:797206, playerFaction:"crimson", botFaction:"nomad", startGold:19, botStartGold:29, botCap:6, botAggro:0.63, extraEnemy:0, extraPlayer:0, targetTurns:31, neutralGuards:true },
    { id:47, name:"Copper Vale", seed:922861, playerFaction:"sylvari", botFaction:"imperia", startGold:19, botStartGold:29, botCap:6, botAggro:0.64, extraEnemy:0, extraPlayer:0, targetTurns:31, neutralGuards:true },
    { id:48, name:"Dark Pine", seed:1048516, playerFaction:"nomad", botFaction:"crimson", startGold:19, botStartGold:30, botCap:6, botAggro:0.64, extraEnemy:1, extraPlayer:0, targetTurns:31, neutralGuards:true },
    { id:49, name:"Siege Drill", seed:441068, playerFaction:"imperia", botFaction:"sylvari", startGold:19, botStartGold:30, botCap:6, botAggro:0.65, extraEnemy:1, extraPlayer:0, targetTurns:31, neutralGuards:true },
    { id:50, name:"Frontier War", seed:501688, playerFaction:"crimson", botFaction:"nomad", startGold:18, botStartGold:31, botCap:7, botAggro:0.65, extraEnemy:1, extraPlayer:0, targetTurns:30, neutralGuards:true },
    { id:51, name:"King's Road", seed:627343, playerFaction:"sylvari", botFaction:"imperia", startGold:18, botStartGold:31, botCap:7, botAggro:0.66, extraEnemy:1, extraPlayer:0, targetTurns:30, neutralGuards:true },
    { id:52, name:"Broken Crown", seed:752998, playerFaction:"nomad", botFaction:"crimson", startGold:18, botStartGold:32, botCap:7, botAggro:0.66, extraEnemy:1, extraPlayer:0, targetTurns:30, neutralGuards:true },
    { id:53, name:"Scar Ridge", seed:878653, playerFaction:"imperia", botFaction:"sylvari", startGold:18, botStartGold:32, botCap:7, botAggro:0.67, extraEnemy:1, extraPlayer:0, targetTurns:30, neutralGuards:true },
    { id:54, name:"War Drum", seed:1004308, playerFaction:"crimson", botFaction:"nomad", startGold:18, botStartGold:33, botCap:7, botAggro:0.67, extraEnemy:1, extraPlayer:0, targetTurns:30, neutralGuards:true },
    { id:55, name:"Black Marsh", seed:1064928, playerFaction:"sylvari", botFaction:"imperia", startGold:17, botStartGold:33, botCap:8, botAggro:0.68, extraEnemy:1, extraPlayer:0, targetTurns:29, neutralGuards:true },
    { id:56, name:"Iron Tide", seed:457480, playerFaction:"nomad", botFaction:"crimson", startGold:18, botStartGold:32, botCap:6, botAggro:0.68, extraEnemy:2, extraPlayer:0, targetTurns:30, neutralGuards:true },
    { id:57, name:"Red Banner", seed:583135, playerFaction:"imperia", botFaction:"sylvari", startGold:18, botStartGold:33, botCap:6, botAggro:0.69, extraEnemy:2, extraPlayer:0, targetTurns:30, neutralGuards:true },
    { id:58, name:"Last Ford", seed:708790, playerFaction:"crimson", botFaction:"nomad", startGold:18, botStartGold:33, botCap:6, botAggro:0.69, extraEnemy:2, extraPlayer:0, targetTurns:30, neutralGuards:true },
    { id:59, name:"Storm Crown", seed:834445, playerFaction:"sylvari", botFaction:"imperia", startGold:18, botStartGold:34, botCap:6, botAggro:0.7, extraEnemy:2, extraPlayer:0, targetTurns:30, neutralGuards:true },
    { id:60, name:"Grim Valley", seed:895065, playerFaction:"nomad", botFaction:"crimson", startGold:17, botStartGold:34, botCap:6, botAggro:0.7, extraEnemy:2, extraPlayer:0, targetTurns:29, neutralGuards:true },
    { id:61, name:"Wolf March", seed:1020720, playerFaction:"imperia", botFaction:"sylvari", startGold:17, botStartGold:35, botCap:7, botAggro:0.7, extraEnemy:2, extraPlayer:0, targetTurns:29, neutralGuards:true },
    { id:62, name:"Ashen Gate", seed:1146375, playerFaction:"crimson", botFaction:"nomad", startGold:17, botStartGold:35, botCap:7, botAggro:0.71, extraEnemy:2, extraPlayer:0, targetTurns:29, neutralGuards:true },
    { id:63, name:"Blood Hill", seed:538927, playerFaction:"sylvari", botFaction:"imperia", startGold:17, botStartGold:36, botCap:7, botAggro:0.71, extraEnemy:2, extraPlayer:0, targetTurns:29, neutralGuards:true },
    { id:64, name:"Stone Siege", seed:664582, playerFaction:"nomad", botFaction:"crimson", startGold:17, botStartGold:36, botCap:7, botAggro:0.72, extraEnemy:2, extraPlayer:0, targetTurns:29, neutralGuards:true },
    { id:65, name:"Night Watch", seed:725202, playerFaction:"imperia", botFaction:"sylvari", startGold:16, botStartGold:37, botCap:7, botAggro:0.72, extraEnemy:2, extraPlayer:0, targetTurns:28, neutralGuards:true },
    { id:66, name:"Burnt Grove", seed:850857, playerFaction:"crimson", botFaction:"nomad", startGold:16, botStartGold:37, botCap:7, botAggro:0.72, extraEnemy:2, extraPlayer:0, targetTurns:28, neutralGuards:true },
    { id:67, name:"Eagle Pass", seed:976512, playerFaction:"sylvari", botFaction:"imperia", startGold:16, botStartGold:38, botCap:8, botAggro:0.73, extraEnemy:2, extraPlayer:0, targetTurns:28, neutralGuards:true },
    { id:68, name:"Iron Fist", seed:1102167, playerFaction:"nomad", botFaction:"crimson", startGold:16, botStartGold:38, botCap:8, botAggro:0.73, extraEnemy:2, extraPlayer:0, targetTurns:28, neutralGuards:true },
    { id:69, name:"Deep Reach", seed:1227822, playerFaction:"imperia", botFaction:"sylvari", startGold:16, botStartGold:39, botCap:8, botAggro:0.74, extraEnemy:2, extraPlayer:0, targetTurns:28, neutralGuards:true },
    { id:70, name:"Shattered Plain", seed:555339, playerFaction:"crimson", botFaction:"nomad", startGold:15, botStartGold:39, botCap:8, botAggro:0.74, extraEnemy:2, extraPlayer:0, targetTurns:27, neutralGuards:true },
    { id:71, name:"Dragon Back", seed:680994, playerFaction:"sylvari", botFaction:"imperia", startGold:16, botStartGold:38, botCap:7, botAggro:0.74, extraEnemy:1, extraPlayer:0, targetTurns:28, neutralGuards:true },
    { id:72, name:"Skull Ford", seed:806649, playerFaction:"nomad", botFaction:"crimson", startGold:16, botStartGold:39, botCap:7, botAggro:0.75, extraEnemy:1, extraPlayer:0, targetTurns:28, neutralGuards:true },
    { id:73, name:"Thunder Step", seed:932304, playerFaction:"imperia", botFaction:"sylvari", startGold:16, botStartGold:39, botCap:7, botAggro:0.75, extraEnemy:1, extraPlayer:0, targetTurns:28, neutralGuards:true },
    { id:74, name:"Grave Hill", seed:1057959, playerFaction:"crimson", botFaction:"nomad", startGold:16, botStartGold:40, botCap:7, botAggro:0.75, extraEnemy:1, extraPlayer:0, targetTurns:28, neutralGuards:true },
    { id:75, name:"Steel Rain", seed:1118579, playerFaction:"sylvari", botFaction:"imperia", startGold:15, botStartGold:40, botCap:7, botAggro:0.76, extraEnemy:1, extraPlayer:0, targetTurns:27, neutralGuards:true },
    { id:76, name:"Doom Gate", seed:1244234, playerFaction:"nomad", botFaction:"crimson", startGold:15, botStartGold:41, botCap:7, botAggro:0.76, extraEnemy:1, extraPlayer:0, targetTurns:27, neutralGuards:true },
    { id:77, name:"Warlord's Run", seed:636786, playerFaction:"imperia", botFaction:"sylvari", startGold:15, botStartGold:41, botCap:7, botAggro:0.76, extraEnemy:1, extraPlayer:0, targetTurns:27, neutralGuards:true },
    { id:78, name:"Crimson Tide", seed:762441, playerFaction:"crimson", botFaction:"nomad", startGold:15, botStartGold:42, botCap:8, botAggro:0.76, extraEnemy:2, extraPlayer:0, targetTurns:27, neutralGuards:true },
    { id:79, name:"Final Ridge", seed:888096, playerFaction:"sylvari", botFaction:"imperia", startGold:15, botStartGold:42, botCap:8, botAggro:0.77, extraEnemy:2, extraPlayer:0, targetTurns:27, neutralGuards:true },
    { id:80, name:"Iron Crown", seed:948716, playerFaction:"nomad", botFaction:"crimson", startGold:14, botStartGold:43, botCap:8, botAggro:0.77, extraEnemy:2, extraPlayer:0, targetTurns:26, neutralGuards:true },
    { id:81, name:"Black Summit", seed:1074371, playerFaction:"imperia", botFaction:"sylvari", startGold:14, botStartGold:43, botCap:8, botAggro:0.77, extraEnemy:2, extraPlayer:0, targetTurns:26, neutralGuards:true },
    { id:82, name:"Ash Throne", seed:1200026, playerFaction:"crimson", botFaction:"nomad", startGold:14, botStartGold:44, botCap:8, botAggro:0.78, extraEnemy:2, extraPlayer:0, targetTurns:26, neutralGuards:true },
    { id:83, name:"Storm Break", seed:1325681, playerFaction:"sylvari", botFaction:"imperia", startGold:14, botStartGold:44, botCap:8, botAggro:0.78, extraEnemy:2, extraPlayer:0, targetTurns:26, neutralGuards:true },
    { id:84, name:"Bone Valley", seed:718233, playerFaction:"nomad", botFaction:"crimson", startGold:14, botStartGold:45, botCap:8, botAggro:0.78, extraEnemy:2, extraPlayer:0, targetTurns:26, neutralGuards:true },
    { id:85, name:"Dire March", seed:778853, playerFaction:"imperia", botFaction:"sylvari", startGold:13, botStartGold:45, botCap:8, botAggro:0.79, extraEnemy:2, extraPlayer:0, targetTurns:25, neutralGuards:true },
    { id:86, name:"Hell Pass", seed:904508, playerFaction:"crimson", botFaction:"nomad", startGold:14, botStartGold:45, botCap:8, botAggro:0.8, extraEnemy:3, extraPlayer:0, targetTurns:26, neutralGuards:true },
    { id:87, name:"Ruin Gate", seed:1030163, playerFaction:"sylvari", botFaction:"imperia", startGold:14, botStartGold:46, botCap:8, botAggro:0.81, extraEnemy:3, extraPlayer:0, targetTurns:26, neutralGuards:true },
    { id:88, name:"War Forge", seed:1155818, playerFaction:"nomad", botFaction:"crimson", startGold:14, botStartGold:46, botCap:8, botAggro:0.81, extraEnemy:3, extraPlayer:0, targetTurns:26, neutralGuards:true },
    { id:89, name:"Last Stand", seed:1281473, playerFaction:"imperia", botFaction:"sylvari", startGold:14, botStartGold:47, botCap:8, botAggro:0.82, extraEnemy:3, extraPlayer:0, targetTurns:26, neutralGuards:true },
    { id:90, name:"Titan Field", seed:1342093, playerFaction:"crimson", botFaction:"nomad", startGold:13, botStartGold:47, botCap:9, botAggro:0.82, extraEnemy:3, extraPlayer:0, targetTurns:25, neutralGuards:true },
    { id:91, name:"Dread Crown", seed:734645, playerFaction:"sylvari", botFaction:"imperia", startGold:13, botStartGold:48, botCap:9, botAggro:0.82, extraEnemy:3, extraPlayer:0, targetTurns:25, neutralGuards:true },
    { id:92, name:"Iron Abyss", seed:860300, playerFaction:"nomad", botFaction:"crimson", startGold:13, botStartGold:48, botCap:9, botAggro:0.83, extraEnemy:3, extraPlayer:0, targetTurns:25, neutralGuards:true },
    { id:93, name:"Scorched Realm", seed:985955, playerFaction:"imperia", botFaction:"sylvari", startGold:13, botStartGold:49, botCap:9, botAggro:0.83, extraEnemy:3, extraPlayer:0, targetTurns:25, neutralGuards:false },
    { id:94, name:"Blood Throne", seed:1111610, playerFaction:"crimson", botFaction:"nomad", startGold:13, botStartGold:49, botCap:9, botAggro:0.84, extraEnemy:3, extraPlayer:0, targetTurns:25, neutralGuards:false },
    { id:95, name:"World Break", seed:1172230, playerFaction:"sylvari", botFaction:"imperia", startGold:12, botStartGold:50, botCap:10, botAggro:0.84, extraEnemy:3, extraPlayer:0, targetTurns:24, neutralGuards:false },
    { id:96, name:"Eternal Siege", seed:1297885, playerFaction:"nomad", botFaction:"crimson", startGold:11, botStartGold:57, botCap:9, botAggro:0.87, extraEnemy:3, extraPlayer:0, targetTurns:23, neutralGuards:false },
    { id:97, name:"Doomsday Gate", seed:1423540, playerFaction:"imperia", botFaction:"sylvari", startGold:10, botStartGold:59, botCap:9, botAggro:0.88, extraEnemy:3, extraPlayer:0, targetTurns:22, neutralGuards:false },
    { id:98, name:"Final Empire", seed:816092, playerFaction:"crimson", botFaction:"nomad", startGold:9, botStartGold:61, botCap:10, botAggro:0.89, extraEnemy:3, extraPlayer:0, targetTurns:21, neutralGuards:false },
    { id:99, name:"Grand Warlord", seed:941747, playerFaction:"sylvari", botFaction:"imperia", startGold:8, botStartGold:63, botCap:10, botAggro:0.9, extraEnemy:4, extraPlayer:0, targetTurns:20, neutralGuards:false },
    { id:100, name:"Hexa Throne", seed:1002367, playerFaction:"nomad", botFaction:"crimson", startGold:8, botStartGold:65, botCap:10, botAggro:0.91, extraEnemy:4, extraPlayer:0, targetTurns:19, neutralGuards:false }
];

function generateEndlessLevel(n) {
    /* Deterministic/seeded endless generator for level 101+. Same shape as LEVELS entries. */
    const i = n - 100; // 1-based endless index
    const rng = mulberry32(((n * 2654435761) ^ 0x9e3779b9) >>> 0);
    const pick = (arr) => arr[(rng() * arr.length) | 0];
    const facs = Object.keys(FACTIONS);
    const playerFaction = facs[(n - 1) % facs.length];
    let botFaction = pick(facs.filter((f) => f !== playerFaction));
    const scale = Math.min(30, i);
    const startGold = Math.max(6, 12 - Math.floor(scale / 5) - ((rng() * 2) | 0));
    const botStartGold = Math.min(120, 65 + scale * 2 + ((rng() * 6) | 0));
    const botCap = Math.min(14, 10 + Math.floor(scale / 6));
    const botAggro = Math.min(0.98, +(0.9 + scale * 0.002 + rng() * 0.02).toFixed(2));
    const extraEnemy = Math.min(6, 4 + Math.floor(scale / 8) + ((rng() * 2) | 0));
    const extraPlayer = 0;
    const targetTurns = Math.max(10, 18 - Math.floor(scale / 6));
    const neutralGuards = i % 4 !== 0; // occasional no-guard pressure waves
    const seed = (((n * 7919) ^ ((i * 104729) >>> 0) ^ ((rng() * 0x7fffffff) | 0)) >>> 0);
    const namesA = ["Endless War", "Rift March", "Ash Frontier", "Storm Siege", "Iron Rift", "Broken Realm", "Wild Hex", "Shadow Crown"];
    const name = pick(namesA) + " " + n;
    return { id: n, name, seed, playerFaction, botFaction, startGold, botStartGold, botCap, botAggro, extraEnemy, extraPlayer, targetTurns, neutralGuards, endless: true };
}

function getLevelDef(n) {
    const lvl = Math.max(1, n | 0);
    if (lvl <= LEVELS.length) return LEVELS[lvl - 1];
    return generateEndlessLevel(lvl);
}

/* seeded rng so a map can be regenerated from state.seed */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function eachHex(R, fn) {
    for (let q = -R; q <= R; q++)
        for (let r = Math.max(-R, -q - R); r <= Math.min(R, -q + R); r++) fn(q, r);
}

/* ---- random map generator, validated to always be solvable ---- */
function tryMap(rng, safe) {
    const hexes = {};
    const all = [];
    eachHex(MAP_R, (q, r) => {
        const x = rng();
        let t;
        if (safe) t = x < 0.2 ? "f" : x < 0.35 ? "h" : "g";
        else t = x < 0.42 ? "g" : x < 0.62 ? "f" : x < 0.78 ? "h" : x < 0.89 ? "w" : "m";
        hexes[KEY(q, r)] = { q, r, t, owner: null };
        all.push([q, r]);
    });
    const pass = (t) => t !== "w" && t !== "m";
    const ring = all.filter((h) => hexDist(h, [0, 0]) === MAP_R - 1);
    const a = ring[(rng() * ring.length) | 0];
    const far = ring.filter((h) => hexDist(h, a) >= 2 * (MAP_R - 1) - 2);
    if (!far.length) return null;
    const b = far[(rng() * far.length) | 0];
    const inner = all.filter((h) => { const d = hexDist(h, [0, 0]); return d >= 2 && d <= 3; });
    for (let i = inner.length - 1; i > 0; i--) {
        const j = (rng() * (i + 1)) | 0;
        const tmp = inner[i]; inner[i] = inner[j]; inner[j] = tmp;
    }
    const neutrals = [];
    for (const h of inner) {
        if (neutrals.length >= 3) break;
        if (hexDist(h, a) >= 2 && hexDist(h, b) >= 2 && neutrals.every((n) => hexDist(h, n) >= 2))
            neutrals.push(h);
    }
    if (neutrals.length < 3) return null;
    const cities = [a, b].concat(neutrals);
    cities.forEach((c) => {
        hexes[KEY(c[0], c[1])].t = "c";
        hexNeighbors(c[0], c[1]).forEach((n) => {
            const h = hexes[KEY(n[0], n[1])];
            if (h && !pass(h.t)) h.t = "g";
        });
    });
    /* BFS: every city must be reachable from capital a */
    const seen = {}; seen[KEY(a[0], a[1])] = true;
    const stack = [a];
    while (stack.length) {
        const cur = stack.pop();
        hexNeighbors(cur[0], cur[1]).forEach((n) => {
            const k = KEY(n[0], n[1]), h = hexes[k];
            if (h && !seen[k] && pass(h.t)) { seen[k] = true; stack.push(n); }
        });
    }
    if (!cities.every((c) => seen[KEY(c[0], c[1])])) return null;
    if (Object.keys(hexes).filter((k) => pass(hexes[k].t)).length < 50) return null;
    for (const cap of [a, b]) {
        const room = all.filter((h) => hexDist(h, cap) <= 2 && pass(hexes[KEY(h[0], h[1])].t)).length;
        if (room < 10) return null;
    }
    return { hexes, caps: [a, b], neutrals };
}
function generateMap(seed) {
    for (let att = 0; att < 80; att++) {
        const m = tryMap(mulberry32(seed + att * 7919), false);
        if (m) return m;
    }
    return tryMap(mulberry32(seed), true); /* blocker-free fallback: always connected */
}

/* ---- state helpers (mutate state, no DOM) ---- */
function unitAt(state, key) { return state.units.find((u) => u.hp > 0 && KEY(u.q, u.r) === key) || null; }
function cityAt(state, key) { return state.cities.find((c) => c.key === key) || null; }
function byId(state, id) { return state.units.find((u) => u.id === id) || null; }
function unitsOf(state, owner) { return state.units.filter((u) => u.hp > 0 && u.owner === owner); }
function citiesOf(state, owner) { return state.cities.filter((c) => c.owner === owner); }

function spawnUnit(state, owner, kind, q, r, acted) {
    const spec = UNITS[kind];
    const u = {
        id: state.nextId++, kind, owner, q, r,
        hp: spec.hp, maxHp: spec.hp,
        moved: !!acted, acted: !!acted, fresh: !!acted,
    };
    state.units.push(u);
    return u;
}

/* Dijkstra over move costs; enemy bodies block, friendly bodies pass-through */
function unitReach(state, from, movePts, owner) {
    const start = KEY(from[0], from[1]);
    const body = {};
    state.units.forEach((u) => { if (u.hp > 0) body[KEY(u.q, u.r)] = u; });
    const own = body[start] ? body[start].owner : owner;
    const dist = {}; dist[start] = 0;
    const frontier = [start];
    while (frontier.length) {
        let bi = 0;
        for (let i = 1; i < frontier.length; i++)
            if (dist[frontier[i]] < dist[frontier[bi]]) bi = i;
        const cur = frontier.splice(bi, 1)[0];
        const p = cur.split(",").map(Number);
        hexNeighbors(p[0], p[1]).forEach((n) => {
            const k = KEY(n[0], n[1]), h = state.hexes[k];
            if (!h) return;
            const nd = dist[cur] + moveCostFor(state, own, h.t);
            if (nd > movePts) return;
            const occ = body[k];
            if (occ && occ.owner !== own) return;
            if (dist[k] === undefined || nd < dist[k]) { dist[k] = nd; frontier.push(k); }
        });
    }
    return Object.keys(dist).filter((k) => k !== start && !body[k]).map((k) => k.split(",").map(Number));
}

function incomeOf(state, slot) {
    let gold = 0;
    state.cities.forEach((c) => {
        if (c.owner !== slot) return;
        gold += (c.cap === slot ? CAP_INCOME : CITY_INCOME) + c.farm +
            (state.players[slot].faction === "imperia" ? 1 : 0);
    });
    return gold;
}

/* unclaimed land beside your cities joins your realm (contested stays free) */
function territoryUpdate(state, slot) {
    const mine = citiesOf(state, slot);
    const others = state.cities.filter((c) => c.owner !== slot);
    mine.forEach((c) => {
        state.hexes[c.key].owner = slot;
        hexNeighbors(c.q, c.r).forEach((n) => {
            const h = state.hexes[KEY(n[0], n[1])];
            if (!h || h.owner !== null) return;
            if (others.some((o) => hexDist([o.q, o.r], n) <= 1)) return;
            h.owner = slot;
        });
    });
}

function visibleNow(state, slot) {
    const vis = {};
    if (state.reveal[slot]) {
        Object.keys(state.hexes).forEach((k) => { vis[k] = true; });
        return vis;
    }
    const keys = Object.keys(state.hexes);
    unitsOf(state, slot).forEach((u) => {
        keys.forEach((k) => {
            const h = state.hexes[k];
            if (hexDist([h.q, h.r], [u.q, u.r]) <= FOG_UNIT) vis[k] = true;
        });
    });
    citiesOf(state, slot).forEach((c) => {
        keys.forEach((k) => {
            const h = state.hexes[k];
            if (hexDist([h.q, h.r], [c.q, c.r]) <= FOG_CITY) vis[k] = true;
        });
    });
    return vis;
}
function updateExplored(state) {
    if (!state.hexes) return;
    [0, 1].forEach((s) => {
        if (!state.players[s] || state.players[s].bot) return;
        const vis = visibleNow(state, s);
        Object.keys(vis).forEach((k) => { state.explored[s][k] = true; });
    });
}

function captureCity(state, city, slot) {
    city.owner = slot;
    state.hexes[city.key].owner = slot;
    territoryUpdate(state, slot);
}

/* one strike, unit vs unit, with counterattack; god-mode cheats honored */
function resolveStrike(state, attacker, target) {
    const tKey = KEY(target.q, target.r);
    const th = state.hexes[tKey], tc = cityAt(state, tKey);
    const defEff = UNITS[target.kind].def * terrainMul(th.t) *
        (tc && tc.owner === target.owner && tc.wall > 0 ? WALL_MUL : 1);
    let dealt = dmg(atkOf(state, attacker), defEff);
    if (target.owner !== NEUTRAL && state.god[target.owner]) dealt = 0;
    target.hp -= dealt;
    attacker.acted = true;
    attacker.moved = true;
    let counter = 0;
    if (target.hp > 0 && hexDist([target.q, target.r], [attacker.q, attacker.r]) <= UNITS[target.kind].range) {
        const aKey = KEY(attacker.q, attacker.r);
        const ah = state.hexes[aKey], ac = cityAt(state, aKey);
        const aDef = UNITS[attacker.kind].def * terrainMul(ah.t) *
            (ac && ac.owner === attacker.owner && ac.wall > 0 ? WALL_MUL : 1);
        counter = counterDmg(dmg(atkOf(state, target), aDef));
        if (attacker.owner !== NEUTRAL && state.god[attacker.owner]) counter = 0;
        attacker.hp -= counter;
    }
    const slain = target.hp <= 0;
    const attackerSlain = attacker.hp <= 0;
    state.units = state.units.filter((u) => u.hp > 0);
    return { dealt, counter, slain, attackerSlain };
}

function beginTurn(state, slot) {
    state.players[slot].gold += incomeOf(state, slot);
    unitsOf(state, slot).forEach((u) => {
        u.moved = false; u.acted = false; u.fresh = false;
        const c = cityAt(state, KEY(u.q, u.r));
        if (c && c.owner === slot && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + HEAL);
    });
    territoryUpdate(state, slot);
}
function passTurn(state) {
    state.current = 1 - state.current;
    if (state.current === state.firstSlot) state.turn += 1;
    beginTurn(state, state.current);
}

function freeSpotNear(state, city) {
    if (!unitAt(state, city.key)) return [city.q, city.r];
    const opts = unitReach(state, [city.q, city.r], 2, city.owner)
        .sort((a, b) => hexDist(a, [city.q, city.r]) - hexDist(b, [city.q, city.r]));
    return opts.length ? opts[0] : null;
}

function checkEnd(state) {
    if (state.phase !== "play") return;
    for (const s of [0, 1]) {
        const cap = state.cities.find((c) => c.cap === s);
        if (cap && cap.owner !== s) {
            state.phase = "over";
            state.winner = 1 - s;
            state.reason = "The " + FACTIONS[state.players[s].faction].name + " capital has fallen.";
            state.msg = state.reason;
            return;
        }
    }
}

/* ---- bot ---- */
function aiPick(targets) {
    let best = null, bs = Infinity;
    targets.forEach((t) => {
        if (!t || t.hp <= 0) return;
        const score = t.hp + 2 * UNITS[t.kind].def;
        if (score < bs) { bs = score; best = t; }
    });
    return best;
}
function botUnitAct(state, u) {
    const rng = UNITS[u.kind].range;
    const foes = state.units.filter((t) => t.hp > 0 && t.owner !== u.owner);
    const reach = unitReach(state, [u.q, u.r], moveOf(state, u), u.owner);
    const spots = [[u.q, u.r]].concat(reach);
    const openCities = state.cities.filter((c) => c.owner !== u.owner && !unitAt(state, c.key));
    const stepTo = (c) => {
        u.q = c.q; u.r = c.r; u.moved = true; u.acted = true;
        captureCity(state, c, u.owner);
    };
    /* 1. instant win: reachable enemy capital */
    const capWin = openCities.find((c) => c.cap !== null && c.cap !== u.owner &&
        spots.some((s) => s[0] === c.q && s[1] === c.r));
    if (capWin) { stepTo(capWin); return; }
    /* 2. attack the weakest reachable foe from the best defensive spot */
    const attackable = foes.filter((f) => spots.some((s) => hexDist(s, [f.q, f.r]) <= rng));
    const target = aiPick(attackable);
    if (target) {
        let pos = [u.q, u.r], mul = -1;
        spots.forEach((s) => {
            if (hexDist(s, [target.q, target.r]) > rng) return;
            const h = state.hexes[KEY(s[0], s[1])];
            const c = cityAt(state, KEY(s[0], s[1]));
            const m = terrainMul(h.t) * (c && c.owner === u.owner && c.wall > 0 ? WALL_MUL : 1);
            if (m > mul) { mul = m; pos = s; }
        });
        if (pos[0] !== u.q || pos[1] !== u.r) { u.q = pos[0]; u.r = pos[1]; u.moved = true; }
        resolveStrike(state, u, target);
        return;
    }
    /* 3. grab any reachable open city */
    const grab = openCities.find((c) => spots.some((s) => s[0] === c.q && s[1] === c.r));
    if (grab) { stepTo(grab); return; }
    /* 4. advance toward the nearest enemy city (capital weighted) or unit */
    let goal = null, gd = Infinity;
    state.cities.forEach((c) => {
        if (c.owner === u.owner) return;
        const d = hexDist([u.q, u.r], [c.q, c.r]) - (c.cap !== null ? 1 : 0);
        if (d < gd) { gd = d; goal = [c.q, c.r]; }
    });
    foes.forEach((f) => {
        const d = hexDist([u.q, u.r], [f.q, f.r]);
        if (d < gd) { gd = d; goal = [f.q, f.r]; }
    });
    if (!goal) return;
    let best = [u.q, u.r], bd = hexDist([u.q, u.r], goal),
        bm = terrainMul(state.hexes[KEY(u.q, u.r)].t);
    spots.forEach((s) => {
        const h = state.hexes[KEY(s[0], s[1])];
        const d = hexDist(s, goal), m = terrainMul(h.t);
        if (d < bd || (d === bd && m > bm)) { bd = d; best = s; bm = m; }
    });
    if (best[0] !== u.q || best[1] !== u.r) {
        u.q = best[0]; u.r = best[1]; u.moved = true;
        const c = cityAt(state, KEY(u.q, u.r));
        if (c && c.owner !== u.owner) { captureCity(state, c, u.owner); u.acted = true; }
    }
}
function botTurn(state, slot) {
    let trained = 0;
    const capLimit = (state && state.botCap) ? state.botCap : BOT_CAP;
    const aggro = (state && typeof state.botAggro === "number") ? state.botAggro : 0.55;
    citiesOf(state, slot).forEach((city) => {
        if (unitsOf(state, slot).length >= capLimit) return;
        const gold = state.players[slot].gold;
        const roll = Math.random();
        let kind = null;
        /* aggro biases toward stronger units and more frequent training */
        const riderCut = Math.max(0.15, Math.min(0.6, aggro - 0.2));
        const archerCut = Math.max(riderCut + 0.1, Math.min(0.85, aggro + 0.1));
        if (gold >= UNITS.rider.cost && roll < riderCut) kind = "rider";
        else if (gold >= UNITS.archer.cost && roll < archerCut) kind = "archer";
        else if (gold >= UNITS.warrior.cost && roll < Math.max(0.45, aggro)) kind = "warrior";
        if (!kind && gold >= UNITS.warrior.cost && aggro > 0.7) kind = "warrior";
        if (!kind) return;
        const spot = freeSpotNear(state, city);
        if (!spot) return;
        state.players[slot].gold -= UNITS[kind].cost;
        spawnUnit(state, slot, kind, spot[0], spot[1], true);
        trained++;
    });
    unitsOf(state, slot).slice().forEach((u) => {
        if (u.acted || u.hp <= 0) return;
        botUnitAct(state, u);
    });
    state.units = state.units.filter((u) => u.hp > 0);
    const name = FACTIONS[state.players[slot].faction].name;
    return name + (trained ? " trained " + trained + " unit" + (trained > 1 ? "s" : "") + "." : " advances.");
}

/* ---- cheats (offline only) ---- */
function applyCheat(state, slot, kind) {
    if (kind === "gold") { state.players[slot].gold += 250; state.msg = "Cheat: +250 gold."; }
    else if (kind === "heal") { unitsOf(state, slot).forEach((u) => { u.hp = u.maxHp; }); state.msg = "Cheat: all units healed."; }
    else if (kind === "reveal") {
        state.reveal[slot] = true;
        Object.keys(state.hexes).forEach((k) => { state.explored[slot][k] = true; });
        state.msg = "Cheat: map revealed.";
    } else if (kind === "weaken") {
        state.units.forEach((u) => { if (u.owner !== slot && u.hp > 0) u.hp = Math.max(1, Math.ceil(u.hp / 2)); });
        state.msg = "Cheat: enemy HP halved.";
    } else if (kind === "god") {
        state.god[slot] = !state.god[slot];
        state.msg = "Cheat: god mode " + (state.god[slot] ? "ON" : "OFF") + ".";
    }
}

/* ---- game construction ---- */
function makeLobby() { return { phase: "lobby" }; }

function placeExtraUnits(state, owner, count) {
    const cap = state.cities.find((c) => c.cap === owner);
    if (!cap || count <= 0) return;
    const kinds = ["warrior", "archer", "rider", "warrior", "archer", "rider"];
    let placed = 0;
    /* prefer free tiles near capital, then any free reachable-ish ring */
    const candidates = [];
    const seen = {};
    const push = (q, r) => {
        const k = KEY(q, r);
        if (seen[k]) return;
        seen[k] = true;
        const h = state.hexes[k];
        if (!h) return;
        if (baseMoveCost(h.t) === Infinity) return;
        if (unitAt(state, k)) return;
        if (cityAt(state, k)) return;
        candidates.push([q, r, hexDist([q, r], [cap.q, cap.r])]);
    };
    hexNeighbors(cap.q, cap.r).forEach((n) => push(n[0], n[1]));
    Object.keys(state.hexes).forEach((k) => { const h = state.hexes[k]; push(h.q, h.r); });
    candidates.sort((a, b) => a[2] - b[2] || a[0] - b[0] || a[1] - b[1]);
    for (let i = 0; i < candidates.length && placed < count; i++) {
        const [q, r] = candidates[i];
        spawnUnit(state, owner, kinds[placed % kinds.length], q, r, false);
        placed++;
    }
}

function newGame(factionId, online, levelDef) {
    const lvl = (!online && levelDef) ? levelDef : null;
    const seed = lvl ? (lvl.seed >>> 0) : ((Math.random() * 0x7fffffff) >>> 0);
    const gen = generateMap(seed);
    /* random spawn-side assignment for both connections (host & guest) */
    const connToSlot = Math.random() < 0.5 ? [0, 1] : [1, 0];
    const hostSlot = connToSlot[0], guestSlot = connToSlot[1];
    const ids = Object.keys(FACTIONS);
    const fHostPicked = FACTIONS[factionId] ? factionId : null;
    const fHost = fHostPicked || (lvl && FACTIONS[lvl.playerFaction] ? lvl.playerFaction : ids[(Math.random() * ids.length) | 0]);
    let fGuest;
    if (lvl && !online) {
        fGuest = (lvl.botFaction && FACTIONS[lvl.botFaction] && lvl.botFaction !== fHost) ? lvl.botFaction : ids.filter((f) => f !== fHost)[0];
    } else {
        const rest = ids.filter((f) => f !== fHost);
        fGuest = rest[(Math.random() * rest.length) | 0];
    }
    const players = [null, null];
    players[hostSlot] = { faction: fHost, gold: lvl ? lvl.startGold : START_GOLD, bot: false };
    players[guestSlot] = { faction: fGuest, gold: lvl ? lvl.botStartGold : START_GOLD, bot: !online };

    const hexes = gen.hexes;
    const cities = [];
    gen.caps.forEach((p, i) => {
        const k = KEY(p[0], p[1]);
        cities.push({ q: p[0], r: p[1], key: k, owner: i, cap: i, farm: 0, wall: 0 });
        hexes[k].owner = i;
    });
    gen.neutrals.forEach((p) => {
        const k = KEY(p[0], p[1]);
        cities.push({ q: p[0], r: p[1], key: k, owner: NEUTRAL, cap: null, farm: 0, wall: 0 });
        hexes[k].owner = NEUTRAL;
    });

    /* random first move */
    const firstSlot = Math.random() < 0.5 ? 0 : 1;
    const state = {
        phase: "play", seed, turn: 1,
        current: firstSlot, firstSlot, connToSlot, players,
        hexes, cities, units: [], nextId: 1,
        explored: [{}, {}], reveal: [false, false], god: [false, false],
        winner: null, reason: "", msg: "",
        /* campaign */
        levelNum: lvl ? lvl.id : 0,
        levelName: lvl ? lvl.name : "",
        targetTurns: lvl ? (lvl.targetTurns || 0) : 0,
        botCap: lvl ? (lvl.botCap || BOT_CAP) : BOT_CAP,
        botAggro: lvl ? (typeof lvl.botAggro === "number" ? lvl.botAggro : 0.55) : 0.55,
        endless: !!(lvl && lvl.endless),
    };
    [0, 1].forEach((s) => {
        const cap = cities.find((c) => c.cap === s);
        spawnUnit(state, s, "warrior", cap.q, cap.r, false);
    });
    const neutralGuards = lvl ? lvl.neutralGuards !== false : true;
    if (neutralGuards) {
        cities.filter((c) => c.owner === NEUTRAL).forEach((c) => {
            const g = spawnUnit(state, NEUTRAL, "warrior", c.q, c.r, true);
            g.guard = true;
        });
    }
    /* level scenario extras */
    if (lvl) {
        const botSlot = hostSlot === 0 ? guestSlot : hostSlot; // guestSlot is bot in solo
        const humanSlot = hostSlot;
        if (lvl.extraEnemy > 0) placeExtraUnits(state, botSlot, lvl.extraEnemy);
        if (lvl.extraPlayer > 0) placeExtraUnits(state, humanSlot, lvl.extraPlayer);
    }
    territoryUpdate(state, 0);
    territoryUpdate(state, 1);
    beginTurn(state, firstSlot);
    updateExplored(state);
    return state;
}

/* ================= mount: rendering, input, networking ================= */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"hexa-polis"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;
    let destroyed = false;
    let sel = null;
    let cursorKey = null;
    let helpOpen = false, cheatsOpen = false, paused = false;
    let botTimer = null, botDue = 0, botRemaining = null;
    let pauseStart = 0, pauseOffset = 0;
    const clockNow = () => Date.now() - pauseOffset;
    const perfNow = () => performance.now() - pauseOffset;
    /* The guide belongs to the match, not to browser storage: show it when a
       new game begins (both local games and the host/guest room transition). */

    /* ---------- shell (UI kit): HUD + board + overlays ---------- */
    const campaignMode = !online;
    clearLegacyProgress();
    let campaign = campaignMode ? loadCampaign() : { v: 1, unlocked: 1, last: 1 };
    let campaignLevel = campaignMode ? Math.min(campaign.unlocked, Math.max(1, campaign.last || 1)) : 0;

    const factionCards = Object.keys(FACTIONS).map((id) => {
        const f = FACTIONS[id];
        return '<button class="hx-faction" type="button" data-act="pick" data-f="' + id + '">' +
            '<span class="nm"><i class="hx-dot" style="background:' + f.color + '"></i>' + f.name + "</span>" +
            "<small>" + f.bonus + "</small></button>";
    }).join("");

    const ui = createGameShell(root, {
      prefix: "hx-app",
      boardClass: "hx-panel",
      category: context.category || META.category,
      hud: {
        chips: [
          { key: "level", label: "LEVEL", el: "level" },
          { key: "turn", label: "TURN", el: "turn" },
          { key: "gold", label: "GOLD", el: "gold" },
          { key: "score", label: "SCORE" },
          { key: "best", label: "BEST", priority: "low" },
        ],
        hiddenChips: campaignMode ? ["score", "best"] : ["level", "score", "best"],
        values: { level: campaignMode ? "1" : "-", turn: "1", gold: "0" },
      },
      info: [
        { raw: '<span class="gui-chip low">UNITS <b data-el="units">0</b></span>' },
        { raw: '<span class="gui-chip low">CITIES <b data-el="cities">0</b></span>' },
        { raw: '<span class="gui-chip"><i class="hx-dot" data-el="facdot"></i><b data-el="facname">Faction</b></span>' },
        { raw: '<span class="gui-chip"><i class="hx-dot" data-el="statusdot"></i><b data-el="status">Lobby</b></span>' },
        { raw: '<span class="gui-chip" data-el="inc"></span>' },
        { raw: '<span class="gui-chip low" data-el="sub">Capture the enemy capital.</span>' },
        { raw: '<span class="gui-chip low" data-el="lvlname"></span>' },
      ],
      controls: [
        { label: "End Turn", attrs: ' data-act="end" data-el="end" title="End turn (E)"', variant: "primary" },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const main = mk("div", { class: "hx-main" }, board);
          const wrap = mk("div", { class: "hx-mapwrap" }, main);
          const map = mk("svg", { "data-el": "map", role: "img", "aria-label": "Hex realm map" }, wrap);
          for (const name of ["hexes", "cities", "units", "marks", "cursor"]) mk("g", { "data-g": name }, map);
          mk("div", { class: "hx-toast", "data-el": "toast" }, wrap);
          mk("aside", { class: "hx-side", "data-el": "side" }, main);
          return { map };
        },
      },
      overlays: {
        faction: {
          title: "Choose your faction",
          body: '<p>Capture the enemy capital to win. Spawn sides and the first move are random.</p><div class="hx-factions">' + factionCards + '</div>',
          actions: [{ label: "Surprise me", attrs: ' data-act="pick" data-f="random"' }],
        },
        wait: {
          title: "Waiting for host",
          body: "<p>The host is choosing a faction. Your spawn side will be assigned randomly.</p>",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click a unit or city to inspect it.",
              "Click a dot to move, a red ring to attack. Attacking ends that unit's turn.",
              "<b>WASD / Arrows</b> move the cursor, <b>Enter</b> acts on the cursor hex.",
              "<b>H</b> help \u00b7 <b>C</b> cheats \u00b7 <b>P</b> pause \u00b7 <b>R</b> restart \u00b7 <b>E</b> end turn \u00b7 <b>N</b> next unit",
            ] },
            { title: "Mobile", items: [
              "Tap a unit, then a highlighted hex or ring.",
              "Use the pad below the map to move the cursor and act.",
              "HUD buttons: Help, Cheats, Pause, Restart, End Turn, Exit.",
            ] },
            { title: "Rules", items: [
              "<b>Goal:</b> capture the enemy capital. If yours falls, you lose.",
              "Each turn your cities earn gold. Spend it on units, farms and walls.",
              "Move onto an undefended enemy or free city to capture it. Free cities have a guard.",
              "Units heal +" + HEAL + " hp on your city at the start of your turn.",
              "Forest: +25% defense, 2 move. Hills: +40% defense. Water &amp; mountains block.",
              "Walls give +50% defense to the unit standing in that city.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          note: "Press C to toggle \u00b7 Esc to close",
          cardActions: [
            { key: "act", value: "cheat", label: "+250 Gold", attrs: ' data-kind="gold"' },
            { key: "act", value: "cheat", label: "Heal all units", attrs: ' data-kind="heal"' },
            { key: "act", value: "cheat", label: "Reveal map", attrs: ' data-kind="reveal"' },
            { key: "act", value: "cheat", label: "Halve enemy HP", attrs: ' data-kind="weaken"' },
            { key: "act", value: "cheat", label: "God mode: OFF", attrs: ' data-kind="god" data-el="godlabel"' },
          ],
        },
        over: {
          title: '<span data-el="overtitle">Victory</span>',
          body: '<p data-el="overreason"></p><p data-el="overstats"></p><p class="hx-note" data-el="overlevel" style="margin-top:8px"></p>',
          footHTML: '<div class="gui-foot"><span class="gui-note" data-el="guestnote" hidden>Waiting for the host to restart\u2026</span><button class="gui-btn" type="button" data-act="retry" data-el="retrybtn"><span class="gui-btn-label">Retry level</span></button><button class="gui-btn gui-primary" type="button" data-act="nextlevel" data-el="nextbtn"><span class="gui-btn-label">Next level</span></button></div>',
        },
      },
      pad: {
        build(padEl, { mk }) {
          const arrowBtn = (dir, d) => {
            const btn = mk("button", { class: "gui-key", type: "button", "data-act": "pad", "data-dir": dir, "aria-label": dir }, padEl);
            const svg = mk("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, btn);
            mk("path", { d }, svg);
          };
          arrowBtn("up", "M12 19V5M6 11l6-6 6 6");
          arrowBtn("left", "M19 12H5M11 6l-6 6 6 6");
          mk("button", { class: "gui-key", type: "button", "data-act": "ok", "aria-label": "Select", text: "OK" }, padEl);
          arrowBtn("right", "M5 12h14M13 6l6 6-6 6");
          arrowBtn("down", "M12 5v14M6 13l6 6 6-6");
          mk("button", { class: "gui-key", type: "button", "data-act": "cycle", "aria-label": "Next unit", text: "NEXT" }, padEl);
          mk("button", { class: "gui-key", type: "button", "data-act": "end", "aria-label": "End turn", text: "END" }, padEl);
        },
      },
    });
    ui.app.tabIndex = 0;
    if (online) {
      const cb = root.querySelector("[data-cheats]"), pb = root.querySelector("[data-pause]"), rb = root.querySelector("[data-restart]");
      if (cb) cb.hidden = true;
      if (pb) pb.hidden = true;
      if (rb && !room.isHost) rb.hidden = true;
    }
    /* label teks pada toggle god memakai helper agar <em> tidak hilang */
    const setToggleLabel = (node, text) => {
        if (!node) return;
        const first = node.firstChild;
        if (first && first.nodeType === 3) first.nodeValue = text;
        else node.textContent = text;
    };

    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const wrap = $(".hx-app");
    const svg = $('[data-el="map"]');
    const gHex = $('[data-g="hexes"]'), gCity = $('[data-g="cities"]'),
        gUnit = $('[data-g="units"]'), gMark = $('[data-g="marks"]'), gCur = $('[data-g="cursor"]');
    const sideEl = $('[data-el="side"]'), toastEl = $('[data-el="toast"]');
    const statusEl = $('[data-el="status"]'), statusDot = $('[data-el="statusdot"]'), subEl = $('[data-el="sub"]');
    const hudTurn = $('[data-el="turn"]'), hudGold = $('[data-el="gold"]'), hudInc = $('[data-el="inc"]'),
        hudUnits = $('[data-el="units"]'), hudCities = $('[data-el="cities"]'),
        facDot = $('[data-el="facdot"]'), facName = $('[data-el="facname"]');
    const hudLevel = $('[data-el="level"]'), lvlNameEl = $('[data-el="lvlname"]');
    const endBtn = $('[data-el="end"]');
    const pauseBtn = $("[data-pause]"), cheatsBtn = $("[data-cheats]");
    const ovFaction = $('[data-ov="faction"]'), ovWait = $('[data-ov="wait"]'),
        ovHelp = $('[data-ov="help"]'), ovCheat = $('[data-ov="cheat"]'),
        ovPause = $('[data-ov="pause"]'), ovOver = $('[data-ov="over"]');
    const ovTitle = $('[data-el="overtitle"]'), ovReason = $('[data-el="overreason"]'),
        ovStats = $('[data-el="overstats"]'), againBtn = $('[data-el="again"]'), guestNote = $('[data-el="guestnote"]');
    const overLevelEl = $('[data-el="overlevel"]'), nextBtn = $('[data-el="nextbtn"]'), retryBtn = $('[data-el="retrybtn"]');
    const godLabel = $('[data-el="godlabel"]');

    /* ---------- geometry (pointy-top axial) ---------- */
    const SIZE = 30, SQ3 = Math.sqrt(3);
    const center = (q, r) => ({ x: SQ3 * SIZE * (q + r / 2), y: SIZE * 1.5 * r });
    function hexPts(cx, cy) {
        const pts = [];
        for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 180) * (60 * i - 30);
            pts.push((cx + SIZE * 0.96 * Math.cos(a)).toFixed(1) + "," + (cy + SIZE * 0.96 * Math.sin(a)).toFixed(1));
        }
        return pts.join(" ");
    }
    const TERRA = { g: "#e7efdd", f: "#d5e5cc", h: "#efe6d3", w: "#d9e8f4", m: "#e4e6ec", c: "#e7efdd" };
    const FOG = "#eef0f3";
    const TICON = {
        f: '<path d="M-7 6 L-2 -5 L3 6 Z" fill="#a7c49b"/><path d="M1 6 L6 -3 L11 6 Z" fill="#a7c49b" opacity=".7"/>',
        h: '<path d="M-9 5 Q-4 -4 1 5" fill="none" stroke="#cdbd97" stroke-width="2"/><path d="M0 5 Q5 -4 10 5" fill="none" stroke="#cdbd97" stroke-width="2"/>',
        w: '<path d="M-8 -2 Q-5 -6 -2 -2 T4 -2 T10 -2" fill="none" stroke="#a9c9e2" stroke-width="2"/><path d="M-8 5 Q-5 1 -2 5 T4 5 T10 5" fill="none" stroke="#a9c9e2" stroke-width="2"/>',
        m: '<path d="M-9 7 L-1 -8 L7 7 Z" fill="#c3c8d4"/><path d="M-4 -2 L-1 -8 L2 -2 Z" fill="#ffffff"/>',
    };

    /* ---------- small helpers ---------- */
    function mySlot() { return state && state.connToSlot ? state.connToSlot[playerIndex] : 0; }
    function hasMap() { return Boolean(state && state.hexes); }
    function myTurn() {
        return hasMap() && state.phase === "play" && state.current === mySlot() &&
            !state.players[state.current].bot && !paused;
    }
    function ownerColor(owner) {
        if (owner === NEUTRAL) return "#94a3b8";
        return FACTIONS[state.players[owner].faction].color;
    }
    function ownerName(owner) {
        if (owner === NEUTRAL) return "Free City";
        return FACTIONS[state.players[owner].faction].name;
    }
    function selUnit() {
        return sel && sel.type === "unit" && hasMap() ? byId(state, sel.id) : null;
    }
    function myCapital() {
        return hasMap() ? state.cities.find((c) => c.cap === mySlot()) : null;
    }

    function fitView() {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        Object.keys(state.hexes).forEach((k) => {
            const h = state.hexes[k], c = center(h.q, h.r);
            x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x);
            y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y);
        });
        const pw = (SQ3 * SIZE) / 2 + 6, ph = SIZE + 22;
        const vx = x0 - pw, vy = y0 - ph, vw = x1 - x0 + 2 * pw, vh = y1 - y0 + 2 * ph;
        svg.setAttribute("viewBox", vx.toFixed(1) + " " + vy.toFixed(1) + " " + vw.toFixed(1) + " " + vh.toFixed(1));
        svg.style.aspectRatio = Math.round(vw) + " / " + Math.round(vh);
    }

    /* ---------- svg builders ---------- */
    function citySVG(c) {
        const col = ownerColor(c.owner);
        let s = "";
        if (c.wall > 0) s += '<rect x="-11" y="10" width="22" height="3" rx="1.5" fill="#94a3b8"/>';
        s += '<rect x="-9" y="-9" width="18" height="18" rx="4" fill="' + col + '"/>';
        s += '<rect x="-2" y="1" width="4" height="8" rx="1" fill="#ffffff"/>';
        if (c.cap !== null) {
            s += '<path d="M0 -9 V-16" stroke="' + col + '" stroke-width="1.5"/>';
            s += '<path d="M0 -16 L7 -13.5 L0 -11 Z" fill="' + col + '"/>';
        }
        return s;
    }
    function unitSVG(u) {
        const col = ownerColor(u.owner);
        let s = '<circle r="11" fill="#ffffff" stroke="' + col + '" stroke-width="2.5"/>';
        if (u.fresh && u.owner !== NEUTRAL)
            s += '<circle r="14" fill="none" stroke="' + col + '" stroke-width="1.2" stroke-dasharray="3 3" opacity=".6"/>';
        s += '<text y="3.5" text-anchor="middle" font-size="10" font-weight="700" fill="' + col + '">' + UNITS[u.kind].glyph + "</text>";
        const w = Math.max(0, (u.hp / u.maxHp) * 20);
        const hpCol = u.owner === mySlot() ? "#10b981" : u.owner === NEUTRAL ? "#94a3b8" : "#ef4444";
        s += '<rect x="-10" y="13" width="20" height="2.5" rx="1.25" fill="#e5e7eb"/>';
        s += '<rect x="-10" y="13" width="' + w.toFixed(1) + '" height="2.5" rx="1.25" fill="' + hpCol + '"/>';
        return s;
    }
    function hexOutline(q, r, col, w, dash, op) {
        const c = center(q, r);
        return '<polygon points="' + hexPts(c.x, c.y) + '" fill="none" stroke="' + col +
            '" stroke-width="' + w + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : "") +
            (op != null ? ' opacity="' + op + '"' : "") + "/>";
    }
    function ringAt(q, r, col, dash) {
        const c = center(q, r);
        return '<circle cx="' + c.x.toFixed(1) + '" cy="' + c.y.toFixed(1) +
            '" r="15" fill="none" stroke="' + col + '" stroke-width="2.5"' +
            (dash ? ' stroke-dasharray="' + dash + '"' : "") + "/>";
    }

    /* ---------- marks & cursor ---------- */
    function marksHTML(vis) {
        if (!hasMap()) return "";
        let s = "";
        const u = selUnit();
        const me = mySlot();
        if (u && u.owner === me && state.phase === "play") {
            s += hexOutline(u.q, u.r, "#111827", 2.5);
            if (myTurn() && !u.acted) {
                const reach = !u.moved ? unitReach(state, [u.q, u.r], moveOf(state, u), me) : [];
                reach.forEach((p) => {
                    const c = center(p[0], p[1]);
                    s += '<circle cx="' + c.x.toFixed(1) + '" cy="' + c.y.toFixed(1) + '" r="3.5" fill="#111827" opacity=".3"/>';
                });
                const rng = UNITS[u.kind].range;
                state.units.forEach((t) => {
                    if (t.owner === me || !vis[KEY(t.q, t.r)]) return;
                    if (hexDist([u.q, u.r], [t.q, t.r]) > rng) return;
                    s += ringAt(t.q, t.r, "#ef4444");
                });
                if (!u.moved) {
                    reach.forEach((p) => {
                        const c = cityAt(state, KEY(p[0], p[1]));
                        if (c && c.owner !== me) s += ringAt(c.q, c.r, "#10b981", "3 3");
                    });
                }
            }
        }
        if (sel && sel.type === "city" && state.hexes[sel.key]) {
            const h = state.hexes[sel.key];
            s += hexOutline(h.q, h.r, "#111827", 2.5);
        }
        return s;
    }
    function renderCursor() {
        if (!hasMap() || !cursorKey || !state.hexes[cursorKey]) { gCur.innerHTML = ""; return; }
        const h = state.hexes[cursorKey];
        gCur.innerHTML = hexOutline(h.q, h.r, "#111827", 2, "4 4", 0.35);
    }

    /* ---------- side panel ---------- */
    function barHTML(cur, max, color) {
        const pct = Math.max(0, Math.min(100, (cur / max) * 100));
        return '<div class="hx-bar"><i style="width:' + pct.toFixed(0) + "%;background:" + color + '"></i></div>';
    }
    function statRow(label, val) {
        return '<div class="hx-stat"><span>' + label + "</span><b>" + val + "</b></div>";
    }
    function legendHTML() {
        const rows = [
            [TERRA.g, "Grass — open ground"],
            [TERRA.f, "Forest — +25% def, 2 move"],
            [TERRA.h, "Hills — +40% def"],
            [TERRA.w, "Water — impassable"],
            [TERRA.m, "Mountain — impassable"],
        ];
        let s = '<div class="hx-legend">';
        rows.forEach((rw) => { s += '<div class="hx-leg"><i style="background:' + rw[0] + '"></i><span>' + rw[1] + "</span></div>"; });
        return s + "</div>";
    }
    function overviewHTML() {
        if (!hasMap()) return '<div class="hx-ptitle">Hexa Polis</div><div class="hx-note">Choose a faction to begin.</div>';
        const me = mySlot();
        const f = FACTIONS[state.players[me].faction];
        let s = '<div class="hx-ptitle">Your realm</div>';
        s += '<div class="hx-note"><b style="color:' + f.color + '">' + f.name + "</b> — " + f.bonus + "</div>";
        s += '<div class="hx-grid">' + statRow("Income", "+" + incomeOf(state, me) + "g") +
            statRow("Units", unitsOf(state, me).length) + "</div>";
        s += legendHTML();
        s += '<div class="hx-note">Select a unit or city. Press <b>H</b> for help.</div>';
        return s;
    }
    function unitHTML(u) {
        const me = mySlot();
        const spec = UNITS[u.kind];
        const th = state.hexes[KEY(u.q, u.r)];
        const city = cityAt(state, KEY(u.q, u.r));
        const mul = terrainMul(th.t) * (city && city.owner === u.owner && city.wall > 0 ? WALL_MUL : 1);
        let s = '<div class="hx-ptitle">' + spec.label + " — " + ownerName(u.owner) + "</div>";
        s += barHTML(u.hp, u.maxHp, u.owner === me ? "#10b981" : "#ef4444");
        s += '<div class="hx-grid">' +
            statRow("HP", u.hp + "/" + u.maxHp) +
            statRow("ATK", atkOf(state, u)) +
            statRow("DEF", spec.def + (mul > 1 ? " ×" + mul.toFixed(2).replace(/0$/, "") : "")) +
            statRow("MOVE", moveOf(state, u)) +
            statRow("RANGE", spec.range) +
            statRow("COST", spec.cost + "g") + "</div>";
        if (u.owner === me) {
            const status = u.fresh ? "Ready next turn"
                : u.acted ? "Done for this turn"
                    : u.moved ? "Moved — can still attack"
                        : "Ready — move and attack";
            s += '<div class="hx-note">' + status + ".</div>";
            if (city && city.owner === me)
                s += '<div class="hx-note">On your city: heals +' + HEAL + " hp each turn.</div>";
        } else if (u.guard) {
            s += '<div class="hx-note">A free-city guard. Defeat it, then move in to capture.</div>';
        }
        return s;
    }
    function cityHTML(c) {
        const me = mySlot();
        if (c.owner === me) {
            const f = state.players[me].faction;
            const inc = (c.cap === me ? CAP_INCOME : CITY_INCOME) + c.farm + (f === "imperia" ? 1 : 0);
            let s = '<div class="hx-ptitle">' + (c.cap !== null ? "Your capital" : "Your city") + "</div>";
            s += '<div class="hx-note">+' + inc + " gold per turn. Train and build here.</div>";
            const spotFree = Boolean(freeSpotNear(state, c));
            const can = myTurn();
            s += '<div class="hx-ptitle">Train (ready next turn)</div><div class="hx-train">';
            Object.keys(UNITS).forEach((k) => {
                const spec = UNITS[k];
                const ok = can && spotFree && state.players[me].gold >= spec.cost;
                s += '<button class="hx-btn" type="button" data-act="train" data-k="' + k + '"' + (ok ? "" : " disabled") + ">" +
                    spec.label + "<small>" + spec.cost + "g</small></button>";
            });
            s += "</div>";
            if (!spotFree) s += '<div class="hx-note">No free tile near this city.</div>';
            s += '<div class="hx-ptitle">Build</div>';
            Object.keys(BUILDINGS).forEach((bk) => {
                const b = BUILDINGS[bk], lvl = c[bk];
                const cost = b.base * (lvl + 1);
                const maxed = lvl >= b.max;
                const ok = can && !maxed && state.players[me].gold >= cost;
                s += '<div class="hx-brow"><div><b>' + b.label + "</b> Lv " + lvl + "<small>" + b.effect + "</small></div>" +
                    '<button class="hx-btn" type="button" data-act="build" data-b="' + bk + '"' + (ok ? "" : " disabled") + ">" +
                    (maxed ? "Max" : cost + "g") + "</button></div>";
            });
            return s;
        }
        const guard = unitAt(state, c.key);
        let s = '<div class="hx-ptitle">' + (c.cap !== null ? "Enemy capital" : c.owner === NEUTRAL ? "Free city" : "Rival city") +
            " — " + ownerName(c.owner) + "</div>";
        s += '<div class="hx-note">' + (guard ? "Defended by a " + UNITS[guard.kind].label.toLowerCase() + ". Defeat it first." : "Undefended — move a unit in to capture it.") + "</div>";
        if (c.wall > 0) s += '<div class="hx-note">Walls: +50% defense for its garrison.</div>';
        if (c.cap !== null) s += '<div class="hx-note">Capture this capital to win the war.</div>';
        return s;
    }
    function panelHTML() {
        if (!hasMap()) return overviewHTML();
        if (sel && sel.type === "unit") {
            const u = byId(state, sel.id);
            if (u) return unitHTML(u);
        }
        if (sel && sel.type === "city") {
            const c = cityAt(state, sel.key);
            if (c) return cityHTML(c);
        }
        return overviewHTML();
    }

    /* ---------- render ---------- */
    function render() {
        if (destroyed) return;
        const has = hasMap();
        const me = mySlot();
        const fac = has ? FACTIONS[state.players[me].faction] : null;
        wrap.style.setProperty("--accent", fac ? fac.color : "#3b82f6");

        let st = "Lobby", dot = "#9ca3af";
        if (has && state.phase === "play") {
            if (state.current === me) { st = "Your move"; dot = fac.color; }
            else {
                const p = state.players[state.current];
                st = FACTIONS[p.faction].name + (p.bot ? " is moving…" : " — opponent's move");
                dot = FACTIONS[p.faction].color;
            }
        } else if (has && state.phase === "over") {
            st = state.winner === me ? "Victory" : "Defeat";
            dot = state.winner === me ? "#10b981" : "#ef4444";
        }
        statusEl.textContent = st;
        statusDot.style.background = dot;
        if (has) {
            const cap = state.cities.find((c) => c.cap === me);
            const lvlTag = (campaignMode && state.levelNum) ? ("Level " + state.levelNum + (state.levelName ? " — " + state.levelName : "") + ". ") : "";
            subEl.textContent = lvlTag + "You are " + fac.name + " — " + compass(cap.q, cap.r) + " spawn. " + fac.bonus;
        } else {
            if (campaignMode) {
                const ld = getLevelDef(campaignLevel);
                subEl.textContent = "Level " + ld.id + (ld.name ? " — " + ld.name : "") + ". Capture the enemy capital.";
            } else {
                subEl.textContent = "Capture the enemy capital.";
            }
        }

        if (has) {
            fitView();
            const vis = visibleNow(state, me);
            const explored = state.explored[me];
            gHex.innerHTML = Object.keys(state.hexes).map((k) => {
                const h = state.hexes[k], ex = Boolean(explored[k]), c = center(h.q, h.r);
                let s = '<g data-key="' + k + '">';
                s += '<polygon points="' + hexPts(c.x, c.y) + '" fill="' + (ex ? TERRA[h.t] : FOG) +
                    '" stroke="' + (ex ? "#f6f7f9" : "#e8eaef") + '" stroke-width="2"/>';
                if (ex) {
                    if (TICON[h.t])
                        s += '<g transform="translate(' + c.x.toFixed(1) + "," + c.y.toFixed(1) + ')">' + TICON[h.t] + "</g>";
                    if (h.owner !== null) {
                        const col = ownerColor(h.owner);
                        s += '<polygon points="' + hexPts(c.x, c.y) + '" fill="' + col + '" fill-opacity=".12" stroke="' + col + '" stroke-opacity=".45" stroke-width="1.6"/>';
                    }
                }
                return s + "</g>";
            }).join("");
            gCity.innerHTML = state.cities.filter((c) => explored[c.key]).map((c) => {
                const cc = center(c.q, c.r);
                return '<g data-key="' + c.key + '" transform="translate(' + cc.x.toFixed(1) + "," + cc.y.toFixed(1) + ')">' + citySVG(c) + "</g>";
            }).join("");
            gUnit.innerHTML = state.units.filter((u) => u.owner === me || vis[KEY(u.q, u.r)]).map((u) => {
                const c = center(u.q, u.r);
                const cls = u.acted && u.moved && !u.guard ? "hx-done" : "";
                return '<g class="' + cls + '" data-key="' + KEY(u.q, u.r) + '" transform="translate(' + c.x.toFixed(1) + "," + (c.y - 2).toFixed(1) + ')">' + unitSVG(u) + "</g>";
            }).join("");
            gMark.innerHTML = marksHTML(vis);
            renderCursor();
            hudTurn.textContent = String(state.turn);
            hudGold.textContent = String(state.players[me].gold);
            hudInc.textContent = "+" + incomeOf(state, me) + "/turn";
            hudUnits.textContent = String(unitsOf(state, me).length);
            hudCities.textContent = String(citiesOf(state, me).length);
            facDot.style.background = fac.color;
            facName.textContent = fac.name;
            if (hudLevel) hudLevel.textContent = String(state.levelNum || campaignLevel || "-");
            if (lvlNameEl) {
                if (campaignMode && state.levelNum) {
                    const par = state.targetTurns ? (" · Par " + state.targetTurns + "t") : "";
                    lvlNameEl.textContent = "L" + state.levelNum + (state.endless ? "+" : "") + " " + (state.levelName || "") + par;
                    lvlNameEl.hidden = false;
                } else { lvlNameEl.textContent = ""; lvlNameEl.hidden = true; }
            }
            toastEl.textContent = state.msg || "Select a unit or city.";
        } else {
            gHex.innerHTML = ""; gCity.innerHTML = ""; gUnit.innerHTML = ""; gMark.innerHTML = ""; gCur.innerHTML = "";
            hudTurn.textContent = "0"; hudGold.textContent = "0"; hudInc.textContent = "";
            hudUnits.textContent = "0"; hudCities.textContent = "0";
            facDot.style.background = "#9ca3af"; facName.textContent = "None";
            if (hudLevel) hudLevel.textContent = campaignMode ? String(campaignLevel) : "-";
            if (lvlNameEl) {
                if (campaignMode) {
                    const ld = getLevelDef(campaignLevel);
                    lvlNameEl.textContent = "L" + ld.id + " " + (ld.name || "") + (ld.targetTurns ? " · Par " + ld.targetTurns + "t" : "");
                    lvlNameEl.hidden = false;
                } else { lvlNameEl.textContent = ""; lvlNameEl.hidden = true; }
            }
            toastEl.textContent = "";
        }

        endBtn.disabled = !myTurn();
        sideEl.innerHTML = panelHTML();

        /* Overlays suppress each other: help > cheats > pause > result. */
        const canPick = Boolean(state && state.phase === "lobby" && (!online || room.isHost));
        ovFaction.hidden = !canPick || cheatsOpen || helpOpen || paused;
        ovWait.hidden = !(online && !room.isHost && (!state || state.phase === "lobby")) ||
            cheatsOpen || helpOpen || paused;
        ovHelp.hidden = !helpOpen;
        if (ovCheat) ovCheat.hidden = !cheatsOpen || helpOpen;
        ovPause.hidden = !paused || cheatsOpen || helpOpen;
        const over = Boolean(state && state.phase === "over");
        ovOver.hidden = !over || cheatsOpen || helpOpen || paused;
        if (over) {
            const win = state.winner === me;
            ovTitle.textContent = win ? "Victory" : "Defeat";
            ovTitle.style.color = win ? "#10b981" : "#ef4444";
            ovReason.textContent = state.reason;
            const par = state.targetTurns ? (" / Par " + state.targetTurns) : "";
            ovStats.textContent = "Turns: " + state.turn + par + " · Cities: " + citiesOf(state, me).length +
                " · Units: " + unitsOf(state, me).length + " · Gold: " + state.players[me].gold;
            if (overLevelEl) {
                if (campaignMode && state.levelNum) {
                    const nextN = state.levelNum + 1;
                    const cleared = win ? ("Cleared Level " + state.levelNum + "!") : ("Level " + state.levelNum + " failed.");
                    const nextInfo = win ? (nextN > 100 ? " Endless level " + nextN + " unlocked." : " Level " + nextN + " unlocked.") : " Retry to advance.";
                    overLevelEl.textContent = cleared + nextInfo;
                    overLevelEl.hidden = false;
                } else { overLevelEl.textContent = ""; overLevelEl.hidden = true; }
            }
            if (nextBtn) {
                nextBtn.hidden = !campaignMode || (online && !room.isHost) || !win;
                const lbl = nextBtn.querySelector(".gui-btn-label");
                if (lbl && campaignMode && state.levelNum) lbl.textContent = state.levelNum >= 100 ? "Next endless" : "Next level";
            }
            if (retryBtn) {
                retryBtn.hidden = online && !room.isHost;
                const lbl = retryBtn.querySelector(".gui-btn-label");
                if (lbl) lbl.textContent = campaignMode ? "Retry level" : "Play again";
            }
            if (againBtn) againBtn.hidden = online && !room.isHost;
            if (guestNote) guestNote.hidden = !(online && !room.isHost);
        }
        if (godLabel && has) {
            setToggleLabel(godLabel, "God mode: " + (state.god[me] ? "ON" : "OFF"));
            godLabel.classList.toggle("on", Boolean(state.god[me]));
            const em = godLabel.querySelector("em");
            if (em) em.textContent = state.god[me] ? "ON" : "OFF";
        }
        if (cheatsBtn) cheatsBtn.classList.toggle("on", cheatsOpen);
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";
        }
    }

    function toggleHelp(on) {
        const wasOpen = helpOpen;
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
        /* Bot menunggu sampai pemain selesai membaca panduan. */
        if (wasOpen && !helpOpen) scheduleBot();
    }

    function togglePause(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) {
            pauseStart = perfNow();
            clearBotTimer();
        } else {
            pauseOffset += perfNow() - pauseStart;
            pauseStart = 0;
            const wait = botRemaining;
            botRemaining = null;
            if (wait !== null) scheduleBot(wait);
        }
        render();
    }

    /* ---------- networking / action flow ---------- */
    function publish() {
        render();
        if (online && room.isHost && state) room.publishState(state).catch(console.warn);
    }
    /* Pause-aware bot timer: store the Date.now() due anchor, freeze the
       remaining delay on pause and replay only that remainder on resume. */
    function clearBotTimer() {
        if (!botTimer) return;
        clearTimeout(botTimer);
        botTimer = null;
        botRemaining = Math.max(0, botDue - clockNow());
        botDue = 0;
    }
    function scheduleBot(wait) {
        if (destroyed || online || paused || helpOpen || botTimer) return;
        if (!state || state.phase !== "play" || !state.players[state.current].bot) return;
        const ms = typeof wait === "number" ? wait : 750;
        botTimer = setTimeout(() => {
            botTimer = null; botDue = 0;
            if (destroyed || paused || helpOpen || !state || state.phase !== "play") return;
            const s = state.current;
            if (!state.players[s].bot) return;
            state.msg = botTurn(state, s);
            checkEnd(state);
            if (state.phase !== "over") {
                passTurn(state);
                updateExplored(state);
                checkEnd(state);
            }
            publish();
            scheduleBot();
        }, ms);
        botDue = clockNow() + ms;
    }
    function saveCampaignWin() {
        if (!campaignMode || !state || state.phase !== "over") return;
        const me = mySlot();
        if (state.winner !== me || !state.levelNum) return;
        const next = Math.max(campaign.unlocked, state.levelNum + 1);
        campaign.unlocked = next;
        campaign.last = next;
        campaignLevel = next;
        saveCampaign(campaign);
    }

    function finish() {
        updateExplored(state);
        checkEnd(state);
        if (state && state.phase === "over") saveCampaignWin();
        publish();
        scheduleBot();
    }

    function startCampaignLevel(levelNum, factionId, showHelp) {
        const def = campaignMode ? getLevelDef(levelNum) : null;
        campaignLevel = campaignMode ? Math.max(1, levelNum | 0) : 0;
        if (campaignMode) { campaign.last = campaignLevel; saveCampaign(campaign); }
        state = newGame(factionId, online, def);
        const who = FACTIONS[state.players[state.firstSlot].faction].name;
        const lvlMsg = (campaignMode && state.levelNum) ? ("Level " + state.levelNum + ": " + (state.levelName || "Campaign") + ". ") : "";
        state.msg = lvlMsg + who + " moves first.";
        sel = null; cursorKey = null; cheatsOpen = false;
        helpOpen = !!showHelp;
        finish();
    }

    function applyAction(action, actor) {
        if (destroyed || !state || !action) return;
        if (paused && action.type !== "restart" && action.type !== "retry" && action.type !== "nextlevel") return;
        const slot = state.connToSlot ? state.connToSlot[actor] : 0;

        if (action.type === "start") {
            if (actor !== 0 || state.phase !== "lobby") return;
            startCampaignLevel(campaignMode ? campaignLevel : 0, action.faction, true);
            return;
        }
        if (action.type === "retry") {
            if (actor !== 0) return;
            if (online) { applyAction({ type: "restart" }, actor); return; }
            clearBotTimer(); botRemaining = null;
            paused = false; pauseStart = 0; pauseOffset = 0;
            const lvl = (state && state.levelNum) ? state.levelNum : (campaignLevel || 1);
            startCampaignLevel(lvl, null, false);
            return;
        }
        if (action.type === "nextlevel") {
            if (actor !== 0) return;
            if (online || !campaignMode) return;
            clearBotTimer(); botRemaining = null;
            paused = false; pauseStart = 0; pauseOffset = 0;
            const next = (state && state.levelNum) ? state.levelNum + 1 : (campaignLevel + 1);
            campaignLevel = Math.max(1, next);
            campaign.unlocked = Math.max(campaign.unlocked, campaignLevel);
            campaign.last = campaignLevel;
            saveCampaign(campaign);
            startCampaignLevel(campaignLevel, null, false);
            return;
        }
        if (action.type === "restart") {
            if (actor !== 0) return;
            clearBotTimer(); botRemaining = null;
            paused = false; pauseStart = 0; pauseOffset = 0;
            state = makeLobby();
            sel = null; cursorKey = null; helpOpen = false; cheatsOpen = false;
            publish();
            return;
        }
        if (state.phase !== "play") return;
        if (action.type === "cheat") {
            if (online) return;
            applyCheat(state, slot, action.kind);
            finish();
            return;
        }
        if (state.current !== slot || state.players[slot].bot) return;

        if (action.type === "move") {
            const u = byId(state, action.id);
            if (!u || u.owner !== slot || u.moved || u.acted) return;
            const reach = unitReach(state, [u.q, u.r], moveOf(state, u), slot);
            if (!reach.some((p) => p[0] === action.q && p[1] === action.r)) return;
            u.q = action.q; u.r = action.r; u.moved = true;
            const c = cityAt(state, KEY(u.q, u.r));
            if (c && c.owner !== slot) {
                captureCity(state, c, slot);
                u.acted = true;
                state.msg = c.cap !== null ? "Enemy capital captured!" : "City captured! Its buildings are yours.";
            } else state.msg = "Moved.";
        } else if (action.type === "attack") {
            const u = byId(state, action.id), t = byId(state, action.targetId);
            if (!u || !t || u.owner !== slot || u.acted || t.owner === slot || t.hp <= 0) return;
            if (hexDist([u.q, u.r], [t.q, t.r]) > UNITS[u.kind].range) return;
            if (!visibleNow(state, slot)[KEY(t.q, t.r)]) return;
            const res = resolveStrike(state, u, t);
            state.msg = res.slain ? "Enemy destroyed for " + res.dealt + " damage."
                : "Hit " + res.dealt + (res.counter ? ", took " + res.counter + " back" : "") + ".";
            if (res.attackerSlain) state.msg += " Your unit fell.";
        } else if (action.type === "train") {
            const c = cityAt(state, action.key);
            const spec = UNITS[action.kind];
            if (!c || !spec || c.owner !== slot) return;
            if (state.players[slot].gold < spec.cost) { state.msg = "Not enough gold."; publish(); return; }
            const spot = freeSpotNear(state, c);
            if (!spot) { state.msg = "No free tile near this city."; publish(); return; }
            state.players[slot].gold -= spec.cost;
            spawnUnit(state, slot, action.kind, spot[0], spot[1], true);
            state.msg = spec.label + " ready next turn.";
        } else if (action.type === "build") {
            const c = cityAt(state, action.key);
            const b = BUILDINGS[action.b];
            if (!c || !b || c.owner !== slot || c[action.b] >= b.max) return;
            const cost = b.base * (c[action.b] + 1);
            if (state.players[slot].gold < cost) { state.msg = "Not enough gold."; publish(); return; }
            state.players[slot].gold -= cost;
            c[action.b] += 1;
            state.msg = b.label + " built (Lv " + c[action.b] + ").";
        } else if (action.type === "end") {
            passTurn(state);
            state.msg = FACTIONS[state.players[state.current].faction].name + " to move.";
            sel = null;
        } else return;

        finish();
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, playerIndex);
    }

    /* ---------- input: pointer ---------- */
    function handleHexClick(key) {
        if (destroyed || helpOpen || cheatsOpen || paused) return;
        if (!hasMap() || !state.hexes[key]) { sel = null; render(); return; }
        cursorKey = key;
        const hex = state.hexes[key];
        const u = selUnit();
        const target = unitAt(state, key);
        const city = cityAt(state, key);
        const me = mySlot();
        const vis = visibleNow(state, me);
        if (myTurn() && u && u.owner === me && !u.acted) {
            const d = hexDist([u.q, u.r], [hex.q, hex.r]);
            if (target && target.owner !== me && d <= UNITS[u.kind].range && vis[key]) {
                submitAction({ type: "attack", id: u.id, targetId: target.id });
                return;
            }
            if (!target && !u.moved) {
                const reach = unitReach(state, [u.q, u.r], moveOf(state, u), me);
                if (reach.some((p) => KEY(p[0], p[1]) === key)) {
                    submitAction({ type: "move", id: u.id, q: hex.q, r: hex.r });
                    return;
                }
            }
        }
        if (target && (target.owner === me || vis[key])) { sel = { type: "unit", id: target.id }; render(); return; }
        if (city && (city.owner === me || state.explored[me][key])) { sel = { type: "city", key }; render(); return; }
        sel = null;
        render();
    }

    function moveCursorDir(dir) {
        if (!hasMap()) return;
        const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
        if (!d) return;
        let base = cursorKey && state.hexes[cursorKey] ? cursorKey : null;
        if (!base) { const c = myCapital(); base = c ? c.key : Object.keys(state.hexes)[0]; }
        const p = base.split(",").map(Number);
        const tq = p[0] + d[0], tr = p[1] + d[1];
        if (state.hexes[KEY(tq, tr)]) cursorKey = KEY(tq, tr);
        else {
            let best = null, bd = Infinity;
            Object.keys(state.hexes).forEach((k) => {
                const h = state.hexes[k];
                const dd = hexDist([h.q, h.r], [tq, tr]);
                if (dd < bd) { bd = dd; best = k; }
            });
            if (best) cursorKey = best;
        }
        renderCursor();
    }

    function cycleUnit() {
        if (!hasMap()) return;
        const list = unitsOf(state, mySlot());
        if (!list.length) return;
        let i = -1;
        if (sel && sel.type === "unit") i = list.findIndex((u) => u.id === sel.id);
        const u = list[(i + 1) % list.length];
        sel = { type: "unit", id: u.id };
        cursorKey = KEY(u.q, u.r);
        render();
    }

    function handleClick(event) {
        if (destroyed) return;
        const t = event.target;
        const closest = (s) => (t.closest ? t.closest(s) : null);
        if (closest("[data-exit]")) { onExit(); return; }
        if (closest("[data-help]")) { toggleHelp(); focusWrap(); return; }
        if (closest("[data-help-close]")) { toggleHelp(false); focusWrap(); return; }
        if (closest("[data-cheats]")) {
            if (!online) { cheatsOpen = !cheatsOpen; if (cheatsOpen) helpOpen = false; render(); }
            focusWrap(); return;
        }
        if (closest("[data-cheat-close]")) { cheatsOpen = false; render(); focusWrap(); return; }
        if (closest("[data-pause]")) { togglePause(); focusWrap(); return; }
        if (closest("[data-resume]")) { togglePause(false); focusWrap(); return; }
        if (closest("[data-restart]")) { submitAction({ type: "restart" }); focusWrap(); return; }
        const actEl = closest("[data-act]");
        if (actEl) {
            const act = actEl.dataset.act;
            if (helpOpen || paused) return;
            if (cheatsOpen && act !== "cheat") return;
            if (act === "pick") submitAction({ type: "start", faction: actEl.dataset.f });
            else if (act === "end") { if (myTurn()) submitAction({ type: "end" }); }
            else if (act === "cheat") submitAction({ type: "cheat", kind: actEl.dataset.kind });
            else if (act === "train") { if (sel && sel.type === "city") submitAction({ type: "train", key: sel.key, kind: actEl.dataset.k }); }
            else if (act === "build") { if (sel && sel.type === "city") submitAction({ type: "build", key: sel.key, b: actEl.dataset.b }); }
            else if (act === "pad") moveCursorDir(actEl.dataset.dir);
            else if (act === "ok") { if (cursorKey) handleHexClick(cursorKey); }
            else if (act === "cycle") cycleUnit();
            else if (act === "retry") submitAction({ type: "retry" });
            else if (act === "nextlevel") submitAction({ type: "nextlevel" });
            return;
        }
        if (helpOpen || cheatsOpen || paused) return;
        const keyEl = closest("[data-key]");
        if (keyEl) handleHexClick(keyEl.getAttribute("data-key"));
    }

    /* ---------- input: keyboard ---------- */
    function onKey(e) {
        if (destroyed || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key, code = e.code || "";
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        /* priority: help -> cheats -> pause -> escape -> restart -> game actions */
        if (code === "KeyH" || k === "h" || k === "H" || k === "?") {
            if (!e.repeat) toggleHelp();
            e.preventDefault(); return;
        }
        if (code === "KeyC" || k === "c" || k === "C") {
            if (!e.repeat && !online && !helpOpen) { cheatsOpen = !cheatsOpen; render(); }
            e.preventDefault(); return;
        }
        if (code === "KeyP" || k === "p" || k === "P") {
            if (!e.repeat && !helpOpen && !cheatsOpen) togglePause();
            e.preventDefault(); return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else if (paused) togglePause(false);
            else { sel = null; render(); }
            e.preventDefault(); return;
        }
        if (code === "KeyR" || k === "r" || k === "R") {
            if (!e.repeat && !helpOpen && !cheatsOpen && (!online || room.isHost))
                submitAction({ type: "restart" });
            e.preventDefault(); return;
        }
        if (tag === "BUTTON") return; /* native Enter/Space on HUD buttons */
        if (helpOpen || cheatsOpen || paused) { e.preventDefault(); return; }
        if (!hasMap() || state.phase !== "play") return;
        const dirs = {
            ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
            w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right",
        };
        if (dirs[k]) { moveCursorDir(dirs[k]); e.preventDefault(); return; }
        if (k === "Enter" || k === " ") { if (cursorKey) handleHexClick(cursorKey); e.preventDefault(); return; }
        if (k === "e" || k === "E") { if (myTurn()) submitAction({ type: "end" }); e.preventDefault(); return; }
        if (k === "n" || k === "N") { cycleUnit(); e.preventDefault(); return; }
    }

    function onHover(e) {
        if (destroyed || !hasMap()) return;
        const g = e.target.closest ? e.target.closest("[data-key]") : null;
        if (g) {
            const k = g.getAttribute("data-key");
            if (k !== cursorKey) { cursorKey = k; renderCursor(); }
        }
    }
    function focusWrap() { try { wrap.focus({ preventScroll: true }); } catch (_) { wrap.focus(); } }

    /* ---------- boot & wiring ---------- */
    root.addEventListener("click", handleClick);
    wrap.addEventListener("keydown", onKey);
    wrap.addEventListener("pointerdown", focusWrap);
    svg.addEventListener("pointermove", onHover);

    if (online) {
        room.onRoom((nextRoom) => { if (destroyed) return; roomData = nextRoom; render(); });
        if (room.isHost) {
            state = makeLobby();
            publish();
            room.onAction((action) => { if (!destroyed) applyAction(action, 1); });
        } else {
            room.onState((nextState) => {
                if (destroyed) return;
                const wasLobby = !state || state.phase === "lobby";
                state = nextState;
                if (wasLobby && state && state.phase === "play") {
                    sel = null; cursorKey = null; cheatsOpen = false; helpOpen = true;
                }
                render();
            });
        }
    } else {
        state = makeLobby();
        render();
    }
    focusWrap();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"hexa-polis"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            wrap.removeEventListener("keydown", onKey);
            wrap.removeEventListener("pointerdown", focusWrap);
            svg.removeEventListener("pointermove", onHover);
            clearBotTimer();
            botRemaining = null;
            root.replaceChildren();
        },
    };
}