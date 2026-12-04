/* ==== circuit-sprint.js ==== */
/*
 * Circuit Sprint — template-compliant (META + mount).
 * id harus sama dengan nama file tanpa .js.
 * Setelah mengubah file ini, jalankan: node tools/build-games-manifest.mjs
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- circuit-sprint (.csr-) ---- */
.csr.game-fill > .csr-board[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:0;aspect-ratio:auto;padding:52px 8px 8px;overflow:hidden;border-radius:12px;background:#101418;box-sizing:border-box}
.csr.game-fill > .csr-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.csr-board[data-board] .gui-board-top{z-index:3}
.csr-board[data-board] .gui-ov{z-index:4}
.csr-canvas{display:block;width:100%;height:auto;max-width:100%;touch-action:none;user-select:none;-webkit-user-select:none}
.csr-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}
.csr-tracks{grid-template-columns:repeat(3,minmax(0,1fr))}
.csr-track{min-height:44px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font-size:11px;font-weight:700;letter-spacing:.04em;cursor:pointer;transition:border-color .15s,background .15s}
.csr-track:hover{border-color:var(--gui-accent)}
.csr-track.on{border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent)}
.csr-row{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--gui-line)}
.csr-row:last-child{border-bottom:0}
.csr-pos{font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.csr-name{flex:1;min-width:0;color:var(--gui-ink);font-weight:600}
.csr-time{font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);font-variant-numeric:tabular-nums}
@media (max-width:640px){
  .csr.game-fill > .csr-board[data-board]{flex:0 0 auto;aspect-ratio:880/520;padding:42px 6px 6px}
  .csr.game-fill > .csr-board[data-board]:has(.gui-ov:not([hidden])){aspect-ratio:auto}
  .csr-tracks{grid-template-columns:repeat(2,minmax(0,1fr))}
}
`;


export const META = {
    id: "circuit-sprint",
    name: "Circuit Sprint",
    category: "racing",
    catLabel: "Racing",
    desc: "Sprint three laps against bots or a friend on five hand-built circuits.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17h24a7.5 7.5 0 0 1 0 14H12a7.5 7.5 0 0 1 0-14Z"/><path d="M17 20.5h14a3.5 3.5 0 0 1 0 7H17a3.5 3.5 0 0 1 0-7Z"/><path d="M24 12v5M24 31v5"/></svg>',
    bg: ["#334155", "#0f172a"],
    bestKey: "circuitSprintBest",
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"circuit-sprint"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    const isHost = !online || room.isHost; // sisi authoritative (AI mode = host)
    let roomData = room?.room || null;

    /* ---------------- constants ---------------- */
    const W = 880, H = 520, HALF = 40;
    const LAPS = 3, GATES = 10, GATE_R = 85;
    const GRIP = 240, STEER_RATE = 3.0;
    const COAST = 22, GRASS_CAP = 90, GRASS_DRAG = 340;
    const COLORS = ["#3b82f6", "#f97316", "#22c55e"];
    const STEP = 1000 / 120;
    const TAU = Math.PI * 2;

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const wrapA = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
    const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };

    /* ---------------- curated tracks (semua dijamin completable) ---------------- */
    const TRACKS = [
        { id: "oval", name: "Oval", pts: [[250, 440], [440, 440], [630, 440], [720, 415], [786, 350], [810, 260], [786, 170], [720, 105], [630, 80], [440, 80], [250, 80], [160, 105], [94, 170], [70, 260], [94, 350], [160, 415]] },
        { id: "club", name: "Club", pts: [[180, 430], [460, 450], [700, 430], [780, 330], [770, 190], [660, 110], [430, 90], [220, 110], [110, 210], [100, 340]] },
        { id: "kidney", name: "Kidney", pts: [[240, 450], [440, 455], [640, 450], [790, 370], [810, 260], [770, 150], [620, 90], [440, 170], [260, 90], [110, 150], [70, 260], [90, 370]] },
        { id: "chicane", name: "Chicane", pts: [[160, 430], [440, 455], [700, 430], [790, 300], [740, 150], [600, 95], [450, 150], [300, 95], [160, 150], [90, 300]] },
        { id: "delta", name: "Delta", pts: [[440, 455], [660, 430], [790, 300], [700, 140], [440, 80], [180, 140], [90, 300], [220, 430]] },
    ];
    const TRACK_IDS = TRACKS.map((t) => t.id);
    const trackCache = {};

    /* ---------------- campaign: 100 handcrafted levels + endless 101+ ---------------- */
    const CAMPAIGN_SCHEMA_VERSION = 1;
    const PROGRESS_KEY = "circuitSprintCampaign_v1";
    const CAMPAIGN_LEVELS = 100;

const LEVELS = [
  {id:1,name:"L1 Oval",track:{id:"t1",name:"Oval",pts:[[242,434],[440,440],[638,446],[718,413],[792,354],[800,256],[790,172],[714,99],[632,80],[432,86],[250,78],[168,109],[92,166],[80,262],[90,344],[164,415]]},laps:3,rivals:[{name:"Rival A",top:200,skill:0.55},{name:"Rival B",top:190,skill:0.5}],targetTime:62.0,targetPos:3,weather:"clear",obstacle:"none"},
  {id:2,name:"L2 Club",track:{id:"t2",name:"Club",pts:[[174,428],[462,454],[692,426],[780,332],[778,184],[658,110],[436,96],[216,108],[114,214],[94,336]]},laps:3,rivals:[{name:"Rival A",top:201,skill:0.553},{name:"Rival B",top:191,skill:0.503}],targetTime:61.7,targetPos:3,weather:"clear",obstacle:"none"},
  {id:3,name:"L3 Kidney",track:{id:"t3",name:"Kidney",pts:[[236,452],[444,449],[634,450],[792,376],[800,258],[770,154],[628,86],[438,172],[266,84],[106,150],[80,266],[84,368]]},laps:3,rivals:[{name:"Rival A",top:201,skill:0.556},{name:"Rival B",top:191,skill:0.506}],targetTime:61.4,targetPos:3,weather:"clear",obstacle:"cones"},
  {id:4,name:"L4 Chicane",track:{id:"t4",name:"Chicane",pts:[[158,436],[446,453],[696,434],[794,296],[734,152],[602,89],[442,150],[300,101],[168,148],[88,304]]},laps:3,rivals:[{name:"Rival A",top:202,skill:0.559},{name:"Rival B",top:192,skill:0.509}],targetTime:61.1,targetPos:3,weather:"breeze",obstacle:"oil"},
  {id:5,name:"L5 Delta",track:{id:"t5",name:"Delta",pts:[[440,451],[668,432],[788,294],[706,140],[436,86],[184,138],[84,304],[222,426]]},laps:3,rivals:[{name:"Rival A",top:202,skill:0.562},{name:"Rival B",top:192,skill:0.512}],targetTime:60.8,targetPos:3,weather:"dusk",obstacle:"none"},
  {id:6,name:"L6 Sweep",track:{id:"t6",name:"Sweep",pts:[[152,420],[342,456],[560,448],[748,414],[798,296],[786,182],[646,94],[454,80],[244,106],[122,178],[82,304]]},laps:3,rivals:[{name:"Rival A",top:203,skill:0.565},{name:"Rival B",top:193,skill:0.515}],targetTime:60.5,targetPos:3,weather:"clear",obstacle:"cones"},
  {id:7,name:"L7 Hairpin",track:{id:"t7",name:"Hairpin",pts:[[184,444],[354,446],[542,442],[692,394],[780,300],[768,206],[638,128],[526,174],[596,256],[524,332],[354,324],[242,280],[172,206],[200,138],[328,104],[498,86],[686,112],[786,174],[800,280],[764,386],[662,438]]},laps:3,rivals:[{name:"Rival A",top:203,skill:0.568},{name:"Rival B",top:193,skill:0.518}],targetTime:60.2,targetPos:3,weather:"heat",obstacle:"barriers"},
  {id:8,name:"L8 Switchback",track:{id:"t8",name:"Switchback",pts:[[206,414],[356,450],[564,446],[694,378],[762,284],[692,186],[560,152],[448,194],[318,150],[186,196],[116,278],[184,364]]},laps:3,rivals:[{name:"Rival A",top:204,skill:0.571},{name:"Rival B",top:194,skill:0.521}],targetTime:59.9,targetPos:3,weather:"breeze",obstacle:"oil"},
  {id:9,name:"L9 Canyon",track:{id:"t9",name:"Canyon",pts:[[178,428],[338,459],[526,426],[636,457],[764,414],[794,320],[782,226],[692,138],[560,104],[448,126],[318,102],[186,134],[96,230],[104,346]]},laps:3,rivals:[{name:"Rival A",top:204,skill:0.574},{name:"Rival B",top:194,skill:0.524}],targetTime:59.6,targetPos:3,weather:"dusk",obstacle:"cones"},
  {id:10,name:"L10 Ridge",track:{id:"t10",name:"Ridge",pts:[[212,442],[420,444],[628,440],[748,396],[800,288],[776,194],[684,116],[534,92],[402,114],[272,90],[140,136],[98,238],[108,354]]},laps:3,rivals:[{name:"Rival A",top:205,skill:0.577},{name:"Rival B",top:195,skill:0.527}],targetTime:59.3,targetPos:3,weather:"storm",obstacle:"barriers"},
  {id:11,name:"L11 Harbor",track:{id:"t11",name:"Harbor",pts:[[154,426],[302,448],[452,444],[620,451],[768,422],[798,314],[766,220],[656,156],[544,178],[434,144],[342,176],[212,152],[120,224],[118,340]]},laps:3,rivals:[{name:"Rival A",top:206,skill:0.58},{name:"Rival B",top:195,skill:0.53}],targetTime:59.0,targetPos:3,weather:"clear",obstacle:"none"},
  {id:12,name:"L12 Mesa",track:{id:"t12",name:"Mesa",pts:[[196,436],[384,457],[554,434],[722,420],[782,336],[780,218],[698,144],[558,96],[446,122],[316,94],[194,140],[104,236],[122,348]]},laps:3,rivals:[{name:"Rival A",top:206,skill:0.583},{name:"Rival B",top:196,skill:0.533}],targetTime:58.7,targetPos:3,weather:"clear",obstacle:"none"},
  {id:13,name:"L13 Spiral",track:{id:"t13",name:"Spiral",pts:[[148,430],[336,461],[526,443],[704,424],[784,326],[782,232],[692,144],[580,110],[448,146],[318,118],[216,164],[136,246],[154,352],[224,394]]},laps:3,rivals:[{name:"Rival A",top:207,skill:0.586},{name:"Rival B",top:196,skill:0.536}],targetTime:58.4,targetPos:3,weather:"clear",obstacle:"cones"},
  {id:14,name:"L14 Coast",track:{id:"t14",name:"Coast",pts:[[180,444],[368,446],[538,452],[706,424],[786,340],[794,246],[714,148],[602,104],[432,86],[280,112],[168,164],[98,270],[126,366]]},laps:3,rivals:[{name:"Rival A",top:207,skill:0.589},{name:"Rival B",top:197,skill:0.539}],targetTime:58.1,targetPos:3,weather:"breeze",obstacle:"oil"},
  {id:15,name:"L15 Summit",track:{id:"t15",name:"Summit",pts:[[212,424],[382,450],[570,446],[728,408],[788,324],[776,216],[676,142],[564,94],[434,130],[322,106],[192,138],[120,234],[138,336]]},laps:3,rivals:[{name:"Rival A",top:208,skill:0.592},{name:"Rival B",top:197,skill:0.542}],targetTime:57.8,targetPos:3,weather:"dusk",obstacle:"none"},
  {id:16,name:"L16 Valley",track:{id:"t16",name:"Valley",pts:[[174,418],[344,454],[532,436],[682,452],[780,374],[800,280],[758,186],[656,118],[516,154],[444,196],[354,152],[232,114],[122,190],[100,306]]},laps:3,rivals:[{name:"Rival A",top:208,skill:0.595},{name:"Rival B",top:198,skill:0.545}],targetTime:57.5,targetPos:3,weather:"clear",obstacle:"cones"},
  {id:17,name:"L17 Citadel",track:{id:"t17",name:"Citadel",pts:[[446,457],[616,439],[764,400],[794,296],[772,178],[652,114],[520,86],[368,112],[248,174],[226,290],[256,396]]},laps:3,rivals:[{name:"Rival A",top:209,skill:0.598},{name:"Rival B",top:198,skill:0.548}],targetTime:57.2,targetPos:3,weather:"heat",obstacle:"barriers"},
  {id:18,name:"L18 Dune",track:{id:"t18",name:"Dune",pts:[[168,436],[338,453],[526,444],[676,446],[784,392],[794,284],[762,190],[642,126],[500,98],[358,124],[218,96],[126,172],[86,274],[114,370]]},laps:3,rivals:[{name:"Rival A",top:209,skill:0.601},{name:"Rival B",top:199,skill:0.551}],targetTime:56.9,targetPos:3,weather:"breeze",obstacle:"oil"},
  {id:19,name:"L19 Fjord",track:{id:"t19",name:"Fjord",pts:[[182,436],[370,457],[558,439],[708,420],[796,336],[776,228],[694,154],[564,106],[442,142],[302,104],[190,150],[118,246],[118,348]]},laps:3,rivals:[{name:"Rival A",top:210,skill:0.604},{name:"Rival B",top:199,skill:0.554}],targetTime:56.6,targetPos:3,weather:"dusk",obstacle:"cones"},
  {id:20,name:"L20 Apex",track:{id:"t20",name:"Apex",pts:[[224,440],[432,461],[622,438],[760,394],[800,276],[768,172],[666,94],[436,80],[224,106],[104,168],[82,284],[112,386]]},laps:3,rivals:[{name:"Rival A",top:210,skill:0.607},{name:"Rival B",top:200,skill:0.557}],targetTime:56.3,targetPos:3,weather:"storm",obstacle:"barriers"},
  {id:21,name:"L21 Oval II",track:{id:"t21",name:"Oval II",pts:[[240,435],[431,442],[602,465],[698,438],[756,382],[794,297],[786,194],[717,127],[642,85],[449,76],[276,70],[178,76],[118,144],[80,227],[102,328],[169,393]]},laps:3,rivals:[{name:"Rival A",top:214,skill:0.61},{name:"Rival B",top:202,skill:0.56}],targetTime:60.0,targetPos:3,weather:"clear",obstacle:"none"},
  {id:22,name:"L22 Club II",track:{id:"t22",name:"Club II",pts:[[176,409],[451,459],[672,464],[764,359],[756,219],[664,119],[436,85],[241,80],[136,181],[107,321]]},laps:3,rivals:[{name:"Rival A",top:215,skill:0.613},{name:"Rival B",top:203,skill:0.563}],targetTime:59.7,targetPos:3,weather:"clear",obstacle:"none"},
  {id:23,name:"L23 Kidney II",track:{id:"t23",name:"Kidney II",pts:[[234,438],[433,466],[615,469],[772,406],[790,285],[768,174],[619,105],[449,164],[273,73],[133,115],[94,231],[94,339]]},laps:3,rivals:[{name:"Rival A",top:215,skill:0.616},{name:"Rival B",top:203,skill:0.566}],targetTime:59.4,targetPos:3,weather:"clear",obstacle:"cones"},
  {id:24,name:"L24 Chicane II",track:{id:"t24",name:"Chicane II",pts:[[161,415],[417,456],[676,458],[780,337],[734,169],[612,106],[454,143],[323,79],[175,117],[104,272]]},laps:3,rivals:[{name:"Rival A",top:216,skill:0.619},{name:"Rival B",top:204,skill:0.569}],targetTime:59.1,targetPos:3,weather:"breeze",obstacle:"oil"},
  {id:25,name:"L25 Delta II",track:{id:"t25",name:"Delta II",pts:[[429,468],[632,452],[774,335],[690,153],[453,76],[208,108],[100,272],[222,424]]},laps:3,rivals:[{name:"Rival A",top:216,skill:0.622},{name:"Rival B",top:204,skill:0.572}],targetTime:58.8,targetPos:3,weather:"dusk",obstacle:"none"},
  {id:26,name:"L26 Sweep II",track:{id:"t26",name:"Sweep II",pts:[[156,397],[335,451],[544,461],[710,440],[784,338],[763,203],[653,115],[471,70],[268,80],[146,145],[98,272]]},laps:3,rivals:[{name:"Rival A",top:217,skill:0.625},{name:"Rival B",top:205,skill:0.575}],targetTime:58.5,targetPos:3,weather:"clear",obstacle:"cones"},
  {id:27,name:"L27 Hairpin II",track:{id:"t27",name:"Hairpin II",pts:[[185,425],[347,456],[528,452],[674,430],[767,326],[745,227],[644,135],[516,174],[593,280],[519,337],[356,330],[253,260],[192,178],[223,109],[331,84],[512,94],[673,123],[781,210],[800,308],[744,414],[643,459]]},laps:3,rivals:[{name:"Rival A",top:217,skill:0.628},{name:"Rival B",top:205,skill:0.578}],targetTime:58.2,targetPos:3,weather:"heat",obstacle:"barriers"},
  {id:28,name:"L28 Switchback II",track:{id:"t28",name:"Switchback II",pts:[[190,410],[349,446],[549,459],[678,400],[750,308],[690,215],[567,154],[439,202],[335,132],[188,167],[132,248],[192,342]]},laps:3,rivals:[{name:"Rival A",top:218,skill:0.631},{name:"Rival B",top:206,skill:0.581}],targetTime:57.9,targetPos:3,weather:"breeze",obstacle:"oil"},
  {id:29,name:"L29 Canyon II",track:{id:"t29",name:"Canyon II",pts:[[162,408],[332,453],[495,449],[617,470],[742,456],[778,349],[774,248],[694,151],[571,104],[444,131],[339,82],[192,118],[116,197],[117,317]]},laps:3,rivals:[{name:"Rival A",top:218,skill:0.634},{name:"Rival B",top:206,skill:0.584}],targetTime:57.6,targetPos:3,weather:"dusk",obstacle:"cones"},
  {id:30,name:"L30 Ridge II",track:{id:"t30",name:"Ridge II",pts:[[211,426],[410,460],[592,458],[729,422],[774,315],[771,215],[688,141],[546,91],[418,115],[296,70],[167,102],[101,204],[119,326]]},laps:3,rivals:[{name:"Rival A",top:219,skill:0.637},{name:"Rival B",top:207,skill:0.587}],targetTime:57.3,targetPos:3,weather:"storm",obstacle:"barriers"},
  {id:31,name:"L31 Harbor II",track:{id:"t31",name:"Harbor II",pts:[[158,404],[297,439],[442,448],[601,470],[728,450],[782,357],[741,241],[659,166],[550,179],[448,135],[357,174],[233,126],[140,207],[112,311]]},laps:3,rivals:[{name:"Rival A",top:220,skill:0.64},{name:"Rival B",top:207,skill:0.59}],targetTime:57.0,targetPos:2,weather:"clear",obstacle:"none"},
  {id:32,name:"L32 Mesa II",track:{id:"t32",name:"Mesa II",pts:[[196,432],[376,456],[539,461],[701,445],[765,364],[772,240],[683,156],[569,110],[443,112],[337,88],[218,110],[124,204],[133,321]]},laps:3,rivals:[{name:"Rival A",top:220,skill:0.643},{name:"Rival B",top:208,skill:0.593}],targetTime:56.7,targetPos:2,weather:"clear",obstacle:"none"},
  {id:33,name:"L33 Spiral II",track:{id:"t33",name:"Spiral II",pts:[[151,408],[312,455],[512,454],[684,447],[767,368],[773,255],[693,171],[590,112],[444,137],[338,99],[220,137],[154,231],[164,328],[226,392]]},laps:3,rivals:[{name:"Rival A",top:221,skill:0.646},{name:"Rival B",top:208,skill:0.596}],targetTime:56.4,targetPos:2,weather:"clear",obstacle:"cones"},
  {id:34,name:"L34 Coast II",track:{id:"t34",name:"Coast II",pts:[[181,425],[343,456],[523,463],[668,462],[768,368],[784,270],[714,164],[611,107],[449,90],[302,90],[173,148],[116,238],[118,339]]},laps:3,rivals:[{name:"Rival A",top:221,skill:0.649},{name:"Rival B",top:209,skill:0.599}],targetTime:56.1,targetPos:2,weather:"breeze",obstacle:"oil"},
  {id:35,name:"L35 Summit II",track:{id:"t35",name:"Summit II",pts:[[213,421],[374,448],[554,460],[690,433],[772,352],[751,251],[679,154],[575,108],[448,121],[343,86],[215,109],[140,203],[132,323]]},laps:3,rivals:[{name:"Rival A",top:222,skill:0.652},{name:"Rival B",top:209,skill:0.602}],targetTime:55.8,targetPos:2,weather:"dusk",obstacle:"none"},
  {id:36,name:"L36 Valley II",track:{id:"t36",name:"Valley II",pts:[[177,398],[337,449],[518,460],[661,470],[760,417],[777,307],[754,206],[644,126],[525,153],[453,204],[370,137],[256,102],[145,157],[116,276]]},laps:3,rivals:[{name:"Rival A",top:222,skill:0.655},{name:"Rival B",top:210,skill:0.605}],targetTime:55.5,targetPos:2,weather:"clear",obstacle:"cones"},
  {id:37,name:"L37 Citadel II",track:{id:"t37",name:"Citadel II",pts:[[417,460],[598,470],[744,428],[780,323],[768,199],[658,123],[533,96],[369,96],[266,165],[219,268],[258,382]]},laps:3,rivals:[{name:"Rival A",top:223,skill:0.658},{name:"Rival B",top:210,skill:0.608}],targetTime:55.2,targetPos:2,weather:"heat",obstacle:"barriers"},
  {id:38,name:"L38 Dune II",track:{id:"t38",name:"Dune II",pts:[[153,415],[332,447],[494,453],[655,470],[764,421],[780,325],[758,210],[648,134],[514,93],[358,107],[243,82],[132,138],[104,256],[124,342]]},laps:3,rivals:[{name:"Rival A",top:223,skill:0.661},{name:"Rival B",top:211,skill:0.611}],targetTime:54.9,targetPos:2,weather:"breeze",obstacle:"oil"},
  {id:39,name:"L39 Fjord II",track:{id:"t39",name:"Fjord II",pts:[[183,431],[362,455],[525,465],[688,444],[761,364],[767,251],[696,166],[574,121],[456,133],[323,98],[214,121],[120,214],[129,321]]},laps:3,rivals:[{name:"Rival A",top:224,skill:0.664},{name:"Rival B",top:211,skill:0.614}],targetTime:54.6,targetPos:2,weather:"dusk",obstacle:"cones"},
  {id:40,name:"L40 Apex II",track:{id:"t40",name:"Apex II",pts:[[223,426],[421,464],[604,457],[741,421],[777,317],[765,192],[655,116],[453,70],[249,78],[129,133],[100,251],[120,374]]},laps:3,rivals:[{name:"Rival A",top:224,skill:0.667},{name:"Rival B",top:212,skill:0.617}],targetTime:54.3,targetPos:2,weather:"storm",obstacle:"barriers"},
  {id:41,name:"L41 Oval III",track:{id:"t41",name:"Oval III",pts:[[256,443],[462,437],[648,416],[748,392],[800,319],[800,237],[787,146],[721,95],[616,83],[426,87],[238,106],[136,128],[81,199],[80,279],[91,368],[155,431]]},laps:3,rivals:[{name:"Rival A",top:228,skill:0.67},{name:"Rival B",top:214,skill:0.62}],targetTime:58.0,targetPos:2,weather:"clear",obstacle:"none"},
  {id:42,name:"L42 Club III",track:{id:"t42",name:"Club III",pts:[[185,443],[466,435],[722,405],[800,298],[775,172],[663,109],[413,97],[205,137],[88,230],[95,361]]},laps:3,rivals:[{name:"Rival A",top:229,skill:0.673},{name:"Rival B",top:215,skill:0.623}],targetTime:57.7,targetPos:2,weather:"clear",obstacle:"none"},
  {id:43,name:"L43 Kidney III",track:{id:"t43",name:"Kidney III",pts:[[251,448],[449,445],[664,433],[800,339],[800,239],[782,130],[613,89],[440,169],[237,111],[94,183],[80,283],[87,391]]},laps:3,rivals:[{name:"Rival A",top:229,skill:0.676},{name:"Rival B",top:215,skill:0.626}],targetTime:57.4,targetPos:2,weather:"clear",obstacle:"cones"},
  {id:44,name:"L44 Chicane III",track:{id:"t44",name:"Chicane III",pts:[[168,438],[451,449],[726,399],[800,276],[746,130],[586,93],[442,162],[291,111],[140,179],[86,317]]},laps:3,rivals:[{name:"Rival A",top:230,skill:0.679},{name:"Rival B",top:216,skill:0.629}],targetTime:57.1,targetPos:2,weather:"breeze",obstacle:"oil"},
  {id:45,name:"L45 Delta III",track:{id:"t45",name:"Delta III",pts:[[463,447],[678,400],[800,274],[697,135],[430,87],[155,167],[82,317],[216,438]]},laps:3,rivals:[{name:"Rival A",top:230,skill:0.682},{name:"Rival B",top:216,skill:0.632}],targetTime:56.8,targetPos:2,weather:"dusk",obstacle:"none"},
  {id:46,name:"L46 Sweep III",track:{id:"t46",name:"Sweep III",pts:[[143,437],[361,444],[586,436],[760,379],[800,276],[783,155],[650,95],[431,95],[233,119],[94,210],[80,317]]},laps:3,rivals:[{name:"Rival A",top:231,skill:0.685},{name:"Rival B",top:217,skill:0.635}],targetTime:56.5,targetPos:2,weather:"clear",obstacle:"cones"},
  {id:47,name:"L47 Hairpin III",track:{id:"t47",name:"Hairpin III",pts:[[177,444],[372,447],[548,418],[720,375],[800,281],[766,180],[644,127],[513,166],[610,252],[522,315],[364,331],[226,298],[165,218],[190,166],[302,113],[496,97],[674,96],[800,161],[800,260],[794,350],[673,420]]},laps:3,rivals:[{name:"Rival A",top:231,skill:0.688},{name:"Rival B",top:217,skill:0.638}],targetTime:56.2,targetPos:2,weather:"heat",obstacle:"barriers"},
  {id:48,name:"L48 Switchback III",track:{id:"t48",name:"Switchback III",pts:[[199,427],[374,451],[571,420],[721,361],[766,254],[704,178],[564,142],[434,203],[314,170],[161,209],[113,304],[172,368]]},laps:3,rivals:[{name:"Rival A",top:232,skill:0.691},{name:"Rival B",top:218,skill:0.641}],targetTime:55.9,targetPos:2,weather:"breeze",obstacle:"oil"},
  {id:49,name:"L49 Canyon III",track:{id:"t49",name:"Canyon III",pts:[[171,443],[357,448],[532,418],[666,426],[777,390],[800,299],[781,197],[701,133],[561,96],[429,139],[310,111],[157,163],[89,260],[87,357]]},laps:3,rivals:[{name:"Rival A",top:232,skill:0.694},{name:"Rival B",top:218,skill:0.644}],targetTime:55.6,targetPos:2,weather:"dusk",obstacle:"cones"},
  {id:50,name:"L50 Ridge III",track:{id:"t50",name:"Ridge III",pts:[[225,439],[441,441],[638,425],[777,361],[800,269],[791,167],[673,114],[534,86],[380,130],[262,116],[128,154],[80,269],[110,363]]},laps:3,rivals:[{name:"Rival A",top:233,skill:0.697},{name:"Rival B",top:219,skill:0.647}],targetTime:55.3,targetPos:2,weather:"storm",obstacle:"barriers"},
  {id:51,name:"L51 Harbor III",track:{id:"t51",name:"Harbor III",pts:[[163,428],[301,453],[474,425],[649,435],[781,384],[800,293],[765,207],[664,139],[532,181],[434,142],[323,193],[204,165],[114,252],[101,364]]},laps:4,rivals:[{name:"Rival A",top:234,skill:0.7},{name:"Rival B",top:219,skill:0.65}],targetTime:73.0,targetPos:2,weather:"clear",obstacle:"none"},
  {id:52,name:"L52 Mesa III",track:{id:"t52",name:"Mesa III",pts:[[208,448],[386,443],[579,422],[735,399],[800,301],[797,203],[689,126],[559,102],[426,121],[308,117],[166,169],[98,251],[106,370]]},laps:4,rivals:[{name:"Rival A",top:234,skill:0.703},{name:"Rival B",top:220,skill:0.653}],targetTime:72.7,targetPos:2,weather:"clear",obstacle:"none"},
  {id:53,name:"L53 Spiral III",track:{id:"t53",name:"Spiral III",pts:[[158,447],[336,450],[551,433],[716,390],[800,305],[782,203],[702,138],[582,115],[430,144],[312,140],[191,176],[132,272],[140,359],[234,406]]},laps:4,rivals:[{name:"Rival A",top:235,skill:0.706},{name:"Rival B",top:220,skill:0.656}],targetTime:72.4,targetPos:2,weather:"clear",obstacle:"cones"},
  {id:54,name:"L54 Coast III",track:{id:"t54",name:"Coast III",pts:[[191,444],[368,447],[564,428],[718,403],[800,318],[796,216],[725,141],[586,94],[428,101],[271,123],[141,194],[94,298],[112,374]]},laps:4,rivals:[{name:"Rival A",top:235,skill:0.709},{name:"Rival B",top:221,skill:0.659}],targetTime:72.1,targetPos:2,weather:"breeze",obstacle:"oil"},
  {id:55,name:"L55 Summit III",track:{id:"t55",name:"Summit III",pts:[[205,437],[402,449],[596,420],[740,388],[800,289],[775,202],[684,125],[547,100],[433,143],[296,115],[182,166],[114,248],[122,358]]},laps:4,rivals:[{name:"Rival A",top:236,skill:0.712},{name:"Rival B",top:221,skill:0.662}],targetTime:71.8,targetPos:2,weather:"dusk",obstacle:"none"},
  {id:56,name:"L56 Valley III",track:{id:"t56",name:"Valley III",pts:[[166,433],[363,442],[538,426],[714,417],[800,351],[800,261],[773,161],[644,118],[519,147],[430,205],[352,155],[204,141],[113,220],[99,319]]},laps:4,rivals:[{name:"Rival A",top:236,skill:0.715},{name:"Rival B",top:222,skill:0.665}],targetTime:71.5,targetPos:2,weather:"clear",obstacle:"cones"},
  {id:57,name:"L57 Citadel III",track:{id:"t57",name:"Citadel III",pts:[[451,439],[644,423],[776,377],[800,263],[769,166],[657,99],[519,96],[344,117],[243,196],[210,309],[267,393]]},laps:4,rivals:[{name:"Rival A",top:237,skill:0.718},{name:"Rival B",top:222,skill:0.668}],targetTime:71.2,targetPos:2,weather:"heat",obstacle:"barriers"},
  {id:58,name:"L58 Dune III",track:{id:"t58",name:"Dune III",pts:[[160,438],[357,456],[532,421],[707,426],[796,355],[800,265],[759,179],[648,112],[499,108],[334,130],[206,125],[97,190],[82,302],[100,392]]},laps:4,rivals:[{name:"Rival A",top:237,skill:0.721},{name:"Rival B",top:223,skill:0.671}],targetTime:70.9,targetPos:2,weather:"breeze",obstacle:"oil"},
  {id:59,name:"L59 Fjord III",track:{id:"t59",name:"Fjord III",pts:[[194,449],[390,443],[566,428],[738,400],[800,301],[794,213],[686,135],[566,111],[424,140],[294,126],[181,179],[94,261],[120,370]]},laps:4,rivals:[{name:"Rival A",top:238,skill:0.724},{name:"Rival B",top:223,skill:0.674}],targetTime:70.6,targetPos:2,weather:"dusk",obstacle:"cones"},
  {id:60,name:"L60 Apex III",track:{id:"t60",name:"Apex III",pts:[[237,450],[436,443],[650,422],[789,358],[800,257],[782,147],[652,94],[430,95],[194,121],[94,200],[80,299],[118,406]]},laps:4,rivals:[{name:"Rival A",top:238,skill:0.727},{name:"Rival B",top:224,skill:0.677}],targetTime:70.3,targetPos:2,weather:"storm",obstacle:"barriers"},
  {id:61,name:"L61 Oval IV",track:{id:"t61",name:"Oval IV",pts:[[251,421],[414,452],[596,467],[670,458],[746,405],[786,305],[764,213],[719,129],[629,97],[464,70],[280,70],[204,70],[126,119],[102,217],[122,307],[165,389]]},laps:4,rivals:[{name:"Rival A",top:242,skill:0.73},{name:"Rival B",top:226,skill:0.68}],targetTime:74.0,targetPos:1,weather:"clear",obstacle:"none"},
  {id:62,name:"L62 Club IV",track:{id:"t62",name:"Club IV",pts:[[190,406],[433,468],[663,470],[737,381],[751,224],[649,132],[449,74],[264,75],[142,172],[127,299]]},laps:4,rivals:[{name:"Rival A",top:243,skill:0.733},{name:"Rival B",top:227,skill:0.683}],targetTime:73.7,targetPos:1,weather:"clear",obstacle:"none"},
  {id:63,name:"L63 Kidney IV",track:{id:"t63",name:"Kidney IV",pts:[[245,439],[417,462],[608,470],[743,414],[782,307],[748,192],[625,102],[442,170],[295,70],[159,104],[100,207],[114,331]]},laps:4,rivals:[{name:"Rival A",top:243,skill:0.736},{name:"Rival B",top:227,skill:0.686}],targetTime:73.4,targetPos:1,weather:"clear",obstacle:"cones"},
  {id:64,name:"L64 Chicane IV",track:{id:"t64",name:"Chicane IV",pts:[[158,397],[419,466],[667,470],[754,345],[732,187],[601,102],[465,148],[325,70],[198,108],[108,264]]},laps:4,rivals:[{name:"Rival A",top:244,skill:0.739},{name:"Rival B",top:228,skill:0.689}],targetTime:73.1,targetPos:1,weather:"breeze",obstacle:"oil"},
  {id:65,name:"L65 Delta IV",track:{id:"t65",name:"Delta IV",pts:[[413,464],[624,470],[748,343],[690,169],[468,70],[214,101],[122,264],[216,409]]},laps:4,rivals:[{name:"Rival A",top:244,skill:0.742},{name:"Rival B",top:228,skill:0.692}],targetTime:72.8,targetPos:1,weather:"dusk",obstacle:"none"},
  {id:66,name:"L66 Sweep IV",track:{id:"t66",name:"Sweep IV",pts:[[154,393],[341,443],[522,470],[700,462],[757,346],[759,223],[658,114],[467,73],[291,70],[153,135],[120,264]]},laps:4,rivals:[{name:"Rival A",top:245,skill:0.745},{name:"Rival B",top:229,skill:0.695}],targetTime:72.5,targetPos:1,weather:"clear",obstacle:"cones"},
  {id:67,name:"L67 Hairpin IV",track:{id:"t67",name:"Hairpin IV",pts:[[180,423],[352,448],[508,466],[666,436],[740,347],[741,232],[629,149],[523,181],[594,278],[503,348],[365,320],[251,258],[213,158],[228,103],[350,83],[506,86],[676,137],[776,216],[774,330],[734,423],[617,470]]},laps:4,rivals:[{name:"Rival A",top:245,skill:0.748},{name:"Rival B",top:229,skill:0.698}],targetTime:72.2,targetPos:1,weather:"heat",obstacle:"barriers"},
  {id:68,name:"L68 Switchback IV",track:{id:"t68",name:"Switchback IV",pts:[[204,394],[354,452],[528,459],[670,419],[726,327],[690,218],[555,163],[448,192],[334,131],[210,147],[154,241],[190,338]]},laps:4,rivals:[{name:"Rival A",top:246,skill:0.751},{name:"Rival B",top:230,skill:0.701}],targetTime:71.9,targetPos:1,weather:"breeze",obstacle:"oil"},
  {id:69,name:"L69 Canyon IV",track:{id:"t69",name:"Canyon IV",pts:[[177,404],[319,459],[494,447],[609,470],[713,465],[768,371],[751,255],[694,167],[561,113],[457,121],[340,81],[216,97],[141,188],[119,295]]},laps:4,rivals:[{name:"Rival A",top:246,skill:0.754},{name:"Rival B",top:230,skill:0.704}],targetTime:71.6,targetPos:1,weather:"dusk",obstacle:"cones"},
  {id:70,name:"L70 Ridge IV",track:{id:"t70",name:"Ridge IV",pts:[[223,425],[394,453],[586,470],[701,430],[766,337],[766,235],[673,141],[556,98],[415,103],[317,70],[175,79],[125,194],[121,319]]},laps:4,rivals:[{name:"Rival A",top:247,skill:0.757},{name:"Rival B",top:231,skill:0.707}],targetTime:71.3,targetPos:1,weather:"storm",obstacle:"barriers"},
  {id:71,name:"L71 Harbor IV",track:{id:"t71",name:"Harbor IV",pts:[[173,387],[287,442],[442,458],[577,470],[717,470],[754,365],[736,261],[661,166],[538,189],[459,140],[353,162],[255,120],[145,184],[132,304]]},laps:4,rivals:[{name:"Rival A",top:248,skill:0.76},{name:"Rival B",top:231,skill:0.71}],targetTime:71.0,targetPos:1,weather:"clear",obstacle:"none"},
  {id:72,name:"L72 Mesa IV",track:{id:"t72",name:"Mesa IV",pts:[[209,417],[362,461],[536,461],[674,466],[756,372],[749,261],[684,172],[559,105],[456,117],[356,73],[223,104],[148,181],[134,314]]},laps:4,rivals:[{name:"Rival A",top:248,skill:0.763},{name:"Rival B",top:232,skill:0.713}],targetTime:70.7,targetPos:1,weather:"clear",obstacle:"none"},
  {id:73,name:"L73 Spiral IV",track:{id:"t73",name:"Spiral IV",pts:[[149,404],[318,445],[510,466],[658,467],[758,376],[750,276],[693,173],[578,122],[455,128],[338,98],[241,131],[175,209],[163,322],[239,377]]},laps:4,rivals:[{name:"Rival A",top:249,skill:0.766},{name:"Rival B",top:232,skill:0.716}],targetTime:70.4,targetPos:1,weather:"clear",obstacle:"cones"},
  {id:74,name:"L74 Coast IV",track:{id:"t74",name:"Coast IV",pts:[[176,423],[348,448],[503,470],[659,468],[759,390],[760,277],[714,179],[600,118],[462,79],[304,86],[196,126],[120,229],[136,319]]},laps:4,rivals:[{name:"Rival A",top:249,skill:0.769},{name:"Rival B",top:233,skill:0.719}],targetTime:70.1,targetPos:1,weather:"breeze",obstacle:"oil"},
  {id:75,name:"L75 Summit IV",track:{id:"t75",name:"Summit IV",pts:[[207,405],[378,456],[533,460],[681,453],[745,373],[745,258],[681,169],[565,103],[461,125],[344,71],[238,103],[145,194],[150,303]]},laps:4,rivals:[{name:"Rival A",top:250,skill:0.772},{name:"Rival B",top:233,skill:0.722}],targetTime:69.8,targetPos:1,weather:"dusk",obstacle:"none"},
  {id:76,name:"L76 Valley IV",track:{id:"t76",name:"Valley IV",pts:[[174,395],[343,455],[499,458],[651,470],[731,426],[769,329],[733,211],[647,139],[534,160],[444,194],[385,138],[259,82],[169,149],[119,253]]},laps:4,rivals:[{name:"Rival A",top:250,skill:0.775},{name:"Rival B",top:234,skill:0.725}],targetTime:69.5,targetPos:1,weather:"clear",obstacle:"cones"},
  {id:77,name:"L77 Citadel IV",track:{id:"t77",name:"Citadel IV",pts:[[419,470],[592,470],[715,450],[772,331],[746,218],[661,136],[526,89],[386,97],[267,148],[236,265],[270,368]]},laps:4,rivals:[{name:"Rival A",top:251,skill:0.778},{name:"Rival B",top:234,skill:0.728}],targetTime:69.2,targetPos:1,weather:"heat",obstacle:"barriers"},
  {id:78,name:"L78 Dune IV",track:{id:"t78",name:"Dune IV",pts:[[168,397],[319,453],[493,465],[647,470],[734,444],[772,333],[736,229],[651,133],[507,99],[375,107],[249,70],[158,128],[126,233],[124,336]]},laps:4,rivals:[{name:"Rival A",top:251,skill:0.781},{name:"Rival B",top:235,skill:0.731}],targetTime:68.9,targetPos:1,weather:"breeze",obstacle:"oil"},
  {id:79,name:"L79 Fjord IV",track:{id:"t79",name:"Fjord IV",pts:[[196,416],[348,460],[522,465],[661,464],[752,372],[762,272],[678,182],[581,117],[449,138],[342,82],[218,115],[143,191],[130,314]]},laps:4,rivals:[{name:"Rival A",top:252,skill:0.784},{name:"Rival B",top:235,skill:0.734}],targetTime:68.6,targetPos:1,weather:"dusk",obstacle:"cones"},
  {id:80,name:"L80 Apex IV",track:{id:"t80",name:"Apex IV",pts:[[234,425],[406,458],[598,470],[712,443],[769,325],[743,211],[659,115],[468,72],[255,70],[154,123],[105,242],[138,354]]},laps:4,rivals:[{name:"Rival A",top:252,skill:0.787},{name:"Rival B",top:236,skill:0.737}],targetTime:68.3,targetPos:1,weather:"storm",obstacle:"barriers"},
  {id:81,name:"L81 Oval V",track:{id:"t81",name:"Oval V",pts:[[267,450],[457,424],[665,413],[748,373],[800,313],[800,220],[797,145],[711,97],[621,74],[429,98],[219,107],[134,145],[80,203],[80,294],[80,381],[163,427]]},laps:4,rivals:[{name:"Rival A",top:256,skill:0.79},{name:"Rival B",top:238,skill:0.74}],targetTime:72.0,targetPos:1,weather:"clear",obstacle:"none"},
  {id:82,name:"L82 Club V",track:{id:"t82",name:"Club V",pts:[[175,437],[481,436],[741,387],[800,293],[786,170],[652,99],[415,108],[186,138],[89,246],[82,360]]},laps:4,rivals:[{name:"Rival A",top:257,skill:0.793},{name:"Rival B",top:239,skill:0.743}],targetTime:71.7,targetPos:1,weather:"clear",obstacle:"none"},
  {id:83,name:"L83 Kidney V",track:{id:"t83",name:"Kidney V",pts:[[243,454],[462,446],[663,415],[800,334],[800,222],[774,130],[618,80],[426,176],[236,126],[80,186],[80,298],[80,390]]},laps:4,rivals:[{name:"Rival A",top:257,skill:0.796},{name:"Rival B",top:239,skill:0.746}],targetTime:71.4,targetPos:1,weather:"clear",obstacle:"cones"},
  {id:84,name:"L84 Chicane V",track:{id:"t84",name:"Chicane V",pts:[[158,447],[464,436],[727,395],[800,259],[737,131],[592,99],[447,156],[273,125],[139,181],[80,332]]},laps:4,rivals:[{name:"Rival A",top:258,skill:0.799},{name:"Rival B",top:240,skill:0.749}],targetTime:71.1,targetPos:1,weather:"breeze",obstacle:"oil"},
  {id:85,name:"L85 Delta V",track:{id:"t85",name:"Delta V",pts:[[458,434],[696,397],[800,271],[706,123],[415,98],[155,170],[80,332],[226,432]]},laps:4,rivals:[{name:"Rival A",top:258,skill:0.802},{name:"Rival B",top:240,skill:0.752}],targetTime:70.8,targetPos:1,weather:"dusk",obstacle:"none"},
  {id:86,name:"L86 Sweep V",track:{id:"t86",name:"Sweep V",pts:[[151,433],[373,448],[584,421],[778,373],[800,258],[794,154],[639,99],[434,91],[215,134],[94,211],[83,332]]},laps:4,rivals:[{name:"Rival A",top:259,skill:0.805},{name:"Rival B",top:241,skill:0.755}],targetTime:70.5,targetPos:1,weather:"clear",obstacle:"cones"},
  {id:87,name:"L87 Hairpin V",track:{id:"t87",name:"Hairpin V",pts:[[187,453],[367,437],[564,417],[737,371],[800,264],[777,178],[633,117],[519,171],[603,239],[534,318],[355,339],[231,295],[167,232],[172,168],[303,125],[482,91],[681,99],[794,159],[800,242],[792,344],[691,402]]},laps:4,rivals:[{name:"Rival A",top:259,skill:0.808},{name:"Rival B",top:241,skill:0.758}],targetTime:70.2,targetPos:1,weather:"heat",obstacle:"barriers"},
  {id:88,name:"L88 Switchback V",track:{id:"t88",name:"Switchback V",pts:[[208,436],[369,441],[587,419],[719,342],[779,251],[715,165],[552,147],[440,210],[298,168],[162,223],[99,304],[178,378]]},laps:4,rivals:[{name:"Rival A",top:260,skill:0.811},{name:"Rival B",top:242,skill:0.761}],targetTime:69.9,targetPos:1,weather:"breeze",obstacle:"oil"},
  {id:89,name:"L89 Canyon V",track:{id:"t89",name:"Canyon V",pts:[[179,438],[351,452],[547,404],[665,422],[796,384],[800,280],[794,195],[710,121],[547,103],[432,134],[293,123],[157,180],[80,262],[92,370]]},laps:4,rivals:[{name:"Rival A",top:260,skill:0.814},{name:"Rival B",top:242,skill:0.764}],targetTime:69.6,targetPos:1,weather:"dusk",obstacle:"cones"},
  {id:90,name:"L90 Ridge V",track:{id:"t90",name:"Ridge V",pts:[[235,447],[437,444],[655,408],[776,355],[800,250],[785,165],[681,102],[520,94],[383,140],[261,116],[108,172],[80,270],[98,375]]},laps:4,rivals:[{name:"Rival A",top:261,skill:0.817},{name:"Rival B",top:243,skill:0.767}],targetTime:69.3,targetPos:1,weather:"storm",obstacle:"barriers"},
  {id:91,name:"L91 Harbor V",track:{id:"t91",name:"Harbor V",pts:[[153,438],[313,445],[488,427],[649,418],[800,378],[800,288],[777,191],[654,142],[540,172],[419,151],[327,189],[204,179],[98,268],[107,363]]},laps:4,rivals:[{name:"Rival A",top:262,skill:0.82},{name:"Rival B",top:243,skill:0.77}],targetTime:69.0,targetPos:1,weather:"clear",obstacle:"none"},
  {id:92,name:"L92 Mesa V",track:{id:"t92",name:"Mesa V",pts:[[200,443],[400,446],[577,421],[753,380],[800,297],[792,187],[697,128],[545,95],[429,131],[291,129],[165,171],[81,267],[112,369]]},laps:4,rivals:[{name:"Rival A",top:262,skill:0.823},{name:"Rival B",top:244,skill:0.773}],targetTime:68.7,targetPos:1,weather:"clear",obstacle:"none"},
  {id:93,name:"L93 Spiral V",track:{id:"t93",name:"Spiral V",pts:[[148,442],[349,455],[548,419],[734,386],[800,287],[795,200],[711,140],[569,106],[433,153],[295,138],[191,190],[117,273],[145,371],[225,415]]},laps:4,rivals:[{name:"Rival A",top:263,skill:0.826},{name:"Rival B",top:244,skill:0.776}],targetTime:68.4,targetPos:1,weather:"clear",obstacle:"cones"},
  {id:94,name:"L94 Coast V",track:{id:"t94",name:"Coast V",pts:[[183,453],[381,437],[561,426],[737,399],[800,300],[800,213],[716,129],[592,99],[430,97],[254,136],[141,208],[80,299],[118,386]]},laps:4,rivals:[{name:"Rival A",top:263,skill:0.829},{name:"Rival B",top:245,skill:0.779}],targetTime:68.1,targetPos:1,weather:"breeze",obstacle:"oil"},
  {id:95,name:"L95 Summit V",track:{id:"t95",name:"Summit V",pts:[[215,445],[415,438],[594,418],[758,369],[800,285],[787,186],[675,127],[551,107],[418,138],[297,127],[182,168],[98,264],[128,357]]},laps:4,rivals:[{name:"Rival A",top:264,skill:0.832},{name:"Rival B",top:245,skill:0.782}],targetTime:67.8,targetPos:1,weather:"dusk",obstacle:"none"},
  {id:96,name:"L96 Valley V",track:{id:"t96",name:"Valley V",pts:[[174,429],[357,446],[554,412],[732,413],[800,345],[800,243],[765,160],[651,107],[507,153],[436,198],[336,166],[204,156],[114,222],[84,333]]},laps:4,rivals:[{name:"Rival A",top:264,skill:0.835},{name:"Rival B",top:246,skill:0.785}],targetTime:67.5,targetPos:1,weather:"clear",obstacle:"cones"},
  {id:97,name:"L97 Citadel V",track:{id:"t97",name:"Citadel V",pts:[[464,440],[644,420],[794,358],[800,258],[779,151],[664,103],[505,89],[345,129],[227,209],[215,306],[258,401]]},laps:4,rivals:[{name:"Rival A",top:265,skill:0.838},{name:"Rival B",top:246,skill:0.788}],targetTime:67.2,targetPos:1,weather:"heat",obstacle:"barriers"},
  {id:98,name:"L98 Dune V",track:{id:"t98",name:"Dune V",pts:[[168,447],[351,446],[548,421],[707,407],[800,348],[800,260],[770,163],[655,115],[485,103],[336,141],[187,127],[97,206],[80,317],[106,390]]},laps:4,rivals:[{name:"Rival A",top:265,skill:0.841},{name:"Rival B",top:247,skill:0.791}],targetTime:66.9,targetPos:1,weather:"breeze",obstacle:"oil"},
  {id:99,name:"L99 Fjord V",track:{id:"t99",name:"Fjord V",pts:[[203,444],[385,447],[582,427],[738,381],[800,297],[789,196],[694,137],[553,103],[427,149],[295,140],[162,180],[96,276],[108,369]]},laps:4,rivals:[{name:"Rival A",top:266,skill:0.844},{name:"Rival B",top:247,skill:0.794}],targetTime:66.6,targetPos:1,weather:"dusk",obstacle:"cones"},
  {id:100,name:"L100 Apex V",track:{id:"t100",name:"Apex V",pts:[[230,444],[451,445],[667,405],[789,352],[800,239],[774,147],[659,98],[415,92],[193,137],[80,203],[80,314],[125,404]]},laps:4,rivals:[{name:"Rival A",top:266,skill:0.847},{name:"Rival B",top:248,skill:0.797}],targetTime:66.3,targetPos:1,weather:"storm",obstacle:"barriers"}
];

    function seededRand(seed) {
        let t = (seed >>> 0) || 1;
        return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
    }
    function genTrackPts(seed) {
        const rnd = seededRand(seed);
        const n = 10 + Math.floor(rnd() * 8);
        const cx = 440, cy = 265, rx = 300 + rnd() * 60, ry = 170 + rnd() * 35;
        const pts = [];
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 - Math.PI / 2;
            const wob = 0.72 + rnd() * 0.38 + Math.sin(a * (2 + Math.floor(rnd() * 3))) * 0.08;
            pts.push([
                Math.round(clamp(cx + Math.cos(a) * rx * wob, 80, 800)),
                Math.round(clamp(cy + Math.sin(a) * ry * wob, 70, 470)),
            ]);
        }
        return pts;
    }
    function generateEndlessLevel(levelNum) {
        const n = Math.max(CAMPAIGN_LEVELS + 1, levelNum | 0);
        const i = n - CAMPAIGN_LEVELS;
        const pts = genTrackPts((n * 2654435761) >>> 0);
        const laps = n < 130 ? 3 : n < 170 ? 4 : 5;
        const targetPos = n < 120 ? 2 : 1;
        const targetTime = Math.round((Math.max(38, 56 - i * 0.12) + (laps - 3) * 18) * 10) / 10;
        const bot1 = Math.min(320, 255 + i * 0.6);
        const bot2 = Math.min(310, 245 + i * 0.55);
        const weathers = ["clear","breeze","dusk","heat","storm"];
        const obstacles = ["none","cones","oil","barriers"];
        return {
            id: n, name: "E" + i + " Endless", endless: true,
            track: { id: "e" + n, name: "Endless " + i, pts },
            laps,
            rivals: [
                { name: "Rival A", top: Math.round(bot1), skill: Math.min(0.99, 0.75 + i * 0.002) },
                { name: "Rival B", top: Math.round(bot2), skill: Math.min(0.97, 0.7 + i * 0.002) },
            ],
            targetTime, targetPos,
            weather: weathers[i % weathers.length],
            obstacle: obstacles[Math.floor(i / 3) % obstacles.length],
        };
    }
    function getLevelDef(levelNum) {
        const n = Math.max(1, levelNum | 0);
        if (n <= CAMPAIGN_LEVELS) return LEVELS[n - 1];
        return generateEndlessLevel(n);
    }
    function loadProgress() {
        try {
            const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
            if (raw && raw.schemaVersion === CAMPAIGN_SCHEMA_VERSION) {
                return { schemaVersion: CAMPAIGN_SCHEMA_VERSION, unlocked: clamp(raw.unlocked | 0, 1, 9999), cleared: Math.max(0, raw.cleared | 0), bestByLevel: raw.bestByLevel && typeof raw.bestByLevel === "object" ? raw.bestByLevel : {} };
            }
        } catch {}
        // Old progress intentionally reset/versioned.
        return { schemaVersion: CAMPAIGN_SCHEMA_VERSION, unlocked: 1, cleared: 0, bestByLevel: {} };
    }
    function saveProgress() {
        try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch {}
    }
    let progress = loadProgress();

    function cr(p0, p1, p2, p3, t) {
        const t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        return { x: f(p0[0], p1[0], p2[0], p3[0]), y: f(p0[1], p1[1], p2[1], p3[1]) };
    }

    function buildTrack(def) {
        const cp = def.pts, n = cp.length, SEG = 26;
        let pts = [];
        for (let i = 0; i < n; i++)
            for (let j = 0; j < SEG; j++)
                pts.push(cr(cp[(i - 1 + n) % n], cp[i], cp[(i + 1) % n], cp[(i + 2) % n], j / SEG));
        pts.reverse(); // balik arah lintasan: balapan searah jarum jam
        // titik start = bagian bawah-tengah lintasan, mengikuti arah jarum jam
        let bi = 0, bd = Infinity;
        pts.forEach((p, i) => { const d = (p.x - 440) ** 2 + (p.y - 462) ** 2; if (d < bd) { bd = d; bi = i; } });
        pts = pts.slice(bi).concat(pts.slice(0, bi));
        const m = pts.length;
        const seg = [], cum = [0];
        for (let i = 0; i < m; i++) { seg.push(Math.hypot(pts[(i + 1) % m].x - pts[i].x, pts[(i + 1) % m].y - pts[i].y)); if (i > 0) cum.push(cum[i - 1] + seg[i - 1]); }
        const L = cum[m - 1] + seg[m - 1];
        const tan = [], curv = [];
        for (let i = 0; i < m; i++) {
            const dx = pts[(i + 1) % m].x - pts[(i - 1 + m) % m].x, dy = pts[(i + 1) % m].y - pts[(i - 1 + m) % m].y;
            const d = Math.hypot(dx, dy) || 1;
            tan.push({ x: dx / d, y: dy / d });
        }
        for (let i = 0; i < m; i++) {
            const da = wrapA(Math.atan2(tan[(i + 1) % m].y, tan[(i + 1) % m].x) - Math.atan2(tan[(i - 1 + m) % m].y, tan[(i - 1 + m) % m].x));
            curv.push(Math.abs(da) / (seg[(i - 1 + m) % m] + seg[i]));
        }
        const idxAt = (s) => { s = ((s % L) + L) % L; let lo = 0, hi = m - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid - 1; } return lo; };
        const gates = [];
        for (let g = 0; g < GATES; g++) gates.push(pts[idxAt((g * L) / GATES)]);
        return { id: def.id, name: def.name, pts, seg, cum, L, m, tan, curv, gates, idxAt };
    }

    function getTrack(id) {
        if (!trackCache[id]) {
            let def = TRACKS.find((t) => t.id === id);
            if (!def) {
                const lvl = LEVELS.find((L) => L.track.id === id);
                if (lvl) def = lvl.track;
            }
            if (!def && /^ed+$/.test(String(id))) {
                const n = parseInt(String(id).slice(1), 10);
                if (n > CAMPAIGN_LEVELS) def = generateEndlessLevel(n).track;
            }
            trackCache[id] = buildTrack(def || TRACKS[0]);
        }
        return trackCache[id];
    }

    function pointAt(T, s) {
        s = ((s % T.L) + T.L) % T.L;
        const i = T.idxAt(s), t = T.seg[i] > 0 ? (s - T.cum[i]) / T.seg[i] : 0;
        const a = T.pts[i], b = T.pts[(i + 1) % T.m];
        const tx = T.tan[i].x, ty = T.tan[i].y;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx, ty, nx: -ty, ny: tx };
    }

    function nearest(T, x, y, hint) {
        let best = Infinity, bi = hint;
        for (let o = -50; o <= 50; o++) {
            const i = (hint + o + T.m) % T.m;
            const d = (T.pts[i].x - x) ** 2 + (T.pts[i].y - y) ** 2;
            if (d < best) { best = d; bi = i; }
        }
        if (best > 19600) for (let i = 0; i < T.m; i++) {
            const d = (T.pts[i].x - x) ** 2 + (T.pts[i].y - y) ** 2;
            if (d < best) { best = d; bi = i; }
        }
        return { i: bi, d: Math.sqrt(best), s: T.cum[bi] };
    }

    /* ---------------- state ---------------- */
    let active = true;
    let state = null;          // canonical (host) / replica (guest)
    let disp = null;           // guest: posisi display yang dihaluskan
    let recvTime = 0;          // guest: waktu terima state terakhir
    let guestCtl = { u: 0, d: 0, s: 0 }; // host: input guest terakhir
    let localCtl = { up: false, down: false, steer: 0 };
    let topSpeed = 0, cheated = false;
    let rafId = 0, lastT = 0, acc = 0, lastPub = 0, lastSend = 0, lastSentKey = "";
    let hiddenTimer = 0;
    let cheatsOpen = false, helpOpen = true, pauseStart = 0; // help selalu tampil lebih dulu saat masuk game
    const frozen = () => !state || state.paused || helpOpen || cheatsOpen;
    const unsubs = [];
    const cheats = { turbo: false, grip: false, grass: false, slow: false, ghost: false, auto: false };
    const keys = new Set();
    const mouse = { down: false, right: false, x: 0, y: 0 };
    const touch = { id: null, ox: 0, oy: 0, x: 0, y: 0, steer: 0, brake: false, second: false };

    const myIdx = () => (online && state && state.seats ? state.seats[playerIndex] : 0);
    const anyCheat = () => Object.values(cheats).some(Boolean);

    function initialState() {
        const lvl = online ? 1 : clamp(progress.unlocked || 1, 1, 9999);
        const def = online ? null : getLevelDef(lvl);
        return {
            v: 2, phase: "setup", track: def ? def.track.id : "oval", pick: def ? def.track.id : "oval",
            seats: online ? [0, 1] : [0],
            names: online ? [String(playerName).slice(0, 18), "Guest"] : ["You"],
            karts: [], countMs: 0, raceMs: 0, results: null, paused: false,
            levelNum: lvl, levelDef: def, laps: def ? def.laps : LAPS, cleared: false,
        };
    }

    function makeKarts() {
        const T = getTrack(state.track);
        const perm = shuffle([0, 1, 2]);
        state.seats = online ? shuffle([0, 1]) : [0];
        const tops = [260, 260, 260];
        if (online) {
            const bot = [0, 1, 2].find((i) => !state.seats.includes(i));
            tops[bot] = 218;
        } else if (state.levelDef && Array.isArray(state.levelDef.rivals)) {
            tops[1] = state.levelDef.rivals[0]?.top ?? 226;
            tops[2] = state.levelDef.rivals[1]?.top ?? 213;
        } else {
            tops[1] = 226; tops[2] = 213;
        }
        const slots = [[-40, -0.35], [-85, 0.35], [-130, -0.35]];
        return [0, 1, 2].map((i) => {
            const [s, off] = slots[perm[i]];
            const p = pointAt(T, s);
            return {
                x: p.x + p.nx * off * HALF, y: p.y + p.ny * off * HALF,
                h: Math.atan2(p.ty, p.tx), sp: 0, steer: 0,
                lap: 0, gate: 1, idx: T.idxAt(s), s, off: 0, prog: s,
                fin: false, finMs: 0, top: tops[i],
            };
        });
    }

    function kartName(i) {
        if (!online) return i === 0 ? "You" : "Bot " + i;
        const actor = state.seats.indexOf(i);
        return actor >= 0 ? state.names[actor] || "Player" : "Bot";
    }

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "csr",
      boardClass: "csr-board",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["pen"],
        values: { lap: "1/" + LAPS, pos: "–", time: "0.0" },
      },
      info: [
        { key: "level", label: "LVL", value: "1" },
        { key: "track", label: "TRACK", value: "Oval" },
        { key: "spd", label: "SPD", value: "0" },
        { raw: '<span class="gui-chip low" data-hud="target">Target P3</span>' },
        { raw: '<span class="gui-chip low" data-hud="status">Ready</span>' },
        { raw: '<span class="gui-chip low" data-hud="best">Best —</span>' },
        { raw: '<span class="gui-chip"><i class="csr-dot" data-seat-dot></i><b data-seat-name>You</b></span>' },
      ],
      board: { type: "canvas", className: "csr-canvas", width: W, height: H },
      overlays: {
        setup: {
          title: "Campaign",
          headExtra: '<span class="gui-tag" data-hud="mode">Solo</span>',
          body: '<div data-solo-setup><div class="gui-grid" style="grid-template-columns:auto 1fr auto;gap:8px;align-items:center"><button class="gui-btn" type="button" data-lvl="-1">◀</button><div style="text-align:center"><div class="gui-kicker" data-lvl-name>Level 1</div><div class="sub" data-lvl-meta></div></div><button class="gui-btn" type="button" data-lvl="1">▶</button></div><div class="sub" data-lvl-target style="margin-top:8px"></div></div>' +
                '<div class="gui-grid csr-tracks" data-tracks data-online-tracks hidden></div>' +
                '<p class="sub" data-wait hidden>Waiting for host…</p>',
          note: "Best —",
          noteAttrs: ' data-best',
          primary: "Start race", primaryAction: "start", primaryAttrs: ' data-act="start" data-start',
        },
        over: {
          title: '<span data-res-title>P1</span>',
          body: '<div class="gui-stats" data-rows></div>',
          noteAttrs: ' data-res-stats',
          actions: [
            { label: "Next", variant: "gui-primary", attrs: ' data-act="next"' },
            { label: "Retry", attrs: ' data-act="restart"' },
            { label: "Levels", attrs: ' data-act="setup"' },
          ],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          toggles: [["turbo", "Turbo engine"], ["grip", "Perfect grip"], ["grass", "Grass grip"],
                    ["slow", "Slow bots"], ["ghost", "Ghost mode"], ["auto", "Autopilot"]]
            .map(([value, label]) => ({ key: "cheat", value, label })),
          note: "Host only · cheats void the best time",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              '<span class="gui-kbd">↑ / W</span> accelerate · <span class="gui-kbd">↓ / S</span> brake',
              '<span class="gui-kbd">← →</span> / <span class="gui-kbd">A D</span> steer',
              '<span class="gui-kbd">Space</span> brake · mouse click: steer toward cursor + accelerate',
              "Right-click: brake",
            ] },
            { title: "Mobile", items: [
              "Hold and drag on the canvas to steer and accelerate",
              "Drag down or use a second finger to brake",
            ] },
            { title: "Rules", items: [
              "Complete 3 laps, passing all 10 gates in order.",
              "Follow the direction arrows on the track; the pit lane runs outside the start straight.",
              "Best time per circuit is saved locally.",
              "Cheats are host-only and void the best time.",
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });


    const $ = (s) => root.querySelector(s);
    const board = $("[data-board]");
    const canvas = $("[data-canvas]");
    const ctx = canvas.getContext("2d");
    const hud = {
        level: $('[data-hud="level"]'), track: $('[data-hud="track"]'), lap: $('[data-hud="lap"]'), pos: $('[data-hud="pos"]'),
        spd: $('[data-hud="spd"]'), time: $('[data-hud="time"]'), status: $('[data-hud="status"]'),
        target: $('[data-hud="target"]'), best: $('[data-hud="best"]'), mode: $('[data-hud="mode"]'),
    };
    const seatDot = $("[data-seat-dot]"), seatName = $("[data-seat-name]");
    const ovSetup = $('[data-ov="setup"]'), ovOver = $('[data-ov="over"]');
    const ovPause = $('[data-ov="pause"]'), ovCheat = $('[data-ov="cheat"]'), ovHelp = $('[data-ov="help"]');
    const tracksEl = $("[data-tracks]"), bestEl = $("[data-best]");
    const startBtn = $("[data-start]"), waitNote = $("[data-wait]");
    const soloSetup = $("[data-solo-setup]"), onlineTracks = $("[data-online-tracks]");
    const lvlNameEl = $("[data-lvl-name]"), lvlMetaEl = $("[data-lvl-meta]"), lvlTargetEl = $("[data-lvl-target]");
    const resTitle = $("[data-res-title]"), resStats = $("[data-res-stats]"), rowsEl = $("[data-rows]");
    const cheatsBtn = $("[data-cheats]"), pauseBtn = $("[data-pause]"), restartBtn = $("[data-restart]");

    tracksEl.innerHTML =
        TRACKS.map((t) => `<button class="csr-track" type="button" data-track="${t.id}">${t.name}</button>`).join("") +
        `<button class="csr-track" type="button" data-track="random">Random</button>`;

    /* ---------------- canvas / static track layer ---------------- */
    let staticLayer = null, staticDirty = true, staticTrack = "";
    let scale = 1;

    function rr(c, x, y, w, h, r) {
        c.beginPath();
        c.moveTo(x + r, y);
        c.arcTo(x + w, y, x + w, y + h, r);
        c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r);
        c.arcTo(x, y, x + w, y, r);
        c.closePath();
    }

    function fitCanvas() {
        const rect = board.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = Math.max(320, rect.width || W);
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssW * dpr * (H / W));
        scale = canvas.width / W;
        staticDirty = true;
        if (state) render(); // help/pause membekukan loop: gambar ulang setelah resize
    }

    function drawTrackGuides(c, T) {
        // pit lane: jalur paralel di sisi dalam (infiel) dekat garis start.
        // Untuk arah searah jarum jam, normal (nx, ny) mengarah ke dalam lintasan.
        const gap = 5, pitW = 18, offIn = HALF + gap, offOut = offIn + pitW;
        const s0 = -200, s1 = 80, step = 4;
        const inner = [], outer = [];
        for (let s = s0; s <= s1; s += step) {
            const p = pointAt(T, s);
            inner.push({ x: p.x + p.nx * offIn, y: p.y + p.ny * offIn });
            outer.push({ x: p.x + p.nx * offOut, y: p.y + p.ny * offOut });
        }
        c.beginPath();
        c.moveTo(inner[0].x, inner[0].y);
        for (const p of inner) c.lineTo(p.x, p.y);
        for (let i = outer.length - 1; i >= 0; i--) c.lineTo(outer[i].x, outer[i].y);
        c.closePath();
        c.fillStyle = "#2b3440"; c.fill();
        c.lineWidth = 2;
        c.strokeStyle = "#e2e8f0";
        c.beginPath(); inner.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke();
        c.strokeStyle = "#f0b357"; c.lineWidth = 2; c.setLineDash([10, 8]);
        c.beginPath(); outer.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke();
        c.setLineDash([]);
        c.strokeStyle = "#94a3b8"; c.lineWidth = 1.5;
        for (let s = s0 + 24; s < s1 - 12; s += 24) {
            const p = pointAt(T, s);
            c.beginPath();
            c.moveTo(p.x + p.nx * offIn, p.y + p.ny * offIn);
            c.lineTo(p.x + p.nx * offOut, p.y + p.ny * offOut);
            c.stroke();
        }
        c.fillStyle = "#f0b357";
        c.font = "800 10px system-ui, sans-serif";
        c.textAlign = "center"; c.textBaseline = "middle";
        for (const [s, label] of [[-165, "PIT IN"], [45, "PIT OUT"]]) {
            const lp = pointAt(T, s);
            c.save();
            c.translate(lp.x + lp.nx * (offIn + pitW / 2), lp.y + lp.ny * (offIn + pitW / 2));
            let a = Math.atan2(lp.ty, lp.tx);
            if (a > Math.PI / 2 || a < -Math.PI / 2) a += Math.PI; // teks tetap terbaca
            c.rotate(a);
            c.fillText(label, 0, 0);
            c.restore();
        }

        // panah arah maju di sepanjang lintasan (tidak menutup garis start)
        c.fillStyle = "rgba(122,167,255,.55)";
        for (let s = T.L / 20; s < T.L; s += T.L / 10) {
            const p = pointAt(T, s);
            c.save();
            c.translate(p.x, p.y);
            c.rotate(Math.atan2(p.ty, p.tx));
            c.beginPath();
            c.moveTo(11, 0); c.lineTo(-5, -6.5); c.lineTo(-1.5, 0); c.lineTo(-5, 6.5);
            c.closePath(); c.fill();
            c.restore();
        }
    }

    function rebuildStatic() {
        const T = getTrack(state ? state.track : "oval");
        staticLayer = document.createElement("canvas");
        staticLayer.width = canvas.width; staticLayer.height = canvas.height;
        const c = staticLayer.getContext("2d");
        c.setTransform(scale, 0, 0, scale, 0, 0);
        c.fillStyle = "#101418"; c.fillRect(0, 0, W, H);
        const path = new Path2D();
        path.moveTo(T.pts[0].x, T.pts[0].y);
        for (let i = 1; i < T.m; i++) path.lineTo(T.pts[i].x, T.pts[i].y);
        path.closePath();
        c.lineJoin = "round"; c.lineCap = "round";
        c.strokeStyle = "#c9d1d9"; c.lineWidth = HALF * 2 + 6; c.stroke(path);
        c.strokeStyle = "#262c35"; c.lineWidth = HALF * 2; c.stroke(path);
        // curbs hanya di tikungan tajam
        for (let i = 0; i < T.m; i += 2) {
            if (T.curv[i] < 0.0075) continue;
            const p = T.pts[i], t = T.tan[i], nx = -t.y, ny = t.x;
            c.strokeStyle = (i >> 1) % 2 ? "#dc2626" : "#e8ecf2";
            c.lineWidth = 6;
            for (const side of [-1, 1]) {
                const ox = p.x + nx * side * (HALF + 2), oy = p.y + ny * side * (HALF + 2);
                c.beginPath();
                c.moveTo(ox - t.x * T.seg[i], oy - t.y * T.seg[i]);
                c.lineTo(ox + t.x * T.seg[i], oy + t.y * T.seg[i]);
                c.stroke();
            }
        }
        c.strokeStyle = "#ffffff29"; c.lineWidth = 2; c.setLineDash([16, 22]); c.stroke(path); c.setLineDash([]);
        drawTrackGuides(c, T);
        // garis start kotak-kotak
        const sp = pointAt(T, 0);
        c.save();
        c.translate(sp.x, sp.y); c.rotate(Math.atan2(sp.ty, sp.tx));
        for (let col = 0; col < 2; col++) for (let r = 0; r < 8; r++) {
            c.fillStyle = (col + r) % 2 ? "#12161d" : "#eef2f7";
            c.fillRect(-10 + col * 10, -HALF + r * 10, 10, 10);
        }
        c.restore();
        staticDirty = false; staticTrack = T.id;
    }

    function drawKart(k, color, mine, now) {
        if (mine) {
            // penanda pemain: cahaya + cincin tegas mengelilingi mobil
            const pulse = 0.9 + 0.1 * Math.sin(now / 260);
            ctx.save();
            ctx.translate(k.x, k.y);
            ctx.fillStyle = "rgba(122,167,255,.20)";
            ctx.beginPath(); ctx.arc(0, 0, 25 * pulse, 0, TAU); ctx.fill();
            ctx.shadowColor = "#7aa7ff"; ctx.shadowBlur = 12;
            ctx.strokeStyle = "#e8f1ff"; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.arc(0, 0, 22 * pulse, 0, TAU); ctx.stroke();
            ctx.restore();
        }
        ctx.save();
        ctx.translate(k.x, k.y); ctx.rotate(k.h);
        ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.ellipse(1, 3, 15, 8, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = "#0d1117";
        for (const [wx, wy] of [[-11, -9], [-11, 6], [6, -9], [6, 6]]) ctx.fillRect(wx, wy, 6, 3);
        rr(ctx, -13, -7, 26, 14, 5); ctx.fillStyle = color; ctx.fill();
        ctx.strokeStyle = mine ? "#e8f1ff" : "#0b0d10"; ctx.lineWidth = mine ? 2 : 1.5; ctx.stroke();
        rr(ctx, 8, -5, 5, 10, 2); ctx.fillStyle = "rgba(255,255,255,.28)"; ctx.fill();
        rr(ctx, -5, -4, 9, 8, 3); ctx.fillStyle = "rgba(11,13,16,.6)"; ctx.fill();
        ctx.restore();
        if (mine) {
            // label "YOU" + panah penunjuk, tidak ikut berputar bersama mobil
            ctx.save();
            ctx.translate(clamp(k.x, 22, W - 22), clamp(k.y - 22, 24, H - 24));
            ctx.fillStyle = "#7aa7ff";
            ctx.beginPath();
            ctx.moveTo(0, 7); ctx.lineTo(-6, -3); ctx.lineTo(6, -3);
            ctx.closePath(); ctx.fill();
            ctx.font = "700 11px system-ui, sans-serif";
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            rr(ctx, -19, -19, 38, 16, 8);
            ctx.fillStyle = "#7aa7ff"; ctx.fill();
            ctx.strokeStyle = "#0b0d10"; ctx.lineWidth = 1; ctx.stroke();
            ctx.fillStyle = "#0b0d10"; ctx.fillText("YOU", 0, -11);
            ctx.restore();
        }
    }

    /* ---------------- physics + AI ---------------- */
    function playerStats() {
        return {
            max: cheats.turbo ? 330 : 260, accel: cheats.turbo ? 230 : 150,
            brake: 300, grip: cheats.grip ? 560 : GRIP, grassCap: cheats.grass ? 210 : GRASS_CAP,
        };
    }

    function aiControl(k, ki) {
        const T = getTrack(state.track);
        const aim = pointAt(T, k.s + 70 + k.sp * 0.33);
        const t = T.tan[k.idx];
        let shift = Math.sin(k.s * 0.008 + ki * 2.4) * 0.3 * HALF;
        for (const o of state.karts) {
            if (o === k) continue;
            const dx = o.x - k.x, dy = o.y - k.y;
            const fwd = dx * Math.cos(k.h) + dy * Math.sin(k.h);
            const lat = -dx * Math.sin(k.h) + dy * Math.cos(k.h);
            if (fwd > 0 && fwd < 70 && Math.abs(lat) < 26) shift += (lat > 0 ? -1 : 1) * 0.55 * HALF;
        }
        const ax = aim.x - t.y * shift, ay = aim.y + t.x * shift;
        const steer = clamp(wrapA(Math.atan2(ay - k.y, ax - k.x) - k.h) * 2.5, -1, 1);
        let kmax = 1e-4;
        for (let ss = k.s + 15; ss < k.s + 60 + k.sp * 0.55; ss += 15) kmax = Math.max(kmax, T.curv[T.idxAt(ss)]);
        let top = k.top;
        if (!online && ki !== 0) {
            top += clamp((state.karts[0].prog - k.prog) / 60, -12, 14); // rubber-band halus
            if (cheats.slow) top *= 0.72;
        }
        const vT = clamp(Math.sqrt((GRIP * 0.9) / kmax), 95, top);
        return { up: k.sp < vT - 2, down: k.sp > vT + 6, steer };
    }

    function physics(k, ctl, dt, human) {
        const T = getTrack(state.track);
        const st = human ? playerStats() : { max: k.top, accel: 110, brake: 260, grip: GRIP, grassCap: GRASS_CAP };
        k.steer += (ctl.steer - k.steer) * Math.min(1, dt * 12);
        if (ctl.up) k.sp += st.accel * dt; else k.sp -= COAST * dt;
        if (ctl.down) k.sp -= st.brake * dt;
        if (k.sp < 0) k.sp = 0;
        const cap = k.off > HALF ? st.grassCap : st.max;
        if (k.sp > cap) k.sp = Math.max(cap, k.sp - GRASS_DRAG * dt);
        // grip limit: belok terlalu cepat di speed tinggi = understeer (melebar), BUKAN spin
        let w = k.steer * STEER_RATE;
        const wm = st.grip / Math.max(k.sp, 50);
        w = clamp(w, -wm, wm);
        k.h += w * dt;
        k.sp -= Math.abs(w) * k.sp * 0.06 * dt;
        k.x = clamp(k.x + Math.cos(k.h) * k.sp * dt, 12, W - 12);
        k.y = clamp(k.y + Math.sin(k.h) * k.sp * dt, 12, H - 12);
        const nr = nearest(T, k.x, k.y, k.idx);
        k.idx = nr.i; k.off = nr.d; k.s = nr.s;
        const g = T.gates[k.gate];
        if ((k.x - g.x) ** 2 + (k.y - g.y) ** 2 < GATE_R * GATE_R) {
            if (k.gate === 0) {
                k.lap++; k.gate = 1;
                if (k.lap >= (state.laps || LAPS)) { k.fin = true; k.finMs = state.raceMs; }
            } else k.gate = (k.gate + 1) % GATES;
        }
        // ambang 220 mencakup grid yang mulai di belakang garis start (s ≈ -130)
        k.prog = k.lap * T.L + (k.s > T.L - 220 ? k.s - T.L : k.s);
    }

    function stepSim(dt) {
        if (state.phase === "count") {
            state.countMs -= dt * 1000;
            if (state.countMs <= 0) { state.phase = "race"; state.raceMs = 0; publishNow(); syncUI(); }
            return;
        }
        if (state.phase !== "race") return;
        state.raceMs += dt * 1000;
        const my = myIdx();
        const ctls = state.karts.map((k, i) => {
            if (i === my) return !online && cheats.auto ? aiControl(k, i) : localCtl;
            if (online && i === state.seats[1]) return { up: !!guestCtl.u, down: !!guestCtl.d, steer: guestCtl.s };
            return aiControl(k, i);
        });
        state.karts.forEach((k, i) => {
            if (k.fin) return;
            const human = i === my || (online && state.seats.includes(i));
            physics(k, ctls[i], dt, human);
        });
        // tabrakan antar kart
        for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
            if (!online && cheats.ghost && (i === 0 || j === 0)) continue;
            const a = state.karts[i], b = state.karts[j];
            const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
            if (d > 0.01 && d < 30) {
                const push = (30 - d) / 2, ux = dx / d, uy = dy / d;
                a.x += ux * push; a.y += uy * push; b.x -= ux * push; b.y -= uy * push;
                a.sp *= 0.97; b.sp *= 0.97;
            }
        }
        if (state.karts[my].sp > topSpeed) topSpeed = state.karts[my].sp;
        if (state.karts.some((k) => k.fin)) endRace();
    }

    /* ---------------- flow ---------------- */
    function readBest(id) {
        try { const v = parseFloat(localStorage.getItem(META.bestKey + ":" + id)); return isFinite(v) ? v : null; } catch { return null; }
    }
    function saveBest() {
        if (online || cheated || !state) return;
        const my = myIdx();
        const k = state.karts[my];
        if (!k || !k.fin) return;
        const t = k.finMs / 1000;
        try {
            const prev = readBest(state.track);
            if (prev === null || t < prev) localStorage.setItem(META.bestKey + ":" + state.track, t.toFixed(1));
            const all = parseFloat(localStorage.getItem(META.bestKey));
            if (!isFinite(all) || t < all) localStorage.setItem(META.bestKey, t.toFixed(1));
        } catch {}
        // campaign progress
        if (state.levelDef) {
            const ln = state.levelNum | 0;
            const prevBest = progress.bestByLevel[String(ln)];
            if (!isFinite(prevBest) || t < prevBest) progress.bestByLevel[String(ln)] = t;
            if (state.cleared) {
                progress.cleared = Math.max(progress.cleared || 0, ln);
                progress.unlocked = Math.max(progress.unlocked || 1, ln + 1);
            }
            saveProgress();
        }
    }

    function startRace() {
        if (!online) {
            const def = getLevelDef(state.levelNum || 1);
            state.levelDef = def;
            state.laps = def.laps || LAPS;
            state.track = def.track.id;
            state.pick = def.track.id;
            // register dynamic track in cache
            if (!trackCache[def.track.id]) trackCache[def.track.id] = buildTrack(def.track);
        } else {
            state.track = state.pick === "random" ? TRACK_IDS[Math.floor(Math.random() * TRACK_IDS.length)] : state.pick;
            state.laps = LAPS;
            state.levelDef = null;
        }
        state.karts = makeKarts();
        state.phase = "count"; state.countMs = 3000; state.raceMs = 0; state.results = null; state.cleared = false;
        state.paused = false; pauseStart = 0;
        topSpeed = 0; cheated = anyCheat(); acc = 0; lastT = performance.now();
        staticDirty = true;
        publishNow(); syncUI();
    }

    function endRace() {
        state.phase = "over";
        const order = [0, 1, 2].sort((a, b) => {
            const ka = state.karts[a], kb = state.karts[b];
            if (ka.fin && kb.fin) return ka.finMs - kb.finMs;
            if (ka.fin) return -1; if (kb.fin) return 1;
            return kb.prog - ka.prog;
        });
        state.results = { order: order.map((i) => ({ i, ms: state.karts[i].fin ? state.karts[i].finMs : null })) };
        const my = myIdx();
        const pos = order.indexOf(my) + 1;
        const myFin = state.karts[my].fin;
        const myTime = myFin ? state.karts[my].finMs / 1000 : Infinity;
        const def = state.levelDef;
        state.cleared = !online && !!def && myFin && pos <= (def.targetPos || 3) && myTime <= (def.targetTime || 9999);
        saveBest();
        publishNow(); syncUI();
    }

    function toSetup() {
        state.phase = "setup";
        if (!online) {
            state.levelDef = getLevelDef(state.levelNum || 1);
            state.track = state.levelDef.track.id;
            state.laps = state.levelDef.laps || LAPS;
            if (!trackCache[state.track]) trackCache[state.track] = buildTrack(state.levelDef.track);
        }
        state.karts = makeKarts();
        publishNow(); syncUI();
    }

    /* ---------------- networking (pola template) ---------------- */
    function serialize() {
        const r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
        return {
            v: 1, phase: state.phase, track: state.track, pick: state.pick, paused: !!state.paused,
            seats: state.seats, names: state.names,
            countMs: Math.round(state.countMs), raceMs: Math.round(state.raceMs), results: state.results,
            karts: state.karts.map((k) => ({ x: r1(k.x), y: r1(k.y), h: r3(k.h), sp: r1(k.sp), lap: k.lap, gate: k.gate, idx: k.idx, s: r1(k.s), off: r1(k.off), prog: r1(k.prog), fin: k.fin, finMs: Math.round(k.finMs), top: k.top })),
        };
    }
    function publish() { if (online && isHost && active && state) room.publishState(serialize()).catch(console.warn); }
    function publishNow() { lastPub = performance.now(); publish(); }
    function publishThrottled(ts) { if (ts - lastPub >= 100 && state && state.phase !== "setup") { lastPub = ts; publish(); } }

    function applyAction(a, actor) {
        if (!a || typeof a !== "object" || !state) return;
        if (a.t === "input" && actor === 1) { guestCtl = { u: a.u ? 1 : 0, d: a.d ? 1 : 0, s: clamp(+a.s || 0, -1, 1) }; return; }
        if (a.t === "hello" && actor === 1) { state.names[1] = String(a.name || "Guest").slice(0, 18); publishNow(); return; }
        if (a.t === "track" && state.phase === "setup" && (TRACK_IDS.includes(a.id) || a.id === "random")) {
            state.pick = a.id;
            if (a.id !== "random") { state.track = a.id; state.karts = makeKarts(); staticDirty = true; }
            publishNow(); syncUI(); return;
        }
        if (a.t === "pause" && isHost) { togglePause(); return; }
        if (a.t === "start" && state.phase === "setup") { startRace(); return; }
        if (a.t === "restart" && state.phase !== "count") { startRace(); return; }
        if (a.t === "setup" && state.phase === "over") { toSetup(); return; }
    }

    function submitAction(a) {
        if (online && !isHost) { room.sendAction(a).catch(console.warn); return; }
        applyAction(a, playerIndex);
    }

    /* ---------------- input: keyboard + mouse + touch (tanpa virtual button) ---------------- */
    const KEYMAP = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", W: "up", s: "down", S: "down", a: "left", A: "left", d: "right", D: "right", " ": "brake" };

    function onKeyDown(e) {
        if (!active) return;
        const code = e.code || "";
        const ch = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        const hot = (letter, keyCode) => ch === letter || code === keyCode;
        if (hot("h", "KeyH")) { if (!e.repeat) toggleHelp(); e.preventDefault(); return; }
        if (helpOpen) {
            if (!e.repeat && (e.key === "Escape" || e.key === "Enter")) toggleHelp(false);
            e.preventDefault(); return;
        }
        if (hot("c", "KeyC")) { if (!e.repeat) toggleCheats(); e.preventDefault(); return; }
        if (cheatsOpen) {
            if (!e.repeat && (e.key === "Escape" || e.key === "Enter")) toggleCheats(false);
            e.preventDefault(); return;
        }
        if (e.key === "Escape" || hot("p", "KeyP")) { if (!e.repeat) togglePause(); e.preventDefault(); return; }
        if (hot("r", "KeyR")) { if (!e.repeat && state && state.phase !== "count") submitAction({ t: "restart" }); e.preventDefault(); return; }
        if (e.key === "Enter" && state && !e.repeat) {
            if (state.phase === "setup") submitAction({ t: "start" });
            else if (state.phase === "over") submitAction({ t: "restart" });
            e.preventDefault(); return;
        }
        const k = KEYMAP[e.key];
        if (k) { if (e.key.startsWith("Arrow") || e.key === " ") e.preventDefault(); keys.add(k); }
    }
    function onKeyUp(e) { const k = KEYMAP[e.key]; if (k) keys.delete(k); }
    function onBlur() { keys.clear(); mouse.down = mouse.right = false; touch.id = null; touch.brake = touch.second = false; }

    function worldPos(e) {
        const r = canvas.getBoundingClientRect();
        return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    }

    function onPointerDown(e) {
        if (!active) return;
        e.preventDefault();
        canvas.setPointerCapture?.(e.pointerId);
        const p = worldPos(e);
        if (e.pointerType === "touch") {
            if (touch.id === null) { touch.id = e.pointerId; touch.ox = touch.x = p.x; touch.oy = touch.y = p.y; touch.steer = 0; touch.brake = false; }
            else { touch.second = true; touch.brake = true; }
        } else {
            if (e.button === 2) mouse.right = true; else mouse.down = true;
            mouse.x = p.x; mouse.y = p.y;
        }
    }
    function onPointerMove(e) {
        const p = worldPos(e);
        if (e.pointerType === "touch") {
            if (e.pointerId !== touch.id) return;
            touch.x = p.x; touch.y = p.y;
            touch.steer = clamp((p.x - touch.ox) / 70, -1, 1);
            touch.brake = p.y - touch.oy > 55 || touch.second;
        } else { mouse.x = p.x; mouse.y = p.y; }
    }
    function onPointerUp(e) {
        if (e.pointerType === "touch") {
            if (e.pointerId === touch.id) { touch.id = null; touch.steer = 0; touch.brake = touch.second; }
            else { touch.second = false; touch.brake = touch.id !== null && touch.y - touch.oy > 55; }
        } else { if (e.button === 2) mouse.right = false; else mouse.down = false; }
    }
    function onCtx(e) { e.preventDefault(); }

    function readPlayerCtl() {
        if (!state || !state.karts.length) return { up: false, down: false, steer: 0 };
        const k = state.karts[myIdx()];
        let steer = 0;
        const kd = (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0);
        if (kd !== 0) steer = kd;
        else if (mouse.down) {
            const dx = mouse.x - k.x, dy = mouse.y - k.y;
            if (dx * dx + dy * dy > 676) { const d = wrapA(Math.atan2(dy, dx) - k.h); steer = Math.abs(d) < 0.05 ? 0 : clamp(d * 3, -1, 1); }
        } else if (touch.id !== null) steer = touch.steer;
        return {
            up: keys.has("up") || mouse.down || (touch.id !== null && !touch.brake),
            down: keys.has("down") || keys.has("brake") || mouse.right || touch.brake,
            steer,
        };
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("contextmenu", onCtx);

    function handleClick(e) {
        if (!active) return;
        const el = e.target.closest ? e.target.closest("[data-exit],[data-help],[data-help-close],[data-cheats],[data-cheats-close],[data-pause],[data-resume],[data-restart],[data-act],[data-track],[data-cheat],[data-lvl]") : null;
        if (!el) return;
        el.blur?.();
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        if (el.hasAttribute("data-help")) { toggleHelp(); return; }
        if (el.hasAttribute("data-help-close")) { toggleHelp(false); return; }
        if (el.hasAttribute("data-cheats")) { toggleCheats(); return; }
        if (el.hasAttribute("data-cheats-close")) { toggleCheats(false); return; }
        if (el.hasAttribute("data-pause")) { togglePause(); return; }
        if (el.hasAttribute("data-resume")) { togglePause(false); return; }
        if (el.hasAttribute("data-restart")) { if (state && state.phase !== "count") submitAction({ t: "restart" }); return; }
        if (el.hasAttribute("data-cheat")) {
            if (!online) {
                const k = el.dataset.cheat;
                cheats[k] = !cheats[k];
                if (cheats[k] && state && state.phase === "race") cheated = true;
                syncUI();
            }
            return;
        }
        if (el.dataset.lvl && !online) {
            const dir = parseInt(el.dataset.lvl, 10) || 0;
            const next = clamp((state.levelNum || 1) + dir, 1, Math.max(progress.unlocked || 1, state.levelNum || 1));
            state.levelNum = next;
            state.levelDef = getLevelDef(next);
            state.track = state.levelDef.track.id;
            state.laps = state.levelDef.laps || LAPS;
            if (!trackCache[state.track]) trackCache[state.track] = buildTrack(state.levelDef.track);
            staticDirty = true;
            syncUI();
            return;
        }
        if (el.dataset.track) { submitAction({ t: "track", id: el.dataset.track }); return; }
        if (el.dataset.act === "start") submitAction({ t: "start" });
        else if (el.dataset.act === "restart") submitAction({ t: "restart" });
        else if (el.dataset.act === "next") {
            if (!online && state) { state.levelNum = Math.max(1, (state.levelNum || 1) + 1); }
            submitAction({ t: "restart" });
        }
        else if (el.dataset.act === "setup") submitAction({ t: "setup" });
    }
    root.addEventListener("click", handleClick);

    /* ---------------- HUD + overlays ---------------- */
    const setTxt = (el, v) => { if (el.textContent !== v) el.textContent = v; };
    const fmt = (ms) => (ms / 1000).toFixed(1) + "s";

    function updateHud(src) {
        if (!state || !state.karts.length) return;
        const my = myIdx(), k = state.karts[my];
        const progs = state.karts.map((x) => x.prog);
        const pos = 1 + progs.reduce((n, v) => n + (v > progs[my] ? 1 : 0), 0);
        const laps = state.laps || LAPS;
        setTxt(hud.lap, Math.min(k.lap + 1, laps) + "/" + laps);
        setTxt(hud.pos, pos + "/3");
        setTxt(hud.spd, String(Math.round(src[my].sp)));
        const t = state.phase === "race" && !isHost ? state.raceMs + (performance.now() - recvTime) : state.raceMs;
        setTxt(hud.time, (t / 1000).toFixed(1));
        if (hud.level) setTxt(hud.level, online ? "—" : String(state.levelNum || 1));
        if (hud.target) {
            const def = state.levelDef;
            setTxt(hud.target, !online && def ? ("Target P" + def.targetPos + " · " + def.targetTime.toFixed(1) + "s") : "Race");
        }
    }

    function syncCheats() {
        root.querySelectorAll("[data-cheat]").forEach((b) => {
            const on = Boolean(cheats[b.dataset.cheat]);
            b.setAttribute("aria-pressed", String(on));
            b.classList.toggle("on", on);
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }

    function syncUI() {
        if (!state) return;
        const ph = state.phase;
        const blocked = cheatsOpen || helpOpen;
        ovSetup.hidden = ph !== "setup" || blocked;
        ovOver.hidden = ph !== "over" || blocked;
        ovPause.hidden = !state.paused || blocked;
        ovCheat.hidden = !cheatsOpen || helpOpen;
        ovHelp.hidden = !helpOpen;
        cheatsBtn.hidden = online;
        if (online) cheatsOpen = false;
        cheatsBtn.classList.toggle("on", anyCheat());
        const cLabel = cheatsBtn.querySelector(".gui-btn-label");
        if (cLabel) setTxt(cLabel, anyCheat() ? "Cheats •" : "Cheats");
        const pLabel = pauseBtn.querySelector(".gui-btn-label");
        if (pLabel) setTxt(pLabel, state.paused ? "Resume" : "Pause");
        pauseBtn.setAttribute("aria-label", state.paused ? "Resume" : "Pause");
        pauseBtn.title = state.paused ? "Resume (P)" : "Pause (P)";
        restartBtn.disabled = ph === "count";
        startBtn.hidden = online && !isHost;
        waitNote.hidden = !(online && !isHost && ph === "setup");

        if (soloSetup) soloSetup.hidden = online;
        if (onlineTracks) onlineTracks.hidden = !online;
        if (online) {
            tracksEl.querySelectorAll(".csr-track").forEach((b) => b.classList.toggle("on", b.dataset.track === state.pick));
        } else {
            const def = getLevelDef(state.levelNum || 1);
            state.levelDef = def;
            state.laps = def.laps || LAPS;
            state.track = def.track.id;
            if (lvlNameEl) setTxt(lvlNameEl, "Level " + def.id + (def.endless ? " · Endless" : "/100") + " — " + def.track.name);
            if (lvlMetaEl) setTxt(lvlMetaEl, def.laps + " laps · " + def.weather + " · " + def.obstacle);
            if (lvlTargetEl) setTxt(lvlTargetEl, "Target: finish P" + def.targetPos + " or better in " + def.targetTime.toFixed(1) + "s. Unlocked: " + (progress.unlocked || 1));
            const b = progress.bestByLevel[String(def.id)];
            const bestTxt = b ? "Best " + (+b).toFixed(1) + "s" : "Best —";
            setTxt(bestEl, bestTxt);
            setTxt(hud.best, bestTxt.toUpperCase());
        }
        if (online) {
            const best = state.pick === "random" ? null : readBest(state.pick);
            const bestTxt = best === null ? "Best —" : "Best " + best.toFixed(1) + "s";
            setTxt(bestEl, bestTxt);
            setTxt(hud.best, bestTxt.toUpperCase());
        }

        setTxt(hud.track, (state.levelDef && !online ? state.levelDef.track.name : (TRACKS.find((t) => t.id === state.track)?.name || state.track || "—")));
        setTxt(hud.mode, online ? "Online" : "Campaign");
        setTxt(hud.status, ph === "setup" ? (online ? "Lobby" : "Ready") : ph === "count" ? "Set…" : ph === "race" ? (state.paused ? "Paused" : "Racing") : "Finished");
        seatDot.style.background = COLORS[myIdx()];
        setTxt(seatName, online ? state.names[playerIndex] || "You" : "You");

        if (ph === "over" && state.results) {
            const my = myIdx();
            const pos = state.results.order.findIndex((r) => r.i === my) + 1;
            const myMs = state.karts[my].fin ? state.karts[my].finMs : state.raceMs;
            const def = state.levelDef;
            if (!online && def) {
                setTxt(resTitle, state.cleared ? "Level Clear!" : "Try Again");
                const target = "Target P" + def.targetPos + " in " + def.targetTime.toFixed(1) + "s";
                setTxt(resStats, (state.cleared ? "Cleared" : "Failed") + " · P" + pos + " · " + fmt(myMs) + " · " + target);
            } else {
                setTxt(resTitle, pos === 1 ? "You win!" : "P" + pos);
                setTxt(resStats, "Time " + fmt(myMs) + " · Top " + Math.round(topSpeed));
            }
            rowsEl.innerHTML = state.results.order.map((r, p) =>
                `<div class="csr-row"><span class="csr-pos">P${p + 1}</span><i class="csr-dot" style="background:${COLORS[r.i]}"></i><span class="csr-name">${kartName(r.i)}</span><span class="csr-time">${r.ms !== null ? fmt(r.ms) : "—"}</span></div>`
            ).join("");
            const nextBtn = ovOver.querySelector('[data-act="next"]');
            if (nextBtn) nextBtn.hidden = online || !state.cleared;
        }
        if (staticTrack !== state.track) staticDirty = true;
        syncCheats();
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncUI();
    }
    function toggleCheats(on) {
        if (online) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        syncUI();
    }
    function togglePause(on) {
        if (!state) return;
        const next = typeof on === "boolean" ? on : !state.paused;
        if (next === state.paused) return;
        if (next) {
            pauseStart = performance.now();
        } else {
            const delta = performance.now() - pauseStart;
            recvTime += delta; lastPub += delta; lastSend += delta;
            acc = 0;
            lastT = performance.now();
        }
        state.paused = next;
        keys.clear();
        mouse.down = mouse.right = false;
        touch.id = null; touch.brake = touch.second = false;
        if (isHost) publishNow(); else submitAction({ t: "pause" });
        syncUI();
    }

    /* ---------------- render ---------------- */
    function guestInterp(dt) {
        if (!state || !state.karts.length) return;
        if (!disp || disp.length !== state.karts.length) disp = state.karts.map((k) => ({ x: k.x, y: k.y, h: k.h, sp: k.sp }));
        const since = Math.min(0.25, (performance.now() - recvTime) / 1000);
        const f = 1 - Math.exp(-12 * dt);
        state.karts.forEach((k, i) => {
            const d = disp[i];
            if (state.phase !== "race") { d.x = k.x; d.y = k.y; d.h = k.h; d.sp = k.sp; return; }
            const tx = k.x + Math.cos(k.h) * k.sp * since, ty = k.y + Math.sin(k.h) * k.sp * since;
            d.x += (tx - d.x) * f; d.y += (ty - d.y) * f;
            d.h += wrapA(k.h - d.h) * f; d.sp += (k.sp - d.sp) * f;
        });
        const my = myIdx();
        if (disp[my].sp > topSpeed) topSpeed = disp[my].sp;
    }

    function render() {
        if (!state) return;
        const now = performance.now();
        if (staticDirty || !staticLayer) rebuildStatic();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(staticLayer, 0, 0);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        const src = isHost ? state.karts : disp || state.karts;
        const my = myIdx();
        for (let i = 0; i < src.length; i++) if (i !== my) drawKart(src[i], COLORS[i], false, now);
        if (src[my]) drawKart(src[my], COLORS[my], true, now);
        // countdown
        const cm = isHost ? state.countMs : state.countMs - (now - recvTime);
        const rm = isHost ? state.raceMs : state.raceMs + (now - recvTime);
        let cd = null, alpha = 1;
        if (state.phase === "count") cd = String(clamp(Math.ceil(cm / 1000), 1, 3));
        else if (state.phase === "race" && rm < 600) { cd = "GO"; alpha = 1 - rm / 600; }
        if (cd) {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.font = "700 92px system-ui, sans-serif";
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.lineWidth = 8; ctx.strokeStyle = "#0b0d10";
            ctx.strokeText(cd, W / 2, H / 2);
            ctx.fillStyle = cd === "GO" ? "#4ade80" : "#f5f7fa";
            ctx.fillText(cd, W / 2, H / 2);
            ctx.restore();
        }
        // indikator sentuh samar (bukan tombol)
        if (touch.id !== null) {
            ctx.save();
            ctx.strokeStyle = "#ffffff2e"; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(touch.ox, touch.oy, 16, 0, TAU); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(touch.ox, touch.oy); ctx.lineTo(touch.x, touch.y); ctx.stroke();
            ctx.fillStyle = "#ffffff40";
            ctx.beginPath(); ctx.arc(touch.x, touch.y, 5, 0, TAU); ctx.fill();
            ctx.restore();
        }
        updateHud(src);
    }

    /* ---------------- loop ---------------- */
    function advance(ms) {
        if (frozen() || (state.phase !== "count" && state.phase !== "race")) return;
        localCtl = readPlayerCtl();
        acc += ms;
        let n = 0;
        while (acc >= STEP && n < 16) { stepSim(STEP / 1000); acc -= STEP; n++; if (state.phase === "over") { acc = 0; break; } }
    }

    function frame(ts) {
        rafId = requestAnimationFrame(frame);
        const dt = Math.min(100, ts - lastT || 16);
        lastT = ts;
        if (frozen()) return;
        if (isHost) advance(dt);
        else {
            guestInterp(dt / 1000);
            // kirim input guest hanya saat berubah (hemat bandwidth)
            const c = readPlayerCtl();
            const key = (c.up ? 1 : 0) + "|" + (c.down ? 1 : 0) + "|" + Math.round(c.steer * 20);
            if (key !== lastSentKey && ts - lastSend > 30) {
                lastSentKey = key; lastSend = ts;
                submitAction({ t: "input", u: c.up ? 1 : 0, d: c.down ? 1 : 0, s: Math.round(c.steer * 100) / 100 });
            }
        }
        render();
        if (online && isHost) publishThrottled(ts);
    }

    // host: tetap simulasi saat tab hidden (rAF berhenti) agar guest tidak freeze
    function onVis() {
        if (document.hidden) {
            if (isHost && !hiddenTimer) hiddenTimer = setInterval(() => { if (active && !frozen()) { advance(100); if (online) publishThrottled(performance.now()); } }, 100);
        } else if (hiddenTimer) { clearInterval(hiddenTimer); hiddenTimer = 0; lastT = performance.now(); acc = 0; }
    }
    document.addEventListener("visibilitychange", onVis);

    const ro = new ResizeObserver(() => fitCanvas());
    ro.observe(board);

    /* ---------------- boot ---------------- */
    if (isHost) {
        state = initialState();
        if (!online && state.levelDef) { state.track = state.levelDef.track.id; if (!trackCache[state.track]) trackCache[state.track] = buildTrack(state.levelDef.track); }
        state.karts = makeKarts();
    } else {
        state = { v: 1, phase: "setup", track: "oval", pick: "oval", seats: [0, 1], names: ["Host", "You"], karts: [], countMs: 0, raceMs: 0, results: null, paused: false, laps: LAPS };
    }
    fitCanvas();
    syncUI();
    render();

    if (online) {
        const u1 = room.onRoom((nextRoom) => { roomData = nextRoom; });
        if (typeof u1 === "function") unsubs.push(u1);
        if (isHost) {
            publishNow();
            const u2 = room.onAction((a) => applyAction(a, 1));
            if (typeof u2 === "function") unsubs.push(u2);
        } else {
            const u3 = room.onState((next) => {
                if (!next) return;
                const trackChanged = !state || next.track !== state.track;
                const wasPaused = !!state?.paused;
                state = next; recvTime = performance.now();
                if (!!next.paused && !wasPaused) pauseStart = performance.now();
                if (!next.paused && wasPaused) { acc = 0; lastT = performance.now(); }
                if (trackChanged) staticDirty = true;
                syncUI();
            });
            if (typeof u3 === "function") unsubs.push(u3);
            submitAction({ t: "hello", name: playerName });
        }
    }

    lastT = performance.now();
    rafId = requestAnimationFrame(frame);

    /* ---------------- destroy ---------------- */
    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"circuit-sprint"));
            active = false;
            cancelAnimationFrame(rafId);
            if (hiddenTimer) clearInterval(hiddenTimer);
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            document.removeEventListener("visibilitychange", onVis);
            window.removeEventListener("blur", onBlur);
            canvas.removeEventListener("pointerdown", onPointerDown);
            canvas.removeEventListener("pointermove", onPointerMove);
            canvas.removeEventListener("pointerup", onPointerUp);
            canvas.removeEventListener("pointercancel", onPointerUp);
            canvas.removeEventListener("contextmenu", onCtx);
            root.removeEventListener("click", handleClick);
            ro.disconnect();
            unsubs.forEach((u) => { try { u(); } catch { /* noop */ } });
            root.replaceChildren();
        },
    };
}