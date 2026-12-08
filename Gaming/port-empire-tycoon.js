/*
 * port-empire-tycoon.js - Port Empire
 * Manage a bustling port: build cranes and warehouses, process ships and grow
 * your balance. Campaign: 100 handcrafted levels + endless generator 101+.
 *
 * Format template: export META + export mount(root, context).
 * After changing this file run: node tools/build-games-manifest.mjs
 */

import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "port-empire-tycoon",
  name: "Port Empire",
  category: "simulation",
  catLabel: "Simulation",
  desc: "Manage a bustling port, build facilities, load/unload cargo, and maximize your profits while keeping ships happy.",
  bg: ["#1e3a8a", "#3b82f6"],
  bestKey: "portEmpireBest",
};

/* ============================================================================
 * CAMPAIGN CORE (pure logic - no DOM, no localStorage)
 * ==========================================================================*/

export const MAX_PREDEFINED = 100;
export const CAMPAIGN_SCHEMA = 1;
export const CAMPAIGN_KEY = "portEmpireCampaignV1";

const LEGACY_BEST_KEY = "portEmpireBest";
const LEGACY_PROGRESS_KEYS = ["portEmpireProgress", "portEmpireCampaign", "portEmpireCampaignV0"];

const CRANE_BASE_COST = 1500;
const WAREHOUSE_BASE_COST = 2000;
const CRANE_UPKEEP = 50;
const WAREHOUSE_UPKEEP = 100;
const SHIP_WAIT_LIMIT = 5;
const SHIP_NAMES = ["MV Ocean", "SS Cargo", "Blue Wave", "Titan", "Neptune", "Star Voyager"];

/*
 * LEVELS shape (simulation campaign, per GAME_LEVEL_AUDIT.md):
 * { id, name, startMoney, targetMoney, dayLimit,
 *   start: { docks, cranes, warehouses, reputation },
 *   modifiers: { incomeMul, costMul, eventBias },
 *   ai: { skill, aggression }, seed, note }
 *
 * - startMoney/targetMoney: money KPI target for the level.
 * - dayLimit: hard deadline (the game is turn/day based, so this replaces
 *   timeLimitSec from the generic suggestion).
 * - modifiers.incomeMul: unload/load/departure income multiplier.
 * - modifiers.costMul: build cost multiplier (upkeep scales at 35% of it).
 * - modifiers.eventBias: 0..1 traffic pressure (more/bigger ships).
 * - ai.skill: rival port pace; ai.aggression: how much the rival gains when
 *   a ship leaves your queue.
 * - seed: deterministic ship traffic for the level.
 * - note: handcrafted intent shown in-game.
 */
