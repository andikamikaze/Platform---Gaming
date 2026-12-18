/*
 * Pixel art for Airplane Combat, shared by the Phaser arena and the hangar /
 * enemy-fleet previews. Every sprite is a character grid stamped at integer
 * scale, in the same VGA-derived language as the OS chrome: hard edges, a
 * three-tone body, a white canopy and a black ink line for readability
 * against the sky.
 *
 * Player craft face right (the direction of travel); every foe faces left.
 * Characters are semantic roles, not fixed colours, so the scene can tint a
 * foe with its fleet colour and flash it white on a hit.
 */
import type { AircraftKey, EnemyKey } from "./logic";

/** Semantic colour slots a sprite character can map to. */
export type ArtRole = "body" | "shade" | "light" | "glass" | "warm" | "hot" | "cool" | "ink";

export interface SpriteArt {
  /** Character grid; "." is transparent, every row is the same width. */
  rows: readonly string[];
  /** Character -> colour role. */
  palette: Record<string, ArtRole>;
}

/** Shared character vocabulary: B body, D shade, L light, C canopy, Y warm, R hot, P cool, K ink. */
export const ART_ROLES: Record<string, ArtRole> = {
  B: "body",
  D: "shade",
  L: "light",
  C: "glass",
  Y: "warm",
  R: "hot",
  P: "cool",
  K: "ink",
};

function sprite(rows: readonly string[]): SpriteArt {
  return { rows, palette: ART_ROLES };
}

/** Resolves a sprite's characters to concrete colours. */
export function resolvePalette(art: SpriteArt, colors: Record<ArtRole, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [ch, role] of Object.entries(art.palette)) out[ch] = colors[role];
  return out;
}

/** Widest row of the sprite, in art pixels. */
export function artWidth(art: SpriteArt): number {
  return Math.max(0, ...art.rows.map((row) => row.length));
}

/** Number of rows, in art pixels. */
export function artHeight(art: SpriteArt): number {
  return art.rows.length;
}

/* ------------------------------ player craft ------------------------------ */

export const PLAYER_ART: Record<AircraftKey, SpriteArt> = {
  /* Needle nose, swept wing: speed over armour. */
  interceptor: sprite([
    "...................",
    "..............LLLL.",
    "............BBBBBB.",
    "..........BBBBBBBB.",
    "....L...BBBBBBBBBB.",
    "KKBBBBBBBBBBBBBCCK.",
    "KBBBBBBBBBBBBBBBBK.",
    ".KDDDDDDDDDDDDDDK..",
    "..KKKKKKKKKKKKKK...",
  ]),
  /* Balanced multi-role hull with a tall tail fin. */
  fighter: sprite([
    "...................",
    "....K.........LL...",
    "....K........BBBB..",
    "....K.....BBBBBBB..",
    "..KKKK..BBBBBBBBB..",
    "KKBBBBBBBBBBBBBCCK.",
    "KBBBBBBBBBBBBBBBBK.",
    ".KDDDDDDDDDDDDDDK..",
    "..KKKKKKKKKKKKKK...",
  ]),
  /* Thick attack hull with a chin cannon. */
  striker: sprite([
    "...................",
    ".............LLL...",
    "...........BBBBBB..",
    "...KK....BBBBBBBB..",
    "..KBBK.BBBBBBBBBB..",
    "KKBBBBBBBBBBBBBCCK.",
    "KBBBBBBBBBBBBBBBBK.",
    ".KDDDDDDDDDDDDDDK..",
    "..KKKKKKKKKKKKKK...",
    "...KKK.............",
  ]),
  /* Rotor mast and tail boom; the rotor blade is drawn by the scene. */
  heli: sprite([
    ".................",
    ".......BBB.......",
    ".....BBBBBBB.....",
    "..BBBBBBBBBCCB...",
    ".BBBBBBBBBBBBBB..",
    "...BBBBBBBBBB....",
    ".....DDDDD.......",
    ".......D.........",
    ".................",
  ]),
  /* Wide flying wing with four engine pods. */
  bomber: sprite([
    ".......................",
    "................LLL....",
    ".............BBBBBBB...",
    "..........BBBBBBBBBB...",
    ".......BBBBBBBBBBBBBB..",
    "....BBBBBBBBBBBBBBBBBB.",
    "KBBBBBBBBBBBBBBBBBBCCB.",
    "KBBBBBBBBBBBBBBBBBBBBBB",
    ".KDDDDDDDDDDDDDDDDDDDK.",
    "...KKKK........KKKKK...",
    ".......................",
  ]),
  /* Small propeller drone: a pusher prop and a sensor eye. */
  uav: sprite([
    "...............",
    "........LLL....",
    ".......BBBBB...",
    "..K...BBBBBBB..",
    "KBBBBBBBBBBCCB.",
    "..K...DDDDDDD..",
    ".......KKK.....",
  ]),
  /* Heavy gunship: broad hull, side turrets, stubby wings. */
  gunship: sprite([
    ".......................",
    "..........LLLL.........",
    "........BBBBBBB........",
    "......BBBBBBBBBBB......",
    "....BBBBBBBBBBBBBBB....",
    "KBBBBBBBBBBBBBBBBBBCCK.",
    "KBBBBBBBBBBBBBBBBBBBBK.",
    ".KDDDDDDDDDDDDDDDDDDK..",
    "...KDDD.......DDDDK....",
    "....KKK.......KKKK.....",
  ]),
  /* SEAD hull with a radome and anti-radiation pods. */
  weasel: sprite([
    "...................",
    ".............LLL...",
    "...........BBBBBB..",
    "....K.....BBBBBBB..",
    "..KKKK..BBBBBBBBB..",
    "KKBBBBBBBBBBBBBCCK.",
    "KBBBBBBBBBBBBBBBBK.",
    ".KDDDDDDDDDDDDDDK..",
    "..KKKKKKKKKKKKKK...",
    "..K..K.....K..K....",
  ]),
  /* Faceted stealth diamond: no right angles on the leading edge. */
  stealth: sprite([
    ".....................",
    ".................L...",
    "...............BBB...",
    "............BBBBBB...",
    ".........BBBBBBBBB...",
    "KKKKKKBBBBBBBBBBCCB..",
    "KBBBBBBBBBBBBBBBBBBK.",
    ".KDDDDDDDDDDDDDDDDK..",
    "..KKKKKKKKKKKKKKKK...",
  ]),
};

