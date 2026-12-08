/* ==== GAME: sorry.js ==== */
import { createGameShell } from "../JS/game-ui.js";

/* =====================================================================
   SORRY! — Ludo x UNO hybrid (template baru: META + mount)
   - Mode "ai"  : kamu (human) vs bot Blue, giliran pertama acak.
   - Mode "room": multiplayer. Host = pemegang state kanonik.
                  Kursi Red/Blue diacak oleh host saat game mulai.
   ===================================================================== */

export const META = {
    id: "sorry", // harus sama dengan nama file (tanpa .js)
    name: "Sorry",
    category: "board",
    catLabel: "Board",
    desc: "Draw cards to race 3 pawns home: move, swap, kill, split. Play vs AI or a friend.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="9" width="20" height="30" rx="3" transform="rotate(-8 18 24)"/><rect x="22" y="8" width="20" height="30" rx="3" transform="rotate(8 32 23)"/><path d="M30 17l4 3-4 3"/><circle cx="32" cy="30" r="2.4" fill="currentColor" stroke="none"/></svg>',
    bg: ["#ede9fe", "#ddd6fe"],
};

export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = !online || room.isHost; // hanya host yang menjalankan logika + timer
    let roomData = room?.room || null;
    let state = null;

    const youName = playerName || "You";
    const ui = { help: false, cheats: false, paused: false }; // overlay lokal per-klien (tidak diserialisasi)
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("sorryHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        ui.help = true;
        try { localStorage.setItem("sorryHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* ---------------- recovered game CSS (no GAME_CSS helper; this file only) ---------------- */
const SORRY_STYLE_ID = "sorry-game-style";
const SORRY_CSS = `
[data-sorry].game-fill>.s-board-area[data-board]{position:relative;display:flex;flex-direction:column;gap:10px;flex:1 1 auto;min-height:0;aspect-ratio:auto;padding:58px 12px 12px;overflow:hidden}
[data-sorry].game-fill>.s-board-area[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
[data-sorry] .s-msg{margin:0;flex:none;font-size:12px;line-height:1.45;color:var(--gui-muted);min-height:1.45em}
[data-sorry] .s-wrap{display:flex;gap:12px;align-items:stretch;flex:1 1 auto;min-height:0}
[data-sorry] .s-board{flex:1 1 0;min-width:0;min-height:0;display:flex;align-items:center;justify-content:center;padding:8px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);overflow:hidden}
[data-sorry] .s-board svg{display:block;width:100%;height:auto;max-height:100%;max-width:720px}
[data-sorry] .s-side{flex:0 0 220px;min-width:0;display:flex;flex-direction:column;gap:10px;overflow:auto;padding-right:2px}
[data-sorry] .s-deck{display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);cursor:pointer;text-align:left;font:inherit}
[data-sorry] .s-deck:hover{border-color:var(--gui-accent)}
[data-sorry] .s-deck:focus-visible{outline:2px solid var(--gui-accent);outline-offset:2px}
[data-sorry] .s-deck.hot{border-color:var(--gui-accent);box-shadow:inset 0 0 0 1px var(--gui-accent)}
[data-sorry] .s-deck svg{width:28px;height:28px;flex:none;color:var(--gui-accent)}
[data-sorry] .s-deck b{display:block;font-size:13px;line-height:1.2}
[data-sorry] .s-deck span{display:block;font-size:11px;color:var(--gui-muted)}
[data-sorry] .s-card{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);min-height:72px}
[data-sorry] .s-card .s-ic{width:34px;height:34px;flex:none;display:grid;place-items:center;border-radius:10px;background:var(--gui-accent-soft);color:var(--gui-accent)}
[data-sorry] .s-card .s-ic svg{width:20px;height:20px;display:block}
[data-sorry] .s-card .s-tx b{display:block;font-size:12px;line-height:1.3;color:var(--gui-ink);margin-bottom:2px}
[data-sorry] .s-card .s-tx span{display:block;font-size:11px;line-height:1.45;color:var(--gui-muted)}
[data-sorry] .s-c-swipe .s-ic{background:#fef3c7;color:#b45309}
[data-sorry] .s-c-sorry .s-ic{background:#fee2e2;color:#b91c1c}
[data-sorry] .s-c-split .s-ic{background:#ccfbf1;color:#0f766e}
[data-sorry] .s-c-n .s-ic{background:#eef2ff;color:#4f46e5}
[data-sorry] .s-split,[data-sorry] .s-pad-split{display:flex;gap:8px;flex-wrap:wrap}
[data-sorry] .s-split[hidden],[data-sorry] .s-pad-split[hidden]{display:none !important}
[data-sorry] .s-btn{appearance:none;border:1px solid var(--gui-line);background:var(--gui-surface);color:var(--gui-ink);border-radius:10px;padding:8px 12px;font:600 12px/1.2 inherit;cursor:pointer;min-height:36px}
[data-sorry] .s-btn:hover:not(:disabled){border-color:var(--gui-accent)}
[data-sorry] .s-btn:disabled{opacity:.45;cursor:default}
[data-sorry] .s-btn.primary{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary,#fff)}
[data-sorry] .s-tip{font-size:11px;line-height:1.5;color:var(--gui-muted);padding:10px 12px;border:1px dashed var(--gui-line);border-radius:10px;background:color-mix(in srgb,var(--gui-surface) 70%,transparent)}
[data-sorry] .s-keys{font-size:11px;line-height:1.7;color:var(--gui-muted)}
[data-sorry] .s-kbd{display:inline-block;padding:1px 6px;border:1px solid var(--gui-line);border-bottom-width:2px;border-radius:5px;background:var(--gui-surface);font:600 10px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink);vertical-align:baseline}
[data-sorry] .s-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:currentColor;flex:none}
[data-sorry] .s-chip{gap:6px}
[data-sorry] .sorry-pawn{cursor:pointer;transition:filter .15s}
[data-sorry] .sorry-pawn .ring{opacity:0;transition:opacity .15s}
[data-sorry] .sorry-pawn.movable .ring,[data-sorry] .sorry-pawn.target .ring{opacity:1}
[data-sorry] .sorry-pawn.target .ring{stroke:#f59e0b}
[data-sorry] .sorry-pawn.hopping{filter:drop-shadow(0 4px 4px rgba(0,0,0,.25))}
[data-sorry] .s-bigic{width:72px;height:72px;margin:0 auto 12px;border-radius:18px;display:grid;place-items:center}
[data-sorry] .s-bigic svg{width:40px;height:40px;display:block}
[data-sorry] .s-row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px}
[data-sorry] .s-win{color:#16a34a}
[data-sorry] .s-lose{color:#dc2626}
[data-sorry] .s-pad{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
[data-sorry] .s-pad .s-btn{min-width:72px}
[data-sorry] .s-pad-split{justify-content:center;margin-top:8px}
[data-sorry] .gui-ov[hidden]{display:none !important}
[data-sorry] .gui-ov{z-index:4}
[data-sorry] .gui-board-top{z-index:3}
@media (max-width:900px){
  [data-sorry] .s-wrap{flex-direction:column}
  [data-sorry] .s-side{flex:0 0 auto;width:100%;max-width:none;overflow:visible;padding-right:0}
  [data-sorry] .s-board{min-height:240px}
}
@media (max-width:640px){
  [data-sorry].game-fill>.s-board-area[data-board]{padding:52px 8px 8px;gap:8px}
  [data-sorry] .s-side{gap:8px}
  [data-sorry] .s-tip,[data-sorry] .s-keys{display:none}
  [data-sorry] .s-board{padding:4px}
}
:root[data-theme="dark"] [data-sorry] .s-c-swipe .s-ic{background:rgba(180,83,9,.2);color:#fbbf24}
:root[data-theme="dark"] [data-sorry] .s-c-sorry .s-ic{background:rgba(185,28,28,.2);color:#f87171}
:root[data-theme="dark"] [data-sorry] .s-c-split .s-ic{background:rgba(15,118,110,.2);color:#2dd4bf}
:root[data-theme="dark"] [data-sorry] .s-c-n .s-ic{background:rgba(79,70,229,.2);color:#a5b4fc}
`;
function ensureSorryStyle() {
    if (document.getElementById(SORRY_STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = SORRY_STYLE_ID;
    style.textContent = SORRY_CSS;
    document.head.appendChild(style);
}
function removeSorryStyle() {
    document.getElementById(SORRY_STYLE_ID)?.remove();
}

    /* ---------------- konstanta papan ---------------- */
    const CELL = 36;
    const SVGNS = "http://www.w3.org/2000/svg";
    const LOOP = [];
    for (let c = 0; c <= 12; c++) LOOP.push([c, 8]);
    for (let r = 7; r >= 1; r--) LOOP.push([12, r]);
    for (let c = 12; c >= 0; c--) LOOP.push([c, 0]);
    for (let r = 1; r <= 7; r++) LOOP.push([0, r]);
    const START = [0, 20];
    const BRANCH = [
        [[1, 7], [2, 7], [3, 7]],   // cabang home Red
        [[11, 1], [10, 1], [9, 1]], // cabang home Blue
    ];
    const PEN = [
        [[150, 234], [210, 234], [270, 234]],
        [[198, 90], [258, 90], [318, 90]],
    ];
    const COLS = ["#ef4444", "#3b82f6"];
    const PALE = ["#fee2e2", "#dbeafe"];
    const DARK = ["#b91c1c", "#1d4ed8"];
    const COLOR_NAME = ["Red", "Blue"];
    /* encoding progres: -1 = pen, 0..39 = loop, 40..41 = cabang, 42 = home */

    /* ---------------- campaign: 100 handcrafted levels + endless 101+ ---------------- */
    const SORRY_PROGRESS_KEY = "sorryCampaign_v1";
    const SORRY_OLD_KEYS = ["sorryProgress", "sorryLevel", "sorryBest"]; // legacy keys (none shipped) – cleared on migration

    const SORRY_DECK_RECIPES = {
        starter:   [{t:"n",v:1},{t:"n",v:1},{t:"n",v:2},{t:"n",v:2},{t:"n",v:3},{t:"n",v:3},{t:"n",v:4},{t:"swipe"},{t:"sorry"},{t:"split"},{t:"n",v:1}],
        balanced:  [{t:"n",v:1},{t:"n",v:1},{t:"n",v:2},{t:"n",v:2},{t:"n",v:3},{t:"n",v:3},{t:"n",v:4},{t:"n",v:4},{t:"swipe"},{t:"sorry"},{t:"split"},{t:"n",v:2}],
        moveHeavy: [{t:"n",v:1},{t:"n",v:2},{t:"n",v:2},{t:"n",v:3},{t:"n",v:3},{t:"n",v:4},{t:"n",v:4},{t:"n",v:4},{t:"split"},{t:"n",v:1},{t:"n",v:3},{t:"swipe"}],
        tactical:  [{t:"n",v:1},{t:"n",v:1},{t:"n",v:2},{t:"n",v:3},{t:"n",v:4},{t:"swipe"},{t:"swipe"},{t:"sorry"},{t:"split"},{t:"n",v:2},{t:"n",v:3},{t:"split"}],
        swipey:    [{t:"n",v:1},{t:"n",v:2},{t:"n",v:3},{t:"n",v:4},{t:"swipe"},{t:"swipe"},{t:"swipe"},{t:"n",v:2},{t:"n",v:3},{t:"split"},{t:"sorry"},{t:"n",v:1}],
        sorryHeavy:[{t:"n",v:1},{t:"n",v:2},{t:"n",v:3},{t:"n",v:4},{t:"sorry"},{t:"sorry"},{t:"swipe"},{t:"n",v:2},{t:"n",v:3},{t:"split"},{t:"n",v:1},{t:"sorry"}],
        splitty:   [{t:"n",v:1},{t:"n",v:2},{t:"n",v:3},{t:"n",v:4},{t:"split"},{t:"split"},{t:"split"},{t:"n",v:2},{t:"n",v:3},{t:"swipe"},{t:"sorry"},{t:"n",v:1}],
        chaos:     [{t:"n",v:1},{t:"n",v:2},{t:"n",v:3},{t:"n",v:4},{t:"swipe"},{t:"swipe"},{t:"sorry"},{t:"sorry"},{t:"split"},{t:"split"},{t:"n",v:2},{t:"n",v:4}],
        master:    [{t:"n",v:1},{t:"n",v:2},{t:"n",v:2},{t:"n",v:3},{t:"n",v:3},{t:"n",v:4},{t:"swipe"},{t:"swipe"},{t:"sorry"},{t:"sorry"},{t:"split"},{t:"split"},{t:"n",v:1},{t:"n",v:4}]
    };

    const SORRY_LEVELS = [
        { id:1, name:"Opening Bell", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"starter", first:0, ai:{skill:0.1,jitter:5}, objective:"race_home" },
        { id:2, name:"First Draw", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"starter", first:1, ai:{skill:0.1,jitter:5}, objective:"race_home" },
        { id:3, name:"Home Stretch", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"starter", first:0, ai:{skill:0.1,jitter:5}, objective:"race_home" },
        { id:4, name:"Early Bird", scenario:"headstart", starts:[[0,0,-1],[0,0,-1]], deck:"starter", first:1, ai:{skill:0.1,jitter:5}, objective:"race_home" },
        { id:5, name:"Clean Slate", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"balanced", first:0, ai:{skill:0.1,jitter:5}, objective:"race_home" },
        { id:6, name:"Jump Start", scenario:"headstart", starts:[[0,0,-1],[0,0,-1]], deck:"starter", first:1, ai:{skill:0.1,jitter:5}, objective:"race_home" },
        { id:7, name:"Simple Race", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"balanced", first:0, ai:{skill:0.1,jitter:5}, objective:"race_home" },
        { id:8, name:"Front Runner", scenario:"headstart", starts:[[0,0,-1],[-1,-1,-1]], deck:"starter", first:1, ai:{skill:0.1,jitter:5}, objective:"race_home" },
        { id:9, name:"Easy Does It", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"balanced", first:0, ai:{skill:0.1,jitter:5}, objective:"race_home" },
        { id:10, name:"One Step In", scenario:"headstart", starts:[[0,0,0],[-1,-1,-1]], deck:"balanced", first:1, ai:{skill:0.1,jitter:5}, objective:"race_home" },
        { id:11, name:"Opening Bell", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"starter", first:1, ai:{skill:0.18,jitter:4}, objective:"race_home" },
        { id:12, name:"Head Start", scenario:"headstart", starts:[[0,-1,-1],[0,-1,-1]], deck:"balanced", first:0, ai:{skill:0.18,jitter:4}, objective:"race_home" },
        { id:13, name:"Home Stretch", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"starter", first:1, ai:{skill:0.18,jitter:4}, objective:"race_home" },
        { id:14, name:"Early Bird", scenario:"headstart", starts:[[0,0,-1],[0,0,-1]], deck:"balanced", first:0, ai:{skill:0.18,jitter:4}, objective:"race_home" },
        { id:15, name:"Middle Game", scenario:"midfield", starts:[[14,-1,-1],[12,-1,-1]], deck:"starter", first:1, ai:{skill:0.18,jitter:4}, objective:"race_home" },
        { id:16, name:"Warm Up", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"moveHeavy", first:0, ai:{skill:0.18,jitter:4}, objective:"race_home" },
        { id:17, name:"Lead Off", scenario:"headstart", starts:[[0,-1,-1],[0,-1,-1]], deck:"balanced", first:1, ai:{skill:0.18,jitter:4}, objective:"race_home" },
        { id:18, name:"Field Trip", scenario:"midfield", starts:[[20,6,-1],[18,4,-1]], deck:"starter", first:0, ai:{skill:0.18,jitter:4}, objective:"race_home" },
        { id:19, name:"Open Road", scenario:"headstart", starts:[[0,0,-1],[-1,-1,-1]], deck:"moveHeavy", first:1, ai:{skill:0.18,jitter:4}, objective:"race_home" },
        { id:20, name:"Level Ground", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"balanced", first:0, ai:{skill:0.18,jitter:4}, objective:"race_home" },
        { id:21, name:"Quick Foot", scenario:"headstart", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"balanced", first:0, ai:{skill:0.28,jitter:3.5}, objective:"race_home" },
        { id:22, name:"First Draw", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"starter", first:1, ai:{skill:0.28,jitter:3.5}, objective:"race_home" },
        { id:23, name:"Center Push", scenario:"midfield", starts:[[10,-1,-1],[12,-1,-1]], deck:"balanced", first:0, ai:{skill:0.28,jitter:3.5}, objective:"race_home" },
        { id:24, name:"Early Bird", scenario:"headstart", starts:[[0,0,-1],[0,0,-1]], deck:"moveHeavy", first:1, ai:{skill:0.28,jitter:3.5}, objective:"race_home" },
        { id:25, name:"Clean Slate", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"balanced", first:0, ai:{skill:0.28,jitter:3.5}, objective:"race_home" },
        { id:26, name:"On Track", scenario:"midfield", starts:[[16,4,-1],[18,6,-1]], deck:"starter", first:1, ai:{skill:0.28,jitter:3.5}, objective:"race_home" },
        { id:27, name:"Lead Off", scenario:"headstart", starts:[[0,-1,-1],[0,-1,-1]], deck:"tactical", first:0, ai:{skill:0.28,jitter:3.5}, objective:"race_home" },
        { id:28, name:"Far Flung", scenario:"scatter", starts:[[12,22,32],[10,20,30]], deck:"balanced", first:1, ai:{skill:0.28,jitter:3.5}, objective:"race_home" },
        { id:29, name:"Mid March", scenario:"midfield", starts:[[22,8,-1],[24,10,-1]], deck:"moveHeavy", first:0, ai:{skill:0.28,jitter:3.5}, objective:"race_home" },
        { id:30, name:"One Step In", scenario:"headstart", starts:[[0,0,0],[-1,-1,-1]], deck:"tactical", first:1, ai:{skill:0.28,jitter:3.5}, objective:"race_home" },
        { id:31, name:"Midway", scenario:"midfield", starts:[[6,-1,-1],[6,-1,-1]], deck:"moveHeavy", first:1, ai:{skill:0.38,jitter:3}, objective:"race_home" },
        { id:32, name:"Head Start", scenario:"headstart", starts:[[0,-1,-1],[0,-1,-1]], deck:"balanced", first:0, ai:{skill:0.38,jitter:3}, objective:"race_home" },
        { id:33, name:"Three Roads", scenario:"scatter", starts:[[8,22,-1],[10,24,-1]], deck:"tactical", first:1, ai:{skill:0.38,jitter:3}, objective:"race_home" },
        { id:34, name:"Halfway There", scenario:"midfield", starts:[[12,0,-1],[12,0,-1]], deck:"moveHeavy", first:0, ai:{skill:0.38,jitter:3}, objective:"race_home" },
        { id:35, name:"Clean Slate", scenario:"classic", starts:[[-1,-1,-1],[-1,-1,-1]], deck:"balanced", first:1, ai:{skill:0.38,jitter:3}, objective:"race_home" },
        { id:36, name:"All Over", scenario:"scatter", starts:[[5,18,28],[7,20,30]], deck:"moveHeavy", first:0, ai:{skill:0.38,jitter:3}, objective:"race_home" },
        { id:37, name:"Bridge Run", scenario:"midfield", starts:[[18,0,-1],[18,0,-1]], deck:"tactical", first:1, ai:{skill:0.38,jitter:3}, objective:"race_home" },
        { id:38, name:"Front Runner", scenario:"headstart", starts:[[0,0,-1],[-1,-1,-1]], deck:"balanced", first:0, ai:{skill:0.38,jitter:3}, objective:"race_home" },
        { id:39, name:"Spread Out", scenario:"scatter", starts:[[0,14,28],[2,16,30]], deck:"swipey", first:1, ai:{skill:0.38,jitter:3}, objective:"race_home" },
        { id:40, name:"Lane Split", scenario:"midfield", starts:[[24,10,0],[24,10,0]], deck:"tactical", first:0, ai:{skill:0.38,jitter:3}, objective:"race_home" },
        { id:41, name:"Scatter Shot", scenario:"scatter", starts:[[4,18,-1],[4,18,-1]], deck:"tactical", first:0, ai:{skill:0.48,jitter:2.5}, objective:"race_home" },
        { id:42, name:"Crossroads", scenario:"midfield", starts:[[8,-1,-1],[6,-1,-1]], deck:"moveHeavy", first:1, ai:{skill:0.48,jitter:2.5}, objective:"race_home" },
        { id:43, name:"Step Ahead", scenario:"headstart", starts:[[0,-1,-1],[0,-1,-1]], deck:"balanced", first:0, ai:{skill:0.48,jitter:2.5}, objective:"race_home" },
        { id:44, name:"Split Field", scenario:"scatter", starts:[[10,24,-1],[10,24,-1]], deck:"tactical", first:1, ai:{skill:0.48,jitter:2.5}, objective:"race_home" },
        { id:45, name:"Near Finish", scenario:"sprint", starts:[[34,22,10],[32,20,8]], deck:"moveHeavy", first:0, ai:{skill:0.48,jitter:2.5}, objective:"race_home" },
        { id:46, name:"On Track", scenario:"midfield", starts:[[16,4,-1],[18,6,-1]], deck:"swipey", first:1, ai:{skill:0.48,jitter:2.5}, objective:"race_home" },
        { id:47, name:"Triangle", scenario:"scatter", starts:[[8,20,26],[8,20,26]], deck:"tactical", first:0, ai:{skill:0.48,jitter:2.5}, objective:"race_home" },
        { id:48, name:"Hot Pursuit", scenario:"sprint", starts:[[34,20,8],[32,18,6]], deck:"moveHeavy", first:1, ai:{skill:0.48,jitter:2.5}, objective:"race_home" },
        { id:49, name:"Spread Out", scenario:"scatter", starts:[[0,14,28],[2,16,30]], deck:"sorryHeavy", first:0, ai:{skill:0.48,jitter:2.5}, objective:"race_home" },
        { id:50, name:"Lane Split", scenario:"midfield", starts:[[24,10,0],[24,10,0]], deck:"splitty", first:1, ai:{skill:0.48,jitter:2.5}, objective:"race_home" },
        { id:51, name:"Final Push", scenario:"sprint", starts:[[28,16,4],[28,16,4]], deck:"moveHeavy", first:1, ai:{skill:0.58,jitter:2}, objective:"race_home" },
        { id:52, name:"Wide Spread", scenario:"scatter", starts:[[6,20,-1],[4,18,-1]], deck:"tactical", first:0, ai:{skill:0.58,jitter:2}, objective:"race_home" },
        { id:53, name:"Center Push", scenario:"midfield", starts:[[10,-1,-1],[12,-1,-1]], deck:"swipey", first:1, ai:{skill:0.58,jitter:2}, objective:"race_home" },
        { id:54, name:"Last Mile", scenario:"sprint", starts:[[30,16,0],[30,16,0]], deck:"splitty", first:0, ai:{skill:0.58,jitter:2}, objective:"race_home" },
        { id:55, name:"Open Board", scenario:"scatter", starts:[[2,16,30],[0,14,28]], deck:"sorryHeavy", first:1, ai:{skill:0.58,jitter:2}, objective:"race_home" },
        { id:56, name:"On Track", scenario:"midfield", starts:[[16,4,-1],[18,6,-1]], deck:"tactical", first:0, ai:{skill:0.58,jitter:2}, objective:"race_home" },
        { id:57, name:"Closing In", scenario:"sprint", starts:[[36,26,14],[36,26,14]], deck:"moveHeavy", first:1, ai:{skill:0.58,jitter:2}, objective:"race_home" },
        { id:58, name:"Far Flung", scenario:"scatter", starts:[[12,22,32],[10,20,30]], deck:"chaos", first:0, ai:{skill:0.58,jitter:2}, objective:"race_home" },
        { id:59, name:"Finish Line", scenario:"sprint", starts:[[38,28,16],[39,30,18]], deck:"splitty", first:1, ai:{skill:0.58,jitter:2}, objective:"race_home" },
        { id:60, name:"Big Map", scenario:"scatter", starts:[[6,18,34],[6,18,34]], deck:"tactical", first:0, ai:{skill:0.58,jitter:2}, objective:"race_home" },
        { id:61, name:"Scatter Shot", scenario:"scatter", starts:[[4,18,-1],[4,18,-1]], deck:"swipey", first:0, ai:{skill:0.68,jitter:1.5}, objective:"race_home" },
        { id:62, name:"Home Run", scenario:"sprint", starts:[[30,18,6],[28,16,4]], deck:"splitty", first:1, ai:{skill:0.68,jitter:1.5}, objective:"race_home" },
        { id:63, name:"Three Roads", scenario:"scatter", starts:[[8,22,-1],[10,24,-1]], deck:"sorryHeavy", first:0, ai:{skill:0.68,jitter:1.5}, objective:"race_home" },
        { id:64, name:"Last Mile", scenario:"sprint", starts:[[30,16,0],[30,16,0]], deck:"chaos", first:1, ai:{skill:0.68,jitter:1.5}, objective:"race_home" },
        { id:65, name:"Middle Game", scenario:"midfield", starts:[[14,-1,-1],[12,-1,-1]], deck:"tactical", first:0, ai:{skill:0.68,jitter:1.5}, objective:"race_home" },
        { id:66, name:"Dash Home", scenario:"sprint", starts:[[32,24,12],[34,26,14]], deck:"swipey", first:1, ai:{skill:0.68,jitter:1.5}, objective:"race_home" },
        { id:67, name:"Triangle", scenario:"scatter", starts:[[8,20,26],[8,20,26]], deck:"splitty", first:0, ai:{skill:0.68,jitter:1.5}, objective:"race_home" },
        { id:68, name:"Hot Pursuit", scenario:"sprint", starts:[[34,20,8],[32,18,6]], deck:"sorryHeavy", first:1, ai:{skill:0.68,jitter:1.5}, objective:"race_home" },
        { id:69, name:"Spread Out", scenario:"scatter", starts:[[0,14,28],[2,16,30]], deck:"chaos", first:0, ai:{skill:0.68,jitter:1.5}, objective:"race_home" },
        { id:70, name:"Endgame", scenario:"sprint", starts:[[36,24,12],[36,24,12]], deck:"master", first:1, ai:{skill:0.68,jitter:1.5}, objective:"race_home" },
        { id:71, name:"Final Push", scenario:"sprint", starts:[[28,16,4],[28,16,4]], deck:"splitty", first:1, ai:{skill:0.78,jitter:1.1}, objective:"race_home" },
        { id:72, name:"Wide Spread", scenario:"scatter", starts:[[6,20,-1],[4,18,-1]], deck:"sorryHeavy", first:0, ai:{skill:0.78,jitter:1.1}, objective:"race_home" },
        { id:73, name:"Sprint", scenario:"sprint", starts:[[32,20,8],[34,22,10]], deck:"chaos", first:1, ai:{skill:0.78,jitter:1.1}, objective:"race_home" },
        { id:74, name:"Split Field", scenario:"scatter", starts:[[10,24,-1],[10,24,-1]], deck:"swipey", first:0, ai:{skill:0.78,jitter:1.1}, objective:"race_home" },
        { id:75, name:"Near Finish", scenario:"sprint", starts:[[34,22,10],[32,20,8]], deck:"master", first:1, ai:{skill:0.78,jitter:1.1}, objective:"race_home" },
        { id:76, name:"Dash Home", scenario:"sprint", starts:[[32,24,12],[34,26,14]], deck:"chaos", first:0, ai:{skill:0.78,jitter:1.1}, objective:"race_home" },
        { id:77, name:"Triangle", scenario:"scatter", starts:[[8,20,26],[8,20,26]], deck:"sorryHeavy", first:1, ai:{skill:0.78,jitter:1.1}, objective:"race_home" },
        { id:78, name:"Hot Pursuit", scenario:"sprint", starts:[[34,20,8],[32,18,6]], deck:"splitty", first:0, ai:{skill:0.78,jitter:1.1}, objective:"race_home" },
        { id:79, name:"Finish Line", scenario:"sprint", starts:[[38,28,16],[39,30,18]], deck:"master", first:1, ai:{skill:0.78,jitter:1.1}, objective:"race_home" },
        { id:80, name:"Big Map", scenario:"scatter", starts:[[6,18,34],[6,18,34]], deck:"chaos", first:0, ai:{skill:0.78,jitter:1.1}, objective:"race_home" },
        { id:81, name:"Final Push", scenario:"sprint", starts:[[28,16,4],[28,16,4]], deck:"chaos", first:0, ai:{skill:0.88,jitter:0.7}, objective:"race_home" },
        { id:82, name:"Home Run", scenario:"sprint", starts:[[30,18,6],[28,16,4]], deck:"master", first:1, ai:{skill:0.88,jitter:0.7}, objective:"race_home" },
        { id:83, name:"Three Roads", scenario:"scatter", starts:[[8,22,-1],[10,24,-1]], deck:"swipey", first:0, ai:{skill:0.88,jitter:0.7}, objective:"race_home" },
        { id:84, name:"Last Mile", scenario:"sprint", starts:[[30,16,0],[30,16,0]], deck:"sorryHeavy", first:1, ai:{skill:0.88,jitter:0.7}, objective:"race_home" },
        { id:85, name:"Near Finish", scenario:"sprint", starts:[[34,22,10],[32,20,8]], deck:"master", first:0, ai:{skill:0.88,jitter:0.7}, objective:"race_home" },
        { id:86, name:"All Over", scenario:"scatter", starts:[[5,18,28],[7,20,30]], deck:"splitty", first:1, ai:{skill:0.88,jitter:0.7}, objective:"race_home" },
        { id:87, name:"Closing In", scenario:"sprint", starts:[[36,26,14],[36,26,14]], deck:"chaos", first:0, ai:{skill:0.88,jitter:0.7}, objective:"race_home" },
        { id:88, name:"Hot Pursuit", scenario:"sprint", starts:[[34,20,8],[32,18,6]], deck:"master", first:1, ai:{skill:0.88,jitter:0.7}, objective:"race_home" },
        { id:89, name:"Finish Line", scenario:"sprint", starts:[[38,28,16],[39,30,18]], deck:"sorryHeavy", first:0, ai:{skill:0.88,jitter:0.7}, objective:"race_home" },
        { id:90, name:"Endgame", scenario:"sprint", starts:[[36,24,12],[36,24,12]], deck:"master", first:1, ai:{skill:0.88,jitter:0.7}, objective:"race_home" },
        { id:91, name:"Final Push", scenario:"sprint", starts:[[28,16,4],[28,16,4]], deck:"master", first:1, ai:{skill:0.96,jitter:0.3}, objective:"race_home" },
        { id:92, name:"Wide Spread", scenario:"scatter", starts:[[6,20,-1],[4,18,-1]], deck:"chaos", first:0, ai:{skill:0.96,jitter:0.3}, objective:"race_home" },
        { id:93, name:"Sprint", scenario:"sprint", starts:[[32,20,8],[34,22,10]], deck:"master", first:1, ai:{skill:0.96,jitter:0.3}, objective:"race_home" },
        { id:94, name:"Last Mile", scenario:"sprint", starts:[[30,16,0],[30,16,0]], deck:"sorryHeavy", first:0, ai:{skill:0.96,jitter:0.3}, objective:"race_home" },
        { id:95, name:"Near Finish", scenario:"sprint", starts:[[34,22,10],[32,20,8]], deck:"splitty", first:1, ai:{skill:0.96,jitter:0.3}, objective:"race_home" },
        { id:96, name:"Dash Home", scenario:"sprint", starts:[[32,24,12],[34,26,14]], deck:"master", first:0, ai:{skill:0.96,jitter:0.3}, objective:"race_home" },
        { id:97, name:"Closing In", scenario:"sprint", starts:[[36,26,14],[36,26,14]], deck:"chaos", first:1, ai:{skill:0.96,jitter:0.3}, objective:"race_home" },
        { id:98, name:"Hot Pursuit", scenario:"sprint", starts:[[34,20,8],[32,18,6]], deck:"master", first:0, ai:{skill:0.96,jitter:0.3}, objective:"race_home" },
        { id:99, name:"Finish Line", scenario:"sprint", starts:[[38,28,16],[39,30,18]], deck:"master", first:1, ai:{skill:0.96,jitter:0.3}, objective:"race_home" },
        { id:100, name:"Endgame", scenario:"sprint", starts:[[36,24,12],[36,24,12]], deck:"master", first:0, ai:{skill:0.96,jitter:0.3}, objective:"race_home" }
    ];

    function loadSorryProgress() {
        try {
            SORRY_OLD_KEYS.forEach((k) => { try { localStorage.removeItem(k); } catch (_) { /* ignore */ } });
            const raw = localStorage.getItem(SORRY_PROGRESS_KEY);
            if (!raw) return { version: 1, unlocked: 1, lastLevel: 1 };
            const data = JSON.parse(raw);
            if (!data || data.version !== 1) return { version: 1, unlocked: 1, lastLevel: 1 };
            const unlocked = Math.max(1, Math.min(9999, Number(data.unlocked) || 1));
            const lastLevel = Math.max(1, Math.min(unlocked, Number(data.lastLevel) || 1));
            return { version: 1, unlocked, lastLevel };
        } catch (_) {
            return { version: 1, unlocked: 1, lastLevel: 1 };
        }
    }
    function saveSorryProgress(prog) {
        try { localStorage.setItem(SORRY_PROGRESS_KEY, JSON.stringify({ version: 1, unlocked: prog.unlocked, lastLevel: prog.lastLevel })); } catch (_) { /* storage blocked */ }
    }
    function unlockSorryLevel(n) {
        const prog = loadSorryProgress();
        const next = Math.max(1, Math.floor(n));
        if (next > prog.unlocked) prog.unlocked = next;
        prog.lastLevel = next;
        saveSorryProgress(prog);
        return prog;
    }

    function resolveDeck(recipe) {
        const base = SORRY_DECK_RECIPES[recipe] || SORRY_DECK_RECIPES.balanced;
        return base.map((c) => ({ ...c }));
    }

    function buildLevelFromDef(def, levelNum) {
        const deck = resolveDeck(def.deck);
        const stepSet = () => [...new Set(deck.flatMap((c) => c.t === "n" ? [c.v] : c.t === "split" ? [1, 2, 3] : []))];
        let guard = 0;
        while (guard++ < 8) {
            const steps = stepSet();
            if (def.starts.every((arr) => arr.every((p) => reachable(p, steps)))) break;
            deck.push({ t: "n", v: 1 });
        }
        return {
            levelNum,
            seed: levelNum,
            scenario: def.scenario,
            name: def.name || ("Level " + levelNum),
            starts: def.starts.map((arr) => arr.slice()),
            deck,
            first: def.first,
            label: String(levelNum),
            deckSize: deck.length,
            ai: { skill: def.ai?.skill ?? 0.5, jitter: def.ai?.jitter ?? 2 },
            objective: def.objective || "race_home",
            endless: levelNum > SORRY_LEVELS.length,
        };
    }

    function generateEndlessLevel(levelNum) {
        // Deterministic/seeded endless generator for 101+ (and fallback). Reuses solvable validation.
        const seed = (levelNum * 2654435761) >>> 0;
        const rnd = mulberry32(seed ^ 0xA5C3);
        const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
        const scenarios = ["classic", "headstart", "midfield", "scatter", "sprint"];
        const scenario = scenarios[Math.floor(rnd() * scenarios.length)];
        let rel;
        if (scenario === "classic") rel = [-1, -1, -1];
        else if (scenario === "headstart") rel = [0, -1, -1];
        else if (scenario === "midfield") rel = [ri(6, 24), ri(-1, 10), -1];
        else if (scenario === "scatter") rel = [ri(0, 12), ri(16, 30), -1];
        else rel = [ri(28, 38), ri(16, 28), ri(0, 14)];
        rel = rel.map((v) => (v < -1 ? -1 : v > 39 ? 39 : v));
        const starts = [rel.slice(), rel.slice().sort(() => rnd() - 0.5)];
        const deck = [];
        [1, 2, 3, 4].forEach((v) => { deck.push({ t: "n", v }); deck.push({ t: "n", v }); });
        ["swipe", "sorry", "split"].forEach((t) => { deck.push({ t }); if (rnd() < 0.5) deck.push({ t }); });
        const pool = [{ t: "n", v: 1 }, { t: "n", v: 2 }, { t: "n", v: 3 }, { t: "n", v: 4 }, { t: "swipe" }, { t: "sorry" }, { t: "split" }];
        const extra = Math.floor(rnd() * 6);
        for (let k = 0; k < extra; k++) deck.push(pool[Math.floor(rnd() * pool.length)]);
        for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[deck[i], deck[j]] = [deck[j], deck[i]]; }
        const stepSet = () => [...new Set(deck.flatMap((c) => c.t === "n" ? [c.v] : c.t === "split" ? [1, 2, 3] : []))];
        let guard = 0;
        while (guard++ < 8) {
            const steps = stepSet();
            if (starts.every((arr) => arr.every((p) => reachable(p, steps)))) break;
            deck.push({ t: "n", v: 1 });
        }
        const first = rnd() < 0.5 ? 0 : 1;
        const tier = Math.min(1, (levelNum - 101) / 80);
        const ai = { skill: Math.min(0.99, 0.72 + tier * 0.27), jitter: Math.max(0.15, 1.2 - tier * 1.0) };
        return {
            levelNum,
            seed,
            scenario,
            name: "Endless " + (levelNum - 100),
            starts,
            deck,
            first,
            label: String(levelNum),
            deckSize: deck.length,
            ai,
            objective: "race_home",
            endless: true,
        };
    }

    function loadSorryLevel(levelNum) {
        const n = Math.max(1, Math.floor(Number(levelNum) || 1));
        if (n <= SORRY_LEVELS.length) return buildLevelFromDef(SORRY_LEVELS[n - 1], n);
        return generateEndlessLevel(n);
    }

    /* ---------------- shell (design minimalis) ---------------- */
    ensureSorryStyle();
    /* ---------------- shell (UI kit) ---------------- */
    const kit = createGameShell(root, {
      prefix: "sorry-app",
      dataKey: "sorry",
      boardClass: "s-board-area",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip s-chip" data-hud="turn"><i class="s-dot" data-el="turndot"></i>TURN <b data-el="turn">Ready</b></span>' },
        { raw: '<span class="gui-chip s-chip" data-hud="seat">YOU <b data-el="seat">–</b></span>' },
        { raw: '<span class="gui-chip s-chip" data-hud="h0">HOME <b data-el="h0">0/3</b></span>' },
        { raw: '<span class="gui-chip s-chip" data-hud="h1">FOE <b data-el="h1">0/3</b></span>' },
        { raw: '<span class="gui-chip s-chip" data-hud="cards">CARDS <b data-el="cards">0</b></span>' },
        { raw: '<span class="gui-chip s-chip" data-hud="level">LV <b data-el="level">–</b></span>' },
        { raw: '<span class="gui-chip s-chip" data-el="statusChip"><span data-status>Ready</span></span>' },
      ],
      controls: [
        { label: "Next level", icon: "sparkles", attrs: ' data-newlevel aria-label="Next level" title="Next level (N)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("p", { class: "s-msg", "data-el": "msg" }, board);
          const wrap = mk("div", { class: "s-wrap" }, board);
          const boardBox = mk("div", { class: "s-board" }, wrap);
          mk("svg", { viewBox: "0 0 468 324", "font-family": "inherit", role: "img", "aria-label": "Sorry board" }, boardBox);
          const side = mk("aside", { class: "s-side" }, wrap);
          const deck = mk("div", { class: "s-deck", "data-act": "draw", "data-el": "deck", role: "button", tabindex: 0, "aria-label": "Draw a card" }, side);
          deck.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/></svg><div><b>Draw a card</b><span>click / Space</span></div>');
          mk("div", { "data-el": "cardslot" }, side);
          const split = mk("div", { class: "s-split", "data-el": "split", hidden: "" }, side);
          mk("button", { class: "s-btn", type: "button", "data-split": "1+3", text: "1 + 3" }, split);
          mk("button", { class: "s-btn", type: "button", "data-split": "2+2", text: "2 + 2" }, split);
          mk("div", { class: "s-tip", text: "Kartu angka menggerakkan pawn (dari pen, langkah 1 masuk track). Harus mendarat tepat di bendera — kelebihan langkah memantul mundur." }, side);
          const keys = mk("div", { class: "s-keys" }, side);
          keys.innerHTML = '<span class="s-kbd">Space</span> draw / play · <span class="s-kbd">1–3</span> pilih pawn<br><span class="s-kbd">Z</span>/<span class="s-kbd">X</span> split 1+3 / 2+2 · <span class="s-kbd">H</span> help<br><span class="s-kbd">C</span> cheats · <span class="s-kbd">R</span> restart · <span class="s-kbd">N</span> level baru';
          return {};
        },
      },
      overlays: {
        wait: {
          title: "Menunggu host…",
          paragraphs: ["Host sedang menyiapkan level dan mengacak kursi."],
        },
        card: {
          title: '<span data-el="cardTitle">You drew</span>',
          body: '<div class="s-bigic" data-el="cardIcon"></div><p><b data-el="cardName"></b><br><span data-el="cardHint"></span></p><button class="s-btn primary" type="button" data-act="play" data-el="cardBtn">Play card</button><p data-el="cardWait" hidden>Menunggu lawan memainkan kartu… (otomatis lanjut)</p>',
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Cards", paragraphs: ["Bawa ketiga pawn kamu dari pen ke bendera HOME sebelum lawan. Setiap giliran: draw 1 kartu, lalu mainkan."], items: [
              "<b>Move 1–4</b> — majukan 1 pawn sejumlah angka. Dari pen, langkah pertama masuk track.",
              "<b>Swipe</b> — tukar posisi pawn kamu di track dengan pawn lawan terdekat.",
              "<b>Sorry</b> — kirim 1 pawn lawan (track / cabang) kembali ke pen.",
              "<b>Split</b> — bagi 4 langkah: 1+3 atau 2+2, boleh pada pawn yang sama.",
            ] },
            { title: "Movement", items: [
              "Masuk jalur HOME hanya lewat gate berwarna kamu.",
              "Harus mendarat <b>tepat</b> di bendera; kelebihan langkah memantul mundur.",
              "Kartu tanpa sasaran valid otomatis dibuang (giliran lewat).",
            ] },
            { title: "Levels", items: [
              "Campaign: 100 level handcrafted (setup/deck/giliran/AI) dengan objective race-home vs AI.",
              "Level 1-100 dimuat dari data statis; level 101+ pakai generator endless deterministik (seeded).",
              "Generator/validator BFS memastikan semua pawn <b>pasti bisa</b> mencapai HOME (solvable/fair).",
              'Menang membuka level berikutnya. Tekan <span class="gui-kbd">N</span> / tombol <b>Next level</b> untuk lanjut, <span class="gui-kbd">R</span> untuk ulang level.',
            ] },
            { title: "Controls", items: [
              'Desktop: klik deck / pawn, <span class="gui-kbd">Space</span> draw, <span class="gui-kbd">1–3</span> pilih pawn (pawn lawan saat Sorry), <span class="gui-kbd">Z</span>/<span class="gui-kbd">X</span> split.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">Esc</span> tutup overlay.',
              "Mobile: gunakan virtual button di bawah papan.",
              "Multiplayer: kursi Red/Blue diacak; giliran pertama acak. Cheat hanya untuk mode AI.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close-cheats",
          note: "Press C to toggle cheats",
          toggles: [
            ...[1, 2, 3, 4].map((v) => ({ key: "cheat", value: "next-" + v, label: "Move " + v })),
            { key: "cheat", value: "next-swipe", label: "Swipe" },
            { key: "cheat", value: "next-sorry", label: "Sorry" },
            { key: "cheat", value: "next-split", label: "Split" },
          ],
          cardActions: [
            { key: "cheat", value: "home-0", label: "Pawn 1 → Home" },
            { key: "cheat", value: "home-1", label: "Pawn 2 → Home" },
            { key: "cheat", value: "home-2", label: "Pawn 3 → Home" },
            { key: "cheat", value: "resetfoe", label: "Reset Blue" },
            { key: "cheat", value: "skipfoe", label: "Skip giliran Blue" },
            { key: "cheat", value: "win", label: "Instant win" },
          ],
        },
        over: {
          title: '<span data-el="ovTitle">Game over</span>',
          body: '<p data-el="ovSub"></p><div class="s-row"><button class="s-btn primary" type="button" data-act="restart" data-el="ovRestart">Play again</button><button class="s-btn" type="button" data-act="newlevel" data-el="ovNew">Next level</button></div><p data-el="ovWait" hidden>Host yang mengontrol restart.</p>',
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
      },
      pad: {
        build(padEl, { mk }) {
          const pad = mk("div", { class: "s-pad", "data-el": "pad" }, padEl);
          const draw = mk("button", { class: "s-btn primary", type: "button", "data-pad": "draw", "data-el": "padDraw" }, pad);
          mk("span", { class: "gui-btn-label", text: "Draw" }, draw);
          for (let i = 0; i < 3; i++) {
            const b = mk("button", { class: "s-btn", type: "button", "data-pad": String(i), "data-el": "pad" + i }, pad);
            mk("span", { class: "gui-btn-label", text: "Pawn " + (i + 1) }, b);
          }
          const split = mk("div", { class: "s-pad-split", "data-el": "padSplit", hidden: "" }, padEl);
          mk("button", { class: "s-btn", type: "button", "data-split": "1+3", text: "Split 1 + 3" }, split);
          mk("button", { class: "s-btn", type: "button", "data-split": "2+2", text: "Split 2 + 2" }, split);
        },
      },
    });

    /* UI-kit alias: standard actions still route through legacy data-act. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
        if (!b.hasAttribute("data-act")) b.dataset.act = b.dataset.uiAction;
    });

    /* ---------------- referensi DOM ---------------- */
    const $ = (sel) => root.querySelector(sel);
    const app = $("[data-sorry]");
    const board = $("[data-board]");
    const svg = $(".s-board svg");
    const deckEl = $('[data-el="deck"]');
    const cardSlot = $('[data-el="cardslot"]');
    const splitBox = $('[data-el="split"]');
    const padSplit = $('[data-el="padSplit"]');
    const statusEl = $("[data-status]");
    const pbtn = $("[data-pause]");
    const ov = {
        wait: $('[data-ov="wait"]'), card: $('[data-ov="card"]'),
        help: $('[data-ov="help"]'), cheats: $('[data-ov="cheats"]'), over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
    };
    const el = {};
    ["turn", "turndot", "seat", "h0", "h1", "cards", "level", "msg", "cardIcon", "cardTitle", "cardName", "cardHint",
        "cardBtn", "cardWait", "ovTitle", "ovSub", "ovRestart", "ovNew", "ovWait", "padDraw", "pad0", "pad1", "pad2", "cheatBtn"]
        .forEach((k) => (el[k] = $('[data-el="' + k + '"]')));

    /* ---------------- timer (logika hanya di host, pause-aware) ---------------- */
    let logicTimer = null;
    const timers = new Map(); // id -> { fn, kind, remaining, startedAt, handle }
    let timerSeq = 0;
    const fireTimer = (id) => {
        const rec = timers.get(id);
        if (!rec || ui.paused) return;
        timers.delete(id);
        rec.fn();
    };
    const arm = (fn, ms, kind) => {
        const id = ++timerSeq;
        const rec = { id, fn, kind, remaining: Math.max(0, ms), startedAt: Date.now(), handle: null };
        timers.set(id, rec);
        if (!ui.paused) rec.handle = setTimeout(() => fireTimer(id), rec.remaining);
        return id;
    };
    const disarm = (id) => {
        const rec = timers.get(id);
        if (!rec) return;
        if (rec.handle) clearTimeout(rec.handle);
        timers.delete(id);
    };
    const clearLogic = () => {
        timers.forEach((rec, id) => { if (rec.kind === "logic") disarm(id); });
        logicTimer = null;
    };
    const schedule = (fn, ms) => {
        clearLogic();
        logicTimer = arm(() => { logicTimer = null; fn(); }, ms, "logic");
    };
    const visTimers = new Set(); // timer animasi visual (per klien, tidak memengaruhi state)
    const later = (fn, ms) => {
        const id = arm(() => { visTimers.delete(id); fn(); }, ms, "vis");
        visTimers.add(id);
        return id;
    };
    const pauseTimers = () => {
        const now = Date.now();
        timers.forEach((rec) => {
            if (rec.handle) clearTimeout(rec.handle);
            rec.remaining = Math.max(0, rec.remaining - (now - rec.startedAt));
            rec.handle = null;
        });
    };
    const resumeTimers = () => {
        const now = Date.now();
        timers.forEach((rec) => {
            rec.startedAt = now;
            rec.handle = setTimeout(() => fireTimer(rec.id), rec.remaining);
        });
    };
    const clearAllTimers = () => { timers.forEach((_, id) => disarm(id)); };

    /* ---------------- util papan ---------------- */
    const cellStr = (c, r, fill, stroke, sw) =>
        '<rect x="' + c * CELL + '" y="' + r * CELL + '" width="' + CELL + '" height="' + CELL +
        '" fill="' + fill + '" stroke="' + (stroke || "#e2e8f0") + '" stroke-width="' + (sw || 1) + '"/>';
    const chev = (x, y, rot, color, w) =>
        '<path d="M-4,-4.5 L3.5,0 L-4,4.5" fill="none" stroke="' + color + '" stroke-width="' + (w || 2.5) +
        '" stroke-linecap="round" stroke-linejoin="round" transform="translate(' + x + "," + y + ") rotate(" + rot + ')"/>';
    const txt = (x, y, size, color, str, weight, extra) =>
        '<text x="' + x + '" y="' + y + '" font-size="' + size + '" text-anchor="middle" fill="' + color + '"' +
        (weight ? ' font-weight="' + weight + '"' : "") + (extra || "") + ">" + str + "</text>";

    function drawBoard() {
        let s = '<rect x="1" y="1" width="466" height="322" rx="12" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>';
        LOOP.forEach(([c, r]) => { s += cellStr(c, r, "#ffffff"); });
        s += cellStr(0, 8, PALE[0]) + cellStr(12, 0, PALE[1]);
        s += cellStr(0, 7, "#ffffff", COLS[0], 2.5) + cellStr(12, 1, "#ffffff", COLS[1], 2.5);
        BRANCH.forEach((cells, pl) => cells.forEach(([c, r], k) => {
            s += k < 2 ? cellStr(c, r, PALE[pl], COLS[pl]) : cellStr(c, r, COLS[pl], DARK[pl], 2);
        }));
        BRANCH.forEach((cells) => {
            const [c, r] = cells[2];
            s += '<path d="M0,-7 L0,7 M0,-7 L7,-4.5 L0,-2" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="translate(' + (c * CELL + 18) + "," + (r * CELL + 18) + ')"/>';
        });
        s += txt(18, 299, 6.5, DARK[0], "START", 700) + chev(18, 311, 0, DARK[0]);
        s += txt(450, 12, 6.5, DARK[1], "START", 700) + chev(450, 24, 180, DARK[1]);
        s += txt(18, 261, 6, DARK[0], "HOME", 700) + chev(18, 274, 0, DARK[0]);
        s += txt(450, 46, 6, DARK[1], "HOME", 700) + chev(450, 59, 180, DARK[1]);
        s += chev(234, 306, 0, "#cbd5e1", 2) + chev(450, 162, -90, "#cbd5e1", 2) +
            chev(234, 18, 180, "#cbd5e1", 2) + chev(18, 162, 90, "#cbd5e1", 2);
        s += '<rect x="126" y="216" width="192" height="36" rx="10" fill="#fef2f2" stroke="#fecaca" stroke-width="1.5"/>';
        s += '<rect x="174" y="72" width="168" height="36" rx="10" fill="#eff6ff" stroke="#bfdbfe" stroke-width="1.5"/>';
        PEN.forEach((pen, pl) => pen.forEach(([x, y]) => {
            s += '<circle cx="' + x + '" cy="' + y + '" r="12" fill="#ffffff" stroke="' + COLS[pl] + '" stroke-width="1.5" stroke-dasharray="3 3"/>';
        }));
        s += txt(118, 238, 9, DARK[0], "RED", 800) + txt(166, 94, 9, DARK[1], "BLUE", 800);
        s += '<rect x="144" y="108" width="180" height="108" rx="14" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5"/>';
        s += txt(234, 150, 26, "#0f172a", "SORRY", 800);
        s += txt(234, 172, 9.5, "#64748b", "Ludo meets cards");
        s += txt(234, 194, 9.5, "#64748b", "", 600, ' data-el="lvScenario"');
        s += txt(234, 207, 9.5, "#94a3b8", "", 400, ' data-el="lvSeed"');
        svg.innerHTML = s;
    }

    const pawnEls = [];
    function buildPawns() {
        for (let pl = 0; pl < 2; pl++) for (let i = 0; i < 3; i++) {
            const g = document.createElementNS(SVGNS, "g");
            g.setAttribute("class", "sorry-pawn");
            g.dataset.p = pl; g.dataset.i = i;
            g.innerHTML =
                '<circle class="ring" r="14" fill="none" stroke="' + COLS[pl] + '" stroke-width="2.8"/>' +
                '<circle class="body" r="10.5" fill="' + COLS[pl] + '" stroke="#ffffff" stroke-width="2.4"/>' +
                '<circle r="3.6" fill="#ffffff" opacity="0.9"/>' +
                '<circle r="15" fill="#ffffff" opacity="0" pointer-events="all"/>';
            svg.appendChild(g);
            pawnEls.push(g);
        }
    }
    const homeSlot = (pl, i) => {
        const [c, r] = BRANCH[pl][2];
        const off = [[-11, -9], [11, -9], [0, 10]][i];
        return [c * CELL + 18 + off[0], r * CELL + 18 + off[1]];
    };
    function progressPos(pl, i, p) {
        if (p === -1) return PEN[pl][i];
        if (p === 42) return homeSlot(pl, i);
        const [c, r] = p <= 39 ? LOOP[(START[pl] + p) % 40] : BRANCH[pl][p - 40];
        return [c * CELL + 18, r * CELL + 18];
    }
    const locKey = (pl, i, p) => {
        if (p === -1 || p === 42) return "u" + pl + "-" + i;
        if (p <= 39) return "L" + ((START[pl] + p) % 40);
        return "B" + pl + "-" + p;
    };
    function offsets(n) {
        if (n <= 1) return [[0, 0]];
        const R = n === 2 ? 8 : 10, out = [];
        for (let k = 0; k < n; k++) {
            const a = -Math.PI / 2 + (k * 2 * Math.PI) / n;
            out.push([Math.cos(a) * R, Math.sin(a) * R]);
        }
        return out;
    }

    /* ---------------- animasi hop visual (per klien) ---------------- */
    let lastMoveId = 0;
    const hopActive = {}; // id pawn -> token
    const hopTok = {};
    function cancelHops() {
        visTimers.forEach(disarm); visTimers.clear();
        Object.keys(hopActive).forEach((id) => delete hopActive[id]);
        pawnEls.forEach((g) => g.classList.remove("hopping"));
    }
    function startHop(pl, pi, path) {
        const id = pl * 3 + pi;
        const tok = (hopTok[id] = (hopTok[id] || 0) + 1);
        hopActive[id] = tok;
        const g = pawnEls[id];
        g.classList.add("hopping");
        let k = 0;
        const step = () => {
            if (hopActive[id] !== tok) return;
            const [x, y] = progressPos(pl, pi, path[k]);
            g.style.transform = "translate(" + x + "px," + y + "px)";
            k++;
            if (k < path.length) later(step, 170);
            else later(() => {
                if (hopActive[id] !== tok) return;
                delete hopActive[id];
                g.classList.remove("hopping");
                paintPawns();
            }, 180);
        };
        step();
    }
    function paintPawns() {
        if (!state) return;
        const groups = {};
        for (let pl = 0; pl < 2; pl++) for (let i = 0; i < 3; i++) {
            const k = locKey(pl, i, state.pawns[pl][i]);
            (groups[k] || (groups[k] = [])).push(pl * 3 + i);
        }
        Object.keys(groups).forEach((k) => {
            const list = groups[k], off = offsets(list.length);
            list.forEach((id, idx) => {
                if (hopActive[id]) return; // sedang dianimasikan step-by-step
                const pl = Math.floor(id / 3), i = id % 3;
                const [x, y] = progressPos(pl, i, state.pawns[pl][i]);
                pawnEls[id].style.transform = "translate(" + (x + off[idx][0]) + "px," + (y + off[idx][1]) + "px)";
            });
        });
    }

    /* ---------------- kartu ---------------- */
    const cardName = (c) => c.t === "n" ? "Move " + c.v : c.t === "swipe" ? "Swipe" : c.t === "sorry" ? "Sorry" : "Split";
    const cardHint = (c) => {
        if (c.t === "n") return "Majukan satu pawn " + c.v + " langkah. Dari pen, langkah 1 masuk track.";
        if (c.t === "swipe") return "Tukar posisi pawn kamu dengan pawn lawan terdekat di track.";
        if (c.t === "sorry") return "Kirim satu pawn lawan kembali ke pen.";
        return "Bagi 4 langkah antara dua pawn: 1+3 atau 2+2 (boleh pawn sama).";
    };
    function cardIcon(c) {
        if (c.t === "n") {
            const pos = { 1: [[12, 12]], 2: [[7, 7], [17, 17]], 3: [[6, 6], [12, 12], [18, 18]], 4: [[7, 7], [17, 7], [7, 17], [17, 17]] }[c.v];
            return '<svg viewBox="0 0 24 24" aria-hidden="true">' + pos.map((p) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3" fill="currentColor"/>').join("") + "</svg>";
        }
        if (c.t === "swipe") return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h13"/><path d="M14 3.5L17.5 7 14 10.5"/><path d="M20 17H7"/><path d="M10 13.5L6.5 17l3.5 3.5"/></svg>';
        if (c.t === "sorry") return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>';
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21v-8"/><path d="M12 13L6 6"/><path d="M12 13l6-7"/><path d="M6 6h3M6 6v3"/><path d="M18 6h-3M18 6v3"/></svg>';
    }
    function miniCard(c, prefix) {
        cardSlot.innerHTML = '<div class="s-card s-c-' + c.t + '"><div class="s-ic">' + cardIcon(c) +
            '</div><div class="s-tx"><b>' + prefix + ": " + cardName(c) + "</b><span>" + cardHint(c) + "</span></div></div>";
    }
    function cardPlaceholder() {
        cardSlot.innerHTML = '<div class="s-card"><div class="s-tx"><b>Draw a card</b><span>Klik deck atau tekan Space.</span></div></div>';
    }

    /* ---------------- aturan gerak ---------------- */
    function movePath(pos, n) {
        const path = [];
        if (pos === -1) { path.push(0); pos = 0; n--; }
        if (n <= 0) return path;
        const target = pos + n;
        const end = target <= 42 ? target : 84 - target;
        for (let p = pos + 1; p <= Math.min(target, 42); p++) path.push(p);
        if (target > 42) for (let p = 41; p >= end; p--) path.push(p);
        return path;
    }
    const hasLoopPawns = (pl) => state.pawns[pl].some((p) => p >= 0 && p <= 39);
    const isWin = (pl) => state.pawns[pl].every((p) => p === 42);
    const countHome = (pl) => state.pawns[pl].filter((p) => p === 42).length;

    /* ---------------- random level generator (dijamin solvable) ---------------- */
    function mulberry32(a) {
        return function () {
            a |= 0; a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    // BFS: apakah posisi start bisa mencapai 42 dengan himpunan langkah yang tersedia?
    function reachable(start, steps) {
        const seen = new Set([start]), q = [start];
        while (q.length) {
            const p = q.shift();
            for (const n of steps) {
                const np = p === -1 ? n - 1 : (p + n <= 42 ? p + n : 84 - (p + n));
                if (np === 42) return true;
                if (!seen.has(np)) { seen.add(np); q.push(np); }
            }
        }
        return false;
    }
    function genLevel(seed) {
        const rnd = mulberry32(seed);
        const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
        const scenarios = ["classic", "headstart", "midfield", "scatter", "sprint"];
        const scenario = scenarios[Math.floor(rnd() * scenarios.length)];
        let rel;
        if (scenario === "classic") rel = [-1, -1, -1];
        else if (scenario === "headstart") rel = [0, -1, -1];
        else if (scenario === "midfield") rel = [ri(6, 18), -1, -1];
        else if (scenario === "scatter") rel = [ri(0, 12), ri(16, 30), -1];
        else rel = [ri(28, 37), ri(16, 26), ri(4, 12)];
        // fairness: kedua pemain mendapat multiset posisi relatif yang sama (urutan diacak)
        const starts = [rel.slice(), rel.slice().sort(() => rnd() - 0.5)];
        const deck = [];
        [1, 2, 3, 4].forEach((v) => { deck.push({ t: "n", v }); deck.push({ t: "n", v }); });
        ["swipe", "sorry", "split"].forEach((t) => { deck.push({ t }); if (rnd() < 0.5) deck.push({ t }); });
        const pool = [{ t: "n", v: 1 }, { t: "n", v: 2 }, { t: "n", v: 3 }, { t: "n", v: 4 }, { t: "swipe" }, { t: "sorry" }, { t: "split" }];
        const extra = Math.floor(rnd() * 5);
        for (let k = 0; k < extra; k++) deck.push(pool[Math.floor(rnd() * pool.length)]);
        for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[deck[i], deck[j]] = [deck[j], deck[i]]; }
        // validator solvability: pastikan setiap pawn bisa mencapai HOME; tambal kartu "1" bila perlu
        const stepSet = () => [...new Set(deck.flatMap((c) => c.t === "n" ? [c.v] : c.t === "split" ? [1, 2, 3] : []))];
        let guard = 0;
        while (guard++ < 8) {
            const steps = stepSet();
            if (starts.every((arr) => arr.every((p) => reachable(p, steps)))) break;
            deck.push({ t: "n", v: 1 });
        }
        const first = rnd() < 0.5 ? 0 : 1; // giliran pertama acak (coin flip)
        const label = "#" + (seed >>> 0).toString(36).toUpperCase().padStart(4, "0").slice(-4);
        return { seed, scenario, starts, deck, first, label, deckSize: deck.length };
    }
    const newSeed = () => (Math.random() * 0x7fffffff) | 0;

    /* ---------------- identitas pemain ---------------- */
    const mySeat = () => {
        if (!state) return 0;
        if (!online) return 0;
        return room.isHost ? state.seats.host : state.seats.guest;
    };
    const nameOf = (seat) => seat === mySeat() ? youName : (online ? "Opponent" : "Blue");

    /* ---------------- alur giliran (mutator state, host-only) ---------------- */
    function startGame(levelNum, opts = {}) {
        clearLogic(); cancelHops(); lastMoveId = 0;
        const n = Math.max(1, Math.floor(Number(levelNum) || 1));
        currentLevelNum = n;
        const level = loadSorryLevel(n);
        const hostSeat = online ? (Math.random() < 0.5 ? 0 : 1) : 0; // kursi multiplayer diacak
        state = {
            seq: 0, level,
            pawns: [level.starts[0].slice(), level.starts[1].slice()],
            turn: level.first, phase: "draw", pick: null,
            card: null, cardBy: null,
            legs: [2, 2], legIdx: 0, afterAnim: null,
            moves: null, moveId: 0,
            cards: [0, 0], kills: [0, 0], swaps: [0, 0],
            winner: null,
            seats: { host: hostSeat, guest: 1 - hostSeat },
            forcedCard: null, extraTurn: false, cheated: false,
            msg: (level.endless ? "Endless " : "Level ") + n + ": " + (level.name || level.scenario) + " — " + COLOR_NAME[level.first] + " jalan duluan.",
        };
        ui.cheats = false;
        if (!online) { try { const prog = loadSorryProgress(); prog.lastLevel = n; saveSorryProgress(prog); } catch (_) {} }
        publish();
    }

    function doDraw(seat) {
        let c;
        if (!online && seat === 0 && state.forcedCard) { c = state.forcedCard; state.forcedCard = null; }
        else c = state.level.deck[Math.floor(Math.random() * state.level.deck.length)];
        state.cards[seat]++;
        state.card = { ...c }; state.cardBy = seat;
        state.phase = "reveal"; state.pick = null; state.moves = null;
        state.msg = COLOR_NAME[seat] + " drew " + cardName(c) + ".";
        publish();
    }
    function discard(reason) {
        state.phase = "discard"; state.pick = null;
        state.msg = reason + " — kartu dibuang.";
        publish();
    }
    function doPlay() {
        const c = state.card, seat = state.cardBy;
        if (c.t === "n") {
            state.phase = "choose"; state.pick = { kind: "n", v: c.v };
            state.msg = COLOR_NAME[seat] + ": pilih pawn untuk maju " + c.v + ".";
        } else if (c.t === "swipe") {
            if (hasLoopPawns(seat) && hasLoopPawns(1 - seat)) {
                state.phase = "choose"; state.pick = { kind: "swipe" };
                state.msg = "Swipe — pilih pawn kamu untuk ditukar dengan lawan terdekat.";
            } else return discard("Swipe butuh pawn kedua pihak di track");
        } else if (c.t === "sorry") {
            if (state.pawns[1 - seat].some((p) => p >= 0 && p <= 41)) {
                state.phase = "choose"; state.pick = { kind: "sorry" };
                state.msg = "Sorry — pilih pawn lawan untuk dipulangkan ke pen.";
            } else return discard("Sorry butuh pawn lawan di papan");
        } else {
            state.phase = "splitpick";
            state.msg = "Split 4 — pilih 1+3 atau 2+2.";
        }
        publish();
    }
    function setLegs(mode) {
        state.legs = mode === "1+3" ? [1, 3] : mode === "3+1" ? [3, 1] : [2, 2];
        state.legIdx = 0; state.phase = "leg";
        state.msg = "Split — pilih pawn pertama (maju " + state.legs[0] + ").";
        publish();
    }
    function commitMove(seat, pi, path, after, msg) {
        state.pawns[seat][pi] = path[path.length - 1];
        state.moves = { id: ++state.moveId, list: [{ pl: seat, pi, path }] };
        state.afterAnim = after; state.phase = "anim"; state.pick = null; state.msg = msg;
        publish();
    }
    function performSwap(seat, pi, j) {
        const op = 1 - seat;
        const myAbs = (START[seat] + state.pawns[seat][pi]) % 40;
        const oAbs = (START[op] + state.pawns[op][j]) % 40;
        const a = (oAbs - START[seat] + 40) % 40;
        const b = (myAbs - START[op] + 40) % 40;
        state.pawns[seat][pi] = a; state.pawns[op][j] = b;
        state.swaps[seat]++;
        state.moves = { id: ++state.moveId, list: [{ pl: seat, pi, path: [a] }, { pl: op, pi: j, path: [b] }] };
        state.afterAnim = "end"; state.phase = "anim"; state.pick = null;
        state.msg = "Swipe — " + COLOR_NAME[seat] + " bertukar posisi dengan " + COLOR_NAME[op] + ".";
        publish();
    }
    function performKill(seat, j) {
        const op = 1 - seat;
        state.pawns[op][j] = -1; state.kills[seat]++;
        state.moves = { id: ++state.moveId, list: [{ pl: op, pi: j, path: [-1] }] };
        state.afterAnim = "end"; state.phase = "anim"; state.pick = null;
        state.msg = "Sorry — pawn " + COLOR_NAME[op] + " kembali ke pen.";
        publish();
    }
    function handlePick(seat, pl, pi) {
        if (!(pi >= 0 && pi <= 2)) return;
        if (state.phase === "choose" && state.pick) {
            const kind = state.pick.kind;
            if (kind === "sorry") {
                if (pl !== 1 - seat) return;
                const p = state.pawns[pl][pi];
                if (p >= 0 && p <= 41) performKill(seat, pi);
                return;
            }
            if (pl !== seat) return;
            const p = state.pawns[seat][pi];
            if (kind === "n") {
                if (p === 42) return;
                commitMove(seat, pi, movePath(p, state.pick.v), "end", COLOR_NAME[seat] + " maju " + state.pick.v + ".");
            } else if (kind === "swipe") {
                if (p < 0 || p > 39) return;
                const myAbs = (START[seat] + p) % 40;
                let bj = -1, bd = 99;
                for (let j = 0; j < 3; j++) {
                    const o = state.pawns[1 - seat][j];
                    if (o >= 0 && o <= 39) {
                        const oa = (START[1 - seat] + o) % 40;
                        const d = Math.min((myAbs - oa + 40) % 40, (oa - myAbs + 40) % 40);
                        if (d < bd) { bd = d; bj = j; }
                    }
                }
                if (bj >= 0) performSwap(seat, pi, bj);
            }
        } else if (state.phase === "leg") {
            if (pl !== seat || state.pawns[seat][pi] === 42) return;
            const amt = state.legs[state.legIdx];
            state.legIdx++;
            commitMove(seat, pi, movePath(state.pawns[seat][pi], amt), state.legIdx < 2 ? "leg" : "end",
                COLOR_NAME[seat] + " split: maju " + amt + ".");
        }
    }
    function endAnim() {
        const mover = state.turn;
        if (isWin(mover)) return gameOver(mover);
        if (state.afterAnim === "leg") {
            state.phase = "leg";
            state.msg = "Split — pilih pawn berikutnya (maju " + state.legs[state.legIdx] + ").";
            publish();
        } else endTurn();
    }
    function endTurn() {
        if (state.extraTurn && state.turn === 0) {
            state.extraTurn = false;
            state.msg = "Cheat — giliran ekstra untuk kamu!";
        } else {
            state.turn = 1 - state.turn;
            state.msg = "Giliran " + COLOR_NAME[state.turn] + " — draw kartu.";
        }
        state.phase = "draw"; state.card = null; state.cardBy = null;
        state.pick = null; state.moves = null; state.afterAnim = null;
        publish();
    }
    function gameOver(pl) {
        state.phase = "over"; state.winner = pl; state.pick = null;
        const me = online ? (room.isHost ? state.seats.host : state.seats.guest) : 0;
        const won = pl === me;
        if (won && !online) {
            const next = (state.level?.levelNum || currentLevelNum || 1) + 1;
            unlockSorryLevel(next);
            state.msg = COLOR_NAME[pl] + " menang! Level " + next + " terbuka.";
        } else {
            state.msg = COLOR_NAME[pl] + " menang!" + (won ? " Level berikutnya terbuka." : "");
        }
        publish();
    }

    /* ---------------- AI (mode ai, bot = seat 1) ---------------- */
    function aiBest(arr, n) {
        const ai = state?.level?.ai || { skill: 0.6, jitter: 2 };
        const candidates = [];
        for (let pi = 0; pi < 3; pi++) {
            const pos = arr[pi];
            if (pos === 42) continue;
            const path = movePath(pos, n);
            const fin = path[path.length - 1];
            let sc = pos === -1 ? 8 : fin - pos;
            if (fin === 42) sc += 60;
            if (pos > -1 && pos < 40 && fin >= 40) sc += 15;
            if (pos >= 40) sc += 5;
            sc += Math.random() * (ai.jitter ?? 2);
            candidates.push({ pi, path, fin, sc });
        }
        if (!candidates.length) return null;
        candidates.sort((a, b) => b.sc - a.sc);
        // skill: probability of picking best; otherwise pick a weaker random candidate
        if (Math.random() > (ai.skill ?? 0.6) && candidates.length > 1) {
            return candidates[1 + Math.floor(Math.random() * (candidates.length - 1))];
        }
        return candidates[0];
    }
    function aiSwipe() {
        let best = null;
        for (let pi = 0; pi < 3; pi++) {
            const p = state.pawns[1][pi];
            if (p < 0 || p > 39) continue;
            for (let j = 0; j < 3; j++) {
                const o = state.pawns[0][j];
                if (o < 0 || o > 39) continue;
                const gain = ((o - 20 + 40) % 40) - p;
                if (!best || gain > best.gain) best = { pi, j, gain };
            }
        }
        return best && best.gain > 1 ? best : null;
    }
    function aiSplitMode() {
        let bestMode = [2, 2], bestSc = -1e9;
        [[1, 3], [3, 1], [2, 2]].forEach((mode) => {
            const st = state.pawns[1].slice();
            let sc = 0, ok = true;
            mode.forEach((amt) => {
                const r = aiBest(st, amt);
                if (!r) { ok = false; return; }
                sc += r.sc; st[r.pi] = r.fin;
            });
            if (ok && sc > bestSc) { bestSc = sc; bestMode = mode; }
        });
        return bestMode;
    }
    function aiChoose() {
        const kind = state.pick?.kind;
        if (kind === "n") {
            const r = aiBest(state.pawns[1], state.pick.v);
            if (r) handlePick(1, 1, r.pi); else endTurn();
        } else if (kind === "swipe") {
            const r = aiSwipe();
            if (r) performSwap(1, r.pi, r.j); else discard("Blue: tidak ada swap menguntungkan");
        } else if (kind === "sorry") {
            let bj = -1, bp = -1;
            for (let j = 0; j < 3; j++) {
                const p = state.pawns[0][j];
                if (p >= 0 && p <= 41 && p > bp) { bp = p; bj = j; }
            }
            if (bj >= 0) performKill(1, bj); else discard("Blue: tidak ada target");
        }
    }
    function aiSplitPick() { setLegs(aiSplitMode().join("+")); }
    function aiLegPick() {
        const r = aiBest(state.pawns[1], state.legs[state.legIdx]);
        if (r) handlePick(1, 1, r.pi); else endTurn();
    }

    /* ---------------- cheat (mode AI saja) ---------------- */
    function doCheat(op) {
        if (!state || state.phase === "over") return;
        state.cheated = true;
        cancelHops();
        if (op.startsWith("next-")) {
            const k = op.slice(5);
            state.forcedCard = k === "swipe" ? { t: "swipe" } : k === "sorry" ? { t: "sorry" } : k === "split" ? { t: "split" } : { t: "n", v: +k };
            state.msg = "Cheat — kartu berikutnya: " + cardName(state.forcedCard) + ".";
            return publish();
        }
        if (op.startsWith("home-")) {
            const i = +op.slice(5);
            state.pawns[0][i] = 42;
            state.moves = { id: ++state.moveId, list: [{ pl: 0, pi: i, path: [42] }] };
            if (isWin(0)) return gameOver(0);
            state.msg = "Cheat — pawn " + (i + 1) + " langsung Home.";
            return publish();
        }
        if (op === "resetfoe") {
            state.pawns[1] = [-1, -1, -1];
            state.moves = { id: ++state.moveId, list: [0, 1, 2].map((j) => ({ pl: 1, pi: j, path: [-1] })) };
            if (state.phase === "choose" && state.pick?.kind === "sorry") return discard("Tidak ada pawn Blue tersisa");
            state.msg = "Cheat — semua pawn Blue kembali ke pen.";
            return publish();
        }
        if (op === "skipfoe") {
            if (state.turn !== 1 || state.phase === "anim") return;
            state.msg = "Cheat — giliran Blue dilewati.";
            return endTurn();
        }
        if (op === "win") { state.pawns[0] = [42, 42, 42]; return gameOver(0); }
    }

    /* ---------------- aksi & validasi (host kanonik) ---------------- */
    function applyAction(action, slot) {
        if (!state || !action) return;
        // slot: 0 = host / lokal, 1 = guest. Petakan ke kursi logis (Red/Blue).
        const seat = online ? (slot === 0 ? state.seats.host : state.seats.guest) : 0;
        switch (action.type) {
            case "restart":
                if (online && slot !== 0) return; // hanya host yang boleh restart
                if (action.newLevel) {
                    const next = (state?.level?.levelNum || currentLevelNum || 1) + 1;
                    startGame(next);
                } else {
                    startGame(state?.level?.levelNum || currentLevelNum || 1);
                }
                return;
            case "cheat":
                if (online) return;
                doCheat(String(action.op || ""));
                return;
            case "draw":
                if (state.phase !== "draw" || state.turn !== seat) return;
                doDraw(seat); return;
            case "play":
                if (state.phase !== "reveal" || state.cardBy !== seat) return;
                doPlay(); return;
            case "split":
                if (state.phase !== "splitpick" || state.turn !== seat) return;
                if (action.mode === "1+3" || action.mode === "2+2") setLegs(action.mode);
                return;
            case "pick":
                if (state.turn !== seat) return;
                handlePick(seat, action.pl | 0, action.pi | 0);
                return;
        }
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, 0);
    }
    function publish() {
        state.seq++;
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
        if (isHost) drive();
    }
    // Penjadwal fase: bot berpikir, fallback modal, animasi, discard. Hanya host.
    function drive() {
        clearLogic();
        if (!state || state.phase === "over") return;
        const bot = !online && state.turn === 1;
        const ph = state.phase;
        if (ph === "anim") {
            const len = Math.max(...state.moves.list.map((m) => m.path.length), 1);
            schedule(endAnim, 170 * len + 320);
        } else if (ph === "discard") schedule(endTurn, 1100);
        else if (ph === "reveal") schedule(doPlay, state.cardBy === 1 && bot ? 1300 : 6000);
        else if (bot) {
            if (ph === "draw") schedule(() => doDraw(1), 900);
            else if (ph === "choose") schedule(aiChoose, 850);
            else if (ph === "splitpick") schedule(aiSplitPick, 750);
            else if (ph === "leg") schedule(aiLegPick, 750);
        }
    }

    /* ---------------- render (murni dari state) ---------------- */
    function highlightSet() {
        const set = {};
        if (!state || state.turn !== mySeat()) return set;
        const me = mySeat(), foe = 1 - me;
        const add = (pl, i, cls) => { set[pl + "-" + i] = cls; };
        if (state.phase === "choose" && state.pick) {
            const k = state.pick.kind;
            for (let i = 0; i < 3; i++) {
                const p = state.pawns[me][i];
                if (k === "n" && p !== 42) add(me, i, "movable");
                if (k === "swipe" && p >= 0 && p <= 39) add(me, i, "movable");
                if (k === "sorry") {
                    const o = state.pawns[foe][i];
                    if (o >= 0 && o <= 41) add(foe, i, "target");
                }
            }
        } else if (state.phase === "leg") {
            for (let i = 0; i < 3; i++) if (state.pawns[me][i] !== 42) add(me, i, "movable");
        }
        return set;
    }
    function render() {
        const blocked = ui.help || ui.cheats || ui.paused;
        ov.wait.hidden = !online || Boolean(state) || blocked;
        ov.help.hidden = !ui.help;
        ov.cheats.hidden = !ui.cheats || online || ui.help;
        ov.pause.hidden = !ui.paused || ui.help || ui.cheats;
        kit.setButton("pause", { label: ui.paused ? "Resume" : "Pause", disabled: !state || (online && !isHost) });
        if (el.cheatBtn) {
            el.cheatBtn.disabled = online;
            el.cheatBtn.title = online ? "Cheat dinonaktifkan di multiplayer" : "Buka cheat overlay (C)";
        }
        if (!state) {
            ov.card.hidden = true;
            ov.over.hidden = true;
            statusEl.textContent = online ? "Menunggu host…" : "Ready";
            return;
        }
        const me = mySeat(), foe = 1 - me, mine = state.turn === me;
        const sorryMode = state.phase === "choose" && state.pick?.kind === "sorry";

        // animasi hop baru?
        if (state.moves && state.moves.id !== lastMoveId) {
            lastMoveId = state.moves.id;
            state.moves.list.forEach((m) => { if (m.path.length > 1) startHop(m.pl, m.pi, m.path); });
        }
        paintPawns();
        const hi = highlightSet();
        pawnEls.forEach((g, id) => {
            const cls = hi[Math.floor(id / 3) + "-" + (id % 3)];
            g.classList.toggle("movable", cls === "movable");
            g.classList.toggle("target", cls === "target");
        });

        // HUD
        el.turn.textContent = nameOf(state.turn) + " · " + COLOR_NAME[state.turn];
        el.turndot.style.background = COLS[state.turn];
        el.seat.textContent = COLOR_NAME[me];
        el.seat.style.color = DARK[me];
        el.h0.textContent = countHome(me) + "/3";
        el.h1.textContent = countHome(foe) + "/3";
        el.cards.textContent = state.cards[0] + state.cards[1];
        el.level.textContent = state.level.label + " · " + state.level.scenario;
        el.msg.textContent = state.msg;
        const lvS = svg.querySelector('[data-el="lvScenario"]');
        const lvN = svg.querySelector('[data-el="lvSeed"]');
        if (lvS) lvS.textContent = "Level " + state.level.label + " · " + state.level.scenario;
        if (lvN) lvN.textContent = "deck " + state.level.deckSize + " cards · solvable ✓";
        statusEl.textContent = online
            ? (room.isHost ? "Room · host · " : "Room · guest · ") + "You are " + COLOR_NAME[me]
            : "Solo vs AI · You are " + COLOR_NAME[me];

        // deck & kartu mini
        deckEl.classList.toggle("hot", state.phase === "draw" && mine);
        if (state.card) miniCard(state.card, COLOR_NAME[state.cardBy] + " drew");
        else cardPlaceholder();

        // tombol split HANYA saat dibutuhkan (fase splitpick & giliran saya)
        const showSplit = state.phase === "splitpick" && mine;
        splitBox.hidden = !showSplit;
        padSplit.hidden = !showSplit;
        padSplit.classList.toggle("on", showSplit);

        // virtual pad
        el.padDraw.disabled = !(state.phase === "draw" && mine);
        for (let i = 0; i < 3; i++) {
            const b = el["pad" + i];
            const bl = b.querySelector(".gui-btn-label");
            if (bl) bl.textContent = (sorryMode ? COLOR_NAME[foe] + " " : "Pawn ") + (i + 1);
            let ok = false;
            if (mine) {
                const pl = sorryMode ? foe : me;
                const p = state.pawns[pl][i];
                if (state.phase === "choose" && state.pick) {
                    const k = state.pick.kind;
                    ok = k === "n" ? p !== 42 : k === "swipe" ? p >= 0 && p <= 39 : p >= 0 && p <= 41;
                } else if (state.phase === "leg") ok = state.pawns[me][i] !== 42;
            }
            b.disabled = !ok;
        }

        // modal draw card
        const reveal = state.phase === "reveal" && state.card;
        ov.card.hidden = !reveal || blocked;
        if (reveal) {
            const c = state.card;
            el.cardIcon.innerHTML = cardIcon(c);
            el.cardIcon.style.background = c.t === "swipe" ? "#fef3c7" : c.t === "sorry" ? "#fee2e2" : c.t === "split" ? "#ccfbf1" : "#eef2ff";
            el.cardIcon.style.color = c.t === "swipe" ? "#b45309" : c.t === "sorry" ? "#b91c1c" : c.t === "split" ? "#0f766e" : "#4f46e5";
            el.cardTitle.textContent = state.cardBy === me ? "You drew" : nameOf(state.cardBy) + " drew";
            el.cardName.textContent = cardName(c);
            el.cardHint.textContent = cardHint(c);
            const iAmDrawer = state.cardBy === me;
            el.cardBtn.hidden = !iAmDrawer;
            el.cardWait.hidden = iAmDrawer;
        }

        // overlay menang / kalah
        const over = state.phase === "over";
        ov.over.hidden = !over || blocked;
        if (over) {
            const win = state.winner === me;
            el.ovTitle.textContent = win ? "You win!" : nameOf(state.winner) + " wins!";
            el.ovTitle.className = win ? "s-win" : "s-lose";
            el.ovSub.textContent = "Level " + state.level.label + " (" + state.level.scenario + "). " +
                "Kartu: " + COLOR_NAME[me] + " " + state.cards[me] + " – " + COLOR_NAME[foe] + " " + state.cards[foe] +
                ". Kills " + state.kills[me] + "–" + state.kills[foe] +
                ". Swaps " + state.swaps[me] + "–" + state.swaps[foe] +
                (state.cheated ? " · (cheats used)" : "");
            const guestLocked = online && !room.isHost;
            el.ovRestart.disabled = guestLocked;
            el.ovNew.disabled = guestLocked;
            el.ovWait.hidden = !guestLocked;
        }
    }

    /* ---------------- input: mouse / touch (delegasi) ---------------- */
    const currentPickPl = () => {
        const sorry = state?.phase === "choose" && state.pick?.kind === "sorry";
        return sorry ? 1 - mySeat() : mySeat();
    };
    /* ---------------- overlay toggle: help > cheats > pause ---------------- */
    function toggleHelp(on) {
        ui.help = typeof on === "boolean" ? on : !ui.help;
        if (ui.help) ui.cheats = false;
        render();
    }
    function toggleCheats(on) {
        if (online || ui.help) return;
        ui.cheats = typeof on === "boolean" ? on : !ui.cheats;
        if (ui.cheats) ui.help = false;
        render();
    }
    function togglePause(on) {
        if (!state || (online && !isHost)) return;
        const next = typeof on === "boolean" ? on : !ui.paused;
        if (next === ui.paused) return;
        if (next) pauseTimers(); else resumeTimers();
        ui.paused = next;
        render();
    }
    function restartGame(newLevel) {
        ui.help = ui.cheats = ui.paused = false;
        clearAllTimers();
        submitAction({ type: "restart", newLevel: Boolean(newLevel) });
    }

    function handleClick(e) {
        const t = e.target;
        if (t.closest("[data-help]")) return toggleHelp();
        if (t.closest("[data-help-close]")) return toggleHelp(false);
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) return toggleCheats();
        if (t.closest("[data-close-cheats]")) return toggleCheats(false);
        if (t.closest("[data-pause]") || t.closest("[data-resume]")) return togglePause();
        if (t.closest("[data-restart]")) return restartGame(false);
        if (t.closest("[data-newlevel]")) return restartGame(true);
        if (ui.help || ui.cheats || ui.paused) return;
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "draw") return submitAction({ type: "draw" });
            if (a === "play") return submitAction({ type: "play" });
            if (a === "restart") return restartGame(false);
            if (a === "newlevel") return restartGame(true);
        }
        const sp = t.closest("[data-split]");
        if (sp) return submitAction({ type: "split", mode: sp.dataset.split });
        const pad = t.closest("[data-pad]");
        if (pad) {
            const v = pad.dataset.pad;
            if (v === "draw") return submitAction({ type: "draw" });
            return submitAction({ type: "pick", pl: currentPickPl(), pi: +v });
        }
        const ch = t.closest("[data-cheat]");
        if (ch) { if (!online) submitAction({ type: "cheat", op: ch.dataset.cheat }); return; }
        const pawn = t.closest(".sorry-pawn");
        if (pawn) return submitAction({ type: "pick", pl: +pawn.dataset.p, pi: +pawn.dataset.i });
    }

    /* ---------------- input: keyboard (desktop) ---------------- */
    function routePrimary() {
        if (!state) return;
        if (state.phase === "draw" && state.turn === mySeat()) submitAction({ type: "draw" });
        else if (state.phase === "reveal" && state.cardBy === mySeat()) submitAction({ type: "play" });
        else if (state.phase === "over") submitAction({ type: "restart" });
    }
    function onKey(e) {
        if (!root.isConnected) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const c = e.code;
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (ui.help) toggleHelp(false);
            else if (ui.cheats) toggleCheats(false);
            else if (c === "KeyP") togglePause();
            else if (ui.paused) togglePause(false);
            e.preventDefault(); return;
        }
        if (ui.help || ui.cheats || ui.paused || !state) return;
        if (c === "KeyR") { e.preventDefault(); return restartGame(false); }
        if (c === "KeyN") { e.preventDefault(); return restartGame(true); }
        if (c === "Space") { e.preventDefault(); return routePrimary(); }
        if (c === "Enter" && (e.target === document.body || e.target === deckEl)) { e.preventDefault(); return routePrimary(); }
        if (state.phase === "reveal" || state.phase === "over") return;
        const k = e.key;
        if (k >= "1" && k <= "3") return submitAction({ type: "pick", pl: currentPickPl(), pi: +k - 1 });
        if (state.phase === "splitpick") {
            if (c === "KeyZ") return submitAction({ type: "split", mode: "1+3" });
            if (c === "KeyX") return submitAction({ type: "split", mode: "2+2" });
        }
    }

    /* ---------------- lifecycle ---------------- */
    drawBoard();
    buildPawns();
    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);

    const subs = [];
    const keep = (u) => { if (typeof u === "function") subs.push(u); };
    if (online) {
        keep(room.onRoom?.((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            keep(room.onAction?.((action) => applyAction(action, 1)));
            startGame(1); // host: mulai dari level 1 campaign (kursi/giliran tetap dari data level)
        } else {
            keep(room.onState?.((nextState) => { state = nextState; render(); }));
            render(); // tampilkan "menunggu host"
        }
    } else {
        const prog = loadSorryProgress();
        startGame(prog.lastLevel || 1); // mode AI: lanjut campaign, progress di-reset/versioned
    }

    return {
        destroy() {
            clearAllTimers();
            cancelHops();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            subs.forEach((u) => { try { u(); } catch (_) { } });
            removeSorryStyle();
            root.replaceChildren();
        },
    };
}
