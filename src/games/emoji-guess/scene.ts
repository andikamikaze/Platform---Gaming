/*
 * Phaser view for Emoji Guess: an OS 9x clue board on a purple desk. Two
 * stamped pictogram tiles combine into the word carried by the letter wells;
 * typing, tries, hints and cheats forward to the session in session.ts.
 * Pictogram tokens come from the card data in logic.ts/levels.ts (unchanged
 * data); each token is mapped below to a local stamped pixel pictogram, and
 * any token without a stamp falls back to a pixel text label in its tile.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { TRIES, maskWord } from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import {
  EmojiGuessSession,
  type CheatAction,
  type FeedbackTone,
  type LoseResult,
  type WinResult,
} from "./session";

const C = cartridge("emoji-guess");

/* OS 9x chrome over the cartridge desk: silver window, navy title, paper wells. */
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const PAPER = C.paper;
const INK = C.ink;
const INK_MUTED = MIX.inkMuted;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_INK = VGA.white;
const ACCENT = C.accent;
const SUCCESS = VGA.green;
const DANGER = VGA.maroon;

const TITLE_H = 22;

const KEY_ROWS: readonly (readonly string[])[] = [
  [..."qwertyuiop"],
  [..."asdfghjkl"],
  [..."zxcvbnm", "back", "enter"],
];

/**
 * Palette for the stamped pictograms. Keys are the characters used in the
 * bitmap rows below; every colour is a VGA/MIX step or a cartridge role.
 */
export const PIC_PALETTE: Record<string, number> = {
  "#": INK,
  Y: ACCENT,
  R: VGA.red,
  O: MIX.brown,
  G: VGA.green,
  L: C.reward,
  B: VGA.blue,
  C: VGA.cyan,
  N: VGA.navy,
  P: VGA.purple,
  M: VGA.magenta,
  S: VGA.silver,
  W: VGA.white,
  D: MIX.brownLight,
};

/**
 * Local stamped pictograms for every token used by the card data. Each token
 * key from logic.ts/levels.ts maps here in the same order as PICTOGRAMS;
 * token data itself is never changed. Rows are character grids for
 * stampSprite: "." and missing cells stay transparent over the paper tile.
 */
