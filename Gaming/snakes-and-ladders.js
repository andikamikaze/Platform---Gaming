/* ==== GAME: snakes-and-ladders.js ==== */
/* =====================================================================
   SNAKES AND LADDERS — 10x10 race vs AI / online room
   Template: export META + mount(root, context)
   Setelah edit: node tools/build-games-manifest.mjs
===================================================================== */

import { createGameShell } from "../JS/game-ui.js";

const SNL_CSS = `
/* ---- Snakes and Ladders (.snl) — board layout, overlay safety, game elements ---- */
.game-app[data-snl].game-fill > .snl-board[data-board]{
  position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:8px;flex:1 1 auto;min-height:0;width:100%;
  padding:76px 10px 10px;border:1px solid var(--gui-line);border-radius:12px;
  background:var(--gui-surface-soft);overflow:hidden;
}
.game-app[data-snl].game-fill > .snl-board[data-board]:has(.gui-ov:not([hidden])){
  flex:0 0 auto;min-height:min(70dvh,620px);
}
.game-app[data-snl] .snl-boardsvg{
  display:block;width:min(100%,72dvh,520px);height:auto;max-width:100%;flex:0 1 auto;
  touch-action:manipulation;user-select:none;-webkit-user-select:none;
}
.game-app[data-snl] .snl-die{
  display:block;width:56px;height:56px;flex:0 0 auto;cursor:pointer;
}
.game-app[data-snl] .snl-die.rolling{animation:snl-die-shake .12s linear infinite}
@keyframes snl-die-shake{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}
.game-app[data-snl] .snl-msg{
  margin:0;min-height:1.25em;color:var(--gui-ink);font:600 13px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;
}
.game-app[data-snl] .snl-caption{
  min-height:1.2em;color:var(--gui-muted);font:600 11px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;text-align:center;
}
.game-app[data-snl] .snl-chip{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.game-app[data-snl] .snl-dot{width:8px;height:8px;border-radius:50%;flex:0 0 auto;background:var(--gui-muted)}
.game-app[data-snl] .snl-dot.on{background:var(--gui-green);box-shadow:0 0 0 3px color-mix(in srgb,var(--gui-green) 22%,transparent)}
.game-app[data-snl] .snl-chip select{
  max-width:140px;padding:2px 4px;border:1px solid var(--gui-line);border-radius:6px;
  background:var(--gui-surface);color:var(--gui-ink);font:inherit;
}
.game-app[data-snl] .snl-token{transition:transform var(--snl-hop,250ms) cubic-bezier(.2,.8,.2,1)}
.game-app[data-snl] .snl-token.snap{transition:none !important}
.game-app[data-snl] .snl-token.slide{transition:transform var(--snl-slide,950ms) cubic-bezier(.25,.8,.25,1)}
.game-app[data-snl] .snl-win{color:var(--gui-green)}
.game-app[data-snl] .snl-lose{color:var(--gui-red)}
.game-app[data-snl] .snl-note{margin:.35em 0 0;color:var(--gui-muted);font-size:12px}
.game-app[data-snl] .snl-cheatgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:8px 0 12px}
.game-app[data-snl] .snl-btn{
  padding:8px 10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);
  color:var(--gui-ink);font:600 12px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;
}
.game-app[data-snl] .snl-btn:hover{border-color:var(--gui-accent);background:var(--gui-accent-soft)}
.game-app[data-snl] .snl-check{display:flex;align-items:center;gap:8px;margin:8px 0;color:var(--gui-ink);font-size:13px}
.game-app[data-snl] .snl-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0 12px}
.game-app[data-snl] .snl-row input[type="number"],
.game-app[data-snl] .snl-row input[type="text"]{
  flex:1 1 90px;min-width:0;padding:8px 10px;border:1px solid var(--gui-line);border-radius:10px;
  background:var(--gui-surface);color:var(--gui-ink);font:600 13px/1 ui-monospace,SFMono-Regular,Menlo,monospace;
}
.game-app[data-snl] [data-ov="cheat"] h4{margin:12px 0 6px;color:var(--gui-muted);font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase}
.game-app[data-snl] [data-ov="cheat"] h4:first-child{margin-top:0}
.game-app[data-snl].is-paused .snl-board[data-board]{filter:saturate(.85)}
@media (max-width:640px){
  .game-app[data-snl].game-fill > .snl-board[data-board]{padding:72px 6px 8px;gap:6px}
  .game-app[data-snl] .snl-boardsvg{width:min(100%,62dvh,100vw - 24px)}
  .game-app[data-snl] .snl-die{width:48px;height:48px}
  .game-app[data-snl] .snl-msg{font-size:12px}
  .game-app[data-snl] .snl-caption{font-size:10px}
  .game-app[data-snl] .snl-chip select{max-width:112px}
  .game-app[data-snl] .gui-board-top [data-seed],
  .game-app[data-snl] .gui-board-top [data-hud="first"]{display:none}
}
@media (prefers-reduced-motion:reduce){
  .game-app[data-snl] .snl-token,.game-app[data-snl] .snl-token.slide{transition:none}
  .game-app[data-snl] .snl-die.rolling{animation:none}
}
`;

export const META = {
    id: "snakes-and-ladders", // harus sama dengan nama file (tanpa .js)
    name: "Snakes and Ladders",
    category: "board",
    catLabel: "Board",
    desc: "Race to 100 on a random, always-solvable board. Ladders lift you, snakes drop you — land exactly on 100. Vs AI or a friend.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 7v20M18 7v20M10 13h8M10 19h8"/><path d="M28 42c9 0 5-9 12-11s6-12-2-14"/><circle cx="38" cy="17" r="2.6" fill="currentColor" stroke="none"/></svg>',
    bg: ["#dcfce7", "#bbf7d0"],
    bestKey: "snlBestRolls",
};

