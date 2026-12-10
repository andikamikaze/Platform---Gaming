/*
 * Campaign data for minesweeper. Levels 1-100 are the handcrafted table from
 * Gaming/minesweeper.js (board size, mine count and seed); 101+ is the legacy
 * endless generator, kept deterministic.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";

export interface MinesweeperLevel extends PuzzleLevelData {
  /** Legacy level name ("Intro 3", "Master 15", "Endless 4"). */
  name: string;
  cols: number;
  rows: number;
  mines: number;
  /** Seed for the deferred, first-click-dependent mine placement. */
  seed: number;
}

interface LegacyLevel {
  id: number;
  name: string;
  cols: number;
  rows: number;
  mines: number;
  seed: number;
}

/* Ported verbatim from Gaming/minesweeper.js (100 handcrafted levels). */
const LEGACY_LEVELS: LegacyLevel[] = [
  {"id":1,"name":"Intro 1","cols":9,"rows":9,"mines":10,"seed":2654435761},
  {"id":2,"name":"Intro 2","cols":9,"rows":9,"mines":10,"seed":1013904226},
  {"id":3,"name":"Intro 3","cols":9,"rows":9,"mines":10,"seed":3668339987},
  {"id":4,"name":"Intro 4","cols":9,"rows":9,"mines":11,"seed":2027808452},
  {"id":5,"name":"Intro 5","cols":9,"rows":9,"mines":11,"seed":387276917},
  {"id":6,"name":"Intro 6","cols":9,"rows":9,"mines":11,"seed":3041712678},
  {"id":7,"name":"Intro 7","cols":9,"rows":9,"mines":12,"seed":1401181143},
  {"id":8,"name":"Intro 8","cols":9,"rows":9,"mines":12,"seed":4055616904},
  {"id":9,"name":"Intro 9","cols":9,"rows":9,"mines":12,"seed":2415085369},
  {"id":10,"name":"Intro 10","cols":9,"rows":9,"mines":13,"seed":774553834},
  {"id":11,"name":"Easy 1","cols":9,"rows":9,"mines":12,"seed":3428989595},
  {"id":12,"name":"Easy 2","cols":9,"rows":9,"mines":12,"seed":1788458060},
  {"id":13,"name":"Easy 3","cols":9,"rows":9,"mines":13,"seed":147926525},
  {"id":14,"name":"Easy 4","cols":9,"rows":9,"mines":13,"seed":2802362286},
  {"id":15,"name":"Easy 5","cols":9,"rows":9,"mines":14,"seed":1161830751},
  {"id":16,"name":"Easy 6","cols":9,"rows":9,"mines":14,"seed":3816266512},
  {"id":17,"name":"Easy 7","cols":9,"rows":9,"mines":15,"seed":2175734977},
  {"id":18,"name":"Easy 8","cols":9,"rows":9,"mines":15,"seed":535203442},
  {"id":19,"name":"Easy 9","cols":9,"rows":9,"mines":16,"seed":3189639203},
  {"id":20,"name":"Easy 10","cols":9,"rows":9,"mines":16,"seed":1549107668},
  {"id":21,"name":"Easy 11","cols":9,"rows":9,"mines":17,"seed":4203543429},
  {"id":22,"name":"Easy 12","cols":9,"rows":9,"mines":17,"seed":2563011894},
  {"id":23,"name":"Easy 13","cols":9,"rows":9,"mines":18,"seed":922480359},
  {"id":24,"name":"Easy 14","cols":9,"rows":9,"mines":18,"seed":3576916120},
  {"id":25,"name":"Easy 15","cols":9,"rows":9,"mines":19,"seed":1936384585},
  {"id":26,"name":"Medium 1","cols":12,"rows":12,"mines":20,"seed":295853050},
  {"id":27,"name":"Medium 2","cols":12,"rows":12,"mines":21,"seed":2950288811},
  {"id":28,"name":"Medium 3","cols":12,"rows":12,"mines":22,"seed":1309757276},
  {"id":29,"name":"Medium 4","cols":12,"rows":12,"mines":23,"seed":3964193037},
  {"id":30,"name":"Medium 5","cols":12,"rows":12,"mines":24,"seed":2323661502},
  {"id":31,"name":"Medium 6","cols":12,"rows":12,"mines":26,"seed":683129967},
  {"id":32,"name":"Medium 7","cols":12,"rows":12,"mines":27,"seed":3337565728},
  {"id":33,"name":"Medium 8","cols":12,"rows":12,"mines":28,"seed":1697034193},
  {"id":34,"name":"Medium 9","cols":12,"rows":12,"mines":29,"seed":56502658},
  {"id":35,"name":"Medium 10","cols":12,"rows":12,"mines":30,"seed":2710938419},
  {"id":36,"name":"Medium 11","cols":12,"rows":12,"mines":32,"seed":1070406884},
  {"id":37,"name":"Medium 12","cols":12,"rows":12,"mines":33,"seed":3724842645},
  {"id":38,"name":"Medium 13","cols":12,"rows":12,"mines":34,"seed":2084311110},
  {"id":39,"name":"Medium 14","cols":12,"rows":12,"mines":35,"seed":443779575},
  {"id":40,"name":"Medium 15","cols":12,"rows":12,"mines":36,"seed":3098215336},
  {"id":41,"name":"Tricky 1","cols":12,"rows":12,"mines":30,"seed":1457683801},
  {"id":42,"name":"Tricky 2","cols":12,"rows":12,"mines":30,"seed":4112119562},
  {"id":43,"name":"Tricky 3","cols":12,"rows":12,"mines":31,"seed":2471588027},
  {"id":44,"name":"Tricky 4","cols":12,"rows":12,"mines":32,"seed":831056492},
  {"id":45,"name":"Tricky 5","cols":12,"rows":12,"mines":33,"seed":3485492253},
  {"id":46,"name":"Tricky 6","cols":12,"rows":12,"mines":34,"seed":1844960718},
  {"id":47,"name":"Tricky 7","cols":12,"rows":12,"mines":34,"seed":204429183},
  {"id":48,"name":"Tricky 8","cols":12,"rows":12,"mines":35,"seed":2858864944},
  {"id":49,"name":"Tricky 9","cols":12,"rows":12,"mines":36,"seed":1218333409},
  {"id":50,"name":"Tricky 10","cols":12,"rows":12,"mines":37,"seed":3872769170},
  {"id":51,"name":"Tricky 11","cols":12,"rows":12,"mines":38,"seed":2232237635},
  {"id":52,"name":"Tricky 12","cols":12,"rows":12,"mines":38,"seed":591706100},
  {"id":53,"name":"Tricky 13","cols":12,"rows":12,"mines":39,"seed":3246141861},
  {"id":54,"name":"Tricky 14","cols":12,"rows":12,"mines":40,"seed":1605610326},
  {"id":55,"name":"Tricky 15","cols":12,"rows":12,"mines":41,"seed":4260046087},
  {"id":56,"name":"Hard 1","cols":16,"rows":14,"mines":40,"seed":2619514552},
  {"id":57,"name":"Hard 2","cols":16,"rows":14,"mines":40,"seed":978983017},
  {"id":58,"name":"Hard 3","cols":16,"rows":14,"mines":41,"seed":3633418778},
  {"id":59,"name":"Hard 4","cols":16,"rows":14,"mines":42,"seed":1992887243},
  {"id":60,"name":"Hard 5","cols":16,"rows":14,"mines":43,"seed":352355708},
  {"id":61,"name":"Hard 6","cols":16,"rows":14,"mines":44,"seed":3006791469},
  {"id":62,"name":"Hard 7","cols":16,"rows":14,"mines":45,"seed":1366259934},
  {"id":63,"name":"Hard 8","cols":16,"rows":14,"mines":46,"seed":4020695695},
  {"id":64,"name":"Hard 9","cols":16,"rows":14,"mines":47,"seed":2380164160},
  {"id":65,"name":"Hard 10","cols":16,"rows":14,"mines":48,"seed":739632625},
  {"id":66,"name":"Hard 11","cols":16,"rows":14,"mines":49,"seed":3394068386},
  {"id":67,"name":"Hard 12","cols":16,"rows":14,"mines":49,"seed":1753536851},
  {"id":68,"name":"Hard 13","cols":16,"rows":14,"mines":50,"seed":113005316},
  {"id":69,"name":"Hard 14","cols":16,"rows":14,"mines":51,"seed":2767441077},
  {"id":70,"name":"Hard 15","cols":16,"rows":14,"mines":52,"seed":1126909542},
  {"id":71,"name":"Expert 1","cols":16,"rows":14,"mines":52,"seed":3781345303},
  {"id":72,"name":"Expert 2","cols":16,"rows":14,"mines":52,"seed":2140813768},
  {"id":73,"name":"Expert 3","cols":16,"rows":14,"mines":53,"seed":500282233},
  {"id":74,"name":"Expert 4","cols":16,"rows":14,"mines":53,"seed":3154717994},
  {"id":75,"name":"Expert 5","cols":16,"rows":14,"mines":54,"seed":1514186459},
  {"id":76,"name":"Expert 6","cols":16,"rows":14,"mines":55,"seed":4168622220},
  {"id":77,"name":"Expert 7","cols":16,"rows":14,"mines":55,"seed":2528090685},
  {"id":78,"name":"Expert 8","cols":16,"rows":14,"mines":56,"seed":887559150},
  {"id":79,"name":"Expert 9","cols":16,"rows":14,"mines":56,"seed":3541994911},
  {"id":80,"name":"Expert 10","cols":16,"rows":14,"mines":57,"seed":1901463376},
  {"id":81,"name":"Expert 11","cols":16,"rows":14,"mines":58,"seed":260931841},
  {"id":82,"name":"Expert 12","cols":16,"rows":14,"mines":58,"seed":2915367602},
  {"id":83,"name":"Expert 13","cols":16,"rows":14,"mines":59,"seed":1274836067},
  {"id":84,"name":"Expert 14","cols":16,"rows":14,"mines":59,"seed":3929271828},
  {"id":85,"name":"Expert 15","cols":16,"rows":14,"mines":60,"seed":2288740293},
  {"id":86,"name":"Master 1","cols":16,"rows":16,"mines":60,"seed":648208758},
  {"id":87,"name":"Master 2","cols":16,"rows":16,"mines":60,"seed":3302644519},
  {"id":88,"name":"Master 3","cols":16,"rows":16,"mines":61,"seed":1662112984},
  {"id":89,"name":"Master 4","cols":16,"rows":16,"mines":62,"seed":21581449},
  {"id":90,"name":"Master 5","cols":16,"rows":16,"mines":62,"seed":2676017210},
  {"id":91,"name":"Master 6","cols":16,"rows":16,"mines":63,"seed":1035485675},
  {"id":92,"name":"Master 7","cols":16,"rows":16,"mines":64,"seed":3689921436},
  {"id":93,"name":"Master 8","cols":16,"rows":16,"mines":64,"seed":2049389901},
  {"id":94,"name":"Master 9","cols":16,"rows":16,"mines":65,"seed":408858366},
  {"id":95,"name":"Master 10","cols":16,"rows":16,"mines":66,"seed":3063294127},
  {"id":96,"name":"Master 11","cols":16,"rows":16,"mines":67,"seed":1422762592},
  {"id":97,"name":"Master 12","cols":16,"rows":16,"mines":67,"seed":4077198353},
  {"id":98,"name":"Master 13","cols":16,"rows":16,"mines":68,"seed":2436666818},
  {"id":99,"name":"Master 14","cols":16,"rows":16,"mines":69,"seed":796135283},
  {"id":100,"name":"Master 15","cols":16,"rows":16,"mines":69,"seed":3450571044},
];