export const PIXEL_PICTOGRAMS: Record<string, readonly string[]> = {
  sun: [
    ".....##.....",
    ".#...##...#.",
    "..#..##..#..",
    "...#YYYY#...",
    "..#YYYYYY#..",
    ".#YYYYYYYY#.",
    ".#YYYYYYYY#.",
    "..#YYYYYY#..",
    "...#YYYY#...",
    "..#..##..#..",
    ".#...##...#.",
    ".....##.....",
  ],
  flower: [
    "....##....",
    "...#MM#...",
    "..#M##M#..",
    ".#MMMMMM#.",
    "#MMMYYMMM#",
    "#MMYYYYMM#",
    ".#MMYYMM#.",
    ".#MMMMMM#.",
    "..#MMMM#..",
    "...#MM#...",
    "....#G#...",
    "..##GGG...",
    "....#G#...",
    "....#G#...",
  ],
  snowflake: [
    "#....#....#",
    ".#...#...#.",
    "..#..#..#..",
    "...##.##...",
    "#.##.#.##.#",
    "....###....",
    "#.##.#.##.#",
    "...##.##...",
    "..#..#..#..",
    ".#...#...#.",
    "#....#....#",
  ],
  person: [
    "....####....",
    "...#DDDD#...",
    "...#DDDD#...",
    "...#DDDD#...",
    "....####....",
    ".....DD.....",
    "..########..",
    ".#BBBBBBBB#.",
    ".#BBBBBBBB#.",
    ".#BBBBBBBB#.",
    ".##########.",
  ],
  raincloud: [
    ".....####.....",
    "...##CCCC##...",
    "..#CCCCCCCC#..",
    ".#CCCCCCCCCC#.",
    "#CCCCCCCCCCCC#",
    "#CCCCCCCCCCCC#",
    ".#############",
    "..B...B...B...",
    "...B...B...B..",
    "..B...B...B...",
  ],
  arc: [
    "....RRRRRR....",
    "..RRRRRRRRRR..",
    ".RRYYYYYYYYRR.",
    ".RYYYYYYYYYYR.",
    "RRYYGGGGGGYYRR",
    "RRYGGGGGGGGYRR",
    "YYGG......GGYY",
    "GG........GG..",
  ],
  star: [
    ".....#......",
    "....#Y#.....",
    "....#Y#.....",
    "...#YYY#....",
    ".#########..",
    "..#YYYYY#...",
    "...#YYY#....",
    "..#YY.YY#...",
    "..#Y...Y#...",
    ".#Y.....Y#..",
  ],
  fish: [
    "......####...",
    "....##BBBB##.",
    ".#.#BBBBBBBB#",
    "#BBBBBBBB#BB#",
    "#BBBBBBBBBBB#",
    ".#.#BBBBBBBB#",
    "..#BBBBBBB#..",
    "....##BBBB##.",
    "......####...",
  ],
  drop: [
    ".....#......",
    "....#B#.....",
    "....#B#.....",
    "...#BBB#....",
    "...#BBB#....",
    "..#BBBBB#...",
    "..#BWWBBB#..",
    "..#BBBBB#...",
    "...#BBB#....",
    "....###.....",
  ],
  falldown: [
    ".....##.....",
    ".....##.....",
    ".....##.....",
    ".....##.....",
    ".....##.....",
    "..#..##..#..",
    "...#.##.#...",
    "....####....",
    ".....##.....",
    "############",
  ],
  earth: [
    "....####....",
    "..##CCCC##..",
    ".#CCGGGCCC#.",
    ".#CGGGGCCC#.",
    "#CCCC#CCCCC#",
    "#CCCC#CCCCC#",
    "#CCGGGCCCC#.",
    ".#CCCCCCC#..",
    ".#CCGGGCC#..",
    "..##CCCC##..",
    "....####....",
  ],
  crack: [
    ".##.........",
    "..##........",
    "...##.......",
    "..##........",
    "....##......",
    "...##.......",
    ".....##.....",
    "....##......",
    "......##....",
    ".....##.....",
    "......##....",
    "....#####...",
  ],
  bulb: [
    "....####....",
    "..##YYYY##..",
    ".#YYYYYYYY#.",
    ".#YY####YY#.",
    "#YYYYYYYYYY#",
    "#YYYYYYYYYY#",
    ".##########.",
    "...######...",
    "...#SSSS#...",
    "....####....",
    "...#SSSS#...",
    "....####....",
  ],
  house: [
    ".....##.....",
    "....#RR#....",
    "...#RRRR#...",
    "..#RRRRRR#..",
    ".##########.",
    "..#SSSSSS#..",
    "..#SS##SS#..",
    "..#SS##SS#..",
    "..#SS##SS#..",
    "..########..",
  ],
  dunes: [
    "....##......",
    "..##YY#..#..",
    ".#YYYY#YY#..",
    "#YYYYYYYYYY#",
    ".##########.",
    "....##......",
    "...#YY#..##.",
    "..#YYYY#YY#.",
    ".#YYYYYYYY#.",
    ".##########.",
  ],
  castle: [
    "##..##..##..##",
    "##..##..##..##",
    "##############",
    "##############",
    ".#SSSSSSSSSS#.",
    ".#SS##..##SS#.",
    ".#SSSSSSSSSS#.",
    ".#SSS####SSS#.",
    ".#SSS#..#SSS#.",
    ".#SSS#..#SSS#.",
    ".############.",
  ],
  key: [
    "..####........",
    ".#YYYY#.......",
    "#YY##YY#......",
    "#YYYYYY#..##..",
    ".#YYYY#..#.#..",
    "..####..#YY#..",
    ".......#YY##..",
    "......#YY#.#..",
    ".....#YY#.....",
    "....#YY#......",
    "...#YY#.......",
    "..#YY#........",
  ],
  board: [
    ".############.",
    ".#OOOOOOOOOO#.",
    ".#O##O##O##O#.",
    ".#OOOOOOOOOO#.",
    ".#O#######O#.",
    ".#OOOOOOOOOO#.",
    ".#O#####OOO#.",
    ".#OOOOOOOOOO#.",
    ".############.",
  ],
  glasses: [
    "#..####...####..#",
    ".#SSSS#.##SSSS#.",
    ".#S##S#.##S#S#.",
    ".#SSSS#.#SSSS#.",
    ".#SSSS#.#SSSS#.",
    "..####...####..",
  ],
  pine: [
    ".....#G#.....",
    "....#GGG#....",
    "...#GGGGG#...",
    "..########...",
    "...#GGGGG#...",
    "..#GGGGGGG#..",
    ".#GGGGGGGGG#.",
    "..########...",
    "....#OO#.....",
    "....#OO#.....",
  ],
  apple: [
    ".....#O#..#G#.",
    "....#OO##.#GG#",
    "...#RRRRRRR#..",
    "..#RRRRRRRRR#.",
    "..#RWRRRRRRR#.",
    "..#RRRRRRRRR#.",
    "..#RRRRRRRRR#.",
    "...#RRRRRR#...",
    "....#####.....",
  ],
  melon: [
    ".############.",
    "#GGGGGGGGGGGG#",
    "#GWWWWWWWWWWG#",
    "#GRRRRRRRRRRG#",
    "#GRR#RR#RRRG#",
    "#GRRRRRRRRRRG#",
    ".#GGGGGGGGGG#.",
    "..##########..",
  ],
  flame: [
    "......#.....",
    ".....#R#....",
    ".....#R#.#..",
    "....#RR##...",
    "....#RRR#...",
    "...#RRRR#...",
    "...#RYYR#...",
    "..#RYYYYR#..",
    "..#RYYYYR#..",
    "..#RRRRRR#..",
    "...######...",
  ],
  bug: [
    ".#..####..#.",
    "..#PPPPPP#..",
    ".#PPPPPPPP#.",
    "#PP##PP##PP#",
    "#PPPPPPPPPP#",
    ".#PPPPPPPP#.",
    "..#PPPPPP#..",
    ".#.#....#.#.",
    "#.....##...#",
  ],
  moon: [
    "....######..",
    "..##YYYYYY#.",
    ".#YYYYY#....",
    "#YYYY#......",
    "#YYY#.......",
    "#YYY#.......",
    "#YYYY#......",
    ".#YYYYY#....",
    "..##YYYYYY#.",
    "....######..",
  ],
  ball: [
    "....####....",
    "..##CCCC##..",
    ".#CCCCCCCC#.",
    "#CCC#CCCCCC#",
    "#CCC#CCCCCC#",
    "#C########C#",
    "#CCC#CCCCCC#",
    "#CCC#CCCCCC#",
    ".#CCCCCCCC#.",
    "..##CCCC##..",
    "....####....",
  ],
  lightning: [
    "......####..",
    ".....#YYY#..",
    "....#YYY#...",
    "...#YY#.....",
    "..#YY#......",
    ".#YY#.......",
    ".#Y#.##.....",
    "....#YY#....",
    "...#YY#.....",
    "..#YY#......",
    ".#YY#.......",
    "#YY#........",
  ],
  sword: [
    ".....#S#.....",
    ".....#S#.....",
    "....#SSS#....",
    "....#SSS#....",
    "....#SSS#....",
    "...#SSSS#....",
    ".##########..",
    ".....##......",
    ".....OO......",
    ".....OO......",
    "....#OO#.....",
    ".....##......",
  ],
  shell: [
    "...##..##..##...",
    "..#CC##CC##CC#..",
    ".#CCC##CC##CCC#.",
    "#CCCC##CC##CCCC#",
    "#CCCCCCCCCCCCCC#",
    "#CCCCCCCCCCCCCC#",
    ".#CCCCCCCCCCCC#.",
    "..############..",
  ],
  worm: [
    "...........###",
    "..........#GGG#",
    "....##...#GGG#",
    "..##GG#.#G#GG#",
    ".#GG#GG#GGGGG#",
    ".############.",
  ],
  book: [
    "###....###..",
    "#BBB##BBB#..",
    "#BWW##WWB#..",
    "#BWW##WWB#..",
    "#BW####WB#..",
    "#BWW##WWB#..",
    ".#B####B#...",
    "..######....",
  ],
  bed: [
    "##...........",
    "#S#..#####...",
    "#SS#.#WWW#...",
    "#SS#########.",
    "#SSSSSSSSSS#.",
    ".##########..",
    "#..........#.",
    "#..........#.",
  ],
  bird: [
    ".....####.....",
    "....#BBBB#....",
    "..#BBBBBB#.#Y.",
    ".#BB#BBBBBB#Y#",
    "#BBBBBBBBBB#..",
    ".#BBBBBBBB#...",
    "..#######.#...",
    "....#O#.#O#...",
    "....#O#.#O#...",
    "...##.##......",
  ],
  door: [
    "..########....",
    ".#OOOOOOOO#...",
    ".#OOOOOOOO#...",
    ".#OOOOOOOO#...",
    ".#OOOOO##O#...",
    ".#OOOOOOOO#...",
    ".#OOOOOOOO#...",
    ".#OOOOOOOO#...",
    "..########....",
    ".##########...",
  ],
  bell: [
    ".....#......",
    "....#Y#.....",
    "...#YYY#....",
    "..#YYYYY#...",
    "..#YYYYY#...",
    ".#YYYYYYY#..",
    ".#YYYYYYY#..",
    "###########.",
    "....#.#.....",
  ],
  ring: [
    ".....##.......",
    "....#CC#......",
    "...#CCCC#.....",
    "....####......",
    "..#YYYYYY#....",
    ".#YYY##YYY#...",
    ".#YY....YY#...",
    ".#YY....YY#...",
    "..#YYYYYY#....",
    "...######.....",
  ],
  hole: [
    "....#######...",
    "..#OOOOOOOOO#.",
    ".#OO#####OOO#.",
    "#OO#######OOO#",
    "#OO#######OOO#",
    ".#OO#####OOO#.",
    "..#OOOOOOOOO#.",
    "....#######...",
  ],
  cup: [
    ".#...#......",
    "..#...#.#...",
    ".#########..",
    ".#CCCCCCC#.#",
    ".#CCCCCCC#.#",
    ".#CCCCCCC#.#",
    ".#CCCCCCC#..",
    "..#######...",
  ],
  cake: [
    "....#Y#.....",
    "....#Y#.....",
    "....#S#.....",
    "...#######..",
    "..#RRRRRRR#.",
    "..#ORORORO#.",
    "..#OOOOOOO#.",
    "..#OOOOOOO#.",
    ".###########",
  ],
  pan: [
    "...#####........",
    ".#SSSSSSS#......",
    "#SSSSSSSSS######",
    "#SSSSSSSSS######",
    ".#SSSSSSS#......",
    "...#####........",
  ],
  cone: [
    ".....##.....",
    "....#OO#....",
    "....#OO#....",
    "...#OOOO#...",
    "...#RRRR#...",
    "..#OOOOOO#..",
    "..#OOOOOO#..",
    ".##########.",
  ],
  coat: [
    ".....####.....",
    "...##GGGG##...",
    "..#GGG##GGG#..",
    ".#GG#GGGG#GG#.",
    ".#GG#GGGG#GG#.",
    ".#G#.G##G.#G#.",
    ".#G#.G##G.#G#.",
    "..#..G##G..#..",
    ".....G##G.....",
    ".....####.....",
  ],
  tent: [
    "......##......",
    ".....#GG#.....",
    "....#GGGG#....",
    "...#GGGGGG#...",
    "..#GGG##GGG#..",
    ".#GGG#..#GGG#.",
    ".#GG#....#GG#.",
    "##############",
  ],
  bone: [
    ".##......##.",
    "#SS#....#SS#",
    "#SSS#..#SSS#",
    ".#SS####SS#.",
    ".#SSSSSSSS#.",
    ".#SS####SS#.",
    "#SSS#..#SSS#",
    "#SS#....#SS#",
    ".##......##.",
  ],
  stone: [
    "....####.......",
    "..##SSSS##.....",
    ".#SSSSSSSS#.#..",
    "#SSSS#SSSSSS#..",
    "#SSS#SS#SSSS#..",
    "#SS#SSSS#SSS#..",
    ".#SSSSSSSS#....",
    "..########.....",
  ],
  paper: [
    "..########..",
    "..#SSSSS#.#.",
    "..#SSSS##.#.",
    "..#S####SS#.",
    "..#SSSSSS##.",
    "..#S####SS#.",
    "..#SSSSSS#..",
    "..#S####SS#.",
    "..########..",
  ],
  wave: [
    "....#####...",
    "..##CCCCC#..",
    ".#CCCCCCCC#.",
    ".#CC####CC#.",
    ".#CC#..#CC#.",
    ".#CC#..#CC#.",
    "..#CC##CC#..",
    "...######...",
    ".##########.",
  ],
  bowl: [
    ".##########.",
    "#CCCCCCCCCC#",
    "#CCCCCCCCCC#",
    "#CCCCCCCCCC#",
    ".#CCCCCCCC#.",
    "..#CCCCCC#..",
    "...#....#...",
    "...########.",
  ],
  wheel: [
    "....####....",
    "..##SSSS##..",
    ".#SS#SS#SS#.",
    "#SSS#SS#SSS#",
    "#SSSSSSSSSS#",
    "#SSS#SS#SSS#",
    ".#SS#SS#SS#.",
    "..##SSSS##..",
    "....####....",
  ],
  sail: [
    ".....#......",
    ".....#......",
    ".....#BBBB#.",
    "....B#BBB#..",
    "...BB#BB#...",
    "..BBB#B#....",
    ".BBBB#......",
    "BBBBB#......",
    "BBBBB#......",
    ".#####......",
  ],
  boat: [
    "......#Y#.....",
    "......#.#.....",
    "...########...",
    "..#SSSSSSSS#..",
    "..#SSS##SSS#..",
    ".############.",
    "#OOOOOOOOOOOO#",
    ".#OOOOOOOOOO#.",
    "..#OOOOOOOO#..",
    "...########...",
  ],
  horse: [
    ".........#OO#...",
    "........#OOOO#..",
    ".......#OOOOO#..",
    "......#OOO#.....",
    ".....#OOO#......",
    "...#OOOOOO#.....",
    ".#OOOOOOOOO#....",
    "#OO#OOOOOOOO#...",
    "#OOOOOOOOOO#....",
    "..#OO#....#OO#..",
    "..#OO#....#OO#..",
    "..#OO#....#O##..",
    "..####....####..",
  ],
  shoe: [
    "..#RR#........",
    ".#RRRR#....#..",
    "#RRRRRRRRRRR#.",
    "#RR#R#R#RRRR#.",
    "############..",
    "#WWWWWWWWWW#..",
    ".##########...",
  ],
  hand: [
    ".#.#.#.#....",
    "#D#D#D#D#...",
    "#D#D#D#D#...",
    "#D#D#D#D#.##",
    "#D#D#D#DDD#.",
    ".#DDDDDD#D#.",
    ".#DDDDDDD#..",
    ".#DDDDDDD#..",
    "..######....",
  ],
  eye: [
    "...#######...",
    ".#SSSSSSSSS#.",
    "#SSSS#####SS#",
    "#SSS#B#B#SSS#",
    "#SSS#B#B#SSS#",
    ".#SSSSSSSSS#.",
    "...#######...",
  ],
  clock: [
    "....####....",
    "..##SSSS##..",
    ".#SS#SSSSS#.",
    "#SSSS#SSSS#.",
    "#SSSS#####.#",
    "#SSSS#SSSS#.",
    ".#SSSSSSSS#.",
    "..##SSSS##..",
    "....####....",
  ],
  bag: [
    "....######....",
    "...#......#...",
    "...#......#...",
    "..##########..",
    ".#PPPPPPPPPP#.",
    ".#PPPPPPPPPP#.",
    ".#PPP####PPP#.",
    ".#PPPPPPPPPP#.",
    "..##########..",
  ],
  box: [
    ".############.",
    ".#OOOOOOOOOO#.",
    ".#OOOO#OOOOO#.",
    ".############.",
    ".#OOOOSSOOOO#.",
    ".#OOOOSSOOOO#.",
    ".#OOOOSSOOOO#.",
    ".#OOOOOOOOOO#.",
    ".############.",
  ],
  brush: [
    "..........#OO#",
    ".........##OO#",
    "........#OO#..",
    ".......#OO#...",
    "......#SS#....",
    ".....#SS#.....",
    "....#BBB#.....",
    "...#BBBB#.....",
    "..#BBBBB#.....",
    ".#BBB#........",
    "#BB#..........",
  ],
  corn: [
    "....####....",
    "...#YYYY#...",
    "...#Y##Y#.#G",
    "...#YYYY#GG#",
    "...#Y##Y#GGG",
    "#G.#YYYY#GG#",
    "##G#YYYY#GG#",
    ".#GG#YY#GG#.",
    ".#GG#..#GG#.",
    "#G#......#G#",
  ],
  hat: [
    "...######...",
    "..#SSSSSS#..",
    "..#SSSSSS#..",
    "..#RRRRRR#..",
    ".##########.",
    "############",
  ],
  drum: [
    "...########...",
    "..#SSSSSSSS#..",
    "..#SSSSSSSS#..",
    ".############.",
    ".#RRRRRRRRRR#.",
    ".#RR#RR#RRR#.",
    ".#R#RR#RR#R#.",
    ".#RRRRRRRRRR#.",
    "..##########..",
  ],
  heart: [
    ".##....##...",
    "#RR#..#RR#..",
    "#RRRRRRRRR#.",
    "#RRRRRRRRR#.",
    ".#RRRRRRR#..",
    "..#RRRRR#...",
    "...#RRR#....",
    "....#R#.....",
    ".....#......",
  ],
  crown: [
    "#.#..#.#..#.",
    "#Y#.#YY#.#Y#",
    "#YYYYYYYYYY#",
    "#YYYYYYYYYY#",
    ".##########.",
    ".#YYRBYY#.",
    "..#######...",
  ],
  note: [
    ".#########..",
    ".#########..",
    ".#......#...",
    ".#......#...",
    ".#......#...",
    ".#......#...",
    ".#......#...",
    "##......##..",
    "#Y#.....#Y#.",
    ".##.....##..",
  ],
  foot: [
    "..##.##.##.##.",
    ".#OO#OO#OO#OO#",
    ".#OO#OO#OO#OO#",
    "..##########..",
    ".#OOOOOOOO#...",
    ".#OOOOOOOO#...",
    ".#OOOOOO#.....",
    ".#OOOOO#......",
    "..#OOOO#......",
    "...####.......",
  ],
  back: [
    ".#......#...",
    ".#.....##...",
    ".#....###...",
    ".#...####...",
    ".#..#####...",
    "#########...",
    ".#..#####...",
    ".#...####...",
    ".#....###...",
    ".#.....##...",
    ".#......#...",
  ],
  mail: [
    ".############.",
    "#SSSSSSSSSSSS#",
    "#S#SSSSSSSS#S#",
    "#SS#SSSSSS#SS#",
    "#SSS#SSSS#SSS#",
    "#SSSS##SSSSSS#",
    "#SSSSSSSSSSSS#",
    ".############.",
  ],
  tooth: [
    "...#######....",
    "..#SSSSSSS#...",
    ".#SSSSSSSSS#..",
    ".#SSSSSSSSS#..",
    ".#SSS#SSSS#...",
    "..#SS#..#SS#..",
    "..#SS#..#SS#..",
    "..#S#....#S#..",
    "...#......#...",
  ],
  cow: [
    "........#Y#...",
    ".......#SSS#.#",
    "......#SSSSSS#",
    ".....#SS#SSS##",
    "...##########.",
    "#.#SSSSSSSSS#.",
    "#.SOO#SSSSSSS#",
    "#.#SSSSSSSSSS#",
    ".#SSSSSPPSS#..",
    "..#SS#....#SS#",
    "..#SS#....#SS#",
    "..####....####",
  ],
};