export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;
    const styleEl = document.createElement("style");
    styleEl.dataset.snlStyle = META.id;
    styleEl.textContent = SNL_CSS;
    document.head.appendChild(styleEl);

    /* ---------------- konstanta ---------------- */
    const CELL = 44, M = 8;
    const SVGNS = "http://www.w3.org/2000/svg";
    const COLORS = ["#ef4444", "#3b82f6"];
    const COLOR_NAMES = ["Red", "Blue"];

    // Gaya map = variasi level (jumlah & panjang tangga/ular)
    const STYLES = {
        classic: { label: "Classic", ladders: 6, snakes: 7, mn: 10, mx: 35 },
        climb: { label: "Ladder Rush", ladders: 9, snakes: 4, mn: 14, mx: 42 },
        venom: { label: "Snake Pit", ladders: 4, snakes: 9, mn: 10, mx: 38 },
        chaos: { label: "Chaos", ladders: 8, snakes: 8, mn: 8, mx: 55 },
        giants: { label: "Giant Leaps", ladders: 5, snakes: 5, mn: 30, mx: 70 },
    };

    // Palet papan bervariasi per seed (tetap minimalis)
    const PALS = [
        { alt: "#f6f8fa", line: "#e6ebf1", num: "#94a3b8" },
        { alt: "#f7f6f2", line: "#e9e6dd", num: "#a3a094" },
        { alt: "#f4f8f5", line: "#e2ece5", num: "#8fa79a" },
        { alt: "#f6f5fa", line: "#e7e5f0", num: "#9d97b8" },
    ];
    const SNAKE_COLS = [
        { body: "#63b189", dark: "#2f6b4f" },
        { body: "#8fbf6a", dark: "#4c6b2f" },
        { body: "#5bb3ae", dark: "#2f6b68" },
        { body: "#a9b95c", dark: "#5f6b2f" },
    ];

    // Tempo permainan (default lebih lambat / "Chill"); speed 0.55 = "Fast"
    const T = {
        dice: 1000, diceTick: 100, afterDice: 300,
        hop: 250, preJump: 420, slide: 950, tail: 260,
        aiThink: 1300,
    };

    const PIPS = {
        1: [[32, 32]],
        2: [[21, 21], [43, 43]],
        3: [[21, 21], [32, 32], [43, 43]],
        4: [[21, 21], [43, 21], [21, 43], [43, 43]],
        5: [[21, 21], [43, 21], [32, 32], [21, 43], [43, 43]],
        6: [[21, 18], [43, 18], [21, 32], [43, 32], [21, 46], [43, 46]],
    };

    const CLASSIC = {
        ladders: [[4, 25], [13, 46], [33, 49], [42, 63], [50, 69], [62, 81], [74, 92]],
        snakes: [[27, 5], [40, 3], [43, 18], [54, 31], [66, 45], [76, 58], [89, 53], [99, 41]],
    };

    const LEVEL_TOTAL = 100;
    const CAMPAIGN_SCHEMA = 2;
    const CAMPAIGN_KEY = "snlCampaignV2";
    function loadCampaign() {
        // Always clear legacy random-map best/progress so it cannot leak into campaign.
        try { localStorage.removeItem("snlBestRolls"); } catch { }
        try {
            const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
            if (raw && raw.schema === CAMPAIGN_SCHEMA && Number.isFinite(raw.unlocked)) {
                return {
                    schema: CAMPAIGN_SCHEMA,
                    unlocked: Math.max(1, Math.min(LEVEL_TOTAL + 999, raw.unlocked | 0)),
                    bestByLevel: (raw.bestByLevel && typeof raw.bestByLevel === "object") ? raw.bestByLevel : {},
                };
            }
        } catch { }
        return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestByLevel: {} };
    }
    function saveCampaign(c) {
        try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(c)); } catch { }
    }
    function getLevelBest(n) {
        const v = campaign.bestByLevel[String(n)];
        return Number.isFinite(v) && v > 0 ? v : 0;
    }
    function setLevelBest(n, rolls) {
        const prev = getLevelBest(n);
        if (!prev || rolls < prev) {
            campaign.bestByLevel[String(n)] = rolls;
            saveCampaign(campaign);
        }
    }
    function unlockLevel(n) {
        const target = Math.max(1, n | 0);
        if (target > campaign.unlocked) {
            campaign.unlocked = target;
            saveCampaign(campaign);
        }
    }
    function levelTargetRolls(n) {
        // Endless target: gently tightens then stabilizes.
        if (n <= 20) return 16;
        if (n <= 50) return 14;
        if (n <= 100) return 12;
        return Math.max(9, 13 - Math.floor((n - 101) / 40));
    }
    function levelAiDelayMul(n) {
        if (n <= 20) return 1.05;
        if (n <= 50) return 1.0;
        if (n <= 100) return 0.9;
        return Math.max(0.7, 0.9 - ((n - 101) % 50) * 0.004);
    }
    function endlessStyleFor(n) {
        const keys = Object.keys(STYLES);
        return keys[(n - 101) % keys.length];
    }
    function getLevelDef(n) {
        const num = Math.max(1, n | 0);
        if (num <= LEVEL_TOTAL) {
            const d = LEVELS[num - 1];
            return { id: num, name: d.name, style: d.style, ladders: d.ladders.map(p => p.slice()), snakes: d.snakes.map(p => p.slice()), targetRolls: d.targetRolls, aiDelayMul: d.aiDelayMul, endless: false };
        }
        // Level 101+: deterministic endless generator (seeded by level number).
        const style = endlessStyleFor(num);
        const seed = ((num * 2654435761) ^ 0xA5F00D) >>> 0;
        const board = genBoard(seed, style);
        return { id: num, name: "Endless " + (num - LEVEL_TOTAL), style, ladders: board.ladders, snakes: board.snakes, targetRolls: levelTargetRolls(num), aiDelayMul: levelAiDelayMul(num), endless: true, seed };
    }
    const LEVELS = [{"id":1,"name":"First Steps","style":"climb","ladders":[[7,35],[10,28],[25,43],[30,47],[32,65],[41,71],[45,77],[52,81],[61,83]],"snakes":[[76,39],[78,54],[82,60],[97,56]],"targetRolls":18,"aiDelayMul":1.1},{"id":2,"name":"Easy Climb","style":"climb","ladders":[[12,43],[22,47],[23,60],[28,48],[44,70],[52,66],[56,71],[61,79],[63,86]],"snakes":[[32,7],[58,19],[81,46],[92,68]],"targetRolls":17,"aiDelayMul":1.1},{"id":3,"name":"Ladder Lane","style":"climb","ladders":[[6,40],[12,43],[19,51],[35,75],[50,80],[54,94],[55,95],[58,98],[64,96]],"snakes":[[37,21],[74,36],[85,45],[91,77]],"targetRolls":16,"aiDelayMul":1.1},{"id":4,"name":"Gentle Start","style":"climb","ladders":[[14,47],[19,35],[20,42],[21,43],[23,52],[31,69],[40,72],[50,68],[53,89]],"snakes":[[63,48],[64,38],[78,51],[94,60]],"targetRolls":15,"aiDelayMul":1.1},{"id":5,"name":"Warm Up","style":"climb","ladders":[[9,41],[10,49],[27,43],[37,62],[46,85],[47,78],[64,79],[66,95],[80,97]],"snakes":[[51,19],[55,32],[58,25],[98,75]],"targetRolls":14,"aiDelayMul":1.1},{"id":6,"name":"Step Up","style":"climb","ladders":[[5,37],[19,52],[33,74],[40,81],[44,77],[47,88],[59,76],[62,89],[67,91]],"snakes":[[27,8],[56,18],[57,21],[75,55]],"targetRolls":13,"aiDelayMul":1.1},{"id":7,"name":"Lucky Ladders","style":"climb","ladders":[[10,42],[12,26],[13,48],[27,69],[28,46],[30,63],[34,52],[37,62],[56,87]],"snakes":[[41,16],[57,38],[90,66],[98,84]],"targetRolls":12,"aiDelayMul":1.1},{"id":8,"name":"Bunny Hop","style":"climb","ladders":[[3,41],[12,34],[14,36],[15,51],[18,44],[21,59],[35,77],[43,57],[64,83]],"snakes":[[23,7],[60,20],[68,27],[82,58]],"targetRolls":11,"aiDelayMul":1.1},{"id":9,"name":"Smooth Ride","style":"climb","ladders":[[4,21],[5,29],[7,37],[9,34],[20,50],[44,78],[45,84],[60,85],[71,98]],"snakes":[[55,14],[74,54],[81,61],[89,47]],"targetRolls":10,"aiDelayMul":1.1},{"id":10,"name":"Open Road","style":"climb","ladders":[[2,29],[4,21],[24,46],[25,54],[26,42],[37,71],[44,69],[50,84],[51,68]],"snakes":[[75,49],[76,56],[88,61],[92,52]],"targetRolls":9,"aiDelayMul":1.1},{"id":11,"name":"Classic 1","style":"classic","ladders":[[30,41],[35,46],[38,52],[40,58],[44,57],[55,77]],"snakes":[[47,16],[48,32],[56,31],[65,39],[83,72],[92,81],[98,88]],"targetRolls":16,"aiDelayMul":1.05},{"id":12,"name":"Classic 2","style":"classic","ladders":[[5,27],[10,23],[21,55],[44,66],[58,70],[71,95]],"snakes":[[35,25],[48,26],[60,36],[62,46],[83,64],[84,73],[87,68]],"targetRolls":16,"aiDelayMul":1.05},{"id":13,"name":"Classic 3","style":"classic","ladders":[[14,32],[15,28],[16,41],[39,50],[46,77],[67,90]],"snakes":[[34,2],[37,7],[48,20],[53,42],[61,40],[73,55],[85,69]],"targetRolls":16,"aiDelayMul":1.05},{"id":14,"name":"Classic 4","style":"classic","ladders":[[2,36],[12,31],[24,53],[27,60],[43,61],[57,69]],"snakes":[[25,13],[30,19],[50,26],[52,34],[80,51],[87,68],[95,71]],"targetRolls":15,"aiDelayMul":1.05},{"id":15,"name":"Classic 5","style":"classic","ladders":[[18,28],[35,49],[37,66],[41,75],[48,68],[61,88]],"snakes":[[22,3],[33,11],[42,8],[71,54],[72,39],[77,58],[97,81]],"targetRolls":15,"aiDelayMul":1.05},{"id":16,"name":"Classic 6","style":"classic","ladders":[[24,47],[27,37],[30,54],[34,67],[57,92],[69,89]],"snakes":[[32,17],[39,5],[44,10],[70,55],[73,53],[83,63],[85,71]],"targetRolls":15,"aiDelayMul":1.05},{"id":17,"name":"Classic 7","style":"classic","ladders":[[15,25],[34,51],[35,60],[55,79],[66,86],[69,90]],"snakes":[[27,5],[36,18],[37,14],[71,50],[73,49],[84,63],[94,70]],"targetRolls":14,"aiDelayMul":1.05},{"id":18,"name":"Classic 8","style":"classic","ladders":[[23,37],[34,55],[35,56],[57,71],[64,81],[72,84]],"snakes":[[40,16],[44,24],[49,26],[74,50],[82,58],[93,59],[96,69]],"targetRolls":14,"aiDelayMul":1.05},{"id":19,"name":"Classic 9","style":"classic","ladders":[[6,34],[30,56],[37,65],[48,73],[74,97],[78,98]],"snakes":[[24,8],[54,20],[67,57],[70,44],[88,72],[90,62],[96,85]],"targetRolls":14,"aiDelayMul":1.05},{"id":20,"name":"Classic 10","style":"classic","ladders":[[8,20],[14,39],[24,42],[28,50],[57,75],[65,80]],"snakes":[[30,17],[35,7],[36,15],[55,26],[73,44],[85,58],[92,78]],"targetRolls":13,"aiDelayMul":1.05},{"id":21,"name":"Rush 1","style":"climb","ladders":[[13,28],[17,38],[27,49],[44,71],[52,86],[58,77],[62,98],[64,90],[75,91]],"snakes":[[21,6],[42,16],[88,47],[94,80]],"targetRolls":15,"aiDelayMul":1},{"id":22,"name":"Rush 2","style":"climb","ladders":[[5,30],[11,49],[21,40],[28,59],[32,56],[34,58],[36,51],[46,64],[60,95]],"snakes":[[68,48],[70,41],[83,50],[89,75]],"targetRolls":15,"aiDelayMul":1},{"id":23,"name":"Rush 3","style":"climb","ladders":[[5,31],[19,33],[22,59],[27,56],[32,49],[35,60],[51,67],[66,98],[77,93]],"snakes":[[34,6],[82,54],[88,73],[95,74]],"targetRolls":15,"aiDelayMul":1},{"id":24,"name":"Rush 4","style":"climb","ladders":[[11,32],[14,31],[24,61],[37,54],[38,65],[40,55],[41,64],[42,58],[43,83]],"snakes":[[84,69],[95,79],[96,74],[97,59]],"targetRolls":15,"aiDelayMul":1},{"id":25,"name":"Rush 5","style":"climb","ladders":[[7,35],[12,46],[15,42],[27,54],[29,51],[30,65],[31,60],[53,82],[66,87]],"snakes":[[32,13],[33,14],[40,20],[50,11]],"targetRolls":14,"aiDelayMul":1},{"id":26,"name":"Rush 6","style":"climb","ladders":[[4,32],[8,42],[12,26],[14,46],[16,34],[17,58],[18,49],[24,48],[51,73]],"snakes":[[29,7],[59,25],[86,64],[91,70]],"targetRolls":14,"aiDelayMul":1},{"id":27,"name":"Rush 7","style":"climb","ladders":[[4,19],[5,46],[29,55],[31,59],[35,61],[38,70],[49,69],[57,94],[75,95]],"snakes":[[23,8],[48,32],[53,17],[64,34]],"targetRolls":14,"aiDelayMul":1},{"id":28,"name":"Rush 8","style":"climb","ladders":[[5,45],[14,54],[18,56],[39,81],[43,65],[51,71],[55,78],[57,83],[67,91]],"snakes":[[44,26],[52,22],[59,24],[85,69]],"targetRolls":14,"aiDelayMul":1},{"id":29,"name":"Rush 9","style":"climb","ladders":[[2,29],[3,40],[7,45],[28,65],[33,58],[36,50],[37,79],[42,62],[47,63]],"snakes":[[53,31],[56,30],[59,24],[61,20]],"targetRolls":13,"aiDelayMul":1},{"id":30,"name":"Rush 10","style":"climb","ladders":[[2,20],[10,34],[14,53],[23,39],[46,76],[54,72],[62,85],[74,90],[77,98]],"snakes":[[28,7],[55,27],[65,47],[86,49]],"targetRolls":13,"aiDelayMul":1},{"id":31,"name":"Balance 1","style":"classic","ladders":[[3,34],[14,30],[19,54],[50,72],[66,92],[68,94]],"snakes":[[36,13],[38,23],[39,16],[47,17],[57,37],[58,31],[75,53]],"targetRolls":15,"aiDelayMul":1},{"id":32,"name":"Balance 2","style":"classic","ladders":[[2,18],[7,31],[23,46],[32,63],[59,81],[64,79]],"snakes":[[44,11],[54,42],[60,34],[65,50],[77,58],[85,52],[86,70]],"targetRolls":15,"aiDelayMul":1},{"id":33,"name":"Balance 3","style":"classic","ladders":[[15,29],[22,33],[38,60],[40,61],[71,81],[80,95]],"snakes":[[23,2],[41,24],[50,32],[56,26],[75,48],[78,59],[98,73]],"targetRolls":15,"aiDelayMul":1},{"id":34,"name":"Balance 4","style":"classic","ladders":[[7,39],[11,27],[29,58],[65,84],[73,94],[77,87]],"snakes":[[35,8],[49,18],[70,42],[80,45],[85,60],[95,78],[99,83]],"targetRolls":14,"aiDelayMul":1},{"id":35,"name":"Balance 5","style":"classic","ladders":[[10,39],[14,27],[24,45],[30,56],[51,73],[52,81]],"snakes":[[37,9],[38,20],[42,13],[43,28],[46,25],[58,36],[83,57]],"targetRolls":14,"aiDelayMul":1},{"id":36,"name":"Balance 6","style":"classic","ladders":[[25,58],[28,51],[38,72],[61,85],[63,82],[78,89]],"snakes":[[19,2],[37,7],[39,10],[65,52],[66,50],[73,56],[75,62]],"targetRolls":14,"aiDelayMul":1},{"id":37,"name":"Balance 7","style":"classic","ladders":[[2,19],[18,50],[32,62],[39,49],[53,69],[56,67]],"snakes":[[36,12],[38,28],[43,14],[61,29],[89,77],[90,57],[98,68]],"targetRolls":13,"aiDelayMul":1},{"id":38,"name":"Balance 8","style":"classic","ladders":[[11,26],[23,38],[46,61],[56,84],[60,72],[78,89]],"snakes":[[25,3],[45,17],[52,34],[54,30],[67,41],[77,64],[94,74]],"targetRolls":13,"aiDelayMul":1},{"id":39,"name":"Balance 9","style":"classic","ladders":[[15,38],[17,46],[27,45],[29,47],[37,68],[52,79]],"snakes":[[19,2],[31,13],[33,3],[40,14],[55,23],[69,39],[85,64]],"targetRolls":13,"aiDelayMul":1},{"id":40,"name":"Balance 10","style":"classic","ladders":[[27,43],[30,60],[40,70],[48,61],[56,84],[57,69]],"snakes":[[13,2],[26,3],[37,12],[53,22],[75,44],[81,64],[92,66]],"targetRolls":12,"aiDelayMul":1},{"id":41,"name":"Tricky 1","style":"classic","ladders":[[14,37],[16,48],[21,38],[66,85],[68,91],[76,97]],"snakes":[[20,6],[30,3],[43,24],[46,32],[47,35],[49,31],[95,65]],"targetRolls":14,"aiDelayMul":0.95},{"id":42,"name":"Tricky 2","style":"classic","ladders":[[10,22],[17,41],[37,67],[47,73],[64,88],[72,86]],"snakes":[[30,11],[31,16],[42,23],[43,29],[70,46],[76,61],[89,77]],"targetRolls":14,"aiDelayMul":0.95},{"id":43,"name":"Tricky 3","style":"classic","ladders":[[9,40],[27,42],[39,63],[41,69],[50,61],[56,87]],"snakes":[[55,28],[65,38],[67,36],[75,44],[81,52],[83,49],[93,80]],"targetRolls":14,"aiDelayMul":0.95},{"id":44,"name":"Tricky 4","style":"classic","ladders":[[2,20],[17,52],[21,41],[55,73],[62,85],[65,95]],"snakes":[[33,8],[38,11],[40,13],[56,23],[59,32],[71,39],[82,48]],"targetRolls":13,"aiDelayMul":0.95},{"id":45,"name":"Tricky 5","style":"classic","ladders":[[3,27],[11,29],[42,56],[54,80],[58,93],[65,97]],"snakes":[[32,14],[38,12],[48,30],[50,28],[84,52],[86,71],[90,77]],"targetRolls":13,"aiDelayMul":0.95},{"id":46,"name":"Tricky 6","style":"classic","ladders":[[5,18],[38,72],[41,66],[44,55],[56,70],[68,89]],"snakes":[[28,3],[37,17],[39,8],[48,20],[64,42],[75,61],[98,69]],"targetRolls":13,"aiDelayMul":0.95},{"id":47,"name":"Tricky 7","style":"classic","ladders":[[2,30],[4,25],[27,42],[45,62],[48,59],[51,76]],"snakes":[[26,8],[43,17],[49,31],[53,33],[54,41],[84,70],[94,82]],"targetRolls":12,"aiDelayMul":0.95},{"id":48,"name":"Tricky 8","style":"classic","ladders":[[3,33],[18,49],[25,37],[30,42],[51,74],[66,77]],"snakes":[[28,12],[35,13],[40,22],[43,15],[87,64],[91,80],[92,67]],"targetRolls":12,"aiDelayMul":0.95},{"id":49,"name":"Tricky 9","style":"classic","ladders":[[2,28],[6,38],[9,35],[21,41],[53,88],[58,74]],"snakes":[[16,3],[24,14],[31,17],[66,32],[68,51],[89,56],[92,63]],"targetRolls":12,"aiDelayMul":0.95},{"id":50,"name":"Tricky 10","style":"classic","ladders":[[10,24],[11,38],[13,47],[35,55],[69,90],[77,87]],"snakes":[[43,32],[51,16],[53,28],[63,52],[78,46],[82,58],[98,70]],"targetRolls":11,"aiDelayMul":0.95},{"id":51,"name":"Venom 1","style":"venom","ladders":[[6,17],[9,34],[48,71],[54,76]],"snakes":[[24,8],[27,13],[32,15],[41,14],[43,11],[57,20],[70,37],[94,59],[99,66]],"targetRolls":16,"aiDelayMul":0.95},{"id":52,"name":"Venom 2","style":"venom","ladders":[[12,32],[31,54],[52,73],[62,82]],"snakes":[[24,3],[35,2],[36,13],[39,25],[41,6],[57,26],[72,46],[77,42],[78,68]],"targetRolls":16,"aiDelayMul":0.95},{"id":53,"name":"Venom 3","style":"venom","ladders":[[8,36],[10,23],[16,40],[65,82]],"snakes":[[29,19],[42,22],[57,30],[60,43],[66,28],[76,47],[79,41],[93,61],[98,72]],"targetRolls":16,"aiDelayMul":0.95},{"id":54,"name":"Venom 4","style":"venom","ladders":[[10,37],[19,43],[24,58],[57,94]],"snakes":[[28,6],[30,15],[52,32],[65,42],[75,39],[82,63],[84,47],[96,64],[99,78]],"targetRolls":16,"aiDelayMul":0.95},{"id":55,"name":"Venom 5","style":"venom","ladders":[[24,57],[63,82],[64,93],[88,98]],"snakes":[[27,3],[38,2],[43,32],[44,28],[52,17],[60,26],[70,36],[76,62],[89,69]],"targetRolls":15,"aiDelayMul":0.95},{"id":56,"name":"Venom 6","style":"venom","ladders":[[23,37],[42,70],[57,87],[58,74]],"snakes":[[26,8],[30,17],[32,22],[54,19],[71,34],[78,64],[83,52],[91,53],[93,56]],"targetRolls":15,"aiDelayMul":0.95},{"id":57,"name":"Venom 7","style":"venom","ladders":[[2,14],[25,50],[43,62],[54,69]],"snakes":[[31,19],[32,5],[34,7],[45,28],[67,36],[75,41],[84,61],[93,64],[95,63]],"targetRolls":15,"aiDelayMul":0.95},{"id":58,"name":"Venom 8","style":"venom","ladders":[[11,33],[59,97],[66,86],[77,98]],"snakes":[[17,6],[20,7],[36,9],[42,31],[57,44],[63,26],[72,58],[73,62],[74,38]],"targetRolls":15,"aiDelayMul":0.95},{"id":59,"name":"Venom 9","style":"venom","ladders":[[3,18],[17,49],[32,68],[53,80]],"snakes":[[23,4],[35,5],[38,7],[39,12],[52,30],[67,45],[75,37],[77,66],[94,71]],"targetRolls":14,"aiDelayMul":0.95},{"id":60,"name":"Venom 10","style":"venom","ladders":[[6,39],[10,44],[13,48],[59,89]],"snakes":[[43,31],[45,28],[50,20],[54,17],[57,21],[68,40],[93,70],[94,67],[95,72]],"targetRolls":14,"aiDelayMul":0.95},{"id":61,"name":"Chaos 1","style":"chaos","ladders":[[3,30],[7,61],[13,55],[26,51],[34,80],[44,70],[47,65],[74,91]],"snakes":[[29,4],[46,5],[50,39],[71,32],[83,59],[84,64],[92,75],[94,69]],"targetRolls":15,"aiDelayMul":0.9},{"id":62,"name":"Chaos 2","style":"chaos","ladders":[[2,10],[3,16],[4,30],[15,69],[18,71],[23,46],[26,80],[53,70]],"snakes":[[27,14],[42,9],[44,19],[66,38],[76,52],[78,43],[81,60],[98,83]],"targetRolls":15,"aiDelayMul":0.9},{"id":63,"name":"Chaos 3","style":"chaos","ladders":[[10,62],[14,32],[17,64],[22,61],[24,57],[39,74],[43,78],[53,75]],"snakes":[[20,2],[54,37],[73,34],[79,31],[87,48],[89,50],[91,52],[95,49]],"targetRolls":15,"aiDelayMul":0.9},{"id":64,"name":"Chaos 4","style":"chaos","ladders":[[9,25],[20,74],[29,83],[34,70],[41,62],[51,90],[64,92],[84,93]],"snakes":[[36,15],[46,11],[48,35],[53,31],[60,23],[63,27],[82,66],[98,57]],"targetRolls":14,"aiDelayMul":0.9},{"id":65,"name":"Chaos 5","style":"chaos","ladders":[[6,58],[7,52],[9,57],[15,54],[33,88],[34,67],[38,77],[74,89]],"snakes":[[60,50],[62,17],[73,22],[75,46],[78,68],[80,64],[86,41],[99,51]],"targetRolls":14,"aiDelayMul":0.9},{"id":66,"name":"Chaos 6","style":"chaos","ladders":[[3,12],[4,37],[7,26],[29,55],[48,60],[61,83],[68,97],[70,84]],"snakes":[[30,5],[34,18],[51,6],[58,28],[59,13],[75,24],[88,74],[96,79]],"targetRolls":14,"aiDelayMul":0.9},{"id":67,"name":"Chaos 7","style":"chaos","ladders":[[6,25],[23,61],[28,71],[32,55],[39,73],[49,68],[60,78],[64,83]],"snakes":[[30,4],[44,22],[59,51],[62,36],[70,37],[72,17],[90,56],[96,69]],"targetRolls":13,"aiDelayMul":0.9},{"id":68,"name":"Chaos 8","style":"chaos","ladders":[[7,54],[36,60],[38,69],[42,73],[45,66],[52,83],[56,96],[57,81]],"snakes":[[27,18],[34,21],[44,13],[49,24],[55,26],[74,62],[94,82],[95,64]],"targetRolls":13,"aiDelayMul":0.9},{"id":69,"name":"Chaos 9","style":"chaos","ladders":[[19,52],[21,58],[24,78],[36,71],[45,80],[49,70],[54,96],[81,93]],"snakes":[[11,2],[34,16],[64,39],[69,31],[72,23],[73,65],[76,68],[84,44]],"targetRolls":13,"aiDelayMul":0.9},{"id":70,"name":"Chaos 10","style":"chaos","ladders":[[19,67],[24,33],[34,69],[37,82],[45,95],[47,91],[60,98],[71,88]],"snakes":[[11,3],[43,16],[46,25],[58,5],[75,63],[78,52],[89,74],[92,55]],"targetRolls":12,"aiDelayMul":0.9},{"id":71,"name":"Giant 1","style":"giants","ladders":[[17,86],[20,76],[26,77],[33,96],[40,75]],"snakes":[[60,16],[69,27],[78,24],[95,38],[98,53]],"targetRolls":14,"aiDelayMul":0.9},{"id":72,"name":"Giant 2","style":"giants","ladders":[[17,78],[23,62],[27,64],[33,83],[35,85]],"snakes":[[63,8],[79,19],[82,41],[91,61],[99,44]],"targetRolls":14,"aiDelayMul":0.9},{"id":73,"name":"Giant 3","style":"giants","ladders":[[10,44],[14,46],[26,60],[29,59],[31,82]],"snakes":[[62,17],[67,36],[68,8],[70,38],[83,53]],"targetRolls":14,"aiDelayMul":0.9},{"id":74,"name":"Giant 4","style":"giants","ladders":[[26,93],[27,75],[30,85],[43,87],[54,91]],"snakes":[[49,11],[57,13],[66,2],[67,33],[80,17]],"targetRolls":13,"aiDelayMul":0.9},{"id":75,"name":"Giant 5","style":"giants","ladders":[[13,81],[20,70],[22,88],[40,91],[45,86]],"snakes":[[75,44],[77,12],[83,16],[89,57],[90,26]],"targetRolls":13,"aiDelayMul":0.9},{"id":76,"name":"Giant 6","style":"giants","ladders":[[2,34],[15,75],[24,88],[36,68],[52,94]],"snakes":[[43,9],[58,13],[72,18],[89,53],[97,50]],"targetRolls":13,"aiDelayMul":0.9},{"id":77,"name":"Giant 7","style":"giants","ladders":[[16,56],[22,64],[32,75],[42,72],[53,86]],"snakes":[[50,19],[63,21],[81,47],[82,35],[99,31]],"targetRolls":12,"aiDelayMul":0.9},{"id":78,"name":"Giant 8","style":"giants","ladders":[[15,81],[16,58],[26,77],[27,85],[31,83]],"snakes":[[50,19],[70,36],[82,49],[92,37],[94,43]],"targetRolls":12,"aiDelayMul":0.9},{"id":79,"name":"Giant 9","style":"giants","ladders":[[5,59],[10,77],[14,65],[40,92],[41,79]],"snakes":[[83,18],[88,25],[89,39],[95,61],[97,56]],"targetRolls":12,"aiDelayMul":0.9},{"id":80,"name":"Giant 10","style":"giants","ladders":[[5,35],[11,76],[12,82],[14,57],[26,73]],"snakes":[[45,10],[51,6],[60,13],[90,48],[97,66]],"targetRolls":11,"aiDelayMul":0.9},{"id":81,"name":"Hard 1","style":"venom","ladders":[[16,37],[35,47],[36,61],[38,73]],"snakes":[[30,12],[42,15],[68,52],[84,71],[85,67],[86,66],[92,65],[93,62],[94,69]],"targetRolls":14,"aiDelayMul":0.85},{"id":82,"name":"Hard 2","style":"chaos","ladders":[[25,76],[35,44],[40,64],[41,79],[48,63],[49,57],[53,91],[78,98]],"snakes":[[31,9],[33,24],[38,16],[62,27],[71,51],[81,70],[92,54],[93,80]],"targetRolls":14,"aiDelayMul":0.85},{"id":83,"name":"Hard 3","style":"venom","ladders":[[6,23],[8,39],[38,68],[47,65]],"snakes":[[35,18],[55,40],[64,31],[85,56],[91,76],[92,81],[93,73],[96,79],[97,69]],"targetRolls":14,"aiDelayMul":0.85},{"id":84,"name":"Hard 4","style":"chaos","ladders":[[14,41],[16,65],[28,62],[29,50],[43,98],[54,88],[60,90],[70,79]],"snakes":[[33,13],[37,11],[42,21],[46,38],[67,45],[69,57],[89,61],[96,52]],"targetRolls":14,"aiDelayMul":0.85},{"id":85,"name":"Hard 5","style":"venom","ladders":[[23,38],[27,55],[33,43],[66,88]],"snakes":[[32,22],[36,6],[37,2],[49,17],[73,54],[76,59],[81,56],[93,83],[97,79]],"targetRolls":13,"aiDelayMul":0.85},{"id":86,"name":"Hard 6","style":"chaos","ladders":[[6,47],[8,53],[15,62],[35,87],[38,69],[49,68],[67,89],[75,88]],"snakes":[[43,31],[45,21],[70,51],[73,36],[76,27],[77,57],[78,33],[82,55]],"targetRolls":13,"aiDelayMul":0.85},{"id":87,"name":"Hard 7","style":"venom","ladders":[[10,33],[15,49],[23,51],[37,61]],"snakes":[[24,5],[26,14],[55,36],[57,29],[60,38],[66,45],[70,42],[89,71],[93,76]],"targetRolls":13,"aiDelayMul":0.85},{"id":88,"name":"Hard 8","style":"chaos","ladders":[[3,35],[4,20],[12,50],[18,63],[37,80],[55,75],[66,86],[70,89]],"snakes":[[40,7],[56,30],[62,42],[64,21],[69,17],[76,22],[79,67],[95,57]],"targetRolls":13,"aiDelayMul":0.85},{"id":89,"name":"Hard 9","style":"venom","ladders":[[3,38],[11,47],[13,33],[57,76]],"snakes":[[23,10],[61,25],[62,42],[73,40],[84,50],[85,55],[88,64],[91,67],[98,82]],"targetRolls":12,"aiDelayMul":0.85},{"id":90,"name":"Hard 10","style":"chaos","ladders":[[5,17],[13,58],[15,29],[36,68],[40,77],[46,78],[49,59],[61,96]],"snakes":[[23,4],[26,11],[27,6],[38,2],[39,7],[64,16],[85,66],[87,70]],"targetRolls":12,"aiDelayMul":0.85},{"id":91,"name":"Gauntlet 1","style":"chaos","ladders":[[6,46],[9,31],[15,36],[16,62],[23,48],[24,57],[38,90],[72,81]],"snakes":[[47,3],[52,18],[61,34],[69,37],[71,55],[84,74],[93,85],[95,78]],"targetRolls":13,"aiDelayMul":0.8},{"id":92,"name":"Gauntlet 2","style":"chaos","ladders":[[3,25],[4,16],[11,58],[28,47],[32,84],[50,74],[54,69],[71,88]],"snakes":[[27,2],[39,12],[40,7],[41,23],[56,46],[61,9],[68,20],[70,62]],"targetRolls":13,"aiDelayMul":0.8},{"id":93,"name":"Gauntlet 3","style":"chaos","ladders":[[13,46],[16,59],[17,72],[27,42],[40,49],[48,58],[57,69],[63,93]],"snakes":[[19,2],[62,24],[64,43],[70,39],[80,31],[81,47],[82,29],[99,61]],"targetRolls":13,"aiDelayMul":0.8},{"id":94,"name":"Gauntlet 4","style":"chaos","ladders":[[12,33],[26,66],[27,77],[28,36],[37,62],[54,76],[65,84],[70,87]],"snakes":[[32,22],[39,31],[49,9],[61,16],[78,51],[82,52],[88,41],[98,69]],"targetRolls":13,"aiDelayMul":0.8},{"id":95,"name":"Gauntlet 5","style":"chaos","ladders":[[10,39],[19,41],[23,75],[27,76],[29,59],[38,53],[49,78],[61,97]],"snakes":[[24,11],[28,6],[60,9],[65,43],[79,36],[84,68],[88,66],[89,71]],"targetRolls":12,"aiDelayMul":0.8},{"id":96,"name":"Gauntlet 6","style":"giants","ladders":[[2,35],[5,65],[9,55],[32,93],[49,96]],"snakes":[[52,19],[68,38],[71,10],[83,22],[85,53]],"targetRolls":12,"aiDelayMul":0.8},{"id":97,"name":"Gauntlet 7","style":"giants","ladders":[[3,33],[16,62],[36,92],[38,71],[49,88]],"snakes":[[48,9],[72,17],[80,12],[85,41],[93,40]],"targetRolls":12,"aiDelayMul":0.8},{"id":98,"name":"Gauntlet 8","style":"giants","ladders":[[14,50],[19,85],[32,97],[36,69],[43,91]],"snakes":[[33,2],[48,17],[63,31],[81,28],[96,65]],"targetRolls":12,"aiDelayMul":0.8},{"id":99,"name":"Gauntlet 9","style":"giants","ladders":[[8,69],[10,56],[11,70],[13,77],[23,57]],"snakes":[[59,18],[68,34],[72,20],[85,37],[91,44]],"targetRolls":11,"aiDelayMul":0.8},{"id":100,"name":"Final Board","style":"giants","ladders":[[9,48],[12,51],[20,65],[22,59],[35,68]],"snakes":[[43,10],[44,13],[55,4],[61,14],[62,7]],"targetRolls":11,"aiDelayMul":0.8}];


    /* ---------------- util & generator level ---------------- */
    function mulberry32(a) {
        a |= 0;
        return function () {
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), a | 1);
            t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    const cellXY = (n) => {
        const i = n - 1, r = Math.floor(i / 10);
        let c = i % 10;
        if (r % 2 === 1) c = 9 - c;
        return [M + c * CELL + CELL / 2, M + (9 - r) * CELL + CELL / 2];
    };

    function buildPath(from, v) {
        const target = from + v, path = [];
        for (let n = from + 1; n <= Math.min(target, 100); n++) path.push(n);
        if (target > 100) { const end = 200 - target; for (let n = 99; n >= end; n--) path.push(n); }
        return path;
    }

    // Cek "bisa diselesaikan": dari SELIAP petak, 100 harus reachable
    // (graf semua hasil dadu 1..6 + efek tangga/ular, BFS terbalik dari 100).
    function solvable(ladders, snakes) {
        const jump = new Map();
        for (const [a, b] of ladders) jump.set(a, b);
        for (const [a, b] of snakes) jump.set(a, b);
        const rev = Array.from({ length: 101 }, () => []);
        for (let n = 1; n <= 99; n++) {
            for (let d = 1; d <= 6; d++) {
                let t = n + d;
                if (t > 100) t = 200 - t;
                const f = t === 100 ? 100 : (jump.has(t) ? jump.get(t) : t);
                rev[f].push(n);
            }
        }
        const seen = new Uint8Array(101);
        seen[100] = 1;
        const q = [100];
        while (q.length) { const f = q.pop(); for (const n of rev[f]) if (!seen[n]) { seen[n] = 1; q.push(n); } }
        for (let n = 1; n <= 99; n++) if (!seen[n]) return false;
        return true;
    }

    // Generator map acak dari seed; endpoint unik (tanpa chain), tanpa 6 kepala
    // ular beruntun (selalu ada jalan lolos), lalu divalidasi solvable().
    function genBoard(seed, styleKey) {
        const cfg = STYLES[styleKey] || STYLES.classic;
        for (let attempt = 0; attempt < 60; attempt++) {
            const rnd = mulberry32((seed + attempt * 7919) >>> 0);
            const used = new Set([1, 100]);
            const ladders = [], snakes = [];
            let ok = true;
            const place = (count, isLadder) => {
                for (let i = 0; i < count && ok; i++) {
                    let placed = false;
                    for (let t = 0; t < 160 && !placed; t++) {
                        const len = cfg.mn + Math.floor(rnd() * (cfg.mx - cfg.mn + 1));
                        let a, b;
                        if (isLadder) { a = 2 + Math.floor(rnd() * 87); b = a + len; if (b > 98) continue; }
                        else { b = 2 + Math.floor(rnd() * 87); a = b + len; if (a > 99) continue; }
                        if (used.has(a) || used.has(b)) continue;
                        used.add(a); used.add(b);
                        (isLadder ? ladders : snakes).push([a, b]);
                        placed = true;
                    }
                    if (!placed) ok = false;
                }
            };
            place(cfg.ladders, true);
            if (ok) place(cfg.snakes, false);
            if (!ok) continue;
            const heads = new Set(snakes.map((s) => s[0]));
            let run = 0, blocked = false;
            for (let n = 2; n <= 99; n++) { run = heads.has(n) ? run + 1 : 0; if (run >= 6) { blocked = true; break; } }
            if (blocked) continue;
            if (!solvable(ladders, snakes)) continue;
            return { ladders, snakes };
        }
        return { ladders: CLASSIC.ladders.map((a) => a.slice()), snakes: CLASSIC.snakes.map((a) => a.slice()) };
    }

    function moveDur(lm, speed) {
        let ms = T.dice + T.afterDice + lm.path.length * T.hop + T.tail;
        if (lm.jump) ms += T.preJump + T.slide;
        return Math.round(ms * speed);
    }

    /* ---------------- state lokal (non-canonical) ---------------- */
    let destroyed = false;
    let animT = [];
    let busy = false;              // animasi lokal sedang jalan
    let viewPos = [1, 1];          // posisi yang dirender (animasi), bukan state.pos
    let lastAnimId = null;
    let curGameId = -1;
    let helpOpen = false, cheatOpen = false, winDismissed = false;
    let paused = false, pausedAt = 0, pausedTotal = 0;
    let flowTimer = null, aiTimer = null;
    let bestCountedGame = 0;
    let campaign = loadCampaign();
    let currentLevelNum = Math.max(1, campaign.unlocked | 0);
    let best = getLevelBest(currentLevelNum); // best rolls for current level
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("snakesAndLaddersHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("snakesAndLaddersHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* Jam game: berhenti saat pause. Semua timer memakai jam ini agar tidak loncat saat resume. */
    const gameNow = () => (pausedAt || Date.now()) - pausedTotal;
    const timers = new Set();

    function armTimer(rec) {
        if (rec.dead) return;
        const wait = Math.max(0, rec.due - gameNow());
        rec.id = setTimeout(() => {
            rec.id = null;
            if (rec.dead || !timers.has(rec)) return;
            if (paused) return;                              // ditunda sampai resume
            if (rec.due - gameNow() > 1) { armTimer(rec); return; }
            timers.delete(rec);
            if (!destroyed) rec.fn();
        }, wait);
    }
    function cancelTimer(rec) {
        if (!rec) return;
        rec.dead = true;
        if (rec.id) clearTimeout(rec.id);
        timers.delete(rec);
    }
    const later = (fn, ms) => {
        const rec = { fn, due: gameNow() + Math.max(0, ms), id: null, dead: false };
        timers.add(rec);
        if (!paused) armTimer(rec);
        return rec;
    };
    const alater = (fn, ms) => { const rec = later(fn, ms); animT.push(rec); return rec; };
    const clearFlow = () => {
        cancelTimer(flowTimer); flowTimer = null;
        cancelTimer(aiTimer); aiTimer = null;
    };
    function resetClock() {
        paused = false; pausedAt = 0; pausedTotal = 0;
    }
    function setPaused(on) {
        if (paused === on) return;
        if (on) {
            pausedAt = Date.now();
            paused = true;
            timers.forEach((rec) => { if (rec.id) { clearTimeout(rec.id); rec.id = null; } });
        } else {
            pausedTotal += Date.now() - pausedAt;
            pausedAt = 0;
            paused = false;
            timers.forEach((rec) => { if (!rec.id && !rec.dead) armTimer(rec); });
        }
        render();
    }

    /* ---------------- shell (UI kit) ---------------- */
    const styleOptions = Object.keys(STYLES).map((key) =>
        `<option value="${key}">${STYLES[key].label}</option>`).join("");

    const ui = createGameShell(root, {
      prefix: "snl",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip snl-chip"><i class="snl-dot" data-dot></i><b data-status>Ready</b></span>' },
        { raw: '<span class="gui-chip snl-chip">Level <b data-levelnum>1</b><span data-levelkind style="opacity:.75"></span></span>' },
        { raw: '<span class="gui-chip snl-chip">Target <b data-target>0</b></span>' },
        { raw: '<span class="gui-chip snl-chip"><i class="snl-dot" style="background:' + COLORS[0] + '"></i><span data-n0>You</span>&nbsp;<b data-p0>1</b></span>' },
        { raw: '<span class="gui-chip snl-chip"><i class="snl-dot" style="background:' + COLORS[1] + '"></i><span data-n1>Bot</span>&nbsp;<b data-p1>1</b></span>' },
        { raw: '<span class="gui-chip snl-chip">Rolls <b data-rolls>0</b></span>' },
        { raw: '<span class="gui-chip snl-chip" data-hud="first">First <b data-first>Ready</b></span>' },
        { raw: '<span class="gui-chip snl-chip warn" data-bestchip hidden>Best <b data-best>0</b></span>' },
        { raw: '<span class="gui-chip snl-chip warn" data-cheatedchip hidden>Assisted</span>' },
        { raw: '<span class="gui-chip snl-chip" data-seed>Ready</span>' },
        { raw: '<span class="gui-chip snl-chip" style="display:none"><select data-style aria-label="Map style">' + styleOptions + '</select></span>' },
      ],
      controls: [
        { label: "Roll", icon: "playCircle", attrs: ' data-roll disabled aria-label="Roll die" title="Roll die (Space)"' },
        { label: "Retry", icon: "spark", attrs: ' data-newmap aria-label="Retry level" title="Retry level (N)"' },
        { label: "Chill", icon: "forward", attrs: ' data-speed aria-label="Speed" title="Toggle speed"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("svg", { class: "snl-boardsvg", viewBox: "0 0 456 456", "font-family": "inherit", role: "img", "aria-label": "Snakes and ladders board" }, board);
          mk("svg", { class: "snl-die", "data-die": "", viewBox: "0 0 64 64", role: "img", "aria-label": "Die" }, board);
          mk("p", { class: "snl-msg", "data-msg": "", "aria-live": "polite", text: "Press Start to begin." }, board);
          mk("div", { class: "snl-caption", "data-caption": "", text: "Hover a square to see what it hides." }, board);
          return {};
        },
      },
      overlays: {
        intro: {
          title: "Snakes and Ladders",
          note: "Space/Enter to roll",
          body: '<p>Race across <b>100 handcrafted campaign boards</b>, then endless generated boards from level 101+.</p><ul><li>Roll the die, hop forward — <b>ladders</b> climb up, <b>snakes</b> slide down.</li><li>Land <b>exactly</b> on 100 to win; an overshoot bounces you back.</li><li>Beat the target roll count for a clean clear. First move is a coin toss' + (online ? ', and player colors are randomized too' : '') + '.</li></ul><p data-waitstart hidden>Waiting for the host to start…</p>',
          actions: [
            { label: "Start level", variant: "primary", attrs: ' data-start' },
            { label: "How to play", attrs: ' data-help' },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", paragraphs: ["Be the first to land <b>exactly</b> on square 100. Overshooting bounces you back (98 + 5 → 97)."] },
            { title: "Turns", paragraphs: ["A coin toss picks who starts, then turns alternate. Roll 1–6 and your token hops cell by cell. Landing on a ladder's base climbs it instantly; landing on a snake's head slides you down."] },
            { title: "Campaign", paragraphs: ["Play through <b>100 handcrafted boards</b> with rising challenge and target roll counts. Clear level 100 to unlock <b>endless mode</b> (101+), where boards are deterministically generated and stay solvable. Use <b>Retry</b> to replay the current level."] },
            { title: "Desktop controls", items: [
              '<span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> — roll (or click the board / the die)',
              '<span class="gui-kbd">R</span> restart · <span class="gui-kbd">N</span> retry level · <span class="gui-kbd">H</span> help',
              '<span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">Esc</span> close',
              "<b>Mouse hover</b> — inspect a square's secret",
            ] },
            { title: "Mobile", paragraphs: ["Tap the <b>Roll</b> button in the HUD, or tap the board itself. The other HUD buttons open help, cheats, pause, restart and exit."] },
            { title: "Cheats", paragraphs: ["Offline practice only (hidden in online rooms). Any cheat tags the run as <i>assisted</i> — assisted wins don't count for your personal best."] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close",
          note: "Offline only. Using any cheat marks this run as assisted.",
          body: '<h4>Next roll — <span data-nextlabel>random</span></h4><div class="snl-cheatgrid">' + [1, 2, 3, 4, 5, 6].map((v) => '<button class="snl-btn" type="button" data-cheat-op="next" data-val="' + v + '">' + v + '</button>').join("") + '</div><button class="snl-btn" type="button" data-cheat-op="clear">Back to random</button><h4>Defense</h4><label class="snl-check"><input type="checkbox" data-shield> Snake shield (you ignore snakes)</label><h4>Teleport (1–99)</h4><div class="snl-row"><input type="number" min="1" max="99" value="50" data-tp aria-label="Teleport target"><button class="snl-btn" type="button" data-cheat-op="tp" data-tpgo>Go</button></div><h4>Shortcuts</h4><div class="snl-row"><button class="snl-btn" type="button" data-cheat-op="skip" data-skip>Skip bot turn</button><button class="snl-btn" type="button" data-cheat-op="win" data-cwin>Instant win</button></div><h4>Load map seed</h4><div class="snl-row"><input type="text" placeholder="e.g. 1a2b3c" data-seedinput aria-label="Map seed"><button class="snl-btn" type="button" data-cheat-op="seed">Load</button></div>',
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        win: {
          title: '<span data-el="winTitle">Game over</span>',
          body: '<p data-el="winSub"></p><p class="snl-note" data-waitrematch hidden>Waiting for the host to start a rematch…</p>',
          actions: [
            { label: "Next level", variant: "primary", attrs: ' data-nextlevel' },
            { label: "Retry level", attrs: ' data-rematch' },
            { label: "View board", attrs: ' data-viewboard' },
          ],
        },
      },
    });

    /* ---------------- referensi DOM ---------------- */
    const snlRoot = root.querySelector(".snl");
    const board = root.querySelector("[data-board]");
    const statusEl = root.querySelector("[data-status]");
    const dotEl = root.querySelector("[data-dot]");
    const msgEl = root.querySelector("[data-msg]");
    const captionEl = root.querySelector("[data-caption]");
    const boardSvg = root.querySelector(".snl-boardsvg");
    const dieSvg = root.querySelector("[data-die]");
    const rollBtns = [...root.querySelectorAll("[data-roll]")];
    const cheatBtns = [...root.querySelectorAll("[data-cheat]")];
    const styleSel = root.querySelector("[data-style]");
    const newMapBtn = root.querySelector("[data-newmap]");
    const speedBtn = root.querySelector("[data-speed]");
    const speedLabel = speedBtn.querySelector(".gui-btn-label");
    const pauseBtn = root.querySelector("[data-pause]");
    const restartBtn = root.querySelector("[data-restart]");
    const seedEl = root.querySelector("[data-seed]");
    const n0 = root.querySelector("[data-n0]"), n1 = root.querySelector("[data-n1]");
    const p0 = root.querySelector("[data-p0]"), p1 = root.querySelector("[data-p1]");
    const rollsEl = root.querySelector("[data-rolls]");
    const firstEl = root.querySelector("[data-first]");
    const bestChip = root.querySelector("[data-bestchip]"), bestEl = root.querySelector("[data-best]");
    const cheatedChip = root.querySelector("[data-cheatedchip]");
    const levelNumEl = root.querySelector("[data-levelnum]");
    const levelKindEl = root.querySelector("[data-levelkind]");
    const targetEl = root.querySelector("[data-target]");
    const introOv = root.querySelector('[data-ov="intro"]');
    const helpOv = root.querySelector('[data-ov="help"]');
    const cheatOv = root.querySelector('[data-ov="cheat"]');
    const pauseOv = root.querySelector('[data-ov="pause"]');
    const winOv = root.querySelector('[data-ov="win"]');
    const startBtn = root.querySelector("[data-start]");
    const waitStart = root.querySelector("[data-waitstart]");
    const winTitle = root.querySelector('[data-el="winTitle"]');
    const winSub = root.querySelector('[data-el="winSub"]');
    const rematchBtn = root.querySelector("[data-rematch]");
    const nextLevelBtn = root.querySelector("[data-nextlevel]");
    const waitRematch = root.querySelector("[data-waitrematch]");
    const nextLabel = root.querySelector("[data-nextlabel]");
    const shieldChk = root.querySelector("[data-shield]");
    const tpInput = root.querySelector("[data-tp]");
    const tpGo = root.querySelector("[data-tpgo]");
    const skipBtn = root.querySelector("[data-skip]");
    const winCheatBtn = root.querySelector("[data-cwin]");
    const seedInput = root.querySelector("[data-seedinput]");

    let hlRect = null;
    const tokenEls = [];

    /* ---------------- gambar papan (minimalis) ---------------- */
    function catmull(p) {
        let d = "M" + p[0][0].toFixed(1) + "," + p[0][1].toFixed(1);
        for (let i = 0; i < p.length - 1; i++) {
            const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
            const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
            const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
            d += "C" + c1x.toFixed(1) + "," + c1y.toFixed(1) + " " + c2x.toFixed(1) + "," + c2y.toFixed(1) + " " + p2[0].toFixed(1) + "," + p2[1].toFixed(1);
        }
        return d;
    }

    function ladderStr(a, b) {
        const [ax, ay] = cellXY(a), [bx, by] = cellXY(b);
        const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
        const px = -dy / L, py = dx / L, off = 5.5;
        let s = "";
        for (const sgn of [1, -1]) {
            s += `<line x1="${(ax + px * off * sgn).toFixed(1)}" y1="${(ay + py * off * sgn).toFixed(1)}" x2="${(bx + px * off * sgn).toFixed(1)}" y2="${(by + py * off * sgn).toFixed(1)}" stroke="#c98a3d" stroke-width="2.6" stroke-linecap="round" opacity="0.9"/>`;
        }
        const rungs = Math.max(3, Math.round(L / 26));
        for (let k = 1; k < rungs; k++) {
            const t = k / rungs;
            s += `<line x1="${(ax + dx * t + px * off).toFixed(1)}" y1="${(ay + dy * t + py * off).toFixed(1)}" x2="${(ax + dx * t - px * off).toFixed(1)}" y2="${(ay + dy * t - py * off).toFixed(1)}" stroke="#e0a35c" stroke-width="2.2" stroke-linecap="round" opacity="0.9"/>`;
        }
        return s;
    }

    function snakeStr(a, b, col) {
        const [hx, hy] = cellXY(a), [tx, ty] = cellXY(b);
        const dx = tx - hx, dy = ty - hy, L = Math.hypot(dx, dy) || 1;
        const px = -dy / L, py = dx / L;
        const waves = Math.max(2, Math.round(L / 90));
        const segs = 6 + waves * 2;
        const pts = [];
        for (let k = 0; k <= segs; k++) {
            const t = k / segs;
            const w = Math.sin(t * Math.PI * waves) * 10 * (0.5 + 0.5 * Math.sin(t * Math.PI));
            pts.push([hx + dx * t + px * w, hy + dy * t + py * w]);
        }
        const d = catmull(pts);
        let s = `<path d="${d}" fill="none" stroke="${col.dark}" stroke-width="7.5" stroke-linecap="round" opacity="0.9"/>`;
        s += `<path d="${d}" fill="none" stroke="${col.body}" stroke-width="4.6" stroke-linecap="round"/>`;
        s += `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" stroke-dasharray="1 8" opacity="0.7"/>`;
        const ang = (Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]) * 180) / Math.PI;
        s += `<g transform="translate(${hx},${hy}) rotate(${ang.toFixed(1)})"><ellipse rx="8" ry="6.2" fill="${col.body}" stroke="${col.dark}" stroke-width="1.8"/><circle cx="2.6" cy="-2.9" r="1.7" fill="#fff"/><circle cx="2.6" cy="2.9" r="1.7" fill="#fff"/><circle cx="3.2" cy="-2.9" r="0.85" fill="${col.dark}"/><circle cx="3.2" cy="2.9" r="0.85" fill="${col.dark}"/></g>`;
        s += `<circle cx="${tx}" cy="${ty}" r="2.6" fill="${col.body}" stroke="${col.dark}" stroke-width="1.3"/>`;
        return s;
    }

    function drawBoard() {
        const pal = PALS[state.seed % PALS.length];
        let s = `<rect x="1" y="1" width="454" height="454" rx="14" fill="#ffffff" stroke="${pal.line}" stroke-width="2"/>`;
        for (let n = 1; n <= 100; n++) {
            const i = n - 1, r = Math.floor(i / 10);
            let c = i % 10;
            if (r % 2 === 1) c = 9 - c;
            const x = M + c * CELL, y = M + (9 - r) * CELL;
            let fill = (r + c) % 2 ? pal.alt : "#ffffff";
            if (n === 1) fill = "#e9f7ef";
            if (n === 100) fill = "#fdeeee";
            s += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" fill="${fill}" stroke="${pal.line}" stroke-width="1"/>`;
            s += `<text x="${x + CELL / 2}" y="${y + 12}" font-size="9.5" text-anchor="middle" fill="${pal.num}">${n}</text>`;
        }
        s += `<text x="30" y="443" font-size="7.5" text-anchor="middle" fill="#15803d" font-weight="700" letter-spacing="1">START</text>`;
        s += `<text x="30" y="47" font-size="7.5" text-anchor="middle" fill="#b91c1c" font-weight="700" letter-spacing="1">FINISH</text>`;
        const rnd = mulberry32(state.seed ^ 0x9e3779b9);
        state.ladders.forEach(([a, b]) => { s += ladderStr(a, b); });
        state.snakes.forEach(([a, b]) => { s += snakeStr(a, b, SNAKE_COLS[Math.floor(rnd() * SNAKE_COLS.length)]); });
        s += `<rect data-hl x="0" y="0" width="${CELL}" height="${CELL}" rx="7" fill="rgba(59,130,246,.07)" stroke="#3b82f6" stroke-width="1.5" visibility="hidden" pointer-events="none"/>`;
        boardSvg.innerHTML = s;
        hlRect = boardSvg.querySelector("[data-hl]");
        tokenEls.length = 0;
        for (let pl = 0; pl < 2; pl++) {
            const g = document.createElementNS(SVGNS, "g");
            g.setAttribute("class", "snl-token");
            g.innerHTML = `<circle r="10.5" fill="${COLORS[pl]}" stroke="#ffffff" stroke-width="2.5"/><circle r="3.6" fill="#ffffff" opacity="0.9"/>`;
            boardSvg.appendChild(g);
            tokenEls.push(g);
        }
        paintTokens();
    }

    function paintTokens() {
        if (!state || tokenEls.length < 2) return;
        const same = viewPos[0] === viewPos[1];
        for (let pl = 0; pl < 2; pl++) {
            const [x, y] = cellXY(viewPos[pl]);
            const dx = same ? (pl === 0 ? -7 : 7) : 0;
            tokenEls[pl].style.transform = `translate(${x + dx}px, ${y}px)`;
        }
    }

    function snapTokens() {
        tokenEls.forEach((t) => t.classList.add("snap"));
        paintTokens();
        later(() => tokenEls.forEach((t) => t.classList.remove("snap")), 30);
    }

    function showDie(v) {
        dieSvg.innerHTML =
            `<rect x="2" y="2" width="60" height="60" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>` +
            PIPS[v].map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="4.6" fill="#0f172a"/>`).join("");
    }

    /* ---------------- helper seat / nama ---------------- */
    const localSeat = () => (online ? (room.isHost ? state.hostSeat : 1 - state.hostSeat) : 0);
    const roleName = (seat) => (online ? (seat === state.hostSeat ? "Host" : "Guest") : seat === 0 ? "You" : "Bot");
    const dispName = (seat) => (seat === localSeat() ? "You" : roleName(seat));
    const canRollNow = () => !!state && state.phase === "roll" && state.turn === localSeat() && !busy;
    const seedHex = () => (state.seed >>> 0).toString(16);

    function turnMsg() {
        const t = state.turn;
        if (!online) return t === 0 ? "Your turn — roll the die." : "Bot is thinking…";
        return roleName(t) + "'s turn.";
    }
    function defaultCaption() {
        return canRollNow() ? "Your move — click / tap the board, or press Space." : "Hover a square to see what it hides.";
    }

    /* ---------------- render ---------------- */
    function render() {
        if (!state) {
            statusEl.textContent = "Connecting…";
            dotEl.className = "snl-dot";
            rollBtns.forEach((b) => (b.disabled = true));
            introOv.hidden = false;
            startBtn.hidden = true;
            waitStart.hidden = false;
            helpOv.hidden = !helpOpen;
            cheatOv.hidden = true; pauseOv.hidden = true; winOv.hidden = true;
            return;
        }

        // Game baru (start / rematch / new map): reset tampilan & animasi
        if (state.gameId !== curGameId) {
            const firstPaint = curGameId === -1;
            curGameId = state.gameId;
            cancelAnim();
            drawBoard();
            lastAnimId = state.lastMove ? state.lastMove.id : null; // jangan animasikan riwayat
            viewPos = state.pos.slice();
            // Jangan menutup modal help saat render pertama (first-run guide).
            if (!firstPaint) { winDismissed = false; helpOpen = false; cheatOpen = false; }
            resetClock();
            snapTokens();
        }

        // Gerakan baru dari state canonical → animasikan secara lokal
        const lm = state.lastMove;
        if (lm && lm.id !== lastAnimId) {
            lastAnimId = lm.id;
            animateMove(lm);
        } else if (!busy) {
            viewPos = state.pos.slice();
        }

        snlRoot.style.setProperty("--snl-hop", Math.round(T.hop * state.speed) + "ms");
        snlRoot.style.setProperty("--snl-slide", Math.round(T.slide * state.speed) + "ms");
        paintTokens();
        if (!busy) showDie(state.die);

        // HUD
        const mine = localSeat();
        n0.textContent = dispName(0); n1.textContent = dispName(1);
        p0.textContent = viewPos[0]; p1.textContent = viewPos[1];
        rollsEl.textContent = state.rolls[0] + state.rolls[1];
        firstEl.textContent = dispName(state.first);
        best = getLevelBest(state.levelNum || currentLevelNum);
        bestChip.hidden = !best; bestEl.textContent = best;
        cheatedChip.hidden = !state.cheated;
        msgEl.textContent = state.msg;
        if (levelNumEl) levelNumEl.textContent = String(state.levelNum || 1);
        if (levelKindEl) levelKindEl.textContent = state.endless ? "/∞" : "/" + LEVEL_TOTAL;
        if (targetEl) targetEl.textContent = String(state.targetRolls || 0);
        seedEl.textContent = (state.endless ? "Endless" : "Campaign") + " · " + (state.levelName || "") + " · " + STYLES[state.style].label;

        let sTxt;
        if (state.phase === "idle") sTxt = "Ready";
        else if (state.phase === "over") sTxt = "Finished";
        else if (state.phase === "anim" || busy) sTxt = "Moving…";
        else sTxt = state.turn === mine ? "Your turn" : dispName(state.turn) + "'s turn";
        statusEl.textContent = paused ? "Paused" : sTxt;
        dotEl.className = "snl-dot" + (canRollNow() && !paused ? " on" : "");
        snlRoot.classList.toggle("is-paused", paused);

        // Kontrol
        const hostOnly = online && !room.isHost;
        rollBtns.forEach((b) => (b.disabled = !canRollNow() || paused || helpOpen || cheatOpen));
        boardSvg.style.cursor = canRollNow() && !paused ? "pointer" : "default";
        styleSel.value = state.style;
        styleSel.disabled = hostOnly || paused;
        newMapBtn.disabled = hostOnly || paused;
        speedBtn.disabled = hostOnly || state.phase === "anim" || paused;
        speedLabel.textContent = state.speed === 1 ? "Chill" : "Fast";
        cheatBtns.forEach((b) => (b.style.display = online ? "none" : ""));
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause", disabled: online });
        if (restartBtn) restartBtn.disabled = hostOnly;

        // Overlay — saling menekan: help → cheats → pause → result
        introOv.hidden = state.phase !== "idle" || helpOpen || cheatOpen || paused;
        startBtn.hidden = hostOnly;
        waitStart.hidden = !hostOnly;
        helpOv.hidden = !helpOpen;
        cheatOv.hidden = !cheatOpen || online;
        pauseOv.hidden = !paused || helpOpen || cheatOpen;
        const showWin = state.phase === "over" && !winDismissed && !busy && !helpOpen && !cheatOpen && !paused;
        winOv.hidden = !showWin;
        if (showWin) {
            const w = state.winner;
            const iWon = w === mine;
            winTitle.textContent = iWon ? "You win!" : dispName(w) + " wins";
            winTitle.className = iWon ? "snl-win" : "snl-lose";
            const lvlLabel = "Level " + (state.levelNum || 1) + (state.endless ? " (Endless)" : "/" + LEVEL_TOTAL);
            let sub = `${lvlLabel} · ${state.rolls[w]} rolls · Target ${state.targetRolls || 0} · ${STYLES[state.style].label}`;
            if (iWon && !state.cheated && state.rolls[w] <= (state.targetRolls || 999)) sub += " · Target met!";
            if (state.cheated) sub += " · assisted run";
            else if (iWon && getLevelBest(state.levelNum || 1)) sub += ` · best: ${getLevelBest(state.levelNum || 1)} rolls`;
            if (iWon) sub = `Nice race, ${playerName}! ` + sub;
            winSub.textContent = sub;
            rematchBtn.hidden = hostOnly;
            if (nextLevelBtn) nextLevelBtn.hidden = hostOnly || !iWon;
            waitRematch.hidden = !hostOnly;
        }

        // Personal best + campaign unlock (menang sendiri, tanpa cheat)
        if (state.phase === "over" && state.winner === mine && !state.cheated && bestCountedGame !== state.gameId) {
            bestCountedGame = state.gameId;
            const r = state.rolls[state.winner];
            setLevelBest(state.levelNum || 1, r);
            best = getLevelBest(state.levelNum || 1);
            unlockLevel((state.levelNum || 1) + 1);
            bestChip.hidden = !best; bestEl.textContent = best;
        }

        // Panel cheat dinamis
        if (!online) {
            nextLabel.textContent = state.nextRoll ? "forced " + state.nextRoll : "random";
            shieldChk.checked = state.shield;
            tpGo.disabled = state.phase !== "roll";
            skipBtn.disabled = !(state.phase === "roll" && state.turn === 1);
            winCheatBtn.disabled = state.phase === "anim" || state.phase === "over";
        }

        if (!hlRect || hlRect.getAttribute("visibility") === "hidden") captionEl.textContent = defaultCaption();
    }

    /* ---------------- animasi lokal (host & guest sama) ---------------- */
    function cancelAnim() {
        animT.forEach(cancelTimer);
        animT = [];
        busy = false;
        dieSvg.classList.remove("rolling");
        tokenEls.forEach((t) => t.classList.remove("slide"));
    }

    function animateMove(lm) {
        cancelAnim();
        busy = true;
        const sp = state.speed;
        const tok = tokenEls[lm.pl];
        dieSvg.classList.add("rolling");
        let ticks = 0;
        const total = Math.max(4, Math.round(T.dice / T.diceTick));
        const tick = () => {
            ticks++;
            showDie(1 + Math.floor(Math.random() * 6));
            if (ticks < total) alater(tick, T.diceTick * sp);
            else {
                dieSvg.classList.remove("rolling");
                showDie(lm.die);
                alater(hopStart, T.afterDice * sp);
            }
        };
        const hopStart = () => {
            let i = 0;
            const step = () => {
                viewPos[lm.pl] = lm.path[i]; i++;
                paintTokens();
                if (i < lm.path.length) alater(step, T.hop * sp);
                else alater(afterHop, T.hop * sp);
            };
            step();
        };
        const afterHop = () => {
            if (lm.jump) {
                alater(() => {
                    tok.classList.add("slide");
                    viewPos[lm.pl] = lm.jump.to;
                    paintTokens();
                    alater(() => { tok.classList.remove("slide"); finishAnim(); }, T.slide * sp);
                }, T.preJump * sp);
            } else alater(finishAnim, T.tail * sp);
        };
        tick();
    }

    function finishAnim() {
        busy = false;
        if (state) viewPos = state.pos.slice();
        paintTokens();
        render();
    }

    /* ---------------- alur permainan (canonical, host-driven) ---------------- */
    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
        if (!online) maybeAI();
    }

    function newGame({ levelNum = currentLevelNum, autostart = true } = {}) {
        clearFlow();
        cancelAnim();
        timers.forEach(cancelTimer);
        timers.clear();
        resetClock();
        const lvl = getLevelDef(levelNum);
        currentLevelNum = lvl.id;
        best = getLevelBest(currentLevelNum);
        const first = Math.random() < 0.5 ? 0 : 1;                    // siapa jalan dulu: acak
        const hostSeat = online ? (Math.random() < 0.5 ? 0 : 1) : 0;  // warna/seat multiplayer: acak
        const speed = state ? state.speed : 1;
        const gid = state ? state.gameId + 1 : 1;
        state = {
            v: 3, gameId: gid, seed: (lvl.seed || ((lvl.id * 1103515245 + 12345) >>> 0)),
            style: lvl.style,
            ladders: lvl.ladders.map((p) => p.slice()),
            snakes: lvl.snakes.map((p) => p.slice()),
            pos: [1, 1], rolls: [0, 0], die: 6,
            turn: first, first, hostSeat,
            phase: autostart ? "roll" : "idle",
            winner: null, msg: "", speed,
            lastMove: null, seq: 0,
            shield: false, nextRoll: null, cheated: false,
            levelNum: lvl.id,
            levelName: lvl.name,
            targetRolls: lvl.targetRolls,
            aiDelayMul: lvl.aiDelayMul,
            endless: !!lvl.endless,
        };
        state.msg = autostart
            ? "Level " + lvl.id + (lvl.endless ? " (Endless)" : "") + ": " + lvl.name + ". " + roleName(first) + " goes first" + (online ? " — you play " + COLOR_NAMES[localSeat()] + "." : ".")
            : "Level " + lvl.id + (lvl.endless ? " (Endless)" : "") + ": " + lvl.name + ". Target " + lvl.targetRolls + " rolls. Press Start.";
        publish();
    }

    function doRoll(seat) {
        if (!state || state.phase !== "roll" || state.turn !== seat) return;
        const forced = !online && seat === 0 && state.nextRoll ? state.nextRoll : null;
        const v = forced || 1 + Math.floor(Math.random() * 6);
        if (forced) state.nextRoll = null;

        const from = state.pos[seat];
        const path = buildPath(from, v);
        const landing = path[path.length - 1];
        const bounced = from + v > 100;
        let jump = null, shielded = false;
        if (landing !== 100) {
            const lad = state.ladders.find((l) => l[0] === landing);
            const sn = state.snakes.find((s) => s[0] === landing);
            if (lad) jump = { type: "ladder", to: lad[1] };
            else if (sn) {
                if (!online && seat === 0 && state.shield) shielded = true;
                else jump = { type: "snake", to: sn[1] };
            }
        }
        const final = jump ? jump.to : landing;
        state.pos[seat] = final;
        state.rolls[seat]++;
        state.die = v;
        state.seq++;
        state.lastMove = { id: state.seq, pl: seat, die: v, path, jump, bounced };

        let m = roleName(seat) + " rolled " + v + ".";
        if (bounced) m += " Overshot — bounced back to " + landing + ".";
        if (jump) m += jump.type === "ladder" ? " Ladder! Up to " + jump.to + "." : " Snake! Down to " + jump.to + ".";
        if (shielded) m += " Snake shield blocked the bite.";
        state.msg = m;
        if (final === 100) state.winner = seat;
        state.turn = 1 - seat;
        state.phase = "anim";
        publish();

        // Host membuka giliran berikutnya setelah durasi animasi selesai
        const id = state.seq, dur = moveDur(state.lastMove, state.speed);
        flowTimer = later(() => {
            flowTimer = null;
            if (!state || state.phase !== "anim" || !state.lastMove || state.lastMove.id !== id) return;
            if (state.winner !== null) {
                state.phase = "over";
                state.msg = roleName(state.winner) + " wins in " + state.rolls[state.winner] + " rolls!";
            } else {
                state.phase = "roll";
                state.msg = turnMsg();
            }
            publish();
        }, dur + 140);
    }

    function maybeAI() {
        if (online || destroyed || !state) return;
        if (aiTimer) { cancelTimer(aiTimer); aiTimer = null; }
        if (state.phase === "roll" && state.turn === 1) {
            aiTimer = later(() => {
                aiTimer = null;
                if (state && state.phase === "roll" && state.turn === 1) doRoll(1);
            }, T.aiThink * state.speed);
        }
    }

    /* ---------------- cheat (offline saja) ---------------- */
    function applyCheat(a) {
        if (online || !state) return;
        const op = a.op;
        if (op === "next") {
            state.nextRoll = Math.max(1, Math.min(6, a.val | 0));
            state.cheated = true; publish();
        } else if (op === "clear") {
            state.nextRoll = null; publish();
        } else if (op === "shield") {
            state.shield = !!a.val;
            if (state.shield) state.cheated = true;
            publish();
        } else if (op === "tp") {
            if (state.phase !== "roll") return;
            const v = Math.max(1, Math.min(99, a.val | 0));
            state.pos[0] = v; state.cheated = true;
            state.msg = "Teleported to " + v + ".";
            publish();
        } else if (op === "skip") {
            if (state.phase !== "roll" || state.turn !== 1) return;
            state.turn = 0; state.cheated = true;
            state.msg = "Bot turn skipped — roll again.";
            publish();
        } else if (op === "win") {
            if (state.phase === "anim" || state.phase === "over") return;
            state.pos[0] = 100; state.winner = 0; state.phase = "over"; state.cheated = true;
            state.msg = "You win! (assisted)";
            publish();
        } else if (op === "seed") {
            const raw = String(a.val || "").trim();
            const n = /^[0-9a-f]+$/i.test(raw) ? parseInt(raw, 16) : parseInt(raw, 10);
            if (!Number.isFinite(n)) return;
            // Debug: load a seeded board as an endless-style run (keeps campaign level number).
            clearFlow();
            cancelAnim();
            timers.forEach(cancelTimer);
            timers.clear();
            resetClock();
            const sd = n >>> 0;
            const st = state ? state.style : "classic";
            const board = genBoard(sd, st);
            const first = Math.random() < 0.5 ? 0 : 1;
            const gid = state ? state.gameId + 1 : 1;
            state = {
                v: 3, gameId: gid, seed: sd, style: st,
                ladders: board.ladders, snakes: board.snakes,
                pos: [1, 1], rolls: [0, 0], die: 6,
                turn: first, first, hostSeat: 0,
                phase: "roll", winner: null, speed: state ? state.speed : 1,
                lastMove: null, seq: 0,
                shield: false, nextRoll: null, cheated: true,
                levelNum: state ? (state.levelNum || currentLevelNum) : currentLevelNum,
                levelName: "Seed " + sd.toString(16),
                targetRolls: levelTargetRolls(state ? (state.levelNum || currentLevelNum) : currentLevelNum),
                aiDelayMul: 1,
                endless: true,
            };
            state.msg = "Debug seed loaded (" + sd.toString(16) + "). " + roleName(first) + " goes first.";
            publish();
        }
    }

    /* ---------------- aksi (template pattern) ---------------- */
    function applyAction(action, actor) {
        if (!state || !action || typeof action.type !== "string") return;
        if (online && actor !== 0 && ["start", "map", "speed", "next"].includes(action.type)) return; // host-only
        if (action.type === "cheat" && online) return;
        const seat = online ? (actor === 0 ? state.hostSeat : 1 - state.hostSeat) : actor;
        switch (action.type) {
            case "start":
                if (state.phase !== "idle" && state.phase !== "over") return;
                newGame({ levelNum: state.levelNum || currentLevelNum, autostart: true });
                break;
            case "next": {
                const next = Math.max(1, (state.levelNum || currentLevelNum) + 1);
                // Allow advancing only if unlocked (or just finished this level)
                const maxAllowed = Math.max(campaign.unlocked, (state.winner === localSeat() ? next : campaign.unlocked));
                newGame({ levelNum: Math.min(next, maxAllowed), autostart: true });
                break;
            }
            case "map":
                // Retry/restart current level (keeps campaign deterministic board).
                newGame({ levelNum: (action.levelNum | 0) || state.levelNum || currentLevelNum, autostart: true });
                break;
            case "speed":
                if (state.phase === "anim") return;
                state.speed = state.speed === 1 ? 0.55 : 1;
                publish();
                break;
            case "roll":
                if (state.phase !== "roll" || seat !== state.turn) return;
                doRoll(seat);
                break;
            case "cheat":
                applyCheat(action);
                break;
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, playerIndex);
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }
    function toggleCheats(on) {
        if (online) return;
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) helpOpen = false;
        render();
    }
    function restartGame() {
        if (online && !room.isHost) return;
        helpOpen = false; cheatOpen = false;
        if (paused) { pausedTotal += Date.now() - pausedAt; pausedAt = 0; paused = false; }
        newGame({ levelNum: state ? (state.levelNum || currentLevelNum) : currentLevelNum, autostart: true });
    }

    function tryRoll() {
        if (!canRollNow() || helpOpen || cheatOpen || paused) return;
        submitAction({ type: "roll" });
    }

    /* ---------------- input: mouse / touch / keyboard ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-exit]")) return onExit();
        if (t.closest("[data-roll]")) return tryRoll();
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { if (!online) setPaused(!paused); return; }
        if (t.closest("[data-resume]")) { if (paused) setPaused(false); return; }
        if (t.closest("[data-restart]")) return restartGame();
        if (t.closest("[data-start]") || t.closest("[data-rematch]")) return submitAction({ type: "start" });
        if (t.closest("[data-nextlevel]")) return submitAction({ type: "next" });
        if (t.closest("[data-newmap]")) {
            if (!paused && (!online || room.isHost)) submitAction({ type: "map", levelNum: state ? state.levelNum : currentLevelNum });
            return;
        }
        if (t.closest("[data-speed]")) {
            if (!paused && !busy && (!online || room.isHost)) submitAction({ type: "speed" });
            return;
        }
        if (t.closest("[data-viewboard]")) { winDismissed = true; render(); return; }
        if (t.closest("[data-close]")) { toggleCheats(false); return; }
        const opEl = t.closest("[data-cheat-op]");
        if (opEl) {
            const op = opEl.dataset.cheatOp;
            if (op === "next") submitAction({ type: "cheat", op, val: +opEl.dataset.val });
            else if (op === "tp") submitAction({ type: "cheat", op, val: parseInt(tpInput.value, 10) || 1 });
            else if (op === "seed") submitAction({ type: "cheat", op, val: seedInput.value });
            else submitAction({ type: "cheat", op });
            return;
        }
        // Klik papan atau dadu = roll (mouse & tap)
        if (t.closest(".snl-boardsvg") || t.closest(".snl-die")) tryRoll();
    }

    function handleChange(event) {
        if (event.target === styleSel) {
            // Style selector is hidden in campaign mode; ignore.
            return;
        } else if (event.target === shieldChk) submitAction({ type: "cheat", op: "shield", val: shieldChk.checked });
    }

    function handlePointerMove(event) {
        if (!state || !hlRect) return;
        const svgEl = event.target.closest ? event.target.closest(".snl-boardsvg") : null;
        if (!svgEl) { hideHl(); return; }
        const r = svgEl.getBoundingClientRect();
        // SVG memakai preserveAspectRatio: petak 456x456 berada di tengah kotak (letterbox).
        const side = Math.min(r.width, r.height);
        if (!side) return;
        const scale = side / 456;
        const ox = r.left + (r.width - side) / 2;
        const oy = r.top + (r.height - side) / 2;
        const x = (event.clientX - ox) / scale;
        const y = (event.clientY - oy) / scale;
        const c = Math.floor((x - M) / CELL), rr = Math.floor((y - M) / CELL);
        if (c < 0 || c > 9 || rr < 0 || rr > 9) { hideHl(); return; }
        const row = 9 - rr;
        const col = row % 2 === 1 ? 9 - c : c;
        const n = row * 10 + col + 1;
        hlRect.setAttribute("x", M + c * CELL);
        hlRect.setAttribute("y", M + rr * CELL);
        hlRect.setAttribute("visibility", "visible");
        const lad = state.ladders.find((l) => l[0] === n);
        const sn = state.snakes.find((s) => s[0] === n);
        let info = "Square " + n;
        if (n === 1) info += " — start";
        else if (n === 100) info += " — finish (land exactly)";
        else if (lad) info += " — ladder up to " + lad[1];
        else if (sn) info += " — snake down to " + sn[1];
        captionEl.textContent = info;
    }

    function hideHl() {
        if (hlRect) hlRect.setAttribute("visibility", "hidden");
        if (state) captionEl.textContent = defaultCaption();
    }

    function handleKey(e) {
        if (destroyed || !state) return;
        const t = e.target;
        if (t && ((t.closest && t.closest("input,select,textarea")) || t.isContentEditable)) return;
        const k = e.code;
        // Prioritas: help → cheats → pause/Escape → aksi game.
        if (k === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (k === "KeyC") { if (!helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (k === "KeyR") { restartGame(); e.preventDefault(); return; }
        if (k === "KeyP" || k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (k === "Escape" && !winOv.hidden) { winDismissed = true; render(); }
            else if (!online) setPaused(!paused);
            e.preventDefault();
            return;
        }
        if (k === "KeyN") {
            if (!helpOpen && !cheatOpen && !paused && (!online || room.isHost)) {
                submitAction({ type: "map", levelNum: state ? (state.levelNum || currentLevelNum) : currentLevelNum });
            }
            e.preventDefault();
            return;
        }
        if (k === "Space" || k === "Enter") {
            if (e.repeat) { e.preventDefault(); return; }
            if (helpOpen) { toggleHelp(false); e.preventDefault(); return; }
            if (cheatOpen) { toggleCheats(false); e.preventDefault(); return; }
            if (paused) { setPaused(false); e.preventDefault(); return; }
            if (state.phase === "idle" || (state.phase === "over" && !winOv.hidden)) {
                if (!online || room.isHost) submitAction({ type: "start" });
                e.preventDefault();
                return;
            }
            if (k === "Space") { tryRoll(); e.preventDefault(); }
        }
    }

    /* ---------------- lifecycle ---------------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    root.addEventListener("pointermove", handlePointerMove);
    root.addEventListener("pointerleave", hideHl);
    document.addEventListener("keydown", handleKey);
    showDie(6);

    const subs = [];
    const keep = (u) => { if (typeof u === "function") subs.push(u); };

    if (online) {
        keep(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            newGame({ autostart: false }); // host pemilik state canonical
            keep(room.onAction((action) => applyAction(action, 1)));
        } else {
            render(); // "Connecting…" sampai state pertama tiba
            keep(room.onState((nextState) => { state = nextState; render(); }));
        }
    } else {
        newGame({ autostart: false }); // mode AI lokal, tanpa room/database
    }

    return {
        destroy() {
            destroyed = true;
            clearFlow();
            cancelAnim();
            timers.forEach(cancelTimer);
            timers.clear();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            root.removeEventListener("pointermove", handlePointerMove);
            root.removeEventListener("pointerleave", hideHl);
            document.removeEventListener("keydown", handleKey);
            subs.forEach((u) => { try { u(); } catch { } });
            styleEl.remove();
            root.replaceChildren();
        },
    };
}


