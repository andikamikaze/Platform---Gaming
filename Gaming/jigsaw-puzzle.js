/* ==== GAME: jigsaw-puzzle.js ==== */
/*
  - Port dari MGP_REGISTER ke template META + mount(root, context).
  - id META harus sama dengan nama file tanpa .js (jigsaw-puzzle).
  - Setelah menyalin file ini, jalankan: node tools/build-games-manifest.mjs
  - Fitur: UI minimalis, popup referensi tiap level, generator level acak yang
    dijamin bisa diselesaikan, 5 variasi gambar, mode singleplayer,
    cheat overlay, tombol virtual untuk mobile, keyboard + mouse untuk desktop.
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- jigsaw-puzzle (.jp-) ---- */
.jp{--jp-bg:#f6f7f9;--jp-panel:#fff;--jp-line:#e4e7ec;--jp-ink:#16181d;--jp-mut:#69707d;--jp-acc:#4f46e5;--jp-acc-soft:#eef2ff;--jp-s0:#4f46e5;--jp-s1:#d97706}
:root[data-theme="dark"] .jp{--jp-bg:#171b23;--jp-panel:#1b2029;--jp-line:#2b3340;--jp-ink:#e8ecf3;--jp-mut:#9aa4b5;--jp-acc:#7aa7ff;--jp-acc-soft:rgba(122,167,255,.18);--jp-s0:#7aa7ff;--jp-s1:#f0b357}
.jp .jp-stage{position:relative;display:flex;flex-direction:column;background:var(--jp-bg);border:1px solid var(--jp-line);border-radius:14px;padding:76px 12px 12px;min-height:0;overflow:hidden}
.jp.game-fill > .jp-stage{flex:1 1 auto;min-height:0;aspect-ratio:auto}
.jp.game-fill > .jp-stage:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.jp [data-board] .gui-board-top{z-index:3}
.jp [data-board] .gui-ov{z-index:4}
.jp .jp-layout{display:flex;gap:12px;align-items:stretch;flex:1 1 auto;min-height:0}
.jp .jp-board-col{flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:center}
.jp .jp-board{position:relative;width:min(100%,560px);aspect-ratio:4/3;display:grid;background:color-mix(in srgb,var(--jp-panel) 72%, var(--jp-bg));border:1px solid var(--jp-line);border-radius:10px;overflow:visible}
.jp .jp-ghost{position:absolute;inset:0;opacity:0;pointer-events:none;transition:opacity .2s;z-index:0}
.jp .jp-ghost.on{opacity:.22}
.jp .jp-ghost svg{width:100%;height:100%;display:block}
.jp .jp-cell{position:relative;border:0;padding:0;margin:0;background:transparent;cursor:pointer;min-width:0;min-height:0;z-index:1;overflow:visible}
.jp .jp-cell::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:2px}
.jp .jp-slot-shape path{fill:color-mix(in srgb,var(--jp-panel) 55%, transparent);stroke:color-mix(in srgb,var(--jp-mut) 45%, transparent);stroke-width:1.4}
.jp .jp-cell:hover:not(:disabled):not(.locked) .jp-slot-shape path{fill:color-mix(in srgb,var(--jp-acc) 10%, transparent);stroke:color-mix(in srgb,var(--jp-acc) 55%, transparent)}
.jp .jp-cell.cur .jp-slot-shape path{fill:color-mix(in srgb,var(--jp-acc) 14%, transparent);stroke:var(--jp-acc);stroke-width:2.2}
.jp .jp-cell.locked{cursor:default;z-index:2}
.jp .jp-cell.locked::after{display:none}
.jp .jp-cell svg{position:absolute;display:block;pointer-events:none;overflow:visible}
.jp .jp-cell.pop svg{animation:jp-pop .3s ease}
.jp .jp-own{position:absolute;top:4px;right:4px;width:8px;height:8px;border-radius:50%;background:var(--jp-s0);box-shadow:0 0 0 2px var(--jp-panel);pointer-events:none}
.jp .jp-own.s1{background:var(--jp-s1)}
.jp .jp-side{flex:0 0 280px;min-width:0;display:flex;flex-direction:column;gap:8px}
.jp .jp-tray-head{display:flex;align-items:center;justify-content:space-between;font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;color:var(--jp-mut);text-transform:uppercase;padding:0 2px}
.jp .jp-tray{display:flex;flex-wrap:wrap;gap:8px;align-content:flex-start;justify-content:flex-start;padding:10px;background:var(--jp-panel);border:1px solid var(--jp-line);border-radius:12px;min-height:120px;flex:1 1 auto;overflow-y:auto}
.jp .jp-piece{position:relative;width:86px;height:86px;padding:12px;border:1px solid transparent;border-radius:12px;background:transparent;cursor:pointer;overflow:visible;transition:transform .15s,filter .15s;-webkit-tap-highlight-color:transparent}
.jp .jp-piece:hover{transform:translateY(-1px)}
.jp .jp-piece:hover .jp-frame svg{filter:drop-shadow(0 2px 6px rgba(0,0,0,.12))}
.jp .jp-piece.sel{z-index:3}
.jp .jp-piece.sel .jp-edge{stroke:var(--jp-acc);stroke-width:2.6}
.jp .jp-piece.sel .jp-frame svg{filter:drop-shadow(0 2px 8px color-mix(in srgb,var(--jp-acc) 28%, transparent))}
.jp .jp-frame{position:relative;display:block;width:100%;height:100%;overflow:visible}
.jp .jp-piece svg,.jp .jp-frame svg{display:block;transform:rotate(var(--rot,0deg));transition:transform .16s ease,filter .15s;pointer-events:none;overflow:visible}
.jp .jp-piece.shake{animation:jp-shake .3s}
.jp .jp-empty{width:100%;padding:18px 10px;text-align:center;font:600 11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--jp-mut)}
.jp .jp-toast{position:absolute;left:50%;bottom:14px;transform:translateX(-50%) translateY(8px);padding:8px 12px;border-radius:999px;background:rgba(22,24,29,.88);color:#fff;font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;z-index:5;white-space:nowrap}
.jp .jp-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.jp .jp-art{width:min(100%,320px);margin:0 auto 12px;border:1px solid var(--jp-line);border-radius:10px;overflow:hidden;background:color-mix(in srgb,var(--jp-panel) 72%, var(--jp-bg))}
.jp .jp-art svg{display:block;width:100%;height:auto}
.jp .jp-meta{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:0 0 14px;font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--jp-mut)}
.jp .jp-meta span{padding:4px 8px;border:1px solid var(--jp-line);border-radius:999px;background:var(--jp-panel)}
.jp .jp-row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.jp .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin:0 5px;vertical-align:middle}
.jp .dot.s0{background:var(--jp-s0)}
.jp .dot.s1{background:var(--jp-s1)}
@keyframes jp-pop{0%{transform:scale(.6)}60%{transform:scale(1.08)}100%{transform:scale(1)}}
@keyframes jp-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}50%{transform:translateX(5px)}75%{transform:translateX(-3px)}}
@media (max-width:900px){
.jp .jp-layout{flex-direction:column}
.jp .jp-board-col{flex:0 0 auto;width:100%}
.jp .jp-side{flex:0 0 auto;width:100%}
.jp .jp-tray{max-height:220px}
}
@media (max-width:720px){
.jp .jp-stage{padding-top:104px}
.jp .jp-piece{width:62px;height:62px}
}
@media (pointer:coarse){
.jp .jp-piece{width:64px;height:64px}
}
.jp :where(svg,canvas,img){max-width:100%;height:auto}
`;


/* ---------- artwork: 5 gambar, tanpa defs/id sehingga string yang sama
   bisa ditanam di setiap keping; viewBox per keping memotong gambar ---------- */
const ART_W = 480, ART_H = 360;

const ARTS = [
    {
        name: "Green Valley", svg: `
