/* ==== GAME: carrom.js ==== */
/* Minimal Carrom — new template (META + mount).
   Fixed coin layout, no tutorial, cheat overlay (AI mode only),
   virtual buttons + keyboard + slingshot drag, random first turn,
   random side assignment in room mode. */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- carrom (.ca-) ---- */
.game-app[data-carrom].game-fill{gap:10px}
.game-app[data-carrom] > .ca-board[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:0;width:min(100%,520px);margin:0 auto;padding:8px;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft)}
.game-app[data-carrom] > .ca-board[data-board]:has(.gui-board-top){padding-top:64px}
.game-app[data-carrom] > .ca-board[data-board] .gui-board-top{z-index:3}
.game-app[data-carrom] > .ca-board[data-board] .gui-ov{z-index:4}
.game-app[data-carrom] > .ca-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.ca-svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%;touch-action:none;user-select:none;-webkit-user-select:none}
.ca-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none;background:var(--gui-muted)}
.ca-dot-w{background:#fff;box-shadow:inset 0 0 0 1px #b9b3a6}
.ca-dot-b{background:#2b2f36}
.ca-chip.on{border-color:var(--gui-accent);color:var(--gui-ink)}
.ca-note{max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ca-pop{font:800 13px/1 ui-monospace,SFMono-Regular,Menlo,monospace;fill:var(--gui-ink);paint-order:stroke;stroke:var(--gui-surface);stroke-width:3px;pointer-events:none}
.ca-over-title.win{color:var(--gui-green)}
.ca-over-title.lose{color:var(--gui-red)}
.ca-over-sub{margin:0;font:600 11px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.game-app[data-carrom] .gui-pad.custom-pad{display:none;margin-top:2px;justify-content:center;flex-wrap:wrap;gap:10px}
.game-app[data-carrom].touch .gui-pad.custom-pad{display:flex}
.ca-controls{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:10px;width:100%}
.ca-controls.off{opacity:.45;pointer-events:none}
.ca-group{display:inline-flex;flex-direction:column;align-items:center;gap:5px}
.ca-lab{font:700 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--gui-muted)}
.ca-btns{display:inline-flex;align-items:center;gap:4px}
.ca-btn{display:grid;place-items:center;min-width:44px;min-height:44px;padding:0;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);cursor:pointer;touch-action:manipulation}
.ca-btn:hover{border-color:var(--gui-accent);color:var(--gui-accent)}
.ca-btn svg{display:block;width:15px;height:15px}
.ca-meter{display:block;width:84px;height:8px;border-radius:999px;background:var(--gui-line);overflow:hidden}
.ca-meter i{display:block;height:100%;width:55%;background:var(--gui-accent);transition:width .12s linear}
.ca-shoot{min-height:44px;padding:0 22px;border:1px solid var(--gui-accent);border-radius:10px;background:var(--gui-accent);color:var(--gui-on-primary);font:800 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;touch-action:manipulation}
.ca-shoot:hover{opacity:.9}
.ca-shoot:disabled{opacity:.45;cursor:not-allowed}
@media (max-width:640px){
  .game-app[data-carrom] > .ca-board[data-board]{width:100%;padding:6px}
  .game-app[data-carrom] > .ca-board[data-board]:has(.gui-board-top){padding-top:88px}
  .ca-meter{width:64px}
}
`;


export const META = {
    id: "carrom", // harus sama dengan nama file (tanpa .js)
    name: "Carrom",
    category: "board",
    catLabel: "Board",
    desc: "Minimalist carrom duel — versus AI or a friend online.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="36" height="36" rx="8"/><circle cx="24" cy="24" r="4.5" fill="currentColor" stroke="none"/><circle cx="14" cy="14" r="2.6" fill="currentColor" stroke="none"/><circle cx="34" cy="14" r="2.6" fill="currentColor" stroke="none"/><circle cx="14" cy="34" r="2.6" fill="currentColor" stroke="none"/><circle cx="34" cy="34" r="2.6" fill="currentColor" stroke="none"/></svg>',
    bg: ["#f1ece1", "#d8cfba"],
    bestKey: "carromBest",
};

/* ================= pure physics (no DOM) ================= */
const BOARD = 440;
const WALL = 10;
const R_COIN = 9;
const R_STR = 12;
const M_COIN = 1;
const M_STR = 2.2;
const FRICTION = 0.985;
const STOP_V = 9;
const REST_WALL = 0.72;
const REST_HIT = 0.95;
const DT = 1 / 60;
const POCKETS = [
    [30, 30],
    [410, 30],
    [30, 410],
    [410, 410],
];
const POCKET_R = 19;
const BASE_Y = { w: 398, b: 42 };
const BASE_X_MIN = 70;
const BASE_X_MAX = 370;
const N_COINS = 9;

const clampX = (x) => Math.max(BASE_X_MIN, Math.min(BASE_X_MAX, x));
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function mkBody(x, y, r, m, color) {
    return { x, y, vx: 0, vy: 0, r, m, color, pocketed: false, queen: false };
}

/* fixed standard layout: queen center, ring of 6, ring of 12 */
function makeCoins() {
    const coins = [];
    const q = mkBody(220, 220, R_COIN, M_COIN, "queen");
    q.queen = true;
    coins.push(q);
    for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + Math.PI / 6;
        coins.push(
            mkBody(220 + 20 * Math.cos(a), 220 + 20 * Math.sin(a), R_COIN, M_COIN, i % 2 ? "black" : "white"),
        );
    }
    for (let i = 0; i < 12; i++) {
        const a = (Math.PI / 6) * i;
        coins.push(
            mkBody(220 + 41 * Math.cos(a), 220 + 41 * Math.sin(a), R_COIN, M_COIN, i % 2 ? "white" : "black"),
        );
    }
    return coins;
}


/* ================= campaign levels (static 100) + endless 101+ ================= */
const LEVELS = [
  { id:1, name:"Straight Pocket", mode:"trick", coins:[{"x":340,"y":330,"c":"white"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"Aim down-right and use medium power." },
  { id:2, name:"Corner Call", mode:"trick", coins:[{"x":110,"y":120,"c":"white"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"Line up from the baseline to the corner pocket." },
  { id:3, name:"Center Line", mode:"trick", coins:[{"x":220,"y":180,"c":"white"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"Soft touch - don't overshoot." },
  { id:4, name:"Left Lane", mode:"trick", coins:[{"x":120,"y":260,"c":"white"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"Slide the striker to find the angle." },
  { id:5, name:"Right Lane", mode:"trick", coins:[{"x":320,"y":260,"c":"white"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"Mirror the previous shot." },
  { id:6, name:"Top Pocket", mode:"trick", coins:[{"x":330,"y":120,"c":"white"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"Aim across the board." },
  { id:7, name:"Near Baseline", mode:"trick", coins:[{"x":220,"y":320,"c":"white"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"Tap it gently into a side pocket." },
  { id:8, name:"Side Angle", mode:"trick", coins:[{"x":150,"y":150,"c":"white"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"Use the baseline slide to line up." },
  { id:9, name:"Far Corner", mode:"trick", coins:[{"x":120,"y":90,"c":"white"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"More power, clean angle." },
  { id:10, name:"Pocket Warmup", mode:"trick", coins:[{"x":300,"y":300,"c":"white"}], objective:{"type":"pocket","color":"white","count":1}, shots:2, ai:null, turn:"w", note:"Only 2 shots now - make it count." },
  { id:11, name:"Double Tap", mode:"trick", coins:[{"x":160,"y":180,"c":"white"},{"x":290,"y":260,"c":"white"}], objective:{"type":"pocket","color":"white","count":2}, shots:4, ai:null, turn:"w", note:"Plan the order." },
  { id:12, name:"Two Corners", mode:"trick", coins:[{"x":120,"y":140,"c":"white"},{"x":320,"y":140,"c":"white"}], objective:{"type":"pocket","color":"white","count":2}, shots:4, ai:null, turn:"w", note:"Use rebounds if needed." },
  { id:13, name:"Clean Pair", mode:"trick", coins:[{"x":200,"y":200,"c":"white"},{"x":250,"y":240,"c":"white"}], objective:{"type":"pocket","color":"white","count":2}, shots:4, ai:null, turn:"w", note:"Don't foul the striker." },
  { id:14, name:"Bank Setup", mode:"trick", coins:[{"x":300,"y":160,"c":"white"},{"x":260,"y":220,"c":"black"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"The black coin is in the way - avoid it." },
  { id:15, name:"Nudge and Pocket", mode:"trick", coins:[{"x":140,"y":200,"c":"white"},{"x":170,"y":240,"c":"black"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"Find a clean line." },
  { id:16, name:"Two Step", mode:"trick", coins:[{"x":320,"y":300,"c":"white"},{"x":130,"y":300,"c":"white"}], objective:{"type":"pocket","color":"white","count":2}, shots:3, ai:null, turn:"w", note:"Only 3 shots for 2 coins." },
  { id:17, name:"Queen Look", mode:"trick", coins:[{"x":220,"y":150,"c":"white"},{"x":220,"y":220,"c":"queen","q":true}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"Focus on the white coin." },
  { id:18, name:"Tight Window", mode:"trick", coins:[{"x":100,"y":280,"c":"white"},{"x":130,"y":250,"c":"black"},{"x":130,"y":310,"c":"black"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"Thread the gap." },
  { id:19, name:"Cross Shot", mode:"trick", coins:[{"x":340,"y":150,"c":"white"},{"x":280,"y":220,"c":"black"}], objective:{"type":"pocket","color":"white","count":1}, shots:2, ai:null, turn:"w", note:"Two shots only." },
  { id:20, name:"Double Trouble", mode:"trick", coins:[{"x":150,"y":160,"c":"white"},{"x":290,"y":280,"c":"white"},{"x":220,"y":180,"c":"black"},{"x":220,"y":260,"c":"black"}], objective:{"type":"pocket","color":"white","count":2}, shots:4, ai:null, turn:"w", note:"Pick the easy one first." },
  { id:21, name:"Three Coins", mode:"trick", coins:[{"x":120,"y":160,"c":"white"},{"x":220,"y":140,"c":"white"},{"x":320,"y":160,"c":"white"}], objective:{"type":"pocket","color":"white","count":3}, shots:5, ai:null, turn:"w", note:"Clear them one by one." },
  { id:22, name:"Blocker Row", mode:"trick", coins:[{"x":180,"y":140,"c":"white"},{"x":260,"y":140,"c":"white"},{"x":180,"y":200,"c":"black"},{"x":220,"y":200,"c":"black"},{"x":260,"y":200,"c":"black"}], objective:{"type":"pocket","color":"white","count":2}, shots:5, ai:null, turn:"w", note:"You don't need to pocket blacks." },
  { id:23, name:"Queen Target", mode:"trick", coins:[{"x":220,"y":180,"c":"queen","q":true},{"x":190,"y":220,"c":"black"},{"x":250,"y":220,"c":"black"}], objective:{"type":"pocket","color":"white","count":1,"target":"queen"}, shots:4, ai:null, turn:"w", note:"Hit the red queen into a pocket." },
  { id:24, name:"Split Decision", mode:"trick", coins:[{"x":100,"y":120,"c":"white"},{"x":340,"y":320,"c":"white"},{"x":220,"y":220,"c":"black"}], objective:{"type":"pocket","color":"white","count":2}, shots:4, ai:null, turn:"w", note:"Plan your striker position." },
  { id:25, name:"Triangle", mode:"trick", coins:[{"x":220,"y":150,"c":"white"},{"x":180,"y":210,"c":"white"},{"x":260,"y":210,"c":"white"}], objective:{"type":"pocket","color":"white","count":3}, shots:5, ai:null, turn:"w", note:"Break the triangle carefully." },
  { id:26, name:"Queen and Friend", mode:"trick", coins:[{"x":220,"y":200,"c":"queen","q":true},{"x":160,"y":280,"c":"white"},{"x":280,"y":200,"c":"black"}], objective:{"type":"pocket","color":"white","count":2,"needQueen":true}, shots:5, ai:null, turn:"w", note:"Queen counts toward your goal." },
  { id:27, name:"Crowded Pocket", mode:"trick", coins:[{"x":340,"y":320,"c":"white"},{"x":320,"y":300,"c":"black"},{"x":300,"y":340,"c":"black"},{"x":140,"y":140,"c":"white"}], objective:{"type":"pocket","color":"white","count":2}, shots:5, ai:null, turn:"w", note:"The crowded corner is tricky." },
  { id:28, name:"Midfield", mode:"trick", coins:[{"x":150,"y":220,"c":"white"},{"x":220,"y":260,"c":"white"},{"x":290,"y":220,"c":"white"},{"x":220,"y":180,"c":"black"}], objective:{"type":"pocket","color":"white","count":3}, shots:6, ai:null, turn:"w", note:"Control your power." },
  { id:29, name:"Narrow Escape", mode:"trick", coins:[{"x":220,"y":120,"c":"white"},{"x":200,"y":150,"c":"black"},{"x":240,"y":150,"c":"black"},{"x":200,"y":90,"c":"black"},{"x":240,"y":90,"c":"black"}], objective:{"type":"pocket","color":"white","count":1}, shots:4, ai:null, turn:"w", note:"Find the opening." },
  { id:30, name:"Four Shot Test", mode:"trick", coins:[{"x":320,"y":140,"c":"white"},{"x":120,"y":300,"c":"white"}], objective:{"type":"pocket","color":"white","count":2}, shots:2, ai:null, turn:"w", note:"Perfect shots only." },
  { id:31, name:"Queen's Gambit", mode:"trick", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":180,"y":260,"c":"white"},{"x":260,"y":260,"c":"black"},{"x":180,"y":180,"c":"black"},{"x":260,"y":180,"c":"black"}], objective:{"type":"pocket","color":"white","count":1,"target":"queen"}, shots:3, ai:null, turn:"w", note:"Clear a line to the queen." },
  { id:32, name:"Three in a Row", mode:"trick", coins:[{"x":140,"y":220,"c":"white"},{"x":220,"y":220,"c":"white"},{"x":300,"y":220,"c":"white"},{"x":220,"y":160,"c":"black"},{"x":220,"y":280,"c":"black"}], objective:{"type":"pocket","color":"white","count":3}, shots:5, ai:null, turn:"w", note:"Order matters." },
  { id:33, name:"Rebound Lesson", mode:"trick", coins:[{"x":100,"y":100,"c":"white"},{"x":160,"y":160,"c":"black"},{"x":220,"y":220,"c":"black"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"A bank shot can work." },
  { id:34, name:"Combo Setup", mode:"trick", coins:[{"x":300,"y":320,"c":"white"},{"x":300,"y":140,"c":"white"},{"x":140,"y":320,"c":"white"},{"x":220,"y":220,"c":"black"},{"x":180,"y":180,"c":"black"}], objective:{"type":"pocket","color":"white","count":3}, shots:5, ai:null, turn:"w", note:"Pick off the easy corners first." },
  { id:35, name:"The Squeeze", mode:"trick", coins:[{"x":340,"y":340,"c":"white"},{"x":320,"y":320,"c":"black"},{"x":350,"y":300,"c":"black"},{"x":300,"y":350,"c":"black"}], objective:{"type":"pocket","color":"white","count":1}, shots:3, ai:null, turn:"w", note:"Precise angle needed." },
  { id:36, name:"Queen Run", mode:"trick", coins:[{"x":220,"y":160,"c":"queen","q":true},{"x":140,"y":260,"c":"white"},{"x":300,"y":260,"c":"white"},{"x":220,"y":260,"c":"black"}], objective:{"type":"pocket","color":"white","count":3,"needQueen":true}, shots:6, ai:null, turn:"w", note:"Grab the queen when the line is open." },
  { id:37, name:"Blocker Maze", mode:"trick", coins:[{"x":120,"y":120,"c":"white"},{"x":320,"y":320,"c":"white"},{"x":170,"y":170,"c":"black"},{"x":220,"y":200,"c":"black"},{"x":270,"y":270,"c":"black"},{"x":200,"y":240,"c":"black"}], objective:{"type":"pocket","color":"white","count":2}, shots:5, ai:null, turn:"w", note:"Patience pays off." },
  { id:38, name:"Center Cluster", mode:"trick", coins:[{"x":200,"y":200,"c":"white"},{"x":240,"y":200,"c":"white"},{"x":220,"y":240,"c":"white"},{"x":200,"y":240,"c":"black"},{"x":240,"y":240,"c":"black"},{"x":220,"y":200,"c":"black"}], objective:{"type":"pocket","color":"white","count":3}, shots:6, ai:null, turn:"w", note:"Soft shots avoid chaos." },
  { id:39, name:"Precision Two", mode:"trick", coins:[{"x":110,"y":200,"c":"white"},{"x":330,"y":200,"c":"white"},{"x":220,"y":200,"c":"black"}], objective:{"type":"pocket","color":"white","count":2}, shots:2, ai:null, turn:"w", note:"No room for error." },
  { id:40, name:"Trick Master", mode:"trick", coins:[{"x":120,"y":140,"c":"white"},{"x":320,"y":140,"c":"white"},{"x":120,"y":300,"c":"white"},{"x":320,"y":300,"c":"white"},{"x":220,"y":220,"c":"black"},{"x":220,"y":180,"c":"queen","q":true}], objective:{"type":"pocket","color":"white","count":4}, shots:7, ai:null, turn:"w", note:"A final trick-shot exam." },
  { id:41, name:"First Duel", mode:"duel", coins:[{"x":140,"y":300,"c":"white"},{"x":220,"y":280,"c":"white"},{"x":300,"y":300,"c":"white"},{"x":140,"y":140,"c":"black"},{"x":220,"y":160,"c":"black"},{"x":300,"y":140,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.36,"powMin":0.45,"powVar":0.45}, turn:"w", note:"Win the duel. Pocket your 3 white coins before the AI." },
  { id:42, name:"Steady Hands", mode:"duel", coins:[{"x":136,"y":304,"c":"white"},{"x":220,"y":283,"c":"white"},{"x":304,"y":304,"c":"white"},{"x":136,"y":136,"c":"black"},{"x":220,"y":157,"c":"black"},{"x":304,"y":136,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.35,"powMin":0.46,"powVar":0.44}, turn:"w", note:"Win the duel. Pocket your 3 white coins before the AI." },
  { id:43, name:"Corner Fight", mode:"duel", coins:[{"x":132,"y":308,"c":"white"},{"x":220,"y":286,"c":"white"},{"x":308,"y":308,"c":"white"},{"x":132,"y":132,"c":"black"},{"x":220,"y":154,"c":"black"},{"x":308,"y":132,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.34,"powMin":0.47,"powVar":0.43}, turn:"w", note:"Win the duel. Pocket your 3 white coins before the AI." },
  { id:44, name:"Queen Duel", mode:"duel", coins:[{"x":140,"y":300,"c":"white"},{"x":220,"y":280,"c":"white"},{"x":300,"y":300,"c":"white"},{"x":140,"y":140,"c":"black"},{"x":220,"y":160,"c":"black"},{"x":300,"y":140,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.33,"powMin":0.48,"powVar":0.42}, turn:"w", note:"Win the duel. Pocket your 3 white coins before the AI." },
  { id:45, name:"Center Clash", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":136,"y":304,"c":"white"},{"x":220,"y":283,"c":"white"},{"x":304,"y":304,"c":"white"},{"x":136,"y":136,"c":"black"},{"x":220,"y":157,"c":"black"},{"x":304,"y":136,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.32,"powMin":0.49,"powVar":0.41}, turn:"w", note:"Win the duel. Queen is on the board for bonus points." },
  { id:46, name:"Side Battle", mode:"duel", coins:[{"x":132,"y":308,"c":"white"},{"x":220,"y":286,"c":"white"},{"x":308,"y":308,"c":"white"},{"x":132,"y":132,"c":"black"},{"x":220,"y":154,"c":"black"},{"x":308,"y":132,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.31,"powMin":0.5,"powVar":0.4}, turn:"w", note:"Win the duel. Pocket your 3 white coins before the AI." },
  { id:47, name:"Pocket Race", mode:"duel", coins:[{"x":140,"y":300,"c":"white"},{"x":220,"y":280,"c":"white"},{"x":300,"y":300,"c":"white"},{"x":140,"y":140,"c":"black"},{"x":220,"y":160,"c":"black"},{"x":300,"y":140,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.3,"powMin":0.51,"powVar":0.39}, turn:"w", note:"Win the duel. Pocket your 3 white coins before the AI." },
  { id:48, name:"Calm Aim", mode:"duel", coins:[{"x":136,"y":304,"c":"white"},{"x":220,"y":283,"c":"white"},{"x":304,"y":304,"c":"white"},{"x":136,"y":136,"c":"black"},{"x":220,"y":157,"c":"black"},{"x":304,"y":136,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.29,"powMin":0.52,"powVar":0.38}, turn:"w", note:"Win the duel. Pocket your 3 white coins before the AI." },
  { id:49, name:"Quick Duel", mode:"duel", coins:[{"x":132,"y":308,"c":"white"},{"x":220,"y":286,"c":"white"},{"x":308,"y":308,"c":"white"},{"x":132,"y":132,"c":"black"},{"x":220,"y":154,"c":"black"},{"x":308,"y":132,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.28,"powMin":0.53,"powVar":0.37}, turn:"w", note:"Win the duel. Pocket your 3 white coins before the AI." },
  { id:50, name:"Warm Rival", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":140,"y":300,"c":"white"},{"x":220,"y":280,"c":"white"},{"x":300,"y":300,"c":"white"},{"x":140,"y":140,"c":"black"},{"x":220,"y":160,"c":"black"},{"x":300,"y":140,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.27,"powMin":0.54,"powVar":0.36}, turn:"w", note:"Win the duel. Queen is on the board for bonus points." },
  { id:51, name:"Triple Threat", mode:"duel", coins:[{"x":136,"y":304,"c":"white"},{"x":220,"y":283,"c":"white"},{"x":304,"y":304,"c":"white"},{"x":136,"y":136,"c":"black"},{"x":220,"y":157,"c":"black"},{"x":304,"y":136,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.26,"powMin":0.55,"powVar":0.35}, turn:"w", note:"Win the duel. Pocket your 3 white coins before the AI." },
  { id:52, name:"Clean Strike", mode:"duel", coins:[{"x":132,"y":308,"c":"white"},{"x":220,"y":286,"c":"white"},{"x":308,"y":308,"c":"white"},{"x":132,"y":132,"c":"black"},{"x":220,"y":154,"c":"black"},{"x":308,"y":132,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.25,"powMin":0.56,"powVar":0.34}, turn:"w", note:"Win the duel. Pocket your 3 white coins before the AI." },
  { id:53, name:"Smart Shot", mode:"duel", coins:[{"x":140,"y":300,"c":"white"},{"x":220,"y":280,"c":"white"},{"x":300,"y":300,"c":"white"},{"x":140,"y":140,"c":"black"},{"x":220,"y":160,"c":"black"},{"x":300,"y":140,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.24,"powMin":0.57,"powVar":0.33}, turn:"w", note:"Win the duel. Pocket your 3 white coins before the AI." },
  { id:54, name:"Close Call", mode:"duel", coins:[{"x":136,"y":304,"c":"white"},{"x":220,"y":283,"c":"white"},{"x":304,"y":304,"c":"white"},{"x":136,"y":136,"c":"black"},{"x":220,"y":157,"c":"black"},{"x":304,"y":136,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.23,"powMin":0.58,"powVar":0.32}, turn:"w", note:"Win the duel. Pocket your 3 white coins before the AI." },
  { id:55, name:"Duel Graduate", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":132,"y":308,"c":"white"},{"x":220,"y":286,"c":"white"},{"x":308,"y":308,"c":"white"},{"x":132,"y":132,"c":"black"},{"x":220,"y":154,"c":"black"},{"x":308,"y":132,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.22,"powMin":0.59,"powVar":0.31}, turn:"w", note:"Win the duel. Queen is on the board for bonus points." },
  { id:56, name:"Five Alive", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":140,"y":300,"c":"white"},{"x":220,"y":280,"c":"white"},{"x":300,"y":300,"c":"white"},{"x":170,"y":330,"c":"white"},{"x":270,"y":330,"c":"white"},{"x":140,"y":140,"c":"black"},{"x":220,"y":160,"c":"black"},{"x":300,"y":140,"c":"black"},{"x":170,"y":110,"c":"black"},{"x":270,"y":110,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.22,"powMin":0.52,"powVar":0.38}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:57, name:"Midfield Duel", mode:"duel", coins:[{"x":137.6,"y":302.4,"c":"white"},{"x":220,"y":281.8,"c":"white"},{"x":302.4,"y":302.4,"c":"white"},{"x":168.5,"y":333.3,"c":"white"},{"x":271.5,"y":333.3,"c":"white"},{"x":137.6,"y":137.6,"c":"black"},{"x":220,"y":158.2,"c":"black"},{"x":302.4,"y":137.6,"c":"black"},{"x":168.5,"y":106.7,"c":"black"},{"x":271.5,"y":106.7,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.214,"powMin":0.528,"powVar":0.375}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:58, name:"Open Board", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":135.2,"y":304.8,"c":"white"},{"x":220,"y":283.6,"c":"white"},{"x":304.8,"y":304.8,"c":"white"},{"x":167,"y":336.6,"c":"white"},{"x":273,"y":336.6,"c":"white"},{"x":135.2,"y":135.2,"c":"black"},{"x":220,"y":156.4,"c":"black"},{"x":304.8,"y":135.2,"c":"black"},{"x":167,"y":103.4,"c":"black"},{"x":273,"y":103.4,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.208,"powMin":0.536,"powVar":0.37}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:59, name:"Tactical", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":132.8,"y":307.2,"c":"white"},{"x":220,"y":285.4,"c":"white"},{"x":307.2,"y":307.2,"c":"white"},{"x":165.5,"y":339.9,"c":"white"},{"x":274.5,"y":339.9,"c":"white"},{"x":132.8,"y":132.8,"c":"black"},{"x":220,"y":154.6,"c":"black"},{"x":307.2,"y":132.8,"c":"black"},{"x":165.5,"y":100.1,"c":"black"},{"x":274.5,"y":100.1,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.202,"powMin":0.544,"powVar":0.365}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:60, name:"Queen Pressure", mode:"duel", coins:[{"x":140,"y":300,"c":"white"},{"x":220,"y":280,"c":"white"},{"x":300,"y":300,"c":"white"},{"x":170,"y":330,"c":"white"},{"x":270,"y":330,"c":"white"},{"x":140,"y":140,"c":"black"},{"x":220,"y":160,"c":"black"},{"x":300,"y":140,"c":"black"},{"x":170,"y":110,"c":"black"},{"x":270,"y":110,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.196,"powMin":0.552,"powVar":0.36}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:61, name:"Angle Master", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":137.6,"y":302.4,"c":"white"},{"x":220,"y":281.8,"c":"white"},{"x":302.4,"y":302.4,"c":"white"},{"x":168.5,"y":333.3,"c":"white"},{"x":271.5,"y":333.3,"c":"white"},{"x":137.6,"y":137.6,"c":"black"},{"x":220,"y":158.2,"c":"black"},{"x":302.4,"y":137.6,"c":"black"},{"x":168.5,"y":106.7,"c":"black"},{"x":271.5,"y":106.7,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.19,"powMin":0.56,"powVar":0.355}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:62, name:"Steady Push", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":135.2,"y":304.8,"c":"white"},{"x":220,"y":283.6,"c":"white"},{"x":304.8,"y":304.8,"c":"white"},{"x":167,"y":336.6,"c":"white"},{"x":273,"y":336.6,"c":"white"},{"x":135.2,"y":135.2,"c":"black"},{"x":220,"y":156.4,"c":"black"},{"x":304.8,"y":135.2,"c":"black"},{"x":167,"y":103.4,"c":"black"},{"x":273,"y":103.4,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.184,"powMin":0.568,"powVar":0.35}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:63, name:"Rival Rise", mode:"duel", coins:[{"x":132.8,"y":307.2,"c":"white"},{"x":220,"y":285.4,"c":"white"},{"x":307.2,"y":307.2,"c":"white"},{"x":165.5,"y":339.9,"c":"white"},{"x":274.5,"y":339.9,"c":"white"},{"x":132.8,"y":132.8,"c":"black"},{"x":220,"y":154.6,"c":"black"},{"x":307.2,"y":132.8,"c":"black"},{"x":165.5,"y":100.1,"c":"black"},{"x":274.5,"y":100.1,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.178,"powMin":0.576,"powVar":0.345}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:64, name:"Sharp Aim", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":140,"y":300,"c":"white"},{"x":220,"y":280,"c":"white"},{"x":300,"y":300,"c":"white"},{"x":170,"y":330,"c":"white"},{"x":270,"y":330,"c":"white"},{"x":140,"y":140,"c":"black"},{"x":220,"y":160,"c":"black"},{"x":300,"y":140,"c":"black"},{"x":170,"y":110,"c":"black"},{"x":270,"y":110,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.172,"powMin":0.584,"powVar":0.34}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:65, name:"Pocket Chase", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":137.6,"y":302.4,"c":"white"},{"x":220,"y":281.8,"c":"white"},{"x":302.4,"y":302.4,"c":"white"},{"x":168.5,"y":333.3,"c":"white"},{"x":271.5,"y":333.3,"c":"white"},{"x":137.6,"y":137.6,"c":"black"},{"x":220,"y":158.2,"c":"black"},{"x":302.4,"y":137.6,"c":"black"},{"x":168.5,"y":106.7,"c":"black"},{"x":271.5,"y":106.7,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.166,"powMin":0.592,"powVar":0.335}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:66, name:"Midgame", mode:"duel", coins:[{"x":135.2,"y":304.8,"c":"white"},{"x":220,"y":283.6,"c":"white"},{"x":304.8,"y":304.8,"c":"white"},{"x":167,"y":336.6,"c":"white"},{"x":273,"y":336.6,"c":"white"},{"x":135.2,"y":135.2,"c":"black"},{"x":220,"y":156.4,"c":"black"},{"x":304.8,"y":135.2,"c":"black"},{"x":167,"y":103.4,"c":"black"},{"x":273,"y":103.4,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.16,"powMin":0.6,"powVar":0.33}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:67, name:"Control", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":132.8,"y":307.2,"c":"white"},{"x":220,"y":285.4,"c":"white"},{"x":307.2,"y":307.2,"c":"white"},{"x":165.5,"y":339.9,"c":"white"},{"x":274.5,"y":339.9,"c":"white"},{"x":132.8,"y":132.8,"c":"black"},{"x":220,"y":154.6,"c":"black"},{"x":307.2,"y":132.8,"c":"black"},{"x":165.5,"y":100.1,"c":"black"},{"x":274.5,"y":100.1,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.154,"powMin":0.608,"powVar":0.325}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:68, name:"Momentum", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":140,"y":300,"c":"white"},{"x":220,"y":280,"c":"white"},{"x":300,"y":300,"c":"white"},{"x":170,"y":330,"c":"white"},{"x":270,"y":330,"c":"white"},{"x":140,"y":140,"c":"black"},{"x":220,"y":160,"c":"black"},{"x":300,"y":140,"c":"black"},{"x":170,"y":110,"c":"black"},{"x":270,"y":110,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.148,"powMin":0.616,"powVar":0.32}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:69, name:"Breakthrough", mode:"duel", coins:[{"x":137.6,"y":302.4,"c":"white"},{"x":220,"y":281.8,"c":"white"},{"x":302.4,"y":302.4,"c":"white"},{"x":168.5,"y":333.3,"c":"white"},{"x":271.5,"y":333.3,"c":"white"},{"x":137.6,"y":137.6,"c":"black"},{"x":220,"y":158.2,"c":"black"},{"x":302.4,"y":137.6,"c":"black"},{"x":168.5,"y":106.7,"c":"black"},{"x":271.5,"y":106.7,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.142,"powMin":0.624,"powVar":0.315}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:70, name:"Arena Pro", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":135.2,"y":304.8,"c":"white"},{"x":220,"y":283.6,"c":"white"},{"x":304.8,"y":304.8,"c":"white"},{"x":167,"y":336.6,"c":"white"},{"x":273,"y":336.6,"c":"white"},{"x":135.2,"y":135.2,"c":"black"},{"x":220,"y":156.4,"c":"black"},{"x":304.8,"y":135.2,"c":"black"},{"x":167,"y":103.4,"c":"black"},{"x":273,"y":103.4,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.136,"powMin":0.632,"powVar":0.31}, turn:"w", note:"Win the 5v5 duel against a sharper AI." },
  { id:71, name:"Seven Seas", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":140,"y":300,"c":"white"},{"x":220,"y":280,"c":"white"},{"x":300,"y":300,"c":"white"},{"x":170,"y":330,"c":"white"},{"x":270,"y":330,"c":"white"},{"x":120,"y":260,"c":"white"},{"x":320,"y":260,"c":"white"},{"x":140,"y":140,"c":"black"},{"x":220,"y":160,"c":"black"},{"x":300,"y":140,"c":"black"},{"x":170,"y":110,"c":"black"},{"x":270,"y":110,"c":"black"},{"x":120,"y":180,"c":"black"},{"x":320,"y":180,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.14,"powMin":0.58,"powVar":0.34}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:72, name:"Hard Lines", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":138.4,"y":301.6,"c":"white"},{"x":220,"y":281.2,"c":"white"},{"x":301.6,"y":301.6,"c":"white"},{"x":169,"y":332.2,"c":"white"},{"x":271,"y":332.2,"c":"white"},{"x":118,"y":260.8,"c":"white"},{"x":322,"y":260.8,"c":"white"},{"x":138.4,"y":138.4,"c":"black"},{"x":220,"y":158.8,"c":"black"},{"x":301.6,"y":138.4,"c":"black"},{"x":169,"y":107.8,"c":"black"},{"x":271,"y":107.8,"c":"black"},{"x":118,"y":179.2,"c":"black"},{"x":322,"y":179.2,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.136,"powMin":0.586,"powVar":0.336}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:73, name:"No Mistakes", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":136.8,"y":303.2,"c":"white"},{"x":220,"y":282.4,"c":"white"},{"x":303.2,"y":303.2,"c":"white"},{"x":168,"y":334.4,"c":"white"},{"x":272,"y":334.4,"c":"white"},{"x":116,"y":261.6,"c":"white"},{"x":324,"y":261.6,"c":"white"},{"x":136.8,"y":136.8,"c":"black"},{"x":220,"y":157.6,"c":"black"},{"x":303.2,"y":136.8,"c":"black"},{"x":168,"y":105.6,"c":"black"},{"x":272,"y":105.6,"c":"black"},{"x":116,"y":178.4,"c":"black"},{"x":324,"y":178.4,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.132,"powMin":0.592,"powVar":0.332}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:74, name:"Tight Duel", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":135.2,"y":304.8,"c":"white"},{"x":220,"y":283.6,"c":"white"},{"x":304.8,"y":304.8,"c":"white"},{"x":167,"y":336.6,"c":"white"},{"x":273,"y":336.6,"c":"white"},{"x":114,"y":262.4,"c":"white"},{"x":326,"y":262.4,"c":"white"},{"x":135.2,"y":135.2,"c":"black"},{"x":220,"y":156.4,"c":"black"},{"x":304.8,"y":135.2,"c":"black"},{"x":167,"y":103.4,"c":"black"},{"x":273,"y":103.4,"c":"black"},{"x":114,"y":177.6,"c":"black"},{"x":326,"y":177.6,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.128,"powMin":0.598,"powVar":0.328}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:75, name:"Pressure Point", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":133.6,"y":306.4,"c":"white"},{"x":220,"y":284.8,"c":"white"},{"x":306.4,"y":306.4,"c":"white"},{"x":166,"y":338.8,"c":"white"},{"x":274,"y":338.8,"c":"white"},{"x":112,"y":263.2,"c":"white"},{"x":328,"y":263.2,"c":"white"},{"x":133.6,"y":133.6,"c":"black"},{"x":220,"y":155.2,"c":"black"},{"x":306.4,"y":133.6,"c":"black"},{"x":166,"y":101.2,"c":"black"},{"x":274,"y":101.2,"c":"black"},{"x":112,"y":176.8,"c":"black"},{"x":328,"y":176.8,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.124,"powMin":0.604,"powVar":0.324}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:76, name:"Queen Hunt", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":140,"y":300,"c":"white"},{"x":220,"y":280,"c":"white"},{"x":300,"y":300,"c":"white"},{"x":170,"y":330,"c":"white"},{"x":270,"y":330,"c":"white"},{"x":120,"y":260,"c":"white"},{"x":320,"y":260,"c":"white"},{"x":140,"y":140,"c":"black"},{"x":220,"y":160,"c":"black"},{"x":300,"y":140,"c":"black"},{"x":170,"y":110,"c":"black"},{"x":270,"y":110,"c":"black"},{"x":120,"y":180,"c":"black"},{"x":320,"y":180,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.12,"powMin":0.61,"powVar":0.32}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:77, name:"Strong Rival", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":138.4,"y":301.6,"c":"white"},{"x":220,"y":281.2,"c":"white"},{"x":301.6,"y":301.6,"c":"white"},{"x":169,"y":332.2,"c":"white"},{"x":271,"y":332.2,"c":"white"},{"x":118,"y":260.8,"c":"white"},{"x":322,"y":260.8,"c":"white"},{"x":138.4,"y":138.4,"c":"black"},{"x":220,"y":158.8,"c":"black"},{"x":301.6,"y":138.4,"c":"black"},{"x":169,"y":107.8,"c":"black"},{"x":271,"y":107.8,"c":"black"},{"x":118,"y":179.2,"c":"black"},{"x":322,"y":179.2,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.116,"powMin":0.616,"powVar":0.316}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:78, name:"Sharp Rival", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":136.8,"y":303.2,"c":"white"},{"x":220,"y":282.4,"c":"white"},{"x":303.2,"y":303.2,"c":"white"},{"x":168,"y":334.4,"c":"white"},{"x":272,"y":334.4,"c":"white"},{"x":116,"y":261.6,"c":"white"},{"x":324,"y":261.6,"c":"white"},{"x":136.8,"y":136.8,"c":"black"},{"x":220,"y":157.6,"c":"black"},{"x":303.2,"y":136.8,"c":"black"},{"x":168,"y":105.6,"c":"black"},{"x":272,"y":105.6,"c":"black"},{"x":116,"y":178.4,"c":"black"},{"x":324,"y":178.4,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.112,"powMin":0.622,"powVar":0.312}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:79, name:"Board Control", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":135.2,"y":304.8,"c":"white"},{"x":220,"y":283.6,"c":"white"},{"x":304.8,"y":304.8,"c":"white"},{"x":167,"y":336.6,"c":"white"},{"x":273,"y":336.6,"c":"white"},{"x":114,"y":262.4,"c":"white"},{"x":326,"y":262.4,"c":"white"},{"x":135.2,"y":135.2,"c":"black"},{"x":220,"y":156.4,"c":"black"},{"x":304.8,"y":135.2,"c":"black"},{"x":167,"y":103.4,"c":"black"},{"x":273,"y":103.4,"c":"black"},{"x":114,"y":177.6,"c":"black"},{"x":326,"y":177.6,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.108,"powMin":0.628,"powVar":0.308}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:80, name:"Late Push", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":133.6,"y":306.4,"c":"white"},{"x":220,"y":284.8,"c":"white"},{"x":306.4,"y":306.4,"c":"white"},{"x":166,"y":338.8,"c":"white"},{"x":274,"y":338.8,"c":"white"},{"x":112,"y":263.2,"c":"white"},{"x":328,"y":263.2,"c":"white"},{"x":133.6,"y":133.6,"c":"black"},{"x":220,"y":155.2,"c":"black"},{"x":306.4,"y":133.6,"c":"black"},{"x":166,"y":101.2,"c":"black"},{"x":274,"y":101.2,"c":"black"},{"x":112,"y":176.8,"c":"black"},{"x":328,"y":176.8,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.104,"powMin":0.634,"powVar":0.304}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:81, name:"Nerve Test", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":140,"y":300,"c":"white"},{"x":220,"y":280,"c":"white"},{"x":300,"y":300,"c":"white"},{"x":170,"y":330,"c":"white"},{"x":270,"y":330,"c":"white"},{"x":120,"y":260,"c":"white"},{"x":320,"y":260,"c":"white"},{"x":140,"y":140,"c":"black"},{"x":220,"y":160,"c":"black"},{"x":300,"y":140,"c":"black"},{"x":170,"y":110,"c":"black"},{"x":270,"y":110,"c":"black"},{"x":120,"y":180,"c":"black"},{"x":320,"y":180,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.1,"powMin":0.64,"powVar":0.3}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:82, name:"Fine Aim", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":138.4,"y":301.6,"c":"white"},{"x":220,"y":281.2,"c":"white"},{"x":301.6,"y":301.6,"c":"white"},{"x":169,"y":332.2,"c":"white"},{"x":271,"y":332.2,"c":"white"},{"x":118,"y":260.8,"c":"white"},{"x":322,"y":260.8,"c":"white"},{"x":138.4,"y":138.4,"c":"black"},{"x":220,"y":158.8,"c":"black"},{"x":301.6,"y":138.4,"c":"black"},{"x":169,"y":107.8,"c":"black"},{"x":271,"y":107.8,"c":"black"},{"x":118,"y":179.2,"c":"black"},{"x":322,"y":179.2,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.096,"powMin":0.646,"powVar":0.296}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:83, name:"Elite Duel", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":136.8,"y":303.2,"c":"white"},{"x":220,"y":282.4,"c":"white"},{"x":303.2,"y":303.2,"c":"white"},{"x":168,"y":334.4,"c":"white"},{"x":272,"y":334.4,"c":"white"},{"x":116,"y":261.6,"c":"white"},{"x":324,"y":261.6,"c":"white"},{"x":136.8,"y":136.8,"c":"black"},{"x":220,"y":157.6,"c":"black"},{"x":303.2,"y":136.8,"c":"black"},{"x":168,"y":105.6,"c":"black"},{"x":272,"y":105.6,"c":"black"},{"x":116,"y":178.4,"c":"black"},{"x":324,"y":178.4,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.092,"powMin":0.652,"powVar":0.292}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:84, name:"Top Table", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":135.2,"y":304.8,"c":"white"},{"x":220,"y":283.6,"c":"white"},{"x":304.8,"y":304.8,"c":"white"},{"x":167,"y":336.6,"c":"white"},{"x":273,"y":336.6,"c":"white"},{"x":114,"y":262.4,"c":"white"},{"x":326,"y":262.4,"c":"white"},{"x":135.2,"y":135.2,"c":"black"},{"x":220,"y":156.4,"c":"black"},{"x":304.8,"y":135.2,"c":"black"},{"x":167,"y":103.4,"c":"black"},{"x":273,"y":103.4,"c":"black"},{"x":114,"y":177.6,"c":"black"},{"x":326,"y":177.6,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.088,"powMin":0.658,"powVar":0.288}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:85, name:"Grand Duel", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":133.6,"y":306.4,"c":"white"},{"x":220,"y":284.8,"c":"white"},{"x":306.4,"y":306.4,"c":"white"},{"x":166,"y":338.8,"c":"white"},{"x":274,"y":338.8,"c":"white"},{"x":112,"y":263.2,"c":"white"},{"x":328,"y":263.2,"c":"white"},{"x":133.6,"y":133.6,"c":"black"},{"x":220,"y":155.2,"c":"black"},{"x":306.4,"y":133.6,"c":"black"},{"x":166,"y":101.2,"c":"black"},{"x":274,"y":101.2,"c":"black"},{"x":112,"y":176.8,"c":"black"},{"x":328,"y":176.8,"c":"black"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.084,"powMin":0.664,"powVar":0.284}, turn:"w", note:"Win the 7v7 duel. The AI is getting serious." },
  { id:86, name:"Full Board", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.085,"powMin":0.64,"powVar":0.3}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:87, name:"Classic Duel", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.083,"powMin":0.644,"powVar":0.297}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:88, name:"Pro Table", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.081,"powMin":0.648,"powVar":0.294}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:89, name:"Master Aim", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.079,"powMin":0.652,"powVar":0.291}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:90, name:"Iron Nerves", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.077,"powMin":0.656,"powVar":0.288}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:91, name:"Queen Stage", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.075,"powMin":0.66,"powVar":0.285}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:92, name:"Final Push", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.073,"powMin":0.664,"powVar":0.282}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:93, name:"Champion Run", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.071,"powMin":0.668,"powVar":0.279}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:94, name:"No Mercy", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.069,"powMin":0.672,"powVar":0.276}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:95, name:"Sharp End", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.067,"powMin":0.676,"powVar":0.273}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:96, name:"Grand Table", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.065,"powMin":0.68,"powVar":0.27}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:97, name:"Legend Prep", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.063,"powMin":0.684,"powVar":0.267}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:98, name:"Masterclass", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.061,"powMin":0.688,"powVar":0.264}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:99, name:"Last Stand", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.059,"powMin":0.692,"powVar":0.261}, turn:"w", note:"Full carrom duel. Clear all 9 white coins before the AI." },
  { id:100, name:"Carrom Champion", mode:"duel", coins:[{"x":220,"y":220,"c":"queen","q":true},{"x":237.32,"y":230,"c":"white"},{"x":220,"y":240,"c":"black"},{"x":202.68,"y":230,"c":"white"},{"x":202.68,"y":210,"c":"black"},{"x":220,"y":200,"c":"white"},{"x":237.32,"y":210,"c":"black"},{"x":261,"y":220,"c":"black"},{"x":255.51,"y":240.5,"c":"white"},{"x":240.5,"y":255.51,"c":"black"},{"x":220,"y":261,"c":"white"},{"x":199.5,"y":255.51,"c":"black"},{"x":184.49,"y":240.5,"c":"white"},{"x":179,"y":220,"c":"black"},{"x":184.49,"y":199.5,"c":"white"},{"x":199.5,"y":184.49,"c":"black"},{"x":220,"y":179,"c":"white"},{"x":240.5,"y":184.49,"c":"black"},{"x":255.51,"y":199.5,"c":"white"}], objective:{"type":"win","color":"white"}, shots:null, ai:{"err":0.057,"powMin":0.696,"powVar":0.258}, turn:"w", note:"Final handcrafted duel. Beat the strongest AI to unlock endless mode." },
];
// TOTAL_LEVELS_STATIC=100

﻿const CAMPAIGN_LEVELS = 100;
const STORAGE_KEY = "carromCampaign_v2";
const PROGRESS_SCHEMA = 2;

function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (raw && raw.schema === PROGRESS_SCHEMA) {
      return {
        schema: PROGRESS_SCHEMA,
        unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 999, Number(raw.unlocked) || 1)),
        bestScore: Math.max(0, Number(raw.bestScore) || 0),
        stars: (raw.stars && typeof raw.stars === "object") ? raw.stars : {},
        seenHelp: !!raw.seenHelp,
      };
    }
  } catch (_) {}
  // reset old/unknown progress (including legacy carromBest) by starting fresh
  return { schema: PROGRESS_SCHEMA, unlocked: 1, bestScore: 0, stars: {}, seenHelp: false };
}
function saveProgress(p) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA })); } catch (_) {}
}

function cloneCoins(specCoins) {
  return (specCoins || []).map((c) => {
    const b = mkBody(c.x, c.y, R_COIN, M_COIN, c.q ? "queen" : c.c);
    if (c.q) b.queen = true;
    return b;
  });
}

function countColor(coins, color) {
  return coins.filter((c) => !c.queen && c.color === color).length;
}
function countPocketedColor(state, color) {
  return state.coins.filter((c) => c.pocketed && !c.queen && c.color === color).length;
}
function countPocketedQueen(state) {
  return state.coins.filter((c) => c.pocketed && c.queen).length;
}

function levelTargetCount(level) {
  const obj = level.objective || {};
  if (obj.type === "win") return countColor(cloneCoins(level.coins), obj.color || "white");
  return Math.max(1, Number(obj.count) || 1);
}

function isObjectiveMet(state, level) {
  const obj = level.objective || { type: "win", color: "white" };
  if (obj.type === "win") {
    const color = obj.color || "white";
    const total = state.coins.filter((c) => !c.queen && c.color === color).length;
    return countPocketedColor(state, color) >= total;
  }
  if (obj.type === "pocket") {
    const needQueen = !!obj.needQueen || obj.target === "queen";
    const queenOk = !needQueen || countPocketedQueen(state) > 0;
    if (obj.target === "queen") return countPocketedQueen(state) >= (Number(obj.count) || 1);
    const got = countPocketedColor(state, obj.color || "white") + (needQueen ? countPocketedQueen(state) : 0);
    return got >= (Number(obj.count) || 1) && queenOk;
  }
  return false;
}

function objectiveFailed(state, level) {
  if (!level || level.mode !== "trick") return false;
  if (isObjectiveMet(state, level)) return false;
  return (state.shotsUsed || 0) >= (Number(level.shots) || 1);
}

function objectiveText(level) {
  const obj = level.objective || {};
  if (obj.type === "win") return "Win the duel";
  if (obj.target === "queen") return `Pocket the queen in ${level.shots} shots`;
  const n = Number(obj.count) || 1;
  const base = `Pocket ${n} white coin${n === 1 ? "" : "s"}`;
  return level.shots ? `${base} in ${level.shots} shots` : base;
}

function seededRand(seed) {
  let t = (Number(seed) || 1) >>> 0;
  return function () {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function generateEndlessLevel(n) {
  const idx = Math.max(101, n);
  const rnd = seededRand(idx * 9301 + 49297);
  const tier = idx - 100;
  const duel = tier % 3 !== 0; // mostly duels, some trick shots
  if (!duel) {
    const count = Math.min(4, 1 + Math.floor(tier / 12));
    const shots = Math.max(2, count + 2 - Math.floor(tier / 30));
    const coins = [];
    const used = [];
    const place = (color, queen) => {
      for (let tries = 0; tries < 60; tries++) {
        const x = 90 + rnd() * 260;
        const y = 90 + rnd() * 220;
        if (used.some((p) => Math.hypot(p.x - x, p.y - y) < 28)) continue;
        used.push({ x, y });
        coins.push({ x: +x.toFixed(2), y: +y.toFixed(2), c: color, q: !!queen });
        return;
      }
      coins.push({ x: 120 + used.length * 25, y: 160 + (used.length % 3) * 30, c: color, q: !!queen });
    };
    for (let i = 0; i < count; i++) place("white", false);
    if (tier % 5 === 0) place("queen", true);
    const blockers = Math.min(4, Math.floor(tier / 10));
    for (let i = 0; i < blockers; i++) place("black", false);
    const needQueen = coins.some((c) => c.q);
    return {
      id: idx,
      name: `Endless Trick ${idx}`,
      mode: "trick",
      coins,
      objective: needQueen ? { type: "pocket", color: "white", count: count + 1, needQueen: true } : { type: "pocket", color: "white", count },
      shots,
      ai: null,
      turn: "w",
      note: `Endless trick shot. Pocket ${count + (needQueen ? 1 : 0)} target coin${count + (needQueen ? 1 : 0) === 1 ? "" : "s"}.`,
    };
  }
  // duel
  const pairCount = Math.min(9, 3 + Math.floor(tier / 8));
  const includeQueen = tier % 2 === 0;
  const spread = 1 + ((tier % 5) * 0.02);
  const coins = [];
  if (includeQueen) coins.push({ x: 220, y: 220, c: "queen", q: true });
  const wpos=[[140,300],[220,280],[300,300],[170,330],[270,330],[120,260],[320,260],[220,340],[180,240]];
  const bpos=[[140,140],[220,160],[300,140],[170,110],[270,110],[120,180],[320,180],[220,100],[180,200]];
  for (let i = 0; i < pairCount; i++) { const [x,y]=wpos[i]; coins.push({ x:+(220+(x-220)*spread).toFixed(2), y:+(220+(y-220)*spread).toFixed(2), c:"white" }); }
  for (let i = 0; i < pairCount; i++) { const [x,y]=bpos[i]; coins.push({ x:+(220+(x-220)*spread).toFixed(2), y:+(220+(y-220)*spread).toFixed(2), c:"black" }); }
  const err = Math.max(0.035, +(0.12 - tier * 0.0015).toFixed(3));
  const powMin = Math.min(0.82, +(0.6 + tier * 0.002).toFixed(3));
  const powVar = Math.max(0.16, +(0.32 - tier * 0.0015).toFixed(3));
  return {
    id: idx,
    name: `Endless Duel ${idx}`,
    mode: "duel",
    coins,
    objective: { type: "win", color: "white" },
    shots: null,
    ai: { err, powMin, powVar },
    turn: "w",
    note: `Endless duel ${idx}. Clear all white coins before the AI.`,
  };
}

function getLevel(n) {
  const num = Math.max(1, Math.floor(Number(n) || 1));
  if (num <= CAMPAIGN_LEVELS) return LEVELS[num - 1] || LEVELS[0];
  return generateEndlessLevel(num);
}

function resolveHits(bodies, pocketRFor) {
    for (const b of bodies) {
        if (b.pocketed) continue;
        const pr = pocketRFor(b);
        for (const p of POCKETS) {
            const dx = b.x - p[0], dy = b.y - p[1];
            if (dx * dx + dy * dy < pr * pr) {
                b.pocketed = true;
                b.vx = 0;
                b.vy = 0;
                break;
            }
        }
    }
    for (const b of bodies) {
        if (b.pocketed) continue;
        const lo = WALL + b.r, hi = BOARD - WALL - b.r;
        if (b.x < lo) { b.x = lo; b.vx = Math.abs(b.vx) * REST_WALL; }
        else if (b.x > hi) { b.x = hi; b.vx = -Math.abs(b.vx) * REST_WALL; }
        if (b.y < lo) { b.y = lo; b.vy = Math.abs(b.vy) * REST_WALL; }
        else if (b.y > hi) { b.y = hi; b.vy = -Math.abs(b.vy) * REST_WALL; }
    }
    for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        if (a.pocketed) continue;
        for (let j = i + 1; j < bodies.length; j++) {
            const c = bodies[j];
            if (c.pocketed) continue;
            const dx = c.x - a.x, dy = c.y - a.y;
            const rr = a.r + c.r;
            const d2 = dx * dx + dy * dy;
            if (d2 >= rr * rr || d2 === 0) continue;
            const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
            const overlap = rr - d;
            const tm = 1 / a.m + 1 / c.m;
            a.x -= (nx * overlap * (1 / a.m)) / tm;
            a.y -= (ny * overlap * (1 / a.m)) / tm;
            c.x += (nx * overlap * (1 / c.m)) / tm;
            c.y += (ny * overlap * (1 / c.m)) / tm;
            const rv = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
            if (rv > 0) {
                const jimp = ((1 + REST_HIT) * rv) / tm;
                a.vx -= (jimp * nx) / a.m;
                a.vy -= (jimp * ny) / a.m;
                c.vx += (jimp * nx) / c.m;
                c.vy += (jimp * ny) / c.m;
            }
        }
    }
}

function stepPhysics(st, pocketRFor = () => POCKET_R) {
    const bodies = [st.striker].concat(st.coins);
    for (let sub = 0; sub < 2; sub++) {
        for (const b of bodies) {
            if (b.pocketed || (b.vx === 0 && b.vy === 0)) continue;
            b.x += (b.vx * DT) / 2;
            b.y += (b.vy * DT) / 2;
        }
        resolveHits(bodies, pocketRFor);
    }
    for (const b of bodies) {
        if (b.pocketed || (b.vx === 0 && b.vy === 0)) continue;
        b.vx *= FRICTION;
        b.vy *= FRICTION;
        if (b.vx * b.vx + b.vy * b.vy < STOP_V * STOP_V) { b.vx = 0; b.vy = 0; }
    }
}

function allStopped(st) {
    return [st.striker].concat(st.coins).every((b) => b.pocketed || (b.vx === 0 && b.vy === 0));
}

function clearedCount(st, color) {
    return st.coins.filter((c) => c.pocketed && !c.queen && c.color === color).length;
}

function shotVel(angle, power) {
    const s = 260 + power * 640;
    return { vx: Math.cos(angle) * s, vy: Math.sin(angle) * s };
}

/* AI plays black from the top baseline */
function aiAim(st, rnd, err = 0.07, powMin = 0.62, powVar = 0.38) {
    const blacks = st.coins.filter((c) => !c.pocketed && c.color === "black");
    if (!blacks.length) return null;
    const s = st.striker;
    let best = null;
    for (const coin of blacks) {
        for (const p of POCKETS) {
            const dpx = p[0] - coin.x, dpy = p[1] - coin.y;
            const dp = Math.hypot(dpx, dpy);
            if (!dp) continue;
            const ux = dpx / dp, uy = dpy / dp;
            const ix = coin.x - ux * (coin.r + s.r);
            const iy = coin.y - uy * (coin.r + s.r);
            if (ix < WALL + s.r || ix > BOARD - WALL - s.r || iy < WALL + s.r || iy > BOARD - WALL - s.r) continue;
            const sx = clampX(ix);
            const cost = Math.hypot(ix - sx, iy - BASE_Y.b);
            if (!best || cost < best.cost) best = { cost, sx, ix, iy };
        }
    }
    if (!best) return { sx: 220, angle: Math.PI / 2, power: 0.8 };
    const ang = Math.atan2(best.iy - BASE_Y.b, best.ix - best.sx) + (rnd() - 0.5) * err;
    return { sx: best.sx, angle: ang, power: powMin + rnd() * powVar };
}

/* ray-march prediction for the aim-assist cheat (max 2 wall bounces) */
function predictPath(st, angle, maxLen = 900) {
    let x = st.striker.x, y = st.striker.y;
    let ux = Math.cos(angle), uy = Math.sin(angle);
    const r = R_STR, lo = WALL + r, hi = BOARD - WALL - r;
    const pts = [[x, y]];
    let remaining = maxLen, bounces = 0, hit = null;
    while (remaining > 0 && bounces <= 2) {
        let tX = Infinity, tY = Infinity;
        if (ux < 0) tX = (lo - x) / ux; else if (ux > 0) tX = (hi - x) / ux;
        if (uy < 0) tY = (lo - y) / uy; else if (uy > 0) tY = (hi - y) / uy;
        let tCoin = Infinity, coinHit = null;
        for (const c of st.coins) {
            if (c.pocketed) continue;
            const fx = x - c.x, fy = y - c.y, R = r + c.r;
            const b = fx * ux + fy * uy;
            const disc = b * b - (fx * fx + fy * fy - R * R);
            if (disc < 0) continue;
            const t = -b - Math.sqrt(disc);
            if (t > 1e-6 && t < tCoin) { tCoin = t; coinHit = c; }
        }
        const t = Math.min(tX, tY, tCoin, remaining);
        x += ux * t; y += uy * t; remaining -= t;
        if (coinHit && t === tCoin) { pts.push([x, y]); hit = { coin: coinHit, x, y }; break; }
        if (t === tX && tX <= tY) { pts.push([x, y]); ux = -ux; bounces++; }
        else if (t === tY) { pts.push([x, y]); uy = -uy; bounces++; }
        else { pts.push([x, y]); break; }
    }
    return { pts, hit };
}

/* ================= mount ================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"carrom"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    const authority = !online || room.isHost;
    let roomData = room?.room || null;
    let state = null;

    /* local-only UI / cheat state (never synced) */
    const cheats = { assist: false, magnet: false, noFoul: false, slow: false, weakAI: false };
    let aimAngle = -Math.PI / 2;
    let aimPower = 0.55;
    let pulling = false, pullPt = null, ptrMode = null;
    let lastTurnId = -1;
    let before = { o: 0, q: 0, s: false };
    let acc = 0, simTime = 0, pubT = 0, lastT = 0, raf = null;
    let destroyed = false;
    let cheatsOpen = false;
    let helpOpen = true; /* "How to play" muncul lebih dulu setiap kali masuk game */
    let paused = false;
    const timers = new Set();
    const timerRec = new Map();
    let deferredTimers = [];
    const holdStops = [];
    const unsubs = [];

    /* pause-aware timers: keep Date.now() due anchors, replay the remaining
       delay on resume so the AI bot and FX never jump ahead after a pause. */
    const later = (fn, ms) => {
        if (paused) { deferredTimers.push({ wait: ms, fn }); return null; }
        const id = setTimeout(() => {
            timers.delete(id);
            timerRec.delete(id);
            if (!destroyed) fn();
        }, ms);
        timers.add(id);
        timerRec.set(id, { due: Date.now() + ms, fn });
        return id;
    };
    const clearAiTimers = () => {
        for (const id of timers) clearTimeout(id);
        timers.clear();
        timerRec.clear();
        deferredTimers = [];
    };
    function pauseTimers() {
        const now = Date.now();
        for (const [id, rec] of timerRec) {
            clearTimeout(id);
            deferredTimers.push({ wait: Math.max(0, rec.due - now), fn: rec.fn });
        }
        timers.clear();
        timerRec.clear();
    }
    function resumeTimers() {
        const queue = deferredTimers;
        deferredTimers = [];
        for (const t of queue) later(t.wait, t.fn);
    }

    /* campaign progress (versioned; legacy carromBest is intentionally not reused) */
    const campaignMode = !online;
    let progress = campaignMode ? loadProgress() : { schema: PROGRESS_SCHEMA, unlocked: 1, bestScore: 0, stars: {}, seenHelp: false };
    let levelNum = Math.max(1, Number(progress.unlocked) || 1);
    let levelDef = campaignMode ? getLevel(levelNum) : null;
    let best = Math.max(0, Number(progress.bestScore) || 0);

    /* ---------- DOM ---------- */
    /* ---------- shell (UI kit) ---------- */
    const ui = createGameShell(root, {
      prefix: "carrom-game",
      dataKey: "carrom",
      boardClass: "ca-board",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip" data-hud="level">Level 1</span>' },
        { raw: '<span class="gui-chip" data-hud="shots">Shots</span>' },
        { raw: '<span class="gui-chip ca-chip ca-chip-w"><i class="ca-dot ca-dot-w"></i>W <b data-hud="wleft">9</b><em data-hud="wscore">0</em></span>' },
        { raw: '<span class="gui-chip ca-chip ca-chip-b"><i class="ca-dot ca-dot-b"></i>B <b data-hud="bleft">9</b><em data-hud="bscore">0</em></span>' },
        { raw: '<span class="gui-chip" data-hud="turn">Turn</span>' },
        { raw: '<span class="gui-chip" data-hud="power-chip">PWR <b data-hud="power">55</b>%</span>' },
        { raw: '<span class="gui-chip ca-note" data-hud="note"></span>' },
      ],
      controls: [
        { label: "Shoot", icon: "target", attrs: ' data-shoot aria-label="Shoot" title="Shoot (Space)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", { class: "ca-svg", viewBox: "0 0 440 440", preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Carrom board" }, board);
          const world = mk("g", { "data-g": "world" }, svg);
          mk("g", { "data-g": "board" }, world);
          mk("g", { "data-g": "guide" }, world);
          mk("g", { "data-g": "fx" }, svg);
          mk("rect", { "data-hit": "", x: 0, y: 0, width: 440, height: 440, fill: "transparent" }, svg);
          return { svg };
        },
      },
      overlays: {
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close",
          toggles: [
            { key: "cheat", value: "assist", label: "Aim assist" },
            { key: "cheat", value: "magnet", label: "Magnet pockets" },
            { key: "cheat", value: "noFoul", label: "Ignore fouls" },
            { key: "cheat", value: "slow", label: "Slow motion" },
            { key: "cheat", value: "weakAI", label: "Weak AI" },
          ],
          cardActions: [
            { key: "cheat-act", value: "skip", label: "Skip AI turn" },
            { key: "cheat-act", value: "pocket", label: "Pocket a white" },
          ],
          note: "AI mode only",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span class="ca-over-title" data-el="overTitle">Game over</span>',
          body: '<p class="ca-over-sub" data-el="overSub"></p>',
          note: "Press R to restart",
          primary: "Play again", primaryAction: "restart",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              '<span class="gui-kbd">← →</span> slide the striker, <span class="gui-kbd">A D</span> rotate aim',
              '<span class="gui-kbd">↑ ↓</span> raise / lower power, <span class="gui-kbd">Space</span> shoot',
              "Drag the striker backwards on the board to slingshot.",
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Use the Move / Aim / Power buttons below the board, then Shoot.",
              "Or drag on the board to aim and release to shoot.",
            ] },
            { title: "Rules", items: [
              "Pocket all 9 of your colour before your opponent does.",
              "The red queen is worth +200; every normal coin is +100.",
              "Pocketing a coin earns an extra turn; a foul costs 50 points.",
              "A coin toss decides who starts; in rooms sides are random.",
              "Cheats are available in AI mode only.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const bar = mk("div", { class: "ca-controls", "data-controls": "" }, padEl);
          const groups = [
            ["Move", [["left", "arrowLeft", "Move striker left", "Move left"], ["right", "arrowRight", "Move striker right", "Move right"]]],
            ["Aim", [["rotl", "rotateCcw", "Rotate aim left", "Aim left"], ["rotr", "rotateCw", "Rotate aim right", "Aim right"]]],
            ["Power", [["powd", "minus", "Less power", "Less power"]]],
          ];
          for (const [lab, buttons] of groups) {
            const group = mk("div", { class: "ca-group" }, bar);
            mk("span", { class: "ca-lab", text: lab }, group);
            const row = mk("span", { class: "ca-btns" }, group);
            for (const [act, icon, aria, title] of buttons) {
              const b = mk("button", { class: "ca-btn", type: "button", "data-ctl": act, "aria-label": aria, title }, row);
              b.insertAdjacentHTML("beforeend", iconSVG(icon, { size: 15 }));
            }
            if (lab === "Power") {
              const meter = mk("span", { class: "ca-meter" }, row);
              mk("i", { "data-power": "" }, meter);
              const b = mk("button", { class: "ca-btn", type: "button", "data-ctl": "powu", "aria-label": "More power", title: "More power" }, row);
              b.insertAdjacentHTML("beforeend", iconSVG("plus", { size: 15 }));
            }
          }
          mk("button", { class: "ca-shoot", type: "button", "data-ctl": "shoot", text: "Shoot" }, bar);
        },
      },
    });
    if ((typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
        (typeof window !== "undefined" && window.innerWidth <= 640)) {
        ui.app.classList.add("touch");
    }

    const $ = (s, r) => (r || root).querySelector(s);
    const app = $("[data-carrom]");
    const board = $("[data-board]");
    const svgEl = $(".ca-svg");
    const worldG = $('[data-g="world"]');
    const boardG = $('[data-g="board"]');
    const guideG = $('[data-g="guide"]');
    const fxG = $('[data-g="fx"]');
    const controlsEl = $("[data-controls]");
    const powerEl = $("[data-power]");
    const shootBtn = $('[data-ctl="shoot"]');
    const hudShoot = $("[data-shoot]");
    const ov = {
        cheat: $('[data-ov="cheat"]'),
        pause: $('[data-ov="pause"]'),
        over: $('[data-ov="over"]'),
        help: $('[data-ov="help"]'),
    };
    const overTitle = $('[data-el="overTitle"]');
    const overSub = $('[data-el="overSub"]');
    const hud = {
        level: $('[data-hud="level"]'),
        shots: $('[data-hud="shots"]'),
        wleft: $('[data-hud="wleft"]'),
        bleft: $('[data-hud="bleft"]'),
        wscore: $('[data-hud="wscore"]'),
        bscore: $('[data-hud="bscore"]'),
        turn: $('[data-hud="turn"]'),
        power: $('[data-hud="power"]'),
        note: $('[data-hud="note"]'),
    };
    const chips = { w: $(".ca-chip-w"), b: $(".ca-chip-b") };

    /* ---------- helpers ---------- */
    const mySide = () => (online ? (state ? state.sides[playerIndex] : "w") : "w");
    const flipped = () => mySide() === "b";
    const isMyTurnAim = () =>
        Boolean(state) && !paused && !helpOpen && !cheatsOpen &&
        state.phase === "aim" && !state.winner && state.turn === mySide();
    const pocketRFor = (b) =>
        !online && cheats.magnet && (b.queen || b.color === "white") ? 27 : POCKET_R;

    function freshState() {
        if (online) {
            const turn = Math.random() < 0.5 ? "w" : "b"; // random first turn
            const sides = Math.random() < 0.5 ? ["w", "b"] : ["b", "w"]; // random player side
            const striker = mkBody(220, BASE_Y[turn], R_STR, M_STR, "striker");
            return {
                coins: makeCoins(),
                striker,
                turn,
                turnId: 0,
                phase: "aim",
                scores: { w: 0, b: 0 },
                winner: null,
                sides,
                note: "Coin toss - " + (turn === "w" ? "White" : "Black") + " starts",
                seq: 0,
                levelId: 0,
                levelMode: "duel",
                shotsUsed: 0,
                shotsLimit: null,
                objective: { type: "win", color: "white" },
            };
        }
        const lv = levelDef || getLevel(levelNum);
        const turn = lv.turn || "w";
        const striker = mkBody(220, BASE_Y[turn], R_STR, M_STR, "striker");
        const coins = cloneCoins(lv.coins);
        return {
            coins,
            striker,
            turn,
            turnId: 0,
            phase: "aim",
            scores: { w: 0, b: 0 },
            winner: null,
            sides: ["w", "b"],
            note: lv.note || objectiveText(lv),
            seq: 0,
            levelId: lv.id,
            levelName: lv.name,
            levelMode: lv.mode,
            shotsUsed: 0,
            shotsLimit: lv.shots == null ? null : Number(lv.shots),
            objective: lv.objective || { type: "win", color: "white" },
        };
    }

    function respawn(side) {
        const s = state.striker;
        s.pocketed = false;
        s.vx = 0;
        s.vy = 0;
        s.x = 220;
        s.y = BASE_Y[side];
    }

    function syncTurnUi() {
        if (!state || state.turnId === lastTurnId) return;
        lastTurnId = state.turnId;
        pulling = false;
        pullPt = null;
        ptrMode = null;
        if (state.phase === "aim" && state.turn === mySide()) {
            aimAngle = mySide() === "w" ? -Math.PI / 2 : Math.PI / 2;
            aimPower = 0.55;
        }
    }

    /* ---------- render ---------- */
    function staticBoard() {
        let s = "";
        s += `<rect x="1" y="1" width="438" height="438" rx="16" fill="#f4f1e8" stroke="#e2ddcf" stroke-width="2"/>`;
        s += `<rect x="10" y="10" width="420" height="420" rx="10" fill="#fbf9f3" stroke="#ece7da" stroke-width="1.5"/>`;
        for (const p of POCKETS) s += `<circle cx="${p[0]}" cy="${p[1]}" r="${POCKET_R}" fill="#2e2a24"/>`;
        s += `<circle cx="220" cy="220" r="54" fill="none" stroke="#e3ddcc" stroke-width="1.5"/>`;
        s += `<circle cx="220" cy="220" r="14" fill="none" stroke="#e8c9c4" stroke-width="1.5"/>`;
        for (const y of [BASE_Y.w, BASE_Y.b]) {
            s += `<path d="M${BASE_X_MIN} ${y}H${BASE_X_MAX}" stroke="#d8d2c2" stroke-width="2" fill="none"/>`;
            s += `<circle cx="${BASE_X_MIN}" cy="${y}" r="4" fill="#cf6b5f"/><circle cx="${BASE_X_MAX}" cy="${y}" r="4" fill="#cf6b5f"/>`;
        }
        return s;
    }
    const STATIC = staticBoard();

    function coinSvg(b) {
        if (b.pocketed) return "";
        if (b.queen) return `<circle cx="${b.x}" cy="${b.y}" r="${b.r}" fill="#d9534f" stroke="#b03e3a" stroke-width="1.5"/>`;
        if (b.color === "white") return `<circle cx="${b.x}" cy="${b.y}" r="${b.r}" fill="#ffffff" stroke="#c9c4b8" stroke-width="1.5"/>`;
        return `<circle cx="${b.x}" cy="${b.y}" r="${b.r}" fill="#2b2f36" stroke="#171a1f" stroke-width="1.5"/>`;
    }

    function strikerSvg(b) {
        if (b.pocketed) return "";
        let s = `<circle cx="${b.x}" cy="${b.y}" r="${b.r}" fill="#4c7dff" stroke="#ffffff" stroke-width="2"/><circle cx="${b.x}" cy="${b.y}" r="3.5" fill="#ffffff"/>`;
        if (isMyTurnAim())
            s += `<circle cx="${b.x}" cy="${b.y}" r="${b.r + 7}" fill="none" stroke="#4c7dff55" stroke-width="1.5" stroke-dasharray="2 4"/>`;
        return s;
    }

    function renderGuide() {
        if (!isMyTurnAim()) { guideG.innerHTML = ""; return; }
        const s = state.striker;
        const col = aimPower > 0.75 ? "#d9534f" : aimPower > 0.45 ? "#dfa63e" : "#4c7dff";
        let g = "";
        if (!online && cheats.assist) {
            const pr = predictPath(state, aimAngle);
            g += `<polyline points="${pr.pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="6 6" opacity="0.85"/>`;
            if (pr.hit) {
                g += `<circle cx="${pr.hit.x}" cy="${pr.hit.y}" r="${R_STR}" fill="none" stroke="${col}" stroke-width="1.5" opacity="0.7"/>`;
                const c = pr.hit.coin;
                let nx = c.x - pr.hit.x, ny = c.y - pr.hit.y;
                const d = Math.hypot(nx, ny) || 1;
                nx /= d; ny /= d;
                g += `<line x1="${c.x}" y1="${c.y}" x2="${c.x + nx * 52}" y2="${c.y + ny * 52}" stroke="${col}" stroke-width="2" opacity="0.8"/>`;
                g += `<circle cx="${c.x + nx * 52}" cy="${c.y + ny * 52}" r="3.5" fill="${col}"/>`;
            }
        } else {
            const len = 54 + aimPower * 130;
            const ux = Math.cos(aimAngle), uy = Math.sin(aimAngle);
            g += `<line x1="${s.x}" y1="${s.y}" x2="${s.x + ux * len}" y2="${s.y + uy * len}" stroke="${col}" stroke-width="2.5" stroke-dasharray="7 6"/>`;
            g += `<circle cx="${s.x + ux * len}" cy="${s.y + uy * len}" r="4.5" fill="${col}"/>`;
        }
        if (pulling && pullPt) {
            g += `<line x1="${s.x}" y1="${s.y}" x2="${pullPt.x}" y2="${pullPt.y}" stroke="#9aa1ab" stroke-width="1.5" stroke-dasharray="3 5" opacity="0.8"/>`;
            g += `<circle cx="${pullPt.x}" cy="${pullPt.y}" r="5" fill="none" stroke="#9aa1ab" stroke-width="1.5"/>`;
        }
        guideG.innerHTML = g;
    }

    function render() {
        if (!state) {
            boardG.innerHTML = STATIC;
            hud.note.textContent = "Waiting for host…";
            hud.note.hidden = false;
            hud.turn.textContent = "WAIT HOST";
            controlsEl.classList.add("off");
            shootBtn.disabled = true;
            hudShoot.disabled = true;
        } else {
            syncTurnUi();
            const flip = flipped();
            worldG.setAttribute("transform", flip ? "rotate(180 220 220)" : "");
            let s = STATIC;
            for (const c of state.coins) s += coinSvg(c);
            s += strikerSvg(state.striker);
            boardG.innerHTML = s;
            renderGuide();

            const wTotal = state.coins.filter((c) => !c.queen && c.color === "white").length;
            const bTotal = state.coins.filter((c) => !c.queen && c.color === "black").length;
            hud.wleft.textContent = Math.max(0, wTotal - clearedCount(state, "white"));
            hud.bleft.textContent = Math.max(0, bTotal - clearedCount(state, "black"));
            hud.wscore.textContent = state.scores.w;
            hud.bscore.textContent = state.scores.b;
            const live = state.phase !== "over";
            chips.w.classList.toggle("on", live && state.turn === "w");
            chips.b.classList.toggle("on", live && state.turn === "b");
            hud.turn.textContent =
                state.phase === "over"
                    ? "GAME OVER"
                    : state.phase === "sim"
                        ? "IN PLAY"
                        : isMyTurnAim()
                            ? "YOUR TURN"
                            : online ? "RIVAL TURN" : "AI TURN";
            if (campaignMode) {
                const lv = levelDef || getLevel(levelNum);
                const endless = (state.levelId || levelNum) > CAMPAIGN_LEVELS;
                hud.level.textContent = "Level " + (state.levelId || levelNum) + (endless ? "+" : "");
                if (state.shotsLimit != null) {
                    const left = Math.max(0, state.shotsLimit - (Number(state.shotsUsed) || 0));
                    hud.shots.textContent = "Shots " + left + "/" + state.shotsLimit;
                } else {
                    hud.shots.textContent = lv.mode === "duel" ? "Duel" : "Shots";
                }
                hud.shots.hidden = false;
                if (!state.note) state.note = objectiveText(lv);
            } else {
                hud.level.textContent = "Classic";
                hud.shots.textContent = "Free";
                hud.shots.hidden = false;
            }
            const noteText = state.note || "";
            hud.note.textContent = noteText;
            hud.note.hidden = !noteText;
            hud.power.textContent = Math.round(aimPower * 100);
            powerEl.style.width = Math.round(aimPower * 100) + "%";
            const can = isMyTurnAim();
            controlsEl.classList.toggle("off", !can);
            shootBtn.disabled = !can;
            hudShoot.disabled = !can;

            const isOver = state.phase === "over";
            if (isOver) {
                const iWin = state.winner === mySide();
                if (campaignMode) {
                    const lvId = state.levelId || levelNum;
                    const clearedCampaign = iWin && lvId === CAMPAIGN_LEVELS;
                    overTitle.textContent = iWin ? (clearedCampaign ? "Campaign Complete!" : "Level Clear!") : "Level Failed";
                    overTitle.className = "ca-over-title " + (iWin ? "win" : "lose");
                    const nextLabel = iWin ? (clearedCampaign ? "Start Endless (101)" : "Next Level") : "Retry Level";
                    const primary = ov.over ? ov.over.querySelector("[data-restart]") : null;
                    if (primary) primary.textContent = nextLabel;
                    const shotsInfo = state.shotsLimit != null ? (" | Shots " + (state.shotsUsed || 0) + "/" + state.shotsLimit) : "";
                    overSub.textContent = "Level " + lvId + (lvId > CAMPAIGN_LEVELS ? " (Endless)" : "/100") + " | White " + state.scores.w + " - Black " + state.scores.b + shotsInfo + " | Best " + best;
                } else {
                    overTitle.textContent = online ? (iWin ? "You win" : "Opponent wins") : (iWin ? "You win" : "AI wins");
                    overTitle.className = "ca-over-title " + (iWin ? "win" : "lose");
                    const primary = ov.over ? ov.over.querySelector("[data-restart]") : null;
                    if (primary) primary.textContent = "Play again";
                    overSub.textContent = "White " + state.scores.w + " - Black " + state.scores.b + (!online ? " - Best " + best : "");
                }
            }
        }
        syncUI();
    }

    function syncUI() {
        const isOver = Boolean(state && state.phase === "over");
        ov.over.hidden = !isOver || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", Object.values(cheats).some(Boolean));
        ui.setButton("pause", { label: paused ? "Resume" : "Pause" });
        root.querySelectorAll("[data-cheat]").forEach((b) => {
            const on = Boolean(cheats[b.dataset.cheat]);
            b.classList.toggle("on", on);
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }

    function pop(wx, wy, text) {
        const el = document.createElementNS("http://www.w3.org/2000/svg", "text");
        const x = flipped() ? BOARD - wx : wx;
        const y = flipped() ? BOARD - wy : wy;
        el.setAttribute("x", x);
        el.setAttribute("y", y - 18);
        el.setAttribute("text-anchor", "middle");
        el.setAttribute("class", "ca-pop");
        el.textContent = text;
        fxG.appendChild(el);
        later(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 850);
    }

    /* ---------- sync ---------- */
    function publish() {
        state.seq++;
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, playerIndex);
    }

    function applyAction(a, actor) {
        if (!authority || !a) return;
        if (a.t === "restart") {
            if (campaignMode && state && state.phase === "over") {
                if (state.campaignResult === "win") loadLevel((state.levelId || levelNum) + 1);
                else loadLevel(state.levelId || levelNum);
                return;
            }
            newGame();
            return;
        }
        if (a.t === "nextLevel") { if (campaignMode) loadLevel(levelNum + 1); return; }
        if (a.t === "retryLevel") { if (campaignMode) loadLevel(levelNum); return; }
        if (!state || state.phase !== "aim" || state.winner) return;
        const side = online ? state.sides[actor] : "w";
        if (side !== state.turn) return;
        if (a.t === "shoot") {
            if (!Number.isFinite(a.angle) || !Number.isFinite(a.power) || !Number.isFinite(a.x)) return;
            doShoot(clampX(a.x), a.angle, clamp01(a.power));
        }
    }

    /* ---------- turn flow (authority only) ---------- */
    function snapshotBefore() {
        const own = state.turn === "w" ? "white" : "black";
        before = {
            o: clearedCount(state, own),
            q: state.coins.filter((c) => c.pocketed && c.queen).length,
            s: state.striker.pocketed,
        };
    }

    function doShoot(x, angle, power) {
        state.striker.x = clampX(x);
        state.striker.y = BASE_Y[state.turn];
        const v = shotVel(angle, power);
        state.striker.vx = v.vx;
        state.striker.vy = v.vy;
        snapshotBefore();
        if (campaignMode && state.turn === "w") state.shotsUsed = (Number(state.shotsUsed) || 0) + 1;
        state.phase = "sim";
        state.note = "";
        simTime = 0;
        acc = 0;
        pubT = 0;
        pulling = false;
        pullPt = null;
        ptrMode = null;
        publish();
    }

    function finishBest() {
        if (online) return;
        try {
            if (state.scores.w > best) {
                best = state.scores.w;
            }
            if (campaignMode) {
                progress.bestScore = Math.max(Number(progress.bestScore) || 0, best);
                saveProgress(progress);
            } else {
                localStorage.setItem(META.bestKey, String(best));
            }
        } catch (_) { }
    }

    function resolveShot() {
        const side = state.turn;
        const own = side === "w" ? "white" : "black";
        const name = side === "w" ? "White" : "Black";
        const now = {
            o: clearedCount(state, own),
            q: state.coins.filter((c) => c.pocketed && c.queen).length,
            s: state.striker.pocketed,
        };
        const dO = now.o - before.o, dQ = now.q - before.q;
        const foul = now.s && !before.s;
        const ignoreFoul = !online && cheats.noFoul && side === "w";
        let extra = false;
        if (dO > 0) { state.scores[side] += 100 * dO; pop(220, side === "w" ? 300 : 140, "+" + 100 * dO); }
        if (dQ > 0) { state.scores[side] += 200; pop(220, side === "w" ? 278 : 162, "Queen +200"); }
        if (foul && !ignoreFoul) {
            state.scores[side] = Math.max(0, state.scores[side] - 50);
            state.note = name + " foul -50";
        } else if (dO + dQ > 0) {
            extra = true;
            state.note = name + (dQ > 0 ? " - queen +200" : " +" + 100 * dO) + " - extra turn";
        } else {
            state.note = name + " - no pocket";
        }
        if (foul && ignoreFoul) state.note += " - foul ignored";

        if (campaignMode) {
            const lv = levelDef || getLevel(levelNum);
            const won = isObjectiveMet(state, lv);
            const failed = !won && objectiveFailed(state, lv);
            if (won) {
                state.winner = "w";
                state.phase = "over";
                state.campaignResult = "win";
                finishBest();
                // unlock next
                progress.unlocked = Math.max(Number(progress.unlocked) || 1, Math.min(CAMPAIGN_LEVELS + 999, (state.levelId || levelNum) + 1));
                progress.bestScore = Math.max(Number(progress.bestScore) || 0, Number(state.scores.w) || 0);
                saveProgress(progress);
                publish();
                return;
            }
            if (failed) {
                state.winner = "b";
                state.phase = "over";
                state.campaignResult = "lose";
                state.note = "Out of shots";
                publish();
                return;
            }
            // trick mode: player keeps turn
            if (lv.mode === "trick") {
                state.turn = "w";
                state.turnId++;
                respawn("w");
                state.phase = "aim";
                const left = (Number(lv.shots) || 0) - (Number(state.shotsUsed) || 0);
                if (left >= 0) state.note = (state.note ? state.note + " | " : "") + left + " shot" + (left === 1 ? "" : "s") + " left";
                publish();
                return;
            }
            // duel mode: normal duel rules but win condition is level objective (clear your coins)
            const wTotal = state.coins.filter((c) => !c.queen && c.color === "white").length;
            const bTotal = state.coins.filter((c) => !c.queen && c.color === "black").length;
            const wDone = wTotal > 0 && clearedCount(state, "white") >= wTotal;
            const bDone = bTotal > 0 && clearedCount(state, "black") >= bTotal;
            if (wDone || bDone) {
                const playerWon = wDone;
                state.winner = playerWon ? "w" : "b";
                state.phase = "over";
                state.campaignResult = playerWon ? "win" : "lose";
                if (playerWon) {
                    finishBest();
                    progress.unlocked = Math.max(Number(progress.unlocked) || 1, Math.min(CAMPAIGN_LEVELS + 999, (state.levelId || levelNum) + 1));
                    progress.bestScore = Math.max(Number(progress.bestScore) || 0, Number(state.scores.w) || 0);
                    saveProgress(progress);
                }
                publish();
                return;
            }
            if (!extra) state.turn = side === "w" ? "b" : "w";
            state.turnId++;
            respawn(state.turn);
            state.phase = "aim";
            publish();
            if (state.turn === "b") scheduleAi();
            return;
        }

        const wDone = clearedCount(state, "white") >= N_COINS;
        const bDone = clearedCount(state, "black") >= N_COINS;
        if (wDone || bDone) {
            state.winner = wDone ? "w" : "b";
            state.phase = "over";
            finishBest();
            publish();
            return;
        }
        if (!extra) state.turn = side === "w" ? "b" : "w";
        state.turnId++;
        respawn(state.turn);
        state.phase = "aim";
        publish();
        if (!online && state.turn === "b") scheduleAi();
    }

    function scheduleAi() {
        clearAiTimers();
        if (campaignMode && levelDef && levelDef.mode === "trick") return;
        later(() => {
            if (!state || state.phase !== "aim" || state.turn !== "b" || helpOpen) return;
            const ai = (campaignMode && levelDef && levelDef.ai) ? levelDef.ai : null;
            const err = cheats.weakAI ? 0.55 : (ai ? ai.err : 0.07);
            const powMin = cheats.weakAI ? 0.3 : (ai ? ai.powMin : 0.62);
            const powVar = cheats.weakAI ? 0.7 : (ai ? ai.powVar : 0.38);
            const a = aiAim(state, Math.random, err, powMin, powVar);
            state.striker.x = a ? a.sx : 220;
            state.striker.y = BASE_Y.b;
            state.note = "AI aiming";
            render();
            later(() => {
                if (!state || state.phase !== "aim" || state.turn !== "b" || helpOpen) return;
                doShoot(a ? a.sx : 220, a ? a.angle : Math.PI / 2, a ? a.power : 0.8);
            }, 600);
        }, 700);
    }

    function loadLevel(n) {
        levelNum = Math.max(1, Math.floor(Number(n) || 1));
        levelDef = campaignMode ? getLevel(levelNum) : null;
        clearAiTimers();
        paused = false;
        lastT = 0;
        state = freshState();
        lastTurnId = -1;
        acc = 0;
        simTime = 0;
        pubT = 0;
        cheatsOpen = false;
        publish();
        if (!online && state.turn === "b") scheduleAi();
    }

    function newGame() {
        if (campaignMode) {
            loadLevel(levelNum);
            return;
        }
        clearAiTimers();
        paused = false;
        lastT = 0;
        state = freshState();
        lastTurnId = -1;
        acc = 0;
        simTime = 0;
        pubT = 0;
        cheatsOpen = false;
        publish();
        if (!online && state.turn === "b") scheduleAi();
    }

    function togglePause(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) pauseTimers();
        else { resumeTimers(); lastT = 0; /* discard the wall-clock gap */ }
        render();
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        else if (!online && state && state.phase === "aim" && state.turn === "b") {
            /* panduan menahan giliran AI - lanjutkan setelah modal ditutup */
            scheduleAi();
        }
        render();
    }

    /* ---------- main loop ---------- */
    function frame(t) {
        raf = requestAnimationFrame(frame);
        if (!lastT) { lastT = t; return; }
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        if (paused) return; /* freeze physics + bot; lastT keeps advancing */
        if (!state || state.phase !== "sim") return;
        const scale = !online && cheats.slow ? 0.45 : 1;
        acc += dt * scale;
        let guard = 0;
        while (acc >= DT && guard < 6) {
            stepPhysics(state, pocketRFor);
            acc -= DT;
            simTime += DT;
            guard++;
        }
        if (guard >= 6) acc = 0;
        render();
        if (authority) {
            if (online) {
                pubT += dt;
                if (pubT > 0.12) { pubT = 0; publish(); }
            }
            if (allStopped(state) || simTime > 9) {
                [state.striker].concat(state.coins).forEach((b) => { b.vx = 0; b.vy = 0; });
                resolveShot();
            }
        } else if (allStopped(state) || simTime > 9) {
            /* guest freezes and waits for the host snapshot */
            acc = 0;
        }
    }

    /* ---------- pointer input (slingshot pull + baseline slide) ---------- */
    function toBoard(e) {
        const r = svgEl.getBoundingClientRect();
        const scale = Math.min(r.width, r.height) / BOARD || 1; /* xMidYMid meet */
        const ox = (r.width - BOARD * scale) / 2;
        const oy = (r.height - BOARD * scale) / 2;
        let x = (e.clientX - r.left - ox) / scale;
        let y = (e.clientY - r.top - oy) / scale;
        if (flipped()) { x = BOARD - x; y = BOARD - y; }
        return { x, y };
    }

    function slideTo(x) {
        /* local preview only; final x travels with the shoot action */
        state.striker.x = clampX(x);
        state.striker.y = BASE_Y[mySide()];
        render();
    }

    function updatePull(p) {
        pullPt = p;
        const s = state.striker;
        const dx = s.x - p.x, dy = s.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 4) {
            aimAngle = Math.atan2(dy, dx);
            aimPower = clamp01(d / 150);
        }
        render();
    }

    function fireShot() {
        if (!isMyTurnAim()) return;
        submitAction({ t: "shoot", x: state.striker.x, angle: aimAngle, power: aimPower });
    }

    function onPointerDown(e) {
        if (!isMyTurnAim()) return;
        const p = toBoard(e);
        const s = state.striker;
        const d = Math.hypot(p.x - s.x, p.y - s.y);
        if (d < 46) {
            ptrMode = "pull";
            pulling = true;
            updatePull(p);
        } else if (Math.abs(p.y - BASE_Y[mySide()]) < 24) {
            ptrMode = "slide";
            slideTo(p.x);
        } else return;
        if (svgEl.setPointerCapture) { try { svgEl.setPointerCapture(e.pointerId); } catch (_) { } }
        e.preventDefault();
    }
    function onPointerMove(e) {
        if (!ptrMode || !isMyTurnAim()) return;
        const p = toBoard(e);
        if (ptrMode === "pull") updatePull(p);
        else slideTo(p.x);
    }
    function onPointerUp(e) {
        if (ptrMode === "pull") {
            const p = toBoard(e);
            const s = state.striker;
            const d = Math.hypot(s.x - p.x, s.y - p.y);
            pulling = false;
            pullPt = null;
            ptrMode = null;
            if (d >= 14) fireShot();
            else render();
        } else {
            ptrMode = null;
        }
    }
    function onPointerCancel() {
        pulling = false;
        pullPt = null;
        ptrMode = null;
        render();
    }

    svgEl.addEventListener("pointerdown", onPointerDown);
    svgEl.addEventListener("pointermove", onPointerMove);
    svgEl.addEventListener("pointerup", onPointerUp);
    svgEl.addEventListener("pointercancel", onPointerCancel);

    /* ---------- virtual buttons (hold to repeat) ---------- */
    const screenDir = (d) => (flipped() ? -d : d);
    const ctlFns = {
        left: () => { if (isMyTurnAim()) slideTo(state.striker.x + screenDir(-6)); },
        right: () => { if (isMyTurnAim()) slideTo(state.striker.x + screenDir(6)); },
        rotl: () => { if (isMyTurnAim()) { aimAngle -= 0.03; render(); } },
        rotr: () => { if (isMyTurnAim()) { aimAngle += 0.03; render(); } },
        powd: () => { if (isMyTurnAim()) { aimPower = clamp01(aimPower - 0.04); render(); } },
        powu: () => { if (isMyTurnAim()) { aimPower = clamp01(aimPower + 0.04); render(); } },
    };
    root.querySelectorAll("[data-ctl]").forEach((btn) => {
        const key = btn.dataset.ctl;
        if (key === "shoot") return; // handled by click delegation
        const fn = ctlFns[key];
        let iv = null;
        const stop = () => { if (iv) { clearInterval(iv); iv = null; } };
        const start = (e) => {
            e.preventDefault();
            if (btn.disabled || !isMyTurnAim()) return;
            fn();
            stop();
            iv = setInterval(() => { if (isMyTurnAim()) fn(); else stop(); }, 70);
            if (btn.setPointerCapture) { try { btn.setPointerCapture(e.pointerId); } catch (_) { } }
        };
        btn.addEventListener("pointerdown", start);
        btn.addEventListener("pointerup", stop);
        btn.addEventListener("pointercancel", stop);
        holdStops.push(stop);
    });

    /* ---------- keyboard (desktop) ---------- */
    function onKey(e) {
        if (destroyed) return;
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        const c = e.code;
        /* priority: help -> cheats -> pause/escape -> game actions */
        if (c === "KeyH") { if (!e.repeat) toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!e.repeat && !online && !helpOpen) { cheatsOpen = !cheatsOpen; render(); } e.preventDefault(); return; }
        if (c === "KeyP") { if (!e.repeat && !helpOpen && !cheatsOpen) togglePause(); e.preventDefault(); return; }
        if (c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else if (paused) togglePause(false);
            e.preventDefault();
            return;
        }
        if (c === "KeyR") { if (!e.repeat && !helpOpen && !cheatsOpen) submitAction({ t: "restart" }); e.preventDefault(); return; }
        if (helpOpen || cheatsOpen || paused) { e.preventDefault(); return; }
        const gameKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "Enter", "KeyA", "KeyD"];
        if (!gameKeys.includes(c)) return;
        e.preventDefault();
        if (!isMyTurnAim()) return;
        if (c === "ArrowLeft") slideTo(state.striker.x + screenDir(-8));
        else if (c === "ArrowRight") slideTo(state.striker.x + screenDir(8));
        else if (c === "ArrowUp") { aimPower = clamp01(aimPower + 0.05); render(); }
        else if (c === "ArrowDown") { aimPower = clamp01(aimPower - 0.05); render(); }
        else if (c === "KeyA") { aimAngle -= 0.035; render(); }
        else if (c === "KeyD") { aimAngle += 0.035; render(); }
        else if ((c === "Space" || c === "Enter") && !e.repeat) fireShot();
    }
    document.addEventListener("keydown", onKey);

    /* ---------- cheats (AI mode only) ---------- */
    function onCheatChange(e) {
        const k = e.target && e.target.dataset ? e.target.dataset.cheat : null;
        if (!k || online) return;
        cheats[k] = Boolean(e.target.checked);
        render();
    }
    ov.cheat.addEventListener("change", onCheatChange);

    function cheatAction(kind) {
        if (online || !state) return;
        if (kind === "skip") {
            if (state.phase === "aim" && state.turn === "b" && !state.winner) {
                clearAiTimers();
                state.turn = "w";
                state.turnId++;
                respawn("w");
                state.note = "Cheat · AI turn skipped";
                render();
            }
        } else if (kind === "pocket") {
            if (!isMyTurnAim()) return;
            const c = state.coins.find((x) => !x.pocketed && x.color === "white");
            if (!c) return;
            let np = POCKETS[0], nd = Infinity;
            for (const p of POCKETS) {
                const d = Math.hypot(c.x - p[0], c.y - p[1]);
                if (d < nd) { nd = d; np = p; }
            }
            c.pocketed = true;
            c.x = np[0];
            c.y = np[1];
            state.scores.w += 100;
            pop(220, 300, "+100");
            state.note = "Cheat - white pocketed";
            if (campaignMode) {
                const lv = levelDef || getLevel(levelNum);
                if (isObjectiveMet(state, lv)) {
                    state.winner = "w"; state.phase = "over"; state.campaignResult = "win"; finishBest();
                    progress.unlocked = Math.max(Number(progress.unlocked) || 1, Math.min(CAMPAIGN_LEVELS + 999, (state.levelId || levelNum) + 1));
                    progress.bestScore = Math.max(Number(progress.bestScore) || 0, Number(state.scores.w) || 0);
                    saveProgress(progress);
                }
            } else {
                if (clearedCount(state, "white") >= N_COINS) {
                    state.winner = "w";
                    state.phase = "over";
                    finishBest();
                }
            }
            render();
        }
    }

    /* ---------- click delegation ---------- */
    function handleClick(e) {
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { if (!online) { cheatsOpen = !cheatsOpen; render(); } return; }
        if (t.closest("[data-close]")) { cheatsOpen = false; render(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { submitAction({ t: "restart" }); return; }
        const ct = t.closest("[data-cheat]");
        if (ct && !online) {
            const k = ct.dataset.cheat;
            if (k in cheats) { cheats[k] = !cheats[k]; render(); }
            return;
        }
        const ca = t.closest("[data-cheat-act]");
        if (ca) { cheatAction(ca.dataset.cheatAct); return; }
        if (t.closest("[data-shoot]") || t.closest('[data-ctl="shoot"]')) { fireShot(); return; }
        if (t === ov.cheat) { cheatsOpen = false; render(); return; }
        if (t === ov.pause) { togglePause(false); return; }
        if (t === ov.help) { toggleHelp(false); return; }
    }
    root.addEventListener("click", handleClick);

    /* ---------- boot ---------- */
    boardG.innerHTML = STATIC;
    syncUI();
    if (online) {
        const u1 = room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
        if (typeof u1 === "function") unsubs.push(u1);
        if (room.isHost) {
            newGame();
            const u2 = room.onAction((action) => applyAction(action, 1));
            if (typeof u2 === "function") unsubs.push(u2);
        } else {
            render();
            const u3 = room.onState((nextState) => {
                if (!nextState) return;
                if (state && nextState.seq < state.seq) return;
                state = nextState;
                if (state.phase !== "sim") { acc = 0; simTime = 0; }
                render();
            });
            if (typeof u3 === "function") unsubs.push(u3);
        }
    } else {
        newGame(); // random coin toss decides who starts
    }
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"carrom"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            svgEl.removeEventListener("pointerdown", onPointerDown);
            svgEl.removeEventListener("pointermove", onPointerMove);
            svgEl.removeEventListener("pointerup", onPointerUp);
            svgEl.removeEventListener("pointercancel", onPointerCancel);
            ov.cheat.removeEventListener("change", onCheatChange);
            clearAiTimers();
            holdStops.forEach((stop) => stop());
            unsubs.forEach((u) => { try { u(); } catch (_) { } });
            if (raf) { cancelAnimationFrame(raf); raf = null; }
            root.replaceChildren();
        },
    };
}
