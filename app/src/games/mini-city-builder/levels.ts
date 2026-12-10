/*
 * Campaign data for mini-city-builder. Levels 1-100 are the handcrafted
 * scenario table from Gaming/mini-city-builder.js (extracted verbatim);
 * 101+ reuses the legacy deterministic endless generator.
 *
 * Legacy note: the original 71-100 scenarios (and the endless curve) ask for
 * more citizens than the legacy simulation can realistically grow in the
 * given round budget. They are kept untouched for parity, so the campaign
 * validator checks structure and determinism rather than claiming a win.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { endlessLevel, type CityLevel } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/mini-city-builder.js LEVELS. */
const LEGACY_LEVELS: CityLevel[] = [
  { name: "First Blocks", targetPop: 25, rounds: 40, strikes: 3, startMoney: 200, startPop: 6, mapSeed: 2654435761, events: [{ atRound: 10, type: "grant", amount: 40, text: "Community grant: +40 cash." }] },
  { name: "Roadside Start", targetPop: 32, rounds: 40, strikes: 3, startMoney: 178, startPop: 6, mapSeed: 1013904226, events: [{ atRound: 8, type: "grant", amount: 30, text: "Local sponsor: +30 cash." }] },
  { name: "Small Grant", targetPop: 34, rounds: 40, strikes: 3, startMoney: 176, startPop: 6, mapSeed: 3668339987, events: [{ atRound: 15, type: "tax", amount: 25, text: "Road repairs tax: -25 cash." }] },
  { name: "Waterfront", targetPop: 36, rounds: 40, strikes: 3, startMoney: 174, startPop: 6, mapSeed: 2027808452, events: [{ atRound: 12, type: "grant", amount: 35, text: "Harbor fee income: +35 cash." }] },
  { name: "Morning Market", targetPop: 38, rounds: 40, strikes: 3, startMoney: 172, startPop: 6, mapSeed: 387276917, events: [{ atRound: 6, type: "pop_boom", amount: 4, text: "New families arrived: +4 citizens." }] },
  { name: "Happy Neighbors", targetPop: 40, rounds: 40, strikes: 3, startMoney: 180, startPop: 6, mapSeed: 3041712678, events: [{ atRound: 18, type: "grant", amount: 25, text: "Park donation: +25 cash." }] },
  { name: "Tight Budget", targetPop: 42, rounds: 40, strikes: 3, startMoney: 178, startPop: 6, mapSeed: 1401181143, events: [{ atRound: 10, type: "tax", amount: 30, text: "Unexpected bill: -30 cash." }] },
  { name: "Factory Day", targetPop: 44, rounds: 40, strikes: 3, startMoney: 176, startPop: 6, mapSeed: 4055616904, events: [{ atRound: 14, type: "tax", amount: 20, text: "Equipment fine: -20 cash." }] },
  { name: "Park Opening", targetPop: 46, rounds: 40, strikes: 3, startMoney: 174, startPop: 6, mapSeed: 2415085369, events: [{ atRound: 20, type: "grant", amount: 50, text: "Festival grant: +50 cash." }] },
  { name: "Town Census", targetPop: 70, rounds: 38, strikes: 3, startMoney: 172, startPop: 6, mapSeed: 774553834, events: [{ atRound: 5, type: "pop_boom", amount: 3, text: "Word spread: +3 citizens." }, { atRound: 25, type: "tax", amount: 20, text: "Census fee: -20 cash." }] },
  { name: "Growing Pains", targetPop: 42, rounds: 40, strikes: 3, startMoney: 173, startPop: 6, mapSeed: 3428989595, events: [{ atRound: 10, type: "grant", amount: 40, text: "Community grant: +40 cash." }] },
  { name: "Twin Roads", targetPop: 44, rounds: 40, strikes: 3, startMoney: 171, startPop: 6, mapSeed: 1788458060, events: [{ atRound: 8, type: "grant", amount: 30, text: "Local sponsor: +30 cash." }] },
  { name: "River Bend", targetPop: 46, rounds: 40, strikes: 3, startMoney: 169, startPop: 6, mapSeed: 147926525, events: [{ atRound: 15, type: "tax", amount: 25, text: "Road repairs tax: -25 cash." }] },
  { name: "Shop Street", targetPop: 48, rounds: 40, strikes: 3, startMoney: 167, startPop: 6, mapSeed: 2802362286, events: [{ atRound: 12, type: "grant", amount: 35, text: "Harbor fee income: +35 cash." }] },
  { name: "Rush Hour", targetPop: 50, rounds: 40, strikes: 3, startMoney: 165, startPop: 6, mapSeed: 1161830751, events: [{ atRound: 6, type: "pop_boom", amount: 4, text: "New families arrived: +4 citizens." }] },
  { name: "Green Belt", targetPop: 52, rounds: 40, strikes: 3, startMoney: 173, startPop: 6, mapSeed: 3816266512, events: [{ atRound: 18, type: "grant", amount: 25, text: "Park donation: +25 cash." }] },
  { name: "Office Debut", targetPop: 54, rounds: 40, strikes: 3, startMoney: 171, startPop: 6, mapSeed: 2175734977, events: [{ atRound: 10, type: "tax", amount: 30, text: "Unexpected bill: -30 cash." }] },
  { name: "Rainy Day", targetPop: 56, rounds: 40, strikes: 3, startMoney: 169, startPop: 6, mapSeed: 535203442, events: [{ atRound: 14, type: "tax", amount: 20, text: "Equipment fine: -20 cash." }] },
  { name: "Land Boom", targetPop: 58, rounds: 40, strikes: 3, startMoney: 167, startPop: 6, mapSeed: 3189639203, events: [{ atRound: 20, type: "grant", amount: 50, text: "Festival grant: +50 cash." }] },
  { name: "City Fair", targetPop: 60, rounds: 38, strikes: 3, startMoney: 165, startPop: 6, mapSeed: 1549107668, events: [{ atRound: 5, type: "pop_boom", amount: 3, text: "Word spread: +3 citizens." }, { atRound: 25, type: "tax", amount: 20, text: "Census fee: -20 cash." }] },
  { name: "Budget Crunch", targetPop: 54, rounds: 39, strikes: 3, startMoney: 166, startPop: 6, mapSeed: 4203543429, events: [{ atRound: 10, type: "grant", amount: 40, text: "Community grant: +40 cash." }] },
  { name: "Industrial Push", targetPop: 56, rounds: 39, strikes: 3, startMoney: 164, startPop: 6, mapSeed: 2563011894, events: [{ atRound: 8, type: "grant", amount: 30, text: "Local sponsor: +30 cash." }] },
  { name: "Commuter Town", targetPop: 58, rounds: 39, strikes: 3, startMoney: 162, startPop: 6, mapSeed: 922480359, events: [{ atRound: 15, type: "tax", amount: 25, text: "Road repairs tax: -25 cash." }] },
  { name: "Lakeside", targetPop: 60, rounds: 39, strikes: 3, startMoney: 160, startPop: 6, mapSeed: 3576916120, events: [{ atRound: 12, type: "grant", amount: 35, text: "Harbor fee income: +35 cash." }] },
  { name: "Housing Drive", targetPop: 95, rounds: 36, strikes: 3, startMoney: 158, startPop: 6, mapSeed: 1936384585, events: [{ atRound: 6, type: "pop_boom", amount: 4, text: "New families arrived: +4 citizens." }] },
  { name: "Tax Season", targetPop: 64, rounds: 39, strikes: 3, startMoney: 166, startPop: 6, mapSeed: 295853050, events: [{ atRound: 18, type: "grant", amount: 25, text: "Park donation: +25 cash." }] },
  { name: "Power Lunch", targetPop: 66, rounds: 39, strikes: 3, startMoney: 164, startPop: 6, mapSeed: 2950288811, events: [{ atRound: 10, type: "tax", amount: 30, text: "Unexpected bill: -30 cash." }] },
  { name: "Corner Lot", targetPop: 68, rounds: 39, strikes: 3, startMoney: 162, startPop: 6, mapSeed: 1309757276, events: [{ atRound: 14, type: "tax", amount: 20, text: "Equipment fine: -20 cash." }] },
  { name: "Trade Week", targetPop: 70, rounds: 39, strikes: 3, startMoney: 160, startPop: 6, mapSeed: 3964193037, events: [{ atRound: 20, type: "grant", amount: 50, text: "Festival grant: +50 cash." }] },
  { name: "Civic Pride", targetPop: 72, rounds: 37, strikes: 3, startMoney: 158, startPop: 6, mapSeed: 2323661502, events: [{ atRound: 5, type: "pop_boom", amount: 3, text: "Word spread: +3 citizens." }, { atRound: 25, type: "tax", amount: 20, text: "Census fee: -20 cash." }] },
  { name: "Dense Block", targetPop: 66, rounds: 38, strikes: 3, startMoney: 159, startPop: 6, mapSeed: 683129967, events: [{ atRound: 10, type: "grant", amount: 40, text: "Community grant: +40 cash." }] },
  { name: "Bridgeworks", targetPop: 68, rounds: 38, strikes: 3, startMoney: 157, startPop: 6, mapSeed: 3337565728, events: [{ atRound: 8, type: "grant", amount: 30, text: "Local sponsor: +30 cash." }] },
  { name: "Market Crash", targetPop: 70, rounds: 38, strikes: 3, startMoney: 155, startPop: 6, mapSeed: 1697034193, events: [{ atRound: 15, type: "tax", amount: 25, text: "Road repairs tax: -25 cash." }] },
  { name: "Boom Town", targetPop: 72, rounds: 38, strikes: 3, startMoney: 153, startPop: 6, mapSeed: 56502658, events: [{ atRound: 12, type: "grant", amount: 35, text: "Harbor fee income: +35 cash." }] },
  { name: "Pollution Scare", targetPop: 74, rounds: 38, strikes: 3, startMoney: 151, startPop: 6, mapSeed: 2710938419, events: [{ atRound: 6, type: "pop_boom", amount: 4, text: "New families arrived: +4 citizens." }] },
  { name: "Office Park", targetPop: 76, rounds: 38, strikes: 3, startMoney: 159, startPop: 6, mapSeed: 1070406884, events: [{ atRound: 18, type: "grant", amount: 25, text: "Park donation: +25 cash." }] },
  { name: "Harbor View", targetPop: 78, rounds: 38, strikes: 3, startMoney: 157, startPop: 6, mapSeed: 3724842645, events: [{ atRound: 10, type: "tax", amount: 30, text: "Unexpected bill: -30 cash." }] },
  { name: "Strike Watch", targetPop: 80, rounds: 38, strikes: 3, startMoney: 155, startPop: 6, mapSeed: 2084311110, events: [{ atRound: 14, type: "tax", amount: 20, text: "Equipment fine: -20 cash." }] },
  { name: "Festival Prep", targetPop: 82, rounds: 38, strikes: 3, startMoney: 153, startPop: 6, mapSeed: 443779575, events: [{ atRound: 20, type: "grant", amount: 50, text: "Festival grant: +50 cash." }] },
  { name: "Midpoint City", targetPop: 84, rounds: 36, strikes: 3, startMoney: 151, startPop: 6, mapSeed: 3098215336, events: [{ atRound: 5, type: "pop_boom", amount: 3, text: "Word spread: +3 citizens." }, { atRound: 25, type: "tax", amount: 20, text: "Census fee: -20 cash." }] },
  { name: "Narrow Margin", targetPop: 78, rounds: 37, strikes: 3, startMoney: 152, startPop: 6, mapSeed: 1457683801, events: [{ atRound: 10, type: "grant", amount: 40, text: "Community grant: +40 cash." }] },
  { name: "Fast Growth", targetPop: 80, rounds: 37, strikes: 3, startMoney: 150, startPop: 6, mapSeed: 4112119562, events: [{ atRound: 8, type: "grant", amount: 30, text: "Local sponsor: +30 cash." }] },
  { name: "Canal District", targetPop: 82, rounds: 37, strikes: 3, startMoney: 148, startPop: 6, mapSeed: 2471588027, events: [{ atRound: 15, type: "tax", amount: 25, text: "Road repairs tax: -25 cash." }] },
  { name: "Factory Row", targetPop: 84, rounds: 37, strikes: 3, startMoney: 146, startPop: 6, mapSeed: 831056492, events: [{ atRound: 12, type: "grant", amount: 35, text: "Harbor fee income: +35 cash." }] },
  { name: "Premium Lots", targetPop: 86, rounds: 37, strikes: 3, startMoney: 144, startPop: 6, mapSeed: 3485492253, events: [{ atRound: 6, type: "pop_boom", amount: 4, text: "New families arrived: +4 citizens." }] },
  { name: "Storm Budget", targetPop: 88, rounds: 37, strikes: 3, startMoney: 152, startPop: 6, mapSeed: 1844960718, events: [{ atRound: 18, type: "grant", amount: 25, text: "Park donation: +25 cash." }] },
  { name: "Job Fair", targetPop: 90, rounds: 37, strikes: 3, startMoney: 150, startPop: 6, mapSeed: 204429183, events: [{ atRound: 10, type: "tax", amount: 30, text: "Unexpected bill: -30 cash." }] },
  { name: "High Demand", targetPop: 92, rounds: 37, strikes: 3, startMoney: 148, startPop: 6, mapSeed: 2858864944, events: [{ atRound: 14, type: "tax", amount: 20, text: "Equipment fine: -20 cash." }] },
  { name: "Garden City", targetPop: 94, rounds: 37, strikes: 3, startMoney: 146, startPop: 6, mapSeed: 1218333409, events: [{ atRound: 20, type: "grant", amount: 50, text: "Festival grant: +50 cash." }] },
  { name: "Census Push", targetPop: 130, rounds: 34, strikes: 3, startMoney: 144, startPop: 6, mapSeed: 3872769170, events: [{ atRound: 5, type: "pop_boom", amount: 3, text: "Word spread: +3 citizens." }, { atRound: 25, type: "tax", amount: 20, text: "Census fee: -20 cash." }] },
  { name: "Urban Sprawl", targetPop: 90, rounds: 36, strikes: 3, startMoney: 145, startPop: 6, mapSeed: 2232237635, events: [{ atRound: 10, type: "grant", amount: 40, text: "Community grant: +40 cash." }] },
  { name: "Cash Squeeze", targetPop: 92, rounds: 36, strikes: 3, startMoney: 143, startPop: 6, mapSeed: 591706100, events: [{ atRound: 8, type: "grant", amount: 30, text: "Local sponsor: +30 cash." }] },
  { name: "Smokestack", targetPop: 94, rounds: 36, strikes: 3, startMoney: 141, startPop: 6, mapSeed: 3246141861, events: [{ atRound: 15, type: "tax", amount: 25, text: "Road repairs tax: -25 cash." }] },
  { name: "Metro Plan", targetPop: 96, rounds: 36, strikes: 3, startMoney: 139, startPop: 6, mapSeed: 1605610326, events: [{ atRound: 12, type: "grant", amount: 35, text: "Harbor fee income: +35 cash." }] },
  { name: "Flood Plain", targetPop: 98, rounds: 36, strikes: 3, startMoney: 137, startPop: 6, mapSeed: 4260046087, events: [{ atRound: 6, type: "pop_boom", amount: 4, text: "New families arrived: +4 citizens." }] },
  { name: "Investor Day", targetPop: 100, rounds: 36, strikes: 3, startMoney: 145, startPop: 6, mapSeed: 2619514552, events: [{ atRound: 18, type: "grant", amount: 25, text: "Park donation: +25 cash." }] },
  { name: "Rush Build", targetPop: 102, rounds: 36, strikes: 3, startMoney: 143, startPop: 6, mapSeed: 978983017, events: [{ atRound: 10, type: "tax", amount: 30, text: "Unexpected bill: -30 cash." }] },
  { name: "Happy Hour", targetPop: 104, rounds: 36, strikes: 3, startMoney: 141, startPop: 6, mapSeed: 3633418778, events: [{ atRound: 14, type: "tax", amount: 20, text: "Equipment fine: -20 cash." }] },
  { name: "Office Boom", targetPop: 106, rounds: 36, strikes: 3, startMoney: 139, startPop: 6, mapSeed: 1992887243, events: [{ atRound: 20, type: "grant", amount: 50, text: "Festival grant: +50 cash." }] },
  { name: "Hard Census", targetPop: 108, rounds: 34, strikes: 3, startMoney: 137, startPop: 6, mapSeed: 352355708, events: [{ atRound: 5, type: "pop_boom", amount: 3, text: "Word spread: +3 citizens." }, { atRound: 25, type: "tax", amount: 20, text: "Census fee: -20 cash." }] },
  { name: "Lean Season", targetPop: 102, rounds: 36, strikes: 3, startMoney: 138, startPop: 6, mapSeed: 3006791469, events: [{ atRound: 10, type: "grant", amount: 40, text: "Community grant: +40 cash." }] },
  { name: "Crossroads", targetPop: 104, rounds: 36, strikes: 3, startMoney: 136, startPop: 6, mapSeed: 1366259934, events: [{ atRound: 8, type: "grant", amount: 30, text: "Local sponsor: +30 cash." }] },
  { name: "Warehouse Era", targetPop: 106, rounds: 36, strikes: 3, startMoney: 134, startPop: 6, mapSeed: 4020695695, events: [{ atRound: 15, type: "tax", amount: 25, text: "Road repairs tax: -25 cash." }] },
  { name: "Rent Spike", targetPop: 108, rounds: 36, strikes: 3, startMoney: 132, startPop: 6, mapSeed: 2380164160, events: [{ atRound: 12, type: "grant", amount: 35, text: "Harbor fee income: +35 cash." }] },
  { name: "Gridlock", targetPop: 110, rounds: 36, strikes: 3, startMoney: 130, startPop: 6, mapSeed: 739632625, events: [{ atRound: 6, type: "pop_boom", amount: 4, text: "New families arrived: +4 citizens." }] },
  { name: "Grand Park", targetPop: 112, rounds: 36, strikes: 3, startMoney: 138, startPop: 6, mapSeed: 3394068386, events: [{ atRound: 18, type: "grant", amount: 25, text: "Park donation: +25 cash." }] },
  { name: "Factory Strike", targetPop: 114, rounds: 36, strikes: 3, startMoney: 136, startPop: 6, mapSeed: 1753536851, events: [{ atRound: 10, type: "tax", amount: 30, text: "Unexpected bill: -30 cash." }] },
  { name: "Skylines", targetPop: 116, rounds: 36, strikes: 3, startMoney: 134, startPop: 6, mapSeed: 113005316, events: [{ atRound: 14, type: "tax", amount: 20, text: "Equipment fine: -20 cash." }] },
  { name: "Tax Hike", targetPop: 118, rounds: 36, strikes: 3, startMoney: 132, startPop: 6, mapSeed: 2767441077, events: [{ atRound: 20, type: "grant", amount: 50, text: "Festival grant: +50 cash." }] },
  { name: "Frontier", targetPop: 120, rounds: 34, strikes: 3, startMoney: 130, startPop: 6, mapSeed: 1126909542, events: [{ atRound: 5, type: "pop_boom", amount: 3, text: "Word spread: +3 citizens." }, { atRound: 25, type: "tax", amount: 20, text: "Census fee: -20 cash." }] },
  { name: "Island Plot", targetPop: 145, rounds: 35, strikes: 2, startMoney: 131, startPop: 6, mapSeed: 3781345303, events: [{ atRound: 10, type: "grant", amount: 40, text: "Community grant: +40 cash." }] },
  { name: "Mega Block", targetPop: 147, rounds: 35, strikes: 2, startMoney: 129, startPop: 6, mapSeed: 2140813768, events: [{ atRound: 8, type: "grant", amount: 30, text: "Local sponsor: +30 cash." }] },
  { name: "Austerity", targetPop: 149, rounds: 35, strikes: 2, startMoney: 127, startPop: 6, mapSeed: 500282233, events: [{ atRound: 15, type: "tax", amount: 25, text: "Road repairs tax: -25 cash." }] },
  { name: "Trade Hub", targetPop: 151, rounds: 35, strikes: 2, startMoney: 125, startPop: 6, mapSeed: 3154717994, events: [{ atRound: 12, type: "grant", amount: 35, text: "Harbor fee income: +35 cash." }] },
  { name: "Smog Alert", targetPop: 153, rounds: 32, strikes: 2, startMoney: 123, startPop: 6, mapSeed: 1514186459, events: [{ atRound: 6, type: "pop_boom", amount: 4, text: "New families arrived: +4 citizens." }] },
  { name: "Monument Plan", targetPop: 155, rounds: 35, strikes: 2, startMoney: 131, startPop: 6, mapSeed: 4168622220, events: [{ atRound: 18, type: "grant", amount: 25, text: "Park donation: +25 cash." }] },
  { name: "Crowded Streets", targetPop: 157, rounds: 35, strikes: 2, startMoney: 129, startPop: 6, mapSeed: 2528090685, events: [{ atRound: 10, type: "tax", amount: 30, text: "Unexpected bill: -30 cash." }] },
  { name: "Payroll Day", targetPop: 159, rounds: 35, strikes: 2, startMoney: 127, startPop: 6, mapSeed: 887559150, events: [{ atRound: 14, type: "tax", amount: 20, text: "Equipment fine: -20 cash." }] },
  { name: "Resilience", targetPop: 161, rounds: 35, strikes: 2, startMoney: 125, startPop: 6, mapSeed: 3541994911, events: [{ atRound: 20, type: "grant", amount: 50, text: "Festival grant: +50 cash." }] },
  { name: "Last Stretch", targetPop: 163, rounds: 33, strikes: 2, startMoney: 123, startPop: 6, mapSeed: 1901463376, events: [{ atRound: 5, type: "pop_boom", amount: 3, text: "Word spread: +3 citizens." }, { atRound: 25, type: "tax", amount: 20, text: "Census fee: -20 cash." }] },
  { name: "Iron Budget", targetPop: 145, rounds: 34, strikes: 2, startMoney: 124, startPop: 6, mapSeed: 260931841, events: [{ atRound: 10, type: "grant", amount: 40, text: "Community grant: +40 cash." }] },
  { name: "Waterways", targetPop: 147, rounds: 34, strikes: 2, startMoney: 122, startPop: 6, mapSeed: 2915367602, events: [{ atRound: 8, type: "grant", amount: 30, text: "Local sponsor: +30 cash." }] },
  { name: "Corporate Mile", targetPop: 149, rounds: 34, strikes: 2, startMoney: 120, startPop: 6, mapSeed: 1274836067, events: [{ atRound: 15, type: "tax", amount: 25, text: "Road repairs tax: -25 cash." }] },
  { name: "Housing Crunch", targetPop: 151, rounds: 34, strikes: 2, startMoney: 118, startPop: 6, mapSeed: 3929271828, events: [{ atRound: 12, type: "grant", amount: 35, text: "Harbor fee income: +35 cash." }] },
  { name: "Black Friday", targetPop: 153, rounds: 34, strikes: 2, startMoney: 116, startPop: 6, mapSeed: 2288740293, events: [{ atRound: 6, type: "pop_boom", amount: 4, text: "New families arrived: +4 citizens." }] },
  { name: "Green Mandate", targetPop: 155, rounds: 34, strikes: 2, startMoney: 124, startPop: 6, mapSeed: 648208758, events: [{ atRound: 18, type: "grant", amount: 25, text: "Park donation: +25 cash." }] },
  { name: "Factory Belt", targetPop: 157, rounds: 34, strikes: 2, startMoney: 122, startPop: 6, mapSeed: 3302644519, events: [{ atRound: 10, type: "tax", amount: 30, text: "Unexpected bill: -30 cash." }] },
  { name: "Civic Center", targetPop: 159, rounds: 34, strikes: 2, startMoney: 120, startPop: 6, mapSeed: 1662112984, events: [{ atRound: 14, type: "tax", amount: 20, text: "Equipment fine: -20 cash." }] },
  { name: "Population Surge", targetPop: 161, rounds: 34, strikes: 2, startMoney: 118, startPop: 6, mapSeed: 21581449, events: [{ atRound: 20, type: "grant", amount: 50, text: "Festival grant: +50 cash." }] },
  { name: "Final Push", targetPop: 163, rounds: 32, strikes: 2, startMoney: 116, startPop: 6, mapSeed: 2676017210, events: [{ atRound: 5, type: "pop_boom", amount: 3, text: "Word spread: +3 citizens." }, { atRound: 25, type: "tax", amount: 20, text: "Census fee: -20 cash." }] },
  { name: "Marathon Day", targetPop: 160, rounds: 33, strikes: 2, startMoney: 117, startPop: 6, mapSeed: 1035485675, events: [{ atRound: 10, type: "grant", amount: 40, text: "Community grant: +40 cash." }] },
  { name: "No Margin", targetPop: 162, rounds: 33, strikes: 2, startMoney: 115, startPop: 6, mapSeed: 3689921436, events: [{ atRound: 8, type: "grant", amount: 30, text: "Local sponsor: +30 cash." }] },
  { name: "Storm After Storm", targetPop: 164, rounds: 33, strikes: 2, startMoney: 113, startPop: 6, mapSeed: 2049389901, events: [{ atRound: 15, type: "tax", amount: 25, text: "Road repairs tax: -25 cash." }] },
  { name: "Debt Spiral", targetPop: 166, rounds: 33, strikes: 2, startMoney: 111, startPop: 6, mapSeed: 408858366, events: [{ atRound: 12, type: "grant", amount: 35, text: "Harbor fee income: +35 cash." }] },
  { name: "Mega Factory", targetPop: 168, rounds: 33, strikes: 2, startMoney: 109, startPop: 6, mapSeed: 3063294127, events: [{ atRound: 6, type: "pop_boom", amount: 4, text: "New families arrived: +4 citizens." }] },
  { name: "Office Siege", targetPop: 170, rounds: 33, strikes: 2, startMoney: 117, startPop: 6, mapSeed: 1422762592, events: [{ atRound: 18, type: "grant", amount: 25, text: "Park donation: +25 cash." }] },
  { name: "Last Grant", targetPop: 172, rounds: 33, strikes: 2, startMoney: 115, startPop: 6, mapSeed: 4077198353, events: [{ atRound: 10, type: "tax", amount: 30, text: "Unexpected bill: -30 cash." }] },
  { name: "Happy Collapse", targetPop: 174, rounds: 33, strikes: 2, startMoney: 113, startPop: 6, mapSeed: 2436666818, events: [{ atRound: 14, type: "tax", amount: 20, text: "Equipment fine: -20 cash." }] },
  { name: "Strike Zone", targetPop: 176, rounds: 33, strikes: 2, startMoney: 111, startPop: 6, mapSeed: 796135283, events: [{ atRound: 20, type: "grant", amount: 50, text: "Festival grant: +50 cash." }] },
  { name: "Metropolis", targetPop: 178, rounds: 30, strikes: 2, startMoney: 120, startPop: 6, mapSeed: 3450571044, events: [{ atRound: 5, type: "pop_boom", amount: 3, text: "Word spread: +3 citizens." }, { atRound: 25, type: "tax", amount: 20, text: "Census fee: -20 cash." }] },
];

function difficultyFor(index: number): number {
  const level = LEGACY_LEVELS[index - 1];
  if (!level) return 10;
  return Math.max(1, Math.min(10, Math.ceil(level.targetPop / 20)));
}

export const miniCityBuilderCampaign: LevelCampaign<CityLevel> = {
  gameId: "mini-city-builder",
  levels: staticLevels("mini-city-builder", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `mini-city-builder-${index}`,
      index,
      difficulty: 10,
      data: endlessLevel(index),
    };
  },
};

export function levelConfig(index: number): CityLevel {
  return getLevel(miniCityBuilderCampaign, index).data;
}