interface PicNode {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  fallback: Phaser.GameObjects.Text;
  key: string;
  size: number;
}

interface SlotNode {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  text: Phaser.GameObjects.Text;
  width: number;
  height: number;
}

interface KeyNode {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Zone;
  key: string;
  width: number;
  height: number;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/** Integer stamp scale so any pictogram fills most of its tile. */
function pictogramScale(rows: readonly string[], tileSize: number): number {
  const maxDim = Math.max(1, Math.max(rows.length, ...rows.map((row) => row.length)));
  let scale = clampInt(Math.floor((tileSize * 0.74) / maxDim), 1, 6);
  while (scale > 1 && maxDim * scale > tileSize - 16) scale -= 1;
  return scale;
}

/** White check mark used for a good feedback stamp. */
function drawCheck(g: Phaser.GameObjects.Graphics, cx: number, cy: number, color: number): void {
  pixelLine(g, cx - 5, cy, cx - 2, cy + 3, color, 2);
  pixelLine(g, cx - 2, cy + 3, cx + 5, cy - 4, color, 2);
}

/** White cross used for a bad feedback stamp. */
function drawCross(g: Phaser.GameObjects.Graphics, cx: number, cy: number, color: number): void {
  pixelLine(g, cx - 4, cy - 4, cx + 4, cy + 4, color, 2);
  pixelLine(g, cx + 4, cy - 4, cx - 4, cy + 4, color, 2);
}

/** Phaser view for emoji-guess; rules and progress live in logic.ts/session.ts. */
export class EmojiGuessScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: EmojiGuessSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private triesG: Phaser.GameObjects.Graphics | null = null;
  private feedbackG: Phaser.GameObjects.Graphics | null = null;