<g>
  <rect x="0" y="0" width="480" height="360" fill="#dff2fc"/>
  <rect x="0" y="0" width="480" height="150" fill="#c2e4f7"/>
  <rect x="0" y="0" width="480" height="92" fill="#a3d6f1"/>
  <rect x="0" y="0" width="480" height="42" fill="#8bcaec"/>
  <circle cx="376" cy="78" r="66" fill="#fde68a" opacity="0.22"/>
  <circle cx="376" cy="78" r="46" fill="#fde68a" opacity="0.3"/>
  <circle cx="376" cy="78" r="30" fill="#fbbf24"/>
  <circle cx="376" cy="78" r="21" fill="#fcd34d"/>
  <g fill="#ffffff" opacity="0.92">
    <ellipse cx="96" cy="66" rx="34" ry="15"/>
    <ellipse cx="120" cy="55" rx="22" ry="13"/>
    <ellipse cx="73" cy="58" rx="18" ry="11"/>
    <ellipse cx="240" cy="40" rx="27" ry="11"/>
    <ellipse cx="258" cy="31" rx="16" ry="9"/>
  </g>
  <path d="M296 64 q8 -9 16 0 q8 -9 16 0" fill="none" stroke="#64748b" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M180 96 q6 -7 12 0 q6 -7 12 0" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round"/>
  <polygon points="0,214 96,96 200,214" fill="#94afd6"/>
  <polygon points="96,96 116,118 106,111 96,122 87,111 78,118" fill="#f8fafc"/>
  <polygon points="140,214 252,64 366,214" fill="#7c9cd0"/>
  <polygon points="252,64 273,92 263,85 253,97 243,85 231,92" fill="#f8fafc"/>
  <polygon points="300,214 404,104 480,214" fill="#94afd6"/>
  <polygon points="404,104 420,127 411,120 403,131 394,120 382,127" fill="#f8fafc"/>
  <rect x="0" y="212" width="480" height="148" fill="#83c17b"/>
  <ellipse cx="118" cy="228" rx="170" ry="50" fill="#8fcf8b"/>
  <ellipse cx="392" cy="234" rx="190" ry="56" fill="#7cc47c"/>
  <path d="M86 268 L68 360 L122 360 L102 268 Z" fill="#e2cb95"/>
  <rect x="52" y="216" width="78" height="52" fill="#f6e2bb"/>
  <rect x="114" y="186" width="11" height="22" fill="#a1452f"/>
  <polygon points="46,218 91,182 136,218" fill="#d1495b"/>
  <rect x="84" y="236" width="18" height="32" rx="2" fill="#8a5a2b"/>
  <rect x="62" y="226" width="16" height="16" fill="#fff3bf" stroke="#a1452f" stroke-width="2"/>
  <rect x="106" y="226" width="16" height="16" fill="#fff3bf" stroke="#a1452f" stroke-width="2"/>
  <path d="M70 226v16M62 234h16M114 226v16M106 234h16" stroke="#a1452f" stroke-width="1.5" fill="none"/>
  <rect x="27" y="230" width="7" height="28" fill="#8a5a2b"/>
  <circle cx="30" cy="216" r="18" fill="#4f9d5a"/>
  <circle cx="22" cy="225" r="12" fill="#57a862"/>
  <circle cx="39" cy="225" r="12" fill="#478f52"/>
  <rect x="438" y="254" width="9" height="18" fill="#8a5a2b"/>
  <polygon points="443,194 464,236 422,236" fill="#2f7a46"/>
  <polygon points="443,214 468,260 418,260" fill="#38874f"/>
  <circle cx="404" cy="232" r="16" fill="#4f9d5a"/>
  <rect x="401" y="246" width="6" height="20" fill="#8a5a2b"/>
  <ellipse cx="250" cy="318" rx="152" ry="34" fill="#48a4dc"/>
  <ellipse cx="250" cy="315" rx="112" ry="23" fill="#74c3e8"/>
  <path d="M172 314 q12 -7 24 0 q12 7 24 0" fill="none" stroke="#e8f7ff" stroke-width="3" stroke-linecap="round"/>
  <path d="M292 324 q10 -6 20 0 q10 6 20 0" fill="none" stroke="#e8f7ff" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="472" cy="350" rx="32" ry="15" fill="#5aa661"/>
  <ellipse cx="472" cy="344" rx="20" ry="10" fill="#63b36b"/>
  <ellipse cx="14" cy="352" rx="28" ry="14" fill="#5aa661"/>
</g>` },
    {
        name: "Night City", svg: `
<g>
  <rect x="0" y="0" width="480" height="360" fill="#0f172a"/>
  <rect x="0" y="150" width="480" height="210" fill="#1e293b"/>
  <g fill="#e2e8f0">
    <circle cx="40" cy="36" r="1.6"/><circle cx="96" cy="70" r="1.3"/><circle cx="150" cy="30" r="1.8"/>
    <circle cx="210" cy="58" r="1.3"/><circle cx="262" cy="26" r="1.6"/><circle cx="310" cy="66" r="1.3"/>
    <circle cx="452" cy="34" r="1.6"/><circle cx="430" cy="96" r="1.2"/><circle cx="60" cy="110" r="1.2"/>
    <circle cx="188" cy="104" r="1.4"/>
  </g>
  <circle cx="392" cy="64" r="24" fill="#e2e8f0"/>
  <circle cx="384" cy="58" r="6" fill="#cbd5e1"/>
  <circle cx="400" cy="72" r="4" fill="#cbd5e1"/>
  <g fill="#283548">
    <rect x="20" y="150" width="54" height="160"/><rect x="90" y="120" width="40" height="190"/>
    <rect x="150" y="170" width="60" height="140"/><rect x="230" y="132" width="46" height="178"/>
    <rect x="300" y="158" width="58" height="152"/><rect x="370" y="110" width="44" height="200"/>
    <rect x="430" y="150" width="40" height="160"/>
  </g>
  <g fill="#3b4a63">
    <rect x="0" y="210" width="70" height="100"/><rect x="110" y="196" width="76" height="114"/>
    <rect x="250" y="206" width="80" height="104"/><rect x="396" y="192" width="84" height="118"/>
  </g>
  <g fill="#fcd34d">
    <rect x="12" y="224" width="9" height="11"/><rect x="34" y="224" width="9" height="11"/>
    <rect x="12" y="248" width="9" height="11"/><rect x="56" y="248" width="9" height="11"/>
    <rect x="122" y="210" width="9" height="11"/><rect x="144" y="210" width="9" height="11"/>
    <rect x="166" y="234" width="9" height="11"/><rect x="122" y="258" width="9" height="11"/>
    <rect x="262" y="220" width="9" height="11"/><rect x="284" y="220" width="9" height="11"/>
    <rect x="306" y="244" width="9" height="11"/><rect x="262" y="268" width="9" height="11"/>
    <rect x="408" y="206" width="9" height="11"/><rect x="430" y="206" width="9" height="11"/>
    <rect x="452" y="230" width="9" height="11"/><rect x="408" y="254" width="9" height="11"/>
  </g>
  <g fill="#f8fafc" opacity="0.22">
    <rect x="34" y="248" width="9" height="11"/><rect x="144" y="234" width="9" height="11"/>
    <rect x="284" y="244" width="9" height="11"/><rect x="430" y="230" width="9" height="11"/>
    <rect x="452" y="254" width="9" height="11"/>
  </g>
  <rect x="86" y="252" width="4" height="58" fill="#475569"/>
  <circle cx="88" cy="248" r="10" fill="#fde68a" opacity="0.25"/>
  <circle cx="88" cy="248" r="5" fill="#fde68a"/>
  <rect x="348" y="252" width="4" height="58" fill="#475569"/>
  <circle cx="350" cy="248" r="10" fill="#fde68a" opacity="0.25"/>
  <circle cx="350" cy="248" r="5" fill="#fde68a"/>
  <rect x="0" y="306" width="480" height="54" fill="#111a2e"/>
  <g fill="#64748b">
    <rect x="14" y="330" width="26" height="4"/><rect x="70" y="330" width="26" height="4"/>
    <rect x="126" y="330" width="26" height="4"/><rect x="182" y="330" width="26" height="4"/>
    <rect x="238" y="330" width="26" height="4"/><rect x="294" y="330" width="26" height="4"/>
    <rect x="350" y="330" width="26" height="4"/><rect x="406" y="330" width="26" height="4"/>
    <rect x="462" y="330" width="18" height="4"/>
  </g>
</g>` },
    {
        name: "Sunny Coast", svg: `
<g>
  <rect x="0" y="0" width="480" height="360" fill="#d8f0fb"/>
  <rect x="0" y="0" width="480" height="110" fill="#c3e7f8"/>
  <circle cx="84" cy="72" r="42" fill="#fbbf24" opacity="0.25"/>
  <circle cx="84" cy="72" r="28" fill="#fbbf24"/>
  <circle cx="84" cy="72" r="19" fill="#fcd34d"/>
  <g fill="#ffffff" opacity="0.92">
    <ellipse cx="250" cy="52" rx="34" ry="13"/><ellipse cx="274" cy="42" rx="20" ry="10"/>
    <ellipse cx="392" cy="86" rx="30" ry="12"/><ellipse cx="414" cy="76" rx="18" ry="9"/>
  </g>
  <path d="M330 60 q7 -8 14 0 q7 -8 14 0" fill="none" stroke="#64748b" stroke-width="2.2" stroke-linecap="round"/>
  <rect x="0" y="190" width="480" height="112" fill="#3aa7d9"/>
  <rect x="0" y="244" width="480" height="58" fill="#2f8fc0"/>
  <path d="M40 214 q12 -7 24 0 q12 7 24 0" fill="none" stroke="#e8f7ff" stroke-width="3" stroke-linecap="round"/>
  <path d="M396 226 q10 -6 20 0 q10 6 20 0" fill="none" stroke="#e8f7ff" stroke-width="3" stroke-linecap="round"/>
  <path d="M120 262 q10 -6 20 0 q10 6 20 0" fill="none" stroke="#bfe6f5" stroke-width="3" stroke-linecap="round"/>
  <rect x="318" y="186" width="3" height="46" fill="#57534e"/>
  <polygon points="324,190 324,228 352,228" fill="#f8fafc"/>
  <polygon points="315,196 315,228 294,228" fill="#fde68a"/>
  <path d="M296 232 L348 232 L336 250 L308 250 Z" fill="#8a5a2b"/>
  <rect x="0" y="292" width="480" height="68" fill="#f2dfae"/>
  <ellipse cx="130" cy="296" rx="210" ry="24" fill="#f6e7bd"/>
  <rect x="150" y="256" width="4" height="58" fill="#8a5a2b"/>
  <path d="M114 262 Q152 228 190 262 Z" fill="#ef4444"/>
  <path d="M152 232 Q172 242 190 262 L152 262 Z" fill="#fca5a5"/>
  <rect x="196" y="302" width="46" height="20" rx="3" fill="#60a5fa"/>
  <rect x="196" y="308" width="46" height="3" fill="#dbeafe"/>
  <circle cx="268" cy="308" r="10" fill="#f472b6"/>
  <path d="M258 308 a10 10 0 0 1 20 0" fill="#f8fafc"/>
  <polygon points="84,326 88,334 97,334 90,340 93,349 84,344 75,349 78,340 71,334 80,334" fill="#fb923c"/>
  <ellipse cx="452" cy="344" rx="34" ry="12" fill="#e8cf9a"/>