export const LEVELS = [
  { id:1, name:"First Light", startMoney:5000, targetMoney:8400, dayLimit:10, modifiers:{incomeMul:1.6,costMul:1,eventBias:0}, ai:{skill:5,aggression:0}, seed:7037, note:"Tutorial: press Next Day, serve ships and keep the dock clear." },
  { id:2, name:"Morning Tide", startMoney:5000, targetMoney:8700, dayLimit:10, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.05}, ai:{skill:8,aggression:0}, seed:7074, note:"A little more traffic; learn when to queue ships." },
  { id:3, name:"Third Crane", startMoney:5000, targetMoney:8200, dayLimit:10, start:{docks:3,cranes:3,warehouses:2,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.08}, ai:{skill:10,aggression:0}, seed:7111, note:"Start with an extra crane: more processing power, more upkeep." },
  { id:4, name:"Warehouse Watch", startMoney:5000, targetMoney:8600, dayLimit:10, start:{docks:3,cranes:2,warehouses:1,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.1}, ai:{skill:12,aggression:0}, seed:7148, note:"Only one warehouse: watch the cargo ceiling." },
  { id:5, name:"Busy Dock", startMoney:5000, targetMoney:7700, dayLimit:10, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.15}, ai:{skill:14,aggression:0}, seed:7185, note:"More ships per day; docking order starts to matter." },
  { id:6, name:"Cargo Mix", startMoney:5000, targetMoney:8400, dayLimit:10, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.2}, ai:{skill:16,aggression:0}, seed:7222, note:"Mixed cargo sizes - unload first, then load." },
  { id:7, name:"Short Berth", startMoney:5000, targetMoney:9100, dayLimit:11, start:{docks:2,cranes:2,warehouses:2,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.15}, ai:{skill:18,aggression:0}, seed:7259, note:"Two docks only: ships wait longer." },
  { id:8, name:"Extra Hold", startMoney:5000, targetMoney:8300, dayLimit:11, start:{docks:3,cranes:2,warehouses:3,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.2}, ai:{skill:20,aggression:0}, seed:7296, note:"Three warehouses: storage is cheap, upkeep is not." },
  { id:9, name:"Night Shift", startMoney:5000, targetMoney:8500, dayLimit:11, modifiers:{incomeMul:1.58,costMul:1,eventBias:0.25}, ai:{skill:22,aggression:0}, seed:7333, note:"Slightly lower cargo income; efficiency matters." },
  { id:10, name:"First Squeeze", startMoney:5000, targetMoney:12500, dayLimit:13, modifiers:{incomeMul:1.6,costMul:1.05,eventBias:0.25}, ai:{skill:24,aggression:0}, seed:7370, note:"First cost modifier - builds cost more." },
  { id:11, name:"Rising Fees", startMoney:5000, targetMoney:10800, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1.08,eventBias:0.3}, ai:{skill:26,aggression:0}, seed:7407, note:"Upkeep and builds creep up." },
  { id:12, name:"Lean Warehouse", startMoney:5000, targetMoney:10500, dayLimit:14, start:{docks:3,cranes:2,warehouses:1,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.3}, ai:{skill:28,aggression:0}, seed:7444, note:"One warehouse against rising traffic." },
  { id:13, name:"Heavy Cargo", startMoney:5000, targetMoney:8900, dayLimit:11, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.35}, ai:{skill:30,aggression:0}, seed:7481, note:"Bigger hulls: more money, more processing needed." },
  { id:14, name:"Short Pier", startMoney:5000, targetMoney:10700, dayLimit:14, start:{docks:2,cranes:2,warehouses:2,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.3}, ai:{skill:32,aggression:0}, seed:7518, note:"Two docks and a short deadline." },
  { id:15, name:"Double Shift", startMoney:5000, targetMoney:12300, dayLimit:12, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.4}, ai:{skill:34,aggression:0}, seed:7555, note:"Longer run: compounding investments matter." },
  { id:16, name:"Storm Cargo", startMoney:5000, targetMoney:12700, dayLimit:14, modifiers:{incomeMul:1.55,costMul:1,eventBias:0.45}, ai:{skill:36,aggression:0}, seed:7592, note:"Bad weather cuts income while traffic rises." },
  { id:17, name:"Thin Margin", startMoney:5000, targetMoney:9600, dayLimit:16, modifiers:{incomeMul:1.6,costMul:1.08,eventBias:0.4}, ai:{skill:35,aggression:0}, seed:7629, note:"Cost pressure starts to bite." },
  { id:18, name:"Queue Pressure", startMoney:5000, targetMoney:8100, dayLimit:11, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.5}, ai:{skill:40,aggression:0}, seed:7666, note:"High traffic: overflow loses reputation." },
  { id:19, name:"Big Hull", startMoney:5000, targetMoney:9800, dayLimit:12, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.45}, ai:{skill:42,aggression:0}, seed:7703, note:"Long cargo manifests need planned crane upgrades." },
  { id:20, name:"Harbor Check", startMoney:5000, targetMoney:11100, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1.1,eventBias:0.45}, ai:{skill:44,aggression:0}, seed:7740, note:"Checkpoint level: balanced costs and traffic." },
  { id:21, name:"Rival Wharf", startMoney:5000, targetMoney:10200, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.4}, ai:{skill:48,aggression:20}, seed:7777, note:"The rival port bot is now on the board - watch the orange marker." },
  { id:22, name:"Late Tide", startMoney:5000, targetMoney:13400, dayLimit:13, modifiers:{incomeMul:1.53,costMul:1,eventBias:0.45}, ai:{skill:46,aggression:0}, seed:7814, note:"Lower income and a short deadline." },
  { id:23, name:"Crane Debt", startMoney:4500, targetMoney:11200, dayLimit:15, modifiers:{incomeMul:1.6,costMul:1.15,eventBias:0.45}, ai:{skill:48,aggression:0}, seed:7851, note:"Less starting cash: choose investments carefully." },
  { id:24, name:"Cargo Flood", startMoney:5000, targetMoney:9900, dayLimit:11, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.55}, ai:{skill:50,aggression:0}, seed:7888, note:"Ship volume spikes; warehouses earn their keep." },
  { id:25, name:"Small Berth", startMoney:5000, targetMoney:12300, dayLimit:14, start:{docks:2,cranes:2,warehouses:2,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.5}, ai:{skill:50,aggression:0}, seed:7925, note:"Two docks in a busy harbor." },
  { id:26, name:"Night Market", startMoney:5000, targetMoney:12300, dayLimit:14, modifiers:{incomeMul:1.65,costMul:1.15,eventBias:0.5}, ai:{skill:52,aggression:0}, seed:7962, note:"Boom income but expensive builds." },
  { id:27, name:"Reputation Risk", startMoney:5000, targetMoney:10400, dayLimit:11, start:{docks:3,cranes:2,warehouses:2,reputation:70}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.5}, ai:{skill:52,aggression:0}, seed:7999, note:"Start with damaged reputation: fewer mistakes allowed." },
  { id:28, name:"Heavy Load", startMoney:5000, targetMoney:8500, dayLimit:12, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.6}, ai:{skill:54,aggression:0}, seed:8036, note:"Large manifests and a growing queue." },
  { id:29, name:"Overtime", startMoney:5000, targetMoney:11100, dayLimit:12, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.55}, ai:{skill:54,aggression:0}, seed:8073, note:"Long shift: keep the balance positive." },
  { id:30, name:"Halfway Harbor", startMoney:5000, targetMoney:13900, dayLimit:12, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.55}, ai:{skill:56,aggression:0}, seed:8110, note:"Milestone 30: a balanced mid-campaign test." },
  { id:31, name:"Salt Air", startMoney:5000, targetMoney:10600, dayLimit:12, modifiers:{incomeMul:1.52,costMul:1,eventBias:0.55}, ai:{skill:56,aggression:0}, seed:8147, note:"Lower income, steady traffic." },
  { id:32, name:"Mixed Fleet", startMoney:5000, targetMoney:7700, dayLimit:12, start:{docks:3,cranes:2,warehouses:3,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.6}, ai:{skill:58,aggression:0}, seed:8184, note:"More warehouse room, more ships to fill it." },
  { id:33, name:"Dock Union", startMoney:5000, targetMoney:8100, dayLimit:13, modifiers:{incomeMul:1.6,costMul:1.18,eventBias:0.55}, ai:{skill:52,aggression:0}, seed:8221, note:"Dock fees push build costs up." },
  { id:34, name:"Slow Unload", startMoney:5000, targetMoney:10300, dayLimit:12, modifiers:{incomeMul:1.5,costMul:1,eventBias:0.6}, ai:{skill:60,aggression:0}, seed:8258, note:"Cargo pays less per unit - volume is the answer." },
  { id:35, name:"Warehouse Wall", startMoney:5000, targetMoney:13000, dayLimit:14, start:{docks:3,cranes:2,warehouses:1,reputation:100}, modifiers:{incomeMul:1.65,costMul:1,eventBias:0.5}, ai:{skill:55,aggression:0}, seed:8295, note:"One warehouse against heavy unload pressure." },
  { id:36, name:"Peak Season", startMoney:5000, targetMoney:14500, dayLimit:15, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.65}, ai:{skill:62,aggression:0}, seed:8332, note:"High traffic week." },
  { id:37, name:"Night Convoy", startMoney:5000, targetMoney:11500, dayLimit:12, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.65}, ai:{skill:62,aggression:0}, seed:8369, note:"A convoy arrives late; longer level, higher stakes." },
  { id:38, name:"Cold Storage", startMoney:5000, targetMoney:12900, dayLimit:15, start:{docks:3,cranes:2,warehouses:3,reputation:100}, modifiers:{incomeMul:1.6,costMul:1.2,eventBias:0.6}, ai:{skill:64,aggression:0}, seed:8406, note:"Storage is available but upkeep is heavy." },
  { id:39, name:"Tight Ledger", startMoney:5000, targetMoney:9100, dayLimit:13, modifiers:{incomeMul:1.6,costMul:1.18,eventBias:0.6}, ai:{skill:58,aggression:0}, seed:8443, note:"Every dollar of upkeep counts." },
  { id:40, name:"Midpoint Rush", startMoney:5000, targetMoney:10600, dayLimit:12, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.65}, ai:{skill:66,aggression:0}, seed:8480, note:"Milestone 40: the pace picks up." },
  { id:41, name:"Rival Port", startMoney:5000, targetMoney:12200, dayLimit:12, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.65}, ai:{skill:66,aggression:40}, seed:8517, note:"Aggressive rival: lost ships feed it." },
  { id:42, name:"Cargo Storm", startMoney:5000, targetMoney:12400, dayLimit:12, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.7}, ai:{skill:68,aggression:0}, seed:8554, note:"Heavy manifests in every queue." },
  { id:43, name:"Thin Pier", startMoney:5000, targetMoney:10800, dayLimit:12, start:{docks:2,cranes:2,warehouses:2,reputation:80}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.65}, ai:{skill:68,aggression:0}, seed:8591, note:"Two docks, worn reputation." },
  { id:44, name:"Money Squeeze", startMoney:4000, targetMoney:11100, dayLimit:12, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.65}, ai:{skill:70,aggression:0}, seed:8628, note:"Start with less capital." },
  { id:45, name:"Long Haul", startMoney:5000, targetMoney:12400, dayLimit:13, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.7}, ai:{skill:70,aggression:0}, seed:8665, note:"Longer deadline, but heavier traffic." },
  { id:46, name:"Broken Crane", startMoney:5000, targetMoney:9800, dayLimit:13, start:{docks:3,cranes:1,warehouses:2,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.6}, ai:{skill:70,aggression:0}, seed:8702, note:"One crane to start - rebuild fast." },
  { id:47, name:"Empty Hold", startMoney:4000, targetMoney:11200, dayLimit:12, start:{docks:3,cranes:2,warehouses:1,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.65}, ai:{skill:72,aggression:0}, seed:8739, note:"Low cash and a single warehouse." },
  { id:48, name:"High Tide", startMoney:5000, targetMoney:13900, dayLimit:13, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.72}, ai:{skill:72,aggression:0}, seed:8776, note:"Traffic keeps climbing." },
  { id:49, name:"Fleet Week", startMoney:5000, targetMoney:14800, dayLimit:13, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.75}, ai:{skill:74,aggression:0}, seed:8813, note:"Many ships, many decisions." },
  { id:50, name:"Golden Dock", startMoney:5000, targetMoney:11500, dayLimit:13, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.7}, ai:{skill:74,aggression:0}, seed:8850, note:"Milestone 50: prove the harbor can scale." },
  { id:51, name:"Endless Cargo", startMoney:5000, targetMoney:15100, dayLimit:13, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.75}, ai:{skill:76,aggression:0}, seed:8887, note:"The queue never really empties." },
  { id:52, name:"Price War", startMoney:5000, targetMoney:11300, dayLimit:13, modifiers:{incomeMul:1.48,costMul:1,eventBias:0.7}, ai:{skill:76,aggression:0}, seed:8924, note:"A rival undercuts your cargo rates." },
  { id:53, name:"Dock Fees", startMoney:5000, targetMoney:14200, dayLimit:16, modifiers:{incomeMul:1.6,costMul:1.25,eventBias:0.7}, ai:{skill:76,aggression:0}, seed:8961, note:"Every crane costs more to keep." },
  { id:54, name:"Night Watch", startMoney:5000, targetMoney:14600, dayLimit:13, start:{docks:3,cranes:2,warehouses:2,reputation:70}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.7}, ai:{skill:78,aggression:0}, seed:8998, note:"Damaged reputation and poor visibility." },
  { id:55, name:"Rival Surge", startMoney:5000, targetMoney:12700, dayLimit:13, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.7}, ai:{skill:70,aggression:50}, seed:9035, note:"The rival bot invests in its own fleet." },
  { id:56, name:"One Warehouse", startMoney:5000, targetMoney:17500, dayLimit:16, start:{docks:3,cranes:2,warehouses:1,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.7}, ai:{skill:78,aggression:0}, seed:9072, note:"Single storage against a flood." },
  { id:57, name:"Heavy Seas", startMoney:5000, targetMoney:11000, dayLimit:13, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.8}, ai:{skill:80,aggression:0}, seed:9109, note:"Weather pushes cargo sizes up." },
  { id:58, name:"Tight Schedule", startMoney:5000, targetMoney:8500, dayLimit:11, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.7}, ai:{skill:65,aggression:0}, seed:9146, note:"Short deadline, mid-campaign economy." },
  { id:59, name:"Broker's Cut", startMoney:5000, targetMoney:13300, dayLimit:16, modifiers:{incomeMul:1.6,costMul:1.28,eventBias:0.75}, ai:{skill:80,aggression:0}, seed:9183, note:"A broker takes a share of every build." },
  { id:60, name:"Deep Harbor", startMoney:5000, targetMoney:12800, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.75}, ai:{skill:82,aggression:0}, seed:9220, note:"Milestone 60: deeper water, bigger ships." },
  { id:61, name:"Iron Hull", startMoney:5000, targetMoney:18000, dayLimit:14, start:{docks:3,cranes:2,warehouses:3,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.8}, ai:{skill:82,aggression:0}, seed:9257, note:"Reinforced hulls take longer to process." },
  { id:62, name:"Crane Shortage", startMoney:5000, targetMoney:13200, dayLimit:13, start:{docks:3,cranes:1,warehouses:2,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.7}, ai:{skill:82,aggression:0}, seed:9294, note:"Only one crane at the start." },
  { id:63, name:"Reputation Watch", startMoney:5000, targetMoney:16100, dayLimit:13, start:{docks:3,cranes:2,warehouses:2,reputation:60}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.75}, ai:{skill:84,aggression:0}, seed:9331, note:"One bad week can end the run." },
  { id:64, name:"Storm Season", startMoney:5000, targetMoney:16300, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.82}, ai:{skill:84,aggression:0}, seed:9368, note:"Storm traffic and stressed docks." },
  { id:65, name:"Margin Call", startMoney:5000, targetMoney:12900, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1.3,eventBias:0.75}, ai:{skill:84,aggression:0}, seed:9405, note:"Costs climb again." },
  { id:66, name:"Busy Channel", startMoney:5000, targetMoney:12700, dayLimit:13, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.85}, ai:{skill:86,aggression:0}, seed:9442, note:"Congested waterway." },
  { id:67, name:"Night Fleet", startMoney:5000, targetMoney:13600, dayLimit:14, modifiers:{incomeMul:1.46,costMul:1,eventBias:0.8}, ai:{skill:86,aggression:0}, seed:9479, note:"Lower income under the night rate." },
  { id:68, name:"Cargo Empire", startMoney:5000, targetMoney:17800, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.85}, ai:{skill:86,aggression:0}, seed:9516, note:"Long haul with maximum traffic." },
  { id:69, name:"Rival Pressure", startMoney:5000, targetMoney:9800, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.8}, ai:{skill:75,aggression:60}, seed:9553, note:"The rival is close on your heels." },
  { id:70, name:"Platinum Pier", startMoney:5000, targetMoney:16600, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.8}, ai:{skill:88,aggression:0}, seed:9590, note:"Milestone 70: elite harbor status." },
  { id:71, name:"Salt & Steel", startMoney:5000, targetMoney:7800, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1.25,eventBias:0.85}, ai:{skill:80,aggression:0}, seed:9627, note:"Expensive steel, salty air." },
  { id:72, name:"Low Tide", startMoney:5000, targetMoney:14400, dayLimit:14, modifiers:{incomeMul:1.45,costMul:1,eventBias:0.8}, ai:{skill:88,aggression:0}, seed:9664, note:"Low cargo rates." },
  { id:73, name:"Dock Masters", startMoney:5000, targetMoney:10000, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1.35,eventBias:0.8}, ai:{skill:90,aggression:0}, seed:9701, note:"Master dockers demand higher pay." },
  { id:74, name:"Mega Cargo", startMoney:5000, targetMoney:11700, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.88}, ai:{skill:90,aggression:0}, seed:9738, note:"Oversized manifests." },
  { id:75, name:"Reputation Gamble", startMoney:5000, targetMoney:18000, dayLimit:14, start:{docks:3,cranes:2,warehouses:2,reputation:50}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.8}, ai:{skill:90,aggression:0}, seed:9775, note:"Start at half reputation." },
  { id:76, name:"Single Crane", startMoney:5500, targetMoney:16500, dayLimit:15, start:{docks:3,cranes:1,warehouses:2,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.7}, ai:{skill:75,aggression:0}, seed:9812, note:"One crane and a lean warehouse - a real rebuild test." },
  { id:77, name:"Harbor Storm", startMoney:5000, targetMoney:16100, dayLimit:14, modifiers:{incomeMul:1.45,costMul:1,eventBias:0.9}, ai:{skill:92,aggression:0}, seed:9849, note:"Storm tax on income." },
  { id:78, name:"Freight King", startMoney:5000, targetMoney:20300, dayLimit:15, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.85}, ai:{skill:92,aggression:0}, seed:9886, note:"Long campaign with heavy freight." },
  { id:79, name:"Thin Ice", startMoney:3500, targetMoney:13700, dayLimit:14, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.8}, ai:{skill:92,aggression:0}, seed:9923, note:"Small starting balance." },
  { id:80, name:"Beacon Light", startMoney:5000, targetMoney:19500, dayLimit:15, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.85}, ai:{skill:94,aggression:0}, seed:9960, note:"Milestone 80: the finish is in sight." },
  { id:81, name:"Rival Empire", startMoney:5000, targetMoney:18100, dayLimit:15, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.85}, ai:{skill:85,aggression:70}, seed:9997, note:"An entrenched rival port." },
  { id:82, name:"Cargo Tsunami", startMoney:5000, targetMoney:16400, dayLimit:15, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.92}, ai:{skill:94,aggression:0}, seed:10034, note:"Walls of containers." },
  { id:83, name:"Union Fees", startMoney:5000, targetMoney:14200, dayLimit:15, modifiers:{incomeMul:1.6,costMul:1.4,eventBias:0.85}, ai:{skill:94,aggression:0}, seed:10071, note:"Union-scale build costs." },
  { id:84, name:"Long Night", startMoney:5000, targetMoney:11000, dayLimit:15, modifiers:{incomeMul:1.44,costMul:1,eventBias:0.85}, ai:{skill:96,aggression:0}, seed:10108, note:"Long, low-income night shift." },
  { id:85, name:"Broken Pier", startMoney:5000, targetMoney:13500, dayLimit:15, start:{docks:2,cranes:2,warehouses:2,reputation:80}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.75}, ai:{skill:85,aggression:0}, seed:10145, note:"Two docks and a fragile reputation." },
  { id:86, name:"Market Crash", startMoney:5000, targetMoney:16300, dayLimit:15, modifiers:{incomeMul:1.42,costMul:1,eventBias:0.85}, ai:{skill:96,aggression:0}, seed:10182, note:"Cargo rates collapse." },
  { id:87, name:"Full Berth", startMoney:5000, targetMoney:19500, dayLimit:15, start:{docks:4,cranes:2,warehouses:2,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.95}, ai:{skill:96,aggression:0}, seed:10219, note:"Four docks, but the ships never stop." },
  { id:88, name:"Iron Ledger", startMoney:5000, targetMoney:11600, dayLimit:17, modifiers:{incomeMul:1.6,costMul:1.3,eventBias:0.85}, ai:{skill:88,aggression:0}, seed:10256, note:"Iron-clad costs." },
  { id:89, name:"Storm Fleet", startMoney:5000, targetMoney:18000, dayLimit:16, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.95}, ai:{skill:98,aggression:0}, seed:10293, note:"A fleet rides in on the storm." },
  { id:90, name:"Ninety Fathoms", startMoney:5000, targetMoney:24100, dayLimit:16, start:{docks:3,cranes:3,warehouses:2,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.75}, ai:{skill:88,aggression:0}, seed:10330, note:"Milestone 90: deep-water veteran." },
  { id:91, name:"Rival Armada", startMoney:5000, targetMoney:21200, dayLimit:16, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.9}, ai:{skill:90,aggression:80}, seed:10367, note:"The rival brings its whole fleet." },
  { id:92, name:"Cargo Abyss", startMoney:5000, targetMoney:21300, dayLimit:16, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.98}, ai:{skill:100,aggression:0}, seed:10404, note:"Bottomless manifests." },
  { id:93, name:"Margin Blade", startMoney:5000, targetMoney:12300, dayLimit:16, modifiers:{incomeMul:1.6,costMul:1.32,eventBias:0.85}, ai:{skill:90,aggression:0}, seed:10441, note:"A razor-thin margin." },
  { id:94, name:"No Reserve", startMoney:3000, targetMoney:15900, dayLimit:16, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.85}, ai:{skill:100,aggression:0}, seed:10478, note:"Start with almost nothing." },
  { id:95, name:"Reputation Last", startMoney:5000, targetMoney:21900, dayLimit:16, start:{docks:3,cranes:2,warehouses:2,reputation:40}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.85}, ai:{skill:100,aggression:0}, seed:10515, note:"Reputation at 40: perfection required." },
  { id:96, name:"Crane Crisis", startMoney:5000, targetMoney:16200, dayLimit:16, start:{docks:3,cranes:1,warehouses:2,reputation:100}, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.85}, ai:{skill:100,aggression:0}, seed:10552, note:"One crane, sixteen days, maximum pressure." },
  { id:97, name:"Hurricane Season", startMoney:5000, targetMoney:16000, dayLimit:16, modifiers:{incomeMul:1.4,costMul:1,eventBias:1}, ai:{skill:100,aggression:0}, seed:10589, note:"Worst weather of the campaign." },
  { id:98, name:"Final Ledger", startMoney:5000, targetMoney:13400, dayLimit:17, start:{docks:3,cranes:3,warehouses:2,reputation:100}, modifiers:{incomeMul:1.6,costMul:1.3,eventBias:0.8}, ai:{skill:95,aggression:0}, seed:10626, note:"Maximum cost, minimum rate." },
  { id:99, name:"Empire's Edge", startMoney:5000, targetMoney:28500, dayLimit:18, modifiers:{incomeMul:1.6,costMul:1,eventBias:0.95}, ai:{skill:100,aggression:90}, seed:10663, note:"The last stretch before the hundredth harbor." },
  { id:100, name:"The Hundredth Harbor", startMoney:5000, targetMoney:29400, dayLimit:18, modifiers:{incomeMul:1.6,costMul:1,eventBias:1}, ai:{skill:100,aggression:100}, seed:10700, note:"Finale: everything the harbor can throw at you." },
];

