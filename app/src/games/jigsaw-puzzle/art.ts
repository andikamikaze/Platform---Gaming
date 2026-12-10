/*
 * Artwork for jigsaw-puzzle, ported verbatim from Gaming/jigsaw-puzzle.js.
 * Every picture is a self-contained SVG fragment on a 480x360 canvas without
 * ids or <defs>, so the same fragment can be clipped into every piece.
 */

export const ART_WIDTH = 480;
export const ART_HEIGHT = 360;

export interface Artwork {
  name: string;
  svg: string;
}

export const ARTS: readonly Artwork[] = [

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

export function artSvg(index: number): string {
  const art = ARTS[Math.max(0, Math.min(ARTS.length - 1, Math.floor(index)))] ?? ARTS[0];
  return art ? art.svg : "";
}

export function artName(index: number): string {
  const art = ARTS[Math.max(0, Math.min(ARTS.length - 1, Math.floor(index)))] ?? ARTS[0];
  return art ? art.name : "Picture";
}

/** Inline SVG document for <img> previews and Phaser textures. */
export function artDataUrl(index: number): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART_WIDTH} ${ART_HEIGHT}" ` +
    `width="${ART_WIDTH}" height="${ART_HEIGHT}">${artSvg(index)}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
