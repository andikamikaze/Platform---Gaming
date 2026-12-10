/*
 * Campaign data for stickman-fighter. Levels 1-100 are the handcrafted LEVELS
 * table from Gaming/stickman-fighter.js (extracted verbatim); 101+ reuses the
 * legacy deterministic endless generator (seeded by level number, never
 * Math.random()). ARENA_TEMPLATES is the legacy AREN table used by the
 * endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  HEROES,
  type Arena,
  type Platform,
  type StickmanLevel,
  clamp,
  clampLevel,
  genArena,
  mulberry,
} from "./logic";

const LEGACY_LEVELS: readonly StickmanLevel[] = [
  {"id":1,"name":"L1 Rookie Brawler","arena":{"worldW":1480,"plats":[{"x":500,"y":282,"w":130},{"x":837,"y":275,"w":117},{"x":986,"y":289,"w":134}]},"enemy":{"hero":"blaze","name":"Rookie Brawler","diff":0,"hp":82,"spd":0.83,"mul":0.77},"rules":{"wins":1,"time":70},"seed":2654435761},
  {"id":2,"name":"L2 Street Puncher","arena":{"worldW":1520,"plats":[{"x":513,"y":263,"w":101},{"x":769,"y":296,"w":148},{"x":1025,"y":270,"w":125}]},"enemy":{"hero":"frost","name":"Street Puncher","diff":0,"hp":84,"spd":0.84,"mul":0.79},"rules":{"wins":1,"time":70},"seed":1013904226},
  {"id":3,"name":"L3 Alley Guard","arena":{"worldW":1870,"plats":[{"x":446,"y":294,"w":122},{"x":682,"y":268,"w":119},{"x":918,"y":301,"w":156},{"x":1174,"y":271,"w":102},{"x":1381,"y":292,"w":129}]},"enemy":{"hero":"volt","name":"Alley Guard","diff":0,"hp":86,"spd":0.85,"mul":0.81},"rules":{"wins":1,"time":70},"seed":3668339987},
  {"id":4,"name":"L4 Rooftop Scout","arena":{"worldW":1540,"plats":[{"x":439,"y":288,"w":143},{"x":715,"y":269,"w":110},{"x":991,"y":283,"w":147}]},"enemy":{"hero":"blaze","name":"Rooftop Scout","diff":0,"hp":88,"spd":0.86,"mul":0.83},"rules":{"wins":1,"time":70},"seed":2027808452},
  {"id":5,"name":"L5 Dock Scrapper","arena":{"worldW":1750,"plats":[{"x":451,"y":281,"w":124},{"x":667,"y":304,"w":151},{"x":923,"y":268,"w":118},{"x":1200,"y":286,"w":134}]},"enemy":{"hero":"frost","name":"Dock Scrapper","diff":0,"hp":90,"spd":0.87,"mul":0.85},"rules":{"wins":1,"time":70},"seed":387276917},
  {"id":6,"name":"L6 Rusty Fist","arena":{"worldW":1800,"plats":[{"x":464,"y":298,"w":135},{"x":740,"y":270,"w":122},{"x":996,"y":295,"w":149},{"x":1272,"y":265,"w":105}]},"enemy":{"hero":"volt","name":"Rusty Fist","diff":0,"hp":92,"spd":0.88,"mul":0.87},"rules":{"wins":2,"time":70},"seed":3041712678},
  {"id":7,"name":"L7 Pipe Swinger","arena":{"worldW":1560,"plats":[{"x":517,"y":266,"w":116},{"x":753,"y":295,"w":153},{"x":1029,"y":273,"w":140}]},"enemy":{"hero":"blaze","name":"Pipe Swinger","diff":0,"hp":94,"spd":0.89,"mul":0.89},"rules":{"wins":2,"time":70},"seed":1401181143},
  {"id":8,"name":"L8 Neon Thug","arena":{"worldW":1680,"plats":[{"x":449,"y":273,"w":117},{"x":685,"y":300,"w":154},{"x":981,"y":268,"w":100},{"x":1193,"y":284,"w":127}]},"enemy":{"hero":"frost","name":"Neon Thug","diff":0,"hp":96,"spd":0.9,"mul":0.91},"rules":{"wins":2,"time":70},"seed":4055616904},
  {"id":9,"name":"L9 Garage Bruiser","arena":{"worldW":2020,"plats":[{"x":422,"y":292,"w":138},{"x":678,"y":266,"w":125},{"x":934,"y":301,"w":141},{"x":1190,"y":273,"w":118},{"x":1446,"y":296,"w":145}]},"enemy":{"hero":"volt","name":"Garage Bruiser","diff":0,"hp":98,"spd":0.91,"mul":0.93},"rules":{"wins":2,"time":70},"seed":2415085369},
  {"id":10,"name":"L10 Bridge Watcher","arena":{"worldW":1630,"plats":[{"x":455,"y":292,"w":139},{"x":711,"y":273,"w":126},{"x":967,"y":293,"w":132},{"x":1161,"y":282,"w":109}]},"enemy":{"hero":"blaze","name":"Bridge Watcher","diff":0,"hp":100,"spd":0.92,"mul":0.95},"rules":{"wins":2,"time":70},"seed":774553834},
  {"id":11,"name":"L11 Frost Cadet","arena":{"worldW":1900,"plats":[{"x":407,"y":283,"w":140},{"x":643,"y":266,"w":117},{"x":920,"y":296,"w":133},{"x":1156,"y":266,"w":120},{"x":1403,"y":291,"w":137}]},"enemy":{"hero":"volt","name":"Frost Cadet","diff":0,"hp":97,"spd":0.908,"mul":0.915},"rules":{"wins":2,"time":65},"seed":3428989595},
  {"id":12,"name":"L12 Ember Grunt","arena":{"worldW":1520,"plats":[{"x":560,"y":298,"w":161},{"x":856,"y":274,"w":128}]},"enemy":{"hero":"blaze","name":"Ember Grunt","diff":0,"hp":99,"spd":0.916,"mul":0.93},"rules":{"wins":2,"time":65},"seed":1788458060},
  {"id":13,"name":"L13 Volt Rookie","arena":{"worldW":1780,"plats":[{"x":433,"y":274,"w":132},{"x":669,"y":299,"w":149},{"x":925,"y":263,"w":105},{"x":1161,"y":288,"w":142}]},"enemy":{"hero":"frost","name":"Volt Rookie","diff":0,"hp":101,"spd":0.924,"mul":0.945},"rules":{"wins":2,"time":65},"seed":147926525},
  {"id":14,"name":"L14 Sandbagger","arena":{"worldW":1640,"plats":[{"x":465,"y":267,"w":123},{"x":721,"y":298,"w":160},{"x":1038,"y":276,"w":116}]},"enemy":{"hero":"volt","name":"Sandbagger","diff":0,"hp":103,"spd":0.932,"mul":0.96},"rules":{"wins":2,"time":65},"seed":2802362286},
  {"id":15,"name":"L15 Quarry Knuckle","arena":{"worldW":1720,"plats":[{"x":448,"y":290,"w":144},{"x":714,"y":262,"w":100},{"x":970,"y":293,"w":127},{"x":1206,"y":277,"w":124}]},"enemy":{"hero":"blaze","name":"Quarry Knuckle","diff":0,"hp":105,"spd":0.94,"mul":0.975},"rules":{"wins":2,"time":65},"seed":1161830751},
  {"id":16,"name":"L16 Canal Striker","arena":{"worldW":1830,"plats":[{"x":451,"y":288,"w":135},{"x":687,"y":271,"w":111},{"x":923,"y":295,"w":148},{"x":1179,"y":274,"w":115},{"x":1349,"y":286,"w":121}]},"enemy":{"hero":"frost","name":"Canal Striker","diff":0,"hp":107,"spd":0.948,"mul":0.99},"rules":{"wins":2,"time":65},"seed":3816266512},
  {"id":17,"name":"L17 Market Brawler","arena":{"worldW":1560,"plats":[{"x":403,"y":291,"w":156},{"x":720,"y":272,"w":102},{"x":996,"y":286,"w":139}]},"enemy":{"hero":"volt","name":"Market Brawler","diff":0,"hp":109,"spd":0.956,"mul":1.005},"rules":{"wins":2,"time":65},"seed":2175734977},
  {"id":18,"name":"L18 Railyard Thug","arena":{"worldW":1770,"plats":[{"x":456,"y":284,"w":137},{"x":672,"y":298,"w":143},{"x":928,"y":271,"w":110},{"x":1164,"y":289,"w":147}]},"enemy":{"hero":"blaze","name":"Railyard Thug","diff":0,"hp":111,"spd":0.964,"mul":1.02},"rules":{"wins":2,"time":65},"seed":535203442},
  {"id":19,"name":"L19 Smokestack Bruiser","arena":{"worldW":1480,"plats":[{"x":549,"y":274,"w":138},{"x":865,"y":293,"w":144}]},"enemy":{"hero":"frost","name":"Smokestack Bruiser","diff":1,"hp":113,"spd":0.972,"mul":1.035},"rules":{"wins":2,"time":65},"seed":3189639203},
  {"id":20,"name":"L20 Warehouse Enforcer","arena":{"worldW":1620,"plats":[{"x":461,"y":279,"w":139},{"x":778,"y":304,"w":155},{"x":1074,"y":272,"w":122}]},"enemy":{"hero":"volt","name":"Warehouse Enforcer","diff":1,"hp":115,"spd":0.98,"mul":1.05},"rules":{"wins":2,"time":65},"seed":1549107668},
  {"id":21,"name":"L21 Crimson Fang","arena":{"worldW":1700,"plats":[{"x":454,"y":276,"w":130},{"x":690,"y":294,"w":146},{"x":986,"y":271,"w":113},{"x":1200,"y":287,"w":140}]},"enemy":{"hero":"frost","name":"Crimson Fang","diff":1,"hp":117,"spd":0.988,"mul":1.065},"rules":{"wins":2,"time":65},"seed":4203543429},
  {"id":22,"name":"L22 Blue Hook","arena":{"worldW":1980,"plats":[{"x":427,"y":286,"w":130},{"x":683,"y":269,"w":117},{"x":939,"y":295,"w":154},{"x":1195,"y":276,"w":110},{"x":1451,"y":290,"w":137}]},"enemy":{"hero":"volt","name":"Blue Hook","diff":1,"hp":119,"spd":0.996,"mul":1.08},"rules":{"wins":2,"time":65},"seed":2563011894},
  {"id":23,"name":"L23 Yellow Spark","arena":{"worldW":1650,"plats":[{"x":460,"y":295,"w":131},{"x":716,"y":276,"w":118},{"x":972,"y":296,"w":145},{"x":1188,"y":276,"w":101}]},"enemy":{"hero":"blaze","name":"Yellow Spark","diff":1,"hp":121,"spd":1.004,"mul":1.095},"rules":{"wins":2,"time":65},"seed":922480359},
  {"id":24,"name":"L24 Iron Chin","arena":{"worldW":1740,"plats":[{"x":492,"y":288,"w":132},{"x":748,"y":264,"w":119},{"x":1004,"y":297,"w":146},{"x":1260,"y":277,"w":112}]},"enemy":{"hero":"frost","name":"Iron Chin","diff":1,"hp":123,"spd":1.012,"mul":1.11},"rules":{"wins":2,"time":65},"seed":3576916120},
  {"id":25,"name":"L25 Quick Jab","arena":{"worldW":1480,"plats":[{"x":525,"y":282,"w":133},{"x":821,"y":275,"w":120},{"x":983,"y":289,"w":137}]},"enemy":{"hero":"volt","name":"Quick Jab","diff":1,"hp":125,"spd":1.02,"mul":1.125},"rules":{"wins":2,"time":65},"seed":1936384585},
  {"id":26,"name":"L26 Stone Guard","arena":{"worldW":1800,"plats":[{"x":438,"y":277,"w":124},{"x":674,"y":302,"w":141},{"x":930,"y":266,"w":118},{"x":1166,"y":282,"w":134}]},"enemy":{"hero":"blaze","name":"Stone Guard","diff":1,"hp":116,"spd":0.986,"mul":1.01},"rules":{"wins":2,"time":60},"seed":295853050},
  {"id":27,"name":"L27 Night Prowler","arena":{"worldW":1660,"plats":[{"x":470,"y":270,"w":115},{"x":726,"y":292,"w":152},{"x":1002,"y":279,"w":129},{"x":1175,"y":297,"w":125}]},"enemy":{"hero":"frost","name":"Night Prowler","diff":1,"hp":117,"spd":0.992,"mul":1.02},"rules":{"wins":2,"time":60},"seed":2950288811},
  {"id":28,"name":"L28 Ridge Fighter","arena":{"worldW":1680,"plats":[{"x":453,"y":284,"w":136},{"x":719,"y":265,"w":113},{"x":975,"y":287,"w":140},{"x":1204,"y":280,"w":116}]},"enemy":{"hero":"volt","name":"Ridge Fighter","diff":1,"hp":118,"spd":0.998,"mul":1.03},"rules":{"wins":2,"time":60},"seed":1309757276},
  {"id":29,"name":"L29 Storm Fist","arena":{"worldW":1540,"plats":[{"x":496,"y":299,"w":147},{"x":832,"y":276,"w":134},{"x":1070,"y":294,"w":110}]},"enemy":{"hero":"blaze","name":"Storm Fist","diff":1,"hp":119,"spd":1.004,"mul":1.04},"rules":{"wins":2,"time":60},"seed":3964193037},
  {"id":30,"name":"L30 Copper Knuckle","arena":{"worldW":1800,"plats":[{"x":448,"y":298,"w":138},{"x":724,"y":270,"w":125},{"x":980,"y":295,"w":131},{"x":1297,"y":265,"w":108}]},"enemy":{"hero":"frost","name":"Copper Knuckle","diff":1,"hp":120,"spd":1.01,"mul":1.05},"rules":{"wins":2,"time":60},"seed":2323661502},
  {"id":31,"name":"L31 Ash Striker","arena":{"worldW":1730,"plats":[{"x":461,"y":278,"w":129},{"x":677,"y":301,"w":156},{"x":933,"y":265,"w":102},{"x":1169,"y":292,"w":139}]},"enemy":{"hero":"blaze","name":"Ash Striker","diff":1,"hp":121,"spd":1.016,"mul":1.06},"rules":{"wins":2,"time":60},"seed":683129967},
  {"id":32,"name":"L32 Glacier Grunt","arena":{"worldW":1500,"plats":[{"x":554,"y":277,"w":130},{"x":870,"y":296,"w":157}]},"enemy":{"hero":"frost","name":"Glacier Grunt","diff":1,"hp":122,"spd":1.022,"mul":1.07},"rules":{"wins":2,"time":60},"seed":3337565728},
  {"id":33,"name":"L33 Thunder Cadet","arena":{"worldW":1640,"plats":[{"x":466,"y":282,"w":131},{"x":742,"y":298,"w":168},{"x":1079,"y":275,"w":114}]},"enemy":{"hero":"volt","name":"Thunder Cadet","diff":1,"hp":123,"spd":1.028,"mul":1.08},"rules":{"wins":2,"time":60},"seed":1697034193},
  {"id":34,"name":"L34 Steel Toe","arena":{"worldW":1580,"plats":[{"x":499,"y":288,"w":162},{"x":835,"y":269,"w":129},{"x":1091,"y":285,"w":125}]},"enemy":{"hero":"blaze","name":"Steel Toe","diff":1,"hp":124,"spd":1.034,"mul":1.09},"rules":{"wins":2,"time":60},"seed":56502658},
  {"id":35,"name":"L35 Broken Bottle","arena":{"worldW":1900,"plats":[{"x":432,"y":283,"w":143},{"x":668,"y":266,"w":120},{"x":904,"y":296,"w":136},{"x":1140,"y":266,"w":123},{"x":1396,"y":291,"w":140}]},"enemy":{"hero":"frost","name":"Broken Bottle","diff":1,"hp":125,"spd":1.04,"mul":1.1},"rules":{"wins":2,"time":60},"seed":2710938419},
  {"id":36,"name":"L36 Chain Link","arena":{"worldW":1670,"plats":[{"x":424,"y":298,"w":144},{"x":680,"y":270,"w":110},{"x":977,"y":299,"w":137},{"x":1193,"y":279,"w":114}]},"enemy":{"hero":"volt","name":"Chain Link","diff":1,"hp":126,"spd":1.046,"mul":1.11},"rules":{"wins":2,"time":60},"seed":1070406884},
  {"id":37,"name":"L37 Concrete Jaw","arena":{"worldW":1700,"plats":[{"x":497,"y":282,"w":145},{"x":753,"y":267,"w":111},{"x":1009,"y":291,"w":138},{"x":1215,"y":280,"w":125}]},"enemy":{"hero":"blaze","name":"Concrete Jaw","diff":1,"hp":127,"spd":1.052,"mul":1.12},"rules":{"wins":2,"time":60},"seed":3724842645},
  {"id":38,"name":"L38 Diesel Punk","arena":{"worldW":1500,"plats":[{"x":530,"y":285,"w":146},{"x":826,"y":278,"w":112},{"x":1011,"y":292,"w":129}]},"enemy":{"hero":"frost","name":"Diesel Punk","diff":1,"hp":128,"spd":1.058,"mul":1.13},"rules":{"wins":2,"time":60},"seed":2084311110},
  {"id":39,"name":"L39 Razor Edge","arena":{"worldW":1540,"plats":[{"x":502,"y":266,"w":117},{"x":799,"y":290,"w":143},{"x":1055,"y":273,"w":120}]},"enemy":{"hero":"volt","name":"Razor Edge","diff":1,"hp":129,"spd":1.064,"mul":1.14},"rules":{"wins":2,"time":60},"seed":443779575},
  {"id":40,"name":"L40 Scrap King","arena":{"worldW":1830,"plats":[{"x":435,"y":288,"w":138},{"x":671,"y":271,"w":114},{"x":907,"y":295,"w":151},{"x":1163,"y":274,"w":118},{"x":1346,"y":286,"w":124}]},"enemy":{"hero":"blaze","name":"Scrap King","diff":1,"hp":130,"spd":1.07,"mul":1.15},"rules":{"wins":2,"time":60},"seed":3098215336},
  {"id":41,"name":"L41 Arena Rat","arena":{"worldW":1700,"plats":[{"x":458,"y":287,"w":149},{"x":724,"y":268,"w":105},{"x":980,"y":290,"w":132},{"x":1211,"y":274,"w":129}]},"enemy":{"hero":"volt","name":"Arena Rat","diff":1,"hp":131,"spd":1.076,"mul":1.16},"rules":{"wins":2,"time":60},"seed":1457683801},
  {"id":42,"name":"L42 Pit Wolf","arena":{"worldW":1560,"plats":[{"x":460,"y":302,"w":160},{"x":837,"y":270,"w":126},{"x":1077,"y":297,"w":123}]},"enemy":{"hero":"blaze","name":"Pit Wolf","diff":1,"hp":132,"spd":1.082,"mul":1.17},"rules":{"wins":2,"time":60},"seed":4112119562},
  {"id":43,"name":"L43 Cage Viper","arena":{"worldW":1760,"plats":[{"x":453,"y":292,"w":130},{"x":729,"y":273,"w":117},{"x":985,"y":289,"w":144},{"x":1261,"y":268,"w":100}]},"enemy":{"hero":"frost","name":"Cage Viper","diff":1,"hp":133,"spd":1.088,"mul":1.18},"rules":{"wins":2,"time":60},"seed":2471588027},
  {"id":44,"name":"L44 Ring Hawk","arena":{"worldW":1580,"plats":[{"x":506,"y":269,"w":111},{"x":742,"y":298,"w":148},{"x":1018,"y":276,"w":135}]},"enemy":{"hero":"volt","name":"Ring Hawk","diff":1,"hp":134,"spd":1.094,"mul":1.19},"rules":{"wins":2,"time":60},"seed":831056492},
  {"id":45,"name":"L45 Dockside Demon","arena":{"worldW":1700,"plats":[{"x":479,"y":276,"w":112},{"x":715,"y":294,"w":149},{"x":1011,"y":271,"w":116},{"x":1218,"y":287,"w":122}]},"enemy":{"hero":"blaze","name":"Dockside Demon","diff":1,"hp":135,"spd":1.1,"mul":1.2},"rules":{"wins":2,"time":60},"seed":3485492253},
  {"id":46,"name":"L46 Metro Mauler","arena":{"worldW":1600,"plats":[{"x":471,"y":276,"w":123},{"x":747,"y":301,"w":160},{"x":1043,"y":269,"w":127}]},"enemy":{"hero":"frost","name":"Metro Mauler","diff":1,"hp":136,"spd":1.106,"mul":1.21},"rules":{"wins":2,"time":60},"seed":1844960718},
  {"id":47,"name":"L47 Tunnel Brute","arena":{"worldW":1600,"plats":[{"x":504,"y":291,"w":154},{"x":840,"y":272,"w":121},{"x":1096,"y":288,"w":138}]},"enemy":{"hero":"volt","name":"Tunnel Brute","diff":1,"hp":137,"spd":1.112,"mul":1.22},"rules":{"wins":2,"time":60},"seed":204429183},
  {"id":48,"name":"L48 Signal Breaker","arena":{"worldW":1920,"plats":[{"x":437,"y":286,"w":135},{"x":673,"y":260,"w":112},{"x":909,"y":299,"w":149},{"x":1145,"y":269,"w":115},{"x":1401,"y":294,"w":132}]},"enemy":{"hero":"blaze","name":"Signal Breaker","diff":1,"hp":138,"spd":1.118,"mul":1.23},"rules":{"wins":2,"time":60},"seed":2858864944},
  {"id":49,"name":"L49 Fuse Boxer","arena":{"worldW":1480,"plats":[{"x":549,"y":292,"w":156},{"x":845,"y":277,"w":123}]},"enemy":{"hero":"frost","name":"Fuse Boxer","diff":1,"hp":139,"spd":1.124,"mul":1.24},"rules":{"wins":2,"time":60},"seed":1218333409},
  {"id":50,"name":"L50 Live Wire","arena":{"worldW":1800,"plats":[{"x":422,"y":277,"w":127},{"x":658,"y":302,"w":144},{"x":914,"y":266,"w":100},{"x":1150,"y":282,"w":137}]},"enemy":{"hero":"volt","name":"Live Wire","diff":1,"hp":140,"spd":1.13,"mul":1.25},"rules":{"wins":2,"time":60},"seed":3872769170},
  {"id":51,"name":"L51 Blizzard Fist","arena":{"worldW":1520,"plats":[{"x":535,"y":288,"w":138},{"x":831,"y":272,"w":125},{"x":1039,"y":295,"w":121}]},"enemy":{"hero":"frost","name":"Blizzard Fist","diff":1,"hp":141,"spd":1.065,"mul":1.11},"rules":{"wins":2,"time":55},"seed":2232237635},
  {"id":52,"name":"L52 Magma Knuckle","arena":{"worldW":1500,"plats":[{"x":507,"y":260,"w":109},{"x":763,"y":293,"w":156},{"x":1028,"y":267,"w":112}]},"enemy":{"hero":"volt","name":"Magma Knuckle","diff":1,"hp":142,"spd":1.07,"mul":1.12},"rules":{"wins":2,"time":55},"seed":591706100},
  {"id":53,"name":"L53 Static Bruiser","arena":{"worldW":1850,"plats":[{"x":440,"y":291,"w":130},{"x":676,"y":274,"w":127},{"x":912,"y":298,"w":143},{"x":1168,"y":268,"w":110},{"x":1353,"y":289,"w":137}]},"enemy":{"hero":"blaze","name":"Static Bruiser","diff":1,"hp":143,"spd":1.075,"mul":1.13},"rules":{"wins":2,"time":55},"seed":3246141861},
  {"id":54,"name":"L54 Granite Guard","arena":{"worldW":1580,"plats":[{"x":433,"y":294,"w":151},{"x":709,"y":266,"w":118},{"x":985,"y":289,"w":134}]},"enemy":{"hero":"frost","name":"Granite Guard","diff":1,"hp":144,"spd":1.08,"mul":1.14},"rules":{"wins":2,"time":55},"seed":1605610326},
  {"id":55,"name":"L55 Sable Striker","arena":{"worldW":1730,"plats":[{"x":445,"y":278,"w":132},{"x":661,"y":301,"w":159},{"x":958,"y":265,"w":105},{"x":1194,"y":292,"w":142}]},"enemy":{"hero":"volt","name":"Sable Striker","diff":1,"hp":145,"spd":1.085,"mul":1.15},"rules":{"wins":2,"time":55},"seed":4260046087},
  {"id":56,"name":"L56 Hollow Punch","arena":{"worldW":1780,"plats":[{"x":458,"y":295,"w":143},{"x":734,"y":276,"w":130},{"x":990,"y":292,"w":136},{"x":1266,"y":262,"w":113}]},"enemy":{"hero":"blaze","name":"Hollow Punch","diff":1,"hp":146,"spd":1.09,"mul":1.16},"rules":{"wins":2,"time":55},"seed":2619514552},
  {"id":57,"name":"L57 Iron Vow","arena":{"worldW":1600,"plats":[{"x":511,"y":272,"w":124},{"x":747,"y":292,"w":140},{"x":1023,"y":279,"w":127}]},"enemy":{"hero":"frost","name":"Iron Vow","diff":1,"hp":147,"spd":1.095,"mul":1.17},"rules":{"wins":2,"time":55},"seed":978983017},
  {"id":58,"name":"L58 Wild Circuit","arena":{"worldW":1660,"plats":[{"x":443,"y":270,"w":125},{"x":720,"y":297,"w":141},{"x":1016,"y":265,"w":108},{"x":1165,"y":290,"w":135}]},"enemy":{"hero":"volt","name":"Wild Circuit","diff":1,"hp":148,"spd":1.1,"mul":1.18},"rules":{"wins":2,"time":55},"seed":3633418778},
  {"id":59,"name":"L59 Frostbite","arena":{"worldW":2000,"plats":[{"x":416,"y":289,"w":146},{"x":672,"y":272,"w":112},{"x":928,"y":298,"w":149},{"x":1184,"y":270,"w":126},{"x":1440,"y":293,"w":132}]},"enemy":{"hero":"blaze","name":"Frostbite","diff":1,"hp":149,"spd":1.105,"mul":1.19},"rules":{"wins":2,"time":55},"seed":1992887243},
  {"id":60,"name":"L60 Backdraft","arena":{"worldW":1670,"plats":[{"x":449,"y":298,"w":147},{"x":705,"y":270,"w":113},{"x":961,"y":299,"w":140},{"x":1177,"y":279,"w":117}]},"enemy":{"hero":"frost","name":"Backdraft","diff":1,"hp":150,"spd":1.11,"mul":1.2},"rules":{"wins":2,"time":55},"seed":352355708},
  {"id":61,"name":"L61 Overcharge","arena":{"worldW":1880,"plats":[{"x":401,"y":280,"w":148},{"x":678,"y":263,"w":104},{"x":914,"y":293,"w":141},{"x":1150,"y":272,"w":128},{"x":1396,"y":288,"w":124}]},"enemy":{"hero":"blaze","name":"Overcharge","diff":2,"hp":151,"spd":1.115,"mul":1.21},"rules":{"wins":2,"time":55},"seed":3006791469},
  {"id":62,"name":"L62 Black Ice","arena":{"worldW":1500,"plats":[{"x":554,"y":295,"w":169},{"x":850,"y":280,"w":115}]},"enemy":{"hero":"frost","name":"Black Ice","diff":2,"hp":152,"spd":1.12,"mul":1.22},"rules":{"wins":2,"time":55},"seed":1366259934},
  {"id":63,"name":"L63 Redline","arena":{"worldW":1820,"plats":[{"x":427,"y":280,"w":140},{"x":663,"y":296,"w":136},{"x":919,"y":269,"w":113},{"x":1155,"y":285,"w":150},{"x":1344,"y":278,"w":116}]},"enemy":{"hero":"volt","name":"Redline","diff":2,"hp":153,"spd":1.125,"mul":1.23},"rules":{"wins":2,"time":55},"seed":4020695695},
  {"id":64,"name":"L64 High Voltage","arena":{"worldW":1620,"plats":[{"x":500,"y":264,"w":110},{"x":756,"y":295,"w":147},{"x":1032,"y":273,"w":124}]},"enemy":{"hero":"blaze","name":"High Voltage","diff":2,"hp":154,"spd":1.13,"mul":1.24},"rules":{"wins":2,"time":55},"seed":2380164160},
  {"id":65,"name":"L65 Cold Snap","arena":{"worldW":1700,"plats":[{"x":442,"y":287,"w":131},{"x":708,"y":268,"w":108},{"x":964,"y":290,"w":135},{"x":1200,"y":274,"w":111}]},"enemy":{"hero":"frost","name":"Cold Snap","diff":2,"hp":155,"spd":1.135,"mul":1.25},"rules":{"wins":2,"time":55},"seed":739632625},
  {"id":66,"name":"L66 Flashpoint","arena":{"worldW":1870,"plats":[{"x":445,"y":294,"w":122},{"x":681,"y":268,"w":119},{"x":917,"y":301,"w":156},{"x":1173,"y":271,"w":102},{"x":1381,"y":292,"w":129}]},"enemy":{"hero":"volt","name":"Flashpoint","diff":2,"hp":156,"spd":1.14,"mul":1.26},"rules":{"wins":2,"time":55},"seed":3394068386},
  {"id":67,"name":"L67 Avalanche","arena":{"worldW":1540,"plats":[{"x":438,"y":288,"w":143},{"x":714,"y":269,"w":110},{"x":990,"y":283,"w":147}]},"enemy":{"hero":"blaze","name":"Avalanche","diff":2,"hp":157,"spd":1.145,"mul":1.27},"rules":{"wins":2,"time":55},"seed":1753536851},
  {"id":68,"name":"L68 Shockwave","arena":{"worldW":1750,"plats":[{"x":450,"y":281,"w":124},{"x":666,"y":304,"w":151},{"x":922,"y":268,"w":118},{"x":1199,"y":286,"w":134}]},"enemy":{"hero":"frost","name":"Shockwave","diff":2,"hp":158,"spd":1.15,"mul":1.28},"rules":{"wins":2,"time":55},"seed":113005316},
  {"id":69,"name":"L69 Inferno","arena":{"worldW":1520,"plats":[{"x":543,"y":280,"w":125},{"x":859,"y":290,"w":152}]},"enemy":{"hero":"volt","name":"Inferno","diff":2,"hp":159,"spd":1.155,"mul":1.29},"rules":{"wins":2,"time":55},"seed":2767441077},
  {"id":70,"name":"L70 Permafrost","arena":{"worldW":1600,"plats":[{"x":496,"y":276,"w":126},{"x":772,"y":301,"w":163},{"x":1068,"y":269,"w":130}]},"enemy":{"hero":"blaze","name":"Permafrost","diff":2,"hp":160,"spd":1.16,"mul":1.3},"rules":{"wins":2,"time":55},"seed":1126909542},
  {"id":71,"name":"L71 Surge","arena":{"worldW":1680,"plats":[{"x":448,"y":273,"w":117},{"x":684,"y":300,"w":154},{"x":980,"y":268,"w":100},{"x":1193,"y":284,"w":127}]},"enemy":{"hero":"volt","name":"Surge","diff":2,"hp":161,"spd":1.165,"mul":1.31},"rules":{"wins":2,"time":55},"seed":3781345303},
  {"id":72,"name":"L72 Emberlord","arena":{"worldW":2020,"plats":[{"x":421,"y":292,"w":138},{"x":677,"y":266,"w":125},{"x":933,"y":301,"w":141},{"x":1189,"y":273,"w":118},{"x":1445,"y":296,"w":145}]},"enemy":{"hero":"blaze","name":"Emberlord","diff":2,"hp":162,"spd":1.17,"mul":1.32},"rules":{"wins":2,"time":55},"seed":2140813768},
  {"id":73,"name":"L73 Ice Warden","arena":{"worldW":1630,"plats":[{"x":454,"y":292,"w":139},{"x":710,"y":273,"w":126},{"x":966,"y":293,"w":132},{"x":1161,"y":282,"w":109}]},"enemy":{"hero":"frost","name":"Ice Warden","diff":2,"hp":163,"spd":1.175,"mul":1.33},"rules":{"wins":2,"time":55},"seed":500282233},
  {"id":74,"name":"L74 Volt Baron","arena":{"worldW":1720,"plats":[{"x":486,"y":285,"w":140},{"x":742,"y":270,"w":127},{"x":1039,"y":294,"w":133},{"x":1240,"y":274,"w":120}]},"enemy":{"hero":"volt","name":"Volt Baron","diff":2,"hp":164,"spd":1.18,"mul":1.34},"rules":{"wins":2,"time":55},"seed":3154717994},
  {"id":75,"name":"L75 War Chief","arena":{"worldW":1520,"plats":[{"x":519,"y":288,"w":141},{"x":815,"y":272,"w":128},{"x":1036,"y":295,"w":124}]},"enemy":{"hero":"blaze","name":"War Chief","diff":2,"hp":165,"spd":1.185,"mul":1.35},"rules":{"wins":2,"time":55},"seed":1514186459},
  {"id":76,"name":"L76 Bone Crusher","arena":{"worldW":1780,"plats":[{"x":432,"y":274,"w":132},{"x":668,"y":299,"w":149},{"x":924,"y":263,"w":105},{"x":1160,"y":288,"w":142}]},"enemy":{"hero":"frost","name":"Bone Crusher","diff":2,"hp":166,"spd":1.144,"mul":1.262},"rules":{"wins":2,"time":50},"seed":4168622220},
  {"id":77,"name":"L77 Skull Breaker","arena":{"worldW":1640,"plats":[{"x":464,"y":267,"w":123},{"x":720,"y":298,"w":160},{"x":1037,"y":276,"w":116}]},"enemy":{"hero":"volt","name":"Skull Breaker","diff":2,"hp":167,"spd":1.148,"mul":1.274},"rules":{"wins":2,"time":50},"seed":2528090685},
  {"id":78,"name":"L78 Grim Fist","arena":{"worldW":1720,"plats":[{"x":447,"y":290,"w":144},{"x":713,"y":262,"w":100},{"x":969,"y":293,"w":127},{"x":1205,"y":277,"w":124}]},"enemy":{"hero":"blaze","name":"Grim Fist","diff":2,"hp":168,"spd":1.152,"mul":1.286},"rules":{"wins":2,"time":50},"seed":887559150},
  {"id":79,"name":"L79 Doom Striker","arena":{"worldW":1520,"plats":[{"x":490,"y":296,"w":155},{"x":826,"y":273,"w":121},{"x":1042,"y":291,"w":118}]},"enemy":{"hero":"frost","name":"Doom Striker","diff":2,"hp":169,"spd":1.156,"mul":1.298},"rules":{"wins":2,"time":50},"seed":3541994911},
  {"id":80,"name":"L80 Nightmare","arena":{"worldW":1780,"plats":[{"x":442,"y":295,"w":146},{"x":759,"y":276,"w":112},{"x":1015,"y":292,"w":139},{"x":1291,"y":262,"w":116}]},"enemy":{"hero":"volt","name":"Nightmare","diff":2,"hp":170,"spd":1.16,"mul":1.31},"rules":{"wins":2,"time":50},"seed":1901463376},
  {"id":81,"name":"L81 Riot Captain","arena":{"worldW":1770,"plats":[{"x":455,"y":284,"w":137},{"x":671,"y":298,"w":143},{"x":927,"y":271,"w":110},{"x":1163,"y":289,"w":147}]},"enemy":{"hero":"frost","name":"Riot Captain","diff":2,"hp":171,"spd":1.164,"mul":1.322},"rules":{"wins":2,"time":50},"seed":260931841},
  {"id":82,"name":"L82 Warden Prime","arena":{"worldW":1480,"plats":[{"x":548,"y":274,"w":138},{"x":864,"y":293,"w":144}]},"enemy":{"hero":"volt","name":"Warden Prime","diff":2,"hp":172,"spd":1.168,"mul":1.334},"rules":{"wins":2,"time":50},"seed":2915367602},
  {"id":83,"name":"L83 Blade Storm","arena":{"worldW":1620,"plats":[{"x":460,"y":279,"w":139},{"x":777,"y":304,"w":155},{"x":1073,"y":272,"w":122}]},"enemy":{"hero":"blaze","name":"Blade Storm","diff":2,"hp":173,"spd":1.172,"mul":1.346},"rules":{"wins":2,"time":50},"seed":1274836067},
  {"id":84,"name":"L84 Thunder Lord","arena":{"worldW":1620,"plats":[{"x":493,"y":294,"w":170},{"x":829,"y":266,"w":116},{"x":1085,"y":291,"w":133}]},"enemy":{"hero":"frost","name":"Thunder Lord","diff":2,"hp":174,"spd":1.176,"mul":1.358},"rules":{"wins":2,"time":50},"seed":3929271828},
  {"id":85,"name":"L85 Frost Tyrant","arena":{"worldW":1880,"plats":[{"x":426,"y":280,"w":130},{"x":662,"y":263,"w":107},{"x":898,"y":293,"w":144},{"x":1134,"y":272,"w":110},{"x":1390,"y":288,"w":127}]},"enemy":{"hero":"volt","name":"Frost Tyrant","diff":2,"hp":175,"spd":1.18,"mul":1.37},"rules":{"wins":2,"time":50},"seed":2288740293},
  {"id":86,"name":"L86 Blaze Tyrant","arena":{"worldW":1650,"plats":[{"x":459,"y":295,"w":131},{"x":715,"y":276,"w":118},{"x":971,"y":296,"w":145},{"x":1187,"y":276,"w":101}]},"enemy":{"hero":"blaze","name":"Blaze Tyrant","diff":2,"hp":176,"spd":1.184,"mul":1.382},"rules":{"wins":2,"time":50},"seed":648208758},
  {"id":87,"name":"L87 Iron Warlord","arena":{"worldW":1740,"plats":[{"x":491,"y":288,"w":132},{"x":747,"y":264,"w":119},{"x":1003,"y":297,"w":146},{"x":1268,"y":277,"w":112}]},"enemy":{"hero":"frost","name":"Iron Warlord","diff":2,"hp":177,"spd":1.188,"mul":1.394},"rules":{"wins":2,"time":50},"seed":3302644519},
  {"id":88,"name":"L88 Arena Champion","arena":{"worldW":1480,"plats":[{"x":524,"y":282,"w":133},{"x":820,"y":275,"w":120},{"x":983,"y":289,"w":137}]},"enemy":{"hero":"volt","name":"Arena Champion","diff":2,"hp":178,"spd":1.192,"mul":1.406},"rules":{"wins":2,"time":50},"seed":1662112984},
  {"id":89,"name":"L89 Shadow Duelist","arena":{"worldW":1520,"plats":[{"x":537,"y":263,"w":104},{"x":793,"y":296,"w":151},{"x":1032,"y":270,"w":128}]},"enemy":{"hero":"blaze","name":"Shadow Duelist","diff":2,"hp":179,"spd":1.196,"mul":1.418},"rules":{"wins":2,"time":50},"seed":21581449},
  {"id":90,"name":"L90 Crimson Emperor","arena":{"worldW":1870,"plats":[{"x":429,"y":294,"w":125},{"x":665,"y":268,"w":122},{"x":901,"y":301,"w":159},{"x":1198,"y":271,"w":105},{"x":1378,"y":292,"w":132}]},"enemy":{"hero":"frost","name":"Crimson Emperor","diff":2,"hp":180,"spd":1.2,"mul":1.43},"rules":{"wins":2,"time":50},"seed":2676017210},
  {"id":91,"name":"L91 Void Striker","arena":{"worldW":1680,"plats":[{"x":452,"y":284,"w":136},{"x":718,"y":265,"w":113},{"x":974,"y":287,"w":140},{"x":1204,"y":280,"w":116}]},"enemy":{"hero":"blaze","name":"Void Striker","diff":2,"hp":181,"spd":1.204,"mul":1.442},"rules":{"wins":2,"time":50},"seed":1035485675},
  {"id":92,"name":"L92 Storm Emperor","arena":{"worldW":1540,"plats":[{"x":495,"y":299,"w":147},{"x":831,"y":276,"w":134},{"x":1070,"y":294,"w":110}]},"enemy":{"hero":"frost","name":"Storm Emperor","diff":2,"hp":182,"spd":1.208,"mul":1.454},"rules":{"wins":2,"time":50},"seed":3689921436},
  {"id":93,"name":"L93 Glacier King","arena":{"worldW":1800,"plats":[{"x":447,"y":298,"w":138},{"x":723,"y":270,"w":125},{"x":1020,"y":295,"w":131},{"x":1296,"y":265,"w":108}]},"enemy":{"hero":"volt","name":"Glacier King","diff":2,"hp":183,"spd":1.212,"mul":1.466},"rules":{"wins":2,"time":50},"seed":2049389901},
  {"id":94,"name":"L94 Infernal King","arena":{"worldW":1560,"plats":[{"x":500,"y":266,"w":119},{"x":736,"y":295,"w":156},{"x":1012,"y":273,"w":122}]},"enemy":{"hero":"blaze","name":"Infernal King","diff":2,"hp":184,"spd":1.216,"mul":1.478},"rules":{"wins":2,"time":50},"seed":408858366},
  {"id":95,"name":"L95 Titan","arena":{"worldW":1680,"plats":[{"x":473,"y":273,"w":120},{"x":709,"y":300,"w":157},{"x":1005,"y":268,"w":103},{"x":1190,"y":284,"w":130}]},"enemy":{"hero":"frost","name":"Titan","diff":2,"hp":185,"spd":1.22,"mul":1.49},"rules":{"wins":2,"time":50},"seed":3063294127},
  {"id":96,"name":"L96 Apex Predator","arena":{"worldW":1640,"plats":[{"x":465,"y":282,"w":131},{"x":741,"y":298,"w":168},{"x":1078,"y":275,"w":114}]},"enemy":{"hero":"volt","name":"Apex Predator","diff":2,"hp":186,"spd":1.224,"mul":1.502},"rules":{"wins":2,"time":50},"seed":1422762592},
  {"id":97,"name":"L97 War Machine","arena":{"worldW":1580,"plats":[{"x":498,"y":288,"w":162},{"x":834,"y":269,"w":129},{"x":1090,"y":285,"w":125}]},"enemy":{"hero":"blaze","name":"War Machine","diff":2,"hp":187,"spd":1.228,"mul":1.514},"rules":{"wins":2,"time":50},"seed":4077198353},
  {"id":98,"name":"L98 Death Punch","arena":{"worldW":1900,"plats":[{"x":431,"y":283,"w":143},{"x":667,"y":266,"w":120},{"x":903,"y":296,"w":136},{"x":1139,"y":266,"w":123},{"x":1395,"y":291,"w":140}]},"enemy":{"hero":"frost","name":"Death Punch","diff":2,"hp":188,"spd":1.232,"mul":1.526},"rules":{"wins":2,"time":50},"seed":2436666818},
  {"id":99,"name":"L99 Final Guard","arena":{"worldW":1520,"plats":[{"x":543,"y":298,"w":164},{"x":880,"y":274,"w":110}]},"enemy":{"hero":"volt","name":"Final Guard","diff":2,"hp":189,"spd":1.236,"mul":1.538},"rules":{"wins":2,"time":50},"seed":796135283},
  {"id":100,"name":"L100 Grand Champion","arena":{"worldW":1780,"plats":[{"x":416,"y":274,"w":135},{"x":652,"y":299,"w":131},{"x":908,"y":263,"w":108},{"x":1144,"y":288,"w":145}]},"enemy":{"hero":"blaze","name":"Grand Champion","diff":2,"hp":220,"spd":1.28,"mul":1.7},"rules":{"wins":2,"time":55},"seed":3450571044},
];

const ARENA_TEMPLATES: readonly Arena[] = [
  {"worldW":1500,"plats":[{"x":520,"y":286,"w":140},{"x":820,"y":274,"w":120},{"x":1080,"y":292,"w":130}]},
  {"worldW":1560,"plats":[{"x":420,"y":292,"w":150},{"x":700,"y":268,"w":110},{"x":980,"y":286,"w":140}]},
  {"worldW":1620,"plats":[{"x":480,"y":280,"w":130},{"x":760,"y":300,"w":160},{"x":1060,"y":272,"w":120}]},
  {"worldW":1500,"plats":[{"x":560,"y":296,"w":160},{"x":860,"y":276,"w":120}]},
  {"worldW":1700,"plats":[{"x":450,"y":288,"w":140},{"x":720,"y":264,"w":110},{"x":980,"y":290,"w":130},{"x":1220,"y":278,"w":120}]},
  {"worldW":1580,"plats":[{"x":500,"y":270,"w":120},{"x":740,"y":294,"w":150},{"x":1020,"y":276,"w":130}]},
  {"worldW":1650,"plats":[{"x":440,"y":296,"w":140},{"x":700,"y":272,"w":120},{"x":960,"y":296,"w":140},{"x":1180,"y":280,"w":110}]},
  {"worldW":1520,"plats":[{"x":520,"y":264,"w":110},{"x":780,"y":292,"w":150},{"x":1040,"y":270,"w":120}]},
  {"worldW":1750,"plats":[{"x":460,"y":282,"w":130},{"x":680,"y":300,"w":150},{"x":940,"y":268,"w":110},{"x":1180,"y":290,"w":140}]},
  {"worldW":1600,"plats":[{"x":500,"y":292,"w":160},{"x":840,"y":268,"w":120},{"x":1100,"y":288,"w":130}]},
  {"worldW":1800,"plats":[{"x":420,"y":278,"w":130},{"x":660,"y":298,"w":140},{"x":920,"y":266,"w":110},{"x":1160,"y":286,"w":140},{"x":1400,"y":274,"w":120}]},
  {"worldW":1540,"plats":[{"x":480,"y":300,"w":150},{"x":820,"y":272,"w":130},{"x":1080,"y":294,"w":120}]},
  {"worldW":1680,"plats":[{"x":460,"y":274,"w":120},{"x":700,"y":296,"w":150},{"x":1000,"y":268,"w":110},{"x":1240,"y":288,"w":130}]},
  {"worldW":1720,"plats":[{"x":500,"y":286,"w":140},{"x":760,"y":266,"w":120},{"x":1020,"y":294,"w":140},{"x":1280,"y":278,"w":120}]},
  {"worldW":1850,"plats":[{"x":440,"y":292,"w":130},{"x":680,"y":270,"w":120},{"x":920,"y":298,"w":150},{"x":1180,"y":272,"w":110},{"x":1420,"y":288,"w":130}]},
  {"worldW":1500,"plats":[{"x":540,"y":278,"w":130},{"x":860,"y":292,"w":150}]},
  {"worldW":1900,"plats":[{"x":420,"y":284,"w":140},{"x":660,"y":262,"w":110},{"x":900,"y":296,"w":140},{"x":1140,"y":270,"w":120},{"x":1400,"y":290,"w":130}]},
  {"worldW":1640,"plats":[{"x":480,"y":268,"w":120},{"x":740,"y":294,"w":150},{"x":1020,"y":276,"w":120},{"x":1260,"y":298,"w":130}]},
  {"worldW":1780,"plats":[{"x":460,"y":296,"w":140},{"x":740,"y":272,"w":120},{"x":1000,"y":292,"w":140},{"x":1280,"y":266,"w":110}]},
  {"worldW":2000,"plats":[{"x":420,"y":290,"w":140},{"x":680,"y":268,"w":120},{"x":940,"y":298,"w":150},{"x":1200,"y":274,"w":120},{"x":1460,"y":292,"w":140}]},
];

export const CAMPAIGN_LEVELS = 100;

const ENDLESS_NAMES_A = ["Rogue", "Wraith", "Titan", "Viper", "Ronin", "Fang", "Golem", "Phantom", "Reaper", "Nomad"];
const ENDLESS_NAMES_B = ["Blaze", "Frost", "Volt", "Storm", "Iron", "Shadow", "Crimson", "Azure", "Dust", "Neon"];

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Deterministic endless generator for level 101+, ported from the legacy
 * `generateLevel`. Same seeded RNG, same arena jitter and same fairness caps;
 * the result always has a reachable platform layout.
 */
