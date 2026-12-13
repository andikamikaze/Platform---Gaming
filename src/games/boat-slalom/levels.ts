/*
 * Campaign data for boat-slalom. Levels 1-100 are the legacy handcrafted
 * tuning table from Gaming/boat-slalom.js (verbatim); 101+ is the legacy
 * deterministic endless generator (seeded by level number, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  BASE_SPEED,
  CAMPAIGN_LEVELS,
  type BoatSlalomLevel,
  clamp,
} from "./logic";

export { CAMPAIGN_LEVELS };

/* Ported verbatim from Gaming/boat-slalom.js (100 handcrafted courses). */
const LEGACY_LEVELS: readonly BoatSlalomLevel[] = [
  {"id":1,"name":"Calm Cove","seed":2654435761,"gateCount":10,"gapMin":128,"gapMax":146,"patrolCount":1,"patrolAmp":55,"patrolOm":0.48,"curveAmp":30,"speedMult":1.005,"wind":0,"current":0,"driftCount":0,"targetTotal":27.6,"rival":{"name":"Rookie Rival","skill":0.555},"weather":"Calm"},
  {"id":2,"name":"Harbor Gate","seed":1013904226,"gateCount":10,"gapMin":128,"gapMax":146,"patrolCount":1,"patrolAmp":55,"patrolOm":0.52,"curveAmp":31,"speedMult":1.012,"wind":0,"current":0,"driftCount":0,"targetTotal":27.8,"rival":{"name":"Rookie Rival","skill":0.564},"weather":"Calm"},
  {"id":3,"name":"Buoy Basics","seed":3668339987,"gateCount":10,"gapMin":127,"gapMax":145,"patrolCount":1,"patrolAmp":56,"patrolOm":0.55,"curveAmp":31,"speedMult":1.019,"wind":0,"current":0,"driftCount":0,"targetTotal":27.8,"rival":{"name":"Rookie Rival","skill":0.573},"weather":"Calm"},
  {"id":4,"name":"Gentle Bend","seed":2027808452,"gateCount":10,"gapMin":127,"gapMax":145,"patrolCount":1,"patrolAmp":56,"patrolOm":0.59,"curveAmp":32,"speedMult":1.027,"wind":0,"current":0,"driftCount":0,"targetTotal":26.8,"rival":{"name":"Rookie Rival","skill":0.582},"weather":"Calm"},
  {"id":5,"name":"First Wake","seed":387276917,"gateCount":10,"gapMin":126,"gapMax":144,"patrolCount":1,"patrolAmp":56,"patrolOm":0.47,"curveAmp":32,"speedMult":1.034,"wind":0,"current":0,"driftCount":0,"targetTotal":27,"rival":{"name":"Rookie Rival","skill":0.59},"weather":"Calm"},
  {"id":6,"name":"Dock Run","seed":3041712678,"gateCount":10,"gapMin":126,"gapMax":144,"patrolCount":1,"patrolAmp":57,"patrolOm":0.51,"curveAmp":33,"speedMult":1.041,"wind":0,"current":0,"driftCount":0,"targetTotal":27.2,"rival":{"name":"Rookie Rival","skill":0.569},"weather":"Calm"},
  {"id":7,"name":"River Intro","seed":1401181143,"gateCount":10,"gapMin":126,"gapMax":144,"patrolCount":1,"patrolAmp":57,"patrolOm":0.54,"curveAmp":33,"speedMult":1.013,"wind":0,"current":0,"driftCount":0,"targetTotal":27.9,"rival":{"name":"Rookie Rival","skill":0.578},"weather":"Calm"},
  {"id":8,"name":"Easy Slalom","seed":4055616904,"gateCount":10,"gapMin":125,"gapMax":143,"patrolCount":2,"patrolAmp":57,"patrolOm":0.58,"curveAmp":34,"speedMult":1.021,"wind":0,"current":0,"driftCount":0,"targetTotal":26.9,"rival":{"name":"Rookie Rival","skill":0.587},"weather":"Calm"},
  {"id":9,"name":"Morning Tide","seed":2415085369,"gateCount":10,"gapMin":125,"gapMax":143,"patrolCount":2,"patrolAmp":57,"patrolOm":0.61,"curveAmp":34,"speedMult":1.028,"wind":0,"current":0,"driftCount":0,"targetTotal":27.1,"rival":{"name":"Rookie Rival","skill":0.596},"weather":"Calm"},
  {"id":10,"name":"Wide Gate","seed":774553834,"gateCount":10,"gapMin":125,"gapMax":143,"patrolCount":2,"patrolAmp":58,"patrolOm":0.5,"curveAmp":35,"speedMult":1.035,"wind":0,"current":0,"driftCount":0,"targetTotal":27.3,"rival":{"name":"Rookie Rival","skill":0.605},"weather":"Calm"},
  {"id":11,"name":"Creek Turn","seed":3428989595,"gateCount":10,"gapMin":124,"gapMax":142,"patrolCount":2,"patrolAmp":58,"patrolOm":0.54,"curveAmp":36,"speedMult":1.042,"wind":0,"current":0,"driftCount":0,"targetTotal":27.3,"rival":{"name":"Rookie Rival","skill":0.613},"weather":"Calm"},
  {"id":12,"name":"Canal Pass","seed":1788458060,"gateCount":10,"gapMin":124,"gapMax":142,"patrolCount":2,"patrolAmp":58,"patrolOm":0.57,"curveAmp":36,"speedMult":1.049,"wind":0,"current":0,"driftCount":0,"targetTotal":26.3,"rival":{"name":"Rookie Rival","skill":0.592},"weather":"Calm"},
  {"id":13,"name":"Shore Drift","seed":147926525,"gateCount":10,"gapMin":123,"gapMax":141,"patrolCount":2,"patrolAmp":59,"patrolOm":0.61,"curveAmp":37,"speedMult":1.057,"wind":0,"current":0,"driftCount":0,"targetTotal":26.5,"rival":{"name":"Rookie Rival","skill":0.601},"weather":"Calm"},
  {"id":14,"name":"Blue Bend","seed":2802362286,"gateCount":10,"gapMin":123,"gapMax":141,"patrolCount":2,"patrolAmp":59,"patrolOm":0.64,"curveAmp":37,"speedMult":1.029,"wind":0,"current":0,"driftCount":0,"targetTotal":27.3,"rival":{"name":"Rookie Rival","skill":0.61},"weather":"Calm"},
  {"id":15,"name":"Simple Wake","seed":1161830751,"gateCount":10,"gapMin":123,"gapMax":141,"patrolCount":2,"patrolAmp":59,"patrolOm":0.53,"curveAmp":38,"speedMult":1.036,"wind":0,"current":0,"driftCount":0,"targetTotal":27.4,"rival":{"name":"Rookie Rival","skill":0.619},"weather":"Calm"},
  {"id":16,"name":"Gate Line","seed":3816266512,"gateCount":10,"gapMin":122,"gapMax":140,"patrolCount":2,"patrolAmp":60,"patrolOm":0.56,"curveAmp":38,"speedMult":1.043,"wind":0,"current":0,"driftCount":0,"targetTotal":26.4,"rival":{"name":"Rookie Rival","skill":0.628},"weather":"Calm"},
  {"id":17,"name":"Quiet River","seed":2175734977,"gateCount":10,"gapMin":122,"gapMax":140,"patrolCount":3,"patrolAmp":60,"patrolOm":0.6,"curveAmp":39,"speedMult":1.051,"wind":0,"current":0,"driftCount":0,"targetTotal":26.6,"rival":{"name":"Rookie Rival","skill":0.636},"weather":"Calm"},
  {"id":18,"name":"Bay Entry","seed":535203442,"gateCount":10,"gapMin":121,"gapMax":139,"patrolCount":3,"patrolAmp":60,"patrolOm":0.63,"curveAmp":39,"speedMult":1.058,"wind":0,"current":0,"driftCount":0,"targetTotal":26.8,"rival":{"name":"Rookie Rival","skill":0.615},"weather":"Calm"},
  {"id":19,"name":"Soft Current","seed":3189639203,"gateCount":10,"gapMin":121,"gapMax":139,"patrolCount":3,"patrolAmp":60,"patrolOm":0.67,"curveAmp":40,"speedMult":1.065,"wind":0,"current":0,"driftCount":0,"targetTotal":26.9,"rival":{"name":"Rookie Rival","skill":0.624},"weather":"Calm"},
  {"id":20,"name":"Training Run","seed":1549107668,"gateCount":10,"gapMin":121,"gapMax":139,"patrolCount":3,"patrolAmp":61,"patrolOm":0.56,"curveAmp":41,"speedMult":1.072,"wind":0,"current":0,"driftCount":0,"targetTotal":25.9,"rival":{"name":"Rookie Rival","skill":0.633},"weather":"Calm"},
  {"id":21,"name":"River Push","seed":4203543429,"gateCount":11,"gapMin":120,"gapMax":138,"patrolCount":3,"patrolAmp":61,"patrolOm":0.59,"curveAmp":41,"speedMult":1.044,"wind":0,"current":0,"driftCount":0,"targetTotal":28.5,"rival":{"name":"Rookie Rival","skill":0.642},"weather":"Calm"},
  {"id":22,"name":"Twin Buoys","seed":2563011894,"gateCount":11,"gapMin":120,"gapMax":138,"patrolCount":3,"patrolAmp":61,"patrolOm":0.63,"curveAmp":42,"speedMult":1.052,"wind":0,"current":0,"driftCount":0,"targetTotal":28.7,"rival":{"name":"Rookie Rival","skill":0.651},"weather":"Calm"},
  {"id":23,"name":"Choppy Start","seed":922480359,"gateCount":11,"gapMin":120,"gapMax":138,"patrolCount":3,"patrolAmp":62,"patrolOm":0.66,"curveAmp":42,"speedMult":1.059,"wind":0,"current":0,"driftCount":0,"targetTotal":28.7,"rival":{"name":"Rookie Rival","skill":0.659},"weather":"Calm"},
  {"id":24,"name":"Narrowing","seed":3576916120,"gateCount":11,"gapMin":119,"gapMax":137,"patrolCount":4,"patrolAmp":62,"patrolOm":0.7,"curveAmp":43,"speedMult":1.066,"wind":0,"current":0,"driftCount":0,"targetTotal":27.7,"rival":{"name":"Rookie Rival","skill":0.638},"weather":"Calm"},
  {"id":25,"name":"Cross Wake","seed":1936384585,"gateCount":11,"gapMin":119,"gapMax":137,"patrolCount":4,"patrolAmp":62,"patrolOm":0.58,"curveAmp":43,"speedMult":1.073,"wind":0,"current":0,"driftCount":0,"targetTotal":27.9,"rival":{"name":"Rookie Rival","skill":0.647},"weather":"Calm"},
  {"id":26,"name":"Swift Bend","seed":295853050,"gateCount":11,"gapMin":118,"gapMax":136,"patrolCount":4,"patrolAmp":63,"patrolOm":0.62,"curveAmp":44,"speedMult":1.081,"wind":0.7,"current":0,"driftCount":0,"targetTotal":28.1,"rival":{"name":"Rookie Rival","skill":0.656},"weather":"Breezy"},
  {"id":27,"name":"Patrol Watch","seed":2950288811,"gateCount":11,"gapMin":118,"gapMax":136,"patrolCount":4,"patrolAmp":63,"patrolOm":0.65,"curveAmp":44,"speedMult":1.088,"wind":-0.8,"current":0,"driftCount":0,"targetTotal":28.2,"rival":{"name":"Rookie Rival","skill":0.665},"weather":"Breezy"},
  {"id":28,"name":"Gate Sprint","seed":1309757276,"gateCount":11,"gapMin":118,"gapMax":136,"patrolCount":4,"patrolAmp":63,"patrolOm":0.69,"curveAmp":45,"speedMult":1.06,"wind":-0.6,"current":0,"driftCount":0,"targetTotal":27.8,"rival":{"name":"Rookie Rival","skill":0.674},"weather":"Breezy"},
  {"id":29,"name":"Wind Nudge","seed":3964193037,"gateCount":11,"gapMin":117,"gapMax":135,"patrolCount":4,"patrolAmp":63,"patrolOm":0.73,"curveAmp":46,"speedMult":1.067,"wind":-0.4,"current":0,"driftCount":0,"targetTotal":28,"rival":{"name":"Rookie Rival","skill":0.682},"weather":"Breezy"},
  {"id":30,"name":"Current Rise","seed":2323661502,"gateCount":11,"gapMin":117,"gapMax":135,"patrolCount":4,"patrolAmp":64,"patrolOm":0.61,"curveAmp":46,"speedMult":1.074,"wind":-0.2,"current":0,"driftCount":0,"targetTotal":28.2,"rival":{"name":"Rookie Rival","skill":0.661},"weather":"Breezy"},
  {"id":31,"name":"Rocky Pass","seed":683129967,"gateCount":11,"gapMin":116,"gapMax":130,"patrolCount":4,"patrolAmp":64,"patrolOm":0.65,"curveAmp":47,"speedMult":1.082,"wind":0,"current":0,"driftCount":0,"targetTotal":28.2,"rival":{"name":"Rookie Rival","skill":0.67},"weather":"Calm"},
  {"id":32,"name":"Wave Break","seed":3337565728,"gateCount":11,"gapMin":116,"gapMax":130,"patrolCount":4,"patrolAmp":64,"patrolOm":0.68,"curveAmp":47,"speedMult":1.089,"wind":0.2,"current":0,"driftCount":0,"targetTotal":27.2,"rival":{"name":"Rookie Rival","skill":0.679},"weather":"Breezy"},
  {"id":33,"name":"Tight Line","seed":1697034193,"gateCount":11,"gapMin":116,"gapMax":130,"patrolCount":4,"patrolAmp":65,"patrolOm":0.72,"curveAmp":48,"speedMult":1.096,"wind":0.5,"current":0,"driftCount":0,"targetTotal":27.4,"rival":{"name":"Rookie Rival","skill":0.688},"weather":"Breezy"},
  {"id":34,"name":"Harbor Rush","seed":56502658,"gateCount":11,"gapMin":115,"gapMax":129,"patrolCount":4,"patrolAmp":65,"patrolOm":0.75,"curveAmp":48,"speedMult":1.103,"wind":0.7,"current":0,"driftCount":0,"targetTotal":27.6,"rival":{"name":"Pro Rival","skill":0.697},"weather":"Breezy"},
  {"id":35,"name":"Ferry Lane","seed":2710938419,"gateCount":11,"gapMin":115,"gapMax":129,"patrolCount":4,"patrolAmp":65,"patrolOm":0.64,"curveAmp":49,"speedMult":1.076,"wind":1,"current":0,"driftCount":0,"targetTotal":28.3,"rival":{"name":"Pro Rival","skill":0.706},"weather":"Breezy"},
  {"id":36,"name":"Reed Run","seed":1070406884,"gateCount":11,"gapMin":115,"gapMax":129,"patrolCount":4,"patrolAmp":66,"patrolOm":0.67,"curveAmp":49,"speedMult":1.083,"wind":-1,"current":-0.1,"driftCount":0,"targetTotal":27.3,"rival":{"name":"Pro Rival","skill":0.684},"weather":"Breezy"},
  {"id":37,"name":"Bridge Gap","seed":3724842645,"gateCount":11,"gapMin":114,"gapMax":128,"patrolCount":4,"patrolAmp":66,"patrolOm":0.71,"curveAmp":50,"speedMult":1.09,"wind":-0.8,"current":0,"driftCount":0,"targetTotal":27.5,"rival":{"name":"Pro Rival","skill":0.693},"weather":"Breezy"},
  {"id":38,"name":"Foam Trail","seed":2084311110,"gateCount":11,"gapMin":114,"gapMax":128,"patrolCount":4,"patrolAmp":66,"patrolOm":0.75,"curveAmp":51,"speedMult":1.097,"wind":-0.5,"current":0,"driftCount":0,"targetTotal":27.7,"rival":{"name":"Pro Rival","skill":0.702},"weather":"Breezy"},
  {"id":39,"name":"Side Current","seed":443779575,"gateCount":11,"gapMin":113,"gapMax":127,"patrolCount":4,"patrolAmp":67,"patrolOm":0.78,"curveAmp":51,"speedMult":1.104,"wind":-0.3,"current":0,"driftCount":0,"targetTotal":27.8,"rival":{"name":"Pro Rival","skill":0.711},"weather":"Breezy"},
  {"id":40,"name":"Marker Dash","seed":3098215336,"gateCount":11,"gapMin":113,"gapMax":127,"patrolCount":5,"patrolAmp":67,"patrolOm":0.67,"curveAmp":52,"speedMult":1.112,"wind":0,"current":0.1,"driftCount":0,"targetTotal":26.8,"rival":{"name":"Pro Rival","skill":0.72},"weather":"Current"},
  {"id":41,"name":"Rapid Intro","seed":1457683801,"gateCount":11,"gapMin":113,"gapMax":127,"patrolCount":5,"patrolAmp":67,"patrolOm":0.7,"curveAmp":52,"speedMult":1.119,"wind":0.3,"current":0.1,"driftCount":0,"targetTotal":26.9,"rival":{"name":"Pro Rival","skill":0.729},"weather":"Breezy"},
  {"id":42,"name":"White Wake","seed":4112119562,"gateCount":11,"gapMin":112,"gapMax":126,"patrolCount":5,"patrolAmp":67,"patrolOm":0.74,"curveAmp":53,"speedMult":1.091,"wind":0.6,"current":0.2,"driftCount":0,"targetTotal":27.7,"rival":{"name":"Pro Rival","skill":0.707},"weather":"Breezy"},
  {"id":43,"name":"Tight Slalom","seed":2471588027,"gateCount":11,"gapMin":112,"gapMax":126,"patrolCount":5,"patrolAmp":68,"patrolOm":0.77,"curveAmp":53,"speedMult":1.098,"wind":0.9,"current":0.3,"driftCount":0,"targetTotal":27.8,"rival":{"name":"Pro Rival","skill":0.716},"weather":"Breezy"},
  {"id":44,"name":"Windy Reach","seed":831056492,"gateCount":11,"gapMin":111,"gapMax":125,"patrolCount":5,"patrolAmp":68,"patrolOm":0.81,"curveAmp":54,"speedMult":1.106,"wind":1.3,"current":-0.3,"driftCount":0,"targetTotal":26.8,"rival":{"name":"Pro Rival","skill":0.725},"weather":"Breezy"},
  {"id":45,"name":"Patrol Alley","seed":3485492253,"gateCount":11,"gapMin":111,"gapMax":125,"patrolCount":5,"patrolAmp":68,"patrolOm":0.69,"curveAmp":54,"speedMult":1.113,"wind":-1.3,"current":-0.2,"driftCount":0,"targetTotal":27,"rival":{"name":"Pro Rival","skill":0.734},"weather":"Breezy"},
  {"id":46,"name":"Current Cut","seed":1844960718,"gateCount":12,"gapMin":111,"gapMax":125,"patrolCount":5,"patrolAmp":69,"patrolOm":0.73,"curveAmp":55,"speedMult":1.12,"wind":-1,"current":-0.2,"driftCount":0,"targetTotal":28.9,"rival":{"name":"Pro Rival","skill":0.743},"weather":"Breezy"},
  {"id":47,"name":"Buoy Maze","seed":204429183,"gateCount":12,"gapMin":110,"gapMax":124,"patrolCount":5,"patrolAmp":69,"patrolOm":0.77,"curveAmp":56,"speedMult":1.127,"wind":-0.7,"current":-0.1,"driftCount":0,"targetTotal":29,"rival":{"name":"Pro Rival","skill":0.752},"weather":"Breezy"},
  {"id":48,"name":"Storm Prep","seed":2858864944,"gateCount":12,"gapMin":110,"gapMax":124,"patrolCount":5,"patrolAmp":69,"patrolOm":0.8,"curveAmp":56,"speedMult":1.134,"wind":-0.3,"current":-0.1,"driftCount":0,"targetTotal":28,"rival":{"name":"Pro Rival","skill":0.73},"weather":"Breezy"},
  {"id":49,"name":"River Sprint","seed":1218333409,"gateCount":12,"gapMin":110,"gapMax":124,"patrolCount":5,"patrolAmp":70,"patrolOm":0.84,"curveAmp":57,"speedMult":1.107,"wind":0,"current":0,"driftCount":0,"targetTotal":28.8,"rival":{"name":"Pro Rival","skill":0.739},"weather":"Calm"},
  {"id":50,"name":"Midway Trial","seed":3872769170,"gateCount":12,"gapMin":109,"gapMax":123,"patrolCount":6,"patrolAmp":70,"patrolOm":0.72,"curveAmp":57,"speedMult":1.114,"wind":0.4,"current":0.1,"driftCount":0,"targetTotal":29,"rival":{"name":"Pro Rival","skill":0.748},"weather":"Breezy"},
  {"id":51,"name":"Rough Water","seed":2232237635,"gateCount":12,"gapMin":109,"gapMax":123,"patrolCount":6,"patrolAmp":70,"patrolOm":0.76,"curveAmp":58,"speedMult":1.121,"wind":0.7,"current":0.1,"driftCount":1,"targetTotal":29.1,"rival":{"name":"Pro Rival","skill":0.757},"weather":"Breezy"},
  {"id":52,"name":"Crosswind","seed":591706100,"gateCount":12,"gapMin":108,"gapMax":122,"patrolCount":6,"patrolAmp":70,"patrolOm":0.79,"curveAmp":58,"speedMult":1.128,"wind":1.1,"current":0.2,"driftCount":2,"targetTotal":28.1,"rival":{"name":"Pro Rival","skill":0.766},"weather":"Breezy"},
  {"id":53,"name":"Patrol Gauntlet","seed":3246141861,"gateCount":12,"gapMin":108,"gapMax":122,"patrolCount":6,"patrolAmp":71,"patrolOm":0.83,"curveAmp":59,"speedMult":1.136,"wind":1.5,"current":0.3,"driftCount":3,"targetTotal":28.2,"rival":{"name":"Pro Rival","skill":0.775},"weather":"Breezy"},
  {"id":54,"name":"Narrow Wake","seed":1605610326,"gateCount":12,"gapMin":108,"gapMax":122,"patrolCount":6,"patrolAmp":71,"patrolOm":0.86,"curveAmp":59,"speedMult":1.143,"wind":-1.5,"current":0.3,"driftCount":1,"targetTotal":28.4,"rival":{"name":"Pro Rival","skill":0.753},"weather":"Breezy"},
  {"id":55,"name":"Surge Channel","seed":4260046087,"gateCount":12,"gapMin":107,"gapMax":121,"patrolCount":6,"patrolAmp":71,"patrolOm":0.75,"curveAmp":60,"speedMult":1.15,"wind":-1.2,"current":-0.3,"driftCount":2,"targetTotal":28.5,"rival":{"name":"Pro Rival","skill":0.762},"weather":"Breezy"},
  {"id":56,"name":"Rock Garden","seed":2619514552,"gateCount":12,"gapMin":107,"gapMax":121,"patrolCount":6,"patrolAmp":72,"patrolOm":0.79,"curveAmp":61,"speedMult":1.122,"wind":-0.8,"current":-0.3,"driftCount":3,"targetTotal":28.1,"rival":{"name":"Pro Rival","skill":0.771},"weather":"Breezy"},
  {"id":57,"name":"Fast Current","seed":978983017,"gateCount":12,"gapMin":107,"gapMax":121,"patrolCount":6,"patrolAmp":72,"patrolOm":0.82,"curveAmp":61,"speedMult":1.129,"wind":-0.4,"current":-0.2,"driftCount":1,"targetTotal":28.3,"rival":{"name":"Pro Rival","skill":0.78},"weather":"Breezy"},
  {"id":58,"name":"Buoy Trap","seed":3633418778,"gateCount":12,"gapMin":106,"gapMax":120,"patrolCount":6,"patrolAmp":72,"patrolOm":0.86,"curveAmp":62,"speedMult":1.137,"wind":0,"current":-0.1,"driftCount":2,"targetTotal":28.5,"rival":{"name":"Pro Rival","skill":0.789},"weather":"Current"},
  {"id":59,"name":"Storm Bend","seed":1992887243,"gateCount":12,"gapMin":106,"gapMax":120,"patrolCount":6,"patrolAmp":73,"patrolOm":0.89,"curveAmp":62,"speedMult":1.144,"wind":0.4,"current":-0.1,"driftCount":3,"targetTotal":28.6,"rival":{"name":"Pro Rival","skill":0.798},"weather":"Breezy"},
  {"id":60,"name":"Breakwater","seed":352355708,"gateCount":12,"gapMin":105,"gapMax":119,"patrolCount":7,"patrolAmp":73,"patrolOm":0.78,"curveAmp":63,"speedMult":1.151,"wind":0.9,"current":0,"driftCount":1,"targetTotal":27.6,"rival":{"name":"Pro Rival","skill":0.776},"weather":"Breezy"},
  {"id":61,"name":"Whirl Edge","seed":3006791469,"gateCount":12,"gapMin":105,"gapMax":115,"patrolCount":7,"patrolAmp":73,"patrolOm":0.81,"curveAmp":63,"speedMult":1.158,"wind":1.3,"current":0.1,"driftCount":2,"targetTotal":27.8,"rival":{"name":"Pro Rival","skill":0.785},"weather":"Breezy"},
  {"id":62,"name":"Hard Pass","seed":1366259934,"gateCount":12,"gapMin":105,"gapMax":115,"patrolCount":7,"patrolAmp":73,"patrolOm":0.85,"curveAmp":64,"speedMult":1.166,"wind":1.8,"current":0.1,"driftCount":3,"targetTotal":27.9,"rival":{"name":"Pro Rival","skill":0.794},"weather":"Breezy"},
  {"id":63,"name":"Gale Gate","seed":4020695695,"gateCount":12,"gapMin":104,"gapMax":114,"patrolCount":7,"patrolAmp":74,"patrolOm":0.88,"curveAmp":64,"speedMult":1.138,"wind":-1.8,"current":0.2,"driftCount":1,"targetTotal":28.7,"rival":{"name":"Pro Rival","skill":0.803},"weather":"Breezy"},
  {"id":64,"name":"Rapid Fire","seed":2380164160,"gateCount":12,"gapMin":104,"gapMax":114,"patrolCount":7,"patrolAmp":74,"patrolOm":0.92,"curveAmp":65,"speedMult":1.145,"wind":-1.4,"current":0.3,"driftCount":2,"targetTotal":27.6,"rival":{"name":"Pro Rival","skill":0.812},"weather":"Breezy"},
  {"id":65,"name":"Tide Race","seed":739632625,"gateCount":12,"gapMin":103,"gapMax":113,"patrolCount":7,"patrolAmp":74,"patrolOm":0.81,"curveAmp":66,"speedMult":1.152,"wind":-0.9,"current":0.4,"driftCount":3,"targetTotal":27.8,"rival":{"name":"Pro Rival","skill":0.821},"weather":"Breezy"},
  {"id":66,"name":"Ferry Cross","seed":3394068386,"gateCount":12,"gapMin":103,"gapMax":113,"patrolCount":7,"patrolAmp":75,"patrolOm":0.84,"curveAmp":66,"speedMult":1.159,"wind":-0.5,"current":-0.4,"driftCount":1,"targetTotal":28,"rival":{"name":"Pro Rival","skill":0.799},"weather":"Breezy"},
  {"id":67,"name":"Chicane","seed":1753536851,"gateCount":12,"gapMin":103,"gapMax":113,"patrolCount":7,"patrolAmp":75,"patrolOm":0.88,"curveAmp":67,"speedMult":1.167,"wind":0,"current":-0.3,"driftCount":2,"targetTotal":28.1,"rival":{"name":"Ace Rival","skill":0.808},"weather":"Current"},
  {"id":68,"name":"Whitewater","seed":113005316,"gateCount":12,"gapMin":102,"gapMax":112,"patrolCount":7,"patrolAmp":75,"patrolOm":0.91,"curveAmp":67,"speedMult":1.174,"wind":0.5,"current":-0.2,"driftCount":3,"targetTotal":27.1,"rival":{"name":"Ace Rival","skill":0.817},"weather":"Breezy"},
  {"id":69,"name":"Tempest Run","seed":2767441077,"gateCount":12,"gapMin":102,"gapMax":112,"patrolCount":7,"patrolAmp":76,"patrolOm":0.95,"curveAmp":68,"speedMult":1.181,"wind":1,"current":-0.2,"driftCount":1,"targetTotal":27.3,"rival":{"name":"Ace Rival","skill":0.826},"weather":"Breezy"},
  {"id":70,"name":"Iron Slalom","seed":1126909542,"gateCount":12,"gapMin":102,"gapMax":112,"patrolCount":7,"patrolAmp":76,"patrolOm":0.83,"curveAmp":68,"speedMult":1.153,"wind":1.5,"current":-0.1,"driftCount":2,"targetTotal":28.1,"rival":{"name":"Ace Rival","skill":0.835},"weather":"Breezy"},
  {"id":71,"name":"Expert Bend","seed":3781345303,"gateCount":12,"gapMin":101,"gapMax":111,"patrolCount":7,"patrolAmp":76,"patrolOm":0.87,"curveAmp":69,"speedMult":1.161,"wind":2,"current":0,"driftCount":3,"targetTotal":28.2,"rival":{"name":"Ace Rival","skill":0.844},"weather":"Breezy"},
  {"id":72,"name":"Gale Force","seed":2140813768,"gateCount":12,"gapMin":101,"gapMax":111,"patrolCount":7,"patrolAmp":77,"patrolOm":0.9,"curveAmp":69,"speedMult":1.168,"wind":-2.1,"current":0.1,"driftCount":1,"targetTotal":27.2,"rival":{"name":"Ace Rival","skill":0.823},"weather":"Breezy"},
  {"id":73,"name":"Patrol Storm","seed":500282233,"gateCount":12,"gapMin":100,"gapMax":110,"patrolCount":7,"patrolAmp":77,"patrolOm":0.94,"curveAmp":70,"speedMult":1.175,"wind":-1.6,"current":0.2,"driftCount":2,"targetTotal":27.4,"rival":{"name":"Ace Rival","skill":0.831},"weather":"Breezy"},
  {"id":74,"name":"Narrow Surge","seed":3154717994,"gateCount":12,"gapMin":100,"gapMax":110,"patrolCount":7,"patrolAmp":77,"patrolOm":0.98,"curveAmp":71,"speedMult":1.182,"wind":-1.1,"current":0.3,"driftCount":3,"targetTotal":27.6,"rival":{"name":"Ace Rival","skill":0.84},"weather":"Breezy"},
  {"id":75,"name":"Rapid Gauntlet","seed":1514186459,"gateCount":12,"gapMin":100,"gapMax":110,"patrolCount":8,"patrolAmp":77,"patrolOm":0.86,"curveAmp":71,"speedMult":1.189,"wind":-0.5,"current":0.4,"driftCount":1,"targetTotal":27.7,"rival":{"name":"Ace Rival","skill":0.849},"weather":"Breezy"},
  {"id":76,"name":"Cyclone Gate","seed":4168622220,"gateCount":13,"gapMin":99,"gapMax":109,"patrolCount":8,"patrolAmp":78,"patrolOm":0.9,"curveAmp":72,"speedMult":1.197,"wind":0,"current":0.5,"driftCount":2,"targetTotal":28.3,"rival":{"name":"Ace Rival","skill":0.858},"weather":"Current"},
  {"id":77,"name":"Wild Current","seed":2528090685,"gateCount":13,"gapMin":99,"gapMax":109,"patrolCount":8,"patrolAmp":78,"patrolOm":0.93,"curveAmp":72,"speedMult":1.169,"wind":0.6,"current":-0.5,"driftCount":3,"targetTotal":29.1,"rival":{"name":"Ace Rival","skill":0.867},"weather":"Breezy"},
  {"id":78,"name":"Buoy Hell","seed":887559150,"gateCount":13,"gapMin":98,"gapMax":108,"patrolCount":8,"patrolAmp":78,"patrolOm":0.97,"curveAmp":73,"speedMult":1.176,"wind":1.1,"current":-0.4,"driftCount":1,"targetTotal":29.3,"rival":{"name":"Ace Rival","skill":0.846},"weather":"Breezy"},
  {"id":79,"name":"Storm Sprint","seed":3541994911,"gateCount":13,"gapMin":98,"gapMax":108,"patrolCount":8,"patrolAmp":79,"patrolOm":1,"curveAmp":73,"speedMult":1.183,"wind":1.7,"current":-0.3,"driftCount":2,"targetTotal":29.3,"rival":{"name":"Ace Rival","skill":0.854},"weather":"Breezy"},
  {"id":80,"name":"Breaker Run","seed":1901463376,"gateCount":13,"gapMin":98,"gapMax":108,"patrolCount":8,"patrolAmp":79,"patrolOm":0.89,"curveAmp":74,"speedMult":1.191,"wind":2.3,"current":-0.2,"driftCount":3,"targetTotal":28.3,"rival":{"name":"Ace Rival","skill":0.863},"weather":"Breezy"},
  {"id":81,"name":"Vortex Pass","seed":260931841,"gateCount":13,"gapMin":97,"gapMax":107,"patrolCount":8,"patrolAmp":79,"patrolOm":0.92,"curveAmp":74,"speedMult":1.198,"wind":-2.3,"current":-0.1,"driftCount":3,"targetTotal":28.5,"rival":{"name":"Ace Rival","skill":0.872},"weather":"Breezy"},
  {"id":82,"name":"Raging Tide","seed":2915367602,"gateCount":13,"gapMin":97,"gapMax":107,"patrolCount":8,"patrolAmp":80,"patrolOm":0.96,"curveAmp":75,"speedMult":1.205,"wind":-1.8,"current":0,"driftCount":4,"targetTotal":28.7,"rival":{"name":"Ace Rival","skill":0.881},"weather":"Breezy"},
  {"id":83,"name":"Cliff Wake","seed":1274836067,"gateCount":13,"gapMin":97,"gapMax":107,"patrolCount":8,"patrolAmp":80,"patrolOm":1,"curveAmp":76,"speedMult":1.212,"wind":-1.2,"current":0.1,"driftCount":5,"targetTotal":28.8,"rival":{"name":"Ace Rival","skill":0.89},"weather":"Breezy"},
  {"id":84,"name":"Thunder Slalom","seed":3929271828,"gateCount":13,"gapMin":96,"gapMax":106,"patrolCount":8,"patrolAmp":80,"patrolOm":1.03,"curveAmp":76,"speedMult":1.184,"wind":-0.6,"current":0.2,"driftCount":2,"targetTotal":28.4,"rival":{"name":"Ace Rival","skill":0.869},"weather":"Breezy"},
  {"id":85,"name":"Elite Gate","seed":2288740293,"gateCount":13,"gapMin":96,"gapMax":106,"patrolCount":8,"patrolAmp":80,"patrolOm":0.92,"curveAmp":77,"speedMult":1.192,"wind":0,"current":0.3,"driftCount":3,"targetTotal":28.6,"rival":{"name":"Ace Rival","skill":0.877},"weather":"Current"},
  {"id":86,"name":"Hurricane Bend","seed":648208758,"gateCount":13,"gapMin":95,"gapMax":105,"patrolCount":8,"patrolAmp":81,"patrolOm":0.95,"curveAmp":77,"speedMult":1.199,"wind":0.6,"current":0.4,"driftCount":4,"targetTotal":28.8,"rival":{"name":"Ace Rival","skill":0.886},"weather":"Breezy"},
  {"id":87,"name":"Maelstrom","seed":3302644519,"gateCount":13,"gapMin":95,"gapMax":105,"patrolCount":8,"patrolAmp":81,"patrolOm":0.99,"curveAmp":78,"speedMult":1.206,"wind":1.3,"current":0.5,"driftCount":5,"targetTotal":28.9,"rival":{"name":"Ace Rival","skill":0.895},"weather":"Breezy"},
  {"id":88,"name":"Final Current","seed":1662112984,"gateCount":13,"gapMin":95,"gapMax":105,"patrolCount":8,"patrolAmp":81,"patrolOm":1.02,"curveAmp":78,"speedMult":1.213,"wind":1.9,"current":-0.5,"driftCount":2,"targetTotal":27.9,"rival":{"name":"Ace Rival","skill":0.904},"weather":"Breezy"},
  {"id":89,"name":"Apex Run","seed":21581449,"gateCount":13,"gapMin":94,"gapMax":104,"patrolCount":8,"patrolAmp":82,"patrolOm":1.06,"curveAmp":79,"speedMult":1.221,"wind":2.6,"current":-0.4,"driftCount":3,"targetTotal":28,"rival":{"name":"Ace Rival","skill":0.913},"weather":"Breezy"},
  {"id":90,"name":"Master Slalom","seed":2676017210,"gateCount":13,"gapMin":94,"gapMax":104,"patrolCount":9,"patrolAmp":82,"patrolOm":0.94,"curveAmp":79,"speedMult":1.228,"wind":-2.6,"current":-0.3,"driftCount":4,"targetTotal":28.2,"rival":{"name":"Ace Rival","skill":0.892},"weather":"Breezy"},
  {"id":91,"name":"Legend Cove","seed":1035485675,"gateCount":13,"gapMin":93,"gapMax":103,"patrolCount":9,"patrolAmp":82,"patrolOm":0.98,"curveAmp":80,"speedMult":1.2,"wind":-2,"current":-0.2,"driftCount":5,"targetTotal":28.9,"rival":{"name":"Legend Rival","skill":0.9},"weather":"Breezy"},
  {"id":92,"name":"Legend Bend","seed":3689921436,"gateCount":13,"gapMin":93,"gapMax":103,"patrolCount":9,"patrolAmp":83,"patrolOm":1.02,"curveAmp":81,"speedMult":1.207,"wind":-1.3,"current":-0.1,"driftCount":2,"targetTotal":27.9,"rival":{"name":"Legend Rival","skill":0.909},"weather":"Breezy"},
  {"id":93,"name":"Legend Wake","seed":2049389901,"gateCount":13,"gapMin":93,"gapMax":103,"patrolCount":9,"patrolAmp":83,"patrolOm":1.05,"curveAmp":81,"speedMult":1.214,"wind":-0.7,"current":0,"driftCount":3,"targetTotal":28.1,"rival":{"name":"Legend Rival","skill":0.918},"weather":"Breezy"},
  {"id":94,"name":"Legend Patrol","seed":408858366,"gateCount":13,"gapMin":92,"gapMax":102,"patrolCount":9,"patrolAmp":83,"patrolOm":1.09,"curveAmp":82,"speedMult":1.222,"wind":0,"current":0.1,"driftCount":4,"targetTotal":28.3,"rival":{"name":"Legend Rival","skill":0.927},"weather":"Current"},
  {"id":95,"name":"Legend Wind","seed":3063294127,"gateCount":13,"gapMin":92,"gapMax":102,"patrolCount":9,"patrolAmp":83,"patrolOm":0.97,"curveAmp":82,"speedMult":1.229,"wind":0.7,"current":0.2,"driftCount":5,"targetTotal":28.4,"rival":{"name":"Legend Rival","skill":0.936},"weather":"Breezy"},
  {"id":96,"name":"Legend Current","seed":1422762592,"gateCount":13,"gapMin":92,"gapMax":102,"patrolCount":9,"patrolAmp":84,"patrolOm":1.01,"curveAmp":83,"speedMult":1.236,"wind":1.4,"current":0.3,"driftCount":2,"targetTotal":27.4,"rival":{"name":"Legend Rival","skill":0.915},"weather":"Breezy"},
  {"id":97,"name":"Legend Gate","seed":4077198353,"gateCount":13,"gapMin":91,"gapMax":101,"patrolCount":9,"patrolAmp":84,"patrolOm":1.04,"curveAmp":83,"speedMult":1.243,"wind":2.1,"current":0.5,"driftCount":3,"targetTotal":27.6,"rival":{"name":"Legend Rival","skill":0.923},"weather":"Breezy"},
  {"id":98,"name":"Legend Storm","seed":2436666818,"gateCount":13,"gapMin":91,"gapMax":101,"patrolCount":9,"patrolAmp":84,"patrolOm":1.08,"curveAmp":84,"speedMult":1.216,"wind":2.8,"current":0.6,"driftCount":4,"targetTotal":28.4,"rival":{"name":"Legend Rival","skill":0.932},"weather":"Breezy"},
  {"id":99,"name":"Legend Surge","seed":796135283,"gateCount":13,"gapMin":90,"gapMax":100,"patrolCount":9,"patrolAmp":85,"patrolOm":1.11,"curveAmp":84,"speedMult":1.223,"wind":-2.9,"current":-0.6,"driftCount":5,"targetTotal":28.5,"rival":{"name":"Legend Rival","skill":0.941},"weather":"Breezy"},
  {"id":100,"name":"Legend Master","seed":3450571044,"gateCount":13,"gapMin":90,"gapMax":100,"patrolCount":9,"patrolAmp":85,"patrolOm":1,"curveAmp":85,"speedMult":1.23,"wind":-2.2,"current":-0.5,"driftCount":2,"targetTotal":27.5,"rival":{"name":"Legend Rival","skill":0.95},"weather":"Breezy"},
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/* ---- Endless generator 101+: deterministic by level number ----
   Ported from the legacy generator: difficulty ramps for 80 levels and then
   plateaus, while every parameter stays inside the validated ranges. */
export function generateEndlessLevel(levelNum: number): BoatSlalomLevel {
  const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNum));
  const t = Math.min(1, (num - 100) / 80);
  const seed = ((num * 2654435761) ^ 0x9e3779b9) >>> 0;
  const gateCount = 13 + (num % 3 === 0 ? 1 : 0);
  const gapMin = Math.max(78, Math.round(90 - t * 10 - (num % 5)));
  const gapMax = gapMin + 9;
  const patrolCount = Math.min(14, 9 + Math.floor((num - 100) / 12));
  const patrolAmp = Math.min(100, Math.round(85 + t * 12));
  const patrolOm = Number((1 + t * 0.35 + (num % 7) * 0.02).toFixed(2));
  const curveAmp = Math.min(110, Math.round(85 + t * 20));
  const speedMult = Number((1.23 + t * 0.25 + (num % 6) * 0.008).toFixed(3));
  const wind = Number((((num % 13) - 6) * 0.55).toFixed(1));
  const current = Number((((num % 11) - 5) * 0.12).toFixed(1));
  const driftCount = 2 + (num % 5);
  const rivalSkill = Math.min(0.985, Number((0.95 + t * 0.03 + (num % 4) * 0.003).toFixed(3)));
  const baseTime = Number(
    ((gateCount * 230) / (BASE_SPEED * speedMult) + 3.8 + t * 2).toFixed(1),
  );
  const targetTotal = Number((baseTime + 4.5 - t * 1.2 + (num % 4) * 0.4).toFixed(1));
  const weather = Math.abs(wind) > 2.2 ? "Gusty" : Math.abs(current) > 0.45 ? "Strong Current" : "Breezy";
  return {
    id: num,
    name: `Endless ${num}`,
    seed,
    gateCount,
    gapMin,
    gapMax,
    patrolCount,
    patrolAmp,
    patrolOm,
    curveAmp,
    speedMult,
    wind,
    current,
    driftCount,
    targetTotal,
    rival: { name: "Endless Rival", skill: rivalSkill },
    weather,
    endless: true,
  };
}

export const boatSlalomCampaign: LevelCampaign<BoatSlalomLevel> = {
  gameId: "boat-slalom",
  levels: staticLevels("boat-slalom", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `boat-slalom-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): BoatSlalomLevel {
  return getLevel(boatSlalomCampaign, clamp(Math.floor(index), 1, Number.MAX_SAFE_INTEGER)).data;
}