</g>` },
    {
        name: "Desert Dusk", svg: `
<g>
  <rect x="0" y="0" width="480" height="360" fill="#fbd9b4"/>
  <rect x="0" y="0" width="480" height="150" fill="#f7b98a"/>
  <rect x="0" y="0" width="480" height="80" fill="#f29e6d"/>
  <circle cx="240" cy="152" r="58" fill="#fde68a" opacity="0.35"/>
  <circle cx="240" cy="152" r="42" fill="#fde68a"/>
  <circle cx="240" cy="152" r="30" fill="#fef3c7"/>
  <path d="M96 84 q7 -8 14 0 q7 -8 14 0" fill="none" stroke="#7c2d12" stroke-width="2.2" stroke-linecap="round"/>
  <path d="M356 64 q6 -7 12 0 q6 -7 12 0" fill="none" stroke="#7c2d12" stroke-width="2" stroke-linecap="round"/>
  <path d="M0 262 Q120 212 240 258 Q360 302 480 250 L480 360 L0 360 Z" fill="#e2aa6b"/>
  <path d="M0 306 Q160 254 320 306 Q400 330 480 312 L480 360 L0 360 Z" fill="#cf9250"/>
  <rect x="96" y="226" width="14" height="70" rx="6" fill="#3f8f5a"/>
  <rect x="76" y="240" width="10" height="24" rx="5" fill="#3f8f5a"/>
  <rect x="82" y="256" width="18" height="8" rx="4" fill="#3f8f5a"/>
  <rect x="118" y="232" width="10" height="22" rx="5" fill="#47a066"/>
  <rect x="106" y="246" width="18" height="8" rx="4" fill="#47a066"/>
  <rect x="388" y="252" width="10" height="48" rx="5" fill="#3f8f5a"/>
  <rect x="374" y="262" width="8" height="16" rx="4" fill="#47a066"/>
  <rect x="378" y="272" width="14" height="6" rx="3" fill="#47a066"/>
  <ellipse cx="296" cy="330" rx="28" ry="11" fill="#b07a3e"/>
  <ellipse cx="326" cy="338" rx="15" ry="7" fill="#a06c33"/>
  <ellipse cx="52" cy="342" rx="24" ry="9" fill="#b07a3e"/>
  <path d="M210 322 q10 -6 20 0" fill="none" stroke="#b07a3e" stroke-width="3" stroke-linecap="round"/>
  <path d="M420 330 q9 -5 18 0" fill="none" stroke="#a06c33" stroke-width="3" stroke-linecap="round"/>
</g>` },
    {
        name: "Deep Space", svg: `
<g>
  <rect x="0" y="0" width="480" height="360" fill="#0b1020"/>
  <ellipse cx="120" cy="90" rx="130" ry="60" fill="#7c3aed" opacity="0.14"/>
  <ellipse cx="380" cy="260" rx="150" ry="70" fill="#2563eb" opacity="0.14"/>
  <g fill="#e2e8f0">
    <circle cx="36" cy="40" r="1.6"/><circle cx="90" cy="150" r="1.3"/><circle cx="160" cy="60" r="1.8"/>
    <circle cx="220" cy="120" r="1.2"/><circle cx="280" cy="40" r="1.6"/><circle cx="330" cy="200" r="1.3"/>
    <circle cx="452" cy="60" r="1.6"/><circle cx="430" cy="180" r="1.2"/><circle cx="60" cy="250" r="1.4"/>
    <circle cx="200" cy="300" r="1.4"/><circle cx="460" cy="320" r="1.3"/><circle cx="140" cy="330" r="1.2"/>
  </g>
  <circle cx="360" cy="120" r="40" fill="#f59e0b"/>
  <circle cx="348" cy="108" r="9" fill="#d97706"/>
  <circle cx="374" cy="132" r="6" fill="#d97706"/>
  <circle cx="368" cy="102" r="4" fill="#fbbf24"/>
  <ellipse cx="360" cy="120" rx="64" ry="14" fill="none" stroke="#fcd34d" stroke-width="5" opacity="0.8" transform="rotate(-18 360 120)"/>
  <circle cx="80" cy="80" r="16" fill="#cbd5e1"/>
  <circle cx="74" cy="76" r="4" fill="#94a3b8"/>
  <circle cx="88" cy="86" r="3" fill="#94a3b8"/>
  <polygon points="120,196 138,232 102,232" fill="#e2e8f0"/>
  <rect x="102" y="232" width="36" height="58" rx="8" fill="#f8fafc"/>
  <circle cx="120" cy="252" r="9" fill="#38bdf8"/>
  <circle cx="120" cy="252" r="9" fill="none" stroke="#64748b" stroke-width="3"/>
  <polygon points="102,268 84,298 102,290" fill="#ef4444"/>
  <polygon points="138,268 156,298 138,290" fill="#ef4444"/>
  <rect x="108" y="290" width="24" height="8" rx="3" fill="#94a3b8"/>
  <polygon points="112,298 120,326 128,298" fill="#fbbf24"/>
  <polygon points="116,298 120,314 124,298" fill="#fef3c7"/>
  <circle cx="250" cy="240" r="3" fill="#f472b6"/>
  <circle cx="250" cy="240" r="7" fill="none" stroke="#f472b6" stroke-width="1.5" opacity="0.5"/>
