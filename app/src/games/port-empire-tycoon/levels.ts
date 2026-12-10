/*
 * Port Empire campaign: levels 1-100 are the handcrafted table from
 * Gaming/port-empire-tycoon.js (extracted verbatim); 101+ is the deterministic
 * endless generator, softened until the reference policy can reach its target.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { MAX_PREDEFINED, nextRandom, runReferenceBot, type PortLevel } from "./logic";

export const CAMPAIGN_LEVELS = MAX_PREDEFINED;

/* Ported verbatim from Gaming/port-empire-tycoon.js LEVELS. */
const LEGACY_LEVELS: PortLevel[] = [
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

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, Math.ceil(index / 10)));
}

export const portEmpireTycoonCampaign: LevelCampaign<PortLevel> = {
  gameId: "port-empire-tycoon",
  levels: staticLevels("port-empire-tycoon", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `port-empire-tycoon-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

/** Deterministic endless level for 101+, ported from the legacy generator. */
export function generateEndlessLevel(levelNum: number): PortLevel {
  const id = Math.max(MAX_PREDEFINED + 1, Math.floor(Number(levelNum) || MAX_PREDEFINED + 1));
  const tier = id - MAX_PREDEFINED;
  const seed = ((id * 2654435761) ^ 0x9e3779b9) >>> 0;
  const rngState = { rngSeed: seed };
  const rnd = (): number => nextRandom(rngState);

  const dayLimit = Math.min(40, 12 + Math.floor(tier / 8));
  const startMoney = 3500 + Math.floor(rnd() * 4) * 500;
  const base: PortLevel = {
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
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const test: PortLevel = {
      ...base,
      modifiers: {
        incomeMul: Math.min(1.6, base.modifiers.incomeMul + attempt * 0.06),
        costMul: Math.max(1, base.modifiers.costMul - attempt * 0.05),
        eventBias: Math.max(0.2, base.modifiers.eventBias - attempt * 0.05),
      },
      ai: {
        skill: Math.max(10, base.ai.skill - attempt * 6),
        aggression: Math.max(0, base.ai.aggression - attempt * 6),
      },
    };
    const probe = runReferenceBot(test);
    if (probe.result === "bankrupt" || probe.peakMoney <= startMoney + 300) continue;
    for (const frac of [0.7, 0.65, 0.6, 0.55, 0.5]) {
      const target = Math.max(startMoney + 300, Math.round((probe.peakMoney * frac) / 100) * 100);
      if (target > probe.peakMoney * 0.75) continue;
      const candidate: PortLevel = { ...test, targetMoney: target };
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

export function levelConfig(index: number): PortLevel {
  return getLevel(portEmpireTycoonCampaign, index).data;
}