const NO_LEVEL_START = Object.freeze({ docks: 3, cranes: 2, warehouses: 2, reputation: 100 });

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

/** Deterministic RNG state stored as a plain number (safe for room sync). */
export function nextRandom(state) {
  state.rngSeed = (state.rngSeed + 0x6d2b79f5) >>> 0;
  let t = state.rngSeed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rivalDailyFor(level) {
  const targetGap = Math.max(0, (level.targetMoney || 0) - (level.startMoney || 0));
  if (targetGap <= 0 || !level.dayLimit) return 0;
  const skill = clamp(Number(level.ai?.skill) || 0, 0, 100);
  const raceFrac = 1.25 - skill * 0.0015; // skill 0 -> 125% of deadline, 100 -> 110%
  const raceDays = Math.max(3, Math.round(level.dayLimit * raceFrac));
  return Math.max(1, Math.round(targetGap / raceDays));
}

export function createInitialState(level) {
  const start = { ...NO_LEVEL_START, ...(level.start || {}) };
  const rivalDaily = rivalDailyFor(level);
  return {
    levelNum: level.id || 0,
    levelName: level.name || "Port Shift",
    note: level.note || "",
    money: Math.round(Number(level.startMoney) || 5000),
    day: 1,
    daysPlayed: 0,
    docks: Math.max(1, Math.floor(start.docks)),
    cranes: Math.max(0, Math.floor(start.cranes)),
    warehouses: Math.max(1, Math.floor(start.warehouses)),
    ships: [],
    portCargo: 0,
    reputation: Math.max(1, Math.floor(start.reputation)),
    gameOver: false,
    result: null,
    message: "",
    rngSeed: (Number(level.seed) || 1) >>> 0,
    nextShipId: 1,
    targetMoney: Math.max(0, Math.round(Number(level.targetMoney) || 0)),
    dayLimit: Math.max(0, Math.floor(Number(level.dayLimit) || 0)),
    incomeMul: Number(level.modifiers?.incomeMul) || 1,
    costMul: Number(level.modifiers?.costMul) || 1,
    eventBias: clamp(Number(level.modifiers?.eventBias) || 0, 0, 1),
    aiSkill: clamp(Number(level.ai?.skill) || 0, 0, 100),
    aiAggression: clamp(Number(level.ai?.aggression) || 0, 0, 100),
    rivalEnabled: rivalDaily > 0,
    rivalDaily,
    rivalMoney: rivalDaily > 0 ? Math.round(Number(level.startMoney) || 0) : 0,
    cheated: false,
  };
}

export function craneCost(state) { return Math.round(CRANE_BASE_COST * state.costMul); }
export function warehouseCost(state) { return Math.round(WAREHOUSE_BASE_COST * state.costMul); }
export function dailyUpkeep(state) {
  // Upkeep stays near the base rate: costMul is an investment tax, not a
  // permanent bleed, otherwise expensive levels become unsolvable.
  return Math.round((state.cranes * CRANE_UPKEEP + state.warehouses * WAREHOUSE_UPKEEP) * (1 + (state.costMul - 1) * 0.35));
}

function spawnShips(state) {
  const spawnMax = 2 + Math.round(state.eventBias * 2); // 2..4 -> 1..4 ships
  const count = 1 + Math.floor(nextRandom(state) * spawnMax);
  const minCargo = 10 + Math.round(state.eventBias * 6);
  const spread = 40 + Math.round(state.eventBias * 20);
  for (let i = 0; i < count; i++) {
    const name = SHIP_NAMES[Math.floor(nextRandom(state) * SHIP_NAMES.length)];
    const number = 100 + Math.floor(nextRandom(state) * 900);
    const cargoToUnload = minCargo + Math.floor(nextRandom(state) * spread);
    // Each ship imports at least as much as it exports, so the port can never
    // deadlock with ships that have nothing left to unload and no stock to load.
    const cargoToLoad = Math.min(cargoToUnload, minCargo + Math.floor(nextRandom(state) * spread));
    state.ships.push({
      id: state.nextShipId++,
      name: `${name} ${number}`,
      cargoToUnload,
      cargoToLoad,
      status: "waiting",
      daysWaiting: 0,
      daysInPort: 0,
      noDockDay: 0,
    });
  }
}

/** One "Next Day" tick. Mutates state; returns state.result or null. */
export function processDay(state) {
  if (!state || state.gameOver) return state ? state.result : null;
  state.day += 1;
  state.daysPlayed += 1;

  const income = state.incomeMul;
  const processingPower = state.cranes * 15;
  let remainingPower = processingPower;
  const dockedShips = state.ships.filter((s) => s.status === "docked");
  for (const ship of dockedShips) ship.daysInPort += 1;

  // Pass 1 - unload into the warehouse (all ships first, so stock exists for loading).
  for (const ship of dockedShips) {
    const unloadAmount = Math.min(ship.cargoToUnload, remainingPower, state.warehouses * 100 - state.portCargo);
    if (unloadAmount > 0) {
      ship.cargoToUnload -= unloadAmount;
      state.portCargo += unloadAmount;
      state.money += Math.round(unloadAmount * 10 * income);
      remainingPower -= unloadAmount;
    }
  }

  // Pass 2 - load from the shared warehouse stock.
  for (const ship of dockedShips) {
    const loadAmount = Math.min(ship.cargoToLoad, remainingPower, state.portCargo);
    if (loadAmount > 0) {
      ship.cargoToLoad -= loadAmount;
      state.portCargo -= loadAmount;
      state.money += Math.round(loadAmount * 15 * income);
      remainingPower -= loadAmount;
    }
  }

  const released = [];
  for (const ship of dockedShips) {
    if (ship.cargoToUnload <= 0 && ship.cargoToLoad <= 0) {
      ship.status = "departed";
      state.money += Math.round(500 * income);
      state.reputation += 2;
      state.message = `${ship.name} departed successfully!`;
    } else if (ship.cargoToUnload <= 0 && ship.cargoToLoad > 0 && state.portCargo <= 0) {
      // Nothing left to unload and no stock to load: release the berth instead
      // of deadlocking the dock forever. The ship rejoins at the back of the queue.
      ship.status = "waiting";
      ship.daysWaiting = Math.max(1, ship.daysWaiting);
      ship.noDockDay = state.day;
      released.push(ship);
    }
  }
  state.ships = state.ships.filter((s) => s.status !== "departed");
  if (released.length) {
    state.ships = state.ships.filter((s) => !released.includes(s));
    state.ships.push(...released);
  }

  // Patience: ships waiting more than 5 days leave (reputation hit, rival gains).
  for (const ship of state.ships) {
    if (ship.status !== "waiting") continue;
    ship.daysWaiting += 1;
    if (ship.daysWaiting > SHIP_WAIT_LIMIT) {
      ship.status = "left";
      state.reputation -= 15;
      state.message = `${ship.name} left due to long wait!`;
      if (state.rivalEnabled) state.rivalMoney += Math.round(60 + state.aiAggression * 2.2);
    }
  }
  state.ships = state.ships.filter((s) => s.status !== "left");

  // Dock waiting ships (stable order; a ship released today waits one day).
  let availableDocks = state.docks - state.ships.filter((s) => s.status === "docked").length;
  for (const ship of state.ships) {
    if (availableDocks <= 0) break;
    if (ship.status === "waiting" && ship.noDockDay !== state.day) {
      ship.status = "docked";
      ship.daysInPort = 1;
      availableDocks -= 1;
    }
  }

  spawnShips(state);

  const upkeep = dailyUpkeep(state);
  state.money -= upkeep;

  // Rival port bot advances; it starts with the same capital as the player.
  if (state.rivalEnabled) state.rivalMoney += state.rivalDaily;

  if (!state.message.includes("departed") && !state.message.includes("left")) {
    state.message = `Day ${state.day} started. Upkeep: $${upkeep}.`;
  }

  const metTarget = state.targetMoney > 0 && state.money >= state.targetMoney;
  if (metTarget) {
    state.gameOver = true;
    state.result = "won";
    state.message = `Target reached! $${state.money} / $${state.targetMoney}`;
  } else if (state.reputation <= 0 || state.money < -2000) {
    state.gameOver = true;
    state.result = "bankrupt";
    state.message = "Port went bankrupt or reputation was ruined.";
  } else if (state.rivalEnabled && state.rivalMoney >= state.targetMoney) {
    state.gameOver = true;
    state.result = "rival";
    state.message = "The rival port reached the target first.";
  } else if (state.dayLimit > 0 && state.daysPlayed >= state.dayLimit) {
    state.gameOver = true;
    state.result = "timeout";
    state.message = "The day limit is over - target not reached.";
  }
  return state.result;
}

export function applyBuildAction(state, type) {
  if (!state || state.gameOver) return false;
  if (type === "build_crane") {
    const cost = craneCost(state);
    if (state.money < cost) return false;
    state.money -= cost;
    state.cranes += 1;
    state.message = "Built a new Crane!";
    return true;
  }
  if (type === "build_warehouse") {
    const cost = warehouseCost(state);
    if (state.money < cost) return false;
    state.money -= cost;
    state.warehouses += 1;
    state.message = "Built a new Warehouse!";
    return true;
  }
  return false;
}

/**
 * Reference policy used by the solvability harness (and useful as a par bot):
 * invest in cranes while the queue is longer than one day of processing, and
 * in warehouse space when unload capacity would be wasted.
 */
export function referencePolicy(state) {
  if (!state || state.gameOver) return [];
  const daysLeft = state.dayLimit > 0 ? state.dayLimit - state.daysPlayed : 999;
  const growth = daysLeft > 3 && state.daysPlayed < state.dayLimit * 0.6;
  const craneCap = Math.min(14, 6 + state.docks * 3);
  const waiting = state.ships.filter((s) => s.status === "waiting").length;
  const backlog = state.ships.reduce((n, s) => n + (s.status === "docked" ? s.cargoToUnload + s.cargoToLoad : 0), 0);
  const spare = state.warehouses * 100 - state.portCargo;

  // Storage only when unloading is actually blocked.
  if (spare < 40 && state.warehouses < 6 && state.money >= warehouseCost(state) + 250 && daysLeft > 3) {
    return ["build_warehouse"];
  }
  // Cranes while there is a queue worth processing (or room to grow).
  if (state.cranes < craneCap && state.money >= craneCost(state) + 250 &&
      (growth || waiting > 3 || backlog > state.cranes * 20)) {
    return ["build_crane"];
  }
  return [];
}

/**
 * Runs the reference policy on a level. Used offline to validate every
 * predefined target and at runtime to price endless levels.
 */
export function runReferenceBot(level) {
  const state = createInitialState(level);
  const limit = state.dayLimit > 0 ? state.dayLimit : 400;
  let targetDay = 0;
  let rivalAtTarget = 0;
  let peakMoney = state.money;
  let peakDay = 0;
  while (!state.gameOver && state.daysPlayed < limit) {
    for (let guard = 0; guard < 6; guard++) {
      const actions = referencePolicy(state);
      if (!actions.length || !applyBuildAction(state, actions[0])) break;
    }
    processDay(state);
    if (state.money > peakMoney) { peakMoney = state.money; peakDay = state.daysPlayed; }
    if (state.result === "won" && !targetDay) { targetDay = state.daysPlayed; rivalAtTarget = state.rivalMoney; }
  }
  return {
    levelNum: state.levelNum,
    money: state.money,
    peakMoney,
    peakDay,
    day: state.day,
    daysPlayed: state.daysPlayed,
    won: state.result === "won",
    result: state.result,
    targetDay,
    rivalAtTarget,
    rivalMoney: state.rivalMoney,
    reputation: state.reputation,
  };
}

export function generateEndlessLevel(levelNum) {
  const id = Math.max(MAX_PREDEFINED + 1, Math.floor(Number(levelNum) || MAX_PREDEFINED + 1));
  const tier = id - MAX_PREDEFINED;
  const seed = ((id * 2654435761) ^ 0x9e3779b9) >>> 0;
  let rngState = { rngSeed: seed };
  const rnd = () => nextRandom(rngState);

  const dayLimit = Math.min(40, 12 + Math.floor(tier / 8));
  const startMoney = 3500 + Math.floor(rnd() * 4) * 500;
  const base = {
    id,
    name: `Endless ${tier}`,
    note: "Endless generator: deeper tiers add traffic, costs and rival pressure.",
    startMoney,
    targetMoney: 0,
    dayLimit,
    start: {
      docks: 3,
      cranes: 2 + Math.min(3, Math.floor(tier / 25)),
      warehouses: 2,
      reputation: Math.max(60, 100 - Math.floor(tier / 6)),
    },
    modifiers: {
      incomeMul: Math.max(0.75, 1 - tier * 0.004),
      costMul: Math.min(1.8, 1 + tier * 0.008),
      eventBias: Math.min(1, 0.45 + tier * 0.01),
    },
    ai: { skill: Math.min(100, 55 + tier), aggression: Math.min(100, 40 + tier) },
    seed,
  };

  // Soften the scenario until the reference policy can post a real target
  // that it can actually reach inside the deadline.
  for (let attempt = 0; attempt < 12; attempt++) {
    const test = {
      ...base,
      modifiers: {
        incomeMul: Math.min(1.6, base.modifiers.incomeMul + attempt * 0.06),
        costMul: Math.max(1, base.modifiers.costMul - attempt * 0.05),
        eventBias: Math.max(0.2, base.modifiers.eventBias - attempt * 0.05),
      },
      ai: { skill: Math.max(10, base.ai.skill - attempt * 6), aggression: Math.max(0, base.ai.aggression - attempt * 6) },
    };
    const probe = runReferenceBot(test);
    if (probe.result === "bankrupt" || probe.peakMoney <= startMoney + 300) continue;
    for (const frac of [0.7, 0.65, 0.6, 0.55, 0.5]) {
      const target = Math.max(startMoney + 300, Math.round((probe.peakMoney * frac) / 100) * 100);
      if (target > probe.peakMoney * 0.75) continue;
      const candidate = { ...test, targetMoney: target };
      if (runReferenceBot(candidate).won) return candidate;
    }
  }

  // Guaranteed-friendly fallback.
  return {
    ...base,
    name: `Endless ${tier}`,
    startMoney: 5000,
    targetMoney: 6000,
    dayLimit: Math.max(14, dayLimit),
    start: { docks: 3, cranes: 3, warehouses: 2, reputation: 100 },
    modifiers: { incomeMul: 1.5, costMul: 1, eventBias: 0.2 },
    ai: { skill: 10, aggression: 0 },
  };
}

export function getCampaignLevel(levelNum) {
  const n = Math.max(1, Math.floor(Number(levelNum) || 1));
  if (n <= MAX_PREDEFINED) return LEVELS[n - 1] || LEVELS[0];
  return generateEndlessLevel(n);
}

export function levelLabel(levelNum) {
  const n = Math.max(1, Math.floor(Number(levelNum) || 1));
  return n <= MAX_PREDEFINED ? `${n}/${MAX_PREDEFINED}` : `${n} \u221e`;
}

/* ---------------- progress (versioned campaign save) ---------------- */

export function loadCampaignProgress() {
  const fresh = { schema: CAMPAIGN_SCHEMA, unlocked: 1, cleared: 0, bestMoney: 0 };
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) {
      // Legacy cleanup: keep the old best as a stat, drop pre-campaign progress.
      const legacyBest = parseInt(localStorage.getItem(LEGACY_BEST_KEY) || "0", 10) || 0;
      for (const key of [LEGACY_BEST_KEY, ...LEGACY_PROGRESS_KEYS]) localStorage.removeItem(key);
      fresh.bestMoney = Math.max(0, legacyBest);
      saveCampaignProgress(fresh);
      return fresh;
    }
    const data = JSON.parse(raw);
    if (!data || data.schema !== CAMPAIGN_SCHEMA) {
      localStorage.removeItem(CAMPAIGN_KEY);
      for (const key of [LEGACY_BEST_KEY, ...LEGACY_PROGRESS_KEYS]) localStorage.removeItem(key);
      return fresh;
    }
    for (const key of LEGACY_PROGRESS_KEYS) localStorage.removeItem(key);
    return {
      schema: CAMPAIGN_SCHEMA,
      unlocked: clamp(Math.floor(Number(data.unlocked) || 1), 1, 9999),
      cleared: clamp(Math.floor(Number(data.cleared) || 0), 0, 9999),
      bestMoney: Math.max(0, Math.floor(Number(data.bestMoney) || 0)),
    };
  } catch (err) {
    return fresh;
  }
}

