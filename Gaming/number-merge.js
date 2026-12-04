/* ==== GAME: number-merge.js ==== */
import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- number-merge (.nm-) ---- */
.nm{--nm-bg:#f8fafc;--nm-card:#fff;--nm-line:#e2e8f0;--nm-ink:#0f172a;--nm-mut:#64748b;--nm-acc:#4f46e5;--nm-accsoft:#eef2ff;--nm-p2:#d97706;--nm-bad:#dc2626;--nm-ok:#059669}
.nm .nm-board{position:relative;width:100%;min-height:0;flex:1 1 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:var(--nm-card);border:1px solid var(--nm-line);border-radius:16px;padding:60px 8px 8px;box-shadow:0 1px 2px rgba(15,23,42,.05);overflow:hidden}
.nm .gui-board-top{z-index:3}
.nm .gui-ov{z-index:4}
.nm.game-fill > .game-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.nm .nm-svg{display:block;width:min(100%,360px);max-height:min(62dvh,560px);height:auto;aspect-ratio:332/582;touch-action:none;user-select:none;-webkit-user-select:none;cursor:pointer}
.nm.nm-erase .nm-svg{cursor:crosshair}
.nm .nm-colbg{fill:#f8fafc;stroke:#eef2f7;stroke-width:1}
.nm .nm-colbg.aim{fill:var(--nm-accsoft);stroke:#c7d2fe}
.nm .nm-colbg.warn{fill:#fffbeb;stroke:#fde68a}
.nm .nm-colbg.full{fill:#fef2f2;stroke:#fecaca}
.nm .nm-colbg.hint{stroke:var(--nm-acc);stroke-width:2}
.nm .nm-tile text{font-family:inherit;font-weight:700;text-anchor:middle;pointer-events:none}
.nm .nm-ghost rect{fill-opacity:.3;stroke:var(--nm-acc);stroke-width:1.5;stroke-dasharray:5 4}
.nm .nm-ghost text{fill:var(--nm-acc);font-family:inherit;font-weight:700;text-anchor:middle}
.nm .nm-ghost.bad rect{stroke:var(--nm-bad);fill:#fecaca}
.nm .nm-ghost.bad text{fill:var(--nm-bad)}
.nm .nm-guide{stroke:var(--nm-acc);stroke-width:1.5;stroke-dasharray:6 6;opacity:.45}
.nm .nm-erasehl{fill:none;stroke:var(--nm-bad);stroke-width:2.5}
.nm .nm-danger{animation:nmBlink .55s linear infinite}
.nm .nm-fall{animation:nmFall .18s ease-out}
.nm .nm-pop{transform-box:fill-box;transform-origin:center;animation:nmPop .3s ease-out}
@keyframes nmFall{from{transform:translateY(var(--dy))}to{transform:translateY(0)}}
@keyframes nmPop{0%{transform:scale(.5)}60%{transform:scale(1.15)}100%{transform:scale(1)}}
@keyframes nmBlink{50%{opacity:.35}}
.nm .nm-cols{display:flex;gap:6px;width:min(100%,360px);justify-content:center}
.nm .nm-cols .nm-btn,.nm .gui-pad .nm-btn{min-width:44px;min-height:38px;padding:6px 10px}
.nm .nm-keys{margin:0;font-size:11px;color:var(--nm-mut);text-align:center;line-height:1.7}
.nm .nm-kbd{display:inline-block;padding:1px 5px;border:1px solid var(--gui-line,var(--nm-line));border-bottom-width:2px;border-radius:5px;background:var(--gui-surface-soft,#f1f5f9);color:var(--gui-ink,var(--nm-ink));font:inherit;font-size:10px}
.nm .nm-toast{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);padding:6px 12px;border-radius:999px;background:rgba(15,23,42,.82);color:#fff;font:700 12px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;pointer-events:none;z-index:3}
.nm .nm-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.nm .nm-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border:1px solid var(--gui-line,var(--nm-line));border-radius:999px;background:var(--gui-surface,#fff);color:var(--gui-muted,var(--nm-mut));font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:nowrap}
.nm .nm-chip b{color:var(--gui-ink,var(--nm-ink));font-weight:700}
.nm .nm-chip .nm-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-green,#22c55e);display:inline-block}
.nm .nm-chip.on{border-color:var(--gui-accent,var(--nm-acc));color:var(--gui-accent,var(--nm-acc))}
.nm .nm-badge{display:inline-flex;align-items:center;padding:4px 8px;border:1px solid var(--gui-amber,#f59e0b);border-radius:999px;color:var(--gui-amber,#f59e0b);font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;text-transform:uppercase}
.nm .nm-nextval{display:inline-flex;align-items:center;justify-content:center;min-width:28px;padding:2px 6px;border-radius:6px;font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace}
.nm .nm-rows{display:grid;gap:8px}
.nm .nm-mode{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;width:100%;text-transform:none;letter-spacing:normal}
.nm .nm-mode small{font-size:11px;font-weight:500;color:var(--gui-muted,var(--nm-mut));line-height:1.45;text-transform:none}
.nm .nm-howto h4{margin:12px 0 6px;font:700 10px/1 ui-monospace,monospace;letter-spacing:.1em;color:var(--gui-muted,var(--nm-mut));text-transform:uppercase}
.nm .nm-howto ul{margin:0 0 10px;padding-left:16px;font:600 11px/1.7 ui-monospace,monospace;color:var(--gui-muted,var(--nm-mut))}
.nm .nm-howto li b{color:var(--gui-ink,var(--nm-ink))}
.nm .nm-cheatgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:8px;margin-top:8px}
.nm .nm-scoreline{font-size:13px;font-weight:600;margin:8px 0 0;color:var(--gui-ink,var(--nm-ink))}
.nm .nm-note{font:600 10px/1.4 ui-monospace,monospace;color:var(--gui-muted,var(--nm-mut));margin:8px 0 0}
.nm .nm-win{color:var(--gui-green,#059669)}
.nm .nm-lose{color:var(--gui-red,#dc2626)}
.nm .gui-body .sub{margin:0 0 10px;font:600 12px/1.6 ui-monospace,monospace;color:var(--gui-muted,var(--nm-mut))}
.nm .gui-foot .nm-rows{width:100%}
.nm .gui-foot .gui-note{flex:1 1 auto}
.nm :where(svg,canvas,img){max-width:100%;height:auto}
.nm.game-fill{display:flex;flex-direction:column;gap:8px;min-height:0;width:100%;max-width:560px;margin:0 auto}
.nm.game-fill > .game-panel[data-board]{flex:1 1 auto;min-height:0;aspect-ratio:auto}
:root[data-theme="dark"] .nm{--nm-bg:#171b23;--nm-card:#1b2029;--nm-line:#2b3340;--nm-ink:#e8ecf3;--nm-mut:#9aa4b5;--nm-acc:#7aa7ff;--nm-accsoft:rgba(122,167,255,.18);--nm-p2:#f0b357;--nm-bad:#ff6b6b;--nm-ok:#3ecf8e}
:root[data-theme="dark"] .nm .nm-board{box-shadow:none}
:root[data-theme="dark"] .nm .nm-colbg{fill:#1e2430;stroke:#303848}
:root[data-theme="dark"] .nm .nm-colbg.aim{fill:rgba(122,167,255,.18);stroke:#5f86cc}
:root[data-theme="dark"] .nm .nm-colbg.warn{fill:rgba(240,179,87,.14);stroke:#8a6a2f}
:root[data-theme="dark"] .nm .nm-colbg.full{fill:rgba(255,107,107,.14);stroke:#8b4b4b}
:root[data-theme="dark"] .nm .nm-colbg.hint{stroke:#7aa7ff}
:root[data-theme="dark"] .nm .nm-toast{background:rgba(232,236,243,.14);color:#e8ecf3;border:1px solid #3a4557}
@media (pointer:coarse){
.nm .nm-keys{display:none}
}
@media (max-width:640px){
.nm .nm-board{padding-top:56px}
.nm .nm-keys{display:none}
.nm .nm-cols{width:100%}
.nm .nm-svg{max-height:min(56dvh,520px)}
}
`;

/*
  NUMBER MERGE - drop-merge tower, 5 kolom x 8 baris.
  Mengikuti template game baru: export META + export mount(root, context).
  1. Simpan file ini sebagai number-merge.js di folder games (id = nama file).
  2. Jalankan: node tools/build-games-manifest.mjs
*/

export const META = {
    id: "number-merge",
    name: "Number Merge",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Drop blocks, merge equal numbers from every side. 100 handcrafted campaign levels, then endless from 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="15" y="37" width="18" height="8" rx="2"/><rect x="15" y="26" width="18" height="8" rx="2"/><path d="M24 22v-5"/><path d="M20.6 19.6 24 16.2l3.4 3.4"/><rect x="15" y="5" width="18" height="9" rx="2"/><text x="24" y="41" dy=".35em" font-size="6.5" font-family="inherit" text-anchor="middle" fill="currentColor" stroke="none">2</text><text x="24" y="30" dy=".35em" font-size="6.5" font-family="inherit" text-anchor="middle" fill="currentColor" stroke="none">2</text><text x="24" y="9.5" dy=".35em" font-size="7" font-weight="700" font-family="inherit" text-anchor="middle" fill="currentColor" stroke="none">4</text></svg>',
    bg: ["#e0e7ff", "#c7d2fe"],
    bestKey: "numberMergeCampaign_v1",
};

/* ================= logika murni (tanpa DOM, bisa di-unit-test) ================= */
const COLS = 5, ROWS = 8;
const CELL = 56, GAP = 6, PX = 14, TOP = 78;
const VW = 332, VH = 582;
const LEVEL_TARGETS = [128, 256, 512, 1024, 2048];
const CAMPAIGN_LEVELS = 100;
const NUMBER_MERGE_PROGRESS_KEY = "numberMergeCampaign_v1";

/* 100 handcrafted predefined campaign levels (static, in-file).
   Shape: { id, target, board[5 cols][8 rows bottom->top, 0=empty], queue:[next,next2], seed }
   Levels 1-100 load from here; 101+ uses endless generator. */
const LEVELS = [
  { id:1, target:128, board:[[64,2,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[2,4], seed:101 },
  { id:2, target:128, board:[[32,32,0,0,0,0,0,0],[16,16,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[4,2], seed:102 },
  { id:3, target:128, board:[[64,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[2,2], seed:103 },
  { id:4, target:128, board:[[16,16,8,0,0,0,0,0],[32,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[2,4], seed:104 },
  { id:5, target:128, board:[[8,8,16,0,0,0,0,0],[16,32,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[4,4,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[2,2], seed:105 },
  { id:6, target:256, board:[[128,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[2,4], seed:106 },
  { id:7, target:256, board:[[64,32,0,0,0,0,0,0],[64,32,0,0,0,0,0,0],[16,16,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[4,2], seed:107 },
  { id:8, target:256, board:[[32,16,8,0,0,0,0,0],[32,16,8,0,0,0,0,0],[64,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[2,2], seed:108 },
  { id:9, target:256, board:[[16,8,4,0,0,0,0,0],[32,16,0,0,0,0,0,0],[64,32,0,0,0,0,0,0],[32,16,8,4,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[4,2], seed:109 },
  { id:10, target:256, board:[[8,4,2,0,0,0,0,0],[16,8,4,0,0,0,0,0],[64,32,16,0,0,0,0,0],[64,32,0,0,0,0,0,0],[2,0,0,0,0,0,0,0]], queue:[2,4], seed:110 },
  { id:11, target:128, board:[[8,0,0,0,0,0,0,0],[32,8,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[2,0,0,0,0,0,0,0]], queue:[2,2], seed:2654425819 },
  { id:12, target:128, board:[[32,8,0,0,0,0,0,0],[8,4,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[8,2,0,0,0,0,0,0],[16,0,0,0,0,0,0,0]], queue:[2,2], seed:2654426858 },
  { id:13, target:128, board:[[4,16,2,0,0,0,0,0],[32,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0]], queue:[8,2], seed:2654423805 },
  { id:14, target:128, board:[[16,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0]], queue:[2,4], seed:2654424716 },
  { id:15, target:128, board:[[16,4,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0]], queue:[8,2], seed:2654421663 },
  { id:16, target:256, board:[[16,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0],[128,4,0,0,0,0,0,0],[4,0,0,0,0,0,0,0],[2,0,0,0,0,0,0,0]], queue:[4,2], seed:2654422702 },
  { id:17, target:256, board:[[8,4,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[4,2], seed:2654419633 },
  { id:18, target:256, board:[[16,4,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[2,4], seed:2654420800 },
  { id:19, target:256, board:[[64,4,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[2,2], seed:2654417747 },
  { id:20, target:256, board:[[16,8,0,0,0,0,0,0],[32,2,0,0,0,0,0,0],[4,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0]], queue:[2,2], seed:2654418786 },
  { id:21, target:256, board:[[8,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0]], queue:[2,4], seed:2654415733 },
  { id:22, target:256, board:[[0,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[2,2], seed:2654416644 },
  { id:23, target:256, board:[[16,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0]], queue:[2,4], seed:2654413591 },
  { id:24, target:256, board:[[8,4,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0]], queue:[8,2], seed:2654414630 },
  { id:25, target:256, board:[[32,16,0,0,0,0,0,0],[64,4,2,0,0,0,0,0],[128,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[4,4], seed:2654411561 },
  { id:26, target:256, board:[[16,8,0,0,0,0,0,0],[64,32,0,0,0,0,0,0],[32,8,0,0,0,0,0,0],[2,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[8,4], seed:2654412600 },
  { id:27, target:256, board:[[16,8,0,0,0,0,0,0],[64,4,0,0,0,0,0,0],[16,8,0,0,0,0,0,0],[64,4,0,0,0,0,0,0],[8,0,0,0,0,0,0,0]], queue:[4,2], seed:2654409675 },
  { id:28, target:256, board:[[32,0,0,0,0,0,0,0],[64,32,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[4,8], seed:2654410714 },
  { id:29, target:256, board:[[16,2,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0]], queue:[2,8], seed:2654407661 },
  { id:30, target:256, board:[[8,0,0,0,0,0,0,0],[128,16,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[2,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0]], queue:[2,2], seed:2654408700 },
  { id:31, target:512, board:[[8,4,0,0,0,0,0,0],[256,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[32,2,0,0,0,0,0,0]], queue:[2,2], seed:2654405519 },
  { id:32, target:512, board:[[32,8,0,0,0,0,0,0],[8,2,0,0,0,0,0,0],[256,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[32,4,0,0,0,0,0,0]], queue:[2,2], seed:2654406558 },
  { id:33, target:512, board:[[64,2,4,0,0,0,0,0],[128,16,0,0,0,0,0,0],[16,8,0,0,0,0,0,0],[128,32,0,0,0,0,0,0],[32,8,0,0,0,0,0,0]], queue:[2,2], seed:2654469025 },
  { id:34, target:512, board:[[16,4,16,0,0,0,0,0],[64,2,4,0,0,0,0,0],[32,16,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0]], queue:[4,4], seed:2654470064 },
  { id:35, target:512, board:[[64,4,0,0,0,0,0,0],[128,16,0,0,0,0,0,0],[16,8,0,0,0,0,0,0],[64,16,0,0,0,0,0,0],[32,4,0,0,0,0,0,0]], queue:[4,2], seed:2654466115 },
  { id:36, target:512, board:[[8,0,0,0,0,0,0,0],[128,8,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[2,4], seed:2654467154 },
  { id:37, target:512, board:[[8,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[2,2], seed:2654464101 },
  { id:38, target:512, board:[[64,2,0,0,0,0,0,0],[2,32,0,0,0,0,0,0],[32,4,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[2,8], seed:2654465140 },
  { id:39, target:512, board:[[64,4,0,0,0,0,0,0],[4,8,0,0,0,0,0,0],[128,4,0,0,0,0,0,0],[4,8,0,0,0,0,0,0],[64,0,0,0,0,0,0,0]], queue:[2,2], seed:2654461959 },
  { id:40, target:512, board:[[16,4,0,0,0,0,0,0],[128,16,0,0,0,0,0,0],[32,8,0,0,0,0,0,0],[16,4,0,0,0,0,0,0],[32,16,0,0,0,0,0,0]], queue:[2,2], seed:2654462998 },
  { id:41, target:512, board:[[16,8,0,0,0,0,0,0],[64,16,0,0,0,0,0,0],[32,2,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[4,4], seed:2654459929 },
  { id:42, target:512, board:[[32,16,2,0,0,0,0,0],[4,0,0,0,0,0,0,0],[128,16,0,0,0,0,0,0],[4,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[4,8], seed:2654460968 },
  { id:43, target:512, board:[[16,8,0,0,0,0,0,0],[128,2,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[2,4], seed:2654457915 },
  { id:44, target:512, board:[[64,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[16,8,0,0,0,0,0,0],[8,4,0,0,0,0,0,0]], queue:[4,2], seed:2654459082 },
  { id:45, target:512, board:[[16,4,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0]], queue:[4,2], seed:2654456029 },
  { id:46, target:512, board:[[16,0,0,0,0,0,0,0],[8,16,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0],[32,8,0,0,0,0,0,0]], queue:[8,4], seed:2654457068 },
  { id:47, target:512, board:[[0,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[32,8,2,0,0,0,0,0]], queue:[8,2], seed:2654454015 },
  { id:48, target:512, board:[[0,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[4,8], seed:2654454926 },
  { id:49, target:512, board:[[16,8,0,0,0,0,0,0],[128,16,0,0,0,0,0,0],[2,0,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[2,2], seed:2654451857 },
  { id:50, target:512, board:[[8,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[16,2,0,0,0,0,0,0],[32,8,0,0,0,0,0,0]], queue:[2,4], seed:2654452896 },
  { id:51, target:1024, board:[[128,0,0,0,0,0,0,0],[512,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[128,2,0,0,0,0,0,0],[64,16,0,0,0,0,0,0]], queue:[2,2], seed:2654449843 },
  { id:52, target:1024, board:[[32,2,0,0,0,0,0,0],[256,32,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[16,4,0,0,0,0,0,0]], queue:[2,4], seed:2654451010 },
  { id:53, target:1024, board:[[128,32,2,0,0,0,0,0],[256,64,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[256,64,0,0,0,0,0,0],[64,16,0,0,0,0,0,0]], queue:[8,8], seed:2654447957 },
  { id:54, target:1024, board:[[64,8,0,0,0,0,0,0],[32,2,0,0,0,0,0,0],[512,8,0,0,0,0,0,0],[64,16,0,0,0,0,0,0],[32,8,0,0,0,0,0,0]], queue:[4,4], seed:2654448996 },
  { id:55, target:1024, board:[[64,16,2,0,0,0,0,0],[128,32,0,0,0,0,0,0],[64,8,0,0,0,0,0,0],[128,32,0,0,0,0,0,0],[32,16,0,0,0,0,0,0]], queue:[2,2], seed:2654445943 },
  { id:56, target:1024, board:[[64,0,0,0,0,0,0,0],[32,16,0,0,0,0,0,0],[64,8,4,0,0,0,0,0],[32,4,0,0,0,0,0,0],[16,8,0,0,0,0,0,0]], queue:[2,2], seed:2654446854 },
  { id:57, target:1024, board:[[64,0,0,0,0,0,0,0],[512,16,0,0,0,0,0,0],[32,64,0,0,0,0,0,0],[256,4,0,0,0,0,0,0],[16,8,0,0,0,0,0,0]], queue:[8,2], seed:2654443785 },
  { id:58, target:1024, board:[[32,64,0,0,0,0,0,0],[64,8,0,0,0,0,0,0],[256,32,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[64,2,0,0,0,0,0,0]], queue:[2,8], seed:2654444824 },
  { id:59, target:1024, board:[[128,32,0,0,0,0,0,0],[512,4,0,0,0,0,0,0],[32,16,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0]], queue:[2,4], seed:2654441771 },
  { id:60, target:1024, board:[[64,32,0,0,0,0,0,0],[16,64,0,0,0,0,0,0],[256,4,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0]], queue:[2,16], seed:2654442810 },
  { id:61, target:1024, board:[[64,4,0,0,0,0,0,0],[256,8,0,0,0,0,0,0],[64,32,0,0,0,0,0,0],[128,8,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[8,2], seed:2654439885 },
  { id:62, target:1024, board:[[32,16,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[64,32,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[2,16], seed:2654440924 },
  { id:63, target:1024, board:[[32,4,0,0,0,0,0,0],[128,32,0,0,0,0,0,0],[64,8,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[4,4], seed:2654437871 },
  { id:64, target:1024, board:[[64,32,0,0,0,0,0,0],[32,16,0,0,0,0,0,0],[512,2,0,0,0,0,0,0],[64,32,0,0,0,0,0,0],[4,0,0,0,0,0,0,0]], queue:[2,2], seed:2654438910 },
  { id:65, target:1024, board:[[64,4,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0]], queue:[2,2], seed:2654370177 },
  { id:66, target:1024, board:[[2,64,0,0,0,0,0,0],[64,32,0,0,0,0,0,0],[32,0,0,0,0,0,0,0],[128,8,0,0,0,0,0,0],[32,4,0,0,0,0,0,0]], queue:[2,2], seed:2654371216 },
  { id:67, target:1024, board:[[8,2,32,0,0,0,0,0],[32,128,16,0,0,0,0,0],[128,16,4,0,0,0,0,0],[256,32,0,0,0,0,0,0],[64,16,0,0,0,0,0,0]], queue:[4,8], seed:2654368163 },
  { id:68, target:1024, board:[[128,2,0,0,0,0,0,0],[32,8,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[8,4], seed:2654369202 },
  { id:69, target:1024, board:[[64,16,0,0,0,0,0,0],[16,8,0,0,0,0,0,0],[64,16,0,0,0,0,0,0],[4,0,0,0,0,0,0,0],[64,16,0,0,0,0,0,0]], queue:[16,8], seed:2654369349 },
  { id:70, target:1024, board:[[32,0,0,0,0,0,0,0],[256,32,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[16,32,0,0,0,0,0,0],[64,0,0,0,0,0,0,0]], queue:[2,2], seed:2654366292 },
  { id:71, target:1024, board:[[64,4,8,0,0,0,0,0],[4,16,0,0,0,0,0,0],[128,8,0,0,0,0,0,0],[16,4,0,0,0,0,0,0],[64,2,0,0,0,0,0,0]], queue:[2,2], seed:2654367335 },
  { id:72, target:1024, board:[[64,4,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[4,0,0,0,0,0,0,0]], queue:[4,2], seed:2654364278 },
  { id:73, target:1024, board:[[32,8,0,0,0,0,0,0],[8,4,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0]], queue:[2,2], seed:2654365305 },
  { id:74, target:1024, board:[[128,32,8,4,0,0,0,0],[64,2,16,0,0,0,0,0],[32,16,2,0,0,0,0,0],[128,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0]], queue:[2,2], seed:2654362120 },
  { id:75, target:1024, board:[[32,0,0,0,0,0,0,0],[512,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0]], queue:[2,2], seed:2654363163 },
  { id:76, target:2048, board:[[128,32,16,0,0,0,0,0],[256,64,0,0,0,0,0,0],[32,16,0,0,0,0,0,0],[256,64,0,0,0,0,0,0],[128,8,0,0,0,0,0,0]], queue:[4,2], seed:2654341764 },
  { id:77, target:2048, board:[[2,8,4,0,0,0,0,0],[512,128,8,0,0,0,0,0],[128,32,2,0,0,0,0,0],[32,4,0,0,0,0,0,0],[16,0,0,0,0,0,0,0]], queue:[2,4], seed:2654342807 },
  { id:78, target:2048, board:[[128,16,0,0,0,0,0,0],[512,256,0,0,0,0,0,0],[256,8,0,0,0,0,0,0],[128,64,0,0,0,0,0,0],[64,32,0,0,0,0,0,0]], queue:[8,2], seed:2654358220 },
  { id:79, target:2048, board:[[128,0,0,0,0,0,0,0],[256,0,0,0,0,0,0,0],[512,16,2,0,0,0,0,0],[64,32,8,0,0,0,0,0],[32,64,4,0,0,0,0,0]], queue:[2,2], seed:2654359263 },
  { id:80, target:2048, board:[[256,8,0,0,0,0,0,0],[16,256,32,0,0,0,0,0],[256,64,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[16,2,32,0,0,0,0,0]], queue:[4,2], seed:2654356206 },
  { id:81, target:2048, board:[[64,32,16,0,0,0,0,0],[32,0,0,0,0,0,0,0],[256,2,0,0,0,0,0,0],[64,32,0,0,0,0,0,0],[32,4,0,0,0,0,0,0]], queue:[4,2], seed:2654290850 },
  { id:82, target:2048, board:[[128,32,16,2,0,0,0,0],[32,256,8,0,0,0,0,0],[256,32,16,0,0,0,0,0],[128,16,8,0,0,0,0,0],[64,32,16,0,0,0,0,0]], queue:[4,4], seed:2654401370 },
  { id:83, target:2048, board:[[64,32,0,0,0,0,0,0],[256,4,0,0,0,0,0,0],[128,64,0,0,0,0,0,0],[256,32,0,0,0,0,0,0],[128,16,0,0,0,0,0,0]], queue:[2,2], seed:2654344006 },
  { id:84, target:2048, board:[[128,64,4,0,0,0,0,0],[256,8,2,0,0,0,0,0],[128,4,0,0,0,0,0,0],[512,64,0,0,0,0,0,0],[128,8,0,0,0,0,0,0]], queue:[2,4], seed:2654352034 },
  { id:85, target:2048, board:[[32,8,0,0,0,0,0,0],[512,32,0,0,0,0,0,0],[16,4,0,0,0,0,0,0],[256,2,0,0,0,0,0,0],[4,0,0,0,0,0,0,0]], queue:[4,2], seed:2654341976 },
  { id:86, target:2048, board:[[64,16,64,8,0,0,0,0],[256,64,32,0,0,0,0,0],[32,8,0,0,0,0,0,0],[512,128,0,0,0,0,0,0],[32,2,0,0,0,0,0,0]], queue:[16,2], seed:2654350148 },
  { id:87, target:2048, board:[[64,8,4,0,0,0,0,0],[128,32,0,0,0,0,0,0],[256,8,0,0,0,0,0,0],[64,32,0,0,0,0,0,0],[32,16,0,0,0,0,0,0]], queue:[2,2], seed:2654339962 },
  { id:88, target:2048, board:[[128,8,16,0,0,0,0,0],[2,64,4,0,0,0,0,0],[256,4,0,0,0,0,0,0],[32,16,0,0,0,0,0,0],[128,2,0,0,0,0,0,0]], queue:[2,4], seed:2654348134 },
  { id:89, target:2048, board:[[256,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[256,8,2,0,0,0,0,0],[64,16,8,0,0,0,0,0],[16,8,4,0,0,0,0,0]], queue:[2,2], seed:2654403356 },
  { id:90, target:2048, board:[[128,4,0,0,0,0,0,0],[256,32,0,0,0,0,0,0],[64,8,0,0,0,0,0,0],[256,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0]], queue:[2,2], seed:2654404399 },
  { id:91, target:2048, board:[[16,8,0,0,0,0,0,0],[512,4,0,0,0,0,0,0],[8,0,0,0,0,0,0,0],[256,0,0,0,0,0,0,0],[32,0,0,0,0,0,0,0]], queue:[4,4], seed:2654394341 },
  { id:92, target:2048, board:[[64,16,8,0,0,0,0,0],[16,4,0,0,0,0,0,0],[256,2,0,0,0,0,0,0],[4,0,0,0,0,0,0,0],[16,8,0,0,0,0,0,0]], queue:[2,8], seed:2654402497 },
  { id:93, target:2048, board:[[64,32,4,8,0,0,0,0],[32,64,2,0,0,0,0,0],[128,32,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[128,0,0,0,0,0,0,0]], queue:[4,16], seed:2654399440 },
  { id:94, target:2048, board:[[16,4,0,0,0,0,0,0],[256,16,0,0,0,0,0,0],[8,4,0,0,0,0,0,0],[512,16,0,0,0,0,0,0],[32,2,0,0,0,0,0,0]], queue:[4,2], seed:2654341948 },
  { id:95, target:2048, board:[[64,0,0,0,0,0,0,0],[256,2,0,0,0,0,0,0],[64,8,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[64,0,0,0,0,0,0,0]], queue:[4,2], seed:2654343119 },
  { id:96, target:2048, board:[[64,0,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[16,0,0,0,0,0,0,0],[64,32,0,0,0,0,0,0],[32,4,8,0,0,0,0,0]], queue:[8,8], seed:2654340062 },
  { id:97, target:2048, board:[[64,0,0,0,0,0,0,0],[256,0,0,0,0,0,0,0],[16,4,0,0,0,0,0,0],[128,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]], queue:[4,2], seed:2654388155 },
  { id:98, target:2048, board:[[64,16,0,0,0,0,0,0],[32,4,0,0,0,0,0,0],[256,16,0,0,0,0,0,0],[64,0,0,0,0,0,0,0],[8,0,0,0,0,0,0,0]], queue:[16,2], seed:2654403568 },
  { id:99, target:2048, board:[[32,8,4,0,0,0,0,0],[64,32,8,0,0,0,0,0],[16,4,2,0,0,0,0,0],[32,16,0,0,0,0,0,0],[128,32,0,0,0,0,0,0]], queue:[2,2], seed:2654282881 },
  { id:100, target:2048, board:[[128,2,0,0,0,0,0,0],[64,4,0,0,0,0,0,0],[256,16,4,0,0,0,0,0],[16,8,0,0,0,0,0,0],[128,4,0,0,0,0,0,0]], queue:[4,2], seed:2654382188 },
];
const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

const colX = (c) => PX + c * (CELL + GAP);
const rowY = (r) => TOP + (ROWS - 1 - r) * (CELL + GAP);

const COLORS = {
    2: "#eef2ff", 4: "#e0e7ff", 8: "#c7d2fe", 16: "#a5b4fc", 32: "#818cf8",
    64: "#6366f1", 128: "#4f46e5", 256: "#4338ca", 512: "#3730a3",
    1024: "#312e81", 2048: "#f59e0b",
};
const colorOf = (v) => COLORS[v] || "#0f172a";
const inkOf = (v) => (v <= 16 ? "#312e81" : "#ffffff");
const fsOf = (v) => (v < 100 ? 21 : v < 1000 ? 17 : v < 10000 ? 14 : 12);

/* PRNG mulberry32 dengan state eksternal (serializable utk Firebase). */
function stepRng(seed) {
    const a = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return { r: ((t ^ (t >>> 14)) >>> 0) / 4294967296, s: a };
}
function spawnFrom(r) { return r < 0.55 ? 2 : r < 0.85 ? 4 : r < 0.97 ? 8 : 16; }

/* Board: array 5 kolom x 8 baris, baris 0 = paling bawah, 0 = kosong.
   (0 dipakai, bukan null, agar aman saat disimpan ke Firebase.) */
function emptyBoard() {
    const b = [];
    for (let c = 0; c < COLS; c++) b.push(new Array(ROWS).fill(0));
    return b;
}
function height(b, c) { let h = 0; while (h < ROWS && b[c][h] !== 0) h++; return h; }
function maxTile(b) { let m = 0; for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (b[c][r] > m) m = b[c][r]; return m; }
function allFull(b) { for (let c = 0; c < COLS; c++) if (height(b, c) < ROWS) return false; return true; }

/* Flood-fill 4 arah: semua balok bernilai sama yang tersambung. */
function groupAt(b, c, r) {
    const v = b[c][r];
    if (!v) return [];
    const seen = new Set([c + "," + r]);
    const stack = [[c, r]];
    const out = [[c, r]];
    while (stack.length) {
        const cur = stack.pop();
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const d of dirs) {
            const nx = cur[0] + d[0], ny = cur[1] + d[1], k = nx + "," + ny;
            if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS || seen.has(k)) continue;
            if (b[nx][ny] === v) { seen.add(k); out.push([nx, ny]); stack.push([nx, ny]); }
        }
    }
    return out;
}
function compactBoard(b) {
    for (let c = 0; c < COLS; c++) {
        const vals = [];
        for (let r = 0; r < ROWS; r++) if (b[c][r] !== 0) vals.push(b[c][r]);
        for (let r = 0; r < ROWS; r++) b[c][r] = r < vals.length ? vals[r] : 0;
    }
}

/* Jatuhkan v ke kolom c. Balok baru bergabung dengan SEMUA balok sama
   yang tersambung (atas/bawah/kiri/kanan): tiap balok sama menggandakan
   nilai (n balok -> v * 2^(n-1)). Hasil merge jatuh ke sel terendah,
   gravity diterapkan, lalu cascade dicek lagi di posisi balok hasil. */
function resolveDrop(board, c, v) {
    const b = board.map((col) => col.slice());
    const L = height(b, c);
    if (L >= ROWS) return { board: b, overflow: true, gained: 0, chain: 0, landing: L, merges: [], final: null };
    b[c][L] = v;
    let pc = c, pr = L, gained = 0, chain = 0;
    const merges = [];
    for (let guard = 0; guard < 40; guard++) {
        const g = groupAt(b, pc, pr);
        if (g.length < 2) break;
        const nv = b[pc][pr] * Math.pow(2, g.length - 1);
        let tc = g[0][0], tr = g[0][1];
        for (const cell of g) {
            if (cell[1] < tr || (cell[1] === tr && Math.abs(cell[0] - pc) < Math.abs(tc - pc))) { tc = cell[0]; tr = cell[1]; }
        }
        for (const cell of g) b[cell[0]][cell[1]] = 0;
        b[tc][tr] = nv;
        gained += nv; chain++;
        merges.push({ c: tc, r: tr, v: nv, n: g.length });
        let below = 0;
        for (let y = 0; y < tr; y++) if (b[tc][y] !== 0) below++;
        compactBoard(b);
        pc = tc; pr = below;
    }
    return { board: b, overflow: false, gained, chain, landing: L, merges, final: { c: pc, r: pr } };
}

/* Heuristik utk bot, hint, dan generator level. */
function evalMove(b, c, v, target) {
    if (height(b, c) >= ROWS) return null;
    const res = resolveDrop(b, c, v);
    const hs = [];
    for (let i = 0; i < COLS; i++) hs.push(height(res.board, i));
    let mx = 0, sum = 0, smooth = 0;
    for (let i = 0; i < COLS; i++) {
        mx = Math.max(mx, hs[i]); sum += hs[i];
        if (i) smooth += Math.abs(hs[i] - hs[i - 1]);
    }
    let score = res.gained * 6 - mx * 8 - sum * 1.2 - smooth * 1.5 - Math.abs(c - 2) * 0.3;
    if (allFull(res.board)) score -= 2000;
    if (maxTile(res.board) >= target) score += 100000;
    return { c, score, res };
}
function bestMove(b, v, target) {
    let best = null;
    for (let c = 0; c < COLS; c++) {
        const e = evalMove(b, c, v, target);
        if (e && (!best || e.score > best.score)) best = e;
    }
    return best;
}
function hashBoard(b) {
    let h = 5381;
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) h = (Math.imul(h, 33) ^ b[c][r]) >>> 0;
    return h;
}

/* ---- Generator level acak yang DIJAMIN bisa diselesaikan ----
   Simulasikan permainan greedy dari papan kosong dengan seed tertentu
   sampai target tercapai; rekam semua drop sebagai "witness solution".
   Level = papan setelah sebagian witness dijalankan; sisa witness +
   antrean spawn deterministik membuktikan level pasti bisa diselesaikan. */
function simLevel(seed, target) {
    let rs = seed | 0;
    let b = emptyBoard();
    const steps = [];
    for (let m = 0; m < 650; m++) {
        const s1 = stepRng(rs); rs = s1.s;
        const v = spawnFrom(s1.r);
        const opts = [];
        for (let c = 0; c < COLS; c++) { const e = evalMove(b, c, v, target); if (e) opts.push(e); }
        if (!opts.length) return null;
        const s2 = stepRng(rs); rs = s2.s;
        let pick;
        if (s2.r < 0.9) { pick = opts[0]; for (const o of opts) if (o.score > pick.score) pick = o; }
        else { const s3 = stepRng(rs); rs = s3.s; pick = opts[Math.floor(s3.r * opts.length) % opts.length]; }
        steps.push({ c: pick.c, v, h: hashBoard(b) });
        b = pick.res.board;
        if (maxTile(b) >= target) return steps;
    }
    return null;
}
function buildLevel(steps, cut, target) {
    let b = emptyBoard();
    for (let i = 0; i < cut; i++) b = resolveDrop(b, steps[i].c, steps[i].v).board;
    const witness = steps.slice(cut);
    const queue = [witness[0].v, witness.length > 1 ? witness[1].v : 2];
    return { board: b, witness, queue, spawnPtr: 2, target };
}
/* Fallback deterministik (selalu solvable): 8 -> 16 -> 32 -> 64 -> 128. */
function ladderSteps() {
    const raw = [[2, 8], [2, 16], [2, 32], [2, 64]];
    let b = emptyBoard();
    const out = [];
    for (const s of raw) { out.push({ c: s[0], v: s[1], h: hashBoard(b) }); b = resolveDrop(b, s[0], s[1]).board; }
    return out;
}
function genLevel(seed, level) {
    const want = Math.min(level - 1, LEVEL_TARGETS.length - 1);
    for (let ti = want; ti >= 0; ti--) {
        const tries = ti === want ? 24 : 10;
        for (let k = 0; k < tries; k++) {
            const steps = simLevel((seed + k * 7919 + ti * 104729) >>> 0, LEVEL_TARGETS[ti]);
            if (steps) {
                const frac = Math.min(0.5, Math.max(0.12, 0.5 - level * 0.04));
                const cut = Math.min(steps.length - 1, Math.floor(steps.length * frac));
                return buildLevel(steps, cut, LEVEL_TARGETS[ti]);
            }
        }
    }
    return buildLevel(ladderSteps(), 0, 128);
}

/* ================= mount (template game baru) ================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"number-merge"), GAME_CSS);
    const { onExit = () => { }, category = META.category } = context;
    let state = null;
    let overlay = "start"; /* main phase: start | wait | over | null */
    let cheatsOpen = false, helpOpen = true, paused = false;
    let aim = 2, eraseMode = false, hoverCell = null, hintCol = -1;
    let seenMove = -1, prevStatus = "", mounted = true;
    const PROGRESS_SCHEMA = 1;
    function freshProgress() { return { schema: PROGRESS_SCHEMA, bestScore: 0, bestLevel: 1 }; }
    function loadProgress() {
        try {
            const raw = JSON.parse(localStorage.getItem(NUMBER_MERGE_PROGRESS_KEY) || "{}");
            if (raw && raw.schema === PROGRESS_SCHEMA) {
                return {
                    schema: PROGRESS_SCHEMA,
                    bestScore: Math.max(0, Number(raw.bestScore) || 0),
                    bestLevel: Math.max(1, Math.min(CAMPAIGN_LEVELS + 999, Math.floor(Number(raw.bestLevel) || 1))),
                };
            }
        } catch (e) { }
        return freshProgress();
    }
    function saveProgress(p) {
        try { localStorage.setItem(NUMBER_MERGE_PROGRESS_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA })); } catch (e) { }
    }
    let progress = loadProgress();
    let storedBest = progress.bestScore;
    try { localStorage.setItem("number-merge-help-seen", "1"); } catch (e) { /* storage blocked */ }
    const timers = [], offs = [], pending = [];
    let botTimer = 0, toastTimer = 0, holdTimer = 0, holdIval = 0;

    const modalOpen = () => Boolean(overlay) || cheatsOpen || helpOpen || paused;
    const cancel = (t) => { clearTimeout(t); const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); };
    /* Pausable delay: while paused, callbacks are stashed and replayed on resume. */
    const later = (fn, ms) => {
        if (paused) { pending.push({ fn, ms }); return 0; }
        const t = setTimeout(() => {
            const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1);
            if (!mounted) return;
            if (paused) pending.push({ fn, ms }); else fn();
        }, ms);
        timers.push(t); return t;
    };
    const clearTimers = () => { timers.forEach(clearTimeout); timers.length = 0; pending.length = 0; toastTimer = 0; };

    /* ---------- shell + gaya minimal (scoped .nm-game) ---------- */  const kitUI = createGameShell(root, {
    prefix: "nm",
    boardClass: "nm-board",
    category: context.category || META.category,
    hud: { },
    info: [
    { raw: "<div class=\"nm-chips\" data-chips=\"\"></div>" }
    ],
    controls: [
    { label: "Modes", attrs: "type=\"button\" data-act=\"menu\"" }
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        board.insertAdjacentHTML("beforeend",
          '<svg class="nm-svg" data-svg="" viewBox="0 0 332 582" role="img" aria-label="Number Merge tower">' +
          '<g data-g="cols"></g><g data-g="tiles"></g><g data-g="fx"></g></svg>' +
          '<div class="nm-toast" data-toast="" hidden="" aria-live="polite"></div>' +
          '<div class="nm-cols">' +
          '<button class="gui-btn nm-btn" type="button" data-act="col" data-c="0">1</button>' +
          '<button class="gui-btn nm-btn" type="button" data-act="col" data-c="1">2</button>' +
          '<button class="gui-btn nm-btn" type="button" data-act="col" data-c="2">3</button>' +
          '<button class="gui-btn nm-btn" type="button" data-act="col" data-c="3">4</button>' +
          '<button class="gui-btn nm-btn" type="button" data-act="col" data-c="4">5</button>' +
          '</div>' +
          '<p class="nm-keys">Hover to aim, click to drop, scroll to switch column<br>' +
          '<span class="nm-kbd">←</span> <span class="nm-kbd">→</span> aim · <span class="nm-kbd">Space</span> drop · <span class="nm-kbd">1–5</span> column · <span class="nm-kbd">G</span> hint · <span class="nm-kbd">U</span> undo · <span class="nm-kbd">H</span> help · <span class="nm-kbd">C</span> cheats · <span class="nm-kbd">P</span> pause · <span class="nm-kbd">R</span> restart</p>'
        );
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [

        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        body: "",
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    start: {
      title: "start",
      body: "",
    },
    wait: {
      title: "wait",
      body: "",
    },
    over: {
      title: "over",
      body: "",
    }
    },
  pad: {
    build(padEl, { mk }) {
      
      padEl.insertAdjacentHTML("beforeend",
        '<button class="gui-btn nm-btn" type="button" data-act="pad-left" aria-label="Aim left">' + iconSVG("arrowLeft", { size: 18 }) + '</button>' +
        '<button class="gui-btn gui-primary nm-btn primary drop" type="button" data-act="drop">' + iconSVG("arrowDown", { size: 18 }) + '<span class="nm-btn-label">Drop</span></button>' +
        '<button class="gui-btn nm-btn" type="button" data-act="pad-right" aria-label="Aim right">' + iconSVG("arrowRight", { size: 18 }) + '</button>'
      );
    },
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
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("nm-btn-label"));


    /* ---------- referensi DOM ---------- */
    const $ = (s, r) => (r || root).querySelector(s);
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs, parent) => {
        const el = document.createElementNS(NS, tag);
        for (const k in attrs) el.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(el);
        return el;
    };
    const gameEl = kitUI.app;
    const svg = $("[data-svg]");
    const gCols = $('[data-g="cols"]'), gTiles = $('[data-g="tiles"]'), gFx = $('[data-g="fx"]');
    const chipsEl = $("[data-chips]"), toastEl = $("[data-toast]");
    const ov = {};
    for (const key of ["start", "wait", "over", "cheat", "help", "pause"]) {
        const el = $('[data-ov="' + key + '"]');
        const card = el ? el.querySelector(".gui-card") : null;
        ov[key] = { el, card };
    }
    const toolMenu = $('[data-act="menu"]');
    const toolCheats = $('[data-cheats]') || $('[data-ui-action="cheats"]');
    const toolRestart = $('[data-restart]') || $('[data-ui-action="restart"]');
    const toolPause = $('[data-pause]') || $('[data-ui-action="pause"]');
    const padBtns = root.querySelectorAll('[data-act="pad-left"],[data-act="pad-right"],[data-act="drop"],[data-act="col"]');

    /* ---------- util kecil ---------- */
    const canMove = () => Boolean(state) && state.status === "playing" && !modalOpen();
    function toast(msg) {
        if (toastTimer) { cancel(toastTimer); toastTimer = 0; }
        toastEl.textContent = msg;
        toastEl.hidden = false;
        toastTimer = later(() => { toastEl.hidden = true; toastTimer = 0; }, 1900);
    }

    /* ---------- state (serializable, host = otoritas) ---------- */
    function drawSpawn(st) {
        if (st.mode === "level" && st.spawnPtr < st.witness.length) {
            const v = st.witness[st.spawnPtr].v; st.spawnPtr++; return v;
        }
        const s = stepRng(st.rng); st.rng = s.s; return spawnFrom(s.r);
    }
    function resetMatch(st) {
        st.scores = [0, 0]; st.moves = 0; st.outcome = ""; st.winner = null;
        st.cheated = false; st.history = []; st.lastMove = null; st.status = "playing";
        st.turn = 0;
        st.rng = (Math.random() * 0x7fffffff) | 0;
        if (st.mode === "level") {
            st.board = emptyBoard(); st.witness = []; st.spawnPtr = 0; st.queue = [2, 2];
            st.status = "generating"; return;
        }
        st.board = emptyBoard(); st.witness = []; st.spawnPtr = 0; st.target = 2048;
        st.queue = [drawSpawn(st), drawSpawn(st)];
        st.best = Math.max(st.queue[0], st.queue[1]);
    }
    function freshSession(m) {
        const seed = (Math.random() * 0x7fffffff) | 0;
        const startLevel = m === "level" ? Math.max(1, Math.min(progress.bestLevel || 1, CAMPAIGN_LEVELS + 1)) : 1;
        const st = {
            v: 1, mode: m, level: startLevel, seed, target: 2048, board: emptyBoard(),
            queue: [2, 2], rng: seed, spawnPtr: 0, witness: [],
            turn: 0, scores: [0, 0], status: "playing",
            outcome: "", winner: null, best: 2, moves: 0, cheated: false,
            history: [], lastMove: null,
        };
        resetMatch(st);
        return st;
    }
    function loadCampaignLevel(levelNum) {
        const def = LEVEL_BY_ID[levelNum] || LEVELS[levelNum - 1];
        if (!def) return null;
        return {
            board: def.board.map((col) => col.slice()),
            target: def.target,
            queue: def.queue.slice(),
            seed: (def.seed >>> 0),
            witness: [],
            spawnPtr: 0,
        };
    }
    function applyLevelGen(st) {
        if (st.level <= CAMPAIGN_LEVELS) {
            const data = loadCampaignLevel(st.level);
            if (data) {
                st.board = data.board;
                st.witness = data.witness;
                st.spawnPtr = data.spawnPtr;
                st.target = data.target;
                st.rng = data.seed;
                st.queue = data.queue.length >= 2 ? data.queue.slice(0, 2) : [drawSpawn(st), drawSpawn(st)];
                st.status = "playing";
                st.best = Math.max(maxTile(st.board), st.queue[0], st.queue[1]);
                return;
            }
        }
        // 101+ endless: fair/playable generated level with witness proof
        const gen = genLevel((st.seed ^ Math.imul(st.level, 2654435761)) >>> 0, st.level);
        st.board = gen.board;
        st.witness = gen.witness;
        st.queue = gen.queue.slice();
        st.spawnPtr = gen.spawnPtr;
        st.target = gen.target || 2048;
        st.rng = (st.seed ^ Math.imul(st.level, 2654435761)) >>> 0;
        st.status = "playing";
        st.best = Math.max(maxTile(st.board), st.queue[0], st.queue[1]);
    }
    function ensureLevelLoaded() {
        if (state && state.status === "generating") {
            const st = state;
            overlay = "wait"; renderOverlay();
            later(() => {
                if (state !== st || st.status !== "generating") return;
                applyLevelGen(st); overlay = null; publish();
            }, 30);
        }
    }
    function pushHistory() {
        if (!state) return;
        state.history.push({
            board: state.board.map((col) => col.slice()), queue: state.queue.slice(),
            rng: state.rng, spawnPtr: state.spawnPtr, scores: state.scores.slice(),
            turn: state.turn, best: state.best, moves: state.moves,
        });
        if (state.history.length > 12) state.history.shift();
    }
    function persistProgress() {
        if (!state) return;
        if (state.cheated) return;
        let changed = false;
        if (state.scores[0] > progress.bestScore) {
            progress.bestScore = state.scores[0];
            storedBest = progress.bestScore;
            changed = true;
        }
        if (state.status === "over" && state.outcome === "target" && state.mode === "level") {
            const cleared = state.level;
            if (cleared >= progress.bestLevel) {
                progress.bestLevel = Math.min(CAMPAIGN_LEVELS + 999, cleared + 1);
                changed = true;
            }
        }
        if (changed) saveProgress(progress);
    }
    function publish() {
        renderAll();
    }
    function hintSuggest() {
        if (state.mode === "level") {
            const h = hashBoard(state.board);
            for (const s of state.witness) if (s.h === h && s.v === state.queue[0]) return s.c;
        }
        const m = bestMove(state.board, state.queue[0], state.target);
        return m ? m.c : aim;
    }

    /* ---------- rendering ---------- */
    const chip = (label, val) => '<span class="nm-chip">' + label + " <b>" + val + "</b></span>";
    function renderHud() {
        let html = "";
        if (!state) {
            html = chip("Score", 0) + chip("Best", storedBest) + chip("Campaign", progress.bestLevel > CAMPAIGN_LEVELS ? "101+" : Math.min(progress.bestLevel, CAMPAIGN_LEVELS) + "/" + CAMPAIGN_LEVELS);
        } else {
            if (state.mode === "level") {
                const lvLabel = state.level > CAMPAIGN_LEVELS ? "Endless " + state.level : state.level + "/" + CAMPAIGN_LEVELS;
                html += chip("Level", lvLabel);
            }
            html += chip("Score", state.scores[0]);
            html += state.mode === "level" ? chip("Goal", state.target) : chip("Best", Math.max(storedBest, state.scores[0]));
        }
        if (state) html += '<span class="nm-chip">Next <b class="nm-nextval" style="background:' + colorOf(state.queue[1]) + ";color:" + inkOf(state.queue[1]) + '">' + state.queue[1] + "</b></span>";
        if (state && state.cheated) html += '<span class="nm-badge">cheats</span>';
        html += '<span class="nm-chip nm-status"><i class="nm-dot"></i>' + statusText() + "</span>";
        if (helpOpen || cheatsOpen || paused) {
            html += '<span class="nm-chip nm-state">' + (helpOpen ? "Guide" : cheatsOpen ? "Cheats" : "Paused") + "</span>";
        }
        chipsEl.innerHTML = html;
        if (toolMenu) toolMenu.hidden = false;
        if (toolCheats) { toolCheats.hidden = false; toolCheats.classList.toggle("on", cheatsOpen); }
        if (toolRestart) toolRestart.disabled = !state;
        if (toolPause) {
            toolPause.disabled = !state;
            const label = toolPause.querySelector(".gui-btn-label, .nm-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            toolPause.setAttribute("aria-label", paused ? "Resume" : "Pause");
            toolPause.title = paused ? "Resume (P)" : "Pause (P)";
        }
    }
    function overTitle() {
        if (!state) return "Game over";
        if (state.outcome === "target") return state.mode === "level" ? "Level clear!" : "You win!";
        return "Game over";
    }
    function overReason() {
        if (state.outcome === "target") return "You built the " + state.target + " tile.";
        if (state.outcome === "overflow") return "A block overflowed above the top row.";
        return "The tower is completely full.";
    }
    function statusText() {
        let t = "Ready";
        if (!state) t = "Pick a mode";
        else if (state.status === "generating") t = "Generating level";
        else if (state.status === "over") t = overTitle();
        else if (state.mode === "level") {
            if (state.level > CAMPAIGN_LEVELS) t = "Endless " + state.level + " - build " + state.target;
            else t = "Level " + state.level + "/" + CAMPAIGN_LEVELS + " - build " + state.target;
        }
        else t = "Build the " + state.target + " tile";
        if (eraseMode) t = "Erase: tap a block (Esc to cancel)";
        return t;
    }
    function renderBoard(animate) {
        gCols.innerHTML = ""; gTiles.innerHTML = ""; gFx.innerHTML = "";
        const b = state ? state.board : emptyBoard();
        const playing = Boolean(state) && state.status === "playing";
        const mine = canMove();
        const lm = animate && state ? state.lastMove : null;
        for (let c = 0; c < COLS; c++) {
            const h = height(b, c);
            let cls = "nm-colbg";
            if (h >= ROWS) cls += " full";
            else if (h >= ROWS - 1) cls += " warn";
            else if (playing && mine && c === aim && !eraseMode) cls += " aim";
            if (c === hintCol) cls += " hint";
            mk("rect", { x: colX(c) - 3, y: TOP - 3, width: CELL + 6, height: ROWS * CELL + (ROWS - 1) * GAP + 6, rx: 10, class: cls }, gCols);
        }
        for (let c = 0; c < COLS; c++) {
            for (let r = 0; r < ROWS; r++) {
                const v = b[c][r];
                if (!v) continue;
                let cls = "nm-tile", style = null;
                if (lm && !lm.overflow) {
                    if (lm.merges && lm.merges.length) {
                        const m = lm.merges[lm.merges.length - 1];
                        if (m.c === c && m.r === r) cls += " nm-pop";
                    } else if (lm.c === c && lm.r === r) {
                        cls += " nm-fall"; style = "--dy:" + (12 - rowY(r)) + "px";
                    }
                }
                const g = mk("g", { class: cls }, gTiles);
                if (style) g.setAttribute("style", style);
                mk("rect", { x: colX(c), y: rowY(r), width: CELL, height: CELL, rx: 10, fill: colorOf(v) }, g);
                const t = mk("text", { x: colX(c) + CELL / 2, y: rowY(r) + CELL / 2, dy: ".35em", "font-size": fsOf(v), fill: inkOf(v) }, g);
                t.textContent = v;
            }
        }
        if (playing) {
            const full = height(b, aim) >= ROWS;
            if (mine && !eraseMode) {
                mk("line", { x1: colX(aim) + CELL / 2, y1: 64, x2: colX(aim) + CELL / 2, y2: TOP + ROWS * CELL + (ROWS - 1) * GAP - 2, class: "nm-guide" }, gFx);
            }
            const sg = mk("g", { class: "nm-tile nm-spawn" + (full && mine ? " nm-danger" : "") }, gFx);
            mk("rect", { x: colX(aim) + 5, y: 12, width: CELL - 10, height: CELL - 10, rx: 9, fill: colorOf(state.queue[0]) }, sg);
            const st = mk("text", { x: colX(aim) + CELL / 2, y: 12 + (CELL - 10) / 2, dy: ".35em", "font-size": fsOf(state.queue[0]), fill: inkOf(state.queue[0]) }, sg);
            st.textContent = state.queue[0];
            if (mine && !eraseMode && !full) {
                const res = resolveDrop(b, aim, state.queue[0]);
                const pv = res.merges.length ? res.merges[0].v : state.queue[0];
                const gg = mk("g", { class: "nm-ghost" }, gFx);
                mk("rect", { x: colX(aim) + 3, y: rowY(res.landing) + 3, width: CELL - 6, height: CELL - 6, rx: 8, fill: colorOf(pv) }, gg);
                const gt = mk("text", { x: colX(aim) + CELL / 2, y: rowY(res.landing) + CELL / 2, dy: ".35em", "font-size": fsOf(pv) }, gg);
                gt.textContent = pv;
            }
        }
        if (state && state.status === "over" && state.outcome === "overflow" && state.lastMove) {
            const c = state.lastMove.c, v = state.lastMove.v;
            const gg = mk("g", { class: "nm-ghost bad nm-danger" }, gFx);
            mk("rect", { x: colX(c) + 5, y: 12, width: CELL - 10, height: CELL - 10, rx: 9, fill: colorOf(v) }, gg);
            const gt = mk("text", { x: colX(c) + CELL / 2, y: 12 + (CELL - 10) / 2, dy: ".35em", "font-size": fsOf(v) }, gg);
            gt.textContent = v;
        }
        if (eraseMode && hoverCell && b[hoverCell.c][hoverCell.r]) {
            mk("rect", { x: colX(hoverCell.c) - 2, y: rowY(hoverCell.r) - 2, width: CELL + 4, height: CELL + 4, rx: 11, class: "nm-erasehl" }, gFx);
        }
        if (lm && lm.gained > 0) toast("+" + lm.gained + (lm.chain > 1 ? " - chain x" + lm.chain : ""));
    }
    function updateControls() {
        const ok = canMove() && !eraseMode;
        padBtns.forEach((b) => { b.disabled = !ok; });
    }
    const ob = (act, label, primary) => '<button class="gui-btn nm-btn block' + (primary ? ' gui-primary primary' : '') + '" type="button" data-act="' + act + '">' + label + '</button>';
    function cardHtml(type) {
        if (type === "start") {
            return '<div class="gui-head"><h3>Number Merge</h3></div>'
                + '<div class="gui-body"><p class="sub">Merge equal numbers from every side. Pick a mode to play.</p><div class="nm-rows">'
                + '<button class="gui-btn nm-btn block nm-mode" type="button" data-act="start-level">Solo · Campaign<small>100 handcrafted levels, then endless fair random from level 101+.</small></button>'
                + '<button class="gui-btn nm-btn block nm-mode" type="button" data-act="start-solo">Solo · Endless<small>Classic random drops. Chase 2048 and a high score.</small></button>'
                + '</div></div>'
                + '<div class="gui-foot"><button class="gui-btn nm-btn" type="button" data-help>How to play</button></div>';
        }
        if (type === "wait") {
            const n = state ? state.level : 1;
            const endless = n > CAMPAIGN_LEVELS;
            return '<div class="gui-head"><h3>' + (endless ? "Generating endless level" : "Loading level " + n) + '</h3></div>'
                + '<div class="gui-body"><p class="sub">' + (endless
                    ? "Building a fair random puzzle from a real solution, so it is guaranteed to be solvable."
                    : "Loading handcrafted campaign level " + n + " of " + CAMPAIGN_LEVELS + ".") + '</p></div>';
        }
        if (type === "howto") {
            return '<div class="gui-head"><h3>How to play</h3><button class="gui-btn nm-btn" type="button" data-help-close>' + iconSVG("x", { size: 13 }) + '</button></div>'
                + '<div class="gui-body nm-howto">'
                + '<svg viewBox="0 0 216 78" width="100%" aria-hidden="true"><rect x="4" y="42" width="32" height="32" rx="7" fill="#eef2ff"/><text x="20" y="58" dy=".35em" font-size="15" font-weight="700" fill="#312e81" text-anchor="middle">2</text><rect x="40" y="42" width="32" height="32" rx="7" fill="#eef2ff"/><text x="56" y="58" dy=".35em" font-size="15" font-weight="700" fill="#312e81" text-anchor="middle">2</text><rect x="40" y="4" width="32" height="32" rx="7" fill="none" stroke="#4f46e5" stroke-width="1.5" stroke-dasharray="4 3"/><text x="56" y="20" dy=".35em" font-size="15" font-weight="700" fill="#4f46e5" text-anchor="middle">2</text><path d="M84 58h26m0 0-6-6m6 6-6 6" stroke="#94a3b8" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="124" y="38" width="40" height="40" rx="9" fill="#c7d2fe"/><text x="144" y="58" dy=".35em" font-size="18" font-weight="700" fill="#312e81" text-anchor="middle">8</text><text x="192" y="58" dy=".35em" font-size="10" fill="#64748b" text-anchor="middle">2&#215;2&#215;2</text></svg>'
                + '<h4>Goal</h4><ul><li>Build the <b>2048</b> tile (level mode has its own goal).</li></ul>'
                + '<h4>Drop &amp; merge</h4><ul><li>Drop the current block into any column; it lands on top of the stack.</li><li>The new block joins <b>all connected equal blocks</b> - up, down, left and right. Every matching block doubles the value: two 2s make 4, three 2s make 8, four 2s make 16.</li><li>The merged block falls, and if it touches a new twin it merges again: <b>chain bonus</b>.</li><li>Blocks that already touch only merge when a new block joins their group.</li></ul>'
                + '<h4>Losing</h4><ul><li>Dropping into a <b>full column</b> overflows and ends the game. Filling the whole tower also ends it.</li></ul>'
                + '<h4>Controls</h4><ul><li>Desktop: hover to aim, click to drop, scroll to switch column. <span class="nm-kbd">&#8592;</span> <span class="nm-kbd">&#8594;</span> aim, <span class="nm-kbd">Space</span> drop, <span class="nm-kbd">1&ndash;5</span> pick column, <span class="nm-kbd">G</span> hint, <span class="nm-kbd">U</span> undo, <span class="nm-kbd">E</span> erase.</li><li>Buttons / keys: <span class="nm-kbd">H</span> help, <span class="nm-kbd">C</span> cheats, <span class="nm-kbd">P</span> pause, <span class="nm-kbd">R</span> restart. Mobile: tap a column, or use the arrow / Drop pad and the 1&ndash;5 buttons.</li></ul>'
                + '</div>'
                + '<div class="gui-foot"><span class="gui-note nm-note">Press H to reopen this guide</span><button class="gui-btn gui-primary nm-btn primary" type="button" data-help-close>Got it</button></div>';
        }
        if (type === "cheats") {
            const vals = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];
            const noHist = state && state.history.length ? "" : " disabled";
            return '<div class="gui-head"><h3>Cheats</h3><button class="gui-btn nm-btn" type="button" data-cheat-close>' + iconSVG("x", { size: 13 }) + '</button></div>'
                + '<div class="gui-body"><p class="sub">Casual helpers for offline play. Using one marks the run and disables best-score saving.</p><div class="nm-rows">'
                + '<button class="gui-btn nm-btn block" type="button" data-act="cheat-undo"' + noHist + '>Undo last move (U)</button>'
                + ob("cheat-hint", "Hint: best column (G)")
                + ob("cheat-erase", "Erase a block (E), then tap it")
                + '</div><h4 class="nm-note">Set the next block</h4><div class="nm-cheatgrid">'
                + vals.map((v) => '<button class="gui-btn nm-btn" type="button" data-act="cheat-next" data-v="' + v + '">' + v + '</button>').join("")
                + '</div></div>'
                + '<div class="gui-foot"><button class="gui-btn gui-primary nm-btn primary" type="button" data-cheat-close>Close</button></div>';
        }
        if (type === "over") {
            const win = state.outcome === "target";
            const scoreline = "Score " + state.scores[0] + " &middot; Best tile " + state.best;
            let rows = "";
            if (state.mode === "level") {
                const endless = state.level > CAMPAIGN_LEVELS;
                if (state.outcome === "target") rows += ob("next-level", endless ? "Next endless level" : "Next level", true);
                rows += ob("retry", state.outcome === "target" ? "Replay level" : "Retry level", state.outcome !== "target");
                if (endless) rows += ob("new-level", "New random level");
                rows += ob("to-menu", "Game modes");
            } else {
                rows += ob("rematch", "Play again", true) + ob("to-menu", "Game modes");
            }
            return '<div class="gui-head"><h3 class="' + (win ? 'nm-win' : 'nm-lose') + '">' + overTitle() + '</h3></div>'
                + '<div class="gui-body"><p class="sub">' + overReason() + '</p>'
                + '<p class="nm-scoreline">' + scoreline + '</p>'
                + (state.cheated ? '<p class="nm-note">Cheats were used this run.</p>' : '') + '</div>'
                + '<div class="gui-foot"><div class="nm-rows">' + rows + '</div></div>';
        }
        return "";
    }
    if (ov.start.card) ov.start.card.innerHTML = cardHtml("start");
    if (ov.help.card) ov.help.card.innerHTML = cardHtml("howto");
    if (ov.pause.card) ov.pause.card.innerHTML = '<div class="gui-head"><h3>Paused</h3></div><div class="gui-body"></div><div class="gui-foot"><button class="gui-btn gui-primary nm-btn primary" type="button" data-resume>Resume</button></div>';
    function renderOverlay() {
        if (ov.wait.card) ov.wait.card.innerHTML = overlay === "wait" ? cardHtml("wait") : "";
        if (ov.over.card) ov.over.card.innerHTML = overlay === "over" ? cardHtml("over") : "";
        if (ov.cheat.card) ov.cheat.card.innerHTML = cheatsOpen ? cardHtml("cheats") : "";
        const blocked = cheatsOpen || helpOpen || paused;
        if (ov.start.el) ov.start.el.hidden = overlay !== "start" || blocked;
        if (ov.wait.el) ov.wait.el.hidden = overlay !== "wait" || blocked;
        if (ov.over.el) ov.over.el.hidden = overlay !== "over" || blocked;
        if (ov.pause.el) ov.pause.el.hidden = !paused || cheatsOpen || helpOpen;
        if (ov.cheat.el) ov.cheat.el.hidden = !cheatsOpen || helpOpen;
        if (ov.help.el) ov.help.el.hidden = !helpOpen;
    }
    function renderAll() {
        if (state) {
            if (state.status === "over" && prevStatus !== "over") {
                overlay = "over"; eraseMode = false; gameEl.classList.remove("nm-erase");
                persistProgress();
            }
            if (state.status === "playing" && prevStatus === "over" && overlay === "over") overlay = null;
            if (state.status === "playing" && overlay === "wait") overlay = null;
            prevStatus = state.status;
        } else prevStatus = "";
        const animate = Boolean(state && state.lastMove && state.lastMove.moves !== seenMove);
        renderHud(); renderBoard(animate);
        if (state) seenMove = state.moves;
        renderOverlay(); updateControls();
    }
    function closeModals() { cheatsOpen = false; helpOpen = false; paused = false; }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        renderAll();
    }
    function toggleCheats(on) {
        if (!state || state.status === "generating") return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        renderAll();
    }
    function setPaused(on) {
        if (!state) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) {
            stopHold();
        } else {
            const queued = pending.splice(0);
            queued.forEach((p) => later(p.fn, p.ms));
        }
        renderAll();
    }

    /* ---------- aksi & alur game ---------- */
    function applyAction(action, actor) {
        if (!state || !action) return;
        const t = action.type;
        if (t === "drop") {
            if (state.status !== "playing") return;
            if (actor !== 0) return;
            const c = Number(action.c) | 0;
            if (c < 0 || c >= COLS) return;
            pushHistory();
            const v = state.queue[0];
            const res = resolveDrop(state.board, c, v);
            state.moves++;
            if (res.overflow) {
                state.status = "over"; state.outcome = "overflow";
                state.winner = null;
                state.lastMove = { c, v, overflow: true, merges: [], chain: 0, gained: 0, actor, moves: state.moves };
            } else {
                state.board = res.board;
                state.scores[0] += res.gained;
                state.best = Math.max(state.best, maxTile(state.board));
                state.lastMove = { c, r: res.landing, v, merges: res.merges, chain: res.chain, gained: res.gained, actor, moves: state.moves };
                state.queue = [state.queue[1], drawSpawn(state)];
                state.best = Math.max(state.best, state.queue[0], state.queue[1]);
                if (maxTile(state.board) >= state.target) { state.status = "over"; state.outcome = "target"; state.winner = 0; }
                else if (allFull(state.board)) { state.status = "over"; state.outcome = "full"; state.winner = null; }
            }
            eraseMode = false; hintCol = -1; gameEl.classList.remove("nm-erase");
            publish();
            return;
        }
        if (t === "restart") {
            if (state.status === "generating") return;
            resetMatch(state);
            closeModals(); overlay = null; eraseMode = false; hintCol = -1; seenMove = -1;
            gameEl.classList.remove("nm-erase");
            publish(); ensureLevelLoaded();
            return;
        }
        if (t === "cheat-undo") { doUndo(); return; }
        if (t === "cheat-erase") {
            if (state.status !== "playing") return;
            const c = Number(action.c) | 0, r = Number(action.r) | 0;
            if (c < 0 || c >= COLS || r < 0 || r >= ROWS || !state.board[c][r]) return;
            pushHistory();
            state.board[c][r] = 0;
            compactBoard(state.board);
            state.cheated = true; state.lastMove = null;
            publish();
            return;
        }
        if (t === "cheat-next") {
            if (state.status !== "playing") return;
            const v = Number(action.v) | 0;
            if (v < 2 || (v & (v - 1)) !== 0 || v > 1024) return;
            state.queue[1] = v; state.cheated = true;
            publish(); toast("Next block = " + v);
            return;
        }
    }
    function submitAction(action) {
        applyAction(action, 0);
    }
    function dropAt(c) {
        if (!state || state.status !== "playing" || modalOpen() || eraseMode) return;
        aim = Math.max(0, Math.min(COLS - 1, c));
        submitAction({ type: "drop", c: aim });
    }
    function setAim(c) {
        if (!canMove() || eraseMode) return;
        const n = Math.max(0, Math.min(COLS - 1, c));
        if (n !== aim) { aim = n; renderBoard(false); }
    }
    function doUndo() {
        if (!state || state.status === "generating") return;
        if (!state.history.length) { toast("Nothing to undo"); return; }
        const h = state.history.pop();
        state.board = h.board; state.queue = h.queue; state.rng = h.rng;
        state.spawnPtr = h.spawnPtr; state.scores = h.scores; state.turn = h.turn;
        state.best = h.best; state.moves = h.moves;
        state.status = "playing"; state.outcome = ""; state.winner = null;
        state.lastMove = null; state.cheated = true;
        closeModals(); overlay = null; eraseMode = false; hintCol = -1; seenMove = state.moves;
        gameEl.classList.remove("nm-erase");
        publish(); toast("Move undone");
    }
    function doHint() {
        if (!canMove()) { toast("Hint unavailable right now"); return; }
        const c = hintSuggest();
        hintCol = c; aim = c;
        renderBoard(false);
        toast("Try column " + (c + 1));
        later(() => { hintCol = -1; renderBoard(false); }, 1800);
    }
    function startLocal(m) {
        state = freshSession(m);
        closeModals(); overlay = null; eraseMode = false; hintCol = -1; aim = 2; seenMove = -1; prevStatus = "";
        gameEl.classList.remove("nm-erase");
        publish(); ensureLevelLoaded();
    }

    /* ---------- input: mouse / touch / keyboard ---------- */
    function handleClick(event) {
        const t = event.target instanceof Element ? event.target : null;
        if (!t) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { setPaused(); return; }
        if (t.closest("[data-resume]")) { setPaused(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        const el = t.closest("[data-act]");
        if (!el || el.disabled) return;
        const act = el.getAttribute("data-act");
        if (act === "drop") { el.blur(); dropAt(aim); }
        else if (act === "col") { el.blur(); dropAt(Number(el.getAttribute("data-c"))); }
        else if (act === "pad-left" || act === "pad-right") { /* ditangani pointerdown (hold-repeat) */ }
        else if (act === "help") { toggleHelp(); }
        else if (act === "cheats") { toggleCheats(); }
        else if (act === "menu" || act === "to-menu") {
            closeModals();
            overlay = "start";
            renderAll();
        }
        else if (act === "restart") { if (state) submitAction({ type: "restart" }); }
        else if (act === "start-solo") startLocal("solo");
        else if (act === "start-level") startLocal("level");
        else if (act === "close-ov") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) setPaused(false);
        }
        else if (act === "cheat-undo") { toggleCheats(false); applyAction({ type: "cheat-undo" }, 0); }
        else if (act === "cheat-hint") { toggleCheats(false); doHint(); updateControls(); }
        else if (act === "cheat-erase") {
            toggleCheats(false);
            if (canMove()) { eraseMode = true; hoverCell = null; gameEl.classList.add("nm-erase"); renderAll(); toast("Tap a block to erase it"); }
            else toast("Not available right now");
        }
        else if (act === "cheat-next") { applyAction({ type: "cheat-next", v: Number(el.getAttribute("data-v")) }, 0); renderOverlay(); }
        else if (act === "retry" || act === "rematch") submitAction({ type: "restart" });
        else if (act === "next-level") { if (state) { state.level++; submitAction({ type: "restart" }); } }
        else if (act === "new-level") {
            if (state) {
                if (state.level <= CAMPAIGN_LEVELS) { submitAction({ type: "restart" }); }
                else { state.seed = (Math.random() * 0x7fffffff) | 0; submitAction({ type: "restart" }); }
            }
        }
    }
    function onKey(e) {
        if (!mounted) return;
        const tag = (e.target && e.target.tagName) || "";
        if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
        const k = e.key;
        /* priority: help -> cheats -> pause -> Escape -> game actions */
        if (k === "h" || k === "H" || k === "?") { if (!e.repeat) toggleHelp(); e.preventDefault(); return; }
        if (k === "c" || k === "C") { if (!e.repeat) toggleCheats(); e.preventDefault(); return; }
        if (k === "p" || k === "P") { if (!e.repeat) setPaused(); e.preventDefault(); return; }
        if (k === "r" || k === "R") {
            if (!e.repeat && state) { closeModals(); submitAction({ type: "restart" }); }
            e.preventDefault(); return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            else if (eraseMode) { eraseMode = false; hoverCell = null; gameEl.classList.remove("nm-erase"); renderAll(); }
            e.preventDefault(); return;
        }
        if (modalOpen() || !state || state.status !== "playing") return;
        if (k === "ArrowLeft") { e.preventDefault(); setAim(aim - 1); }
        else if (k === "ArrowRight") { e.preventDefault(); setAim(aim + 1); }
        else if (k === " " || k === "Spacebar" || k === "ArrowDown") { e.preventDefault(); if (!e.repeat) dropAt(aim); }
        else if (k >= "1" && k <= "5") { if (!e.repeat) dropAt(Number(k) - 1); }
        else if ((k === "u" || k === "U") && !e.repeat) { applyAction({ type: "cheat-undo" }, 0); }
        else if ((k === "g" || k === "G") && !e.repeat) doHint();
        else if ((k === "e" || k === "E") && !e.repeat) {
            if (canMove()) { eraseMode = true; hoverCell = null; gameEl.classList.add("nm-erase"); renderAll(); toast("Tap a block to erase it"); }
        }
        else if ((k === "m" || k === "M") && !e.repeat) { closeModals(); overlay = "start"; renderAll(); }
    }
    function cellFromEvent(e) {
        const rect = svg.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const x = (e.clientX - rect.left) / rect.width * VW;
        const y = (e.clientY - rect.top) / rect.height * VH;
        const c = Math.floor((x - PX + GAP / 2) / (CELL + GAP));
        if (c < 0 || c >= COLS) return null;
        const r = ROWS - 1 - Math.floor((y - TOP + GAP / 2) / (CELL + GAP));
        return { c, r };
    }
    function onMove(e) {
        if (!state || state.status !== "playing" || modalOpen()) return;
        const p = cellFromEvent(e);
        if (!p) return;
        if (eraseMode) {
            const hc = p.r >= 0 && p.r < ROWS ? { c: p.c, r: p.r } : null;
            const changed = JSON.stringify(hc) !== JSON.stringify(hoverCell);
            hoverCell = hc;
            if (changed) renderBoard(false);
            return;
        }
        if (canMove() && p.c !== aim) { aim = p.c; renderBoard(false); }
    }
    function onLeave() {
        if (eraseMode && hoverCell) { hoverCell = null; renderBoard(false); }
    }
    function onDown(e) {
        if (!state || modalOpen()) return;
        const p = cellFromEvent(e);
        if (!p) return;
        if (eraseMode) {
            if (p.r >= 0 && p.r < ROWS && state.board[p.c][p.r]) {
                eraseMode = false; hoverCell = null; gameEl.classList.remove("nm-erase");
                applyAction({ type: "cheat-erase", c: p.c, r: p.r }, 0);
            }
            return;
        }
        if (state.status !== "playing") return;
        e.preventDefault();
        dropAt(p.c);
    }
    function onWheel(e) {
        if (!canMove() || eraseMode) return;
        e.preventDefault();
        setAim(aim + (e.deltaY > 0 ? 1 : -1));
    }
    function stopHold() {
        if (holdTimer) { cancel(holdTimer); holdTimer = 0; }
        if (holdIval) { clearInterval(holdIval); holdIval = 0; }
    }
    function onPointerDown(e) {
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;
        const el = t.closest('[data-act="pad-left"],[data-act="pad-right"]');
        if (!el || el.disabled) return;
        e.preventDefault();
        const d = el.getAttribute("data-act") === "pad-left" ? -1 : 1;
        setAim(aim + d);
        stopHold();
        holdTimer = later(() => { holdIval = setInterval(() => { if (mounted) setAim(aim + d); }, 130); }, 330);
    }

    /* ---------- wiring + boot ---------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("pointerup", stopHold);
    window.addEventListener("pointercancel", stopHold);
    svg.addEventListener("pointermove", onMove);
    svg.addEventListener("pointerleave", onLeave);
    svg.addEventListener("pointerdown", onDown);
    svg.addEventListener("wheel", onWheel, { passive: false });

    
        renderAll(); /* overlay start: pilih mode */
    

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"number-merge"));
            mounted = false;
            clearTimers(); stopHold();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKey);
            window.removeEventListener("pointerup", stopHold);
            window.removeEventListener("pointercancel", stopHold);
            svg.removeEventListener("pointermove", onMove);
            svg.removeEventListener("pointerleave", onLeave);
            svg.removeEventListener("pointerdown", onDown);
            svg.removeEventListener("wheel", onWheel);
            offs.forEach((f) => { try { f(); } catch (e) { } });
        },
    };
}

/* diekspos utk unit test, mengikuti gaya _test modul lama */
export const _test = { resolveDrop, groupAt, genLevel, bestMove, hashBoard, spawnFrom, emptyBoard, maxTile, allFull, stepRng, LEVELS, CAMPAIGN_LEVELS, LEVEL_BY_ID };