/* -------------------------------- foes ---------------------------------- */

export const FOE_ART: Record<EnemyKey, SpriteArt> = {
  /* Fast strafing jet. */
  dart: sprite([
    "...........",
    ".....LL....",
    "....BBBB...",
    "KBBBBBBBCK.",
    "KBBBBBBBBK.",
    ".KDDDDDDK..",
    "..KKKKKK...",
  ]),
  /* Escort helicopter; the rotor blade is drawn by the scene. */
  wing: sprite([
    ".................",
    ".......BBB.......",
    ".....BBBBBBB.....",
    "..BBBBBBBBBCCB...",
    ".BBBBBBBBBBBBBB..",
    "...BBBBBBBBBB....",
    ".....DDDDD.......",
    ".......D.........",
    ".................",
  ]),
  /* Armoured gunship plane. */
  gunship: sprite([
    ".....................",
    ".........LLL.........",
    ".......BBBBBBB.......",
    ".....BBBBBBBBBBB.....",
    "...BBBBBBBBBBBBBBB...",
    "KBBBBBBBBBBBBBBBBCCK.",
    "KBBBBBBBBBBBBBBBBBBK.",
    ".KDDDDDDDDDDDDDDDDK..",
    "...KDDDD.....DDDDK...",
    "....KKKK.....KKKK....",
  ]),
  /* Guided rammer with a glowing eye. */
  drone: sprite([
    ".........",
    "...LL....",
    "..BBBB...",
    ".BBRBBB..",
    "..BBBB...",
    "...BB....",
    ".........",
  ]),
  /* Straight-line missile. */
  seeker: sprite([
    ".............",
    ".....LLL.....",
    "KBBBBBBBBBB..",
    "KBBBBBBBBBBB.",
    ".KDDDDDDDDDK.",
    "..KKKKKKKKK..",
  ]),
  /* Radial-ring saucer. */
  orbiter: sprite([
    ".................",
    "......LLLLL......",
    ".....BBBBBBB.....",
    "..KBBBBBBBBBK....",
    ".BBBBBBBBBBBBBBB.",
    "KDYDYDYDYDYDYDYDK",
    ".KDDDDDDDDDDDDDK.",
    "..KKKKKKKKKKKKK..",
    ".................",
  ]),
  /* Charge-laser attacker; the beam telegraph is drawn by the scene. */
  lancer: sprite([
    "...................",
    "...........LLL.....",
    "........BBBBBBB....",
    "....K.BBBBBBBBBBB..",
    "KBBBBBBBBBBBBBBCCB.",
    "KBBBBBBBBBBBBBBBBB.",
    ".KDDDDDDDDDDDDDDK..",
    "..KKKKKKKKKKKKKK...",
  ]),
  /* Mine layer with a red dispenser pod. */
  miner: sprite([
    "...............",
    ".....LLLL......",
    "....BBBBB......",
    "...BBBBBBB.....",
    "KBBBBBBBBBB....",
    "KBBBBBBBBBBC...",
    ".KDDDDDDDDK....",
    "..KRRRRRK......",
    "...KKKKK.......",
  ]),
  /* Air boss: a wide bat-winged ace. */
  ace: sprite([
    "...........................",
    ".............LLL...........",
    "...........BBBBBBB.........",
    ".........BBBBBBBBBBB.......",
    ".......BBBBBBBBBBBBBBB.....",
    ".....BBBBBBBBBBBBBBBBBBB...",
    "KBBBBBBBBBBBBBBBBBBBBBCCB..",
    "KBBBBBBBBBBBBBBBBBBBBBBBBB.",
    ".KDDDDDDDDDDDDDDDDDDDDDDK..",
    "...KDDDDD.....DDDDDDDDK....",
    ".....KKKK.......KKKKKK.....",
    "...........................",
  ]),
  /* Anti-air cannon: twin barrels angled at the sky. */
  flak: sprite([
    ".................",
    "..........BB.....",
    ".....BB..BB......",
    "....BB..BB.......",
    "...BB..BB........",
    "..BB..BB.........",
    "..BBBBB..........",
    "..BBBBBB.........",
    ".BBBBBBBB........",
    ".BDDDDDDDD.......",
    "..KKKKKKKK.......",
  ]),
  /* Self-propelled howitzer. */
  tank: sprite([
    "...................",
    "...................",
    "..........BB.......",
    "........BBBB.......",
    ".......BBBBB.......",
    "BBBBBBBBBBBB.......",
    ".BBBBBBBBBBBBB.....",
    "..KDDDDDDDDDDK.....",
    "..KBBBBBBBBBBK.....",
    "...KKKKKKKKKK......",
  ]),
  /* Missile launcher with two ready rounds. */
  sam: sprite([
    ".................",
    ".................",
    "...RR............",
    "...RR..RR........",
    "..BBBB.RR........",
    "..BBBBBBB........",
    "..BBBBBBBB.......",
    "..BBBBBBBB.......",
    ".BBBBBBBBBB......",
    ".BDDDDDDDDD......",
    "..KKKKKKKKK......",
  ]),
  /* Naval gun platform. */
  warship: sprite([
    "...........................",
    ".............BB............",
    "............BBBB...........",
    "....BB......BBBB...........",
    "....BB......BBBB...........",
    "BBBBBBBBBBBBBBBBBBBBBB.....",
    "BBBBBBBBBBBBBBBBBBBBBBB....",
    ".BDDDDDDDDDDDDDDDDDDDDDB...",
    "..KBBBBBBBBBBBBBBBBBBBBK...",
    "...KKKKKKKKKKKKKKKKKKKK....",
    "...........................",
  ]),
  /* Close-in rotary cannon. */
  cram: sprite([
    "................",
    "................",
    "BB..............",
    "BBBB............",
    "BBBBBB..........",
    ".BBBBBBB........",
    ".BBBBBBBBB......",
    "..BBBBBBBBB.....",
    "..KDDDDDDDK.....",
    "...KKKKKKK......",
  ]),
  /* Arcing airburst mortar. */
  mortar: sprite([
    "...............",
    "...............",
    "..BB...........",
    "..BBBB.........",
    "..BBBBB........",
    "...BBBBB.......",
    "..BBBBBBB......",
    ".BBBBBBBBBB....",
    "..KKKKKKKK.....",
  ]),
  /* Charged area-pulse coil. */
  tesla: sprite([
    "...............",
    "......YY.......",
    ".....YYYY......",
    "......YY.......",
    ".....BBBB......",
    "....BBBBBB.....",
    ".....BBBB......",
    "....PBBBBP.....",
    ".....BBBB......",
    "....BBBBBB.....",
    "...BBBBBBBB....",
    "..BBBBBBBBBB...",
    "..BDDDDDDDDB...",
    "...KKKKKKKK....",
  ]),
  /* Spawner bunker with a watchful core. */
  core: sprite([
    ".......................",
    ".........KKKKK.........",
    "........KBBBBBK........",
    ".......KBBBBBBBK.......",
    "......KBBBBBBBBBK......",
    ".....KBBBBBBBBBBBK.....",
    "....KBBBBBBBBBBBBBK....",
    "...KBBBBBBBBBBBBBBBK...",
    "..KBBBBBBBBBBBBBBBBBK..",
    "..KBBBBRRRRRRRRRBBBBK..",
    "..KBBBBRYYRRRYYRBBBBK..",
    "..KBBBBRRRRRRRRRBBBBK..",
    "..KDDDDDDDDDDDDDDDDDK..",
    "..KKKKKKKKKKKKKKKKKKK..",
    ".......................",
  ]),
  /* Ground boss fortress. */
  dread: sprite([
    ".................................",
    ".....BB...............BB.........",
    ".....BB...............BB.........",
    "..BBBBBBB...........BBBBBBB......",
    "..BBBBBBB...........BBBBBBB......",
    ".....BB...............BB.........",
    ".................................",
    "...............BB................",
    "..............BBBB...............",
    "....KBBBBBBBBBBBBBBBBBBBBBK......",
    "....KBBBBBBBBBBBBBBBBBBBBBK......",
    "....KBBBBBRRRRRRRRRRRBBBBBK......",
    "....KBBBBBRYYRRRRRYYRBBBBBK......",
    "....KBBBBBRRRRRRRRRRRBBBBBK......",
    "....KDDDDDDDDDDDDDDDDDDDDDK......",
    "....KKKKKKKKKKKKKKKKKKKKKK.......",
  ]),
};

