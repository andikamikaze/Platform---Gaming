/* ==== GAME: tap-match.js ==== */
import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- tap-match (.tm-) ---- */
.tm{--tm-bg:#fafafa;--tm-card:#fff;--tm-ink:#18181b;--tm-mut:#71717a;--tm-line:#e4e4e7;--tm-acc:#2563eb;--tm-acc2:#d97706;--tm-good:#059669;--tm-bad:#dc2626}
.tm :where(svg,canvas,img){max-width:100%;height:auto}
.tm.game-fill{display:flex;flex-direction:column;gap:10px;width:100%}
@keyframes tm-bump{40%{transform:scale(1.18)}}
.tm.game-fill > .game-panel[data-board]{position:relative;width:100%;flex:1 1 auto;min-height:0;aspect-ratio:auto;padding:0;border:1px solid var(--tm-line);border-radius:14px;background:var(--tm-bg);overflow:hidden}
.tm.game-fill > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.tm-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:10px;padding-top:calc(10px + var(--tm-top,52px))}
.tm-play{position:relative;width:min(280px,100%);height:auto;aspect-ratio:1/1;background:var(--tm-card);border:1px solid var(--tm-line);border-radius:14px;overflow:hidden;touch-action:manipulation;outline:none;cursor:pointer;user-select:none;-webkit-user-select:none;background-image:linear-gradient(to right,rgba(24,24,27,.05) 1px,transparent 1px),linear-gradient(to bottom,rgba(24,24,27,.05) 1px,transparent 1px);background-size:12.5% 12.5%}
.tm-play:focus-visible{box-shadow:0 0 0 2px var(--tm-acc)}
.tm-tiles{position:absolute;inset:0}
.tm-tile{position:absolute;left:0;top:0;width:12.5%;height:12.5%;transform:translate(var(--tx,0%),var(--ty,0%));transition:transform .34s cubic-bezier(.22,.9,.32,1.12);will-change:transform}
.tm-tile.hl .tm-face{filter:brightness(1.07) saturate(1.05);transform:scale(1.05);box-shadow:inset 0 0 0 3px rgba(255,255,255,.85),inset 0 -3px 0 rgba(0,0,0,.14)}
.tm-tile.pop{z-index:3}
.tm-face{position:absolute;inset:8%;border-radius:22%;box-shadow:inset 0 -3px 0 rgba(0,0,0,.12),inset 0 2px 0 rgba(255,255,255,.35);transition:transform .18s ease,opacity .2s ease,filter .15s ease}
.tm-face.k0{background:#ef4444}
.tm-face.k1{background:#3b82f6}
.tm-face.k2{background:#22c55e}
.tm-face.k3{background:#f59e0b}
.tm-face.k4{background:#a855f7}
.tm-tile.pop .tm-face{transform:scale(1.35);opacity:0}
.tm-cursor{position:absolute;left:0;top:0;width:12.5%;height:12.5%;transform:translate(var(--tx,0%),var(--ty,0%));transition:transform .12s ease;pointer-events:none;z-index:4}
.tm-cursor::after{content:"";position:absolute;inset:4%;border:2px dashed var(--tm-ink);border-radius:26%;opacity:.7}
.tm-fx{position:absolute;inset:0;pointer-events:none;z-index:5}
@keyframes tm-rise{0%{opacity:0;transform:translate(-50%,-30%) scale(.8)}15%{opacity:1;transform:translate(-50%,-50%) scale(1.05)}100%{opacity:0;transform:translate(-50%,-160%) scale(1)}}
@keyframes tm-fade{from{opacity:0}to{opacity:1}}
@keyframes tm-up{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.tm-steps{margin:0 0 10px;padding:0;list-style:none;display:flex;flex-direction:column;gap:7px;font-size:12.5px;line-height:1.5}
.tm-steps li{display:flex;gap:8px}
.tm-stepno{flex:none;width:20px;height:20px;border-radius:6px;background:var(--tm-ink);color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;margin-top:1px}
.tm-keys{font-size:11.5px;color:var(--tm-mut);line-height:1.8;margin:0 0 12px}
`;

/*
  Tap Match - template baru (export META + mount).
  - Mode "ai"   : lawan bot lokal, undian siapa jalan duluan.
  - Mode "room" : multiplayer Firebase, host = pemilik state kanonik,
                  posisi P1/P2 diacak saat mulai.
  - Level acak diverifikasi bisa diselesaikan (simulasi greedy >= target).
  - Animasi jatuh & pecah berbasis diff id tile (CSS transform transition).
  Jalankan: node tools/build-games-manifest.mjs setelah mengubah META.
*/

export const META = {
    id: "tap-match", // harus sama dengan nama file (tanpa .js)
    name: "Tap Match",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Ketuk grup 2+ balok sewarna yang terhubung untuk membersihkannya. Balok jatuh, yang baru turun dari atas. Capai target skor lebih dulu - lawan bot atau pemain lain.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" aria-hidden="true"><rect x="6" y="6" width="16" height="16" rx="5" fill="currentColor"/><rect x="26" y="6" width="16" height="16" rx="5" fill="currentColor" opacity=".35"/><rect x="6" y="26" width="16" height="16" rx="5" fill="currentColor" opacity=".35"/><rect x="26" y="26" width="16" height="16" rx="5" fill="currentColor"/></svg>',
    bg: ["#fef3c7", "#fde68a"],
    bestKey: "tapMatchBest",
};

/* ================= logika murni (tanpa DOM) ================= */

const SIZE = 8;            // papan 8x8
const DEFAULT_COLORS = 4;
const DEFAULT_MOVES_EACH = 10;
const DEFAULT_TARGET = 850;
const GROUP_MIN = 2;

const CAMPAIGN_LEVELS = 100;
const CAMPAIGN_SCHEMA = 1;
const PROGRESS_KEY = "tapMatchCampaign_v1";
const LEVELS = [
  {"id":1,"colors":3,"moves":12,"target":480,"board":[2,2,0,2,1,0,0,2,1,0,2,2,2,1,1,0,1,0,1,2,1,1,0,2,2,2,1,2,0,1,2,2,0,1,2,2,2,2,2,0,1,2,0,1,2,1,0,0,1,0,2,1,1,0,1,1,2,2,0,0,2,2,0,2]},
  {"id":2,"colors":3,"moves":12,"target":510,"board":[0,0,1,0,2,1,0,0,2,2,2,1,0,1,2,0,2,0,0,0,1,0,2,2,0,0,1,2,0,2,1,2,1,1,1,1,2,2,1,2,1,0,2,1,0,1,2,1,0,2,1,1,1,2,2,2,2,0,0,2,0,0,0,2]},
  {"id":3,"colors":3,"moves":12,"target":540,"board":[1,2,1,0,2,1,1,1,0,1,0,1,2,1,1,0,0,0,0,0,0,0,2,1,1,1,1,2,2,1,1,1,0,1,0,2,2,1,1,1,1,0,2,1,0,1,1,1,1,2,1,0,1,2,1,2,0,0,2,1,1,0,0,0]},
  {"id":4,"colors":3,"moves":12,"target":570,"board":[1,0,1,2,1,0,2,0,2,0,2,1,0,2,2,1,2,2,2,2,1,0,1,2,2,2,2,2,1,1,2,0,2,1,1,2,0,0,2,1,1,0,2,0,0,1,2,1,0,1,2,1,2,0,2,2,1,2,1,2,0,0,0,1]},
  {"id":5,"colors":3,"moves":12,"target":600,"board":[0,2,1,1,2,2,0,0,2,2,1,0,0,1,0,0,0,1,0,2,0,1,1,1,2,0,0,1,2,1,1,1,0,2,0,1,2,0,0,1,2,2,0,2,0,2,0,1,0,2,2,0,2,2,2,1,0,1,1,0,2,1,1,0]},
  {"id":6,"colors":3,"moves":11,"target":590,"board":[0,1,0,1,0,2,2,2,2,0,0,1,2,2,1,1,1,1,0,0,2,2,1,2,1,0,0,1,1,0,0,0,0,2,2,1,2,1,0,1,2,2,2,2,1,2,0,1,2,2,0,1,1,0,2,1,0,0,2,1,0,2,2,2]},
  {"id":7,"colors":3,"moves":11,"target":630,"board":[1,1,1,2,2,1,0,1,2,2,0,0,0,0,2,1,0,2,0,2,0,0,0,1,1,2,2,1,0,1,0,2,0,1,1,2,1,0,0,0,0,0,0,2,1,1,0,2,0,1,1,1,2,2,2,1,2,0,2,1,1,0,0,1]},
  {"id":8,"colors":3,"moves":11,"target":670,"board":[0,2,1,2,2,0,2,0,1,1,2,2,0,2,1,0,1,0,1,0,1,2,1,2,0,0,1,2,1,1,0,0,2,2,0,0,2,1,0,0,2,2,0,0,1,0,1,0,2,1,1,0,2,2,0,1,0,1,0,1,0,2,1,2]},
  {"id":9,"colors":3,"moves":11,"target":710,"board":[2,2,1,2,0,1,2,2,1,1,2,1,0,1,2,1,0,2,1,0,2,0,0,1,0,2,1,0,1,0,1,0,0,0,2,1,0,2,1,0,0,0,1,0,1,1,0,1,0,1,1,1,2,1,1,1,1,2,1,2,1,1,0,2]},
  {"id":10,"colors":3,"moves":11,"target":750,"board":[2,1,1,1,2,2,1,0,1,0,0,0,1,0,1,0,1,1,1,1,2,1,1,0,2,0,2,1,0,2,2,1,1,1,2,0,0,2,0,2,1,1,2,2,0,2,0,1,1,1,0,1,2,0,2,0,2,1,2,0,2,0,2,1]},
  {"id":11,"colors":4,"moves":12,"target":525,"board":[3,1,0,3,2,1,3,0,1,2,2,1,2,3,0,1,2,3,0,3,1,2,2,2,1,1,0,0,2,1,0,1,0,1,2,3,1,1,2,1,2,0,2,3,3,0,2,2,3,2,2,1,0,2,1,3,2,3,3,2,2,1,1,3]},
  {"id":12,"colors":4,"moves":12,"target":550,"board":[2,1,1,0,0,3,2,0,0,3,3,0,3,0,2,1,1,2,0,1,3,2,1,1,0,3,2,1,1,1,0,2,0,0,3,2,2,0,3,0,3,2,3,1,0,3,1,0,3,0,2,1,2,0,1,1,0,2,1,2,3,0,2,0]},
  {"id":13,"colors":4,"moves":12,"target":575,"board":[2,2,0,2,2,1,3,0,0,3,3,2,0,3,1,2,1,1,2,1,3,2,1,2,1,0,3,1,3,0,2,3,3,3,1,0,0,1,1,0,2,3,0,3,1,1,0,1,1,3,1,0,2,2,3,3,0,1,0,3,3,1,1,1]},
  {"id":14,"colors":4,"moves":12,"target":600,"board":[3,1,3,2,1,1,1,0,0,1,1,1,3,1,0,0,2,3,2,3,0,2,3,3,3,1,3,0,1,1,0,1,2,3,1,2,2,3,1,3,3,2,2,3,1,0,2,2,3,3,2,2,0,1,3,2,3,0,3,1,3,3,1,0]},
  {"id":15,"colors":4,"moves":12,"target":625,"board":[0,3,2,1,2,3,3,1,1,0,0,2,0,0,2,0,2,3,0,0,2,1,2,0,1,0,3,2,1,1,0,0,0,3,2,3,0,2,2,3,0,2,0,0,3,1,3,0,0,3,2,1,2,0,2,0,2,3,2,0,2,1,1,1]},
  {"id":16,"colors":4,"moves":12,"target":650,"board":[0,3,3,0,3,2,1,0,1,0,0,0,3,2,3,2,0,3,1,2,0,2,1,3,2,3,1,1,2,0,1,3,2,2,3,0,1,0,2,1,1,0,0,0,3,2,0,0,2,0,2,2,0,2,0,3,1,0,3,3,0,1,2,1]},
  {"id":17,"colors":4,"moves":12,"target":675,"board":[0,3,1,0,0,3,0,1,2,1,2,1,3,2,0,2,0,0,1,0,1,0,3,3,2,2,1,2,0,1,2,2,1,1,3,3,0,1,0,1,3,0,2,1,2,0,2,0,0,3,1,3,3,2,2,3,3,1,2,3,3,2,3,3]},
  {"id":18,"colors":4,"moves":12,"target":700,"board":[1,1,3,1,0,0,3,2,1,0,3,2,0,3,2,0,0,1,0,2,3,1,1,3,3,0,0,2,0,3,0,2,1,2,3,2,2,1,0,1,1,3,0,2,3,0,0,3,0,1,2,2,0,2,0,1,1,1,1,3,3,1,0,1]},
  {"id":19,"colors":4,"moves":12,"target":725,"board":[1,2,1,1,3,3,2,2,2,2,3,1,2,3,0,3,1,1,1,0,0,1,1,0,2,0,2,1,0,3,3,0,2,2,3,1,3,0,1,1,2,0,1,0,1,0,3,0,3,1,3,1,1,0,3,2,1,3,0,3,2,3,2,0]},
  {"id":20,"colors":4,"moves":12,"target":750,"board":[1,3,2,2,2,2,2,3,1,1,1,0,1,1,0,3,3,0,3,1,1,0,1,1,0,0,1,3,2,2,1,1,0,3,1,3,1,3,1,0,1,0,3,2,2,1,1,2,2,3,0,2,1,1,2,1,3,2,2,0,0,0,3,0]},
  {"id":21,"colors":4,"moves":11,"target":665,"board":[1,1,1,3,2,1,0,3,2,2,2,2,0,3,2,1,2,1,2,1,2,0,2,2,2,3,2,3,2,0,1,3,3,2,3,3,1,3,0,1,1,1,1,0,1,0,3,3,3,2,2,3,0,1,1,1,2,3,2,0,3,3,1,0]},
  {"id":22,"colors":4,"moves":11,"target":680,"board":[2,3,2,3,3,0,1,2,2,3,1,1,2,3,0,0,0,0,3,2,0,0,3,3,3,0,2,3,2,0,0,3,3,1,3,0,3,2,1,1,3,0,2,3,2,3,1,2,0,2,0,3,1,2,1,3,0,1,2,0,3,3,2,3]},
  {"id":23,"colors":4,"moves":11,"target":695,"board":[3,0,1,0,3,0,3,1,2,3,3,0,2,3,3,0,0,3,0,1,3,0,0,1,3,2,1,3,1,1,0,2,1,1,1,3,3,1,1,2,1,1,2,1,1,2,2,0,2,0,2,3,0,3,0,3,0,1,3,1,1,3,2,3]},
  {"id":24,"colors":4,"moves":11,"target":710,"board":[2,3,2,2,2,3,2,3,0,2,0,3,0,2,1,2,1,3,3,2,3,2,3,1,2,0,2,2,3,0,0,1,0,3,0,3,1,3,2,1,1,1,0,1,2,1,0,2,2,2,0,3,3,0,2,2,3,2,2,1,3,1,0,3]},
  {"id":25,"colors":4,"moves":11,"target":725,"board":[2,0,2,0,2,1,3,2,3,3,0,3,0,2,0,1,3,0,0,1,2,0,2,1,0,1,3,2,3,0,1,2,0,1,1,0,1,0,3,3,2,0,3,0,0,0,2,3,3,1,1,0,0,0,2,1,0,3,1,3,1,3,0,2]},
  {"id":26,"colors":4,"moves":11,"target":740,"board":[3,1,3,0,3,0,1,0,0,0,3,0,1,0,1,1,3,1,3,0,3,0,2,1,3,1,1,0,0,3,0,1,3,2,3,2,3,1,3,2,3,2,3,3,1,1,1,2,2,3,2,0,2,0,2,3,3,2,0,2,1,1,1,3]},
  {"id":27,"colors":4,"moves":11,"target":755,"board":[3,3,3,0,3,0,3,3,1,0,3,1,0,1,1,1,1,0,2,0,3,3,2,0,3,0,2,3,0,2,0,3,0,0,1,0,2,3,2,0,2,3,3,2,0,2,3,1,3,2,0,1,3,3,2,2,0,3,1,0,3,0,1,3]},
  {"id":28,"colors":4,"moves":11,"target":770,"board":[2,1,2,3,0,1,3,0,3,1,2,3,3,3,2,3,2,3,3,3,3,0,0,2,0,1,2,2,0,2,1,1,2,2,3,3,1,0,2,2,0,2,1,0,1,0,1,1,1,2,0,1,0,1,1,0,0,3,3,3,1,0,0,0]},
  {"id":29,"colors":4,"moves":11,"target":785,"board":[1,3,2,0,0,0,0,1,2,2,1,1,3,2,1,2,2,0,1,0,0,0,2,0,3,3,0,3,0,1,1,2,3,1,3,2,3,3,2,1,1,2,1,0,1,0,0,0,2,1,0,0,0,0,2,1,2,0,2,3,0,2,1,3]},
  {"id":30,"colors":4,"moves":11,"target":800,"board":[1,1,3,1,1,0,1,1,3,3,2,3,3,0,2,1,1,1,3,0,0,0,1,0,1,3,0,1,3,3,0,0,2,1,2,1,1,2,2,1,2,0,0,2,0,2,1,2,3,1,0,3,0,1,1,0,0,2,2,3,3,3,2,1]},
  {"id":31,"colors":4,"moves":11,"target":815,"board":[2,0,3,1,0,3,2,2,1,1,1,2,1,2,1,0,0,2,3,1,3,2,1,3,3,0,0,0,3,3,0,2,1,2,0,2,1,1,3,2,3,1,0,1,3,2,2,3,0,2,1,3,1,0,1,1,1,1,2,2,0,2,3,0]},
  {"id":32,"colors":4,"moves":11,"target":830,"board":[3,1,0,0,3,2,2,0,2,2,3,3,2,1,1,0,0,0,2,1,0,1,1,1,0,0,2,1,3,2,3,2,2,1,0,1,0,0,2,3,1,2,1,1,0,2,2,1,3,3,3,2,2,0,1,0,2,3,3,1,3,3,3,1]},
  {"id":33,"colors":4,"moves":11,"target":845,"board":[2,1,3,1,1,2,1,1,2,0,2,0,3,2,0,3,0,3,1,3,0,1,1,3,1,3,0,2,1,1,0,2,3,2,3,3,3,3,0,0,2,2,3,3,2,2,2,3,1,2,3,1,2,3,0,1,0,1,1,3,2,1,0,1]},
  {"id":34,"colors":4,"moves":11,"target":860,"board":[1,2,0,3,2,0,0,3,2,1,1,3,3,2,0,2,1,3,3,0,1,3,0,3,3,3,0,3,0,3,1,0,2,3,3,1,2,3,3,0,3,0,1,2,1,2,3,1,1,3,1,1,2,1,1,3,3,1,3,0,2,0,2,3]},
  {"id":35,"colors":4,"moves":11,"target":875,"board":[0,1,1,3,3,1,0,3,2,2,0,1,2,2,0,2,2,1,0,0,1,2,0,0,3,3,2,2,2,2,0,0,3,3,3,0,3,1,3,2,2,3,1,2,3,1,0,1,0,0,0,1,1,0,1,2,2,0,0,3,3,2,2,1]},
  {"id":36,"colors":4,"moves":10,"target":760,"board":[1,3,3,0,0,0,0,3,0,2,0,3,3,0,3,3,3,0,2,0,3,2,0,1,3,1,2,3,2,3,1,0,3,2,3,3,3,1,3,1,2,3,0,0,1,3,2,1,2,3,3,1,0,3,0,3,3,0,2,2,1,0,0,1]},
  {"id":37,"colors":4,"moves":10,"target":770,"board":[2,0,0,2,2,3,2,0,3,1,0,2,0,1,2,1,1,2,2,2,2,0,2,1,3,1,3,0,3,0,0,2,3,0,1,0,0,2,2,1,3,0,3,0,1,1,2,3,3,0,2,1,0,1,0,3,0,1,2,1,2,0,2,2]},
  {"id":38,"colors":4,"moves":10,"target":780,"board":[1,1,2,0,0,1,1,3,2,3,0,2,3,2,0,0,3,2,3,0,1,0,0,1,2,1,2,0,2,3,0,3,1,1,3,2,2,2,3,1,1,2,3,1,1,0,0,0,0,3,0,2,1,0,3,3,3,1,2,2,3,0,3,2]},
  {"id":39,"colors":4,"moves":10,"target":790,"board":[1,0,2,2,2,0,0,0,2,0,0,1,3,2,3,1,1,2,1,2,3,2,2,0,2,1,0,0,2,1,3,0,2,1,3,0,1,0,1,1,2,3,0,2,3,2,1,2,3,0,2,0,1,1,1,1,2,2,1,0,1,0,1,1]},
  {"id":40,"colors":4,"moves":10,"target":800,"board":[0,1,0,2,2,3,2,2,0,0,1,2,1,0,2,2,0,1,2,2,3,0,1,1,2,1,3,0,2,2,1,2,1,0,2,3,0,3,2,2,1,3,1,2,3,3,2,1,3,3,1,0,3,1,0,1,2,2,3,3,3,2,0,0]},
  {"id":41,"colors":4,"moves":10,"target":810,"board":[3,0,0,1,3,1,0,3,3,2,3,2,0,3,1,2,0,1,1,3,2,3,3,3,3,1,1,1,2,1,2,2,1,2,3,2,2,1,3,3,0,1,2,0,1,0,3,3,3,3,2,2,2,2,0,0,3,1,2,0,0,3,1,3]},
  {"id":42,"colors":4,"moves":10,"target":820,"board":[1,1,3,2,2,3,1,1,0,3,2,3,0,2,1,1,0,3,3,0,2,1,0,0,2,1,0,3,1,1,3,1,2,1,0,3,1,0,1,0,2,3,3,0,3,3,0,2,1,2,0,2,3,3,1,2,2,2,2,1,0,2,2,0]},
  {"id":43,"colors":4,"moves":10,"target":830,"board":[1,3,3,2,1,1,0,0,3,1,0,0,0,2,0,3,2,1,1,2,2,1,2,1,2,2,1,1,0,2,3,2,3,1,1,2,2,1,1,3,1,3,2,0,3,0,3,3,0,0,0,0,2,2,2,1,1,1,2,1,1,1,0,1]},
  {"id":44,"colors":4,"moves":10,"target":840,"board":[2,0,1,0,0,2,1,0,2,2,1,1,1,2,1,3,3,1,0,3,3,1,3,3,2,0,1,2,3,0,1,0,3,1,0,1,2,0,3,2,0,2,3,0,3,2,2,1,2,2,3,0,2,3,0,1,3,2,3,0,2,0,3,3]},
  {"id":45,"colors":4,"moves":10,"target":850,"board":[0,2,0,3,0,3,3,3,3,3,0,1,2,1,2,3,2,3,0,2,0,0,2,2,3,3,2,0,1,3,2,0,3,3,2,3,1,0,2,3,1,2,1,3,1,2,3,3,0,1,3,0,2,3,0,0,2,2,3,2,0,0,0,2]},
  {"id":46,"colors":4,"moves":10,"target":860,"board":[0,3,2,3,1,3,0,1,1,0,0,1,0,2,3,2,3,3,1,2,3,1,3,0,0,2,0,3,1,2,2,0,2,0,1,1,0,0,2,0,0,3,3,1,3,1,2,3,0,2,0,2,1,1,0,3,0,1,1,1,0,3,0,3]},
  {"id":47,"colors":4,"moves":10,"target":870,"board":[2,0,0,0,3,3,1,1,0,3,1,2,2,0,2,0,1,2,3,1,1,1,3,3,0,1,3,2,2,0,2,2,0,0,0,0,2,0,0,3,2,0,3,2,0,1,0,2,0,1,3,3,1,2,1,3,1,3,1,3,1,0,2,0]},
  {"id":48,"colors":4,"moves":10,"target":880,"board":[1,0,1,3,1,0,1,2,3,3,2,1,1,0,0,3,3,1,1,1,2,2,0,2,2,0,2,0,3,2,3,1,2,2,3,1,2,3,3,3,0,3,2,3,3,2,3,0,2,0,2,2,3,3,1,0,2,2,0,1,0,1,3,2]},
  {"id":49,"colors":4,"moves":10,"target":890,"board":[2,0,1,2,2,3,2,1,3,3,1,1,1,1,2,3,3,3,1,0,2,0,1,0,0,2,3,1,0,0,1,3,0,2,2,2,2,3,0,1,2,1,0,2,1,3,3,1,0,1,1,0,2,3,3,3,2,3,2,3,2,2,2,1]},
  {"id":50,"colors":4,"moves":10,"target":900,"board":[2,1,0,1,2,1,3,2,0,0,1,0,2,0,2,2,3,2,0,3,0,1,1,0,3,3,1,1,0,1,1,3,0,3,3,1,1,3,0,1,2,1,1,0,3,1,3,2,1,1,1,2,0,2,1,2,2,2,3,1,3,2,1,0]},
  {"id":51,"colors":4,"moves":10,"target":908,"board":[2,0,1,2,2,0,3,0,3,2,3,1,1,3,2,3,0,1,0,1,2,2,3,2,2,0,0,0,1,2,2,3,1,0,0,3,0,0,1,1,1,1,1,3,3,1,2,0,3,3,1,0,2,2,3,1,2,2,1,3,2,2,2,0]},
  {"id":52,"colors":4,"moves":10,"target":916,"board":[3,3,0,3,0,2,3,3,2,2,0,2,1,2,1,3,3,2,0,3,2,2,2,3,2,0,3,0,1,2,1,3,1,1,0,2,3,1,3,2,1,1,1,2,1,1,3,3,3,1,1,2,2,0,3,2,0,1,1,2,1,3,0,1]},
  {"id":53,"colors":4,"moves":10,"target":924,"board":[3,0,2,2,1,3,3,2,2,0,2,3,1,0,3,3,1,2,1,1,1,1,2,0,2,2,0,0,1,3,0,0,1,3,1,2,2,3,0,3,2,0,2,3,0,3,1,2,3,1,2,0,2,1,0,1,0,2,1,0,1,1,3,3]},
  {"id":54,"colors":4,"moves":10,"target":932,"board":[1,1,0,3,2,0,3,3,2,1,0,0,1,1,2,2,1,3,3,1,3,3,3,3,0,2,1,1,0,3,0,0,3,0,2,3,1,2,0,1,3,0,2,0,1,1,1,0,3,0,1,1,1,0,1,0,3,2,0,0,1,3,1,0]},
  {"id":55,"colors":4,"moves":10,"target":940,"board":[2,0,2,0,1,1,1,0,0,0,1,3,2,2,2,0,2,0,2,0,2,2,2,2,3,2,0,1,2,1,0,1,3,2,3,3,0,0,2,2,3,0,0,0,2,2,0,3,2,3,3,2,3,3,3,2,2,0,3,1,0,2,2,0]},
  {"id":56,"colors":4,"moves":10,"target":948,"board":[2,0,0,1,3,0,3,2,2,0,2,3,3,1,0,0,2,3,0,0,0,3,2,3,0,1,0,2,1,3,0,0,1,2,2,0,0,2,1,3,0,3,0,3,3,0,3,1,0,3,2,3,1,0,1,1,2,0,1,2,3,0,3,0]},
  {"id":57,"colors":4,"moves":10,"target":956,"board":[1,2,1,2,0,3,3,3,0,3,0,2,1,0,3,3,0,3,1,2,2,3,3,0,1,1,0,3,1,0,3,2,1,2,2,3,0,1,2,0,0,0,1,2,2,1,3,3,0,1,1,3,2,1,3,0,2,2,1,3,0,1,1,3]},
  {"id":58,"colors":4,"moves":10,"target":964,"board":[1,1,2,3,0,0,3,2,0,3,3,1,0,0,0,1,1,3,2,2,2,1,1,3,3,2,0,2,1,2,2,0,3,3,3,2,0,0,3,3,2,0,3,3,2,3,2,3,0,1,2,0,0,0,1,1,3,0,3,0,1,2,3,0]},
  {"id":59,"colors":4,"moves":10,"target":972,"board":[1,0,2,0,0,3,1,1,2,3,3,3,0,0,1,1,3,2,3,1,3,1,0,2,1,3,1,2,0,3,3,3,2,3,2,0,2,1,3,2,2,3,1,1,3,1,3,1,0,2,3,2,1,2,0,3,2,2,3,3,0,3,2,1]},
  {"id":60,"colors":4,"moves":10,"target":980,"board":[3,0,1,2,3,0,2,0,0,3,3,1,1,1,3,2,1,1,1,1,3,2,1,3,0,2,2,0,0,2,0,0,2,1,3,0,2,3,3,3,0,0,1,0,0,0,0,3,1,0,3,1,2,1,0,0,1,3,0,1,1,1,2,0]},
  {"id":61,"colors":4,"moves":10,"target":988,"board":[1,2,1,0,1,3,2,2,1,0,3,1,2,2,0,2,3,0,2,1,1,3,2,0,2,3,0,3,1,1,3,1,3,1,0,3,0,0,0,2,1,0,3,0,2,0,0,2,1,0,3,0,2,2,1,2,0,0,1,1,0,3,3,0]},
  {"id":62,"colors":4,"moves":10,"target":996,"board":[0,0,0,1,3,0,0,0,2,0,3,2,3,2,0,3,0,3,3,3,1,2,2,3,3,1,3,0,3,3,1,1,3,2,0,3,0,1,3,1,1,0,1,1,1,1,2,1,3,1,3,3,2,0,2,2,3,3,0,3,1,1,1,0]},
  {"id":63,"colors":4,"moves":10,"target":1004,"board":[3,3,3,0,1,3,0,0,2,1,2,3,2,0,2,3,1,0,1,3,0,3,2,1,1,0,3,2,2,2,3,1,0,1,2,3,3,2,2,0,0,1,0,1,3,2,0,0,0,2,2,2,2,1,2,3,3,2,3,2,2,3,3,1]},
  {"id":64,"colors":4,"moves":10,"target":1012,"board":[3,0,1,0,2,3,2,0,0,2,3,0,2,1,0,1,0,0,2,2,1,1,2,3,1,0,1,0,1,1,0,1,2,0,2,1,3,1,0,2,0,0,0,1,1,2,0,2,2,2,2,0,0,3,2,3,2,1,3,1,2,0,0,1]},
  {"id":65,"colors":4,"moves":10,"target":1020,"board":[0,1,1,3,2,2,1,3,1,3,0,1,1,1,3,3,1,2,3,2,0,1,2,0,3,0,1,1,0,3,0,0,2,2,1,0,2,1,3,3,3,2,0,0,2,1,2,3,3,2,3,3,0,1,1,1,0,1,3,1,2,3,2,2]},
  {"id":66,"colors":5,"moves":11,"target":860,"board":[2,3,4,2,2,0,1,1,4,4,0,2,2,0,2,4,4,0,2,3,4,4,4,0,4,0,3,2,0,2,0,1,4,4,4,1,1,2,3,4,4,3,2,1,4,1,3,3,4,3,3,1,4,3,4,0,4,4,0,0,3,3,0,3]},
  {"id":67,"colors":5,"moves":11,"target":870,"board":[1,2,2,0,0,2,4,3,3,4,4,2,3,4,0,3,1,1,4,1,3,4,0,4,4,4,2,3,2,2,0,1,4,4,1,2,1,2,4,3,1,1,3,3,2,0,1,2,0,1,4,4,0,3,1,0,3,0,1,0,3,0,4,4]},
  {"id":68,"colors":5,"moves":11,"target":880,"board":[0,4,1,2,0,0,3,3,4,0,4,1,1,1,3,3,3,1,3,3,3,3,4,2,4,2,4,4,1,1,0,4,2,2,2,0,2,0,1,0,0,0,3,4,1,0,3,4,3,4,2,1,2,3,3,4,4,0,4,0,2,2,3,0]},
  {"id":69,"colors":5,"moves":11,"target":890,"board":[3,2,1,0,2,2,4,1,2,2,4,2,2,2,4,4,1,1,1,0,3,0,0,0,0,0,2,2,3,0,3,2,1,1,3,1,3,4,3,1,1,3,4,1,3,0,2,1,3,4,2,2,3,4,0,0,2,3,4,0,1,0,0,4]},
  {"id":70,"colors":5,"moves":11,"target":900,"board":[3,2,2,0,1,0,3,0,1,0,3,0,4,0,2,0,0,3,2,0,3,1,2,4,4,3,1,4,4,0,4,2,2,4,0,4,4,4,2,0,4,1,2,4,1,0,1,1,2,2,3,1,4,3,4,1,0,0,1,1,0,0,3,0]},
  {"id":71,"colors":5,"moves":11,"target":910,"board":[1,1,1,2,3,1,4,0,3,4,3,4,0,4,2,2,4,3,3,4,2,1,3,1,1,0,2,2,1,0,4,0,0,1,4,2,2,0,0,0,2,2,0,2,2,2,0,2,4,3,4,2,1,1,1,4,1,1,0,0,3,2,4,3]},
  {"id":72,"colors":5,"moves":11,"target":920,"board":[3,3,2,0,0,1,4,1,4,0,2,3,0,2,4,3,4,4,2,3,2,1,3,2,3,2,1,2,2,4,1,0,3,2,1,2,2,2,2,2,3,0,3,2,4,0,0,2,2,0,2,4,1,1,4,1,1,0,3,2,2,1,4,3]},
  {"id":73,"colors":5,"moves":11,"target":930,"board":[4,4,2,0,0,1,3,1,4,4,2,3,2,0,2,4,3,3,2,2,0,3,1,0,4,2,0,4,2,2,1,3,4,1,4,0,3,2,3,0,1,1,1,4,4,4,3,3,2,4,0,0,4,4,0,0,4,4,3,0,2,0,4,1]},
  {"id":74,"colors":5,"moves":11,"target":940,"board":[4,0,2,3,3,4,4,2,4,2,1,3,3,3,3,0,3,1,4,1,3,3,0,2,3,1,3,3,0,4,4,0,0,3,0,1,3,1,4,1,3,3,0,0,2,3,2,3,1,1,2,4,3,2,4,3,0,1,4,1,1,4,3,1]},
  {"id":75,"colors":5,"moves":11,"target":950,"board":[3,3,3,3,0,1,1,4,0,3,0,4,0,4,2,3,4,2,0,0,3,4,1,1,4,0,0,0,3,4,1,2,0,4,1,3,0,0,3,3,1,0,2,4,1,1,0,3,3,2,3,0,3,0,3,3,1,0,0,4,2,4,0,4]},
  {"id":76,"colors":5,"moves":11,"target":960,"board":[4,2,1,2,3,4,0,2,1,0,1,3,2,0,1,1,3,4,2,3,1,1,4,3,2,2,2,2,1,3,1,1,4,0,2,2,3,4,2,4,0,0,1,0,1,0,4,2,3,0,2,0,2,3,3,1,4,0,3,4,2,4,3,0]},
  {"id":77,"colors":5,"moves":11,"target":970,"board":[0,3,3,2,1,4,0,0,0,3,2,2,1,0,0,1,1,1,4,4,3,3,3,4,3,1,4,3,0,2,0,0,1,3,2,3,1,2,2,0,2,0,4,3,3,3,3,0,3,2,0,2,3,4,4,4,3,0,0,1,2,0,3,4]},
  {"id":78,"colors":5,"moves":11,"target":980,"board":[4,0,3,0,4,0,1,2,3,1,0,1,1,1,4,4,1,0,0,1,3,0,4,1,0,2,3,4,2,1,1,4,2,0,4,0,2,0,3,4,0,3,1,3,1,3,2,2,3,4,2,1,3,4,0,3,4,3,3,4,2,2,2,0]},
  {"id":79,"colors":5,"moves":11,"target":990,"board":[1,0,0,0,0,0,1,4,0,0,0,1,3,1,1,1,3,4,4,0,1,4,2,3,3,1,2,3,1,0,1,1,3,3,3,0,1,4,2,0,2,3,0,1,1,3,1,1,1,2,0,3,3,0,3,2,0,1,1,4,2,0,0,3]},
  {"id":80,"colors":5,"moves":11,"target":1000,"board":[0,0,2,3,0,0,2,0,3,0,4,4,2,0,2,0,0,3,1,2,0,3,0,2,1,3,3,0,3,4,0,1,4,3,2,4,2,4,0,2,0,1,2,2,0,3,0,3,1,1,0,1,1,1,1,3,3,0,4,1,2,1,2,1]},
  {"id":81,"colors":5,"moves":10,"target":960,"board":[4,2,2,0,2,0,1,0,0,1,0,1,2,4,2,1,1,3,4,1,3,2,2,1,3,0,3,1,3,2,4,0,3,4,0,0,1,0,3,2,3,3,2,2,4,2,2,3,0,1,2,0,4,2,3,2,2,4,2,3,0,1,2,1]},
  {"id":82,"colors":5,"moves":10,"target":970,"board":[4,3,1,3,0,4,1,0,4,3,1,3,0,4,3,1,1,1,3,4,0,0,3,1,1,1,0,0,0,1,4,2,1,0,4,4,3,1,4,4,1,4,1,1,1,4,0,4,1,2,4,1,0,4,3,4,3,1,4,4,0,0,3,0]},
  {"id":83,"colors":5,"moves":10,"target":980,"board":[0,2,4,1,2,2,0,0,1,3,4,0,0,4,0,3,0,1,1,0,0,0,0,0,0,3,3,4,2,0,3,0,0,1,0,3,3,0,3,3,1,4,4,0,2,3,1,3,2,3,3,3,1,4,2,3,4,0,1,0,3,1,4,4]},
  {"id":84,"colors":5,"moves":10,"target":990,"board":[3,3,0,4,1,1,2,4,0,2,3,0,3,4,4,2,2,3,1,3,3,3,1,2,4,1,1,4,2,3,0,1,0,0,4,4,4,3,1,4,2,0,0,0,4,4,4,4,4,3,3,2,0,2,4,4,1,4,0,3,2,1,3,1]},
  {"id":85,"colors":5,"moves":10,"target":1000,"board":[0,2,1,3,1,1,2,2,4,2,4,3,0,1,0,1,1,1,1,4,3,3,3,2,4,1,3,4,3,3,0,4,1,4,3,0,3,3,2,1,0,2,2,4,1,3,3,4,4,4,1,3,1,3,0,2,2,4,4,4,2,0,1,3]},
  {"id":86,"colors":5,"moves":10,"target":1010,"board":[0,2,3,3,2,3,3,2,4,0,0,3,0,0,2,4,3,0,4,4,4,3,3,4,3,2,4,4,1,3,0,0,1,1,3,1,4,3,4,0,0,4,3,0,1,2,0,0,3,0,4,3,2,0,0,3,1,1,3,4,4,3,0,2]},
  {"id":87,"colors":5,"moves":10,"target":1020,"board":[1,3,4,0,2,2,2,3,0,4,0,4,0,0,4,1,4,1,2,3,3,3,0,3,4,4,4,1,4,0,3,2,2,4,4,0,0,2,0,2,4,4,3,3,3,4,3,0,3,4,2,1,4,1,3,0,0,0,0,1,3,1,0,0]},
  {"id":88,"colors":5,"moves":10,"target":1030,"board":[2,3,1,0,1,0,4,3,4,1,1,2,2,4,2,3,2,3,1,4,3,2,4,0,4,0,1,0,4,2,1,4,2,4,3,1,3,0,2,0,1,3,2,0,2,2,0,3,0,1,0,0,0,0,2,1,3,2,2,3,2,1,0,3]},
  {"id":89,"colors":5,"moves":10,"target":1040,"board":[4,0,0,3,0,0,3,2,3,4,0,0,0,3,2,4,2,2,4,2,2,2,2,0,0,3,3,0,2,1,3,3,2,0,1,3,0,1,2,2,1,1,2,3,1,3,0,1,4,1,4,3,0,3,4,3,3,0,0,0,3,3,0,2]},
  {"id":90,"colors":5,"moves":10,"target":1050,"board":[1,4,0,3,3,1,2,3,0,2,0,2,4,2,4,3,3,1,0,1,3,1,2,2,1,1,0,3,4,4,3,4,0,3,3,3,1,0,2,4,0,0,0,3,3,3,3,1,2,1,2,2,2,1,0,2,1,3,1,3,3,1,0,4]},
  {"id":91,"colors":5,"moves":10,"target":1065,"board":[2,1,3,4,3,1,0,3,1,1,2,1,0,1,2,2,3,1,0,4,4,1,1,3,3,1,4,0,4,1,4,4,3,1,1,4,3,2,4,4,0,1,4,0,4,2,1,4,1,2,3,3,0,4,3,1,2,1,3,4,0,3,0,2]},
  {"id":92,"colors":5,"moves":10,"target":1080,"board":[2,0,0,2,4,1,4,4,0,2,0,3,1,0,3,1,2,2,2,3,3,2,1,4,2,0,0,4,3,0,0,3,2,4,2,0,0,4,3,0,2,2,1,0,3,4,4,3,3,2,2,1,2,3,2,3,4,4,0,3,1,1,1,1]},
  {"id":93,"colors":5,"moves":10,"target":1095,"board":[3,4,1,1,1,3,4,2,3,3,4,3,0,4,2,2,3,3,1,1,3,0,3,1,1,1,1,2,4,2,0,1,1,4,4,0,0,3,3,1,1,4,4,1,2,4,1,2,0,0,4,2,3,0,3,4,4,3,2,1,3,2,4,4]},
  {"id":94,"colors":5,"moves":10,"target":1110,"board":[0,4,3,1,1,1,0,1,0,2,1,2,3,1,4,3,2,2,0,3,3,3,1,3,3,0,4,0,1,0,1,4,4,2,0,4,1,2,3,2,4,0,1,4,2,3,1,2,3,0,4,1,3,3,2,2,1,2,2,2,2,0,3,2]},
  {"id":95,"colors":5,"moves":10,"target":1125,"board":[3,0,1,4,1,1,3,0,4,1,4,3,0,3,0,4,1,1,3,0,1,0,0,3,0,2,2,2,0,1,1,1,1,2,2,2,1,1,4,2,0,0,2,0,0,1,0,2,2,0,2,0,3,4,2,0,1,1,3,1,4,2,1,2]},
  {"id":96,"colors":5,"moves":10,"target":1140,"board":[1,1,0,0,4,1,1,1,0,0,0,0,3,3,4,4,2,1,1,3,0,1,0,3,0,1,1,0,2,0,4,1,4,2,3,2,4,3,4,1,4,0,3,3,3,4,1,4,4,3,0,1,3,1,0,0,0,1,3,0,2,2,2,0]},
  {"id":97,"colors":5,"moves":10,"target":1155,"board":[3,3,1,3,3,0,3,1,4,3,1,3,4,0,1,4,1,1,4,3,1,2,3,2,4,0,4,4,0,3,1,2,1,1,4,2,3,1,2,0,1,1,3,4,2,4,3,3,0,1,1,4,4,4,4,4,0,2,2,3,4,3,2,2]},
  {"id":98,"colors":5,"moves":10,"target":1170,"board":[2,2,4,0,1,1,4,4,4,4,0,3,1,3,0,3,1,1,0,4,0,3,1,0,3,2,0,0,0,1,1,3,2,1,2,0,2,3,1,1,1,3,3,0,0,3,1,0,3,2,0,4,4,1,3,2,0,1,3,2,2,4,4,0]},
  {"id":99,"colors":5,"moves":10,"target":1185,"board":[4,3,1,2,0,3,3,1,0,1,0,1,0,1,1,1,1,0,0,3,4,4,1,2,4,3,4,0,0,1,2,3,0,1,4,4,4,4,2,3,1,0,3,2,4,2,0,4,0,0,1,4,0,0,2,4,0,0,3,3,3,0,0,1]},
  {"id":100,"colors":5,"moves":10,"target":1200,"board":[3,1,2,1,2,1,2,0,2,3,1,1,1,1,4,0,1,2,3,1,2,0,0,2,1,4,0,1,4,3,3,2,4,0,3,2,1,2,3,3,3,4,3,4,1,2,3,0,4,0,4,3,2,2,3,4,1,2,3,4,1,2,4,0]}
];


/* mulberry32 dengan state numerik -> bisa disimpan di state room */
function rngNext(a) {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return [((t ^ (t >>> 14)) >>> 0) / 4294967296, a];
}
function randInt(env, n) {
    const [v, a] = rngNext(env.rng);
    env.rng = a;
    return Math.floor(v * n);
}
function groupPoints(n) {
    const b = Math.max(0, n - 2);
    return n * 10 + b * b * 5;
}

/* flood-fill grup 4-connected sewarna (tile = {id, k}) */
function findGroup(board, r, c) {
    const t0 = board[r] && board[r][c];
    if (!t0) return [];
    const v = t0.k;
    const seen = new Set([r * SIZE + c]);
    const stack = [[r, c]];
    const out = [];
    while (stack.length) {
        const cur = stack.pop();
        out.push(cur);
        const rr = cur[0], cc = cur[1];
        const nb = [[rr - 1, cc], [rr + 1, cc], [rr, cc - 1], [rr, cc + 1]];
        for (const [nr, nc] of nb) {
            if (nr < 0 || nc < 0 || nr >= SIZE || nc >= SIZE) continue;
            const key = nr * SIZE + nc;
            if (seen.has(key)) continue;
            const t = board[nr][nc];
            if (!t || t.k !== v) continue;
            seen.add(key);
            stack.push([nr, nc]);
        }
    }
    out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return out;
}

function allGroups(board) {
    const seen = new Set();
    const groups = [];
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const key = r * SIZE + c;
            if (seen.has(key) || !board[r][c]) continue;
            const g = findGroup(board, r, c);
            g.forEach(([gr, gc]) => seen.add(gr * SIZE + gc));
            if (g.length >= GROUP_MIN) groups.push(g);
        }
    }
    groups.sort((a, b) => b.length - a.length);
    return groups;
}

function hasMove(board) {
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const t = board[r][c];
            if (!t) continue;
            if (r + 1 < SIZE && board[r + 1][c] && board[r + 1][c].k === t.k) return true;
            if (c + 1 < SIZE && board[r][c + 1] && board[r][c + 1].k === t.k) return true;
        }
    }
    return false;
}

/* hapus grup -> gravitasi (tile lama dipertahankan, id stabil untuk animasi)
   -> isi ulang dari atas dengan tile baru. Mengembalikan poin. */
function collapse(board, group, env, colorCount) {
    const cc2 = colorCount || DEFAULT_COLORS;
    const gone = new Set(group.map(([r, c]) => r * SIZE + c));
    for (let c = 0; c < SIZE; c++) {
        let w = SIZE - 1;
        for (let r = SIZE - 1; r >= 0; r--) {
            if (!gone.has(r * SIZE + c)) {
                board[w][c] = board[r][c];
                w--;
            }
        }
        for (; w >= 0; w--) board[w][c] = { id: env.nextId++, k: randInt(env, cc2) };
    }
    return groupPoints(group.length);
}

function reshuffleBoard(board, env, colorCount) {
    const cc2 = colorCount || DEFAULT_COLORS;
    const tiles = [];
    for (let r = 0; r < SIZE; r++)
        for (let c = 0; c < SIZE; c++)
            if (board[r][c]) tiles.push(board[r][c]);
    for (let tries = 0; tries < 60; tries++) {
        for (let i = tiles.length - 1; i > 0; i--) {
            const j = randInt(env, i + 1);
            const tmp = tiles[i]; tiles[i] = tiles[j]; tiles[j] = tmp;
        }
        let i = 0;
        for (let r = 0; r < SIZE; r++)
            for (let c = 0; c < SIZE; c++) board[r][c] = tiles[i++];
        if (hasMove(board)) return;
    }
    for (let r = 0; r < SIZE; r++)
        for (let c = 0; c < SIZE; c++) board[r][c].k = randInt(env, cc2);
    if (!hasMove(board)) board[0][1].k = board[0][0].k;
}

function cloneBoard(board) {
    return board.map((row) => row.map((t) => (t ? { id: t.id, k: t.k } : null)));
}

/* simulasi pemain greedy: bukti level bisa mencapai target */
function simulateGreedy(board, env, moves, colorCount) {
    const cc2 = colorCount || DEFAULT_COLORS;
    const b = cloneBoard(board);
    const e = { rng: env.rng, nextId: env.nextId };
    let total = 0;
    for (let i = 0; i < moves; i++) {
        let gs = allGroups(b);
        if (!gs.length) { reshuffleBoard(b, e, cc2); gs = allGroups(b); }
        if (!gs.length) break;
        total += collapse(b, gs[0], e, cc2);
    }
    return total;
}

/* generator level acak terverifikasi - dipakai untuk 101+ endless dan mode online */
function generateLevel(seed, opts = {}) {
    const colorCount = opts.colors || DEFAULT_COLORS;
    const movesEach = opts.moves || DEFAULT_MOVES_EACH;
    const targetScore = opts.target || DEFAULT_TARGET;
    let best = null, fallback = null;
    for (let attempt = 0; attempt < 60; attempt++) {
        const s = (seed === undefined
            ? Math.floor(Math.random() * 4294967296)
            : (seed + attempt * 0x9e3779b1)) >>> 0;
        const env = { rng: s, nextId: 1 };
        const board = [];
        for (let r = 0; r < SIZE; r++) {
            const row = [];
            for (let c = 0; c < SIZE; c++) row.push({ id: env.nextId++, k: randInt(env, colorCount) });
            board.push(row);
        }
        const cand = { board, rng: env.rng, nextId: env.nextId, seed: s, potential: 0, colors: colorCount, moves: movesEach, target: targetScore };
        fallback = cand;
        if (!hasMove(board)) continue;
        cand.potential = simulateGreedy(board, env, movesEach, colorCount);
        if (cand.potential >= targetScore) return cand;
        if (!best || cand.potential > best.potential) best = cand;
    }
    if (!best) { fallback.board[0][1].k = fallback.board[0][0].k; best = fallback; }
    if (best.potential < targetScore) best.target = Math.max(100, Math.floor(best.potential * 0.9 / 10) * 10);
    return best;
}

function boardFromFlat(flat) {
    const board = [];
    for (let r = 0; r < SIZE; r++) {
        const row = [];
        for (let c = 0; c < SIZE; c++) row.push({ id: r * SIZE + c + 1, k: flat[r * SIZE + c] | 0 });
        board.push(row);
    }
    return board;
}

function endlessConfig(n) {
    const tier = Math.max(1, n - CAMPAIGN_LEVELS);
    const colors = tier < 30 ? 4 : 5;
    const moves = Math.max(8, 10 - Math.floor(tier / 50));
    const target = (colors === 4 ? 900 : 1050) + Math.min(tier, 120) * 8;
    return { colors, moves, target };
}

function getLevelConfig(n) {
    const levelNum = Math.max(1, n | 0);
    if (levelNum <= CAMPAIGN_LEVELS) {
        const L = LEVELS[levelNum - 1];
        return { id: levelNum, colors: L.colors, moves: L.moves, target: L.target, board: boardFromFlat(L.board), predefined: true, seed: 0, potential: L.target };
    }
    const cfg = endlessConfig(levelNum);
    const seed = ((levelNum * 2654435761) ^ 0xA5A5A5A5) >>> 0;
    const gen = generateLevel(seed, cfg);
    return { id: levelNum, colors: cfg.colors, moves: gen.moves || cfg.moves, target: gen.target || cfg.target, board: gen.board, predefined: false, seed: gen.seed, potential: gen.potential, rng: gen.rng, nextId: gen.nextId };
}

function newGameState(online, levelNum) {
    const n = Math.max(1, levelNum | 0);
    const cfg = online ? generateLevel(undefined, { colors: DEFAULT_COLORS, moves: DEFAULT_MOVES_EACH, target: DEFAULT_TARGET }) : getLevelConfig(n);
    const board = cfg.board;
    const rng = cfg.rng !== undefined ? cfg.rng : ((cfg.seed || ((Math.random() * 4294967296) >>> 0)) >>> 0);
    const nextId = cfg.nextId !== undefined ? cfg.nextId : (SIZE * SIZE + 1);
    // For predefined levels, rng is derived from seed for deterministic refill
    let stateRng = rng;
    let stateNextId = nextId;
    if (cfg.predefined) {
        // initialize rng from a seed derived from level id so refills are deterministic
        let env = { rng: ((n * 2654435761) ^ 0xC0FFEE) >>> 0, nextId: SIZE * SIZE + 1 };
        stateRng = env.rng; stateNextId = env.nextId;
    } else if (cfg.rng !== undefined) {
        stateRng = cfg.rng; stateNextId = cfg.nextId;
    }
    const seats = [0, 1];
    if (online && Math.random() < 0.5) { seats[0] = 1; seats[1] = 0; }
    const starter = Math.random() < 0.5 ? 0 : 1;
    return {
        v: 2,
        level: n,
        colors: cfg.colors,
        movesEach: cfg.moves,
        target: cfg.target,
        predefined: !!cfg.predefined,
        seed: cfg.seed || 0,
        rng: stateRng,
        nextId: stateNextId,
        board: board,
        seats,
        turn: starter,
        starter,
        scores: [0, 0],
        moves: [cfg.moves, cfg.moves],
        phase: "playing",
        winner: null,
        cheated: false,
        seq: 0,
        lastEvent: null,
    };
}

/* ================= mount ================= */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"tap-match"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } , category = META.category} = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;
    let disposed = false;

    /* ---------- UI lokal (tidak diserialisasi) ---------- */
    let cursor = { r: 3, c: 3 };
    let showCursor = false;
    let hover = null;
    let showHelp = !online;
    let showCheats = false;
    let paused = false;
    let padForced = false;
    let hintCells = null;
    let localMsg = null;
    let prevSeq = -1;
    let prevScores = [0, 0];
    let best = 0;
    try { best = Number(localStorage.getItem(META.bestKey)) || 0; } catch (e) { /* abaikan */ }
    let progress = online ? { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 1 } : loadProgress();
    let campaignLevel = online ? 1 : Math.max(1, progress.unlocked || 1);
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("tapMatchHelpSeen") === "1"; } catch (e) { seenHelp = true; }
    if (!seenHelp) {
        showHelp = true;
        try { localStorage.setItem("tapMatchHelpSeen", "1"); } catch (e) { /* storage blocked */ }
    }

    /* timers yang bisa dibekukan: sisa waktu dihitung ulang dari Date.now() saat resume */
    let timers = [];
    function armTimer(entry) {
        entry.startedAt = Date.now();
        entry.t = setTimeout(() => {
            timers = timers.filter((x) => x !== entry);
            if (!disposed && !paused) entry.fn();
        }, Math.max(0, entry.left));
    }
    function later(fn, ms) {
        const entry = { fn, left: Math.max(0, ms), startedAt: 0, t: null };
        timers.push(entry);
        if (!paused) armTimer(entry);
        return entry;
    }
    function clearTimers() { timers.forEach((e) => clearTimeout(e.t)); timers = []; }
    function pauseTimers() {
        if (paused) return;
        paused = true;
        timers.forEach((e) => {
            clearTimeout(e.t);
            e.left = Math.max(0, e.left - (Date.now() - e.startedAt));
        });
    }
    function resumeTimers() {
        if (!paused) return;
        paused = false;
        timers.forEach(armTimer);
    }
    function frozen() {
        return paused || showHelp || showCheats || !state || state.phase !== "playing";
    }
    let botTimer = null;

    /* ---------- markup + CSS (scoped .tm) ---------- */  const kitUI = createGameShell(root, {
    prefix: "tm",
    boardClass: "tm-panel",
    category: context.category || META.category,
    hud: { keys: { best: "best" }, },
    info: [
    { raw: "<span class=\"tm-chip game-status gui-chip\" data-chip=\"status\"><i class=\"game-status-dot\"></i><span data-hud=\"status\">Siap</span></span>" },
    { raw: "<span class=\"tm-chip tm-seat gui-chip\" data-seat=\"0\"><span class=\"tm-seat-tag\">P1</span><span class=\"tm-name\" data-hud=\"name0\">Kamu</span><b data-hud=\"score0\">0</b><span class=\"tm-mini\" data-hud=\"moves0\">${DEFAULT_MOVES_EACH} mv</span><span class=\"tm-bar\"><i data-hud=\"bar0\"></i></span></span>" },
    { raw: "<span class=\"tm-chip gui-chip\">LV <b data-hud=\"level\">1</b></span>" },
    { raw: "<span class=\"tm-chip gui-chip\">TARGET <b data-hud=\"target\">${DEFAULT_TARGET}</b></span>" },
    { raw: "<span class=\"tm-chip gui-chip\" data-hud=\"best\">BEST LV <b data-best=\"\">0</b></span>" },
    { raw: "<span class=\"tm-chip gui-chip\" data-hud=\"msg\" hidden=\"\"></span>" },
    { raw: "<span class=\"tm-chip gui-chip\" data-hud=\"preview\" hidden=\"\"></span>" }
    ],
    controls: [
    { label: "Hint", attrs: "type=\"button\" data-hint=\"\"" },
    { label: "Controls", attrs: "type=\"button\" data-pad-toggle=\"\"" }
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        board.insertAdjacentHTML("beforeend", "<div class=\"tm-wrap\">\r\n      <div class=\"tm-play\" data-boardgrid=\"\" role=\"application\" aria-label=\"Papan Tap Match\" tabindex=\"0\">\r\n        <div class=\"tm-tiles\" data-tiles=\"\"></div>\r\n        <div class=\"tm-cursor\" data-cursor=\"\" hidden=\"\"></div>\r\n        <div class=\"tm-fx\" data-fx=\"\"></div>\r\n      </div>\r\n    </div>");
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
      { title: "How to play", items: ["<span class=\"tm-stepno\">1</span><span>Ketuk grup berisi <b>${GROUP_MIN}+ balok sewarna</b> yang terhubung (atas/bawah/kiri/kanan) untuk membersihkannya.</span>","<span class=\"tm-stepno\">2</span><span>Balok di atasnya <b>jatuh</b>, lalu balok baru turun dari atas. Grup besar memberi poin jauh lebih besar.</span>","<span class=\"tm-stepno\">3</span><span>Pemain bergiliran, masing-masing <b data-hud=\"help-moves\">${DEFAULT_MOVES_EACH}</b> langkah. Pertama mencapai <b data-hud=\"help-target\">${DEFAULT_TARGET}</b> poin menang; jika langkah habis, skor tertinggi menang.</span>","<span class=\"tm-stepno\">4</span><span>Level dibangkitkan acak dan <b>dijamin bisa diselesaikan</b>. Undian menentukan giliran pertama (dan posisi P1/P2 saat multiplayer).</span>"], paragraphs: [] }
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        cardActions: [
      { key: "cheat", value: "points", label: "+150 poinTambah skor kamu langsung" },
      { key: "cheat", value: "moves", label: "+3 langkahTambah jatah langkah kamu" },
      { key: "cheat", value: "shuffle", label: "Acak papanSebar ulang semua balok" },
      { key: "cheat", value: "paint", label: "Kurangi jadi 2 warnaGrup raksasa jadi mudah dibuat" },
      { key: "cheat", value: "skip", label: "Lewati giliran botRebut giliran saat bot berpikir" },
      { key: "cheat", value: "hint", label: "Sorot grup terbaikGratis, tidak dihitung cheat" },
      { key: "cheat", value: "win", label: "Menang instanAkhiri ronde sekarang" }
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    over: {
      title: "<span data-over=\"title\">Selesai</span>",
      body: "<div ></div> <div class=\"tm-body\"> <p data-over=\"body\"></p> <p data-over=\"wait\" hidden=\"\">Menunggu host memulai ulang…</p> </div> <div ><span >Best <b data-best2=\"\">0</b></span><div ><button class=\"gui-btn gui-primary\" type=\"button\" data-restart=\"\" data-over=\"again\">Main lagi</button><button class=\"gui-btn\" type=\"button\" data-exit=\"\">Keluar</button></div></div>",
    },
    wait: {
      title: "Menunggu host…",
      body: "<div ></div> <div class=\"tm-body\"><p>Papan akan muncul begitu host menyiarkan state permainan.</p></div>",
    }
    },
  pad: {
    build(padEl, { mk }) {
      padEl.setAttribute("data-pad", "");
      padEl.insertAdjacentHTML("beforeend", "<div class=\"tm-dpad\">\r\n      <button class=\"tm-btn tm-pbtn tm-up\" type=\"button\" data-act=\"pad-up\" aria-label=\"Atas\"><svg viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 14l6-6 6 6\"></path></svg></button>\r\n      <button class=\"tm-btn tm-pbtn tm-left\" type=\"button\" data-act=\"pad-left\" aria-label=\"Kiri\"><svg viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M14 6l-6 6 6 6\"></path></svg></button>\r\n      <button class=\"tm-btn tm-pbtn tm-center primary\" type=\"button\" data-act=\"pad-tap\" aria-label=\"Ketuk grup\"><svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><circle cx=\"12\" cy=\"12\" r=\"8\"></circle><circle cx=\"12\" cy=\"12\" r=\"2.4\" fill=\"currentColor\" stroke=\"none\"></circle></svg></button>\r\n      <button class=\"tm-btn tm-pbtn tm-right\" type=\"button\" data-act=\"pad-right\" aria-label=\"Kanan\"><svg viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M10 6l6 6-6 6\"></path></svg></button>\r\n      <button class=\"tm-btn tm-pbtn tm-down\" type=\"button\" data-act=\"pad-down\" aria-label=\"Bawah\"><svg viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 10l6 6 6-6\"></path></svg></button>\r\n    </div>\r\n    <div class=\"tm-pad-side\">\r\n      <button class=\"tm-btn\" type=\"button\" data-hint=\"\">Hint</button>\r\n      <button class=\"tm-btn\" type=\"button\" data-help=\"\">Cara main</button>\r\n    </div>");
    },
  },
  });

  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
  (() => { const b = root.querySelector('[data-ov="help"] .gui-body'); if (b && !root.querySelector('[data-act="start"]')) b.insertAdjacentHTML("beforeend", '<button type="button" class="gui-btn gui-primary" data-act="start">Start</button>'); })();
  (() => { const c = root.querySelector('[data-seat="0"]'); if (c && !root.querySelector('[data-seat="1"]')) { const n = c.cloneNode(true); n.setAttribute("data-seat", "1"); for (const [a, b] of [["name0", "name1"], ["score0", "score1"], ["moves0", "moves1"], ["bar0", "bar1"]]) { const el = n.querySelector('[data-hud="' + a + '"]'); if (el) el.setAttribute("data-hud", b); } root.querySelector(".gui-info")?.appendChild(n); } })();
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
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("tm-btn-label"));


    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const boardPanel = $("[data-board]");
    const boardEl = $("[data-boardgrid]");
    const tilesEl = $("[data-tiles]");
    const cursorEl = $("[data-cursor]");
    const fxEl = $("[data-fx]");
    const hud = {
        msg: $('[data-hud="msg"]'),
        preview: $('[data-hud="preview"]'),
        best: $('[data-hud="best"]'),
        name: [$('[data-hud="name0"]'), $('[data-hud="name1"]')],
        score: [$('[data-hud="score0"]'), $('[data-hud="score1"]')],
        moves: [$('[data-hud="moves0"]'), $('[data-hud="moves1"]')],
        bar: [$('[data-hud="bar0"]'), $('[data-hud="bar1"]')],
    };
    const msgEl = hud.msg;
    const previewEl = hud.preview;
    const statusEl = $("[data-hud='status']");
    const dotEl = $(".game-status-dot");
    const seatEls = [$('[data-seat="0"]'), $('[data-seat="1"]')];
    const ov = {
        help: $('[data-ov="help"]'),
        cheats: $('[data-ov="cheats"]'),
        pause: $('[data-ov="pause"]'),
        over: $('[data-ov="over"]'),
        wait: $('[data-ov="wait"]'),
    };
    const helpStartBtn = $('[data-act="start"]');
    const overTitle = $('[data-over="title"]');
    const overBody = $('[data-over="body"]');
    const overAgain = $('[data-over="again"]');
    const overWait = $('[data-over="wait"]');
    const bestEl = $("[data-best]");
    const bestEl2 = $("[data-best2]");
    const padEl = $("[data-pad]");
    const cheatBtn = $("[data-cheats]");
    const restartBtn = $("[data-restart]");
    const padToggleBtn = $('[data-pad-toggle]');
    const pauseBtn = $("[data-pause]");

    /* keep the 8x8 playfield square while the board panel fills the available height */
    function fitBoard() {
        const r = boardPanel && boardPanel.getBoundingClientRect ? boardPanel.getBoundingClientRect() : null;
        if (!r || !boardEl) return;
        const top = boardPanel.querySelector(".gui-board-top");
        const topH = top ? top.getBoundingClientRect().height + 12 : 0;
        boardPanel.style.setProperty("--tm-top", topH + "px");
        const availW = (r.width || 280) - 20;
        const availH = (r.height || 280) - topH - 20;
        const size = Math.max(140, Math.min(availW, availH));
        boardEl.style.width = size + "px";
        boardEl.style.height = size + "px";
    }

    /* ---------- util ---------- */
    function esc(s) {
        return String(s).split("&").join("&amp;").split("<").join("&lt;")
            .split(">").join("&gt;").split('"').join("&quot;").split("'").join("&#39;");
    }
    function mySeat() {
        return online ? (state && state.seats ? state.seats[playerIndex] : playerIndex) : 0;
    }
    function oppName() {
        const ps = roomData && (roomData.players || roomData.members);
        if (ps) {
            const arr = Array.isArray(ps) ? ps : Object.values(ps);
            const other = arr[playerIndex === 0 ? 1 : 0];
            const nm = other && (other.name || other.playerName);
            if (nm) return String(nm);
        }
        return "Lawan";
    }
    function seatName(seat) {
        if (!online) return seat === 0 ? "Kamu" : "Bot";
        return seat === mySeat() ? (playerName || "Kamu") : oppName();
    }
    function seatColor(seat) { return seat === 0 ? "#2563eb" : "#d97706"; }
    function setPos(el, r, c) {
        el.style.setProperty("--tx", c * 100 + "%");
        el.style.setProperty("--ty", r * 100 + "%");
    }
    function flashMsg(text, mood) {
        localMsg = { text, mood };
        renderMsg();
        later(() => { localMsg = null; renderMsg(); }, 1600);
    }

    /* ---------- render: papan (diff id tile -> animasi jatuh & pecah) ---------- */
    const pool = new Map(); // id -> {el, face, r, c, k, popping}

    function renderBoard() {
        if (!state) { tilesEl.innerHTML = ""; pool.clear(); return; }
        const desired = new Set();
        const newPerCol = new Array(SIZE).fill(0);
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const t = state.board[r][c];
                if (!t) continue;
                desired.add(t.id);
                if (!pool.has(t.id)) newPerCol[c]++;
            }
        }
        let removed = false;
        pool.forEach((rec, id) => {
            if (desired.has(id) || rec.popping) return;
            rec.popping = true;
            removed = true;
            rec.el.classList.add("pop"); // animasi destroy
            later(() => {
                if (rec.el.parentNode) rec.el.parentNode.removeChild(rec.el);
                pool.delete(id);
            }, 260);
        });
        const fallDelay = removed ? 120 : 0; // pecah dulu, baru jatuh
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const t = state.board[r][c];
                if (!t) continue;
                let rec = pool.get(t.id);
                if (!rec) {
                    const el = document.createElement("div");
                    el.className = "tm-tile";
                    const face = document.createElement("div");
                    face.className = "tm-face k" + t.k;
                    el.appendChild(face);
                    const spawnRow = r - newPerCol[c]; // mulai dari atas papan
                    setPos(el, spawnRow, c);
                    tilesEl.appendChild(el);
                    rec = { el, face, r: spawnRow, c, k: t.k, popping: false };
                    pool.set(t.id, rec);
                    const target = rec, rr = r, cc = c;
                    later(() => { setPos(target.el, rr, cc); target.r = rr; target.c = cc; }, 130 + fallDelay);
                } else {
                    if (rec.k !== t.k) { rec.face.className = "tm-face k" + t.k; rec.k = t.k; }
                    if (rec.r !== r || rec.c !== c) {
                        const target = rec, rr = r, cc = c;
                        if (fallDelay) later(() => { setPos(target.el, rr, cc); target.r = rr; target.c = cc; }, fallDelay);
                        else { setPos(rec.el, r, c); rec.r = r; rec.c = c; }
                    }
                }
            }
        }
    }

    function renderHighlight() {
        pool.forEach((rec) => rec.el.classList.remove("hl"));
        previewEl.textContent = "";
        previewEl.hidden = true;
        if (!state || state.phase !== "playing") { cursorEl.hidden = true; return; }
        cursorEl.hidden = !showCursor;
        if (showCursor) setPos(cursorEl, cursor.r, cursor.c);
        let cells = hintCells;
        if (!cells) {
            const src = hover || (showCursor ? cursor : null);
            if (src) {
                const g = findGroup(state.board, src.r, src.c);
                if (g.length >= GROUP_MIN) cells = g;
            }
        }
        if (!cells) return;
        let n = 0;
        cells.forEach(([r, c]) => {
            const t = state.board[r] && state.board[r][c];
            if (!t) return;
            const rec = pool.get(t.id);
            if (rec && !rec.popping) { rec.el.classList.add("hl"); n++; }
        });
        if (n >= GROUP_MIN) {
            previewEl.textContent = "Grup " + n + " -> +" + groupPoints(n);
            previewEl.hidden = false;
        }
    }

    function renderHud() {
        for (let s = 0; s < 2; s++) {
            const el = seatEls[s];
            const active = !!state && state.phase === "playing" && state.turn === s;
            el.classList.toggle("active", active);
            const sc = state ? state.scores[s] : 0;
            const mv = state ? state.moves[s] : DEFAULT_MOVES_EACH;
            const pct = state ? Math.min(100, Math.round((sc / state.target) * 100)) : 0;
            const you = !!state && s === mySeat();
            hud.name[s].textContent = seatName(s) + (you ? " · kamu" : "");
            hud.score[s].textContent = sc;
            hud.moves[s].textContent = mv + " mv";
            hud.bar[s].style.width = pct + "%";
            if (sc > prevScores[s]) {
                hud.score[s].classList.remove("bump");
                void hud.score[s].offsetWidth;
                hud.score[s].classList.add("bump");
            }
            prevScores[s] = sc;
        }
    }

    function renderStatus() {
        let st = "Siap", dot = "#a1a1aa";
        if (!state) st = online ? "Menunggu host..." : "Siap";
        else if (state.phase === "ready") st = "Siap";
        else if (state.phase === "over") st = "Selesai";
        else if (state.turn === mySeat()) { st = "Giliranmu"; dot = "#10b981"; }
        else { st = online ? "Giliran lawan" : "Bot berpikir..."; dot = "#f59e0b"; }
        statusEl.textContent = st;
        if (dotEl) dotEl.style.background = dot;
    }

    function renderMsg() {
        let text = "", mood = "";
        if (localMsg) { text = localMsg.text; mood = localMsg.mood || ""; }
        else if (!state) text = online ? "Menunggu state dari host..." : "";
        else if (state.phase === "ready") text = "Baca cara main, lalu tekan Mulai.";
        else if (state.phase === "over") text = "Permainan selesai.";
        else if (state.seq === 0) { text = "Undian: " + seatName(state.starter) + " jalan duluan."; mood = "turn"; }
        else {
            const ev = state.lastEvent;
            if (ev && ev.t === "clear") {
                text = seatName(ev.seat) + " membersihkan " + ev.n + " balok: +" + ev.pts +
                    (ev.shuffled ? " & papan diacak" : "");
                mood = ev.seat === mySeat() ? "good" : "";
            } else if (ev && ev.t === "cheat") { text = ev.text; mood = "turn"; }
            else { text = state.turn === mySeat() ? "Giliranmu: ketuk grup sewarna." : "Menunggu lawan..."; }
        }
        msgEl.textContent = text;
        msgEl.hidden = !text;
        msgEl.className = "tm-chip" + (mood ? " " + mood : "");
    }

    function floatText(cx, cy, text, seat, big) {
        const el = document.createElement("div");
        el.className = "tm-float" + (big ? " big" : "");
        el.style.left = ((cx + 0.5) / SIZE) * 100 + "%";
        el.style.top = ((cy + 0.5) / SIZE) * 100 + "%";
        el.style.setProperty("--fc", seatColor(seat));
        el.textContent = text;
        fxEl.appendChild(el);
        later(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 950);
    }

    function renderFx() {
        if (!state) { prevSeq = -1; return; }
        if (state.seq === prevSeq) return;
        const ev = state.lastEvent;
        if (ev && ev.t === "clear") floatText(ev.cx, ev.cy, "+" + ev.pts, ev.seat, false);
        if (prevSeq === -1 || state.seq === 0) {
            const me = mySeat();
            const mid = (SIZE - 1) / 2;
            floatText(mid, mid - 0.9,
                state.starter === me ? "Kamu duluan!" : seatName(state.starter) + " duluan!",
                state.starter, true);
            if (online) later(() => floatText(mid, mid + 0.4, "Kamu bermain sebagai P" + (me + 1), me, true), 380);
        }
        prevSeq = state.seq;
    }

    function renderOver() {
        const over = !!state && state.phase === "over";
        ov.over.hidden = !over;
        if (!over) return;
        const w = state.winner, me = mySeat();
        let title;
        if (w === -1) title = "Seri!";
        else if (!online) title = w === 0 ? "Kamu menang!" : "Bot menang";
        else title = w === me ? "Kamu menang!" : "Lawan menang";
        overTitle.textContent = title;
        overTitle.style.color = w === -1 ? "" : seatColor(w);
        const reason = w !== -1 && state.scores[w] >= state.target
            ? "Target " + state.target + " poin tercapai."
            : "Semua langkah habis.";
        const lvlLabel = "Level " + state.level + (state.predefined ? "" : "+");
        let extra = "";
        if (!online && w === 0) {
            if (!state.cheated) {
                const nextUnlock = Math.max(progress.unlocked || 1, state.level + 1);
                if (nextUnlock !== progress.unlocked) { progress.unlocked = nextUnlock; progress.bestLevel = Math.max(progress.bestLevel||1, state.level); saveProgress(progress); }
                else { progress.bestLevel = Math.max(progress.bestLevel||1, state.level); saveProgress(progress); }
            }
            extra = state.level >= CAMPAIGN_LEVELS ? "<br>Campaign 100 selesai! Mode endless 101+ terbuka." : "<br>Level berikutnya siap.";
        }
        overBody.innerHTML = "<b>" + esc(lvlLabel) + "</b><br>" + esc(reason) + "<br>P1: <b>" + state.scores[0] + "</b> &middot; P2: <b>" + state.scores[1] + "</b>" +
            extra + (state.cheated ? "<br>Cheat digunakan - progres campaign tidak disimpan." : "");
        overAgain.hidden = online && !room.isHost;
        overWait.hidden = !(online && !room.isHost);
        if (overAgain) overAgain.textContent = (!online && w === 0) ? (state.level >= CAMPAIGN_LEVELS ? "Level 101+" : "Level berikutnya") : "Coba lagi";
        if (!online && !state.cheated && state.scores[0] > best) {
            best = state.scores[0];
            try { localStorage.setItem(META.bestKey, String(best)); } catch (e) { /* abaikan */ }
        }
    }

    function render() {
        if (disposed) return;
        renderHud();
        renderBoard();
        renderHighlight();
        renderMsg();
        renderFx();
        renderOver();
        renderStatus();
        const levelEl = root.querySelector('[data-hud="level"]');
        if (levelEl && state) levelEl.textContent = String(state.level) + (state.predefined ? "" : "+");
        const targetEl = root.querySelector('[data-hud="target"]');
        if (targetEl && state) targetEl.textContent = String(state.target);
        const hm = root.querySelector('[data-hud=\"help-moves\"]');
        if (hm && state) hm.textContent = String(state.movesEach);
        const ht = root.querySelector('[data-hud=\"help-target\"]');
        if (ht && state) ht.textContent = String(state.target);
        /* overlay priority: help > cheats/pause > result/wait */
        ov.help.hidden = !showHelp;
        ov.cheats.hidden = !showCheats || showHelp;
        ov.pause.hidden = !paused || showHelp || showCheats;
        if (state && state.phase === "over") ov.over.hidden = paused || showHelp || showCheats;
        ov.wait.hidden = !(online && !state) || paused || showHelp || showCheats;
        helpStartBtn.hidden = !state || state.phase !== "ready";
        cheatBtn.hidden = online;
        restartBtn.hidden = online && !room.isHost;
        hud.best.hidden = online;
        bestEl.textContent = String(progress.unlocked || 1);
        if (bestEl2) bestEl2.textContent = String(progress.unlocked || 1);
        padEl.classList.toggle("on", padForced);
        padToggleBtn.setAttribute("aria-pressed", padForced ? "true" : "false");
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".tm-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        }
        fitBoard();
        scheduleBot();
    }

    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    /* ---------- aksi (kanonik di host / lokal) ---------- */
    function applyAction(action, actor) {
        if (disposed || !state || !action || typeof action !== "object") return;
        const seat = online ? state.seats[actor] : actor;

        if (action.type === "start") {
            if (online || state.phase !== "ready") return;
            state.phase = "playing";
            showHelp = false;
            resumeTimers();
            publish();
            return;
        }
        if (action.type === "restart") {
            if (online && actor !== 0) return; // hanya host
            const lvl = (online ? 1 : (state && state.level) || campaignLevel || 1);
            state = newGameState(online, lvl);
            showHelp = false; showCheats = false; hintCells = null; localMsg = null;
            resumeTimers();
            publish();
            return;
        }
        if (action.type === "nextLevel") {
            if (online) return;
            campaignLevel = Math.max(1, ((state && state.level) || campaignLevel) + 1);
            state = newGameState(false, campaignLevel);
            showHelp = false; showCheats = false; hintCells = null; localMsg = null;
            resumeTimers();
            publish();
            return;
        }
        if (action.type === "cheat") {
            if (!online) applyCheat(action.cheat);
            return;
        }
        if (action.type !== "tap") return;
        if (state.phase !== "playing" || seat !== state.turn) return;
        if (state.moves[seat] <= 0) return;
        const r = Math.floor(action.r), c = Math.floor(action.c);
        if (!(r >= 0 && r < SIZE && c >= 0 && c < SIZE)) return;
        const group = findGroup(state.board, r, c);
        if (group.length < GROUP_MIN) {
            if (actor === playerIndex) flashMsg("Pilih grup " + GROUP_MIN + "+ balok sewarna yang terhubung.", "bad");
            return;
        }
        let sr = 0, sc = 0;
        group.forEach(([gr, gc]) => { sr += gr; sc += gc; });
        const env = { rng: state.rng, nextId: state.nextId };
        const pts = collapse(state.board, group, env, state.colors);
        state.scores[seat] += pts;
        state.moves[seat] -= 1;
        state.seq += 1;
        let shuffled = false;
        if (!hasMove(state.board)) { reshuffleBoard(state.board, env, state.colors); shuffled = true; }
        state.rng = env.rng;
        state.nextId = env.nextId;
        state.lastEvent = { t: "clear", seat, n: group.length, pts, cx: sc / group.length, cy: sr / group.length, shuffled };
        localMsg = null;
        hintCells = null;
        if (state.scores[seat] >= state.target) { state.phase = "over"; state.winner = seat; }
        else if (state.moves[0] + state.moves[1] <= 0) {
            state.phase = "over";
            state.winner = state.scores[0] === state.scores[1] ? -1 : (state.scores[0] > state.scores[1] ? 0 : 1);
        } else {
            const other = 1 - seat;
            state.turn = state.moves[other] > 0 ? other : seat;
        }
        publish();
    }

    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }

    function submitTap(r, c) {
        if (!state) return;
        if (state.phase === "ready") { showHelp = true; render(); return; }
        if (state.phase !== "playing") return;
        if (state.turn !== mySeat()) {
            flashMsg(online ? "Tunggu giliranmu." : "Bot sedang berpikir...", "bad");
            return;
        }
        cursor = { r, c };
        const g = findGroup(state.board, r, c);
        if (g.length < GROUP_MIN) {
            flashMsg("Pilih grup " + GROUP_MIN + "+ balok sewarna yang terhubung.", "bad");
            renderHighlight();
            return;
        }
        submitAction({ type: "tap", r, c });
        renderHighlight();
    }

    /* ---------- cheat (solo saja) ---------- */
    function applyCheat(kind) {
        if (!state || state.phase !== "playing") { flashMsg("Mulai permainan dulu.", "bad"); return; }
        const me = 0;
        const env = { rng: state.rng, nextId: state.nextId };
        let label = "";
        if (kind === "points") { state.scores[me] += 150; label = "+150 poin"; }
        else if (kind === "moves") { state.moves[me] += 3; label = "+3 langkah"; }
        else if (kind === "shuffle") { reshuffleBoard(state.board, env, state.colors); label = "papan diacak"; }
        else if (kind === "paint") {
            for (let r = 0; r < SIZE; r++)
                for (let c = 0; c < SIZE; c++)
                    if (state.board[r][c]) state.board[r][c].k = state.board[r][c].k % 2;
            if (!hasMove(state.board)) reshuffleBoard(state.board, env, state.colors);
            label = "warna dipangkas jadi 2";
        }
        else if (kind === "skip") {
            if (state.turn !== 1) { flashMsg("Sekarang sudah giliranmu.", "bad"); return; }
            if (state.moves[0] <= 0) { flashMsg("Langkahmu sudah habis.", "bad"); return; }
            state.turn = 0; label = "giliran bot dilewati";
        }
        else if (kind === "win") { state.phase = "over"; state.winner = me; label = "menang instan"; }
        else if (kind === "hint") { showCheats = false; doHint(); render(); return; }
        else return;
        state.rng = env.rng;
        state.nextId = env.nextId;
        state.cheated = true;
        state.seq += 1;
        state.lastEvent = { t: "cheat", text: "Cheat: " + label };
        if (kind !== "win" && state.scores[me] >= state.target) { state.phase = "over"; state.winner = me; }
        showCheats = false;
        publish();
    }

    function doHint() {
        if (!state || state.phase !== "playing") return;
        const gs = allGroups(state.board);
        if (!gs.length) { flashMsg("Tidak ada grup di papan.", "bad"); return; }
        hintCells = gs[0];
        renderHighlight();
        later(() => { hintCells = null; renderHighlight(); }, 2200);
    }

    /* ---------- overlay toggles (help > cheats > pause) ---------- */
    function toggleHelp(on) {
        showHelp = typeof on === "boolean" ? on : !showHelp;
        if (showHelp) showCheats = false;
        render();
    }
    function toggleCheats(on) {
        if (online) return;
        showCheats = typeof on === "boolean" ? on : !showCheats;
        if (showCheats) showHelp = false;
        render();
    }
    function togglePause(on) {
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        if (next) {
            pauseTimers();
            if (botTimer) { clearTimeout(botTimer); botTimer = null; }
            showHelp = false;
            showCheats = false;
        } else {
            resumeTimers();
        }
        render();
    }

    /* ---------- bot (mode ai) ---------- */
    function scheduleBot() {
        if (botTimer) { clearTimeout(botTimer); botTimer = null; }
        if (online || disposed || !state) return;
        if (frozen() || state.turn !== 1) return;
        botTimer = setTimeout(() => { botTimer = null; if (!disposed) botMove(); }, 750 + Math.random() * 650);
    }
    function botMove() {
        if (!state || state.phase !== "playing" || state.turn !== 1) return;
        const gs = allGroups(state.board);
        if (!gs.length) return;
        // 65% grup terbaik, 35% acak -> bot bisa dikalahkan
        const pick = Math.random() < 0.65 ? gs[0] : gs[Math.floor(Math.random() * gs.length)];
        const cell = pick[Math.floor(Math.random() * pick.length)];
        applyAction({ type: "tap", r: cell[0], c: cell[1] }, 1);
    }

    /* ---------- input: mouse / klik / tombol virtual ---------- */
    function moveCursor(dr, dc) {
        showCursor = true;
        cursor = {
            r: Math.min(SIZE - 1, Math.max(0, cursor.r + dr)),
            c: Math.min(SIZE - 1, Math.max(0, cursor.c + dc)),
        };
        renderHighlight();
    }

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) {
            if (!online || room.isHost) {
                if (!online && state && state.phase === "over" && state.winner === mySeat()) submitAction({ type: "nextLevel" });
                else submitAction({ type: "restart" });
            }
            return;
        }
        if (t.closest("[data-hint]")) { doHint(); return; }
        if (t.closest("[data-pad-toggle]")) { padForced = !padForced; render(); return; }
        const cheatEl = t.closest("[data-cheat]");
        if (cheatEl) { applyCheat(cheatEl.dataset.cheat); return; }
        const actEl = t.closest("[data-act]");
        if (actEl) {
            const act = actEl.dataset.act;
            if (act === "start") submitAction({ type: "start" });
            else if (act === "pad-up") moveCursor(-1, 0);
            else if (act === "pad-down") moveCursor(1, 0);
            else if (act === "pad-left") moveCursor(0, -1);
            else if (act === "pad-right") moveCursor(0, 1);
            else if (act === "pad-tap") { showCursor = true; submitTap(cursor.r, cursor.c); }
            return;
        }
        if (state && state.phase === "ready" && t.closest("[data-boardgrid]")) { toggleHelp(true); return; }
        if (frozen()) return;
        if (t.closest("[data-boardgrid]")) {
            const rect = boardEl.getBoundingClientRect();
            const c = Math.floor(((event.clientX - rect.left) / rect.width) * SIZE);
            const r = Math.floor(((event.clientY - rect.top) / rect.height) * SIZE);
            if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) { hover = { r, c }; submitTap(r, c); }
        }
    }

    function handleMove(event) {
        if (!state) return;
        const rect = boardEl.getBoundingClientRect();
        const c = Math.floor(((event.clientX - rect.left) / rect.width) * SIZE);
        const r = Math.floor(((event.clientY - rect.top) / rect.height) * SIZE);
        if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) {
            if (hover) { hover = null; renderHighlight(); }
            return;
        }
        if (!hover || hover.r !== r || hover.c !== c) { hover = { r, c }; renderHighlight(); }
    }
    function handleLeave() { hover = null; renderHighlight(); }

    /* ---------- input: keyboard ---------- */
    function handleKey(event) {
        if (disposed || !root.isConnected) return;
        const t = event.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        const k = event.key || "";
        const c = event.code || "";
        /* priority: help -> cheats -> pause/escape -> restart -> game actions */
        if (c === "KeyH") { toggleHelp(); event.preventDefault(); return; }
        if (c === "KeyC") { toggleCheats(); event.preventDefault(); return; }
        if (c === "KeyP" || k === "Escape") {
            if (showHelp) toggleHelp(false);
            else if (showCheats) toggleCheats(false);
            else togglePause();
            event.preventDefault();
            return;
        }
        if (c === "KeyR") {
            if (!online || room.isHost) submitAction({ type: "restart" });
            event.preventDefault();
            return;
        }
        if (c === "Enter" || c === "Space" || k === "Enter" || k === " ") {
            if (showHelp) {
                if (state && state.phase === "ready") submitAction({ type: "start" });
                else toggleHelp(false);
            } else if (showCheats) toggleCheats(false);
            else if (paused) togglePause(false);
            else if (state && state.phase === "ready") submitAction({ type: "start" });
            else { showCursor = true; submitTap(cursor.r, cursor.c); }
            event.preventDefault();
            return;
        }
        if (frozen()) return;
        let handled = true;
        switch (k) {
            case "ArrowUp": case "w": case "W": moveCursor(-1, 0); break;
            case "ArrowDown": case "s": case "S": moveCursor(1, 0); break;
            case "ArrowLeft": case "a": case "A": moveCursor(0, -1); break;
            case "ArrowRight": case "d": case "D": moveCursor(0, 1); break;
            case "k": case "K": doHint(); break;
            default: handled = false;
        }
        if (handled) event.preventDefault();
    }

    root.addEventListener("click", handleClick);
    boardEl.addEventListener("pointermove", handleMove);
    boardEl.addEventListener("pointerleave", handleLeave);
    document.addEventListener("keydown", handleKey);
    let ro = null;
    function onResize() { fitBoard(); }
    if (typeof ResizeObserver !== "undefined" && boardPanel) {
        ro = new ResizeObserver(onResize);
        ro.observe(boardPanel);
    } else {
        window.addEventListener("resize", onResize);
    }
    fitBoard();

    /* ---------- init: online (host / guest) atau ai ---------- */
    const unsubs = [];
    if (online) {
        const u1 = room.onRoom((nextRoom) => { if (disposed) return; roomData = nextRoom; render(); });
        if (typeof u1 === "function") unsubs.push(u1);
        if (room.isHost) {
            state = newGameState(true); // host: undian kursi + giliran pertama
            publish();
            const u2 = room.onAction((action) => { if (!disposed) applyAction(action, 1); });
            if (typeof u2 === "function") unsubs.push(u2);
        } else {
            const u3 = room.onState((nextState) => { if (disposed) return; state = nextState; render(); });
            if (typeof u3 === "function") unsubs.push(u3);
            render();
        }
    } else {
        state = newGameState(false, campaignLevel);
        state.phase = "ready"; // tutorial dulu, bot menunggu
        showHelp = true;
        render();
    }

    /* ---------- campaign progress ---------- */
    function freshProgress() {
        return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 1 };
    }
    function loadProgress() {
        try {
            const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
            if (raw.schema !== CAMPAIGN_SCHEMA) return freshProgress();
            return {
                schema: CAMPAIGN_SCHEMA,
                unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
                bestLevel: Math.max(1, Math.floor(Number(raw.bestLevel) || 1)),
            };
        } catch { return freshProgress(); }
    }
    function saveProgress(p) {
        try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...p, schema: CAMPAIGN_SCHEMA })); } catch {}
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"tap-match"));
            disposed = true;
            clearTimers();
            if (botTimer) { clearTimeout(botTimer); botTimer = null; }
            root.removeEventListener("click", handleClick);
            boardEl.removeEventListener("pointermove", handleMove);
            boardEl.removeEventListener("pointerleave", handleLeave);
            document.removeEventListener("keydown", handleKey);
            window.removeEventListener("resize", onResize);
            if (ro) ro.disconnect();
            unsubs.forEach((u) => { try { u(); } catch (e) { /* abaikan */ } });
            pool.clear();
            root.replaceChildren();
        },
    };
}