export function saveCampaignProgress(progress) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schema: CAMPAIGN_SCHEMA,
      unlocked: clamp(Math.floor(Number(progress.unlocked) || 1), 1, 9999),
      cleared: clamp(Math.floor(Number(progress.cleared) || 0), 0, 9999),
      bestMoney: Math.max(0, Math.floor(Number(progress.bestMoney) || 0)),
    }));
  } catch (err) { /* storage unavailable */ }
}

export function unlockAfterWin(progress, levelNum, money) {
  const cleared = Math.max(0, Math.floor(Number(levelNum) || 0));
  return {
    schema: CAMPAIGN_SCHEMA,
    unlocked: clamp(Math.max(progress.unlocked || 1, cleared + 1), 1, 9999),
    cleared: clamp(Math.max(progress.cleared || 0, cleared), 0, 9999),
    bestMoney: Math.max(progress.bestMoney || 0, Math.round(Number(money) || 0)),
  };
}

/* ============================================================================
 * MOUNT / UI
 * ==========================================================================*/

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;
  let state = null;
  let progress = loadCampaignProgress();
  let levelNum = online ? 0 : Math.max(1, progress.unlocked || 1);
  let helpOpen = false;
  let pauseOpen = false;

  const ui = createGameShell(root, {
    prefix: "port-empire",
    category,
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "day", label: "DAY" },
        { key: "score", label: "MONEY" },
        { key: "target", label: "TARGET" },
      ],
      values: { level: "1/100", day: "1", score: "$5000", target: "$0" },
      hiddenActions: ["cheats"],
    },
    info: [
      { key: "info-day", label: "Day", value: "1", attrs: ' id="info-day"' },
      { key: "info-money", label: "Money", value: "$5000", attrs: ' id="info-money"' },
      { key: "info-rep", label: "Reputation", value: "100", attrs: ' id="info-rep"' },
      { key: "info-cargo", label: "Cargo", value: "0/200", attrs: ' id="info-cargo"' },
      { key: "info-rival", label: "Rival", value: "\u2014", attrs: ' id="info-rival"' },
    ],
    controls: [
      { label: "Build Crane ($1500)", attrs: ' data-action="build_crane" id="btn-crane"' },
      { label: "Build Warehouse ($2000)", attrs: ' data-action="build_warehouse" id="btn-warehouse"' },
      { label: "Next Day", attrs: ' data-action="next_day" id="btn-next"', variant: "gui-primary" },
    ],
    overlays: {
      help: {
        title: "How to play",
        sections: [
          {
            title: "Goal",
            items: [
              "Campaign: reach the money target before the day limit - and before the rival port bot.",
              "100 handcrafted levels, then endless generated levels from 101+.",
            ],
          },
          {
            title: "Mechanics",
            items: [
              "Ships arrive daily and wait in the queue. Press <b>Next Day</b> to process them.",
              "Docked ships unload/load cargo using your Cranes (15 cargo per crane per day).",
              "Unloading earns $10/cargo, loading earns $15/cargo; a fully served ship departs for a $500 bonus.",
              "Warehouses store port cargo. Max capacity = Warehouses \u00d7 100.",
              "Ships waiting more than 5 days leave: -15 reputation and the rival port gains money.",
              "You lose if reputation hits 0, money drops below -$2000, the rival hits the target, or the day limit ends.",
            ],
          },
          {
            title: "Controls",
            items: [
              "<b>Build Crane</b> / <b>Build Warehouse</b> - invest (costs scale per level).",
              "<b>Next Day</b> - resolve cargo, upkeep, new ships and the rival's move.",
              "H - help \u00b7 P - pause \u00b7 R - restart level.",
            ],
          },
        ],
        primary: "Got it",
        primaryAction: "help-close",
      },
      pause: {
        title: "Paused",
        body: "<p>Take a breath. Your port will wait.</p>",
        primary: "Resume",
        primaryAction: "pause-resume",
      },
      result: {
        title: '<span data-ov-title>Level cleared!</span>',
        body: '<p data-ov-sub></p><p data-ov-sub2 style="margin-top:6px;opacity:.85"></p>',
        primary: "Next level",
        primaryAction: "next",
        actions: [{ label: "Retry", attrs: ' data-ui-action="restart" data-retry' }],
      },
    },
  });

  const $ = (sel) => root.querySelector(sel);
  const elDay = $("#info-day");
  const elMoney = $("#info-money");
  const elRep = $("#info-rep");
  const elCargo = $("#info-cargo");
  const elRival = $("#info-rival");
  const elHudLevel = $('[data-hud="level"]');
  const elHudDay = $('[data-hud="day"]');
  const elHudMoney = $('[data-hud="score"]');
  const elHudTarget = $('[data-hud="target"]');
  const btnCrane = $("#btn-crane");
  const btnWarehouse = $("#btn-warehouse");
  const btnNext = $("#btn-next");
  const ov = {
    help: $('[data-ov="help"]'),
    pause: $('[data-ov="pause"]'),
    result: $('[data-ov="result"]'),
  };
  const ovTitle = $("[data-ov-title]");
  const ovSub = $("[data-ov-sub]");
  const ovSub2 = $("[data-ov-sub2]");
  const ovPrimary = ov.result.querySelector('[data-ui-action="next"]');
  const ovRetry = ov.result.querySelector("[data-retry]");

  /* ---------------- level lifecycle ---------------- */

  function levelIntro(level) {
    if (level.dayLimit > 0) {
      return `Level ${level.id} \u00b7 ${level.name} - reach $${level.targetMoney.toLocaleString()} in ${level.dayLimit} days.`;
    }
    return "Welcome, Port Master!";
  }

  function startLevel(n) {
    const next = Math.max(1, Math.floor(Number(n) || 1));
    levelNum = next;
    const level = getCampaignLevel(next);
    state = createInitialState(level);
    state.message = levelIntro(level);
    helpOpen = false;
    pauseOpen = false;
    if (ov.result) ov.result.hidden = true;
    render();
  }

  function startSandbox() {
    levelNum = 0;
    state = createInitialState({
      id: 0,
      name: "Online Port",
      startMoney: 5000,
      targetMoney: 0,
      dayLimit: 0,
      seed: (Math.random() * 0x7fffffff) >>> 0,
      modifiers: {},
      ai: {},
    });
    state.message = "Welcome, Port Master!";
    render();
  }

  function commitWin() {
    if (online || !state || state.result !== "won" || state.cheated) return;
    progress = unlockAfterWin(progress, state.levelNum, state.money);
    saveCampaignProgress(progress);
  }

  /* ---------------- rendering ---------------- */

  function render() {
    if (!state) {
      // Guest before the host publishes the first state.
      if (elHudLevel && online) elHudLevel.textContent = "ONLINE";
      if (elHudTarget && online) elHudTarget.textContent = "FREE PLAY";
      if (btnCrane) btnCrane.disabled = true;
      if (btnWarehouse) btnWarehouse.disabled = true;
      if (btnNext) btnNext.disabled = true;
      return;
    }
    const canvas = root.querySelector("[data-board] canvas");
    const craneLabel = btnCrane?.querySelector(".gui-btn-label");
    const warehouseLabel = btnWarehouse?.querySelector(".gui-btn-label");
    if (craneLabel) craneLabel.textContent = `Build Crane ($${craneCost(state)})`;
    if (warehouseLabel) warehouseLabel.textContent = `Build Warehouse ($${warehouseCost(state)})`;

    if (elDay) elDay.textContent = String(state.day);
    if (elMoney) elMoney.textContent = `$${state.money.toLocaleString()}`;
    if (elRep) elRep.textContent = String(state.reputation);
    if (elCargo) elCargo.textContent = `${state.portCargo}/${state.warehouses * 100}`;
    if (elRival) elRival.textContent = state.rivalEnabled ? `$${state.rivalMoney.toLocaleString()}` : "\u2014";
    if (elHudLevel) elHudLevel.textContent = online ? "ONLINE" : levelLabel(levelNum || state.levelNum);
    if (elHudDay) elHudDay.textContent = state.dayLimit > 0 ? `${state.daysPlayed}/${state.dayLimit}` : String(state.day);
    if (elHudMoney) elHudMoney.textContent = `$${state.money.toLocaleString()}`;
    if (elHudTarget) elHudTarget.textContent = state.targetMoney > 0 ? `$${state.targetMoney.toLocaleString()}` : "FREE PLAY";

    if (btnCrane) btnCrane.disabled = state.gameOver || state.money < craneCost(state);
    if (btnWarehouse) btnWarehouse.disabled = state.gameOver || state.money < warehouseCost(state);
    if (btnNext) btnNext.disabled = state.gameOver;

    ov.help.hidden = !helpOpen;
    ov.pause.hidden = !pauseOpen;

    if (state.result) {
      const won = state.result === "won";
      const titles = {
        won: "Level cleared!",
        bankrupt: "Port bankrupt",
        rival: "Rival port won the race",
        timeout: "Time is up",
      };
      if (ovTitle) {
        ovTitle.textContent = titles[state.result] || "Game over";
        ovTitle.style.color = won ? "#22c55e" : "#ef4444";
      }
      if (ovSub) ovSub.textContent = `$${state.money.toLocaleString()} / $${state.targetMoney.toLocaleString()} \u00b7 Day ${state.daysPlayed}/${state.dayLimit || "free"} \u00b7 Rival $${state.rivalMoney.toLocaleString()}`;
      if (ovSub2) ovSub2.textContent = state.cheated ? "Cheat run - progress not saved." : (won ? state.note : "Retry the level or adjust your build order.");
      if (ovPrimary) {
        ovPrimary.hidden = !won;
        ovPrimary.textContent = (levelNum || state.levelNum) === MAX_PREDEFINED ? "Next: endless 101+" : "Next level";
      }
      if (ovRetry) ovRetry.hidden = false;
      ov.result.hidden = helpOpen || pauseOpen;
    } else if (ov.result) {
      ov.result.hidden = true;
    }

    if (canvas) drawCanvas(canvas);
  }

  function drawCanvas(canvas) {
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;

    ctx.fillStyle = "#1e3a8a";
    ctx.fillRect(0, 0, width, height);

    // Port water + dock.
    ctx.fillStyle = "#3b82f6";
    ctx.fillRect(0, 100, width, height - 200);
    ctx.fillStyle = "#78350f";
    ctx.fillRect(0, height - 100, width, 20);

    // Docked ships.
    const dockedShips = state.ships.filter((s) => s.status === "docked");
    const dockWidth = width / Math.max(1, state.docks);
    dockedShips.forEach((ship, i) => {
      const x = i * dockWidth + 20;
      const y = height - 160;
      ctx.fillStyle = "#e5e7eb";
      ctx.beginPath();
      ctx.moveTo(x, y + 40);
      ctx.lineTo(x + 10, y);
      ctx.lineTo(x + 70, y);
      ctx.lineTo(x + 80, y + 40);
      ctx.fill();
      ctx.fillStyle = "#9ca3af";
      ctx.fillRect(x + 50, y - 20, 25, 20);
      ctx.fillStyle = "#ffffff";
      ctx.font = "12px sans-serif";
      ctx.fillText(`Unload: ${ship.cargoToUnload}`, x + 5, y + 60);
      ctx.fillText(`Load: ${ship.cargoToLoad}`, x + 5, y + 75);
      ctx.fillText(`Days: ${ship.daysInPort}`, x + 5, y + 90);
    });

    // Waiting queue.
    ctx.fillStyle = "#1e40af";
    ctx.fillRect(0, height - 200, width, 80);
    ctx.fillStyle = "#ffffff";
    ctx.font = "14px sans-serif";
    ctx.fillText("Waiting Queue:", 10, height - 180);
    state.ships.filter((s) => s.status === "waiting").forEach((ship, i) => {
      const x = 120 + i * 140;
      if (x < width - 100) {
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(x, height - 170, 120, 40);
        ctx.fillStyle = "#000000";
        ctx.font = "12px sans-serif";
        ctx.fillText(ship.name, x + 5, height - 150);
        ctx.fillText(`Wait: ${ship.daysWaiting}d`, x + 5, height - 135);
      }
    });

    // Message bar.
    ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
    ctx.fillRect(0, 0, width, 40);
    ctx.fillStyle = "#ffffff";
    ctx.font = "16px sans-serif";
    ctx.fillText(state.message, 10, 25);

    // Target progress (money vs target, rival marker).
    if (state.targetMoney > 0) {
      const barX = 10, barY = 48, barW = width - 20, barH = 14;
      const frac = clamp(state.money / state.targetMoney, 0, 1);
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = frac >= 1 ? "#22c55e" : "#38bdf8";
      ctx.fillRect(barX, barY, barW * frac, barH);
      if (state.rivalEnabled) {
        const rivalFrac = clamp(state.rivalMoney / state.targetMoney, 0, 1);
        ctx.fillStyle = "#f97316";
        ctx.fillRect(barX + barW * rivalFrac - 2, barY - 3, 4, barH + 6);
      }
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "11px sans-serif";
      ctx.fillText(`Target $${state.targetMoney.toLocaleString()}  \u00b7  Rival $${state.rivalMoney.toLocaleString()}`, barX + 4, barY + 11);
    }

    if (state.gameOver) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.8)";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = state.result === "won" ? "#22c55e" : "#ef4444";
      ctx.font = "bold 48px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(state.result === "won" ? "LEVEL CLEARED" : "GAME OVER", width / 2, height / 2);
      ctx.fillStyle = "#ffffff";
      ctx.font = "24px sans-serif";
      ctx.fillText(`Day ${state.day} | Money: $${state.money}`, width / 2, height / 2 + 50);
      ctx.textAlign = "left";
    }
  }

  function publish() {
    render();
    if (online && room.isHost) {
      room.publishState(state).catch(console.warn);
    }
  }

  function toggleHelp(on) {
    helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (helpOpen) pauseOpen = false;
    render();
  }

  function togglePause(on) {
    pauseOpen = typeof on === "boolean" ? on : !pauseOpen;
    if (pauseOpen) helpOpen = false;
    render();
  }

  /* ---------------- actions ---------------- */

  function applyAction(action, actor) {
    if (!state || !action || typeof action.type !== "string") return;
    if (action.type === "restart") {
      if (online) startSandbox();
      else startLevel(levelNum || state.levelNum || 1);
      if (online && room.isHost) room.publishState(state).catch(console.warn);
      return;
    }
    if (action.type === "next") {
      if (!online && state.result === "won") startLevel((state.levelNum || levelNum) + 1);
      return;
    }
    if (state.gameOver) return;

    if (action.type === "build_crane" || action.type === "build_warehouse") {
      applyBuildAction(state, action.type);
    } else if (action.type === "next_day") {
      processDay(state);
      if (state.result === "won") commitWin();
      if (online && state.gameOver && state.money > 0) {
        // Legacy free-play best (kept for the platform's best-score stat).
        try {
          const best = parseInt(localStorage.getItem(META.bestKey) || "0", 10) || 0;
          if (state.money > best) localStorage.setItem(META.bestKey, String(Math.round(state.money)));
        } catch (err) { /* storage unavailable */ }
      }
    }
    publish();
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, playerIndex);
  }

  function handleClick(event) {
    if (event.target.closest("[data-exit]")) {
      onExit();
      return;
    }
    const btn = event.target.closest("button");
    if (!btn) return;

    const uiAction = btn.dataset.uiAction;
    if (uiAction) {
      if (uiAction === "help") toggleHelp(true);
      else if (uiAction === "pause") togglePause(true);
      else if (uiAction === "help-close") toggleHelp(false);
      else if (uiAction === "pause-resume") togglePause(false);
      else if (uiAction === "restart") submitAction({ type: "restart" });
      else if (uiAction === "next") submitAction({ type: "next" });
      else if (uiAction === "exit") onExit();
      return;
    }

    const actionType = btn.dataset.action;
    if (actionType) submitAction({ type: actionType });
  }

  function handleKey(event) {
    const tag = String(event.target?.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    const key = event.key.toLowerCase();
    if (key === "h") toggleHelp();
    else if (key === "p") togglePause();
    else if (key === "r") submitAction({ type: "restart" });
    else if (key === "enter" || key === " ") {
      if (state && !ov.result.hidden) submitAction({ type: state.result === "won" ? "next" : "restart" });
      else if (helpOpen) toggleHelp(false);
      else if (pauseOpen) togglePause(false);
      else submitAction({ type: "next_day" });
    }
  }

  root.addEventListener("click", handleClick);
  root.addEventListener("keydown", handleKey);

  /* ---------------- boot ---------------- */

  if (online) {
    room.onRoom((nextRoom) => {
      roomData = nextRoom;
      render();
    });
    if (room.isHost) {
      startSandbox();
      room.onAction((action) => applyAction(action, 1));
    } else {
      room.onState((nextState) => {
        state = nextState;
        render();
      });
      render();
    }
  } else {
    startLevel(levelNum);
  }

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
      root.removeEventListener("keydown", handleKey);
    },
  };
}