</g>` },
];

/* Icons use iconSVG from ../JS/icons.js via game-ui kit. */

/* ---------- campaign: 100 handcrafted predefined + 101+ endless ---------- */
const CAMPAIGN_LEVELS = 100;
const PROGRESS_SCHEMA = 1;
const PROGRESS_KEY = "jigsawPuzzleCampaign_v1";
const LEGACY_BEST_KEY = "jigsawPuzzleBestLevel";

// 100 handcrafted campaign levels. Shape: { id, cols, rows, rotation, artIdx, edgeSeed }.
// 1-100 predefined; 101+ endless generator.
const LEVELS = [
    { id: 1, cols: 3, rows: 2, rotation: false, artIdx: 0, edgeSeed: 527590 },
    { id: 2, cols: 3, rows: 2, rotation: false, artIdx: 1, edgeSeed: 42835 },
    { id: 3, cols: 3, rows: 2, rotation: false, artIdx: 2, edgeSeed: 558080 },
    { id: 4, cols: 3, rows: 3, rotation: false, artIdx: 3, edgeSeed: 106029 },
    { id: 5, cols: 3, rows: 3, rotation: false, artIdx: 4, edgeSeed: 621274 },
    { id: 6, cols: 3, rows: 3, rotation: false, artIdx: 0, edgeSeed: 136519 },
    { id: 7, cols: 3, rows: 3, rotation: true, artIdx: 1, edgeSeed: 651764 },
    { id: 8, cols: 3, rows: 3, rotation: true, artIdx: 2, edgeSeed: 199713 },
    { id: 9, cols: 3, rows: 3, rotation: true, artIdx: 3, edgeSeed: 714958 },
    { id: 10, cols: 3, rows: 3, rotation: true, artIdx: 4, edgeSeed: 230203 },
    { id: 11, cols: 4, rows: 3, rotation: false, artIdx: 0, edgeSeed: 745448 },
    { id: 12, cols: 4, rows: 3, rotation: false, artIdx: 1, edgeSeed: 293397 },
    { id: 13, cols: 4, rows: 3, rotation: true, artIdx: 2, edgeSeed: 808642 },
    { id: 14, cols: 4, rows: 3, rotation: true, artIdx: 3, edgeSeed: 323887 },
    { id: 15, cols: 4, rows: 3, rotation: true, artIdx: 4, edgeSeed: 839132 },
    { id: 16, cols: 4, rows: 3, rotation: true, artIdx: 0, edgeSeed: 387081 },
    { id: 17, cols: 4, rows: 3, rotation: true, artIdx: 1, edgeSeed: 902326 },
    { id: 18, cols: 4, rows: 3, rotation: true, artIdx: 2, edgeSeed: 417571 },
    { id: 19, cols: 4, rows: 3, rotation: true, artIdx: 3, edgeSeed: 932816 },
    { id: 20, cols: 4, rows: 3, rotation: true, artIdx: 4, edgeSeed: 480765 },
    { id: 21, cols: 4, rows: 4, rotation: false, artIdx: 0, edgeSeed: 996010 },
    { id: 22, cols: 4, rows: 4, rotation: false, artIdx: 1, edgeSeed: 511255 },
    { id: 23, cols: 4, rows: 4, rotation: true, artIdx: 2, edgeSeed: 26500 },
    { id: 24, cols: 4, rows: 4, rotation: true, artIdx: 3, edgeSeed: 574449 },
    { id: 25, cols: 4, rows: 4, rotation: true, artIdx: 4, edgeSeed: 89694 },
    { id: 26, cols: 4, rows: 4, rotation: true, artIdx: 0, edgeSeed: 604939 },
    { id: 27, cols: 4, rows: 4, rotation: true, artIdx: 1, edgeSeed: 120184 },
    { id: 28, cols: 4, rows: 4, rotation: true, artIdx: 2, edgeSeed: 668133 },
    { id: 29, cols: 4, rows: 4, rotation: true, artIdx: 3, edgeSeed: 183378 },
    { id: 30, cols: 4, rows: 4, rotation: true, artIdx: 4, edgeSeed: 698623 },
    { id: 31, cols: 5, rows: 4, rotation: true, artIdx: 0, edgeSeed: 213868 },
    { id: 32, cols: 5, rows: 4, rotation: true, artIdx: 1, edgeSeed: 761817 },
    { id: 33, cols: 5, rows: 4, rotation: true, artIdx: 2, edgeSeed: 277062 },
    { id: 34, cols: 5, rows: 4, rotation: true, artIdx: 3, edgeSeed: 792307 },
    { id: 35, cols: 5, rows: 4, rotation: true, artIdx: 4, edgeSeed: 307552 },
    { id: 36, cols: 5, rows: 4, rotation: true, artIdx: 0, edgeSeed: 855501 },
    { id: 37, cols: 5, rows: 4, rotation: true, artIdx: 1, edgeSeed: 370746 },
    { id: 38, cols: 5, rows: 4, rotation: true, artIdx: 2, edgeSeed: 885991 },
    { id: 39, cols: 5, rows: 4, rotation: true, artIdx: 3, edgeSeed: 433940 },
    { id: 40, cols: 5, rows: 4, rotation: true, artIdx: 4, edgeSeed: 949185 },
    { id: 41, cols: 5, rows: 4, rotation: true, artIdx: 0, edgeSeed: 464430 },
    { id: 42, cols: 5, rows: 4, rotation: true, artIdx: 1, edgeSeed: 979675 },
    { id: 43, cols: 5, rows: 4, rotation: true, artIdx: 2, edgeSeed: 527624 },
    { id: 44, cols: 5, rows: 4, rotation: true, artIdx: 3, edgeSeed: 42869 },
    { id: 45, cols: 5, rows: 4, rotation: true, artIdx: 4, edgeSeed: 558114 },
    { id: 46, cols: 6, rows: 4, rotation: true, artIdx: 0, edgeSeed: 73359 },
    { id: 47, cols: 6, rows: 4, rotation: true, artIdx: 1, edgeSeed: 621308 },
    { id: 48, cols: 6, rows: 4, rotation: true, artIdx: 2, edgeSeed: 136553 },
    { id: 49, cols: 6, rows: 4, rotation: true, artIdx: 3, edgeSeed: 651798 },
    { id: 50, cols: 6, rows: 4, rotation: true, artIdx: 4, edgeSeed: 167043 },
    { id: 51, cols: 6, rows: 4, rotation: true, artIdx: 0, edgeSeed: 714992 },
    { id: 52, cols: 6, rows: 4, rotation: true, artIdx: 1, edgeSeed: 230237 },
    { id: 53, cols: 6, rows: 4, rotation: true, artIdx: 2, edgeSeed: 745482 },
    { id: 54, cols: 6, rows: 4, rotation: true, artIdx: 3, edgeSeed: 260727 },
    { id: 55, cols: 6, rows: 4, rotation: true, artIdx: 4, edgeSeed: 808676 },
    { id: 56, cols: 6, rows: 5, rotation: true, artIdx: 0, edgeSeed: 323921 },
    { id: 57, cols: 6, rows: 5, rotation: true, artIdx: 1, edgeSeed: 839166 },
    { id: 58, cols: 6, rows: 5, rotation: true, artIdx: 2, edgeSeed: 354411 },
    { id: 59, cols: 6, rows: 5, rotation: true, artIdx: 3, edgeSeed: 902360 },
    { id: 60, cols: 6, rows: 5, rotation: true, artIdx: 4, edgeSeed: 417605 },
    { id: 61, cols: 6, rows: 5, rotation: true, artIdx: 0, edgeSeed: 932850 },
    { id: 62, cols: 6, rows: 5, rotation: true, artIdx: 1, edgeSeed: 448095 },
    { id: 63, cols: 6, rows: 5, rotation: true, artIdx: 2, edgeSeed: 996044 },
    { id: 64, cols: 6, rows: 5, rotation: true, artIdx: 3, edgeSeed: 511289 },
    { id: 65, cols: 6, rows: 5, rotation: true, artIdx: 4, edgeSeed: 26534 },
    { id: 66, cols: 7, rows: 5, rotation: true, artIdx: 0, edgeSeed: 541779 },
    { id: 67, cols: 7, rows: 5, rotation: true, artIdx: 1, edgeSeed: 89728 },
    { id: 68, cols: 7, rows: 5, rotation: true, artIdx: 2, edgeSeed: 604973 },
    { id: 69, cols: 7, rows: 5, rotation: true, artIdx: 3, edgeSeed: 120218 },
    { id: 70, cols: 7, rows: 5, rotation: true, artIdx: 4, edgeSeed: 635463 },
    { id: 71, cols: 7, rows: 5, rotation: true, artIdx: 0, edgeSeed: 183412 },
    { id: 72, cols: 7, rows: 5, rotation: true, artIdx: 1, edgeSeed: 698657 },
    { id: 73, cols: 7, rows: 5, rotation: true, artIdx: 2, edgeSeed: 213902 },
    { id: 74, cols: 7, rows: 5, rotation: true, artIdx: 3, edgeSeed: 761851 },
    { id: 75, cols: 7, rows: 5, rotation: true, artIdx: 4, edgeSeed: 277096 },
    { id: 76, cols: 7, rows: 6, rotation: true, artIdx: 0, edgeSeed: 792341 },
    { id: 77, cols: 7, rows: 6, rotation: true, artIdx: 1, edgeSeed: 307586 },
    { id: 78, cols: 7, rows: 6, rotation: true, artIdx: 2, edgeSeed: 855535 },
    { id: 79, cols: 7, rows: 6, rotation: true, artIdx: 3, edgeSeed: 370780 },
    { id: 80, cols: 7, rows: 6, rotation: true, artIdx: 4, edgeSeed: 886025 },
    { id: 81, cols: 8, rows: 6, rotation: true, artIdx: 0, edgeSeed: 401270 },
    { id: 82, cols: 8, rows: 6, rotation: true, artIdx: 1, edgeSeed: 949219 },
    { id: 83, cols: 8, rows: 6, rotation: true, artIdx: 2, edgeSeed: 464464 },
    { id: 84, cols: 8, rows: 6, rotation: true, artIdx: 3, edgeSeed: 979709 },
    { id: 85, cols: 8, rows: 6, rotation: true, artIdx: 4, edgeSeed: 494954 },
    { id: 86, cols: 8, rows: 6, rotation: true, artIdx: 0, edgeSeed: 42903 },
    { id: 87, cols: 8, rows: 6, rotation: true, artIdx: 1, edgeSeed: 558148 },
    { id: 88, cols: 8, rows: 6, rotation: true, artIdx: 2, edgeSeed: 73393 },
    { id: 89, cols: 8, rows: 6, rotation: true, artIdx: 3, edgeSeed: 588638 },
    { id: 90, cols: 8, rows: 6, rotation: true, artIdx: 4, edgeSeed: 136587 },
    { id: 91, cols: 9, rows: 6, rotation: true, artIdx: 0, edgeSeed: 651832 },
    { id: 92, cols: 9, rows: 6, rotation: true, artIdx: 1, edgeSeed: 167077 },
    { id: 93, cols: 9, rows: 6, rotation: true, artIdx: 2, edgeSeed: 682322 },
    { id: 94, cols: 9, rows: 6, rotation: true, artIdx: 3, edgeSeed: 230271 },
    { id: 95, cols: 9, rows: 6, rotation: true, artIdx: 4, edgeSeed: 745516 },
    { id: 96, cols: 9, rows: 6, rotation: true, artIdx: 0, edgeSeed: 260761 },
    { id: 97, cols: 9, rows: 6, rotation: true, artIdx: 1, edgeSeed: 776006 },
    { id: 98, cols: 9, rows: 6, rotation: true, artIdx: 2, edgeSeed: 323955 },
    { id: 99, cols: 9, rows: 6, rotation: true, artIdx: 3, edgeSeed: 839200 },
    { id: 100, cols: 9, rows: 6, rotation: true, artIdx: 4, edgeSeed: 354445 }
];

/* ---------- helper murni ---------- */
const randInt = (n) => Math.floor(Math.random() * n);
const normRot = (r) => ((Number(r) % 360) + 360) % 360;
const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = randInt(i + 1);
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
};
/* Penempatan valid hanya jika sel rumah cocok DAN rotasi kembali ke 0 (mod 360). */
const isAccepted = (p, c, r) =>
    !!p && c === p.homeCol && r === p.homeRow && normRot(p.rot) === 0;

function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
function shuffleWith(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}

function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
        if (raw && raw.schema === PROGRESS_SCHEMA) {
            return {
                schema: PROGRESS_SCHEMA,
                unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.unlocked) || 1))),
                bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
            };
        }
    } catch (err) { /* ignore */ }
    try { localStorage.removeItem(LEGACY_BEST_KEY); } catch (err) { /* ignore */ }
    try { localStorage.removeItem(META.bestKey); } catch (err) { /* ignore */ }
    return { schema: PROGRESS_SCHEMA, unlocked: 1, bestLevel: 0 };
}
function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA })); } catch (err) { /* ignore */ }
}

function endlessConfig(level) {
    /* 101+ endless: scale difficulty gradually while keeping it fair/playable. */
    const tier = Math.max(0, level - CAMPAIGN_LEVELS - 1);
    const pool = [
        { cols: 6, rows: 5 }, { cols: 7, rows: 5 },
        { cols: 7, rows: 6 }, { cols: 8, rows: 6 },
        { cols: 9, rows: 6 },
    ];
    const p = pool[Math.min(pool.length - 1, Math.floor(tier / 8))];
    return { cols: p.cols, rows: p.rows, rotation: true };
}

/* Generator level: 1-100 dari LEVELS statis (deterministik), 101+ endless random.
   Solvable by construction: setiap keping punya sel rumah unik, rotasi kelipatan 90,
   dan tombol Rotate selalu tersedia pada level rotasi. */
function edgeSign(c, r, seed, vertical) {
    /* Deterministic +1/-1 per internal edge so adjacent pieces interlock. */
    let h = ((c + 1) * 374761393) ^ ((r + 1) * 668265263) ^ ((seed + 1) * 1442695041) ^ (vertical ? 2246822519 : 3266489917);
    h = (h ^ (h >>> 13)) * 1274126177;
    h = (h ^ (h >>> 16)) >>> 0;
    return h % 2 === 0 ? 1 : -1;
}

function pieceEdges(c, r, cols, rows, seed) {
    return {
        top: r === 0 ? 0 : -edgeSign(c, r - 1, seed, true),
        right: c === cols - 1 ? 0 : edgeSign(c, r, seed, false),
        bottom: r === rows - 1 ? 0 : edgeSign(c, r, seed, true),
        left: c === 0 ? 0 : -edgeSign(c - 1, r, seed, false),
    };
}

function buildLevel(level, spec, gen, rng) {
    const cols = spec.cols;
    const rows = spec.rows;
    const rotation = !!spec.rotation;
    const artIdx = Math.max(0, Math.min(ARTS.length - 1, Number(spec.artIdx) || 0));
    const edgeSeed = (Number(spec.edgeSeed) >>> 0) % 1000000;
    const pieces = [];
    for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++)
            pieces.push({
                id: "p" + (r * cols + c),
                homeCol: c, homeRow: r,
                rot: rotation ? 90 * Math.floor(rng() * 4) : 0,
                placed: false, by: null,
            });
    if (rotation && pieces.every((p) => p.rot === 0))
        pieces[Math.floor(rng() * pieces.length)].rot = 90 * (1 + Math.floor(rng() * 3));
    return {
        level, cols, rows, rotation,
        artIdx, edgeSeed, pieces, order: shuffleWith(pieces.map((p) => p.id), rng),
        scores: [0], misses: [0],
        phase: "reference", startedAt: 0, doneIn: 0,
        winner: null, lastEvent: null, gen,
        campaign: level <= CAMPAIGN_LEVELS,
    };
}

function generateLevel(level, prevArt, gen) {
    if (level <= CAMPAIGN_LEVELS) {
        const spec = LEVELS[level - 1] || LEVELS[0];
        const rng = mulberry32(((spec.edgeSeed ^ (level * 0x9e3779b1)) >>> 0));
        return buildLevel(level, spec, gen, rng);
    }
    // 101+ endless generator: random but fair/solvable by construction.
    const cfg = endlessConfig(level);
    let artIdx = randInt(ARTS.length);
    if (ARTS.length > 1 && artIdx === prevArt)
        artIdx = (artIdx + 1 + randInt(ARTS.length - 1)) % ARTS.length;
    const edgeSeed = randInt(1_000_000);
    const rng = () => Math.random();
    return buildLevel(level, { ...cfg, artIdx, edgeSeed }, gen, rng);
}

const CHEAT_LABEL = {
    straighten: "Straighten all", placeOne: "Place one", finish: "Finish level",
    clearMisses: "Clear misses", skip: "Skip level",
};

export const META = {
    id: "jigsaw-puzzle",
    name: "Jigsaw Puzzle",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Rebuild the picture piece by piece in this relaxing singleplayer puzzle.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" aria-hidden="true"><path fill="currentColor" d="M12 16h8a4.5 4.5 0 1 1 9 0h7v8a4.5 4.5 0 1 0 0 9v7H12z"/></svg>',
    bg: ["#e0e7ff", "#c7d2fe"],
    bestKey: "jigsawPuzzleBestLevel",
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"jigsaw-puzzle"), GAME_CSS);
    const { onExit = () => { }, category = META.category } = context;
    let state = null;
    let destroyed = false;

    /* UI lokal (tidak diserialisasi) */
    const ui = {
        selectedId: null, cursor: { c: 0, r: 0 },
        peek: false,
        gen: -1, prevPlaced: new Set(), lastEventSeq: 0,
        toastTimer: null, shakeTimer: null,
    };
    let cheatOpen = false, helpOpen = true, paused = false, pauseAt = 0;
    let tickTimer = null;
    const offs = [];
    let progress = loadProgress();
    let best = progress.bestLevel || 0;

    /* ---------- shell ---------- */
    const kitUI = createGameShell(root, {
        prefix: "jp",
        boardClass: "jp-stage",
        category: category || META.category,
        hud: { keys: { level: "level", score: "score", best: "best", time: "time" } },
        info: [
            { raw: "<span class=\"gui-chip\" aria-live=\"polite\"><span class=\"gui-chip-label\">STATUS</span> <b data-hudval=\"status\">Ready</b></span>" },
            { raw: "<span class=\"gui-chip\"><span class=\"gui-chip-label\">GRID</span> <b data-hudval=\"grid\">3 x 3</b></span>" },
            { raw: "<span class=\"gui-chip\"><span class=\"gui-chip-label\">PLACED</span> <b data-hudval=\"placed\">0/9</b></span>" },
            { raw: "<span class=\"gui-chip\"><span class=\"gui-chip-label\">MISSES</span> <b data-hudval=\"misses\">0</b></span>" },
        ],
        controls: [
            { label: "Rotate", attrs: "type=\"button\" data-act=\"rotate\"", icon: "refresh" },
            { label: "Peek", attrs: "type=\"button\" data-act=\"peek\"" },
            { label: "Clear", attrs: "type=\"button\" data-act=\"deselect\"" },
        ],
        board: {
            type: "builder",
            build(board) {
                board.insertAdjacentHTML("beforeend",
                    "<div class=\"jp-layout\">" +
                    "<div class=\"jp-board-col\"><div class=\"jp-board\" data-grid=\"\"></div></div>" +
                    "<div class=\"jp-side\">" +
                    "<div class=\"jp-tray-head\"><span>Pieces</span><span data-traycount=\"\"></span></div>" +
                    "<div class=\"jp-tray\" data-tray=\"\"></div>" +
                    "</div>" +
                    "</div>" +
                    "<div class=\"jp-toast\" data-toast=\"\" aria-live=\"polite\"></div>");
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    { title: "Goal", items: ["Rebuild the picture by placing every piece in its correct cell.", "A reference picture appears at the start of every level."], paragraphs: [] },
                    { title: "Desktop", items: ["Pick a piece from the tray, then click a grid cell to place it.", "<span class=\"gui-kbd\">X</span> / right-click piece — rotate 90 degrees", "<span class=\"gui-kbd\">V</span> — peek at the full picture", "Arrows — move cursor · <span class=\"gui-kbd\">Enter</span> — place · <span class=\"gui-kbd\">Esc</span> — clear selection", "<span class=\"gui-kbd\">H</span> help · <span class=\"gui-kbd\">C</span> cheats · <span class=\"gui-kbd\">P</span> pause · <span class=\"gui-kbd\">R</span> restart"], paragraphs: [] },
                    { title: "Mobile", items: ["Tap a piece, then tap a cell. Tap the selected piece again to deselect.", "Use the Rotate and Peek buttons below the HUD."], paragraphs: [] },
                    { title: "Rules", items: ["A piece fits only in its home cell and only when its rotation is 0.", "Wrong cell or angle counts as a miss and keeps the piece in the tray.", "Finish the picture to unlock the next level."], paragraphs: [] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
            cheats: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheat-close",
                paragraphs: ["<span data-reveal-label=\"\">Reveal picture</span>"],
                cardActions: [
                    { key: "cheat", value: "reveal", label: "Reveal picture" },
                    { key: "cheat", value: "straighten", label: "Straighten all" },
                    { key: "cheat", value: "placeOne", label: "Place one" },
                    { key: "cheat", value: "finish", label: "Finish level" },
                    { key: "cheat", value: "clearMisses", label: "Clear misses" },
                    { key: "cheat", value: "skip", label: "Skip level" },
                ],
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
            ref: {
                title: "Level preview",
                body: "<div data-ref-body></div>",
            },
            done: {
                title: "Level complete",
                body: "<div data-done-body></div>",
            },
        },
    });

    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
        const a = b.dataset.uiAction;
        b.dataset.act = a;
        if (a === "pause") { b.dataset.pauseBtn = ""; }
        if (a === "restart") { b.dataset.restartBtn = ""; }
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
    root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("jp-btn-label"));
    root.querySelectorAll("[data-hud]").forEach((el) => el.setAttribute("data-hudval", el.dataset.hud || ""));

    const $ = (s) => root.querySelector(s);
    const grid = $("[data-grid]");
    const trayEl = $("[data-tray]");
    const trayCount = $("[data-traycount]");
    const ov = {
        ref: $('[data-ov="ref"]'),
        done: $('[data-ov="done"]'),
        cheats: $('[data-ov="cheats"]'),
        pause: $('[data-ov="pause"]'),
        help: $('[data-ov="help"]'),
    };
    const refBody = $("[data-ref-body]");
    const doneBody = $("[data-done-body]");
    const toastEl = $("[data-toast]");
    const hud = {
        status: $('[data-hudval="status"]'),
        level: $('[data-hudval="level"]'),
        grid: $('[data-hudval="grid"]'),
        placed: $('[data-hudval="placed"]'),
        time: $('[data-hudval="time"]'),
        score: $('[data-hudval="score"]'),
        best: $('[data-hudval="best"]'),
        misses: $('[data-hudval="misses"]'),
    };
    const rotateBtn = $('[data-act="rotate"]');
    const peekBtn = $('[data-act="peek"]');
    const deselectBtn = $('[data-act="deselect"]');
    const cheatsBtn = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");
    const restartBtn = $("[data-restart]");
    const revealLabel = $("[data-reveal-label]");

    /* ---------- util ---------- */
    const fmt = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    const byId = (id) => (state ? state.pieces.find((p) => p.id === id) : null);
    const placedAt = (c, r) =>
        state.pieces.find((p) => p.placed && p.homeCol === c && p.homeRow === r);
    const elapsed = () =>
        state && state.phase === "playing"
            ? Math.max(0, Math.floor((Date.now() - state.startedAt) / 1000))
            : 0;

    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add("show");
        clearTimeout(ui.toastTimer);
        ui.toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1500);
    }

    function jigsawPath(x, y, w, h, e, tab) {
        /* Build a clockwise jigsaw path. e values: 0 flat, 1 tab outward, -1 inward. */
        const p = [];
        const line = (X, Y) => p.push("L" + X + " " + Y);
        const cubic = (x1, y1, x2, y2, X, Y) => p.push("C" + x1 + " " + y1 + " " + x2 + " " + y2 + " " + X + " " + Y);

        function edge(x0, y0, dx, dy, nx, ny, len, sign) {
            if (!sign) { line(x0 + dx * len, y0 + dy * len); return; }
            const t = tab * sign;
            const a = len * 0.35, b = len * 0.65, mid = len * 0.5;
            const n1 = t * 0.2, n2 = t * 1.0;
            line(x0 + dx * a, y0 + dy * a);
            cubic(
                x0 + dx * (a + len * 0.05) + nx * n1, y0 + dy * (a + len * 0.05) + ny * n1,
                x0 + dx * (mid - len * 0.12) + nx * n2, y0 + dy * (mid - len * 0.12) + ny * n2,
                x0 + dx * mid + nx * n2, y0 + dy * mid + ny * n2
            );
            cubic(
                x0 + dx * (mid + len * 0.12) + nx * n2, y0 + dy * (mid + len * 0.12) + ny * n2,
                x0 + dx * (b - len * 0.05) + nx * n1, y0 + dy * (b - len * 0.05) + ny * n1,
                x0 + dx * b, y0 + dy * b
            );
            line(x0 + dx * len, y0 + dy * len);
        }

        p.push("M" + x + " " + y);
        edge(x, y, 1, 0, 0, -1, w, e.top);
        edge(x + w, y, 0, 1, 1, 0, h, e.right);
        edge(x + w, y + h, -1, 0, 0, 1, w, e.bottom);
        edge(x, y + h, 0, -1, -1, 0, h, e.left);
        p.push("Z");
        return p.join("");
    }

    let clipSeq = 0;
    function pieceSvg(p, opts = {}) {
        const w = ART_W / state.cols, h = ART_H / state.rows;
        const x = p.homeCol * w, y = p.homeRow * h;
        const e = pieceEdges(p.homeCol, p.homeRow, state.cols, state.rows, state.edgeSeed || 0);
        const tab = Math.min(w, h) * 0.22;
        const pad = tab + 2;
        const vx = x - pad, vy = y - pad, vw = w + pad * 2, vh = h + pad * 2;
        const path = jigsawPath(x, y, w, h, e, tab);
        const clipId = "jpclip" + (clipSeq++);
        const stroke = opts.stroke || "rgba(255,255,255,.55)";
        const sw = opts.strokeWidth || 1.6;
        const px = (pad / w) * 100;
        const py = (pad / h) * 100;
        const pw = (vw / w) * 100;
        const ph = (vh / h) * 100;
        const posStyle = "position:absolute;left:-" + px.toFixed(3) + "%;top:-" + py.toFixed(3) + "%;width:" + pw.toFixed(3) + "%;height:" + ph.toFixed(3) + "%;";
        return (
            '<svg viewBox="' + vx + " " + vy + " " + vw + " " + vh +
            '" preserveAspectRatio="xMidYMid meet" aria-hidden="true" style="' + posStyle + '">' +
            '<defs><clipPath id="' + clipId + '"><path d="' + path + '"/></clipPath></defs>' +
            '<g clip-path="url(#' + clipId + ')">' + ARTS[state.artIdx].svg + "</g>" +
            '<path class="jp-edge" d="' + path + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-linejoin="round"/>' +
            "</svg>"
        );
    }
    function slotSvg(c, r) {
        const w = ART_W / state.cols, h = ART_H / state.rows;
        const x = c * w, y = r * h;
        const e = pieceEdges(c, r, state.cols, state.rows, state.edgeSeed || 0);
        const tab = Math.min(w, h) * 0.22;
        const pad = tab + 2;
        const vx = x - pad, vy = y - pad, vw = w + pad * 2, vh = h + pad * 2;
        const path = jigsawPath(x, y, w, h, e, tab);
        const px = (pad / w) * 100;
        const py = (pad / h) * 100;
        const pw = (vw / w) * 100;
        const ph = (vh / h) * 100;
        const posStyle = "position:absolute;left:-" + px.toFixed(3) + "%;top:-" + py.toFixed(3) + "%;width:" + pw.toFixed(3) + "%;height:" + ph.toFixed(3) + "%;";
        return (
            '<svg viewBox="' + vx + " " + vy + " " + vw + " " + vh +
            '" preserveAspectRatio="xMidYMid meet" aria-hidden="true" class="jp-slot-shape" style="' + posStyle + '">' +
            '<path d="' + path + '" stroke-linejoin="round"/>' +
            "</svg>"
        );
    }

    const fullArt = (idx) =>
        '<svg viewBox="0 0 480 360" aria-hidden="true">' + ARTS[idx].svg + "</svg>";

    /* ---------- render ---------- */
    function syncHud() {
        const set = (node, val) => { if (node) node.textContent = String(val); };
        if (!state) {
            set(hud.status, "Loading");
            set(hud.level, "—");
            set(hud.grid, "—");
            set(hud.placed, "—");
            set(hud.time, "0:00");
            set(hud.score, "—");
            set(hud.best, "Lv " + best);
            set(hud.misses, "0");
            return;
        }
        const playing = state.phase === "playing";
        const total = state.pieces.length;
        const done = state.pieces.filter((p) => p.placed).length;
        set(hud.status,
            state.phase === "reference" ? "Ready" :
                state.phase === "complete" ? "Finished" :
                    paused ? "Paused" : "In progress");
        set(hud.level, state.level <= CAMPAIGN_LEVELS ? (state.level + "/" + CAMPAIGN_LEVELS) : (state.level + "+"));
        set(hud.grid, state.cols + " x " + state.rows);
        set(hud.placed, done + "/" + total);
        set(hud.time, playing ? fmt(elapsed()) : state.phase === "complete" ? fmt(state.doneIn) : "0:00");
        set(hud.score, done + "/" + total);
        set(hud.best, "Lv " + best);
        set(hud.misses, state.misses[0]);
    }

    function syncPauseButton() {
        const label = pauseBtn.querySelector(".jp-btn-label");
        if (label) label.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        const ico = pauseBtn.querySelector("svg");
        if (ico) ico.outerHTML = iconSVG(paused ? "play" : "pause", { size: 14 });
    }

    /* Pause freezes the clock; the Date.now() anchor is shifted on resume. */
    function setPaused(on) {
        if (!state) return;
        on = typeof on === "boolean" ? on : !paused;
        if (paused === on) return;
        if (on) {
            paused = true;
            pauseAt = Date.now();
            clearTimeout(ui.toastTimer);
            toastEl.classList.remove("show");
        } else {
            const held = Math.max(0, Date.now() - pauseAt);
            if (state.phase === "playing" && typeof state.startedAt === "number")
                state.startedAt += held;
            paused = false;
            pauseAt = 0;
        }
        render();
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }

    function toggleCheats(on) {
        if (!state || helpOpen || paused) return;
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        render();
    }

    function setControls() {
        const playing = !!state && state.phase === "playing";
        const blocked = helpOpen || cheatOpen || paused;
        rotateBtn.disabled = !playing || !state.rotation || !ui.selectedId || blocked;
        deselectBtn.disabled = !ui.selectedId || blocked;
        restartBtn.disabled = !state;
        cheatsBtn.disabled = !state;
        pauseBtn.disabled = !state;
        peekBtn.disabled = blocked;
        peekBtn.classList.toggle("on", ui.peek);
        peekBtn.setAttribute("aria-pressed", String(ui.peek));
        if (revealLabel) revealLabel.textContent = ui.peek ? "Hide picture" : "Reveal picture";
        syncPauseButton();
    }

    function paintCursor() {
        grid.querySelectorAll(".jp-cell.cur").forEach((n) => n.classList.remove("cur"));
        if (!ui.selectedId || !state) return;
        const t = grid.querySelector('[data-cell="' + ui.cursor.c + "," + ui.cursor.r + '"]');
        if (t && !t.disabled) t.classList.add("cur");
    }

    function render() {
        if (destroyed) return;
        if (!state) {
            grid.innerHTML = "";
            trayEl.innerHTML = '<div class="jp-empty">Loading...</div>';
            trayCount.textContent = "";
            ov.ref.hidden = true; ov.done.hidden = true; ov.cheats.hidden = true;
            ov.pause.hidden = true; ov.help.hidden = !helpOpen;
            syncHud();
            setControls();
            return;
        }

        /* level baru -> reset UI lokal */
        if (state.gen !== ui.gen) {
            ui.gen = state.gen;
            ui.selectedId = null;
            ui.cursor = { c: 0, r: 0 };
            ui.prevPlaced = new Set();
        }
        const sel = byId(ui.selectedId);
        if (!sel || sel.placed) ui.selectedId = null;

        const playing = state.phase === "playing";
        const total = state.pieces.length;
        const done = state.pieces.filter((p) => p.placed).length;

        /* keping yang baru terpasang -> animasi pop */
        const popIds = new Set();
        state.pieces.forEach((p) => {
            if (p.placed && !ui.prevPlaced.has(p.id)) { popIds.add(p.id); ui.prevPlaced.add(p.id); }
        });

        /* progres campaign: simpan best/unlocked saat level selesai */
        if (state.phase === "complete") {
            const nextUnlock = Math.min(CAMPAIGN_LEVELS + 9999, state.level + 1);
            if (state.level > best) best = state.level;
            if (nextUnlock > progress.unlocked || best > progress.bestLevel) {
                progress.unlocked = Math.max(progress.unlocked, nextUnlock);
                progress.bestLevel = Math.max(progress.bestLevel, best);
                saveProgress(progress);
            }
        }

        syncHud();

        /* papan */
        grid.style.gridTemplateColumns = "repeat(" + state.cols + ",1fr)";
        grid.style.gridTemplateRows = "repeat(" + state.rows + ",1fr)";
        let html = '<div class="jp-ghost' + (ui.peek ? " on" : "") + '">' + fullArt(state.artIdx) + "</div>";
        for (let r = 0; r < state.rows; r++) {
            for (let c = 0; c < state.cols; c++) {
                const p = placedAt(c, r);
                const cur = !!ui.selectedId && !p && ui.cursor.c === c && ui.cursor.r === r;
                const pop = p && popIds.has(p.id);
                html +=
                    '<button type="button" class="jp-cell' + (p ? " locked" : "") + (cur ? " cur" : "") + (pop ? " pop" : "") +
                    '" data-cell="' + c + "," + r + '"' + (p ? " disabled" : "") +
                    ' aria-label="Cell ' + (c + 1) + "," + (r + 1) + '">' +
                    (p ? pieceSvg(p) : slotSvg(c, r)) +
                    "</button>";
            }
        }
        grid.innerHTML = html;

        /* tray (fokus keyboard dipertahankan setelah rebuild) */
        const active = document.activeElement;
        const hadTrayFocus = !!(active && active.getAttribute && root.contains(active) && active.getAttribute("data-piece"));
        const focusId = hadTrayFocus ? active.getAttribute("data-piece") : null;
        const rest = state.order.map(byId).filter((p) => p && !p.placed);
        trayCount.textContent = rest.length + " left";
        trayEl.innerHTML = rest.length
            ? rest.map((p) =>
                '<button type="button" class="jp-piece' + (p.id === ui.selectedId ? " sel" : "") +
                '" data-piece="' + p.id + '" style="--rot:' + p.rot + 'deg" aria-pressed="' +
                (p.id === ui.selectedId) + '" aria-label="Piece ' + p.id.slice(1) + '"><span class="jp-frame">' + pieceSvg(p) + "</span></button>"
            ).join("")
            : '<div class="jp-empty">' + (done === total && total > 0 ? "All pieces placed" : "No pieces") + "</div>";
        if (hadTrayFocus) {
            const t = trayEl.querySelector('[data-piece="' + focusId + '"]') || trayEl.querySelector("[data-piece]");
            if (t && t.focus) t.focus();
        }

        setControls();

        /* popup referensi gambar final di awal SETIAP level */
        ov.ref.hidden = state.phase !== "reference" || cheatOpen || helpOpen || paused;
        if (!ov.ref.hidden) {
            const refTitle = ov.ref.querySelector(".gui-head h3");
            if (refTitle) refTitle.textContent = state.level <= CAMPAIGN_LEVELS ? ("Level " + state.level + "/" + CAMPAIGN_LEVELS) : ("Endless Level " + state.level);
            refBody.innerHTML =
                '<div class="jp-art">' + fullArt(state.artIdx) + "</div>" +
                '<div class="jp-meta"><span>' + state.cols + " x " + state.rows + "</span><span>" +
                (state.rotation ? "Rotation on" : "No rotation") + "</span><span>" + ARTS[state.artIdx].name + "</span></div>" +
                '<div class="jp-row"><button type="button" class="gui-btn gui-primary" data-act="start">' + iconSVG("play", { size: 15 }) +
                ' Start</button><button type="button" class="gui-btn" data-act="reroll">' + iconSVG("shuffle", { size: 15 }) + " New picture</button></div>";
        }

        /* popup hasil level */
        ov.done.hidden = state.phase !== "complete" || cheatOpen || helpOpen || paused;
        if (!ov.done.hidden) {
            const doneTitle = ov.done.querySelector(".gui-head h3");
            if (doneTitle) doneTitle.textContent = state.level === CAMPAIGN_LEVELS ? "Campaign complete!" : "Picture complete";
            doneBody.innerHTML =
                '<div class="jp-meta"><span>Level ' + (state.level <= CAMPAIGN_LEVELS ? (state.level + "/" + CAMPAIGN_LEVELS) : (state.level + "+")) + '</span><span>Time ' + fmt(state.doneIn) + "</span><span>" + state.misses[0] + " misses</span></div>" +
                (state.level === CAMPAIGN_LEVELS ? '<p style="margin:0 0 12px;font:600 12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--jp-mut);text-align:center">You cleared all 100 handcrafted levels. Endless mode starts at level 101.</p>' : '') +
                '<div class="jp-art">' + fullArt(state.artIdx) + "</div>" +
                '<div class="jp-row"><button type="button" class="gui-btn gui-primary" data-act="next">' + (state.level === CAMPAIGN_LEVELS ? "Start endless" : "Next level") + '</button>' +
                '<button type="button" class="gui-btn" data-act="replay">Replay</button></div>';
        }

        /* satu modal aktif: help > cheats > pause > hasil/referensi */
        ov.cheats.hidden = !cheatOpen || helpOpen;
        ov.pause.hidden = !paused || helpOpen || cheatOpen;
        ov.help.hidden = !helpOpen;

        /* umpan balik event terakhir */
        const ev = state.lastEvent;
        if (ev && ev.seq > ui.lastEventSeq) {
            ui.lastEventSeq = ev.seq;
            if (ev.t === "miss") {
                toast("Miss - wrong cell or angle");
                const tile = trayEl.querySelector('[data-piece="' + ev.id + '"]');
                if (tile) {
                    tile.classList.add("shake");
                    clearTimeout(ui.shakeTimer);
                    ui.shakeTimer = setTimeout(() => tile.classList.remove("shake"), 350);
                }
            } else if (ev.t === "cheat") {
                toast("Cheat: " + (CHEAT_LABEL[ev.kind] || ev.kind));
            }
        }
    }

    /* ---------- mesin state (serializable; host = sumber kebenaran) ---------- */
    function createMatch() {
        const startLevel = Math.max(1, Math.min(progress.unlocked || 1, CAMPAIGN_LEVELS + 9999));
        return { evSeq: 0, ...generateLevel(startLevel, -1, 1) };
    }
    function regen(level) {
        Object.assign(state, generateLevel(level, state.artIdx, state.gen + 1));
    }
    function pushEvent(e) {
        state.evSeq = (state.evSeq || 0) + 1;
        e.seq = state.evSeq;
        e.at = Date.now();
        state.lastEvent = e;
    }
    function attemptPlace(p, c, r) {
        if (isAccepted(p, c, r)) {
            p.placed = true; p.by = 0; state.scores[0]++;
            pushEvent({ t: "place", id: p.id });
        } else {
            state.misses[0]++;
            pushEvent({ t: "miss", id: p.id });
        }
        if (state.pieces.every((q) => q.placed)) finishLevel();
    }
    function finishLevel() {
        state.phase = "complete";
        state.doneIn = Math.max(0, Math.floor((Date.now() - state.startedAt) / 1000));
        state.winner = 0;
    }
    function applyAction(action) {
        if (destroyed || !state || !action) return;
        if (paused || helpOpen) return;
        const playing = state.phase === "playing";
        switch (action.type) {
            case "start":
                if (state.phase !== "reference") return;
                state.phase = "playing";
                state.startedAt = Date.now();
                break;
            case "reroll":
                if (state.phase !== "reference") return;
                regen(state.level);
                break;
            case "restart":
                regen(state.level);
                break;
            case "next":
                if (state.phase !== "complete") return;
                regen(state.level + 1);
                break;
            case "rotate": {
                if (!playing || !state.rotation) return;
                const p = byId(action.id);
                if (!p || p.placed) return;
                p.rot = normRot(p.rot + 90);
                break;
            }
            case "place": {
                if (!playing) return;
                const p = byId(action.id);
                if (!p || p.placed) return;
                const c = Number(action.col), r = Number(action.row);
                if (!Number.isInteger(c) || !Number.isInteger(r) ||
                    c < 0 || r < 0 || c >= state.cols || r >= state.rows) return;
                if (placedAt(c, r)) return;
                attemptPlace(p, c, r);
                break;
            }
            case "cheat": {
                const k = action.kind;
                if (k === "straighten") {
                    if (!playing) return;
                    state.pieces.forEach((p) => { if (!p.placed) p.rot = 0; });
                } else if (k === "placeOne") {
                    if (!playing) return;
                    const rest = state.pieces.filter((p) => !p.placed);
                    if (!rest.length) return;
                    const p = rest[randInt(rest.length)];
                    p.rot = 0;
                    attemptPlace(p, p.homeCol, p.homeRow);
                } else if (k === "finish") {
                    if (!playing) return;
                    state.pieces.forEach((p) => {
                        if (!p.placed) { p.rot = 0; p.placed = true; p.by = 0; state.scores[0]++; }
                    });
                    finishLevel();
                } else if (k === "clearMisses") {
                    state.misses[0] = 0;
                } else if (k === "skip") {
                    if (state.phase === "reference") return;
                    regen(state.level + 1);
                } else {
                    return;
                }
                pushEvent({ t: "cheat", kind: k });
                break;
            }
            default:
                return;
        }
        render();
    }
    const submitAction = applyAction;

    /* ---------- interaksi: mouse / touch (delegasi event) ---------- */
    function tryRotate(id) {
        if (!state || state.phase !== "playing") return;
        if (!state.rotation) { toast("Rotation is off this level"); return; }
        submitAction({ type: "rotate", id });
    }
    function rotateSelected() {
        if (!ui.selectedId) { toast("Select a piece first"); return; }
        tryRotate(ui.selectedId);
    }
    function handleClick(event) {
        const el = event.target.closest(
            "[data-exit],[data-help],[data-help-close],[data-cheats],[data-pause],[data-resume],[data-act],[data-piece],[data-cell],[data-cheat]");
        if (!el || !root.contains(el)) return;
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        if (el.disabled) return;
        if (el.closest("[data-help]")) { toggleHelp(); return; }
        if (el.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (el.closest("[data-cheats]")) { toggleCheats(); return; }
        if (el.closest('[data-act="close-cheats"]')) { toggleCheats(false); return; }
        if (el.closest("[data-pause]")) { if (!helpOpen) setPaused(); return; }
        if (el.closest("[data-resume]")) { setPaused(false); return; }
        if (helpOpen || cheatOpen || paused) return;
        const act = el.dataset.act;
        if (act) {
            if (act === "start") submitAction({ type: "start" });
            else if (act === "reroll") submitAction({ type: "reroll" });
            else if (act === "next") submitAction({ type: "next" });
            else if (act === "replay" || act === "restart") submitAction({ type: "restart" });
            else if (act === "rotate") rotateSelected();
            else if (act === "peek") { ui.peek = !ui.peek; render(); }
            else if (act === "deselect") { ui.selectedId = null; render(); }
            return;
        }
        if (el.dataset.cheat) {
            const kind = el.dataset.cheat;
            if (kind === "reveal") { ui.peek = !ui.peek; render(); }
            else submitAction({ type: "cheat", kind });
            return;
        }
        if (el.dataset.piece) {
            const id = el.dataset.piece;
            ui.selectedId = ui.selectedId === id ? null : id;
            render();
            return;
        }
        if (el.dataset.cell) {
            if (!state || !ui.selectedId) return;
            const parts = el.dataset.cell.split(",");
            const c = Number(parts[0]), r = Number(parts[1]);
            ui.cursor = { c, r };
            if (state.phase !== "playing") return;
            submitAction({ type: "place", id: ui.selectedId, col: c, row: r });
        }
    }
    /* klik kanan pada keping = putar (desktop) */
    function handleContext(event) {
        const b = event.target.closest("[data-piece]");
        if (!b || helpOpen || cheatOpen || paused) return;
        event.preventDefault();
        ui.selectedId = b.dataset.piece;
        render();
        tryRotate(ui.selectedId);
    }
    /* hover sel = arahkan kursor keyboard */
    function handleHover(event) {
        const cell = event.target.closest("[data-cell]");
        if (!cell || cell.disabled || !state) return;
        const parts = cell.dataset.cell.split(",");
        ui.cursor = { c: Number(parts[0]), r: Number(parts[1]) };
        paintCursor();
    }

    /* ---------- keyboard (desktop) ---------- */
    function moveCursor(k) {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
        ui.cursor.c = Math.min(state.cols - 1, Math.max(0, ui.cursor.c + d[0]));
        ui.cursor.r = Math.min(state.rows - 1, Math.max(0, ui.cursor.r + d[1]));
        paintCursor();
    }
    function trayMove(dir) {
        const list = Array.from(trayEl.querySelectorAll("[data-piece]"));
        if (!list.length) return;
        let i = list.indexOf(document.activeElement);
        i = i < 0 ? 0 : (i + dir + list.length) % list.length;
        list[i].focus();
    }
    function selectFocused() {
        const a = document.activeElement;
        const id = a && a.getAttribute ? a.getAttribute("data-piece") : null;
        if (id) { ui.selectedId = ui.selectedId === id ? null : id; render(); }
        else { const first = trayEl.querySelector("[data-piece]"); if (first) first.focus(); }
    }
    function placeAtCursor() {
        if (!ui.selectedId) return;
        submitAction({ type: "place", id: ui.selectedId, col: ui.cursor.c, row: ui.cursor.r });
    }
    function handleKey(e) {
        if (destroyed || !state) return;
        const t = e.target;
        if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || "")) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key;
        const hit = (code, lower) => e.code === code || k === lower || k === lower.toUpperCase();
        const isPieceBtn = !!(t && t.getAttribute && t.getAttribute("data-piece"));
        /* biarkan Enter/Space mengaktifkan tombol non-keping secara native */
        if ((k === "Enter" || k === " ") && t && t.tagName === "BUTTON" &&
            root.contains(t) && !isPieceBtn) return;

        /* Prioritas: help -> cheats -> pause/Escape -> aksi game. */
        if (hit("KeyH", "h")) { e.preventDefault(); toggleHelp(); return; }
        if (hit("KeyC", "c")) { e.preventDefault(); if (!helpOpen) toggleCheats(); return; }
        if (hit("KeyP", "p")) { e.preventDefault(); if (!helpOpen) setPaused(); return; }
        if (k === "Escape") {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            else if (ui.selectedId) { ui.selectedId = null; render(); }
            return;
        }
        if (helpOpen || cheatOpen || paused) return;
        if (hit("KeyR", "r")) { e.preventDefault(); submitAction({ type: "restart" }); return; }

        if (state.phase === "reference") {
            if (k === "Enter" || k === " " || hit("KeyS", "s")) { e.preventDefault(); submitAction({ type: "start" }); }
            else if (hit("KeyN", "n")) { e.preventDefault(); submitAction({ type: "reroll" }); }
            return;
        }
        if (state.phase === "complete") {
            if (k === "Enter" || k === " " || hit("KeyN", "n")) { e.preventDefault(); submitAction({ type: "next" }); }
            return;
        }
        if (k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown") {
            e.preventDefault();
            if (ui.selectedId) moveCursor(k);
            else trayMove(k === "ArrowLeft" || k === "ArrowUp" ? -1 : 1);
        } else if (k === "Enter" || k === " ") {
            e.preventDefault();
            if (ui.selectedId) placeAtCursor(); else selectFocused();
        } else if (hit("KeyX", "x")) { e.preventDefault(); rotateSelected(); }
        else if (hit("KeyV", "v")) { e.preventDefault(); ui.peek = !ui.peek; render(); }
    }

    /* ---------- init ---------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("contextmenu", handleContext);
    root.addEventListener("pointerover", handleHover);
    document.addEventListener("keydown", handleKey);
    tickTimer = setInterval(() => {
        if (destroyed || !state || paused || helpOpen || cheatOpen) return;
        if (state.phase === "playing") hud.time.textContent = fmt(elapsed());
    }, 500);

    state = createMatch();
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"jigsaw-puzzle"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            root.removeEventListener("contextmenu", handleContext);
            root.removeEventListener("pointerover", handleHover);
            document.removeEventListener("keydown", handleKey);
            clearInterval(tickTimer);
            clearTimeout(ui.toastTimer);
            clearTimeout(ui.shakeTimer);
            offs.forEach((f) => { try { f(); } catch (err) { } });
        },
    };
}