export function generateCampaignLevel(num: number): StickmanLevel {
  const n = clampLevel(num);
  const i = Math.max(0, n - 101);
  const seed = ((n * 2654435761) ^ 0xa5f1523d) >>> 0;
  const r = mulberry(seed);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(r() * items.length)] ?? items[0]!;
  const hero = HEROES[(n + Math.floor(n / 7)) % HEROES.length]?.key ?? "blaze";
  const diff = 2;
  const hp = Math.min(320, 200 + Math.floor(i * 2.2) + Math.floor(r() * 18));
  const spd = Math.min(1.45, 1.2 + i * 0.003 + r() * 0.04);
  const mul = Math.min(2.2, 1.55 + i * 0.008 + r() * 0.08);
  const time = Math.max(40, 55 - Math.floor(i / 20));
  const wins = 2;
  // Arena: curated template + deterministic jitter.
  const base = ARENA_TEMPLATES[i % ARENA_TEMPLATES.length] ?? ARENA_TEMPLATES[0]!;
  const worldW = base.worldW + Math.floor(r() * 120) - 40;
  const plats: Platform[] = [];
  for (const p of base.plats) {
    const pw = clamp(p.w + Math.floor(r() * 30) - 15, 90, 180);
    const px = clamp(p.x + Math.floor(r() * 70) - 35, 360, Math.max(360, worldW - 360 - pw));
    let py = clamp(p.y + Math.floor(r() * 26) - 13, 252, 304);
    if (px < 340 || px + pw > worldW - 340) continue;
    if (plats.some((q) => !(px + pw + 30 < q.x || q.x + q.w + 30 < px) && Math.abs(py - q.y) < 40)) {
      py = clamp(py + 44, 252, 304);
      if (plats.some((q) => !(px + pw + 30 < q.x || q.x + q.w + 30 < px) && Math.abs(py - q.y) < 40)) continue;
    }
    plats.push({ x: px | 0, y: py | 0, w: pw | 0 });
  }
  if (plats.length < 2) {
    const arena = genArena(seed);
    return {
      id: n,
      name: `L${n} Endless ${i + 1}`,
      arena: { worldW: arena.worldW, plats: arena.plats },
      enemy: { hero, name: `Endless Rival ${i + 1}`, diff, hp, spd: round3(spd), mul: round3(mul) },
      rules: { wins, time },
      seed,
      endless: true,
    };
  }
  const ename = `${pick(ENDLESS_NAMES_A)} ${pick(ENDLESS_NAMES_B)} ${i + 1}`;
  return {
    id: n,
    name: `L${n} ${ename}`,
    arena: { worldW, plats },
    enemy: { hero, name: ename, diff, hp, spd: round3(spd), mul: round3(mul) },
    rules: { wins, time },
    seed,
    endless: true,
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const stickmanFighterCampaign: LevelCampaign<StickmanLevel> = {
  gameId: "stickman-fighter",
  levels: staticLevels("stickman-fighter", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `stickman-fighter-${String(index).padStart(3, "0")}`,
      index,
      difficulty: 10,
      data: generateCampaignLevel(index),
    };
  },
};

export function levelConfig(index: number): StickmanLevel {
  return getLevel(stickmanFighterCampaign, clampLevel(index)).data;
}
