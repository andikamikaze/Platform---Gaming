/* ==== GAME: minesweeper.js ==== */
import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- minesweeper (.msw-) ---- */
.msw{--msw-bg:#0b1020;--msw-panel:#111a30;--msw-ink:#e2e8f0;--msw-mut:#94a3b8;--msw-line:#334155;--msw-acc:#6366f1;--msw-ok:#22c55e;--msw-warn:#f59e0b;--msw-danger:#ef4444}
.msw :where(svg,canvas,img){max-width:100%}
.msw-board{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-height:320px;padding:58px 10px 10px;border:1px solid var(--msw-line);border-radius:14px;background:var(--msw-bg);overflow:hidden}
.msw [data-board] .gui-board-top{z-index:3}
.msw [data-board] .gui-ov{z-index:4}
.msw-board:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.msw-svg{display:block;width:min(100%,720px);height:auto;max-height:100%;aspect-ratio:var(--msw-ratio,1);touch-action:manipulation;user-select:none}
.msw-cell{cursor:pointer}
.msw-hid{fill:#1e293b;stroke:#334155;stroke-width:1}
.msw-hid:hover{fill:#26354d}
.msw-open{fill:#0f172a;stroke:#1e293b;stroke-width:1;cursor:default}
.msw-dead{fill:#7f1d1d;stroke:#ef4444;stroke-width:1.5}
.msw-cur{fill:none;stroke:#f59e0b;stroke-width:2.2;pointer-events:none}
.msw-xray{fill:rgba(239,68,68,.18);stroke:rgba(239,68,68,.45);stroke-width:1;pointer-events:none}
.msw-num{pointer-events:none;user-select:none}
.msw-chip[data-state="ready"]{color:var(--msw-mut)}
.msw-chip[data-state="play"]{color:#93c5fd}
.msw-chip[data-state="paused"]{color:var(--msw-warn)}
.msw-chip[data-state="over"]{color:#fca5a5}
.msw-chip[data-outcome="win"]{color:#86efac}
.msw [data-act="flag"].on{background:rgba(245,158,11,.18);border-color:rgba(245,158,11,.55);color:#fcd34d}
.msw.game-fill > .msw-board{flex:1 1 auto;min-height:320px;aspect-ratio:auto}
.msw.game-fill > .msw-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
`;


/* =============================================================
MINESWEEPER - MGP puzzle module (ESM layout redesign)
Classic minesweeper: safe first click (3x3 mine-free zone),
flood reveal (BFS), flags, wrong-flag highlighting, timer and
three difficulty boards. Pure inline SVG, no canvas, no emoji.
============================================================= */
export const META = {
    id: "minesweeper",
    name: "Minesweeper",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Reveal every safe cell, flag the mines, never click the wrong one.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 19v-7M18 39v7M8 29H1M28 29h6M25 22l5-5M11 22l-5-5M25 36l5 5M11 36l-5 5" stroke-width="2.5"/><circle cx="18" cy="29" r="8" fill="currentColor" stroke="none"/><circle cx="15.2" cy="26.2" r="1.7" fill="#ffffff" stroke="none" opacity=".8"/><path d="M40 13v24"/><path d="M40 13l8 3.5-8 3.5z" fill="currentColor" stroke="none"/><path d="M36 37h8"/></svg>',
    bg: ["#fee2e2", "#fecaca"],
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"minesweeper"), GAME_CSS);
    const { onExit = () => { } , category = META.category} = context;

    /* ---------- scoped styles + shell ---------- */  const kitUI = createGameShell(root, {
    prefix: "msw",
    boardClass: "msw-board",
    category: context.category || META.category,
    hud: { keys: { time: "time" }, },
    info: [
    { raw: "<span class=\"msw-chip gui-chip\">LEVEL <b data-hud=\"level\">1/100</b></span>" },
    { raw: "<span class=\"msw-chip gui-chip\">BOARD <b data-hud=\"diff\">9x9</b></span>" },
    { raw: "<span class=\"msw-chip gui-chip\">MINES <b data-hud=\"mines\">10</b></span>" },
    { raw: "<span class=\"msw-chip gui-chip\">CLEARED <b data-hud=\"score\">0</b></span>" },
    { raw: "<span class=\"msw-chip gui-chip\" data-hud=\"status\" data-state=\"ready\">READY</span>" }
    ],
    controls: [
    { label: "Flag: off", attrs: "type=\"button\" data-act=\"flag\"" },
    { label: "Prev level", attrs: "type=\"button\" data-act=\"prev-level\"" },
    { label: "Next level", attrs: "type=\"button\" data-act=\"next-level\"" }
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        board.insertAdjacentHTML("beforeend", "<svg class=\"msw-svg\" viewBox=\"0 0 270 270\" preserveAspectRatio=\"xMidYMid meet\" role=\"img\" aria-label=\"Minesweeper board\">\r\n      <g class=\"msw-cells\"></g>\r\n      <rect class=\"msw-cur\" x=\"1\" y=\"1\" width=\"28\" height=\"28\" rx=\"4\" visibility=\"hidden\"></rect>\r\n    </svg>");
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
      { title: "Desktop", items: ["<span class=\"gui-kbd\">Left click</span> — reveal · <span class=\"gui-kbd\">Right click</span> — flag","<span class=\"gui-kbd\">Arrows</span> — move cursor · <span class=\"gui-kbd\">Space</span> — reveal","<span class=\"gui-kbd\">F</span> — flag · <span class=\"gui-kbd\">R</span> — restart","<span class=\"gui-kbd\">H</span> help · <span class=\"gui-kbd\">C</span> cheats · <span class=\"gui-kbd\">P</span> pause"], paragraphs: [] },
      { title: "Mobile", items: ["Tap a cell to reveal; tap the Flag button first to place flags.","Use the HUD icon buttons for help, cheats, pause and restart."], paragraphs: [] },
      { title: "Rules", items: ["A number shows how many of the 8 neighbors are mines.","An empty cell opens its whole safe neighborhood automatically.","Your first reveal is always safe, with a mine-free 3x3 zone.","Flags are guesses; wrong flags are crossed out in red when you lose.","Reveal all safe cells to win the board."], paragraphs: [] }
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        cardActions: [
      { key: "cheat", value: "xray", label: "Show mines: Off" },
      { key: "cheat", value: "freeze", label: "Freeze timer: Off" },
      { key: "cheat", value: "flagall", label: "Flag every mine" },
      { key: "cheat", value: "reveal", label: "Reveal every safe cell" }
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    start: {
      title: "Minesweeper",
      body: "<p>Clear 100 handcrafted campaign levels, then continue into endless generated boards from level 101+. Reveal every safe cell, flag mines, and keep your first click safe.</p>",
      note: "Press H for the full guide",
      primary: "Start campaign",
      primaryAction: "start",
    },
    over: {
      title: "<span data-ov=\"title\">Game over</span>",
      body: "<p data-ov=\"reason\">...</p>",
      note: "R to restart",
      primary: "Next level",
      primaryAction: "next-level",
    }
    },
  });

  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
  root.querySelectorAll("[data-ui-action]").forEach((b) => {
    const a = b.dataset.uiAction;
    b.dataset.act = a;
    if (a === "pause") { b.dataset.pauseBtn = ""; b.dataset.pauseBtn2 = ""; }
    if (a === "restart") { b.dataset.restartBtn = ""; b.dataset.restartHud = ""; }
    if (a === "cheats") b.dataset.cheatOpen = "";
  });
  (() => {
    const pb = root.querySelector('[data-ui-action="pause"]');
    if (pb && !root.querySelector('[data-pause-icon]')) {
      const w = document.createElement("span"); w.setAttribute("data-pause-icon", "");
      const svgEl = pb.querySelector("svg"); if (svgEl) w.appendChild(svgEl);
      pb.prepend(w);
    }
  })();
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("msw-btn-label"));


    /* ---------- helpers ---------- */
    const $ = (s, r) => (r || root).querySelector(s);
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs, parent) => {
        const el = document.createElementNS(NS, tag);
        for (const k in attrs) el.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(el);
        return el;
    };

    const board = $("[data-board]");
    const svg = $(".msw-svg");
    const gCells = $(".msw-cells");
    const curEl = $(".msw-cur");
    const hud = {
        level: $('[data-hud="level"]'),
        diff: $('[data-hud="diff"]'),
        mines: $('[data-hud="mines"]'),
        time: $('[data-hud="time"]'),
        score: $('[data-hud="score"]'),
        status: $('[data-hud="status"]'),
    };
    const ov = {
        start: $('[data-ov="start"]'),
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const ovTitle = $('[data-ov="title"]', ov.over);
    const ovReason = $('[data-ov="reason"]', ov.over);
    const flagBtn = $('[data-act="flag"]');
    const prevLevelBtn = $('[data-act="prev-level"]');
    const nextLevelBtn = $('[data-act="next-level"]');
    const pauseBtn = $("[data-pause]");
    const pauseLabel = pauseBtn.querySelector(".msw-btn-label");
    const cheatBtns = Array.from(root.querySelectorAll("[data-cheat]"));

    const CS = 30; // svg units per cell
    const STORAGE_KEY = "minesweeperCampaign_v1";
    const PROGRESS_SCHEMA = 1;
    const CAMPAIGN_LEVELS = 100;
    const NUM_COLORS = [
        "",
        "#93c5fd",
        "#86efac",
        "#fca5a5",
        "#c4b5fd",
        "#fbbf24",
        "#67e8f9",
        "#f9a8d4",
        "#cbd5e1",
    ];
    const RAYS = [
        [0, -1],
        [0, 1],
        [-1, 0],
        [1, 0],
        [0.71, -0.71],
        [0.71, 0.71],
        [-0.71, -0.71],
        [-0.71, 0.71],
    ];

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function rand() {
            a |= 0;
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    const LEVELS = [
      {"id":1,"name":"Intro 1","cols":9,"rows":9,"mines":10,"seed":2654435761},
      {"id":2,"name":"Intro 2","cols":9,"rows":9,"mines":10,"seed":1013904226},
      {"id":3,"name":"Intro 3","cols":9,"rows":9,"mines":10,"seed":3668339987},
      {"id":4,"name":"Intro 4","cols":9,"rows":9,"mines":11,"seed":2027808452},
      {"id":5,"name":"Intro 5","cols":9,"rows":9,"mines":11,"seed":387276917},
      {"id":6,"name":"Intro 6","cols":9,"rows":9,"mines":11,"seed":3041712678},
      {"id":7,"name":"Intro 7","cols":9,"rows":9,"mines":12,"seed":1401181143},
      {"id":8,"name":"Intro 8","cols":9,"rows":9,"mines":12,"seed":4055616904},
      {"id":9,"name":"Intro 9","cols":9,"rows":9,"mines":12,"seed":2415085369},
      {"id":10,"name":"Intro 10","cols":9,"rows":9,"mines":13,"seed":774553834},
      {"id":11,"name":"Easy 1","cols":9,"rows":9,"mines":12,"seed":3428989595},
      {"id":12,"name":"Easy 2","cols":9,"rows":9,"mines":12,"seed":1788458060},
      {"id":13,"name":"Easy 3","cols":9,"rows":9,"mines":13,"seed":147926525},
      {"id":14,"name":"Easy 4","cols":9,"rows":9,"mines":13,"seed":2802362286},
      {"id":15,"name":"Easy 5","cols":9,"rows":9,"mines":14,"seed":1161830751},
      {"id":16,"name":"Easy 6","cols":9,"rows":9,"mines":14,"seed":3816266512},
      {"id":17,"name":"Easy 7","cols":9,"rows":9,"mines":15,"seed":2175734977},
      {"id":18,"name":"Easy 8","cols":9,"rows":9,"mines":15,"seed":535203442},
      {"id":19,"name":"Easy 9","cols":9,"rows":9,"mines":16,"seed":3189639203},
      {"id":20,"name":"Easy 10","cols":9,"rows":9,"mines":16,"seed":1549107668},
      {"id":21,"name":"Easy 11","cols":9,"rows":9,"mines":17,"seed":4203543429},
      {"id":22,"name":"Easy 12","cols":9,"rows":9,"mines":17,"seed":2563011894},
      {"id":23,"name":"Easy 13","cols":9,"rows":9,"mines":18,"seed":922480359},
      {"id":24,"name":"Easy 14","cols":9,"rows":9,"mines":18,"seed":3576916120},
      {"id":25,"name":"Easy 15","cols":9,"rows":9,"mines":19,"seed":1936384585},
      {"id":26,"name":"Medium 1","cols":12,"rows":12,"mines":20,"seed":295853050},
      {"id":27,"name":"Medium 2","cols":12,"rows":12,"mines":21,"seed":2950288811},
      {"id":28,"name":"Medium 3","cols":12,"rows":12,"mines":22,"seed":1309757276},
      {"id":29,"name":"Medium 4","cols":12,"rows":12,"mines":23,"seed":3964193037},
      {"id":30,"name":"Medium 5","cols":12,"rows":12,"mines":24,"seed":2323661502},
      {"id":31,"name":"Medium 6","cols":12,"rows":12,"mines":26,"seed":683129967},
      {"id":32,"name":"Medium 7","cols":12,"rows":12,"mines":27,"seed":3337565728},
      {"id":33,"name":"Medium 8","cols":12,"rows":12,"mines":28,"seed":1697034193},
      {"id":34,"name":"Medium 9","cols":12,"rows":12,"mines":29,"seed":56502658},
      {"id":35,"name":"Medium 10","cols":12,"rows":12,"mines":30,"seed":2710938419},
      {"id":36,"name":"Medium 11","cols":12,"rows":12,"mines":32,"seed":1070406884},
      {"id":37,"name":"Medium 12","cols":12,"rows":12,"mines":33,"seed":3724842645},
      {"id":38,"name":"Medium 13","cols":12,"rows":12,"mines":34,"seed":2084311110},
      {"id":39,"name":"Medium 14","cols":12,"rows":12,"mines":35,"seed":443779575},
      {"id":40,"name":"Medium 15","cols":12,"rows":12,"mines":36,"seed":3098215336},
      {"id":41,"name":"Tricky 1","cols":12,"rows":12,"mines":30,"seed":1457683801},
      {"id":42,"name":"Tricky 2","cols":12,"rows":12,"mines":30,"seed":4112119562},
      {"id":43,"name":"Tricky 3","cols":12,"rows":12,"mines":31,"seed":2471588027},
      {"id":44,"name":"Tricky 4","cols":12,"rows":12,"mines":32,"seed":831056492},
      {"id":45,"name":"Tricky 5","cols":12,"rows":12,"mines":33,"seed":3485492253},
      {"id":46,"name":"Tricky 6","cols":12,"rows":12,"mines":34,"seed":1844960718},
      {"id":47,"name":"Tricky 7","cols":12,"rows":12,"mines":34,"seed":204429183},
      {"id":48,"name":"Tricky 8","cols":12,"rows":12,"mines":35,"seed":2858864944},
      {"id":49,"name":"Tricky 9","cols":12,"rows":12,"mines":36,"seed":1218333409},
      {"id":50,"name":"Tricky 10","cols":12,"rows":12,"mines":37,"seed":3872769170},
      {"id":51,"name":"Tricky 11","cols":12,"rows":12,"mines":38,"seed":2232237635},
      {"id":52,"name":"Tricky 12","cols":12,"rows":12,"mines":38,"seed":591706100},
      {"id":53,"name":"Tricky 13","cols":12,"rows":12,"mines":39,"seed":3246141861},
      {"id":54,"name":"Tricky 14","cols":12,"rows":12,"mines":40,"seed":1605610326},
      {"id":55,"name":"Tricky 15","cols":12,"rows":12,"mines":41,"seed":4260046087},
      {"id":56,"name":"Hard 1","cols":16,"rows":14,"mines":40,"seed":2619514552},
      {"id":57,"name":"Hard 2","cols":16,"rows":14,"mines":40,"seed":978983017},
      {"id":58,"name":"Hard 3","cols":16,"rows":14,"mines":41,"seed":3633418778},
      {"id":59,"name":"Hard 4","cols":16,"rows":14,"mines":42,"seed":1992887243},
      {"id":60,"name":"Hard 5","cols":16,"rows":14,"mines":43,"seed":352355708},
      {"id":61,"name":"Hard 6","cols":16,"rows":14,"mines":44,"seed":3006791469},
      {"id":62,"name":"Hard 7","cols":16,"rows":14,"mines":45,"seed":1366259934},
      {"id":63,"name":"Hard 8","cols":16,"rows":14,"mines":46,"seed":4020695695},
      {"id":64,"name":"Hard 9","cols":16,"rows":14,"mines":47,"seed":2380164160},
      {"id":65,"name":"Hard 10","cols":16,"rows":14,"mines":48,"seed":739632625},
      {"id":66,"name":"Hard 11","cols":16,"rows":14,"mines":49,"seed":3394068386},
      {"id":67,"name":"Hard 12","cols":16,"rows":14,"mines":49,"seed":1753536851},
      {"id":68,"name":"Hard 13","cols":16,"rows":14,"mines":50,"seed":113005316},
      {"id":69,"name":"Hard 14","cols":16,"rows":14,"mines":51,"seed":2767441077},
      {"id":70,"name":"Hard 15","cols":16,"rows":14,"mines":52,"seed":1126909542},
      {"id":71,"name":"Expert 1","cols":16,"rows":14,"mines":52,"seed":3781345303},
      {"id":72,"name":"Expert 2","cols":16,"rows":14,"mines":52,"seed":2140813768},
      {"id":73,"name":"Expert 3","cols":16,"rows":14,"mines":53,"seed":500282233},
      {"id":74,"name":"Expert 4","cols":16,"rows":14,"mines":53,"seed":3154717994},
      {"id":75,"name":"Expert 5","cols":16,"rows":14,"mines":54,"seed":1514186459},
      {"id":76,"name":"Expert 6","cols":16,"rows":14,"mines":55,"seed":4168622220},
      {"id":77,"name":"Expert 7","cols":16,"rows":14,"mines":55,"seed":2528090685},
      {"id":78,"name":"Expert 8","cols":16,"rows":14,"mines":56,"seed":887559150},
      {"id":79,"name":"Expert 9","cols":16,"rows":14,"mines":56,"seed":3541994911},
      {"id":80,"name":"Expert 10","cols":16,"rows":14,"mines":57,"seed":1901463376},
      {"id":81,"name":"Expert 11","cols":16,"rows":14,"mines":58,"seed":260931841},
      {"id":82,"name":"Expert 12","cols":16,"rows":14,"mines":58,"seed":2915367602},
      {"id":83,"name":"Expert 13","cols":16,"rows":14,"mines":59,"seed":1274836067},
      {"id":84,"name":"Expert 14","cols":16,"rows":14,"mines":59,"seed":3929271828},
      {"id":85,"name":"Expert 15","cols":16,"rows":14,"mines":60,"seed":2288740293},
      {"id":86,"name":"Master 1","cols":16,"rows":16,"mines":60,"seed":648208758},
      {"id":87,"name":"Master 2","cols":16,"rows":16,"mines":60,"seed":3302644519},
      {"id":88,"name":"Master 3","cols":16,"rows":16,"mines":61,"seed":1662112984},
      {"id":89,"name":"Master 4","cols":16,"rows":16,"mines":62,"seed":21581449},
      {"id":90,"name":"Master 5","cols":16,"rows":16,"mines":62,"seed":2676017210},
      {"id":91,"name":"Master 6","cols":16,"rows":16,"mines":63,"seed":1035485675},
      {"id":92,"name":"Master 7","cols":16,"rows":16,"mines":64,"seed":3689921436},
      {"id":93,"name":"Master 8","cols":16,"rows":16,"mines":64,"seed":2049389901},
      {"id":94,"name":"Master 9","cols":16,"rows":16,"mines":65,"seed":408858366},
      {"id":95,"name":"Master 10","cols":16,"rows":16,"mines":66,"seed":3063294127},
      {"id":96,"name":"Master 11","cols":16,"rows":16,"mines":67,"seed":1422762592},
      {"id":97,"name":"Master 12","cols":16,"rows":16,"mines":67,"seed":4077198353},
      {"id":98,"name":"Master 13","cols":16,"rows":16,"mines":68,"seed":2436666818},
      {"id":99,"name":"Master 14","cols":16,"rows":16,"mines":69,"seed":796135283},
      {"id":100,"name":"Master 15","cols":16,"rows":16,"mines":69,"seed":3450571044},
    ];

    function generateEndlessLevel(n) {
        const tier = Math.max(1, n - CAMPAIGN_LEVELS);
        const cols = Math.min(20, 16 + Math.floor(tier / 30));
        const rows = Math.min(16, 16 + Math.floor(tier / 60));
        const baseMines = 69 + Math.floor(tier * 0.8);
        const maxMines = Math.max(10, Math.floor(cols * rows * 0.3));
        const minesCount = Math.max(10, Math.min(baseMines, maxMines));
        const seed = ((n * 2654435761) ^ (tier * 1013904223)) >>> 0;
        return { id: n, name: `Endless ${tier}`, cols, rows, mines: minesCount, seed, endless: true };
    }

    function getLevel(n) {
        if (n <= CAMPAIGN_LEVELS) return LEVELS[n - 1] || LEVELS[0];
        return generateEndlessLevel(n);
    }

    function freshProgress() {
        return { schema: PROGRESS_SCHEMA, unlocked: 1, bestTime: null, completed: {} };
    }
    function loadProgress() {
        try {
            const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
            if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
            const unlocked = Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.unlocked) || 1)));
            const bestTime = typeof raw.bestTime === "number" && raw.bestTime >= 0 ? raw.bestTime : null;
            const completed = raw.completed && typeof raw.completed === "object" ? raw.completed : {};
            return { schema: PROGRESS_SCHEMA, unlocked, bestTime, completed };
        } catch {
            return freshProgress();
        }
    }
    function saveProgress(p) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA })); } catch {}
    }

    /* ---------- pure rules (exposed via _test) ---------- */
    /* grid: 2D array rows[y][x], 1 = mine, 0 = safe */
    function neighborCount(grid, x, y) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (!dx && !dy) continue;
                const nx = x + dx,
                    ny = y + dy;
                if (
                    ny < 0 ||
                    ny >= grid.length ||
                    nx < 0 ||
                    nx >= grid[0].length
                )
                    continue;
                if (grid[ny][nx]) n++;
            }
        }
        return n;
    }

    /* mine grid guaranteeing a mine-free 3x3 zone around (safeX, safeY);
       if the board is too small for that, at least the safe cell itself
       is kept mine-free. Optional rng (defaults to Math.random) enables
       deterministic predefined/seeded campaign boards. */
    function placeMines(cols, rows, count, safeX, safeY, rng) {
        const rand = typeof rng === "function" ? rng : Math.random;
        const grid = [];
        for (let y = 0; y < rows; y++) grid.push(new Array(cols).fill(0));
        const inSafe = (x, y) =>
            Math.abs(x - safeX) <= 1 && Math.abs(y - safeY) <= 1;
        let pool = [];
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++)
                if (!inSafe(x, y)) pool.push([x, y]);
        }
        if (pool.length < count) {
            // tiny board fallback: protect only the clicked cell
            pool = [];
            for (let y = 0; y < rows; y++) {
                for (let x = 0; x < cols; x++)
                    if (!(x === safeX && y === safeY)) pool.push([x, y]);
            }
        }
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1));
            const t = pool[i];
            pool[i] = pool[j];
            pool[j] = t;
        }
        const n = Math.max(0, Math.min(count, pool.length));
        for (let i = 0; i < n; i++) grid[pool[i][1]][pool[i][0]] = 1;
        return grid;
    }

    /* blank state builder: {cols, rows, mines, revealed, flags} */
    function makeState(cols, rows, mines) {
        const z = () => {
            const g = [];
            for (let y = 0; y < rows; y++) g.push(new Array(cols).fill(0));
            return g;
        };
        return {
            cols,
            rows,
            mines: mines || z(),
            revealed: z(),
            flags: z(),
        };
    }

    /* pure state transition: reveal (x, y) and BFS-flood every zero
       neighbor chain. Input state is never mutated; returns a NEW state
       (or the same object when nothing can be revealed: flagged, already
       open, or a mine). */
    function floodReveal(state, x, y) {
        if (x < 0 || y < 0 || x >= state.cols || y >= state.rows)
            return state;
        if (
            state.revealed[y][x] ||
            state.flags[y][x] ||
            state.mines[y][x]
        )
            return state;
        const revealed = state.revealed.map((r) => r.slice());
        const q = [[x, y]];
        let head = 0;
        revealed[y][x] = 1;
        while (head < q.length) {
            const c = q[head++];
            const cx = c[0],
                cy = c[1];
            if (neighborCount(state.mines, cx, cy) !== 0) continue;
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (!dx && !dy) continue;
                    const nx = cx + dx,
                        ny = cy + dy;
                    if (
                        nx < 0 ||
                        ny < 0 ||
                        nx >= state.cols ||
                        ny >= state.rows
                    )
                        continue;
                    if (
                        revealed[ny][nx] ||
                        state.flags[ny][nx] ||
                        state.mines[ny][nx]
                    )
                        continue;
                    revealed[ny][nx] = 1;
                    q.push([nx, ny]);
                }
            }
        }
        return {
            cols: state.cols,
            rows: state.rows,
            mines: state.mines,
            flags: state.flags,
            revealed,
        };
    }

    /* ---------- state ---------- */
    let progress = loadProgress();
    let levelNum = Math.max(1, Math.floor(progress.unlocked || 1));
    let currentLevel = getLevel(levelNum);
    let cfg = { label: currentLevel.name, cols: currentLevel.cols, rows: currentLevel.rows, mines: currentLevel.mines };
    let mines = [],
        revealed = [],
        flags = [];
    let placed = false,
        started = false,
        over = false,
        active = true;
    let outcome = null; // "win" | "lose"
    let deadX = -1,
        deadY = -1;
    let flagMode = false;
    let timeSec = 0,
        timerOn = false,
        timerId = null;
    let curX = 0,
        curY = 0;
    let helpOpen = true,
        cheatOpen = false,
        paused = false,
        overShown = false;
    let cheatXray = false,
        cheatFreeze = false;
    let overTimer = null,
        overRemaining = 0,
        overAnchor = 0;

    const fmt = (t) =>
        Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
    const uiBlocked = () => !active || paused || helpOpen || cheatOpen;

    /* ---------- drawing ---------- */
    function drawMine(parent, px, py) {
        const mx = px + CS / 2,
            my = py + CS / 2;
        for (let i = 0; i < RAYS.length; i++) {
            const dx = RAYS[i][0],
                dy = RAYS[i][1];
            mk(
                "line",
                {
                    x1: mx + dx * 8.5,
                    y1: my + dy * 8.5,
                    x2: mx + dx * 12.5,
                    y2: my + dy * 12.5,
                    stroke: "#cbd5e1",
                    "stroke-width": "2",
                    "stroke-linecap": "round",
                    "pointer-events": "none",
                },
                parent,
            );
        }
        mk(
            "circle",
            {
                cx: mx,
                cy: my,
                r: "7",
                fill: "#cbd5e1",
                stroke: "none",
                "pointer-events": "none",
            },
            parent,
        );
        mk(
            "circle",
            {
                cx: mx - 2.4,
                cy: my - 2.4,
                r: "1.6",
                fill: "#0b1020",
                opacity: ".55",
                stroke: "none",
                "pointer-events": "none",
            },
            parent,
        );
    }

    function drawFlag(parent, px, py, wrong) {
        const main = wrong ? "#ef4444" : "#fbbf24";
        const lineC = wrong ? "#fca5a5" : "#e2e8f0";
        mk(
            "line",
            {
                x1: px + 11,
                y1: py + 6,
                x2: px + 11,
                y2: py + 24,
                stroke: lineC,
                "stroke-width": "2",
                "stroke-linecap": "round",
                "pointer-events": "none",
            },
            parent,
        );
        mk(
            "path",
            {
                d: "M" + (px + 12) + " " + (py + 7) + "l10 4-10 4z",
                fill: main,
                stroke: "none",
                "pointer-events": "none",
            },
            parent,
        );
        mk(
            "line",
            {
                x1: px + 7,
                y1: py + 24,
                x2: px + 17,
                y2: py + 24,
                stroke: lineC,
                "stroke-width": "2",
                "stroke-linecap": "round",
                "pointer-events": "none",
            },
            parent,
        );
        if (wrong) {
            mk(
                "line",
                {
                    x1: px + 7,
                    y1: py + 7,
                    x2: px + 23,
                    y2: py + 23,
                    stroke: "#ef4444",
                    "stroke-width": "2.4",
                    "stroke-linecap": "round",
                    "pointer-events": "none",
                },
                parent,
            );
            mk(
                "line",
                {
                    x1: px + 23,
                    y1: py + 7,
                    x2: px + 7,
                    y2: py + 23,
                    stroke: "#ef4444",
                    "stroke-width": "2.4",
                    "stroke-linecap": "round",
                    "pointer-events": "none",
                },
                parent,
            );
        }
    }

    function render() {
        gCells.innerHTML = "";
        for (let y = 0; y < cfg.rows; y++) {
            for (let x = 0; x < cfg.cols; x++) {
                const px = x * CS,
                    py = y * CS;
                const g = mk("g", {}, gCells);
                const rect = mk(
                    "rect",
                    {
                        x: px + 1,
                        y: py + 1,
                        width: CS - 2,
                        height: CS - 2,
                        rx: "4",
                        "data-x": x,
                        "data-y": y,
                    },
                    g,
                );
                if (revealed[y][x]) {
                    const isDead = x === deadX && y === deadY;
                    rect.setAttribute(
                        "class",
                        "msw-cell msw-open" + (isDead ? " msw-dead" : ""),
                    );
                    if (mines[y][x]) {
                        drawMine(g, px, py);
                    } else {
                        const c = neighborCount(mines, x, y);
                        if (c > 0) {
                            const t = mk(
                                "text",
                                {
                                    x: px + CS / 2,
                                    y: py + CS / 2 + 5.4,
                                    "text-anchor": "middle",
                                    "font-family": "inherit",
                                    "font-size": "15",
                                    "font-weight": "700",
                                    fill: NUM_COLORS[c],
                                    class: "msw-num",
                                },
                                g,
                            );
                            t.textContent = String(c);
                        }
                    }
                } else {
                    rect.setAttribute("class", "msw-cell msw-hid");
                    if (flags[y][x]) {
                        drawFlag(g, px, py, over && !mines[y][x]); // wrong flags turn red on loss
                    } else if (mines[y][x] && over) {
                        drawMine(g, px, py); // lose: reveal unflagged mines
                    } else if (mines[y][x] && cheatXray) {
                        mk("rect", {
                            x: px + 2, y: py + 2, width: CS - 4, height: CS - 4,
                            rx: "4", class: "msw-xray",
                        }, g);
                    }
                }
            }
        }
        syncUI();
    }

    function positionCursor() {
        curEl.setAttribute("x", curX * CS + 1);
        curEl.setAttribute("y", curY * CS + 1);
        curEl.setAttribute("width", CS - 2);
        curEl.setAttribute("height", CS - 2);
        curEl.setAttribute(
            "visibility",
            started && !over && !uiBlocked() ? "visible" : "hidden",
        );
    }

    function flagCount() {
        let n = 0;
        for (let y = 0; y < cfg.rows; y++)
            for (let x = 0; x < cfg.cols; x++) if (flags[y][x]) n++;
        return n;
    }
    function revealedCount() {
        let n = 0;
        for (let y = 0; y < cfg.rows; y++)
            for (let x = 0; x < cfg.cols; x++) if (revealed[y][x]) n++;
        return n;
    }

    /* ---------- HUD + overlays ---------- */
    function syncUI() {
        const levelLabel = currentLevel.id > CAMPAIGN_LEVELS ? `${currentLevel.id}/∞` : `${currentLevel.id}/${CAMPAIGN_LEVELS}`;
        if (hud.level) hud.level.textContent = levelLabel;
        hud.diff.textContent = cfg.cols + "x" + cfg.rows;
        hud.mines.textContent = String(Math.max(0, cfg.mines - flagCount()));
        hud.time.textContent = fmt(timeSec);
        hud.score.textContent = String(revealedCount());
        const state = over ? "over" : paused ? "paused" : !started ? "ready" : "play";
        hud.status.textContent = {
            over: outcome === "win" ? "WON" : "LOST",
            paused: "PAUSED",
            ready: "READY",
            play: "PLAYING",
        }[state];
        hud.status.dataset.state = state;
        hud.status.dataset.outcome = outcome || "";

        const flagLabel = flagBtn.querySelector(".msw-btn-label");
        if (flagLabel) flagLabel.textContent = flagMode ? "Flag: on" : "Flag: off";
        flagBtn.classList.toggle("on", flagMode);
        flagBtn.setAttribute("aria-pressed", String(flagMode));
        flagBtn.setAttribute("aria-label", flagMode ? "Flag mode on" : "Flag mode off");

        const prevLabel = prevLevelBtn && prevLevelBtn.querySelector(".msw-btn-label");
        if (prevLabel) prevLabel.textContent = "Prev level";
        if (prevLevelBtn) prevLevelBtn.disabled = levelNum <= 1;
        const nextLabel = nextLevelBtn && nextLevelBtn.querySelector(".msw-btn-label");
        if (nextLabel) nextLabel.textContent = levelNum < progress.unlocked ? "Next level" : "Locked";
        if (nextLevelBtn) nextLevelBtn.disabled = levelNum >= progress.unlocked;

        const plabel = pauseLabel;
        if (plabel) plabel.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");

        cheatBtns.forEach((b) => {
            const key = b.dataset.cheat;
            if (key === "xray") b.textContent = "Show mines: " + (cheatXray ? "On" : "Off");
            else if (key === "freeze") b.textContent = "Freeze timer: " + (cheatFreeze ? "On" : "Off");
            b.classList.toggle("on", (key === "xray" && cheatXray) || (key === "freeze" && cheatFreeze));
        });

        ov.start.hidden = started || cheatOpen || helpOpen || paused;
        ov.over.hidden = !overShown || cheatOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatOpen || helpOpen;
        ov.cheat.hidden = !cheatOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        syncTimer();
        positionCursor();
    }

    /* ---------- timer (pause-safe) ---------- */
    function beginTick() {
        if (timerId !== null) clearInterval(timerId);
        timerId = setInterval(() => {
            timeSec++;
            hud.time.textContent = fmt(timeSec);
        }, 1000);
    }
    function syncTimer() {
        const run = timerOn && !paused && !helpOpen && !cheatOpen && !cheatFreeze && started && !over;
        if (run) {
            if (timerId === null) beginTick();
        } else if (timerId !== null) {
            clearInterval(timerId);
            timerId = null;
        }
    }
    function stopTimer() {
        timerOn = false;
        if (timerId !== null) {
            clearInterval(timerId);
            timerId = null;
        }
    }

    /* Deferred result overlay: freeze and shift the Date.now() anchor on
       pause so the "You win / Boom" card never pops while paused. */
    function scheduleOver(ms) {
        stopOverTimer();
        overRemaining = ms;
        overAnchor = Date.now();
        overTimer = setTimeout(() => {
            overTimer = null;
            overShown = true;
            syncUI();
        }, ms);
    }
    function stopOverTimer() {
        if (overTimer !== null) {
            overRemaining = Math.max(0, overRemaining - (Date.now() - overAnchor));
            clearTimeout(overTimer);
            overTimer = null;
        }
    }
    function resumeOverTimer() {
        if (!over || !outcome || overTimer !== null || overShown) return;
        overAnchor = Date.now();
        if (overRemaining <= 0) {
            overShown = true;
            syncUI();
            return;
        }
        overTimer = setTimeout(() => {
            overTimer = null;
            overShown = true;
            syncUI();
        }, overRemaining);
    }

    /* ---------- game flow ---------- */
    function blankGrid() {
        const g = [];
        for (let y = 0; y < cfg.rows; y++)
            g.push(new Array(cfg.cols).fill(0));
        return g;
    }

    function newGame() {
        stopTimer();
        stopOverTimer();
        overTimer = null;
        overRemaining = 0;
        overShown = false;
        currentLevel = getLevel(levelNum);
        cfg = { label: currentLevel.name, cols: currentLevel.cols, rows: currentLevel.rows, mines: currentLevel.mines };
        mines = blankGrid();
        revealed = blankGrid();
        flags = blankGrid();
        placed = false;
        over = false;
        outcome = null;
        deadX = -1;
        deadY = -1;
        timeSec = 0;
        curX = 0;
        curY = 0;
        board.style.setProperty("--msw-ratio", String(cfg.cols / cfg.rows));
        svg.setAttribute(
            "viewBox",
            "0 0 " + cfg.cols * CS + " " + cfg.rows * CS,
        );
        render();
    }

    function loadLevel(n) {
        levelNum = Math.max(1, Math.min(Math.floor(n), progress.unlocked));
        currentLevel = getLevel(levelNum);
        flagMode = false;
        paused = false;
        cheatOpen = false;
        helpOpen = false;
        started = true;
        newGame();
    }

    function startGame() {
        newGame();
        started = true;
        syncUI();
    }

    function restartGame() {
        paused = false;
        cheatOpen = false;
        helpOpen = false;
        flagMode = false;
        startGame();
    }

    function toggleFlag(x, y) {
        if (uiBlocked() || !started || over) return;
        if (revealed[y][x]) return;
        flags[y][x] = flags[y][x] ? 0 : 1;
        render();
    }

    function revealCell(x, y) {
        if (uiBlocked() || !started || over) return;
        if (revealed[y][x] || flags[y][x]) return;
        if (!placed) {
            // mines go in AFTER the first reveal, first click + neighbors safe
            const levelSeed = (currentLevel.seed >>> 0) ^ ((y * 131 + x) * 0x9e3779b1 >>> 0);
            mines = placeMines(cfg.cols, cfg.rows, cfg.mines, x, y, mulberry32(levelSeed >>> 0));
            placed = true;
            timerOn = true;
            timeSec = 0;
            syncTimer();
        }
        if (mines[y][x]) {
            lose(x, y);
            return;
        }
        const st = floodReveal(
            { cols: cfg.cols, rows: cfg.rows, mines, revealed, flags },
            x,
            y,
        );
        revealed = st.revealed;
        render();
        if (revealedCount() === cfg.cols * cfg.rows - cfg.mines) win();
    }

    function win() {
        over = true;
        outcome = "win";
        stopTimer();
        for (let y = 0; y < cfg.rows; y++) {
            for (let x = 0; x < cfg.cols; x++)
                if (mines[y][x]) flags[y][x] = 1;
        }
        const next = levelNum + 1;
        if (next > progress.unlocked) progress.unlocked = next;
        progress.completed = progress.completed || {};
        const prevBest = progress.completed[levelNum];
        if (typeof prevBest !== "number" || timeSec < prevBest) progress.completed[levelNum] = timeSec;
        saveProgress(progress);
        showOver();
        render();
        scheduleOver(650);
    }

    function lose(x, y) {
        over = true;
        outcome = "lose";
        deadX = x;
        deadY = y;
        revealed[y][x] = 1; // open the exploded cell so it renders with the red background
        stopTimer();
        showOver();
        render();
        scheduleOver(800);
    }

    function showOver() {
        ovTitle.classList.remove("mgp-win", "mgp-lose");
        const overPrimary = ov.over.querySelector('[data-act="next-level"], [data-act="restart"]');
        if (outcome === "win") {
            const clearedAllCampaign = levelNum === CAMPAIGN_LEVELS;
            ovTitle.textContent = clearedAllCampaign ? "Campaign complete!" : "Level clear!";
            ovTitle.classList.add("mgp-win");
            const nextNum = levelNum + 1;
            const nextLabel = nextNum > CAMPAIGN_LEVELS ? `Endless ${nextNum - CAMPAIGN_LEVELS}` : `Level ${nextNum}`;
            ovReason.textContent =
                `Level ${currentLevel.id} (${cfg.label}, ${cfg.cols}x${cfg.rows}, ${cfg.mines} mines) cleared in ${fmt(timeSec)}. ` +
                (clearedAllCampaign
                    ? "You cleared all 100 handcrafted levels! Level 101+ continues with endless generated boards."
                    : `Next: ${nextLabel}.`);
            if (overPrimary) {
                overPrimary.dataset.act = "next-level";
                overPrimary.textContent = clearedAllCampaign ? "Start endless" : "Next level";
            }
        } else {
            ovTitle.textContent = "Boom";
            ovTitle.classList.add("mgp-lose");
            ovReason.textContent =
                `You hit a mine on level ${currentLevel.id} (${cfg.label}) after ${fmt(timeSec)}. Every mine is now shown; wrong flags are crossed out in red.`;
            if (overPrimary) {
                overPrimary.dataset.act = "restart";
                overPrimary.textContent = "Retry level";
            }
        }
    }

    /* ---------- overlay controls ---------- */
    function setHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) {
            cheatOpen = false;
            paused = false;
            stopOverTimer();
        } else {
            resumeOverTimer();
        }
        syncUI();
    }
    function setCheats(on) {
        cheatOpen = Boolean(on) && !helpOpen;
        if (cheatOpen) {
            paused = false;
            stopOverTimer();
        } else {
            resumeOverTimer();
        }
        syncUI();
    }
    function setPaused(on) {
        paused = Boolean(on) && !helpOpen && !cheatOpen;
        if (paused) stopOverTimer();
        else resumeOverTimer();
        syncUI();
    }

    function applyCheat(key) {
        if (key === "xray") cheatXray = !cheatXray;
        else if (key === "freeze") cheatFreeze = !cheatFreeze;
        else if (key === "flagall") {
            for (let y = 0; y < cfg.rows; y++)
                for (let x = 0; x < cfg.cols; x++)
                    if (mines[y][x]) flags[y][x] = 1;
        } else if (key === "reveal") {
            if (started && !over) {
                if (!placed) {
                    const levelSeed = (currentLevel.seed >>> 0) ^ ((curY * 131 + curX) * 0x9e3779b1 >>> 0);
                    mines = placeMines(cfg.cols, cfg.rows, cfg.mines, curX, curY, mulberry32(levelSeed >>> 0));
                    placed = true;
                    timerOn = true;
                }
                for (let y = 0; y < cfg.rows; y++)
                    for (let x = 0; x < cfg.cols; x++)
                        if (!mines[y][x]) revealed[y][x] = 1;
            }
        }
        render();
        if (key === "reveal" && started && !over &&
            revealedCount() === cfg.cols * cfg.rows - cfg.mines) win();
    }

    /* ---------- input ---------- */
    function onSvgClick(e) {
        if (uiBlocked()) return;
        const t = e.target;
        if (t.dataset && t.dataset.x !== undefined) {
            const x = Number(t.dataset.x),
                y = Number(t.dataset.y);
            if (flagMode) toggleFlag(x, y);
            else revealCell(x, y);
        }
    }
    function onSvgContext(e) {
        e.preventDefault();
        if (uiBlocked()) return;
        const t = e.target;
        if (t.dataset && t.dataset.x !== undefined) {
            toggleFlag(Number(t.dataset.x), Number(t.dataset.y));
        }
    }

    function onRootClick(e) {
        const t = e.target;
        if (t.closest("[data-help]")) { setHelp(); return; }
        if (t.closest("[data-help-close]")) { setHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { setCheats(!cheatOpen); return; }
        if (t.closest("[data-pause]")) { setPaused(!paused); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        if (t.closest("[data-cheat-close]")) { setCheats(false); return; }
        const cheat = t.closest("[data-cheat]");
        if (cheat) { applyCheat(cheat.dataset.cheat); return; }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "start") startGame();
            else if (a === "restart") restartGame();
            else if (a === "resume") setPaused(false);
            else if (a === "next-level") {
                if (levelNum < progress.unlocked) loadLevel(levelNum + 1);
                else if (outcome === "win") loadLevel(levelNum + 1);
            } else if (a === "prev-level") {
                if (levelNum > 1) loadLevel(levelNum - 1);
            } else if (a === "flag") {
                flagMode = !flagMode;
                render();
            }
            return;
        }
    }

    function onKey(e) {
        if (e.repeat) return;
        const code = e.code,
            k = e.key;
        // Prioritas: help → cheats → pause/Escape → aksi game.
        if (code === "KeyH") { setHelp(); e.preventDefault(); return; }
        if (code === "KeyC") { if (!helpOpen) setCheats(!cheatOpen); e.preventDefault(); return; }
        if (code === "KeyP" || code === "Escape") {
            if (helpOpen) setHelp(false);
            else if (cheatOpen) setCheats(false);
            else if (code === "KeyP") setPaused(!paused);
            else if (paused) setPaused(false);
            e.preventDefault();
            return;
        }
        if (code === "KeyR") { restartGame(); e.preventDefault(); return; }
        if (uiBlocked()) return;
        if (e.target && /^(BUTTON|INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;

        if (
            code === "ArrowUp" || code === "ArrowDown" ||
            code === "ArrowLeft" || code === "ArrowRight"
        ) {
            e.preventDefault();
            if (!started || over) return;
            if (code === "ArrowUp") curY = Math.max(0, curY - 1);
            else if (code === "ArrowDown") curY = Math.min(cfg.rows - 1, curY + 1);
            else if (code === "ArrowLeft") curX = Math.max(0, curX - 1);
            else curX = Math.min(cfg.cols - 1, curX + 1);
            positionCursor();
        } else if (k === " " || code === "Enter") {
            if (!started) { startGame(); e.preventDefault(); return; }
            if (over) return;
            e.preventDefault();
            if (flagMode) toggleFlag(curX, curY);
            else revealCell(curX, curY);
        } else if (code === "KeyF") {
            if (started && !over) { toggleFlag(curX, curY); e.preventDefault(); }
        }
    }

    root.addEventListener("click", onRootClick);
    svg.addEventListener("click", onSvgClick);
    svg.addEventListener("contextmenu", onSvgContext);
    document.addEventListener("keydown", onKey);

    /* ---------- boot ---------- */
    newGame();

    /* ---------- public API ---------- */
    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"minesweeper"));
            active = false;
            stopTimer();
            stopOverTimer();
            root.removeEventListener("click", onRootClick);
            svg.removeEventListener("click", onSvgClick);
            svg.removeEventListener("contextmenu", onSvgContext);
            document.removeEventListener("keydown", onKey);
        },
        _test: {
            neighborCount, // (grid, x, y) -> count of mines in the 8 neighbors
            placeMines, // (cols, rows, count, safeX, safeY) -> 2D mine grid, safe 3x3 zone
            floodReveal, // (state, x, y) -> new state with BFS flood reveal (pure)
            makeState, // (cols, rows, mines?) -> blank state for floodReveal
        },
    };
}