  private windowTitleText: Phaser.GameObjects.Text | null = null;
  private windowMetaText: Phaser.GameObjects.Text | null = null;
  private categoryText: Phaser.GameObjects.Text | null = null;
  private triesLabel: Phaser.GameObjects.Text | null = null;
  private inputLabel: Phaser.GameObjects.Text | null = null;
  private inputText: Phaser.GameObjects.Text | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;

  private picNodes: PicNode[] = [];
  private slotNodes: SlotNode[] = [];
  private keyNodes: KeyNode[] = [];
  private keyboardVisible = true;
  private hoveredKey: string | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  private winRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private picPlateRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private picRowY = 0;
  private plusCx = 0;
  private plusCy = 0;
  private triesRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private inputRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private feedbackRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private keyboardPlateRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private innerWidth = 0;

  constructor(shell: GameShell) {
    super("emoji-guess");
    this.shell = shell;
    this.session = new EmojiGuessSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(FIELD);
    this.input.mouse?.disableContextMenu();

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "emoji-guess-desktop", FIELD, FIELD_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.staticG = this.add.graphics();
    this.triesG = this.add.graphics();
    this.feedbackG = this.add.graphics();

    this.windowTitleText = this.makeText("EMOJI-GUESS.EXE", 12, TITLE_INK, { bold: true });
    this.windowMetaText = this.makeText("", 12, TITLE_INK, { bold: true, originX: 1 });
    this.categoryText = this.makeText("", 12, INK_MUTED, { bold: true, originX: 0.5 });
    this.triesLabel = this.makeText("TRIES", 12, INK_MUTED, { bold: true, originY: 0.5 });
    this.inputLabel = this.makeText("WORD", 12, INK_MUTED, { bold: true, originY: 0.5 });
    this.inputText = this.makeText("", 16, INK, { originY: 0.5 });
    this.feedbackText = this.makeText("", 12, INK_MUTED, { originY: 0.5 });

    for (let index = 0; index < 2; index += 1) {
      const g = this.add.graphics();
      const fallback = this.makeText("", 12, INK_MUTED, { bold: true, originX: 0.5, originY: 0.5 });
      fallback.setVisible(false);
      const container = this.add.container(0, 0, [g, fallback]);
      this.picNodes.push({ container, g, fallback, key: "", size: 96 });
    }

    this.buildKeyboard();
    this.bindInput();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      window.removeEventListener("keydown", this.captureKey, true);
      this.cancelResult();
    });

    this.rebuildBoard();
  }

  update(): void {
    const pressed = {
      hint: this.shell.consumePress(0, "hint"),
      keys: this.shell.consumePress(0, "keys"),
      back: this.shell.consumePress(0, "back"),
      enter: this.shell.consumePress(0, "enter"),
    };
    if (!this.guardInput()) return;
    if (pressed.hint) this.hint();
    if (pressed.keys) this.toggleKeyboard();
    if (pressed.back && this.session.backspace()) this.render();
    if (pressed.enter) this.submitGuess();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["hint", "keys", "back", "enter"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuildBoard();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuildBoard();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.rebuildBoard();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.cheatGoTo(index);
    this.rebuildBoard();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  /* -------------------------------- cheats ------------------------------- */

  revealCheat(): void {
    this.applyCheat("reveal");
  }

  solveCheat(): void {
    this.applyCheat("solve");
  }

  freeLetterCheat(): void {
    this.applyCheat("hint");
  }

  refillTriesCheat(): void {
    this.applyCheat("tries");
  }

  private applyCheat(action: CheatAction): void {
    if (!this.session.cheat(action)) return;
    this.render();
    this.updateHud();
  }

  /* ------------------------------ rendering ------------------------------ */

  private makeText(
    content: string,
    size: PixelTextSize,
    color: number,
    options: { bold?: boolean; originX?: number; originY?: number } = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(0, 0, content, pixelTextStyle(size, hex(color), { bold: options.bold }));
    text.setOrigin(options.originX ?? 0, options.originY ?? 0);
    return text;
  }

  private rebuildBoard(): void {
    const [first, second] = this.session.level.pics;
    const keys = [first, second];
    this.picNodes.forEach((node, index) => {
      node.key = keys[index] ?? "";
    });

    for (const node of this.slotNodes) {
      node.container.destroy();
    }
    this.slotNodes = [];
    for (let index = 0; index < this.session.level.word.length; index += 1) {
      const g = this.add.graphics();
      const text = this.makeText("", 14, INK, { bold: true, originX: 0.5, originY: 0.5 });
      const container = this.add.container(0, 0, [g, text]);
      this.slotNodes.push({ container, g, text, width: 10, height: 10 });
    }

    this.layout();
    this.updateHud();
  }

  private render(): void {
    const session = this.session;
    const card = session.level;

    this.windowMetaText?.setText(`LV ${session.levelIndex}`);
    this.categoryText?.setText(`${card.cat.toUpperCase()} \u00b7 ${session.label}`);

    for (const node of this.picNodes) {
      this.paintPic(node);
    }

    const mask = maskWord(card.word, session.revealed);
    this.slotNodes.forEach((node, index) => {
      const letter = mask[index] ?? "";
      node.text.setText(letter);
      node.text.setColor(hex(letter !== "" ? INK : INK_MUTED));
      this.paintSlot(node, letter !== "");
    });

    this.paintTries();

    const playing = session.phase === "play";
    this.inputText?.setText(session.typed || (playing ? "type your answer" : ""));
    this.inputText?.setColor(hex(session.typed ? INK : INK_MUTED));
    this.inputText?.setFontSize(session.typed.length > 18 ? 14 : 16);

    const feedback = session.feedback;
    this.feedbackText?.setText(feedback ? feedback.text : "");
    this.feedbackText?.setColor(
      hex(feedback?.tone === "good" ? SUCCESS : feedback?.tone === "bad" ? DANGER : INK_MUTED),
    );
    this.paintFeedbackMark(feedback?.tone ?? "info");

    for (const node of this.keyNodes) {
      this.paintKey(node);
    }
  }

  private paintPic(node: PicNode): void {
    const size = node.size;
    const g = node.g;
    g.clear();
    if (size <= 8) return;
    const half = Math.floor(size / 2);
    hardShadow(g, -half, -half, size, size, 4, INK);
    wellRect(g, -half, -half, size, size, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const rows = PIXEL_PICTOGRAMS[node.key];
    if (rows) {
      node.fallback.setVisible(false);
      stampSprite(g, rows, PIC_PALETTE, 0, 0, pictogramScale(rows, size));
      return;
    }

    /* Unmapped token: show its name as a pixel label instead of a stamp. */
    node.fallback.setText(node.key.toUpperCase());
    node.fallback.setVisible(true);
  }

  private paintSlot(node: SlotNode, shown: boolean): void {
    const g = node.g;
    const w = node.width;
    const h = node.height;
    g.clear();
    if (w <= 4 || h <= 4) return;
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    if (shown) {
      bevelRect(g, x, y, w, h, { fill: ACCENT, light: CHROME_LIGHT, dark: VGA.olive, thickness: 2 });
    } else {
      wellRect(g, x, y, w, h, PAPER, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
    }
  }

  private paintTries(): void {
    const g = this.triesG;
    if (!g) return;
    g.clear();
    const rect = this.triesRect;
    if (rect.width <= 8 || rect.height <= 8) return;
    const pip = 14;
    const gap = 4;
    const originX = rect.x + 56;
    const originY = rect.y + Math.floor((rect.height - pip) / 2);
    for (let index = 0; index < TRIES; index += 1) {
      const x = originX + index * (pip + gap);
      const remaining = index < this.session.tries;
      pixelRect(g, x, originY, pip, pip, CHROME_DARK);
      pixelRect(g, x + 2, originY + 2, pip - 4, pip - 4, remaining ? ACCENT : MIX.silverLight);
    }
  }

  private paintFeedbackMark(tone: FeedbackTone): void {
    const g = this.feedbackG;
    if (!g) return;
    g.clear();
    const rect = this.feedbackRect;
    if (rect.width <= 8 || rect.height <= 8) return;
    const size = 18;
    const x = rect.x + 6;
    const y = rect.y + Math.floor((rect.height - size) / 2);
    const cx = x + Math.floor(size / 2);
    const cy = rect.y + Math.floor(rect.height / 2);
    const face = tone === "good" ? SUCCESS : tone === "bad" ? DANGER : TITLE;
    pixelRect(g, x, y, size, size, face);
    if (tone === "good") {
      drawCheck(g, cx, cy, VGA.white);
    } else if (tone === "bad") {
      drawCross(g, cx, cy, VGA.white);
    } else {
      pixelRect(g, cx - 1, cy - 2, 2, 7, VGA.white);
      pixelRect(g, cx - 1, cy - 6, 2, 2, VGA.white);
    }
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const padBand = Math.min(140, Math.max(72, Math.floor(height * 0.16)));
    const margin = width < 480 ? 8 : 16;
    const availW = Math.max(240, width - margin * 2);
    const availH = Math.max(240, height - padBand - margin * 2);
    const winW = Math.min(availW, 760);
    const winH = Math.min(availH, 640);
    const winX = Math.floor((width - winW) / 2);
    const winY = Math.max(margin, Math.floor((height - padBand - winH) / 2));
    this.winRect = { x: winX, y: winY, width: winW, height: winH };
    this.desktop?.setSize(width, height);
    this.innerWidth = Math.max(120, winW - 18);

    const innerX = winX + 9;
    const innerY = winY + TITLE_H + 9;
    const innerW = this.innerWidth;
    const innerH = Math.max(160, winH - TITLE_H - 18);
    const gap = innerH >= 460 ? 8 : innerH >= 360 ? 6 : 4;
    const keyGap = 4;

    const catH = 16;
    const slotsH = innerH >= 500 ? 44 : innerH >= 380 ? 40 : 32;
    const triesH = 22;
    const inputH = 44;
    const feedbackH = innerW < 480 ? 36 : 32;

    let keyH = 0;
    let keyboardPlateH = 0;
    if (this.keyboardVisible) {
      const fixedNoKb = catH + slotsH + triesH + inputH + feedbackH + gap * 6;
      const forKeys = innerH - fixedNoKb - 12 - 76;
      keyH = clampInt(Math.floor((forKeys - keyGap * 2) / 3), 32, 48);
      keyboardPlateH = keyH * 3 + keyGap * 2 + 12;
    }

    const fixed = catH + slotsH + triesH + inputH + feedbackH + gap * 6 + keyboardPlateH;
    const plusW = 28;
    const picGap = 8;
    const widthPic = Math.floor((innerW - 12 - plusW - picGap * 2) / 2);
    const picSize = clampInt(Math.min(innerH - fixed, widthPic), 48, 148);
    const picPlateH = picSize + 12;
    const totalH = fixed + picPlateH;
    let y = innerY + Math.max(0, Math.floor((innerH - totalH) / 2));

    this.windowTitleText?.setPosition(winX + 26, winY + 5);
    this.windowMetaText?.setPosition(winX + winW - 9, winY + 5);

    this.categoryText?.setPosition(innerX + Math.floor(innerW / 2), y);
    this.categoryText?.setFontSize(innerW >= 560 ? 14 : 12);
    y += catH + gap;

    const picRowW = picSize * 2 + plusW + picGap * 2;
    const picLeft = innerX + Math.floor((innerW - picRowW) / 2);
    this.picPlateRect = {
      x: innerX + Math.floor((innerW - (picRowW + 12)) / 2),
      y,
      width: picRowW + 12,
      height: picPlateH,
    };
    this.picRowY = y + 6;
    this.plusCx = picLeft + picSize + picGap + Math.floor(plusW / 2);
    this.plusCy = this.picRowY + Math.floor(picSize / 2);
    this.picNodes.forEach((node, index) => {
      const cx =
        index === 0
          ? picLeft + Math.floor(picSize / 2)
          : picLeft + picSize + picGap + plusW + picGap + Math.floor(picSize / 2);
      node.container.setPosition(cx, this.picRowY + Math.floor(picSize / 2));
      node.size = picSize;
      node.fallback.setFontSize(node.key.length <= 6 && picSize >= 96 ? 14 : 12);
    });
    y += picPlateH + gap;

    const slotGap = 4;
    const slotCount = Math.max(1, this.slotNodes.length);
    const slotW = Math.max(
      12,
      Math.min(40, Math.floor((innerW - (slotCount - 1) * slotGap) / slotCount)),
    );
    const maskW = slotCount * slotW + (slotCount - 1) * slotGap;
    let slotX = innerX + Math.floor((innerW - maskW) / 2);
    const slotFont: PixelTextSize = slotW >= 32 ? 16 : slotW >= 24 ? 14 : 12;
    for (const node of this.slotNodes) {
      node.width = slotW;
      node.height = slotsH;
      node.container.setPosition(slotX + Math.floor(slotW / 2), y + Math.floor(slotsH / 2));
      node.text.setFontSize(slotFont);
      slotX += slotW + slotGap;
    }
    y += slotsH + gap;

    const pip = 14;
    const triesPlateW = 8 + 44 + 8 + TRIES * pip + (TRIES - 1) * 4 + 8;
    this.triesRect = {
      x: innerX + Math.floor((innerW - triesPlateW) / 2),
      y,
      width: Math.min(triesPlateW, innerW),
      height: triesH,
    };
    this.triesLabel?.setPosition(this.triesRect.x + 8, y + Math.floor(triesH / 2));
    y += triesH + gap;

    this.inputRect = { x: innerX, y, width: innerW, height: inputH };
    this.inputLabel?.setPosition(innerX + 8, y + Math.floor(inputH / 2));
    this.inputText?.setPosition(innerX + 52, y + Math.floor(inputH / 2));
    y += inputH + gap;

    this.feedbackRect = { x: innerX, y, width: innerW, height: feedbackH };
    this.feedbackText?.setPosition(innerX + 32, y + Math.floor(feedbackH / 2));
    this.feedbackText?.setWordWrapWidth(Math.max(80, innerW - 40));
    y += feedbackH + gap;

    if (this.keyboardVisible) {
      this.keyboardPlateRect = { x: innerX, y, width: innerW, height: keyboardPlateH };
      this.layoutKeyboard(innerX, y + 6, innerW, keyH, keyGap);
      y += keyboardPlateH;
    } else {
      this.keyboardPlateRect = { x: innerX, y, width: innerW, height: 0 };
    }

    this.drawStatic();
    this.render();
  }

  private layoutKeyboard(leftX: number, topY: number, availW: number, keyH: number, keyGapX: number): void {
    const keyUnit = Math.min(48, Math.floor((availW - keyGapX * 9) / 10));
    let y = topY;
    for (const row of KEY_ROWS) {
      const widths = row.map((key) => (key === "back" || key === "enter" ? Math.floor(keyUnit * 1.5) : keyUnit));
      const total = widths.reduce((sum, value) => sum + value, 0) + keyGapX * (row.length - 1);
      let keyX = leftX + Math.floor((availW - total) / 2);
      row.forEach((key, index) => {
        const node = this.keyNodes.find((entry) => entry.key === key);
        const keyWidth = widths[index] ?? keyUnit;
        if (node) {
          node.width = keyWidth;
          node.height = keyH;
          node.container.setPosition(keyX + Math.floor(keyWidth / 2), y + Math.floor(keyH / 2));
          node.zone.setSize(keyWidth, keyH);
          const hitArea = node.zone.input?.hitArea;
          if (hitArea instanceof Phaser.Geom.Rectangle) hitArea.setSize(keyWidth, keyH);
          this.paintKey(node);
        }
        keyX += keyWidth + keyGapX;
      });
      y += keyH + keyGapX;
    }
  }

  private drawStatic(): void {
    const g = this.staticG;
    const win = this.winRect;
    if (!g || win.width <= 8 || win.height <= 8) return;
    g.clear();

    const width = this.scale.width;
    pixelEllipseOutline(g, 22, 22, 10, 10, FIELD_DEEP, 2);
    pixelEllipseOutline(g, Math.max(0, width - 22), 22, 10, 10, FIELD_DEEP, 2);

    hardShadow(g, win.x, win.y, win.width, win.height, 3, INK);
    bevelRect(g, win.x, win.y, win.width, win.height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const titleX = win.x + 3;
    const titleY = win.y + 3;
    const titleW = win.width - 6;
    pixelRect(g, titleX, titleY, titleW, TITLE_H, TITLE);
    pixelRect(g, titleX, titleY + TITLE_H, titleW, 2, INK);
    const iconCx = titleX + 12;
    const iconCy = titleY + Math.floor(TITLE_H / 2);
    pixelEllipse(g, iconCx, iconCy, 5, 5, ACCENT);
    pixelLine(g, iconCx, iconCy - 10, iconCx, iconCy - 7, TITLE_INK, 2);
    pixelLine(g, iconCx, iconCy + 7, iconCx, iconCy + 10, TITLE_INK, 2);
    pixelLine(g, iconCx - 10, iconCy, iconCx - 7, iconCy, TITLE_INK, 2);
    pixelLine(g, iconCx + 7, iconCy, iconCx + 10, iconCy, TITLE_INK, 2);

    const plate = this.picPlateRect;
    if (plate.width > 16 && plate.height > 16) {
      bevelRect(g, plate.x, plate.y, plate.width, plate.height, {
        fill: FIELD,
        light: VGA.magenta,
        dark: FIELD_DEEP,
        thickness: 2,
      });
      ditherPolygon(
        g,
        [
          [plate.x + 4, plate.y + plate.height - 4],
          [plate.x + 36, plate.y + plate.height - 4],
          [plate.x + 4, plate.y + plate.height - 36],
        ],
        FIELD_DEEP,
        { rowStep: 4, period: 8, duty: 4 },
      );
      fillPolygon(
        g,
        [
          [plate.x + 6, plate.y + 6],
          [plate.x + 20, plate.y + 6],
          [plate.x + 6, plate.y + 20],
        ],
        ACCENT,
      );
      fillPolygon(
        g,
        [
          [plate.x + plate.width - 6, plate.y + plate.height - 6],
          [plate.x + plate.width - 20, plate.y + plate.height - 6],
          [plate.x + plate.width - 6, plate.y + plate.height - 20],
        ],
        ACCENT,
      );
    }

    if (this.plusCy > 0) {
      pixelRect(g, this.plusCx - 2, this.plusCy - 10, 4, 20, ACCENT);
      pixelRect(g, this.plusCx - 10, this.plusCy - 2, 20, 4, ACCENT);
    }

    const kb = this.keyboardPlateRect;
    if (kb.width > 16 && kb.height > 16 && this.keyboardVisible) {
      ditherFill(g, kb.x, kb.y, kb.width, kb.height, MIX.silverLight, CHROME, DITHER.check25, 2);
      bevelRect(g, kb.x, kb.y, kb.width, kb.height, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    wellRect(g, this.triesRect.x, this.triesRect.y, this.triesRect.width, this.triesRect.height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, this.inputRect.x, this.inputRect.y, this.inputRect.width, this.inputRect.height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(
      g,
      this.feedbackRect.x,
      this.feedbackRect.y,
      this.feedbackRect.width,
      this.feedbackRect.height,
      PAPER,
      { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 },
    );
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : String(session.levelIndex),
    );
    this.shell.setChip("cleared", String(session.cleared));
    this.shell.setChip("tries", String(session.tries));
    this.shell.setChip("hints", String(session.hints));
    this.shell.setChip("best", session.bestLabel);
  }

  private handleWin(result: WinResult): void {
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(600, () => {
      this.resultTimer = null;
      if (this.session.levelIndex !== result.level) return;
      const milestone = result.level === CAMPAIGN_LEVELS;
      const endless = result.level > CAMPAIGN_LEVELS;
      const title = milestone
        ? "Campaign complete!"
        : endless
          ? "Endless level cleared!"
          : "Level cleared!";
      const parts = [`Level ${levelLabel(result.level)} cleared`, `total cleared ${result.cleared}`];
      if (result.cheated) parts.push("cheat used - progress not saved");
      this.shell.showDialog("result", {
        title,
        body: `${parts.join(" \u00b7 ")}. ${this.session.level.explanation}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: milestone ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  private handleLose(result: LoseResult): void {
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(600, () => {
      this.resultTimer = null;
      this.shell.showDialog("result", {
        title: "Level failed",
        body: `Answer: ${result.answer}. Try again when ready. ${this.session.level.explanation}`,
        actions: [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  /* -------------------------------- input -------------------------------- */

  private buildKeyboard(): void {
    for (const row of KEY_ROWS) {
      for (const key of row) {
        const g = this.add.graphics();
        const label = this.makeText(
          key === "back" ? "Del" : key === "enter" ? "Go" : key.toUpperCase(),
          key === "back" || key === "enter" ? 12 : 14,
          INK,
          { bold: true, originX: 0.5, originY: 0.5 },
        );
        const zone = this.add.zone(0, 0, 10, 10).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.pressKey(key));
        zone.on("pointerover", () => this.hoverKey(key, true));
        zone.on("pointerout", () => this.hoverKey(key, false));
        const container = this.add.container(0, 0, [g, label, zone]);
        this.keyNodes.push({ container, g, label, zone, key, width: 10, height: 10 });
      }
    }
  }

  private paintKey(node: KeyNode): void {
    const g = node.g;
    const w = node.width;
    const h = node.height;
    if (w <= 4 || h <= 4) return;
    const playing = this.session.phase === "play";
    const hovered = playing && this.hoveredKey === node.key;
    let face: number = CHROME;
    let light: number = CHROME_LIGHT;
    let dark: number = CHROME_DARK;
    let labelColor: number = INK;
    if (!playing) {
      face = MIX.silverLight;
      light = VGA.white;
      dark = VGA.silver;
      labelColor = INK_MUTED;
    } else if (node.key === "enter") {
      face = TITLE;
      light = VGA.cyan;
      dark = INK;
      labelColor = TITLE_INK;
    } else if (hovered) {
      face = VGA.white;
      light = CHROME_LIGHT;
      dark = INK_MUTED;
    }

    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    g.clear();
    bevelRect(g, x, y, w, h, { fill: face, light, dark, thickness: 2 });
    if (hovered && node.key !== "enter") {
      pixelRect(g, x + 4, y + h - 6, w - 8, 2, ACCENT);
    }
    node.label.setColor(hex(labelColor));
    const input = node.zone.input;
    if (input) input.enabled = playing;
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    window.addEventListener("keydown", this.captureKey, true);
  }

  /**
   * The shared shell maps KeyP to pause. While the answer is being typed, P is
   * just a letter, so this capture-phase listener consumes it first.
   */
  private readonly captureKey = (event: KeyboardEvent): void => {
    if (event.code !== "KeyP" || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (!this.guardInput()) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (this.session.typeChar("p")) this.render();
  };

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (target instanceof HTMLElement && target.closest("button") && (event.key === "Enter" || event.key === " ")) {
      return;
    }

    if (event.key === "Enter") {
      if (this.handleDialogEnter()) {
        event.preventDefault();
        return;
      }
      if (this.guardInput()) {
        event.preventDefault();
        this.submitGuess();
      }
      return;
    }
    if (!this.guardInput()) return;

    if (event.key === "?") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      if (this.session.backspace()) this.render();
      return;
    }
    if (event.key.length === 1 && /[a-z0-9 ]/i.test(event.key)) {
      event.preventDefault();
      if (this.session.typeChar(event.key)) this.render();
    }
  }

  private handleDialogEnter(): boolean {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return true;
    }
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return true;
    }
    if (!this.shell.isDialogOpen("result")) return false;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest("[data-shell-dialogs]")) return false;
    if (this.session.overKind === "failed") this.restartLevel();
    else this.nextLevel();
    return true;
  }

  private pressKey(key: string): void {
    if (!this.guardInput()) return;
    if (key === "enter") {
      this.submitGuess();
      return;
    }
    if (key === "back") {
      if (this.session.backspace()) this.render();
      return;
    }
    if (this.session.typeChar(key)) this.render();
  }

  private hoverKey(key: string, over: boolean): void {
    this.hoveredKey = over ? key : this.hoveredKey === key ? null : this.hoveredKey;
    const node = this.keyNodes.find((entry) => entry.key === key);
    if (node) this.paintKey(node);
  }

  private submitGuess(): void {
    if (!this.guardInput()) return;
    if (this.session.guess() === "ignored") return;
    this.render();
    this.updateHud();
  }

  private hint(): void {
    if (!this.guardInput()) return;
    if (!this.session.hint()) return;
    this.render();
    this.updateHud();
  }

  private toggleKeyboard(): void {
    this.keyboardVisible = !this.keyboardVisible;
    for (const node of this.keyNodes) node.container.setVisible(this.keyboardVisible);
    this.layout();
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen() && this.session.phase === "play";
  }
}
