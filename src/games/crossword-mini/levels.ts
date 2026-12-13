/*
 * Campaign data for crossword-mini. Levels 1-100 are the curated 5x5 grids
 * from the legacy DOM game (Gaming/crossword-mini.js); 101+ is its seeded
 * criss-cross generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type CrosswordPuzzle,
  generatePuzzle,
  mulberry32,
  puzzleFromSolution,
  solutionToSol,
} from "./logic";

export interface CrosswordMiniLevel extends PuzzleLevelData {
  /** 25 characters: A-Z letter or "." black square (legacy solution format). */
  sol: string;
}

/* Ported verbatim from Gaming/crossword-mini.js: 100 handcrafted grids. */
const LEGACY_SOLS: readonly string[] = [
  "BAG.OE.OILA.A.DRULE......",
  "BRAINU..N.DESK...P..IVY..",
  "ICE...U.Y.OTTERI..S.LID..",
  "..T..WIRE.I.U.RGAS.U..TAG",
  "..M..FROG.L.U.CYES.A..EAR",
  "..SIT..E.O.STEW.P.A..YARD",
  "CUP.O..E.A.PARK.A.I..NAP.",
  "....SMUSICI.O.EN.I.NE.LIE",
  "..MAN.W.R.TORCH.O..AODD.T",
  "STAR..I...JELLY..A.EBOW.S",
  "LATER..O.U.SEED.K..EEYE..",
  ".NEST.E..ASTEELI.Y.EX.E..",
  "B.ASHA..I.YOUTH..S..SHED.",
  "WHEELI..L.TEAM.C.R..HIT..",
  "..MANR...UORBITP.O..E.WIN",
  "VASE..C...YEASTA..I.M.SPY",
  "A.BOXR.A..CORN..N...PEACH",
  "PARK.U.U..MONTHP..O...GYM",
  "ICE.O.U..A.PACK..R..UNCLE",
  ".MIX...C.MOPERA.I..TSTAR.",
  "..OLD.R.O.LAUGH.I..A.NEST",
  ".ROSE..I.ARULER...N.CARD.",
  ".BAG...N..LATERO..Y.TOWER",
  "SOFA.I.A..NORTH.W.O..NAP.",
  ".OUT..I..ACLOUDU.W.DTEN..",
  ".FROG.U.U.KNOT.I.L..T.DOG",
  ".PLOT.A.W..DOLL..N.O.WEST",
  "..PUTO..S.LASERD.P.I..YAM",
  "..TOPA.O.ESHEETH..G..DIG.",
  ".TASK.W.A.SOAP.I.R..NAME.",
  ".USE.O.H.PWHEELL.E.A..TRY",
  "ELM.C.O..ASTAMP..P..SCENE",
  "S.CARASH.IP.A.V.MINE..R.R",
  "GUEST.S.O.PEACHI..K.GAS..",
  "TOOTHE..O.NOSE...E..OCEAN",
  "TRAINE..C.MINE.P.A..O.PAY",
  "TRUST.A.O.STICKP..K.YAM..",
  "CAT..R.INKO.D.IWHEATN...E",
  "SPICE.O..LSTORM...I.SOUP.",
  "BRAVEE....LUNCHT.A.I..PET",
  "..S..STAMPO.L.OA.APEPAD.T",
  "..OAK.W..IGIANT.S.E.WHITE",
  "OCEANU..R.TOOTH..R...BEAR",
  "A.BOWR...ICHESS..N.HRUDE.",
  "ORBITU..N.TALK..I...TRUST",
  "POINTA..A.TULIP.S.L.SET..",
  "..M.MSLOPEO.N.AA.EATPAY..",
  "..M.HSCENEE.T.AEYE.R..RAT",
  "..M.S.POETA.U.ASIT.MH.HIP",
  "LOG..A...BSTONEE.L.ARED.R",
  "ELM.A.I..STEACHO..A.E.SPY",
  "E.AIDA.I..TORCH.W..U.NEST",
  "NEST.A.K..PRIZE.E..NADD.D",
  ".TWO..O..TSPACEU.N.ANET.M",
  "WIG.TI...OTABLE.X.O.TENT.",
  "SEW.B.Y..AREPLYO..I.W.SPY",
  "M.CUTA.A.RREPLYK..I..CUP.",
  "KOALA..S.D.SHED.E.A.STAR.",
  "A.POPS.A.AHONEY...A..PARK",
  "RAW.PO.A.AWORRY...I..GAME",
  "NET..A.E.FPIANO.N..XSKIN.",
  "SIN.P.C..IHEARTI.R..T.TAG",
  "W.PUBI.I.ASUGARH..R..LOT.",
  "JELLYA..O.WASTE..U.A..NET",
  "SOUTHT.N..O.C.RVALUEE.E.D",
  "C.PALONE..A.N.BSENSET.Y.T",
  "OIL.WN.O.AEIGHT....CRANCH",
  ".STEWB.I..EIGHTL.E.IT.RIP",
  "E.SETM.H.IBREADE.E.ERAT..",
  ".SWIM..H.IOCEANU.E.ETILE.",
  "C.LIPA.A.ITOWEL....OQUILT",
  "L.JOYA.U.ATHICKE.C..R.ELM",
  "SKI.O..V.CSTONEI.R.APAY.N",
  "C.DIML...EORBITU.A.ADRY.L",
  "HAT.FA.W.ISTONET...LE.BUD",
  "W.COWI.A..NORTHD...UYEAST",
  "SKY.TO.A.IUNCLEN.H..D.TOE",
  "..S.BLATERI.O.AMAN.VE.EYE",
  "RADIO....WSKILLI..I.PRIDE",
  "NET.B..O.UCHESS.I.E.SPEED",
  "UPPER.I...BEACHE.D.AE.DRY",
  "PRIZE.I.O..MOON..W.OSALAD",
  "HIT.O..W.WSPOONA..L.PANDA",
  "NECK.O..I.TOOTHE.I.E.PLAN",
  "APE.PR.A.ACORAL.U.I..TIDE",
  "CHESS..L.IROBINA.O..TOWER",
  "SPOT.T.R.SELBOWE.I.ILOT.M",
  "WATCHA.R..SMELLT.A.OEAT.W",
  "S.PAWT.A.HAPPLEI.E.AR.RAT",
  "FRUIT.O.D.SWEETE..A.APPLE",
  "VOTE.I.E.TSNAKEI.C.NT.HOT",
  "RUSH.A.T.BWHOLE..R.LROYAL",
  "SCENET....RULERA.O.UWAGON",
  "MAPLEA.I.ASTAIRK.N...ROLL",
  ".STAR..R.USMELLE.A.EWATER",
  "SEAL.A..I.LASERA.E.IDREAM",
  "ZOO.S.W..MSLICEI.V.LROYAL",
  "STRAW..E.AUNDER.E.L.STAMP",
  "OPERA.E..PSAUCEA..A.PEARL",
  "LUNCHO..A.TOOTH.I..OSLEEP",
];

export const CAMPAIGN_LEVELS = LEGACY_SOLS.length;

function toLevel(sol: string): CrosswordMiniLevel {
  return { sol, objective: { type: "solve" } };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const crosswordMiniCampaign: LevelCampaign<CrosswordMiniLevel> = {
  gameId: "crossword-mini",
  levels: staticLevels("crossword-mini", LEGACY_SOLS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    /* Same seed formula as the legacy endless campaign. */
    const rng = mulberry32((index * 1103515245 + 12345) >>> 0);
    const puzzle = generatePuzzle(rng);
    return {
      id: `crossword-mini-${index}`,
      index,
      difficulty: 10,
      data: { sol: solutionToSol(puzzle.solution), objective: { type: "solve" } },
    };
  },
};

export function levelConfig(index: number): CrosswordMiniLevel {
  return getLevel(crosswordMiniCampaign, index).data;
}

export function puzzleForLevel(index: number): CrosswordPuzzle {
  return puzzleFromSolution(levelConfig(index).sol);
}
