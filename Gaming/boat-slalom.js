/*
 * Boat Slalom — versi template baru (META + mount).
 * Jalankan: node tools/build-games-manifest.mjs
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- boat-slalom (.bs2) ---- */
.bs2.game-fill > .game-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:320px;aspect-ratio:auto;padding:52px 8px 8px;overflow:hidden;border-radius:12px;background:#071c2b}
.bs2.game-fill > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.bs2 [data-board] .gui-board-top{z-index:3}
.bs2 [data-board] .gui-ov{z-index:4}
.bs2 [data-svg]{display:block;width:100%;height:100%;max-width:100%;max-height:100%;border-radius:8px;touch-action:none;user-select:none;-webkit-user-select:none}
.bs2 .bs-count{position:absolute;left:50%;bottom:14%;z-index:2;transform:translateX(-50%);pointer-events:none;font:800 clamp(40px,9vw,64px)/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#fff;text-shadow:0 3px 14px rgba(0,0,0,.75)}
.bs2 .bs-big{margin-bottom:10px;text-align:center;font-size:clamp(18px,3vw,24px);font-weight:800;letter-spacing:.1em;color:var(--gui-ink)}
.bs2 .bs-big.win{color:var(--gui-green)}
.bs2 .bs-big.lose{color:var(--gui-red)}
.bs2 .bs-sub{margin:0 0 8px;text-align:center;font:600 11px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.bs2 .bs-sub:last-child{margin-bottom:0}
.bs2 .gui-pad.custom-pad{justify-content:center}
@media (max-width:640px){
  .bs2.game-fill > .game-panel[data-board]{flex:0 0 auto;aspect-ratio:460/640}
  .bs2.game-fill > .game-panel[data-board]:has(.gui-ov:not([hidden])){aspect-ratio:auto}
  .bs2 [data-svg]{width:100%;height:100%}
}
`;


export const META = {
    id: "boat-slalom",
    name: "Boat Slalom",
    category: "racing",
    catLabel: "Racing",
    desc: "Taklukkan 100 level slalom berkelok, lalu lanjut endless 101+. Penalti terkecil menang.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="25" r="4.5"/><circle cx="40" cy="25" r="4.5"/><path d="M24 6l8 24H16z"/><path d="M19 36h10"/><path d="M4 42h8M36 42h8"/></svg>',
    bg: ["#0c4a6e", "#075985"],
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"boat-slalom"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;

    /* ================= konstanta & aturan murni ================= */
    const CAMPAIGN_LEVELS = 100;
    const PROGRESS_KEY = "boatSlalomCampaign_v1";
    const OLD_PROGRESS_KEYS = ["boatSlalomBest", "boat-slalom-best", "boat_slalom_campaign"];
    const DEFAULT_GATES = 12, BUOY_R = 14, BOAT_HALF = 18, BASE_SPEED = 120;
    const MISS_PEN = 3, BUOY_PEN = 1, PATROL_PEN = 2;
    const DT = 1 / 60;                       // fixed timestep → hasil adil antar perangkat
    const VB_W = 460, VB_H = 640, BOAT_Y = 520;
    const HALFW = 130, SEG = 200, Z0 = -400; // setengah lebar sungai & segmen centerline
    const START_X = VB_W / 2, TRAIL_LEN = 300;
    const SVGNS = "http://www.w3.org/2000/svg";
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const fmt = (v) => (Math.round(v * 10) / 10).toFixed(1);

    const LEVELS = [{"id":1,"name":"Calm Cove","seed":2654435761,"gateCount":10,"gapMin":128,"gapMax":146,"patrolCount":1,"patrolAmp":55,"patrolOm":0.48,"curveAmp":30,"speedMult":1.005,"wind":0,"current":0,"driftCount":0,"targetTotal":27.6,"rival":{"name":"Rookie Rival","skill":0.555},"weather":"Calm"},{"id":2,"name":"Harbor Gate","seed":1013904226,"gateCount":10,"gapMin":128,"gapMax":146,"patrolCount":1,"patrolAmp":55,"patrolOm":0.52,"curveAmp":31,"speedMult":1.012,"wind":0,"current":0,"driftCount":0,"targetTotal":27.8,"rival":{"name":"Rookie Rival","skill":0.564},"weather":"Calm"},{"id":3,"name":"Buoy Basics","seed":3668339987,"gateCount":10,"gapMin":127,"gapMax":145,"patrolCount":1,"patrolAmp":56,"patrolOm":0.55,"curveAmp":31,"speedMult":1.019,"wind":0,"current":0,"driftCount":0,"targetTotal":27.8,"rival":{"name":"Rookie Rival","skill":0.573},"weather":"Calm"},{"id":4,"name":"Gentle Bend","seed":2027808452,"gateCount":10,"gapMin":127,"gapMax":145,"patrolCount":1,"patrolAmp":56,"patrolOm":0.59,"curveAmp":32,"speedMult":1.027,"wind":0,"current":0,"driftCount":0,"targetTotal":26.8,"rival":{"name":"Rookie Rival","skill":0.582},"weather":"Calm"},{"id":5,"name":"First Wake","seed":387276917,"gateCount":10,"gapMin":126,"gapMax":144,"patrolCount":1,"patrolAmp":56,"patrolOm":0.47,"curveAmp":32,"speedMult":1.034,"wind":0,"current":0,"driftCount":0,"targetTotal":27,"rival":{"name":"Rookie Rival","skill":0.59},"weather":"Calm"},{"id":6,"name":"Dock Run","seed":3041712678,"gateCount":10,"gapMin":126,"gapMax":144,"patrolCount":1,"patrolAmp":57,"patrolOm":0.51,"curveAmp":33,"speedMult":1.041,"wind":0,"current":0,"driftCount":0,"targetTotal":27.2,"rival":{"name":"Rookie Rival","skill":0.569},"weather":"Calm"},{"id":7,"name":"River Intro","seed":1401181143,"gateCount":10,"gapMin":126,"gapMax":144,"patrolCount":1,"patrolAmp":57,"patrolOm":0.54,"curveAmp":33,"speedMult":1.013,"wind":0,"current":0,"driftCount":0,"targetTotal":27.9,"rival":{"name":"Rookie Rival","skill":0.578},"weather":"Calm"},{"id":8,"name":"Easy Slalom","seed":4055616904,"gateCount":10,"gapMin":125,"gapMax":143,"patrolCount":2,"patrolAmp":57,"patrolOm":0.58,"curveAmp":34,"speedMult":1.021,"wind":0,"current":0,"driftCount":0,"targetTotal":26.9,"rival":{"name":"Rookie Rival","skill":0.587},"weather":"Calm"},{"id":9,"name":"Morning Tide","seed":2415085369,"gateCount":10,"gapMin":125,"gapMax":143,"patrolCount":2,"patrolAmp":57,"patrolOm":0.61,"curveAmp":34,"speedMult":1.028,"wind":0,"current":0,"driftCount":0,"targetTotal":27.1,"rival":{"name":"Rookie Rival","skill":0.596},"weather":"Calm"},{"id":10,"name":"Wide Gate","seed":774553834,"gateCount":10,"gapMin":125,"gapMax":143,"patrolCount":2,"patrolAmp":58,"patrolOm":0.5,"curveAmp":35,"speedMult":1.035,"wind":0,"current":0,"driftCount":0,"targetTotal":27.3,"rival":{"name":"Rookie Rival","skill":0.605},"weather":"Calm"},{"id":11,"name":"Creek Turn","seed":3428989595,"gateCount":10,"gapMin":124,"gapMax":142,"patrolCount":2,"patrolAmp":58,"patrolOm":0.54,"curveAmp":36,"speedMult":1.042,"wind":0,"current":0,"driftCount":0,"targetTotal":27.3,"rival":{"name":"Rookie Rival","skill":0.613},"weather":"Calm"},{"id":12,"name":"Canal Pass","seed":1788458060,"gateCount":10,"gapMin":124,"gapMax":142,"patrolCount":2,"patrolAmp":58,"patrolOm":0.57,"curveAmp":36,"speedMult":1.049,"wind":0,"current":0,"driftCount":0,"targetTotal":26.3,"rival":{"name":"Rookie Rival","skill":0.592},"weather":"Calm"},{"id":13,"name":"Shore Drift","seed":147926525,"gateCount":10,"gapMin":123,"gapMax":141,"patrolCount":2,"patrolAmp":59,"patrolOm":0.61,"curveAmp":37,"speedMult":1.057,"wind":0,"current":0,"driftCount":0,"targetTotal":26.5,"rival":{"name":"Rookie Rival","skill":0.601},"weather":"Calm"},{"id":14,"name":"Blue Bend","seed":2802362286,"gateCount":10,"gapMin":123,"gapMax":141,"patrolCount":2,"patrolAmp":59,"patrolOm":0.64,"curveAmp":37,"speedMult":1.029,"wind":0,"current":0,"driftCount":0,"targetTotal":27.3,"rival":{"name":"Rookie Rival","skill":0.61},"weather":"Calm"},{"id":15,"name":"Simple Wake","seed":1161830751,"gateCount":10,"gapMin":123,"gapMax":141,"patrolCount":2,"patrolAmp":59,"patrolOm":0.53,"curveAmp":38,"speedMult":1.036,"wind":0,"current":0,"driftCount":0,"targetTotal":27.4,"rival":{"name":"Rookie Rival","skill":0.619},"weather":"Calm"},{"id":16,"name":"Gate Line","seed":3816266512,"gateCount":10,"gapMin":122,"gapMax":140,"patrolCount":2,"patrolAmp":60,"patrolOm":0.56,"curveAmp":38,"speedMult":1.043,"wind":0,"current":0,"driftCount":0,"targetTotal":26.4,"rival":{"name":"Rookie Rival","skill":0.628},"weather":"Calm"},{"id":17,"name":"Quiet River","seed":2175734977,"gateCount":10,"gapMin":122,"gapMax":140,"patrolCount":3,"patrolAmp":60,"patrolOm":0.6,"curveAmp":39,"speedMult":1.051,"wind":0,"current":0,"driftCount":0,"targetTotal":26.6,"rival":{"name":"Rookie Rival","skill":0.636},"weather":"Calm"},{"id":18,"name":"Bay Entry","seed":535203442,"gateCount":10,"gapMin":121,"gapMax":139,"patrolCount":3,"patrolAmp":60,"patrolOm":0.63,"curveAmp":39,"speedMult":1.058,"wind":0,"current":0,"driftCount":0,"targetTotal":26.8,"rival":{"name":"Rookie Rival","skill":0.615},"weather":"Calm"},{"id":19,"name":"Soft Current","seed":3189639203,"gateCount":10,"gapMin":121,"gapMax":139,"patrolCount":3,"patrolAmp":60,"patrolOm":0.67,"curveAmp":40,"speedMult":1.065,"wind":0,"current":0,"driftCount":0,"targetTotal":26.9,"rival":{"name":"Rookie Rival","skill":0.624},"weather":"Calm"},{"id":20,"name":"Training Run","seed":1549107668,"gateCount":10,"gapMin":121,"gapMax":139,"patrolCount":3,"patrolAmp":61,"patrolOm":0.56,"curveAmp":41,"speedMult":1.072,"wind":0,"current":0,"driftCount":0,"targetTotal":25.9,"rival":{"name":"Rookie Rival","skill":0.633},"weather":"Calm"},{"id":21,"name":"River Push","seed":4203543429,"gateCount":11,"gapMin":120,"gapMax":138,"patrolCount":3,"patrolAmp":61,"patrolOm":0.59,"curveAmp":41,"speedMult":1.044,"wind":0,"current":0,"driftCount":0,"targetTotal":28.5,"rival":{"name":"Rookie Rival","skill":0.642},"weather":"Calm"},{"id":22,"name":"Twin Buoys","seed":2563011894,"gateCount":11,"gapMin":120,"gapMax":138,"patrolCount":3,"patrolAmp":61,"patrolOm":0.63,"curveAmp":42,"speedMult":1.052,"wind":0,"current":0,"driftCount":0,"targetTotal":28.7,"rival":{"name":"Rookie Rival","skill":0.651},"weather":"Calm"},{"id":23,"name":"Choppy Start","seed":922480359,"gateCount":11,"gapMin":120,"gapMax":138,"patrolCount":3,"patrolAmp":62,"patrolOm":0.66,"curveAmp":42,"speedMult":1.059,"wind":0,"current":0,"driftCount":0,"targetTotal":28.7,"rival":{"name":"Rookie Rival","skill":0.659},"weather":"Calm"},{"id":24,"name":"Narrowing","seed":3576916120,"gateCount":11,"gapMin":119,"gapMax":137,"patrolCount":4,"patrolAmp":62,"patrolOm":0.7,"curveAmp":43,"speedMult":1.066,"wind":0,"current":0,"driftCount":0,"targetTotal":27.7,"rival":{"name":"Rookie Rival","skill":0.638},"weather":"Calm"},{"id":25,"name":"Cross Wake","seed":1936384585,"gateCount":11,"gapMin":119,"gapMax":137,"patrolCount":4,"patrolAmp":62,"patrolOm":0.58,"curveAmp":43,"speedMult":1.073,"wind":0,"current":0,"driftCount":0,"targetTotal":27.9,"rival":{"name":"Rookie Rival","skill":0.647},"weather":"Calm"},{"id":26,"name":"Swift Bend","seed":295853050,"gateCount":11,"gapMin":118,"gapMax":136,"patrolCount":4,"patrolAmp":63,"patrolOm":0.62,"curveAmp":44,"speedMult":1.081,"wind":0.7,"current":0,"driftCount":0,"targetTotal":28.1,"rival":{"name":"Rookie Rival","skill":0.656},"weather":"Breezy"},{"id":27,"name":"Patrol Watch","seed":2950288811,"gateCount":11,"gapMin":118,"gapMax":136,"patrolCount":4,"patrolAmp":63,"patrolOm":0.65,"curveAmp":44,"speedMult":1.088,"wind":-0.8,"current":0,"driftCount":0,"targetTotal":28.2,"rival":{"name":"Rookie Rival","skill":0.665},"weather":"Breezy"},{"id":28,"name":"Gate Sprint","seed":1309757276,"gateCount":11,"gapMin":118,"gapMax":136,"patrolCount":4,"patrolAmp":63,"patrolOm":0.69,"curveAmp":45,"speedMult":1.06,"wind":-0.6,"current":0,"driftCount":0,"targetTotal":27.8,"rival":{"name":"Rookie Rival","skill":0.674},"weather":"Breezy"},{"id":29,"name":"Wind Nudge","seed":3964193037,"gateCount":11,"gapMin":117,"gapMax":135,"patrolCount":4,"patrolAmp":63,"patrolOm":0.73,"curveAmp":46,"speedMult":1.067,"wind":-0.4,"current":0,"driftCount":0,"targetTotal":28,"rival":{"name":"Rookie Rival","skill":0.682},"weather":"Breezy"},{"id":30,"name":"Current Rise","seed":2323661502,"gateCount":11,"gapMin":117,"gapMax":135,"patrolCount":4,"patrolAmp":64,"patrolOm":0.61,"curveAmp":46,"speedMult":1.074,"wind":-0.2,"current":0,"driftCount":0,"targetTotal":28.2,"rival":{"name":"Rookie Rival","skill":0.661},"weather":"Breezy"},{"id":31,"name":"Rocky Pass","seed":683129967,"gateCount":11,"gapMin":116,"gapMax":130,"patrolCount":4,"patrolAmp":64,"patrolOm":0.65,"curveAmp":47,"speedMult":1.082,"wind":0,"current":0,"driftCount":0,"targetTotal":28.2,"rival":{"name":"Rookie Rival","skill":0.67},"weather":"Calm"},{"id":32,"name":"Wave Break","seed":3337565728,"gateCount":11,"gapMin":116,"gapMax":130,"patrolCount":4,"patrolAmp":64,"patrolOm":0.68,"curveAmp":47,"speedMult":1.089,"wind":0.2,"current":0,"driftCount":0,"targetTotal":27.2,"rival":{"name":"Rookie Rival","skill":0.679},"weather":"Breezy"},{"id":33,"name":"Tight Line","seed":1697034193,"gateCount":11,"gapMin":116,"gapMax":130,"patrolCount":4,"patrolAmp":65,"patrolOm":0.72,"curveAmp":48,"speedMult":1.096,"wind":0.5,"current":0,"driftCount":0,"targetTotal":27.4,"rival":{"name":"Rookie Rival","skill":0.688},"weather":"Breezy"},{"id":34,"name":"Harbor Rush","seed":56502658,"gateCount":11,"gapMin":115,"gapMax":129,"patrolCount":4,"patrolAmp":65,"patrolOm":0.75,"curveAmp":48,"speedMult":1.103,"wind":0.7,"current":0,"driftCount":0,"targetTotal":27.6,"rival":{"name":"Pro Rival","skill":0.697},"weather":"Breezy"},{"id":35,"name":"Ferry Lane","seed":2710938419,"gateCount":11,"gapMin":115,"gapMax":129,"patrolCount":4,"patrolAmp":65,"patrolOm":0.64,"curveAmp":49,"speedMult":1.076,"wind":1,"current":0,"driftCount":0,"targetTotal":28.3,"rival":{"name":"Pro Rival","skill":0.706},"weather":"Breezy"},{"id":36,"name":"Reed Run","seed":1070406884,"gateCount":11,"gapMin":115,"gapMax":129,"patrolCount":4,"patrolAmp":66,"patrolOm":0.67,"curveAmp":49,"speedMult":1.083,"wind":-1,"current":-0.1,"driftCount":0,"targetTotal":27.3,"rival":{"name":"Pro Rival","skill":0.684},"weather":"Breezy"},{"id":37,"name":"Bridge Gap","seed":3724842645,"gateCount":11,"gapMin":114,"gapMax":128,"patrolCount":4,"patrolAmp":66,"patrolOm":0.71,"curveAmp":50,"speedMult":1.09,"wind":-0.8,"current":0,"driftCount":0,"targetTotal":27.5,"rival":{"name":"Pro Rival","skill":0.693},"weather":"Breezy"},{"id":38,"name":"Foam Trail","seed":2084311110,"gateCount":11,"gapMin":114,"gapMax":128,"patrolCount":4,"patrolAmp":66,"patrolOm":0.75,"curveAmp":51,"speedMult":1.097,"wind":-0.5,"current":0,"driftCount":0,"targetTotal":27.7,"rival":{"name":"Pro Rival","skill":0.702},"weather":"Breezy"},{"id":39,"name":"Side Current","seed":443779575,"gateCount":11,"gapMin":113,"gapMax":127,"patrolCount":4,"patrolAmp":67,"patrolOm":0.78,"curveAmp":51,"speedMult":1.104,"wind":-0.3,"current":0,"driftCount":0,"targetTotal":27.8,"rival":{"name":"Pro Rival","skill":0.711},"weather":"Breezy"},{"id":40,"name":"Marker Dash","seed":3098215336,"gateCount":11,"gapMin":113,"gapMax":127,"patrolCount":5,"patrolAmp":67,"patrolOm":0.67,"curveAmp":52,"speedMult":1.112,"wind":0,"current":0.1,"driftCount":0,"targetTotal":26.8,"rival":{"name":"Pro Rival","skill":0.72},"weather":"Current"},{"id":41,"name":"Rapid Intro","seed":1457683801,"gateCount":11,"gapMin":113,"gapMax":127,"patrolCount":5,"patrolAmp":67,"patrolOm":0.7,"curveAmp":52,"speedMult":1.119,"wind":0.3,"current":0.1,"driftCount":0,"targetTotal":26.9,"rival":{"name":"Pro Rival","skill":0.729},"weather":"Breezy"},{"id":42,"name":"White Wake","seed":4112119562,"gateCount":11,"gapMin":112,"gapMax":126,"patrolCount":5,"patrolAmp":67,"patrolOm":0.74,"curveAmp":53,"speedMult":1.091,"wind":0.6,"current":0.2,"driftCount":0,"targetTotal":27.7,"rival":{"name":"Pro Rival","skill":0.707},"weather":"Breezy"},{"id":43,"name":"Tight Slalom","seed":2471588027,"gateCount":11,"gapMin":112,"gapMax":126,"patrolCount":5,"patrolAmp":68,"patrolOm":0.77,"curveAmp":53,"speedMult":1.098,"wind":0.9,"current":0.3,"driftCount":0,"targetTotal":27.8,"rival":{"name":"Pro Rival","skill":0.716},"weather":"Breezy"},{"id":44,"name":"Windy Reach","seed":831056492,"gateCount":11,"gapMin":111,"gapMax":125,"patrolCount":5,"patrolAmp":68,"patrolOm":0.81,"curveAmp":54,"speedMult":1.106,"wind":1.3,"current":-0.3,"driftCount":0,"targetTotal":26.8,"rival":{"name":"Pro Rival","skill":0.725},"weather":"Breezy"},{"id":45,"name":"Patrol Alley","seed":3485492253,"gateCount":11,"gapMin":111,"gapMax":125,"patrolCount":5,"patrolAmp":68,"patrolOm":0.69,"curveAmp":54,"speedMult":1.113,"wind":-1.3,"current":-0.2,"driftCount":0,"targetTotal":27,"rival":{"name":"Pro Rival","skill":0.734},"weather":"Breezy"},{"id":46,"name":"Current Cut","seed":1844960718,"gateCount":12,"gapMin":111,"gapMax":125,"patrolCount":5,"patrolAmp":69,"patrolOm":0.73,"curveAmp":55,"speedMult":1.12,"wind":-1,"current":-0.2,"driftCount":0,"targetTotal":28.9,"rival":{"name":"Pro Rival","skill":0.743},"weather":"Breezy"},{"id":47,"name":"Buoy Maze","seed":204429183,"gateCount":12,"gapMin":110,"gapMax":124,"patrolCount":5,"patrolAmp":69,"patrolOm":0.77,"curveAmp":56,"speedMult":1.127,"wind":-0.7,"current":-0.1,"driftCount":0,"targetTotal":29,"rival":{"name":"Pro Rival","skill":0.752},"weather":"Breezy"},{"id":48,"name":"Storm Prep","seed":2858864944,"gateCount":12,"gapMin":110,"gapMax":124,"patrolCount":5,"patrolAmp":69,"patrolOm":0.8,"curveAmp":56,"speedMult":1.134,"wind":-0.3,"current":-0.1,"driftCount":0,"targetTotal":28,"rival":{"name":"Pro Rival","skill":0.73},"weather":"Breezy"},{"id":49,"name":"River Sprint","seed":1218333409,"gateCount":12,"gapMin":110,"gapMax":124,"patrolCount":5,"patrolAmp":70,"patrolOm":0.84,"curveAmp":57,"speedMult":1.107,"wind":0,"current":0,"driftCount":0,"targetTotal":28.8,"rival":{"name":"Pro Rival","skill":0.739},"weather":"Calm"},{"id":50,"name":"Midway Trial","seed":3872769170,"gateCount":12,"gapMin":109,"gapMax":123,"patrolCount":6,"patrolAmp":70,"patrolOm":0.72,"curveAmp":57,"speedMult":1.114,"wind":0.4,"current":0.1,"driftCount":0,"targetTotal":29,"rival":{"name":"Pro Rival","skill":0.748},"weather":"Breezy"},{"id":51,"name":"Rough Water","seed":2232237635,"gateCount":12,"gapMin":109,"gapMax":123,"patrolCount":6,"patrolAmp":70,"patrolOm":0.76,"curveAmp":58,"speedMult":1.121,"wind":0.7,"current":0.1,"driftCount":1,"targetTotal":29.1,"rival":{"name":"Pro Rival","skill":0.757},"weather":"Breezy"},{"id":52,"name":"Crosswind","seed":591706100,"gateCount":12,"gapMin":108,"gapMax":122,"patrolCount":6,"patrolAmp":70,"patrolOm":0.79,"curveAmp":58,"speedMult":1.128,"wind":1.1,"current":0.2,"driftCount":2,"targetTotal":28.1,"rival":{"name":"Pro Rival","skill":0.766},"weather":"Breezy"},{"id":53,"name":"Patrol Gauntlet","seed":3246141861,"gateCount":12,"gapMin":108,"gapMax":122,"patrolCount":6,"patrolAmp":71,"patrolOm":0.83,"curveAmp":59,"speedMult":1.136,"wind":1.5,"current":0.3,"driftCount":3,"targetTotal":28.2,"rival":{"name":"Pro Rival","skill":0.775},"weather":"Breezy"},{"id":54,"name":"Narrow Wake","seed":1605610326,"gateCount":12,"gapMin":108,"gapMax":122,"patrolCount":6,"patrolAmp":71,"patrolOm":0.86,"curveAmp":59,"speedMult":1.143,"wind":-1.5,"current":0.3,"driftCount":1,"targetTotal":28.4,"rival":{"name":"Pro Rival","skill":0.753},"weather":"Breezy"},{"id":55,"name":"Surge Channel","seed":4260046087,"gateCount":12,"gapMin":107,"gapMax":121,"patrolCount":6,"patrolAmp":71,"patrolOm":0.75,"curveAmp":60,"speedMult":1.15,"wind":-1.2,"current":-0.3,"driftCount":2,"targetTotal":28.5,"rival":{"name":"Pro Rival","skill":0.762},"weather":"Breezy"},{"id":56,"name":"Rock Garden","seed":2619514552,"gateCount":12,"gapMin":107,"gapMax":121,"patrolCount":6,"patrolAmp":72,"patrolOm":0.79,"curveAmp":61,"speedMult":1.122,"wind":-0.8,"current":-0.3,"driftCount":3,"targetTotal":28.1,"rival":{"name":"Pro Rival","skill":0.771},"weather":"Breezy"},{"id":57,"name":"Fast Current","seed":978983017,"gateCount":12,"gapMin":107,"gapMax":121,"patrolCount":6,"patrolAmp":72,"patrolOm":0.82,"curveAmp":61,"speedMult":1.129,"wind":-0.4,"current":-0.2,"driftCount":1,"targetTotal":28.3,"rival":{"name":"Pro Rival","skill":0.78},"weather":"Breezy"},{"id":58,"name":"Buoy Trap","seed":3633418778,"gateCount":12,"gapMin":106,"gapMax":120,"patrolCount":6,"patrolAmp":72,"patrolOm":0.86,"curveAmp":62,"speedMult":1.137,"wind":0,"current":-0.1,"driftCount":2,"targetTotal":28.5,"rival":{"name":"Pro Rival","skill":0.789},"weather":"Current"},{"id":59,"name":"Storm Bend","seed":1992887243,"gateCount":12,"gapMin":106,"gapMax":120,"patrolCount":6,"patrolAmp":73,"patrolOm":0.89,"curveAmp":62,"speedMult":1.144,"wind":0.4,"current":-0.1,"driftCount":3,"targetTotal":28.6,"rival":{"name":"Pro Rival","skill":0.798},"weather":"Breezy"},{"id":60,"name":"Breakwater","seed":352355708,"gateCount":12,"gapMin":105,"gapMax":119,"patrolCount":7,"patrolAmp":73,"patrolOm":0.78,"curveAmp":63,"speedMult":1.151,"wind":0.9,"current":0,"driftCount":1,"targetTotal":27.6,"rival":{"name":"Pro Rival","skill":0.776},"weather":"Breezy"},{"id":61,"name":"Whirl Edge","seed":3006791469,"gateCount":12,"gapMin":105,"gapMax":115,"patrolCount":7,"patrolAmp":73,"patrolOm":0.81,"curveAmp":63,"speedMult":1.158,"wind":1.3,"current":0.1,"driftCount":2,"targetTotal":27.8,"rival":{"name":"Pro Rival","skill":0.785},"weather":"Breezy"},{"id":62,"name":"Hard Pass","seed":1366259934,"gateCount":12,"gapMin":105,"gapMax":115,"patrolCount":7,"patrolAmp":73,"patrolOm":0.85,"curveAmp":64,"speedMult":1.166,"wind":1.8,"current":0.1,"driftCount":3,"targetTotal":27.9,"rival":{"name":"Pro Rival","skill":0.794},"weather":"Breezy"},{"id":63,"name":"Gale Gate","seed":4020695695,"gateCount":12,"gapMin":104,"gapMax":114,"patrolCount":7,"patrolAmp":74,"patrolOm":0.88,"curveAmp":64,"speedMult":1.138,"wind":-1.8,"current":0.2,"driftCount":1,"targetTotal":28.7,"rival":{"name":"Pro Rival","skill":0.803},"weather":"Breezy"},{"id":64,"name":"Rapid Fire","seed":2380164160,"gateCount":12,"gapMin":104,"gapMax":114,"patrolCount":7,"patrolAmp":74,"patrolOm":0.92,"curveAmp":65,"speedMult":1.145,"wind":-1.4,"current":0.3,"driftCount":2,"targetTotal":27.6,"rival":{"name":"Pro Rival","skill":0.812},"weather":"Breezy"},{"id":65,"name":"Tide Race","seed":739632625,"gateCount":12,"gapMin":103,"gapMax":113,"patrolCount":7,"patrolAmp":74,"patrolOm":0.81,"curveAmp":66,"speedMult":1.152,"wind":-0.9,"current":0.4,"driftCount":3,"targetTotal":27.8,"rival":{"name":"Pro Rival","skill":0.821},"weather":"Breezy"},{"id":66,"name":"Ferry Cross","seed":3394068386,"gateCount":12,"gapMin":103,"gapMax":113,"patrolCount":7,"patrolAmp":75,"patrolOm":0.84,"curveAmp":66,"speedMult":1.159,"wind":-0.5,"current":-0.4,"driftCount":1,"targetTotal":28,"rival":{"name":"Pro Rival","skill":0.799},"weather":"Breezy"},{"id":67,"name":"Chicane","seed":1753536851,"gateCount":12,"gapMin":103,"gapMax":113,"patrolCount":7,"patrolAmp":75,"patrolOm":0.88,"curveAmp":67,"speedMult":1.167,"wind":0,"current":-0.3,"driftCount":2,"targetTotal":28.1,"rival":{"name":"Ace Rival","skill":0.808},"weather":"Current"},{"id":68,"name":"Whitewater","seed":113005316,"gateCount":12,"gapMin":102,"gapMax":112,"patrolCount":7,"patrolAmp":75,"patrolOm":0.91,"curveAmp":67,"speedMult":1.174,"wind":0.5,"current":-0.2,"driftCount":3,"targetTotal":27.1,"rival":{"name":"Ace Rival","skill":0.817},"weather":"Breezy"},{"id":69,"name":"Tempest Run","seed":2767441077,"gateCount":12,"gapMin":102,"gapMax":112,"patrolCount":7,"patrolAmp":76,"patrolOm":0.95,"curveAmp":68,"speedMult":1.181,"wind":1,"current":-0.2,"driftCount":1,"targetTotal":27.3,"rival":{"name":"Ace Rival","skill":0.826},"weather":"Breezy"},{"id":70,"name":"Iron Slalom","seed":1126909542,"gateCount":12,"gapMin":102,"gapMax":112,"patrolCount":7,"patrolAmp":76,"patrolOm":0.83,"curveAmp":68,"speedMult":1.153,"wind":1.5,"current":-0.1,"driftCount":2,"targetTotal":28.1,"rival":{"name":"Ace Rival","skill":0.835},"weather":"Breezy"},{"id":71,"name":"Expert Bend","seed":3781345303,"gateCount":12,"gapMin":101,"gapMax":111,"patrolCount":7,"patrolAmp":76,"patrolOm":0.87,"curveAmp":69,"speedMult":1.161,"wind":2,"current":0,"driftCount":3,"targetTotal":28.2,"rival":{"name":"Ace Rival","skill":0.844},"weather":"Breezy"},{"id":72,"name":"Gale Force","seed":2140813768,"gateCount":12,"gapMin":101,"gapMax":111,"patrolCount":7,"patrolAmp":77,"patrolOm":0.9,"curveAmp":69,"speedMult":1.168,"wind":-2.1,"current":0.1,"driftCount":1,"targetTotal":27.2,"rival":{"name":"Ace Rival","skill":0.823},"weather":"Breezy"},{"id":73,"name":"Patrol Storm","seed":500282233,"gateCount":12,"gapMin":100,"gapMax":110,"patrolCount":7,"patrolAmp":77,"patrolOm":0.94,"curveAmp":70,"speedMult":1.175,"wind":-1.6,"current":0.2,"driftCount":2,"targetTotal":27.4,"rival":{"name":"Ace Rival","skill":0.831},"weather":"Breezy"},{"id":74,"name":"Narrow Surge","seed":3154717994,"gateCount":12,"gapMin":100,"gapMax":110,"patrolCount":7,"patrolAmp":77,"patrolOm":0.98,"curveAmp":71,"speedMult":1.182,"wind":-1.1,"current":0.3,"driftCount":3,"targetTotal":27.6,"rival":{"name":"Ace Rival","skill":0.84},"weather":"Breezy"},{"id":75,"name":"Rapid Gauntlet","seed":1514186459,"gateCount":12,"gapMin":100,"gapMax":110,"patrolCount":8,"patrolAmp":77,"patrolOm":0.86,"curveAmp":71,"speedMult":1.189,"wind":-0.5,"current":0.4,"driftCount":1,"targetTotal":27.7,"rival":{"name":"Ace Rival","skill":0.849},"weather":"Breezy"},{"id":76,"name":"Cyclone Gate","seed":4168622220,"gateCount":13,"gapMin":99,"gapMax":109,"patrolCount":8,"patrolAmp":78,"patrolOm":0.9,"curveAmp":72,"speedMult":1.197,"wind":0,"current":0.5,"driftCount":2,"targetTotal":28.3,"rival":{"name":"Ace Rival","skill":0.858},"weather":"Current"},{"id":77,"name":"Wild Current","seed":2528090685,"gateCount":13,"gapMin":99,"gapMax":109,"patrolCount":8,"patrolAmp":78,"patrolOm":0.93,"curveAmp":72,"speedMult":1.169,"wind":0.6,"current":-0.5,"driftCount":3,"targetTotal":29.1,"rival":{"name":"Ace Rival","skill":0.867},"weather":"Breezy"},{"id":78,"name":"Buoy Hell","seed":887559150,"gateCount":13,"gapMin":98,"gapMax":108,"patrolCount":8,"patrolAmp":78,"patrolOm":0.97,"curveAmp":73,"speedMult":1.176,"wind":1.1,"current":-0.4,"driftCount":1,"targetTotal":29.3,"rival":{"name":"Ace Rival","skill":0.846},"weather":"Breezy"},{"id":79,"name":"Storm Sprint","seed":3541994911,"gateCount":13,"gapMin":98,"gapMax":108,"patrolCount":8,"patrolAmp":79,"patrolOm":1,"curveAmp":73,"speedMult":1.183,"wind":1.7,"current":-0.3,"driftCount":2,"targetTotal":29.3,"rival":{"name":"Ace Rival","skill":0.854},"weather":"Breezy"},{"id":80,"name":"Breaker Run","seed":1901463376,"gateCount":13,"gapMin":98,"gapMax":108,"patrolCount":8,"patrolAmp":79,"patrolOm":0.89,"curveAmp":74,"speedMult":1.191,"wind":2.3,"current":-0.2,"driftCount":3,"targetTotal":28.3,"rival":{"name":"Ace Rival","skill":0.863},"weather":"Breezy"},{"id":81,"name":"Vortex Pass","seed":260931841,"gateCount":13,"gapMin":97,"gapMax":107,"patrolCount":8,"patrolAmp":79,"patrolOm":0.92,"curveAmp":74,"speedMult":1.198,"wind":-2.3,"current":-0.1,"driftCount":3,"targetTotal":28.5,"rival":{"name":"Ace Rival","skill":0.872},"weather":"Breezy"},{"id":82,"name":"Raging Tide","seed":2915367602,"gateCount":13,"gapMin":97,"gapMax":107,"patrolCount":8,"patrolAmp":80,"patrolOm":0.96,"curveAmp":75,"speedMult":1.205,"wind":-1.8,"current":0,"driftCount":4,"targetTotal":28.7,"rival":{"name":"Ace Rival","skill":0.881},"weather":"Breezy"},{"id":83,"name":"Cliff Wake","seed":1274836067,"gateCount":13,"gapMin":97,"gapMax":107,"patrolCount":8,"patrolAmp":80,"patrolOm":1,"curveAmp":76,"speedMult":1.212,"wind":-1.2,"current":0.1,"driftCount":5,"targetTotal":28.8,"rival":{"name":"Ace Rival","skill":0.89},"weather":"Breezy"},{"id":84,"name":"Thunder Slalom","seed":3929271828,"gateCount":13,"gapMin":96,"gapMax":106,"patrolCount":8,"patrolAmp":80,"patrolOm":1.03,"curveAmp":76,"speedMult":1.184,"wind":-0.6,"current":0.2,"driftCount":2,"targetTotal":28.4,"rival":{"name":"Ace Rival","skill":0.869},"weather":"Breezy"},{"id":85,"name":"Elite Gate","seed":2288740293,"gateCount":13,"gapMin":96,"gapMax":106,"patrolCount":8,"patrolAmp":80,"patrolOm":0.92,"curveAmp":77,"speedMult":1.192,"wind":0,"current":0.3,"driftCount":3,"targetTotal":28.6,"rival":{"name":"Ace Rival","skill":0.877},"weather":"Current"},{"id":86,"name":"Hurricane Bend","seed":648208758,"gateCount":13,"gapMin":95,"gapMax":105,"patrolCount":8,"patrolAmp":81,"patrolOm":0.95,"curveAmp":77,"speedMult":1.199,"wind":0.6,"current":0.4,"driftCount":4,"targetTotal":28.8,"rival":{"name":"Ace Rival","skill":0.886},"weather":"Breezy"},{"id":87,"name":"Maelstrom","seed":3302644519,"gateCount":13,"gapMin":95,"gapMax":105,"patrolCount":8,"patrolAmp":81,"patrolOm":0.99,"curveAmp":78,"speedMult":1.206,"wind":1.3,"current":0.5,"driftCount":5,"targetTotal":28.9,"rival":{"name":"Ace Rival","skill":0.895},"weather":"Breezy"},{"id":88,"name":"Final Current","seed":1662112984,"gateCount":13,"gapMin":95,"gapMax":105,"patrolCount":8,"patrolAmp":81,"patrolOm":1.02,"curveAmp":78,"speedMult":1.213,"wind":1.9,"current":-0.5,"driftCount":2,"targetTotal":27.9,"rival":{"name":"Ace Rival","skill":0.904},"weather":"Breezy"},{"id":89,"name":"Apex Run","seed":21581449,"gateCount":13,"gapMin":94,"gapMax":104,"patrolCount":8,"patrolAmp":82,"patrolOm":1.06,"curveAmp":79,"speedMult":1.221,"wind":2.6,"current":-0.4,"driftCount":3,"targetTotal":28,"rival":{"name":"Ace Rival","skill":0.913},"weather":"Breezy"},{"id":90,"name":"Master Slalom","seed":2676017210,"gateCount":13,"gapMin":94,"gapMax":104,"patrolCount":9,"patrolAmp":82,"patrolOm":0.94,"curveAmp":79,"speedMult":1.228,"wind":-2.6,"current":-0.3,"driftCount":4,"targetTotal":28.2,"rival":{"name":"Ace Rival","skill":0.892},"weather":"Breezy"},{"id":91,"name":"Legend Cove","seed":1035485675,"gateCount":13,"gapMin":93,"gapMax":103,"patrolCount":9,"patrolAmp":82,"patrolOm":0.98,"curveAmp":80,"speedMult":1.2,"wind":-2,"current":-0.2,"driftCount":5,"targetTotal":28.9,"rival":{"name":"Legend Rival","skill":0.9},"weather":"Breezy"},{"id":92,"name":"Legend Bend","seed":3689921436,"gateCount":13,"gapMin":93,"gapMax":103,"patrolCount":9,"patrolAmp":83,"patrolOm":1.02,"curveAmp":81,"speedMult":1.207,"wind":-1.3,"current":-0.1,"driftCount":2,"targetTotal":27.9,"rival":{"name":"Legend Rival","skill":0.909},"weather":"Breezy"},{"id":93,"name":"Legend Wake","seed":2049389901,"gateCount":13,"gapMin":93,"gapMax":103,"patrolCount":9,"patrolAmp":83,"patrolOm":1.05,"curveAmp":81,"speedMult":1.214,"wind":-0.7,"current":0,"driftCount":3,"targetTotal":28.1,"rival":{"name":"Legend Rival","skill":0.918},"weather":"Breezy"},{"id":94,"name":"Legend Patrol","seed":408858366,"gateCount":13,"gapMin":92,"gapMax":102,"patrolCount":9,"patrolAmp":83,"patrolOm":1.09,"curveAmp":82,"speedMult":1.222,"wind":0,"current":0.1,"driftCount":4,"targetTotal":28.3,"rival":{"name":"Legend Rival","skill":0.927},"weather":"Current"},{"id":95,"name":"Legend Wind","seed":3063294127,"gateCount":13,"gapMin":92,"gapMax":102,"patrolCount":9,"patrolAmp":83,"patrolOm":0.97,"curveAmp":82,"speedMult":1.229,"wind":0.7,"current":0.2,"driftCount":5,"targetTotal":28.4,"rival":{"name":"Legend Rival","skill":0.936},"weather":"Breezy"},{"id":96,"name":"Legend Current","seed":1422762592,"gateCount":13,"gapMin":92,"gapMax":102,"patrolCount":9,"patrolAmp":84,"patrolOm":1.01,"curveAmp":83,"speedMult":1.236,"wind":1.4,"current":0.3,"driftCount":2,"targetTotal":27.4,"rival":{"name":"Legend Rival","skill":0.915},"weather":"Breezy"},{"id":97,"name":"Legend Gate","seed":4077198353,"gateCount":13,"gapMin":91,"gapMax":101,"patrolCount":9,"patrolAmp":84,"patrolOm":1.04,"curveAmp":83,"speedMult":1.243,"wind":2.1,"current":0.5,"driftCount":3,"targetTotal":27.6,"rival":{"name":"Legend Rival","skill":0.923},"weather":"Breezy"},{"id":98,"name":"Legend Storm","seed":2436666818,"gateCount":13,"gapMin":91,"gapMax":101,"patrolCount":9,"patrolAmp":84,"patrolOm":1.08,"curveAmp":84,"speedMult":1.216,"wind":2.8,"current":0.6,"driftCount":4,"targetTotal":28.4,"rival":{"name":"Legend Rival","skill":0.932},"weather":"Breezy"},{"id":99,"name":"Legend Surge","seed":796135283,"gateCount":13,"gapMin":90,"gapMax":100,"patrolCount":9,"patrolAmp":85,"patrolOm":1.11,"curveAmp":84,"speedMult":1.223,"wind":-2.9,"current":-0.6,"driftCount":5,"targetTotal":28.5,"rival":{"name":"Legend Rival","skill":0.941},"weather":"Breezy"},{"id":100,"name":"Legend Master","seed":3450571044,"gateCount":13,"gapMin":90,"gapMax":100,"patrolCount":9,"patrolAmp":85,"patrolOm":1,"curveAmp":85,"speedMult":1.23,"wind":-2.2,"current":-0.5,"driftCount":2,"targetTotal":27.5,"rival":{"name":"Legend Rival","skill":0.95},"weather":"Breezy"}];

    function clearOldProgress() {
        try { for (const k of OLD_PROGRESS_KEYS) localStorage.removeItem(k); } catch (_) {}
    }
    function loadProgress() {
        try {
            const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
            if (raw && raw.schemaVersion === 1) {
                return {
                    schemaVersion: 1,
                    unlocked: clamp((raw.unlocked | 0) || 1, 1, CAMPAIGN_LEVELS + 9999),
                    bestLevel: clamp(raw.bestLevel | 0, 0, 99999),
                    bestTotals: (raw.bestTotals && typeof raw.bestTotals === "object") ? raw.bestTotals : {},
                };
            }
        } catch (_) {}
        return { schemaVersion: 1, unlocked: 1, bestLevel: 0, bestTotals: {} };
    }
    function saveProgress(p) {
        try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({
            schemaVersion: 1,
            unlocked: clamp((p.unlocked | 0) || 1, 1, CAMPAIGN_LEVELS + 9999),
            bestLevel: clamp(p.bestLevel | 0, 0, 99999),
            bestTotals: p.bestTotals && typeof p.bestTotals === "object" ? p.bestTotals : {},
        })); } catch (_) {}
    }
    function levelDef(n) {
        const num = Math.max(1, n | 0);
        if (num <= CAMPAIGN_LEVELS) return LEVELS[num - 1];
        return generateEndlessLevel(num);
    }
    function generateEndlessLevel(n) {
        const num = Math.max(CAMPAIGN_LEVELS + 1, n | 0);
        const t = Math.min(1, (num - 100) / 80);
        const seed = ((num * 2654435761) ^ 0x9e3779b9) >>> 0;
        const gateCount = 13 + (num % 3 === 0 ? 1 : 0);
        const gapMin = Math.max(78, Math.round(90 - t * 10 - (num % 5)));
        const gapMax = gapMin + 9;
        const patrolCount = Math.min(14, 9 + Math.floor((num - 100) / 12));
        const patrolAmp = Math.min(100, Math.round(85 + t * 12));
        const patrolOm = +(1.0 + t * 0.35 + (num % 7) * 0.02).toFixed(2);
        const curveAmp = Math.min(110, Math.round(85 + t * 20));
        const speedMult = +(1.23 + t * 0.25 + (num % 6) * 0.008).toFixed(3);
        const wind = +((((num % 13) - 6) * 0.55)).toFixed(1);
        const current = +((((num % 11) - 5) * 0.12)).toFixed(1);
        const driftCount = 2 + (num % 5);
        const rivalSkill = Math.min(0.985, +(0.95 + t * 0.03 + (num % 4) * 0.003).toFixed(3));
        const baseTime = +((gateCount * 230 / (BASE_SPEED * speedMult)) + 3.8 + t * 2.0).toFixed(1);
        const targetTotal = +(baseTime + 4.5 - t * 1.2 + (num % 4) * 0.4).toFixed(1);
        const weatherLabel = Math.abs(wind) > 2.2 ? "Gusty" : Math.abs(current) > 0.45 ? "Strong Current" : "Breezy";
        return {
            id: num, name: "Endless " + num, seed, gateCount, gapMin, gapMax,
            patrolCount, patrolAmp, patrolOm, curveAmp, speedMult, wind, current,
            driftCount, targetTotal, rival: { name: "Endless Rival", skill: rivalSkill },
            weather: weatherLabel, endless: true,
        };
    }

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a |= 0; a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    /* Centerline sungai: random-walk dengan bias berbalik arah → tikungan & zig-zag. */
    function buildCourse(lv, calm = false) {
        const seed = (lv && lv.seed) >>> 0;
        const rnd = mulberry32(seed);
        const gateCount = clamp((lv && lv.gateCount) || DEFAULT_GATES, 8, 16);
        const gapMin = clamp((lv && lv.gapMin) || 120, 76, 150);
        const gapMax = clamp((lv && lv.gapMax) || (gapMin + 20), gapMin, 170);
        const curveAmp = clamp((lv && lv.curveAmp) || 45, 20, 120);
        const patrolCount = clamp((lv && lv.patrolCount) || 0, 0, 20);
        const patrolAmpBase = clamp((lv && lv.patrolAmp) || 60, 30, 110);
        const patrolOmBase = clamp((lv && lv.patrolOm) || 0.6, 0.2, 2.0);
        const speedMult = clamp((lv && lv.speedMult) || 1, 0.7, 2.0);
        const wind = clamp((lv && lv.wind) || 0, -40, 40);
        const current = clamp((lv && lv.current) || 0, -20, 20);
        const driftCount = clamp((lv && lv.driftCount) || 0, 0, 12);

        const lastZ = 300 + (gateCount - 1) * 230;
        const n = Math.ceil((lastZ + 800 - Z0) / SEG) + 1;
        const pts = [];
        let v = 230 + (rnd() * 60 - 30), d = rnd() < 0.5 ? 1 : -1;
        for (let i = 0; i < n; i++) {
            pts.push(v);
            if (calm) { v = 230; continue; }
            if (rnd() < 0.55) d = -d;
            v += d * (curveAmp * 0.55 + rnd() * curveAmp * 0.75);
            if (v < 145) { v = 145; d = 1; }
            if (v > 315) { v = 315; d = -1; }
        }
        const c = {
            seed, pts, gates: [], patrols: [], drifts: [],
            gateCount, speedMult, wind, current,
            targetTotal: +((lv && lv.targetTotal) || 0),
            rival: (lv && lv.rival) ? { ...lv.rival } : { name: "Rival", skill: 0.7 },
            weather: (lv && lv.weather) || "Calm",
            name: (lv && lv.name) || ("Level " + ((lv && lv.id) || 1)),
            levelId: (lv && lv.id) || 1,
            endless: !!(lv && lv.endless),
        };
        let prev = null;
        for (let i = 0; i < gateCount; i++) {
            const z = 300 + i * 230;
            const gap = gapMin + Math.floor(rnd() * Math.max(1, gapMax - gapMin + 1));
            const cz = centerAt(c, z);
            const margin = HALFW - gap / 2 - BUOY_R - 6;
            const jit = (rnd() * 2 - 1) * (calm ? 18 : Math.min(46, 28 + curveAmp * 0.2));
            let cx = clamp(cz + jit, cz - margin, cz + margin);
            if (prev !== null && !calm) {
                const maxShift = 120 + Math.round(curveAmp * 0.2);
                cx = clamp(cx, prev - maxShift, prev + maxShift);
                if (Math.abs(cx - prev) < 28) {
                    cx = prev + (jit >= 0 ? 28 : -28);
                    cx = clamp(cx, cz - margin, cz + margin);
                }
            }
            c.gates.push({ z, cx, gap });
            prev = cx;
        }
        if (!calm) {
            const patrolSlots = [];
            for (let i = 0; i < gateCount - 1; i++) patrolSlots.push(i);
            // deterministic pick by seeded shuffle
            for (let i = patrolSlots.length - 1; i > 0; i--) {
                const j = Math.floor(rnd() * (i + 1));
                const tmp = patrolSlots[i]; patrolSlots[i] = patrolSlots[j]; patrolSlots[j] = tmp;
            }
            const pickCount = Math.min(patrolCount, patrolSlots.length);
            const chosen = new Set(patrolSlots.slice(0, pickCount));
            // guarantee early patrols for visibility
            if (pickCount > 0) chosen.add(0);
            if (pickCount > 1 && gateCount > 2) chosen.add(1);
            for (let i = 0; i < gateCount - 1; i++) {
                if (!chosen.has(i)) continue;
                c.patrols.push({
                    z: 300 + i * 230 + 115,
                    amp: Math.min(HALFW - 44, patrolAmpBase + rnd() * 18),
                    om: patrolOmBase * (0.85 + rnd() * 0.3),
                    ph: rnd() * 6.283,
                });
            }
            c.patrols.sort((a, b) => a.z - b.z);
            // drift obstacles (static logs) - placed between gates, away from gate center
            for (let i = 0; i < driftCount; i++) {
                const gi = Math.floor(rnd() * Math.max(1, gateCount - 1));
                const gz = 300 + gi * 230 + 70 + rnd() * 90;
                const cz = centerAt(c, gz);
                const side = rnd() < 0.5 ? -1 : 1;
                const off = 35 + rnd() * (HALFW - 70);
                const dx = clamp(cz + side * off, cz - HALFW + 30, cz + HALFW - 30);
                c.drifts.push({ z: gz, x: dx, r: 16 + rnd() * 8 });
            }
            c.drifts.sort((a, b) => a.z - b.z);
        }
        return c;
    }

    function centerAt(c, z) {
        const pts = c.pts;
        let i = Math.floor((z - Z0) / SEG);
        i = clamp(i, 0, pts.length - 2);
        const t = clamp((z - Z0 - i * SEG) / SEG, 0, 1);
        const s = t * t * (3 - 2 * t); // smoothstep → tikungan halus
        return pts[i] + (pts[i + 1] - pts[i]) * s;
    }

    const patrolX = (c, p, t) => centerAt(c, p.z) + p.amp * Math.sin(p.om * t + p.ph);

    function judgeGate(g, x, half, extra) {
        const gap = g.gap + extra, dx = Math.abs(x - g.cx);
        if (dx <= gap / 2 - BUOY_R) return "pass";
        if (dx <= gap / 2 + BUOY_R + half) return "hit";
        return "miss";
    }

    function steer(dt, vx, dir) {
        vx += dir * 650 * dt;
        vx *= Math.max(0, 1 - 2.4 * dt);
        return clamp(vx, -240, 240);
    }

    function clampBank(c, z, x, vx) {
        const cz = centerAt(c, z);
        const lo = cz - HALFW + BOAT_HALF + 2, hi = cz + HALFW - BOAT_HALF - 2;
        if (x < lo) { x = lo; if (vx < 0) vx = 0; }
        if (x > hi) { x = hi; if (vx > 0) vx = 0; }
        return [x, vx];
    }

    /* Simulasi autopilot: dipakai bot, auto-solver, dan cheat auto-steer. */
    function simulateRun(c, botOrSkill) {
        const bot = !!botOrSkill;
        const skill = typeof botOrSkill === "number" ? clamp(botOrSkill, 0, 1) : (bot ? 0.72 : 1);
        const ph0 = (c.seed % 628) / 100;
        const gateCount = c.gateCount || c.gates.length || DEFAULT_GATES;
        const speed = BASE_SPEED * (c.speedMult || 1);
        const wind = c.wind || 0;
        let x = START_X, z = 0, vx = 0, t = 0, next = 0;
        let clean = 0, hits = 0, missed = 0, phits = 0, dhits = 0, sAcc = 0;
        const cool = c.patrols.map(() => -9);
        const dcool = (c.drifts || []).map(() => -9);
        const path = [];
        while (next < gateCount && t < 90) {
            z += speed * DT;
            vx += wind * 12 * DT;
            const g = c.gates[next];
            let target = g.cx, kp = 3.1, db = 11, vmax = 240;
            if (bot) {
                const errAmp = (1 - skill) * 22;
                target += errAmp * Math.sin(1.7 * t + ph0) + errAmp * 0.5 * Math.sin(0.9 * t + ph0 * 2);
                kp = 2.4 + skill * 0.7; db = 10 + (1 - skill) * 8; vmax = 210 + skill * 30;
            }
            const des = clamp((target - x) * kp, -vmax, vmax);
            const dir = des > vx + db ? 1 : des < vx - db ? -1 : 0;
            vx = steer(DT, vx, dir);
            x += vx * DT;
            [x, vx] = clampBank(c, z, x, vx);
            c.patrols.forEach((p, j) => {
                const px = patrolX(c, p, t);
                if (Math.abs(z - p.z) < 26 && Math.abs(x - px) < 31 && t - cool[j] > 1) {
                    cool[j] = t; phits++; vx = (x >= px ? 1 : -1) * 90;
                }
            });
            (c.drifts || []).forEach((d, j) => {
                if (Math.abs(z - d.z) < 24 && Math.abs(x - d.x) < (d.r + BOAT_HALF - 2) && t - dcool[j] > 1) {
                    dcool[j] = t; dhits++; vx = (x >= d.x ? 1 : -1) * 80;
                }
            });
            if (z >= g.z) {
                const r = judgeGate(g, x, BOAT_HALF, 0);
                if (r === "pass") clean++;
                else if (r === "hit") { hits++; vx = (x >= g.cx ? -1 : 1) * 70; }
                else missed++;
                next++;
            }
            t += DT;
            sAcc += DT;
            if (sAcc >= 0.12) { sAcc = 0; path.push([+t.toFixed(2), +z.toFixed(1), +x.toFixed(1)]); }
        }
        const pens = hits * BUOY_PEN + missed * MISS_PEN + phits * PATROL_PEN + dhits * BUOY_PEN;
        return {
            time: +t.toFixed(2), pens, clean, hits, missed, patrolHits: phits, driftHits: dhits,
            total: +(t + pens).toFixed(2), path, done: next >= gateCount, assisted: false,
        };
    }

    /* Generator acak yang DIJAMIN bisa diselesaikan: setiap kandidat diuji
       autopilot; regenerasi bila ada miss / terlalu banyak penalti. */
    function makeCourse(lvOrSeed) {
        const lv = (lvOrSeed && typeof lvOrSeed === "object") ? lvOrSeed : { id: 0, seed: lvOrSeed >>> 0, gateCount: DEFAULT_GATES, gapMin: 120, gapMax: 140, patrolCount: 4, patrolAmp: 60, patrolOm: 0.6, curveAmp: 45, speedMult: 1, wind: 0, current: 0, driftCount: 0, targetTotal: 0, rival: { name: "Rival", skill: 0.7 }, weather: "Calm" };
        for (let k = 0; k < 48; k++) {
            const tryLv = { ...lv, seed: ((lv.seed + k * 7919) >>> 0) };
            const c = buildCourse(tryLv);
            const r = simulateRun(c, false);
            if (r.done && r.missed === 0 && r.hits + r.patrolHits <= 2) return c;
        }
        return buildCourse(lv, true); // fallback tenang, pasti selesai
    }

    /* ================= state pertandingan ================= */
    function newMatch(round, levelNum, campaign) {
        const h = Math.random() < 0.5 ? 0 : 1; // posisi player diacak tiap match
        const isCamp = !!campaign && !online;
        const lvNum = isCamp ? clamp((levelNum | 0) || 1, 1, 99999) : 0;
        const lv = isCamp ? levelDef(lvNum) : null;
        const seed = lv ? (lv.seed >>> 0) : ((Math.random() * 1e9) | 0);
        return {
            round,
            levelNum: lvNum,
            campaign: isCamp,
            levelName: lv ? lv.name : "",
            targetTotal: lv ? +lv.targetTotal : 0,
            weather: lv ? lv.weather : "Calm",
            seed,
            order: Math.random() < 0.5 ? [0, 1] : [1, 0], // siapa jalan duluan diacak
            seats: online ? { host: h, guest: 1 - h } : { host: 0, guest: 1 },
            turn: 0,
            phase: "ready", // ready | running | done
            results: [null, null],
        };
    }

    const mySeat = () => !state ? -1 : online ? (room.isHost ? state.seats.host : state.seats.guest) : 0;
    const curSeat = () => state.order[state.turn];

    function sanitizeResult(p) {
        const num = (v, a, b, d) => Number.isFinite(+v) ? clamp(+v, a, b) : d;
        const int = (v, a, b) => Math.round(num(v, a, b, 0));
        const time = +num(p?.time, 5, 180, 60).toFixed(2);
        const pens = int(p?.pens, 0, 300);
        const path = Array.isArray(p?.path)
            ? p.path.filter(s => Array.isArray(s) && s.length === 3 && s.every(Number.isFinite))
                .slice(0, 900).map(s => [+s[0].toFixed(2), +s[1].toFixed(1), +s[2].toFixed(1)])
            : [];
        const gc = (course && course.gateCount) || DEFAULT_GATES;
        return {
            time, pens, total: +(time + pens).toFixed(2), path,
            clean: int(p?.clean, 0, gc), hits: int(p?.hits, 0, gc),
            missed: int(p?.missed, 0, gc), patrolHits: int(p?.patrolHits, 0, 60),
            driftHits: int(p?.driftHits, 0, 60),
            assisted: !!p?.assisted,
        };
    }

    /* ================= shell (UI kit) ================= */
    const cheats = { slow: false, wide: false, free: false, ghost: false, auto: false, turbo: false, showGhost: true };
    const CHEAT_LIST = [
        ["slow", "Slow motion"], ["wide", "Wide gates"], ["free", "No penalties"],
        ["ghost", "Ghost hull"], ["auto", "Auto-steer"], ["turbo", "Turbo engine"],
        ["showGhost", "Rival ghost"],
    ];

    const ui = createGameShell(root, {
      prefix: "bs2",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["lap", "pos"],
        values: { time: "0.0", pen: "0" },
      },
      info: [
        { raw: '<span class="gui-chip"><i class="bs-dot" data-dot></i><span data-hud="status">Ready</span></span>' },
        { key: "level", label: "LV", value: "1" },
        { key: "round", label: "ROUND", value: "1" },
        { key: "gate", label: "GATE", value: "0" },
        { raw: '<span class="gui-chip low" data-hud="target">TARGET —</span>' },
        { raw: '<span class="gui-chip low" data-hud="first">FIRST —</span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", { viewBox: `0 0 ${VB_W} ${VB_H}`, preserveAspectRatio: "xMidYMid meet", "data-svg": "", "aria-hidden": "true" }, board);
          mk("div", { class: "bs-count", "data-count": "", hidden: "" }, board);
          return { svg };
        },
      },
      overlays: {
        status: {
          title: "Race",
          body: '<div data-el="statusBody"></div>',
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close-cheats",
          toggles: CHEAT_LIST.map(([k, label]) => ({ key: "cheat", value: k, label, on: k === "showGhost" })),
          note: "Run held while cheats are open",
          noteAttrs: ' data-el="cheatNote" hidden',
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Controls", items: [
              '<span class="gui-kbd">←</span> <span class="gui-kbd">→</span> or <span class="gui-kbd">A</span> <span class="gui-kbd">D</span> — steer',
              "Tap left / right of the river or the on-screen buttons",
              '<span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> — start or rematch',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Use the two steering buttons below the river; the HUD turns icon-only.",
            ] },
            { title: "Rules", items: [
              `Pass cleanly between all gates in the course.`,
              "Buoy hit +1s, gate missed +3s, patrol boat +2s added to your time.",
              "Runs alternate; the lowest total time (time + penalties) wins.",
              "A ghost of the rival's best run is shown on your second run.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const row = mk("div", { class: "gui-actions" }, padEl);
          for (const [dir, label, path] of [
            ["-1", "Steer left", "M14.5 5.5 8 12l6.5 6.5"],
            ["1", "Steer right", "M9.5 5.5 16 12l-6.5 6.5"],
          ]) {
            const btn = mk("button", { class: "gui-key", type: "button", "data-dir": dir, "aria-label": label }, row);
            const svg = mk("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, btn);
            mk("path", { d: path }, svg);
          }
        },
      },
    });


    const $ = (s) => root.querySelector(s);
    const svgEl = $('[data-svg]'), board = $('[data-board]');
    const hudGate = $('[data-hud="gate"]'), hudTime = $('[data-hud="time"]'), hudPen = $('[data-hud="pen"]');
    const hudStatus = $('[data-hud="status"]'), hudRound = $('[data-hud="round"]'), hudFirst = $('[data-hud="first"]');
    const hudLevel = $('[data-hud="level"]'), hudTarget = $('[data-hud="target"]');
    const ov = {
        status: $('[data-ov="status"]'),
        cheat: $('[data-ov="cheat"]'),
        pause: $('[data-ov="pause"]'),
        help: $('[data-ov="help"]'),
    };
    const statusBody = $('[data-el="statusBody"]');
    const countEl = $('[data-count]'), dotEl = $('[data-dot]');
    const cheatNote = $('[data-el="cheatNote"]');
    const cheatRows = {};
    root.querySelectorAll("[data-cheat]").forEach((b) => { cheatRows[b.dataset.cheat] = b; });
    const pauseBtn = $('[data-pause]'), cheatsBtn = $('[data-cheats]');

    /* ================= runtime ================= */
    let alive = true;
    let course = null, courseSeed = "";
    let gateEls = [], patrolEls = [], driftEls = [];
    clearOldProgress();
    let campaignProgress = loadProgress();
    saveProgress(campaignProgress);
    let campaignLevelNum = Math.max(1, campaignProgress.unlocked | 0);
    let bankL, bankR, shoreL, shoreR, flowEl, gatesLayer, patrolsLayer, driftsLayer, ghostEl, boatLayer, fxLayer, wake1, wake2, hull;
    let localRun = null, acc = 0, fx = [];
    let botTimer = 0;
    let rafId = 0, lastT = performance.now();
    const keys = { left: false, right: false };
    let touchL = false, touchR = false, pointerDown = false, pointerDir = 0;
    // "How to play" selalu jadi pintu masuk: tampil lebih dulu setiap kali
    // game dibuka, bukan hanya sekali per browser lewat localStorage.
    let cheatsOpen = false, helpOpen = true, paused = false, pauseAt = 0;
    const unsubs = [];

    /* ================= scene ================= */
    function buildScene() {
        svgEl.innerHTML =
            `<rect width="${VB_W}" height="${VB_H}" fill="#0c3b52"/>` +
            `<path data-el="flow" fill="none" stroke="#ffffff" stroke-width="2" stroke-dasharray="3 25" opacity=".07"/>` +
            `<path data-el="bankL" fill="#101b14"/><path data-el="bankR" fill="#101b14"/>` +
            `<path data-el="shoreL" fill="none" stroke="#24402c" stroke-width="3"/>` +
            `<path data-el="shoreR" fill="none" stroke="#24402c" stroke-width="3"/>` +
            `<g data-el="gates"></g><g data-el="patrols"></g><g data-el="drifts"></g><g data-el="ghost"></g><g data-el="boat"></g><g data-el="fx"></g>`;
        bankL = $('[data-el="bankL"]'); bankR = $('[data-el="bankR"]');
        shoreL = $('[data-el="shoreL"]'); shoreR = $('[data-el="shoreR"]');
        flowEl = $('[data-el="flow"]');
        gatesLayer = $('[data-el="gates"]'); patrolsLayer = $('[data-el="patrols"]'); driftsLayer = $('[data-el="drifts"]');
        ghostEl = $('[data-el="ghost"]'); boatLayer = $('[data-el="boat"]'); fxLayer = $('[data-el="fx"]');

        gateEls = course.gates.map((g, i) => {
            const el = document.createElementNS(SVGNS, "g");
            const last = i === (course.gateCount || course.gates.length) - 1;
            el.innerHTML =
                `<line y1="0" y2="0" stroke="#dbeafe" stroke-width="2" stroke-dasharray="7 9" opacity=".2"/>` +
                `<circle cy="0" r="${BUOY_R}" fill="#ef4444" stroke="#fee2e2" stroke-width="2.5"/>` +
                `<circle cy="0" r="5" fill="#fee2e2"/>` +
                `<circle cy="0" r="${BUOY_R}" fill="#f8fafc" stroke="#0f172a" stroke-width="2.5"/>` +
                `<circle cy="0" r="5" fill="#ef4444"/>` +
                `<text y="-32" font-size="${last ? 10 : 13}" letter-spacing="${last ? 2 : 0}" text-anchor="middle" fill="#b6c8d8">${last ? "FINISH" : i + 1}</text>`;
            gatesLayer.appendChild(el);
            return { g, el, line: el.children[0], bl: el.children[1], bld: el.children[2], br: el.children[3], brd: el.children[4], txt: el.children[5] };
        });

        patrolEls = course.patrols.map((p) => {
            const el = document.createElementNS(SVGNS, "g");
            el.innerHTML =
                `<path d="M-18 0 -10 -8 12 -8 18 0 12 8 -10 8Z" fill="#1e293b" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>` +
                `<path d="M2 -9V-17l9 3.5-9 3.5Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1"/>` +
                `<circle r="3.2" fill="#fbbf24"/>`;
            patrolsLayer.appendChild(el);
            return { p, el };
        });

        driftEls = (course.drifts || []).map((d) => {
            const el = document.createElementNS(SVGNS, "g");
            el.innerHTML =
                `<ellipse rx="${d.r}" ry="${Math.max(8, d.r * 0.55)}" fill="#92400e" stroke="#78350f" stroke-width="2"/>` +
                `<path d="M${-d.r * 0.5} 0 L${d.r * 0.5} 0" stroke="#fcd34d" stroke-width="1.5" stroke-linecap="round" opacity=".45"/>`;
            driftsLayer.appendChild(el);
            return { d, el };
        });

        const hullSvg = (fill, stroke, accent) =>
            `<polygon points="0,-26 13,-4 11,17 -11,17 -13,-4" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>` +
            `<path d="M0,-19V11" stroke="${accent}" stroke-width="3.5" stroke-linecap="round" fill="none"/>` +
            `<ellipse cx="0" cy="7" rx="5.5" ry="8" fill="${stroke}"/>` +
            `<rect x="-6" y="15" width="12" height="6" rx="2" fill="#334155"/>`;
        ghostEl.innerHTML = `<g data-el="ghull" opacity=".32">${hullSvg("#7dd3fc", "#0c4a6e", "#e0f2fe")}</g>`;
        boatLayer.innerHTML =
            `<path data-el="wake1" d="" fill="none" stroke="#ffffff" stroke-opacity=".14" stroke-width="11" stroke-linecap="round"/>` +
            `<path data-el="wake2" d="" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="3.5" stroke-linecap="round"/>` +
            `<g data-el="hull">${hullSvg("#f8fafc", "#1e293b", "#ef4444")}</g>`;
        wake1 = $('[data-el="wake1"]'); wake2 = $('[data-el="wake2"]'); hull = $('[data-el="hull"]');
        fx = [];
    }

    function ensureCourse() {
        if (!state) return;
        const key = state.campaign ? ("L" + state.levelNum + ":" + state.seed) : ("S" + state.seed);
        if (key !== courseSeed) {
            courseSeed = key;
            const lv = state.campaign ? levelDef(state.levelNum) : { id: 0, seed: state.seed, gateCount: DEFAULT_GATES, gapMin: 120, gapMax: 140, patrolCount: 4, patrolAmp: 60, patrolOm: 0.6, curveAmp: 45, speedMult: 1, wind: 0, current: 0, driftCount: 0, targetTotal: 0, rival: { name: "Rival", skill: 0.72 }, weather: "Calm", name: "Random Run" };
            course = makeCourse(lv);
            buildScene();
        }
    }

    /* ================= FX ================= */
    function addFx(worldZ, x, label, color) {
        const t = document.createElementNS(SVGNS, "text");
        t.setAttribute("font-size", "16"); t.setAttribute("text-anchor", "middle");
        t.setAttribute("font-weight", "700"); t.setAttribute("fill", color);
        t.textContent = label;
        fxLayer.appendChild(t);
        fx.push({ el: t, z: worldZ, x, born: performance.now() });
    }
    function renderFx(now, z) {
        for (let i = fx.length - 1; i >= 0; i--) {
            const f = fx[i], age = (now - f.born) / 1000;
            if (age > 1.2) { f.el.remove(); fx.splice(i, 1); continue; }
            const y = BOAT_Y - (f.z - z) - 42 * age;
            f.el.setAttribute("transform", `translate(${f.x.toFixed(1)},${y.toFixed(1)})`);
            f.el.setAttribute("opacity", Math.max(0, 1 - age / 1.2).toFixed(2));
        }
    }

    /* ================= run lokal (pemain yang sedang giliran) ================= */
    function startLocalRun() {
        if (!alive || helpOpen || cheatsOpen || paused || !state || state.phase !== "ready" || curSeat() !== mySeat() || localRun) return;
        localRun = {
            t: 0, elapsed: 0, z: 0, x: START_X, vx: 0, pens: 0,
            clean: 0, hits: 0, missed: 0, patrolHits: 0, driftHits: 0, next: 0,
            trail: [], path: [], sAcc: 0, cool: course.patrols.map(() => -9),
            dcool: (course.drifts || []).map(() => -9),
            pre: 0.9, glide: 0, assisted: false,
            token: state.seed + ":" + state.turn,
        };
        acc = 0; fx.forEach(f => f.el.remove()); fx = [];
        submitAction({ type: "begin" });
        syncUI();
    }

    function stepPhysics() {
        const r = localRun, ch = cheats;
        const gateCount = course.gateCount || course.gates.length || DEFAULT_GATES;
        const speed = BASE_SPEED * (course.speedMult || 1);
        if (ch.slow || ch.wide || ch.free || ch.ghost || ch.auto || ch.turbo) r.assisted = true;
        r.z += speed * (ch.turbo ? 1.22 : 1) * DT;
        r.vx += (course.wind || 0) * 12 * DT;
        let dir;
        if (ch.auto) {
            const g = course.gates[Math.min(r.next, gateCount - 1)];
            const des = clamp((g.cx - r.x) * 3, -235, 235);
            dir = des > r.vx + 12 ? 1 : des < r.vx - 12 ? -1 : 0;
        } else {
            dir = (keys.right || touchR || pointerDir > 0 ? 1 : 0) - (keys.left || touchL || pointerDir < 0 ? 1 : 0);
        }
        r.vx = steer(DT, r.vx, dir);
        r.x += r.vx * DT;
        [r.x, r.vx] = clampBank(course, r.z, r.x, r.vx);

        if (!ch.ghost) {
            course.patrols.forEach((p, j) => {
                const px = patrolX(course, p, r.t);
                if (Math.abs(r.z - p.z) < 26 && Math.abs(r.x - px) < 31 && r.t - r.cool[j] > 1) {
                    r.cool[j] = r.t; r.patrolHits++;
                    if (!ch.free) r.pens += PATROL_PEN;
                    r.vx = (r.x >= px ? 1 : -1) * 90;
                    addFx(p.z, px, ch.free ? "GHOST" : "+2s", "#fbbf24");
                }
            });
            (course.drifts || []).forEach((d, j) => {
                if (Math.abs(r.z - d.z) < 24 && Math.abs(r.x - d.x) < (d.r + BOAT_HALF - 2) && r.t - (r.dcool[j] || -9) > 1) {
                    r.dcool[j] = r.t; r.driftHits = (r.driftHits || 0) + 1;
                    if (!ch.free) r.pens += BUOY_PEN;
                    r.vx = (r.x >= d.x ? 1 : -1) * 80;
                    addFx(d.z, d.x, ch.free ? "LOG" : "+1s", "#fb923c");
                }
            });
        }

        if (!r.trail.length || r.z - r.trail[r.trail.length - 1].z >= 8) r.trail.push({ z: r.z, x: r.x });
        while (r.trail.length && r.z - r.trail[0].z > TRAIL_LEN) r.trail.shift();

        r.t += DT;
        if (r.next < gateCount) {
            r.elapsed += DT;
            r.sAcc += DT;
            if (r.sAcc >= 0.12) { r.sAcc = 0; r.path.push([+r.t.toFixed(2), +r.z.toFixed(1), +r.x.toFixed(1)]); }
            const extra = ch.wide ? 44 : 0;
            while (r.next < gateCount && r.z >= course.gates[r.next].z) {
                const g = course.gates[r.next];
                const res = judgeGate(g, r.x, BOAT_HALF, extra);
                if (res === "pass") { r.clean++; addFx(g.z, g.cx, "CLEAN", "#4ade80"); }
                else if (res === "hit") {
                    r.hits++; if (!ch.free) r.pens += BUOY_PEN;
                    r.vx = (r.x >= g.cx ? -1 : 1) * 70;
                    addFx(g.z, g.cx, ch.free ? "BUOY" : "+1s", "#fbbf24");
                } else {
                    r.missed++; if (!ch.free) r.pens += MISS_PEN;
                    addFx(g.z, g.cx, ch.free ? "MISS" : "+3s", "#f87171");
                }
                r.next++;
                if (r.next >= gateCount) r.glide = 0.6;
            }
        }
    }

    function finalizeRun() {
        const r = localRun;
        localRun = null;
        submitAction({
            type: "result",
            payload: {
                time: +r.elapsed.toFixed(2), pens: r.pens, clean: r.clean, hits: r.hits,
                missed: r.missed, patrolHits: r.patrolHits, driftHits: r.driftHits || 0, path: r.path, assisted: r.assisted,
            },
        });
        syncUI();
    }

    /* Bot (mode AI): hasil disimulasikan instan; giliran bot diacak lewat state.order. */
    function scheduleBot() {
        if (online || paused || helpOpen || cheatsOpen || !state || state.phase !== "ready" || curSeat() !== 1 || botTimer) return;
        botTimer = setTimeout(() => {
            botTimer = 0;
            if (paused || helpOpen || cheatsOpen || !alive || !state || state.phase !== "ready" || curSeat() !== 1) return;
            applyAction({ type: "begin" }, 1);
            const rivalSkill = (course && course.rival && typeof course.rival.skill === "number") ? course.rival.skill : 0.72;
            applyAction({ type: "result", payload: simulateRun(course, rivalSkill) }, 1);
        }, 900);
    }

    /* ================= aksi & sinkronisasi room ================= */
    function publish() {
        syncUI();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    function maybeSaveCampaignClear() {
        if (!state || !state.campaign || state.phase !== "done") return;
        const r0 = state.results[0], r1 = state.results[1];
        if (!r0 || !r1) return;
        const t0 = r0.total, t1 = r1.total;
        const playerWon = t0 <= t1; // player is seat 0 in AI campaign
        if (!playerWon) return;
        if (r0.assisted) return; // assisted run does not advance campaign
        const ln = state.levelNum | 0;
        const nextUnlock = Math.max(campaignProgress.unlocked | 0, ln + 1);
        const bestTotal = campaignProgress.bestTotals[String(ln)];
        const mine = r0.total;
        let changed = false;
        if (nextUnlock !== (campaignProgress.unlocked | 0)) { campaignProgress.unlocked = nextUnlock; changed = true; }
        if (ln > (campaignProgress.bestLevel | 0)) { campaignProgress.bestLevel = ln; changed = true; }
        if (bestTotal == null || mine < +bestTotal) {
            campaignProgress.bestTotals[String(ln)] = mine;
            changed = true;
        }
        if (changed) saveProgress(campaignProgress);
    }

    function applyAction(action, actor) {
        if (!state || !action) return;
        if (action.type === "begin") {
            if (state.phase !== "ready" || actor !== curSeat()) return;
            state.phase = "running";
        } else if (action.type === "result") {
            if (actor !== curSeat() || (state.phase !== "running" && state.phase !== "ready")) return;
            state.results[actor] = sanitizeResult(action.payload);
            if (state.turn === 0) { state.turn = 1; state.phase = "ready"; }
            else {
                state.phase = "done";
                maybeSaveCampaignClear();
            }
        } else if (action.type === "rematch") {
            if (state.campaign) state = newMatch((state.round || 1) + 1, state.levelNum, true);
            else state = newMatch((state.round || 1) + 1);
        } else if (action.type === "nextlevel") {
            if (state.campaign) {
                const next = Math.max(1, (state.levelNum | 0) + 1);
                campaignLevelNum = next;
                state = newMatch(1, next, true);
            } else {
                state = newMatch((state.round || 1) + 1);
            }
        } else return;
        afterState();
        publish();
    }

    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, mySeat());
    }

    function afterState() {
        ensureCourse();
        const token = state ? state.seed + ":" + state.turn : "";
        if (localRun && (localRun.token !== token || state.phase === "done")) localRun = null;
        if (botTimer && (online || !state || state.phase !== "ready" || curSeat() !== 1)) {
            clearTimeout(botTimer); botTimer = 0;
        }
        scheduleBot();
    }

    /* ================= overlay helpers (help → cheats → pause) ================= */
    function setPause(on) {
        on = Boolean(on);
        if (paused === on) return;
        paused = on;
        if (paused) {
            pauseAt = performance.now();
            if (botTimer) { clearTimeout(botTimer); botTimer = 0; }  // bekukan bot
        } else {
            const held = performance.now() - pauseAt;                // geser anchor setelah resume
            if (held > 0) fx.forEach((f) => { f.born += held; });
            lastT = performance.now();
            acc = 0;
            scheduleBot();
        }
        syncUI();
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncUI();
        if (!helpOpen) scheduleBot();   // lanjutkan giliran bot setelah guide ditutup
    }

    function closeTopOverlay() {
        if (helpOpen) { toggleHelp(false); return true; }
        if (cheatsOpen) { cheatsOpen = false; syncUI(); scheduleBot(); return true; }
        if (paused) { setPause(false); return true; }
        return false;
    }

    /* ================= UI overlay / status ================= */
    const sub = (text) => `<p class="bs-sub">${text}</p>`;
    const card = (title, cls, subs, btn) =>
        `<div class="bs-big ${cls}">${title}</div>${subs.join("")}${btn || ""}`;

    function syncUI() {
        let html = "", status = "Ready", dot = "";
        const me = mySeat();
        if (!state) {
            html = card("CONNECTING", "", [sub("Waiting for room state…")]);
            status = "Connecting"; dot = "wait";
        } else if (localRun) {
            status = "Racing"; dot = "on";
        } else if (state.phase === "ready") {
            const cur = curSeat(), myTurn = cur === me, first = state.turn === 0;
            const rival = state.results[1 - me];
            const lvLabel = state.campaign ? `Level ${state.levelNum}${state.levelNum > CAMPAIGN_LEVELS ? " (Endless)" : " / " + CAMPAIGN_LEVELS} — ${state.levelName}` : `Round ${state.round}`;
            const subs = [sub(online ? `You are P${me + 1} · ${lvLabel}` : lvLabel)];
            if (state.campaign) subs.push(sub(`Target ${fmt(state.targetTotal)}s · Weather: ${state.weather}${course?.rival?.name ? " · Rival: " + course.rival.name : ""}`));
            let line = myTurn ? (first ? "You start first" : "Second run") : (first ? "Rival starts first" : "Rival runs second");
            if (rival) line += ` · Rival ${fmt(rival.total)}s`; 
            subs.push(sub(line));
            html = card(
                myTurn ? "YOUR RUN" : "RIVAL STARTS", "", subs,
                myTurn ? `<button class="gui-btn gui-primary" type="button" data-act="start"><span class="gui-btn-label">Start</span></button>` : sub("Waiting…")
            );
            status = myTurn ? "Your turn" : "Rival's turn"; dot = myTurn ? "on" : "wait";
        } else if (state.phase === "running") {
            html = curSeat() === me
                ? card("FINISHING", "", [sub("Sending result…")])
                : card("RIVAL ON COURSE", "", [sub("Waiting for result…")]);
            status = "Racing"; dot = "wait";
        } else {
            const r0 = state.results[0], r1 = state.results[1];
            const t0 = r0 ? r0.total : 999, t1 = r1 ? r1.total : 999;
            let title, cls;
            if (!online) { title = t0 <= t1 ? "YOU WIN" : "RIVAL WINS"; cls = t0 <= t1 ? "win" : "lose"; }
            else if (t0 === t1) { title = "DRAW"; cls = ""; }
            else { const w = t0 < t1 ? 0 : 1; title = w === me ? "YOU WIN" : "RIVAL WINS"; cls = w === me ? "win" : "lose"; }
            const row = (seat, r) => {
                const label = online ? `P${seat + 1}${seat === me ? " · You" : ""}` : (seat === 0 ? "You" : (course?.rival?.name || "Rival"));
                return `<div class="gui-stat-box"><u>${label}${r?.assisted ? " *" : ""}</u><b>${r ? fmt(r.total) + "s" : "—"}</b></div>`;
            };
            const mine = state.results[me];
            const wonRaw = !online ? t0 <= t1 : (t0 === t1 ? false : (t0 < t1 ? me === 0 : me === 1));
            const won = wonRaw && !(mine && mine.assisted);
            const subs = [`<div class="gui-stats">${row(0, r0)}${row(1, r1)}</div>`];
            if (mine) subs.push(sub(`Clean ${mine.clean} · Buoy ${mine.hits} · Miss ${mine.missed} · Patrol ${mine.patrolHits}${mine.driftHits ? " · Drift " + mine.driftHits : ""}`));
            if (state.campaign) {
                const tgt = state.targetTotal || 0;
                const met = mine && tgt > 0 ? mine.total <= tgt : false;
                subs.push(sub(`Target ${fmt(tgt)}s ${met ? "✓ tercapai" : "— belum tercapai"}`));
                if (won) subs.push(sub(state.levelNum >= CAMPAIGN_LEVELS ? (state.levelNum === CAMPAIGN_LEVELS ? "Level 100 selesai! Endless 101+ terbuka." : `Endless ${state.levelNum} clear!`) : `Level ${state.levelNum} clear! Lanjut ke ${state.levelNum + 1}.`));
                else if (wonRaw && mine?.assisted) subs.push(sub("Menang (assisted) — campaign tidak maju."));
                else subs.push(sub("Menang untuk membuka level berikutnya."));
            }
            if (r0?.assisted || r1?.assisted) subs.push(sub("* assisted run"));
            let btn = `<button class="gui-btn gui-primary" type="button" data-act="rematch"><span class="gui-btn-label">${state.campaign ? "Retry" : "Rematch"}</span></button>`;
            if (state.campaign && won) {
                btn = `<button class="gui-btn gui-primary" type="button" data-act="nextlevel"><span class="gui-btn-label">${state.levelNum >= CAMPAIGN_LEVELS ? "Next Endless" : "Next Level"}</span></button>` +
                      `<button class="gui-btn" type="button" data-act="rematch"><span class="gui-btn-label">Retry</span></button>`;
            }
            html = card(title, cls, subs, btn);
            status = "Finished";
        }
        ov.status.hidden = !html || cheatsOpen || helpOpen || paused;
        if (!ov.status.hidden) statusBody.innerHTML = html;

        hudStatus.textContent = status;
        dotEl.className = "bs-dot " + dot;
        if (hudLevel) hudLevel.textContent = state ? (state.campaign ? (state.levelNum > CAMPAIGN_LEVELS ? `E${state.levelNum}` : `${state.levelNum}`) : "-") : "-";
        hudRound.textContent = state ? state.round : 1;
        if (hudTarget) hudTarget.textContent = state && state.campaign ? `TARGET ${fmt(state.targetTotal)}s` : "TARGET —";
        hudFirst.textContent = "FIRST " + (state ? (state.order[0] === me ? "YOU" : "RIVAL") : "—");

        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pauseBtn.classList.toggle("on", paused);
        }
        if (cheatsBtn) {
            const active = Object.keys(cheats).filter((k) => k !== "showGhost" && cheats[k]).length;
            cheatsBtn.classList.toggle("on", active > 0);
            const label = cheatsBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = active > 0 ? `Cheats ${active}` : "Cheats";
        }
        syncCheats();
    }

    function syncCheats() {
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        if (cheatNote) cheatNote.hidden = !localRun;
        for (const k in cheatRows) {
            const btn = cheatRows[k], on = Boolean(cheats[k]);
            btn.classList.toggle("on", on);
            btn.setAttribute("aria-pressed", String(on));
            const em = btn.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        }
    }

    /* ================= render scene per frame ================= */
    function renderScene(now) {
        if (!course) return;
        const r = localRun;
        const z = r ? r.z : 0, x = r ? r.x : START_X, t = r ? r.t : 0, vx = r ? r.vx : 0;

        let L = "M0 -20", R = `M${VB_W} -20`, sl = "", sr = "", fl = "";
        for (let y = -20; y <= VB_H + 20; y += 16) {
            const cz = centerAt(course, z + (BOAT_Y - y));
            const lx = (cz - HALFW).toFixed(1), rx = (cz + HALFW).toFixed(1);
            L += `L${lx} ${y}`; R += `L${rx} ${y}`;
            sl += (sl ? "L" : "M") + lx + " " + y; sr += (sr ? "L" : "M") + rx + " " + y;
            fl += (fl ? "L" : "M") + cz.toFixed(1) + " " + y;
        }
        bankL.setAttribute("d", L + `L0 ${VB_H + 20}Z`);
        bankR.setAttribute("d", R + `L${VB_W} ${VB_H + 20}Z`);
        shoreL.setAttribute("d", sl); shoreR.setAttribute("d", sr);
        flowEl.setAttribute("d", fl);
        flowEl.setAttribute("stroke-dashoffset", String(-(z % 28)));

        const extra = cheats.wide ? 44 : 0;
        gateEls.forEach((ge, i) => {
            const y = BOAT_Y - (ge.g.z - z);
            const vis = y > -70 && y < VB_H + 50;
            ge.el.style.display = vis ? "" : "none";
            if (!vis) return;
            const judged = r ? i < r.next : false;
            const gap = ge.g.gap + extra, lx = ge.g.cx - gap / 2, rx = ge.g.cx + gap / 2;
            ge.el.setAttribute("transform", `translate(0,${y.toFixed(1)})`);
            ge.el.style.opacity = judged ? ".45" : "1";
            ge.line.setAttribute("x1", lx); ge.line.setAttribute("x2", rx);
            ge.line.setAttribute("opacity", r && i === r.next ? ".5" : judged ? ".12" : ".2");
            ge.bl.setAttribute("cx", lx); ge.bld.setAttribute("cx", lx);
            ge.br.setAttribute("cx", rx); ge.brd.setAttribute("cx", rx);
            ge.txt.setAttribute("x", ge.g.cx);
        });

        patrolEls.forEach((pe) => {
            const y = BOAT_Y - (pe.p.z - z);
            const vis = y > -40 && y < VB_H + 40;
            pe.el.style.display = vis ? "" : "none";
            if (!vis) return;
            const px = patrolX(course, pe.p, t);
            const sx = Math.cos(pe.p.om * t + pe.p.ph) >= 0 ? 1 : -1;
            pe.el.setAttribute("transform", `translate(${px.toFixed(1)},${y.toFixed(1)}) scale(${sx},1)`);
        });

        driftEls.forEach((de) => {
            const y = BOAT_Y - (de.d.z - z);
            const vis = y > -40 && y < VB_H + 40;
            de.el.style.display = vis ? "" : "none";
            if (!vis) return;
            de.el.setAttribute("transform", `translate(${de.d.x.toFixed(1)},${y.toFixed(1)})`);
        });

        /* ghost lawan: replay berbasis waktu dari run pertama */
        const ghull = ghostEl.querySelector('[data-el="ghull"]');
        const rival = state ? state.results[1 - mySeat()] : null;
        if (r && rival && rival.path.length && cheats.showGhost) {
            const p = rival.path;
            let i = 0;
            while (i < p.length - 1 && p[i + 1][0] <= r.elapsed) i++;
            const a = p[i], b = p[Math.min(i + 1, p.length - 1)];
            const span = Math.max(0.001, b[0] - a[0]);
            const k = clamp((r.elapsed - a[0]) / span, 0, 1);
            const gz = a[1] + (b[1] - a[1]) * k, gx = a[2] + (b[2] - a[2]) * k;
            const gy = BOAT_Y - (gz - z);
            ghostEl.style.display = gy > -60 && gy < VB_H + 60 ? "" : "none";
            ghull.setAttribute("transform", `translate(${gx.toFixed(1)},${gy.toFixed(1)})`);
        } else ghostEl.style.display = "none";

        let d = "";
        if (r && r.trail.length) {
            d = "M" + x.toFixed(1) + " " + (BOAT_Y + 17);
            for (let i = r.trail.length - 1; i >= 0; i--) {
                const p = r.trail[i];
                d += "L" + p.x.toFixed(1) + " " + (BOAT_Y + (z - p.z)).toFixed(1);
            }
        }
        wake1.setAttribute("d", d); wake2.setAttribute("d", d);
        hull.setAttribute("transform", `translate(${x.toFixed(1)},${BOAT_Y}) rotate(${clamp(vx * 0.07, -16, 16).toFixed(1)})`);

        if (!paused) renderFx(now, z);

        const gateCount = course.gateCount || course.gates.length || DEFAULT_GATES;
        hudGate.textContent = String(r ? Math.min(r.next, gateCount) : (state?.results[mySeat()] ? gateCount : 0));
        hudTime.textContent = fmt(r ? r.elapsed : (state?.results[mySeat()]?.time ?? 0));
        hudPen.textContent = String(r ? r.pens : (state?.results[mySeat()]?.pens ?? 0));

        if (r && r.pre > 0) { countEl.hidden = false; countEl.textContent = String(Math.max(1, Math.ceil(r.pre / 0.3))); }
        else countEl.hidden = true;
    }

    function frame() {
        rafId = 0;
        if (!alive) return;
        const now = performance.now();
        const dtReal = Math.min(0.1, Math.max(0, (now - lastT) / 1000));
        lastT = now;
        if (localRun && !cheatsOpen && !helpOpen && !paused) {
            const r = localRun;
            if (r.pre > 0) r.pre -= dtReal;
            else {
                acc += dtReal * (cheats.slow ? 0.55 : 1);
                let n = 0;
                while (acc >= DT && n < 8 && localRun) { stepPhysics(); acc -= DT; n++; }
                if (localRun && r.glide > 0) {
                    r.glide -= dtReal;
                    if (r.glide <= 0) finalizeRun();
                }
            }
        }
        renderScene(now);
        rafId = requestAnimationFrame(frame);
    }

    /* ================= input: priority help → cheats → pause → Escape → game ================= */
    function onKey(e) {
        if (!alive) return;
        const down = e.type === "keydown", code = e.code;
        if (!down) {
            if (code === "ArrowLeft" || code === "KeyA") keys.left = false;
            else if (code === "ArrowRight" || code === "KeyD") keys.right = false;
            return;
        }
        if (e.repeat && (code === "KeyH" || code === "KeyC" || code === "KeyP" || code === "KeyR" || code === "Space" || code === "Enter" || e.key === "Escape")) return;

        if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") {
            if (!helpOpen) {
                if (paused) setPause(false);
                cheatsOpen = !cheatsOpen;
                syncUI();
                if (!cheatsOpen) scheduleBot();
            }
            e.preventDefault(); return;
        }
        if (code === "KeyP" || e.key === "Escape") {
            if (!closeTopOverlay()) setPause(true);
            e.preventDefault(); return;
        }
        if (helpOpen || cheatsOpen || paused) {
            if (code === "Enter" || code === "Space" || code === "KeyR") { closeTopOverlay(); e.preventDefault(); }
            return;
        }
        if (code === "ArrowLeft" || code === "KeyA") { keys.left = true; e.preventDefault(); }
        else if (code === "ArrowRight" || code === "KeyD") { keys.right = true; e.preventDefault(); }
        else if (code === "Space" || code === "Enter") {
            e.preventDefault();
            if (state?.phase === "ready" && curSeat() === mySeat()) startLocalRun();
            else if (state?.phase === "done") {
                if (state.campaign) {
                    const r0 = state.results[0], r1 = state.results[1];
                    const won = r0 && r1 ? r0.total <= r1.total : false;
                    submitAction({ type: won ? "nextlevel" : "rematch" });
                } else submitAction({ type: "rematch" });
            }
        } else if (code === "KeyR") {
            if (state) submitAction({ type: "rematch" });
        }
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("keyup", onKey);

    function updatePointerDir(e) {
        const rect = board.getBoundingClientRect();
        pointerDir = e.clientX < rect.left + rect.width / 2 ? -1 : 1;
    }
    board.addEventListener("pointerdown", (e) => {
        if (!localRun || localRun.pre > 0 || cheatsOpen || helpOpen || paused) return;
        if (e.target.closest("[data-ov],button")) return;
        e.preventDefault();
        pointerDown = true;
        updatePointerDir(e);
        try { board.setPointerCapture(e.pointerId); } catch (_) { }
    });
    board.addEventListener("pointermove", (e) => { if (pointerDown) updatePointerDir(e); });
    const clearPointer = () => { pointerDown = false; pointerDir = 0; };
    board.addEventListener("pointerup", clearPointer);
    board.addEventListener("pointercancel", clearPointer);
    board.addEventListener("contextmenu", (e) => e.preventDefault());

    root.querySelectorAll("[data-dir]").forEach((btn) => {
        const d = Number(btn.dataset.dir);
        const press = (e) => {
            e.preventDefault();
            if (d < 0) touchL = true; else touchR = true;
            try { btn.setPointerCapture(e.pointerId); } catch (_) { }
        };
        const release = () => { if (d < 0) touchL = false; else touchR = false; };
        btn.addEventListener("pointerdown", press);
        btn.addEventListener("pointerup", release);
        btn.addEventListener("pointercancel", release);
        btn.addEventListener("contextmenu", (e) => e.preventDefault());
    });

    function handleClick(event) {
        if (!alive) return;
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) {
            if (!helpOpen) {
                if (paused) setPause(false);
                cheatsOpen = !cheatsOpen;
                syncUI();
                if (!cheatsOpen) scheduleBot();
            }
            return;
        }
        if (t.closest("[data-close-cheats]")) { cheatsOpen = false; syncUI(); scheduleBot(); return; }
        if (t.closest("[data-pause]")) { if (!closeTopOverlay()) setPause(true); return; }
        if (t.closest("[data-resume]")) { setPause(false); return; }
        if (t.closest("[data-restart]")) { if (state) submitAction({ type: "rematch" }); return; }
        const cheatBtn = t.closest("[data-cheat]");
        if (cheatBtn) {
            const k = cheatBtn.dataset.cheat;
            cheats[k] = !cheats[k];
            syncCheats();
            return;
        }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        const act = btn.dataset.act;
        if (act === "start") startLocalRun();
        else if (act === "rematch") { if (state) submitAction({ type: "rematch" }); }
        else if (act === "nextlevel") { if (state) submitAction({ type: "nextlevel" }); }
    }
    root.addEventListener("click", handleClick);

    /* ================= boot: AI lokal atau room online ================= */
    if (online) {
        const u1 = room.onRoom((nextRoom) => { roomData = nextRoom; });
        if (typeof u1 === "function") unsubs.push(u1);
        if (room.isHost) {
            state = newMatch(1);
            afterState();
            publish();
            const u2 = room.onAction((action) => applyAction(action, state ? state.seats.guest : 1));
            if (typeof u2 === "function") unsubs.push(u2);
        } else {
            const u3 = room.onState((nextState) => {
                if (!nextState) return;
                state = nextState;
                afterState();
                syncUI();
            });
            if (typeof u3 === "function") unsubs.push(u3);
            syncUI();
        }
    } else {
        state = newMatch(1, campaignLevelNum, true);
        afterState();
        syncUI();
    }
    lastT = performance.now();
    rafId = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"boat-slalom"));
            alive = false;
            if (rafId) cancelAnimationFrame(rafId);
            if (botTimer) clearTimeout(botTimer);
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("keyup", onKey);
            root.removeEventListener("click", handleClick);
            unsubs.forEach((u) => { try { u(); } catch (_) { } });
            root.replaceChildren();
        },
    };
}