export const CAMPAIGN_LEVELS = 100;

function toLevel(entry: LegacyLevel): MinesweeperLevel {
  return {
    name: entry.name,
    cols: entry.cols,
    rows: entry.rows,
    mines: entry.mines,
    seed: entry.seed,
    objective: { type: "clear" },
  };
}

function difficultyFor(index: number): number {
  const level = LEGACY_LEVELS[index - 1];
  if (!level) return 1;
  const density = level.mines / (level.cols * level.rows);
  const size = Math.max(level.cols, level.rows);
  return Math.max(1, Math.min(10, Math.round(1 + (size - 9) / 2 + density * 18)));
}

/** Legacy endless tuning, ported verbatim from generateEndlessLevel(n). */
export function endlessLevel(n: number): LegacyLevel {
  const tier = Math.max(1, n - CAMPAIGN_LEVELS);
  const cols = Math.min(20, 16 + Math.floor(tier / 30));
  const rows = Math.min(16, 16 + Math.floor(tier / 60));
  const baseMines = 69 + Math.floor(tier * 0.8);
  const maxMines = Math.max(10, Math.floor(cols * rows * 0.3));
  const mines = Math.max(10, Math.min(baseMines, maxMines));
  const seed = (((n * 2654435761) ^ (tier * 1013904223)) >>> 0) >>> 0;
  return { id: n, name: `Endless ${tier}`, cols, rows, mines, seed };
}

export const minesweeperCampaign: LevelCampaign<MinesweeperLevel> = {
  gameId: "minesweeper",
  levels: staticLevels("minesweeper", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    const level = endlessLevel(index);
    return {
      id: `minesweeper-${index}`,
      index,
      difficulty: 10,
      data: toLevel(level),
    };
  },
};

export function levelConfig(index: number): MinesweeperLevel {
  return getLevel(minesweeperCampaign, index).data;
}
