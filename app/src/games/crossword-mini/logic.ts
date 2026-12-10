/*
 * Pure crossword-mini rules, dictionary and 5x5 builder, ported from
 * Gaming/crossword-mini.js. No Phaser, no DOM: reused by the scene, the
 * campaign validator and the unit tests.
 */

export const GRID_SIZE = 5;
export const CELL_COUNT = GRID_SIZE * GRID_SIZE;

export type Direction = "across" | "down";
/** A letter, or null for a black square. */
export type Cell = string | null;

export interface CrosswordSlot {
  n: number;
  dir: Direction;
  cells: number[];
  len: number;
  word: string;
  clue: string;
}

export interface CrosswordPuzzle {
  solution: Cell[];
  numbers: number[];
  across: CrosswordSlot[];
  down: CrosswordSlot[];
  /** Number of white (letter) cells. */
  total: number;
}

/*
 * The legacy clue dictionary, ported verbatim: WORD=Clue entries joined by "|".
 * 3-5 letter answers keep every mini grid clued.
 */
const DICT = [
  "HEART=Organ that pumps blood|EMBER=Glowing remnant of a fire|ABUSE=Misuse or mistreat|RESIN=Sticky substance from pines|TREND=General direction of change",
  "APPLE=Fruit that fell on Newton|BRAVE=Showing courage|CRANE=Long-necked wading bird|DREAM=Images during sleep|EAGLE=Majestic bird of prey",
  "FLAME=Tongue of fire|GRAPE=Wine-making fruit|HOUSE=Place to live|IMAGE=Picture or likeness|JOKER=Comic card in a deck",
  "KOALA=Eucalyptus-loving marsupial|LEMON=Sour yellow citrus|MUSIC=Organized sound|NIGHT=Time after sunset|OCEAN=Vast salt water body",
  "PIANO=Keyboard instrument|QUEEN=Female monarch|RIVER=Flowing watercourse|STONE=Small rock|TIGER=Striped big cat",
  "UNITY=State of being one|VOICE=Sound from the throat|WATER=H2O|YOUTH=Early years of life|ZEBRA=Striped African equine",
  "BREAD=Bakery staple|CHAIR=Seat with a back|DANCE=Move to music|EARTH=Our planet|FRUIT=Apple or orange, e.g.",
  "GLASS=Window material|HONEY=Bees' sweet product|IVORY=Tusk material|JUICE=Squeezed fruit drink|LIGHT=What lamps give",
  "MONEY=Cash and coins|NORTH=Direction to the pole|OLIVE=Martini garnish|PEARL=Gem from an oyster|QUIET=Making little noise",
  "ROBOT=Automated machine|SMILE=Happy expression|TRAIN=Railway vehicle|UNDER=Below|VIDEO=Moving pictures",
  "WHEEL=Round thing that rolls|CLOUD=Sky cotton|STORM=Violent weather|BEACH=Sandy shore|PLANT=Leafy organism",
  "SMELL=Odor|TASTE=Flavor sense|TOUCH=Sense of the fingers|SOUND=What ears detect|SPACE=The final frontier",
  "SUGAR=Sweet crystal|SPICE=Cumin or paprika|BRAIN=Thinking organ|BLOOD=Red bodily fluid|CHESS=Game of kings",
  "CLOCK=Time keeper|COAST=Where land meets sea|CORAL=Reef builder|CROWN=Royal headwear|DIARY=Private daily journal",
  "EIGHT=Number after seven|ELBOW=Arm joint|FAIRY=Tiny winged being|FEAST=Grand meal|FENCE=Boundary barrier",
  "FEVER=High body temperature|FIELD=Open country|FLOUR=Bread-making powder|GHOST=Spooky spirit|GIANT=Huge being",
  "GLOVE=Hand covering|GRASS=Lawn covering|GREEN=Color of leaves|GUEST=Visitor|HABIT=Routine behavior",
  "HASTE=Hurried speed|HORSE=Stable animal|HOTEL=Inn for travelers|IDEAL=Perfect|INDEX=Book's lookup list",
  "JELLY=Fruit spread|KNIFE=Cutting tool|LATER=After now|LASER=Focused light beam|LAUGH=Chuckling sound",
  "LAYER=One of many levels|LEARN=Acquire knowledge|LUNCH=Midday meal|MAGIC=Sorcery|MAPLE=Syrup-making tree",
  "MEDAL=Winner's award|METAL=Iron or copper|METER=Unit of length|MONTH=January or June|MOUSE=Small rodent or clicker",
  "MOUTH=Speaking opening|NURSE=Hospital caregiver|ONION=Tear-jerking vegetable|OPERA=Sung drama|ORBIT=Path around a planet",
  "OTTER=Playful river mammal|PAINT=Wall color coat|PANDA=Bamboo-eating bear|PAPER=Writing sheet|PARTY=Celebration",
  "PEACH=Fuzzy fruit|PENNY=One-cent coin|PHOTO=Camera output|PILOT=Plane driver|PIZZA=Cheesy pie",
  "PLATE=Dinner dish|POINT=Sharp tip|POWER=Strength or authority|PRICE=Cost|PRIDE=Lion group",
  "PRIZE=Contest reward|PROOF=Evidence|PROUD=Pleased with oneself|QUILT=Patchwork bed cover|RADIO=Broadcast receiver",
  "RANCH=Cattle farm|REPLY=Answer|ROBIN=Red-breasted bird|ROUND=Circular|ROYAL=Like a king",
  "RULER=Measuring stick|SALAD=Leafy dish|SAUCE=Gravy or dressing|SCARF=Neck warmer|SCENE=Part of a play",
  "SENSE=Sight or hearing|SHARK=Feared ocean fish|SHEEP=Woolly animal|SHEET=Bed linen|SHINE=Glow brightly",
  "SHIRT=Buttoned top|SHORE=Water's edge|SIGHT=Vision|SKILL=Ability|SLEEP=Nightly rest",
  "SLICE=Cut piece|SLOPE=Incline|SMART=Clever|SMOKE=Fire's gray plume|SNAKE=Legless reptile",
  "SOLAR=Of the sun|SOUTH=Opposite of north|SPARK=Tiny fire bit|SPEAK=Talk|SPEED=Rate of motion",
  "SPOON=Soup utensil|SPORT=Tennis or soccer|STAGE=Theater platform|STAIR=One step|STAMP=Postage sticker",
  "STEAM=Boiling vapor|STEEL=Strong iron alloy|STICK=Twig|STORY=Tale|STOVE=Kitchen cooker",
  "STRAW=Drinking tube|SWEET=Sugary|TABLE=Dining surface|TEACH=Instruct|TEMPO=Musical pace",
  "THICK=Not thin|THUMB=Thick short finger|TIMER=Countdown device|TOAST=Browned bread|TODAY=This day",
  "TOOTH=Chomper|TORCH=Portable flame|TOWEL=Drying cloth|TOWER=Tall structure|TRACK=Running path",
  "TRAIL=Hiking path|TREAT=Special indulgence|TRICK=Clever deception|TRUST=Faith in someone|TRUTH=What facts tell",
  "TULIP=Dutch bulb flower|UNCLE=Parent's brother|UPPER=Higher|URBAN=Of the city|VALUE=Worth",
  "VENUE=Event location|VIRUS=Microscopic invader|VISIT=Go see|VIVID=Bright and clear|WAGON=Four-wheeled cart",
  "WASTE=Squander|WATCH=Wrist timepiece|WEAVE=Interlace threads|WHALE=Huge ocean mammal|WHEAT=Grain for flour",
  "WHITE=Snow's color|WHOLE=Complete|WINDY=Blustery|WITCH=Broom rider|WOMAN=Adult female",
  "WORLD=The globe|WORRY=Feel anxious|WORTH=Value|WRITE=Put words on paper|YACHT=Luxury boat",
  "YEAST=Bread riser|YIELD=Produce or give way|STAR=Night sky twinkle|MOON=Earth's satellite|LAMP=Desk light",
  "TREE=Tall trunked plant|FROG=Pond hopper|BIRD=Feathered animal|FISH=Gilled swimmer|LION=Jungle king",
  "BEAR=Honey-loving mammal|WOLF=Pack hunter|CAVE=Rock hollow|SAND=Beach grains|WAVE=Ocean roller",
  "WIND=Moving air|RAIN=Cloud shower|SNOW=Winter flakes|FIRE=Blaze|GOLD=Precious yellow metal",
  "SALT=Sea seasoning|MILK=Dairy drink|CAKE=Birthday dessert|SOUP=Brothy dish|RICE=Sushi grain",
  "CORN=Yellow cob|PLUM=Purple fruit|PEAR=Bell-shaped fruit|LIME=Green citrus|MINT=Cool herb",
  "ROSE=Love's flower|LEAF=Tree blade|SEED=Plant starter|BOAT=Small vessel|SHIP=Large vessel",
  "ROAD=Route for cars|PATH=Narrow way|DOOR=Room entrance|ROOF=House top|WALL=Room divider",
  "ROOM=House space|DESK=Work table|BOOK=Bound pages|PAGE=Book sheet|WORD=Language unit",
  "SONG=Musical piece|DRUM=Beat keeper|BELL=Ringer|RING=Finger jewelry|KING=Male monarch",
  "CARD=Ace or queen|GAME=Chess or tag|BALL=Round plaything|GOAL=Score target|TEAM=Squad",
  "RACE=Speed contest|SWIM=Move through water|JUMP=Leap|NEST=Bird home|COAT=Outer garment",
  "SHOE=Footwear|SOCK=Foot warmer|BELT=Waist band|LOCK=Key's partner|TENT=Camper's shelter",
  "KITE=Wind flyer|DOLL=Toy figure|GIFT=Present|FLAG=Banner|KNOT=Tied tangle",
  "LACE=Shoe tie|MAIL=Letters and parcels|MARK=Spot or grade|MASK=Face cover|MAZE=Path puzzle",
  "MEAL=Breakfast or dinner|MEAT=Butcher's product|MIND=Thinking faculty|MINE=Ore source|MIST=Light fog",
  "NAIL=Hammer target|NAME=What you're called|NAVY=Deep blue fleet|NECK=Head connector|NEWS=Daily reports",
  "NOSE=Smelling organ|NOTE=Short message|OVEN=Baking chamber|PACK=Bundle|PARK=Green city space",
  "PART=Piece|PINE=Needle tree|PLAN=Scheme|PLAY=Stage show|PLOT=Story line",
  "POEM=Verse|POET=Verse writer|POOL=Swimming spot|PORT=Harbor|POST=Mail or pole",
  "PUMP=Air filler|QUIZ=Short test|RAFT=Floating platform|RAIL=Track bar|READ=Go through a book",
  "REST=Relax|ROCK=Stone or music genre|ROLL=Bread bun|ROPE=Thick cord|RUDE=Impolite",
  "RULE=Regulation|RUSH=Hurry|SAIL=Boat's canvas|SEAL=Ocean mammal or closure|SEAT=Chair",
  "SHED=Garden hut|SILK=Fine fabric|SKIN=Body cover|SOAP=Washing bar|SOFA=Couch",
  "SOIL=Garden earth|SPIN=Whirl|SPOT=Small mark|STEW=Slow-cooked dish|SURF=Ride waves",
  "TALE=Story|TALK=Speak|TAPE=Sticky strip|TASK=Job|TIDE=Sea's rise and fall",
  "TILE=Floor square|TUNE=Melody|VASE=Flower holder|VEST=Sleeveless garment|VOTE=Cast a ballot",
  "WARM=Mildly hot|WASH=Clean with water|WEST=Sunset direction|WING=Flight limb|WIRE=Metal thread",
  "WISH=Hope|WOOD=Tree material|WOOL=Sheep fiber|YARD=Lawn area|ZERO=Nothing numerically",
  "ZONE=Area|CAT=Purring pet|DOG=Barking pet|SUN=Day star|SKY=Blue expanse",
  "SEA=Ocean|ICE=Frozen water|AIR=What we breathe|ARM=Upper limb|EAR=Hearing organ",
  "EYE=Seeing organ|LEG=Walking limb|TOE=Foot digit|LIP=Mouth edge|JAW=Chin bone",
  "HIP=Side joint|RIB=Chest bone|FUR=Animal coat|PAW=Animal foot|ANT=Tiny worker insect",
  "BEE=Honey maker|OWL=Night bird|FOX=Sly canine|PIG=Farm oinker|COW=Milk giver",
  "HEN=Egg layer|EGG=Breakfast oval|OAK=Acorn tree|ELM=Shade tree|IVY=Climbing vine",
  "BUD=Flower-to-be|SAP=Tree fluid|TEA=Hot brewed drink|CUP=Drinking vessel|MUG=Handled cup",
  "POT=Cooking vessel|PAN=Frying dish|JAR=Glass container|BOX=Cardboard container|BAG=Carry sack",
  "HAT=Head cover|CAP=Brimless hat|TIE=Neckwear|KEY=Lock opener|MAP=Route guide",
  "PEN=Writing tool|INK=Pen fluid|ART=Creative work|TOY=Plaything|BAT=Night flyer or club",
  "NET=Mesh catcher|ROW=Line or paddle|SKI=Snow glide|GYM=Workout place|RUN=Sprint",
  "SIT=Take a seat|EAT=Have a meal|SIP=Drink slowly|NAP=Short sleep|BED=Sleep spot",
  "VAN=Minibus|CAR=Road vehicle|BUS=Public ride|CAB=Taxi|JET=Fast plane",
  "HUT=Crude shelter|LOG=Wood chunk|MUD=Wet earth|OIL=Lubricant|ORE=Mined rock",
  "PEA=Green veggie ball|PIE=Baked crust dish|RAT=Long-tailed rodent|RED=Stop-light color|RUG=Floor cover",
  "SAD=Down in the dumps|SHY=Bashful|SIX=Half a dozen|TEN=Two fives|TOP=Highest point",
  "WAX=Candle stuff|WEB=Spider's trap|WIN=Come first|ZOO=Animal park|ACE=Top card",
  "ADD=Sum up|AGE=Years lived|AID=Help|AIM=Point at a target|APE=Great primate",
  "ARC=Curved line|ASH=Fire remains|AXE=Chopping tool|BAD=Not good|BAR=Soap unit",
  "BAY=Coastal inlet|BET=Wager|BOW=Knot or bend|BUY=Purchase|CRY=Weep",
  "CUT=Slice|DAY=24 hours|DIG=Scoop earth|DIM=Not bright|DRY=Not wet",
  "END=Finish|FAN=Cooling device|FAR=Distant|FIT=In shape|FIX=Repair",
  "FLY=Soar|FOG=Thick mist|FUN=Amusement|GAS=Fuel state|GEM=Jewel",
  "GUM=Chewy treat|HAY=Dried grass|HIT=Strike|HOP=Small jump|HOT=Not cold",
  "HUG=Embrace|JAM=Fruit preserve|JOG=Slow run|JOY=Delight|KIT=Tool set",
  "LAP=Sitting shelf|LAW=Legal rule|LID=Cover|LIE=Untruth|LOT=Land parcel",
  "LOW=Not high|MAD=Angry|MAN=Adult male|MAT=Floor pad|MIX=Blend",
  "NOD=Agree with a dip|NUT=Bolt's partner|ODD=Strange|OLD=Aged|ONE=Single",
  "OUT=Not in|OWN=Possess|PAD=Cushion|PAL=Buddy|PAT=Light tap",
  "PAY=Settle a bill|PET=Furry companion|PIN=Fastener|PIT=Fruit center|POP=Soda or burst",
  "PUB=British bar|PUN=Word joke|PUT=Place|RAW=Uncooked|RAY=Light beam",
  "RIM=Edge|RIP=Tear|ROB=Steal|RUB=Massage|SAY=Speak",
  "SEE=View|SET=Group or place|SEW=Stitch|SIN=Wrongdoing|SIR=Formal address",
  "SLY=Sneaky|SOW=Plant seeds|SPY=Secret agent|SUM=Total|TAB=Bill",
  "TAG=Label|TAP=Light knock|TAX=Government levy|TIN=Metal can|TIP=Gratuity",
  "TON=Heavy weight|TOW=Pull along|TRY=Attempt|TUB=Bath|TUG=Yank",
  "TWO=Pair|USE=Employ|VET=Animal doctor|VOW=Promise|WAR=Conflict",
  "WAY=Route|WET=Soaked|WIG=False hair|WIT=Cleverness|YAK=Himalayan ox",
  "YAM=Sweet tuber|YES=Affirmative|ZIP=Fastener sound",
].join("|");

export const WORDS: Record<string, string> = {};
export const BY_LEN: Record<number, string[]> = { 3: [], 4: [], 5: [] };
export const BY_LETTER: Record<string, string[]> = {};

for (const pair of DICT.split("|")) {
  const eq = pair.indexOf("=");
  if (eq < 0) continue;
  const word = pair.slice(0, eq);
  const clue = pair.slice(eq + 1);
  WORDS[word] = clue;
  (BY_LEN[word.length] ??= []).push(word);
  for (const ch of new Set(word)) (BY_LETTER[ch] ??= []).push(word);
}

/** Clue text -> answers, used by the clue solver. */
const CLUE_WORDS = new Map<string, string[]>();
for (const [word, clue] of Object.entries(WORDS)) {
  const list = CLUE_WORDS.get(clue) ?? [];
  list.push(word);
  CLUE_WORDS.set(clue, list);
}

/** Seeded RNG (mulberry32), identical to the legacy endless generator. */
export function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: readonly T[], rng: () => number): T | undefined {
  return items[Math.floor(rng() * items.length)];
}

/**
 * Standard crossword numbering and clue lists for a solved grid, ported from
 * the legacy `buildPuzzle` (runs of two or more cells become slots).
 */
export function buildPuzzle(grid: readonly Cell[]): CrosswordPuzzle {
  const black = (i: number): boolean => (grid[i] ?? null) === null;
  const numbers = new Array<number>(CELL_COUNT).fill(0);
  const across: CrosswordSlot[] = [];
  const down: CrosswordSlot[] = [];
  const mk = (dir: Direction, n: number, cells: number[]): CrosswordSlot => {
    const word = cells.map((i) => grid[i] ?? "").join("");
    return { n, dir, cells, len: cells.length, word, clue: WORDS[word] ?? "?" };
  };

  let num = 0;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const i = r * GRID_SIZE + c;
      if (black(i)) continue;
      const startsAcross = c === 0 || black(i - 1);
      const startsDown = r === 0 || black(i - GRID_SIZE);
      let lenAcross = 0;
      let lenDown = 0;
      if (startsAcross) {
        let cc = c;
        while (cc < GRID_SIZE && !black(r * GRID_SIZE + cc)) {
          lenAcross += 1;
          cc += 1;
        }
      }
      if (startsDown) {
        let rr = r;
        while (rr < GRID_SIZE && !black(rr * GRID_SIZE + c)) {
          lenDown += 1;
          rr += 1;
        }
      }
      if ((startsAcross && lenAcross >= 2) || (startsDown && lenDown >= 2)) {
        num += 1;
        numbers[i] = num;
        if (startsAcross && lenAcross >= 2) {
          const cells: number[] = [];
          for (let x = c; x < c + lenAcross; x += 1) cells.push(r * GRID_SIZE + x);
          across.push(mk("across", num, cells));
        }
        if (startsDown && lenDown >= 2) {
          const cells: number[] = [];
          for (let x = r; x < r + lenDown; x += 1) cells.push(x * GRID_SIZE + c);
          down.push(mk("down", num, cells));
        }
      }
    }
  }

  let total = 0;
  for (const cell of grid) if ((cell ?? null) !== null) total += 1;
  return { solution: [...grid], numbers, across, down, total };
}

/** Legacy 25-character solution string ("." black, letters white) to a puzzle. */
export function puzzleFromSolution(sol: string): CrosswordPuzzle {
  const chars = [...sol];
  while (chars.length < CELL_COUNT) chars.push(".");
  const grid = chars.slice(0, CELL_COUNT).map<Cell>((ch) => (ch === "." ? null : ch));
  return buildPuzzle(grid);
}

/** Inverse of puzzleFromSolution: the 25-character legacy solution string. */
export function solutionToSol(solution: readonly Cell[]): string {
  return solution.map((cell) => cell ?? ".").join("");
}

export interface SlotMaps {
  across: number[];
  down: number[];
}

/** Cell index -> slot index (or -1), for both directions. */
export function slotMaps(puzzle: CrosswordPuzzle): SlotMaps {
  const maps: SlotMaps = {
    across: new Array<number>(CELL_COUNT).fill(-1),
    down: new Array<number>(CELL_COUNT).fill(-1),
  };
  for (const dir of ["across", "down"] as const) {
    puzzle[dir].forEach((slot, index) => {
      for (const cell of slot.cells) maps[dir][cell] = index;
    });
  }
  return maps;
}

/** White cells that are not filled yet. */
export function emptyCells(puzzle: CrosswordPuzzle, filled: readonly string[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < CELL_COUNT; i += 1) {
    if (puzzle.solution[i] !== null && !filled[i]) out.push(i);
  }
  return out;
}

/** True when every white cell holds its solution letter. */
export function isSolved(puzzle: CrosswordPuzzle, filled: readonly string[]): boolean {
  return puzzle.solution.every((cell, i) => cell === null || filled[i] === cell);
}

export interface PlacedWord {
  word: string;
  dir: Direction;
  r: number;
  c: number;
  cells: number[];
}

export interface CrisscrossResult {
  grid: Cell[];
  placed: PlacedWord[];
  whites: number;
}

interface Placement {
  cells: number[];
  crossings: number;
}

/**
 * One criss-cross attempt: dictionary words are interlocked on the 5x5 grid,
 * the rest stays black. Ported from the legacy generator.
 */
export function crisscross(rng: () => number, maxWords: number): CrisscrossResult {
  const grid = new Array<Cell>(CELL_COUNT).fill(null);
  /* Bitmask per cell: 1 = across, 2 = down. */
  const orient = new Array<number>(CELL_COUNT).fill(0);
  const placed: PlacedWord[] = [];
  const used = new Set<string>();

  const canPlace = (word: string, r: number, c: number, horiz: boolean): Placement | null => {
    const len = word.length;
    const dr = horiz ? 0 : 1;
    const dc = horiz ? 1 : 0;
    const endR = r + dr * (len - 1);
    const endC = c + dc * (len - 1);
    if (r < 0 || c < 0 || endR >= GRID_SIZE || endC >= GRID_SIZE) return null;
    const beforeR = r - dr;
    const beforeC = c - dc;
    const afterR = endR + dr;
    const afterC = endC + dc;
    if (beforeR >= 0 && beforeC >= 0 && (grid[beforeR * GRID_SIZE + beforeC] ?? null) !== null) return null;
    if (afterR < GRID_SIZE && afterC < GRID_SIZE && (grid[afterR * GRID_SIZE + afterC] ?? null) !== null) return null;

    const bit = horiz ? 1 : 2;
    const cells: number[] = [];
    let crossings = 0;
    for (let k = 0; k < len; k += 1) {
      const rr = r + dr * k;
      const cc = c + dc * k;
      const i = rr * GRID_SIZE + cc;
      const cur = grid[i] ?? null;
      if (cur === null) {
        if (horiz) {
          if (rr > 0 && (grid[i - GRID_SIZE] ?? null) !== null) return null;
          if (rr < GRID_SIZE - 1 && (grid[i + GRID_SIZE] ?? null) !== null) return null;
        } else {
          if (cc > 0 && (grid[i - 1] ?? null) !== null) return null;
          if (cc < GRID_SIZE - 1 && (grid[i + 1] ?? null) !== null) return null;
        }
      } else {
        if (cur !== word[k]) return null;
        if (((orient[i] ?? 0) & bit) !== 0) return null;
        crossings += 1;
      }
      cells.push(i);
    }
    return { cells, crossings };
  };

  const doPlace = (word: string, r: number, c: number, horiz: boolean, cells: number[]): void => {
    const bit = horiz ? 1 : 2;
    cells.forEach((i, k) => {
      grid[i] = word[k] ?? null;
      orient[i] = (orient[i] ?? 0) | bit;
    });
    placed.push({ word, dir: horiz ? "across" : "down", r, c, cells });
    used.add(word);
  };

  const firstLen = pick([4, 5], rng) ?? 4;
  const first = pick(BY_LEN[firstLen] ?? [], rng);
  if (!first) return { grid, placed, whites: 0 };
  const r0 = pick([1, 2, 3], rng) ?? 2;
  const c0 = Math.floor(rng() * (GRID_SIZE + 1 - first.length));
  const firstFit = canPlace(first, r0, c0, true);
  if (!firstFit) return { grid, placed, whites: 0 };
  doPlace(first, r0, c0, true, firstFit.cells);

  while (placed.length < maxWords) {
    const options: Array<{ w: string; r: number; c: number; horiz: boolean; cells: number[]; score: number }> = [];
    for (const p of placed) {
      const horiz = p.dir === "down";
      for (const i of p.cells) {
        if (orient[i] === 3) continue;
        const ch = grid[i];
        if (!ch) continue;
        const r = Math.floor(i / GRID_SIZE);
        const c = i % GRID_SIZE;
        for (const w of BY_LETTER[ch] ?? []) {
          if (used.has(w)) continue;
          for (let j = 0; j < w.length; j += 1) {
            if (w[j] !== ch) continue;
            const rr = horiz ? r : r - j;
            const cc = horiz ? c - j : c;
            const res = canPlace(w, rr, cc, horiz);
            if (res && res.crossings >= 1) {
              options.push({ w, r: rr, c: cc, horiz, cells: res.cells, score: res.crossings * 2 + w.length });
            }
          }
        }
      }
    }
    if (!options.length) break;
    let best = -1;
    for (const option of options) if (option.score > best) best = option.score;
    const top = options.filter((option) => option.score >= best - 2);
    const chosen = pick(top, rng);
    if (!chosen) break;
    doPlace(chosen.w, chosen.r, chosen.c, chosen.horiz, chosen.cells);
  }

  let whites = 0;
  for (const cell of grid) if (cell !== null) whites += 1;
  return { grid, placed, whites };
}

/* Validated fallback puzzles from the legacy generator, used when the random
   attempts come out too sparse. */
const FALLBACK_SOLS: readonly string[] = [
  "HAY.UU...SGRAPE.U.A..BELT",
  "LEMONE..I.APPLER.I.ANIGHT",
  "..POPW.I.AOCEANO..I.D.ARM",
];

/**
 * Endless generator, ported from the legacy `generatePuzzle`: up to 40
 * criss-cross attempts, keep the densest, fall back to a known puzzle.
 * Deterministic when `rng` is seeded (the legacy wall-clock cut-off is gone).
 */
export function generatePuzzle(rng: () => number): CrosswordPuzzle {
  let best: CrisscrossResult | null = null;
  let bestK = -1;
  let bestW = -1;
  for (let t = 0; t < 40; t += 1) {
    const cand = crisscross(rng, 10);
    const acrossCount = cand.placed.filter((p) => p.dir === "across").length;
    const downCount = cand.placed.length - acrossCount;
    const k = Math.min(cand.placed.length, 9);
    if (k > bestK || (k === bestK && cand.whites > bestW)) {
      bestK = k;
      bestW = cand.whites;
      best = cand;
    }
    if (cand.placed.length >= 7 && cand.whites >= 16 && acrossCount >= 2 && downCount >= 2) break;
  }
  if (best && best.placed.length >= 5 && best.whites >= 13) {
    const acrossCount = best.placed.filter((p) => p.dir === "across").length;
    if (acrossCount >= 2 && best.placed.length - acrossCount >= 2) return buildPuzzle(best.grid);
  }
  const fallback = pick(FALLBACK_SOLS, rng) ?? FALLBACK_SOLS[0] ?? "";
  return puzzleFromSolution(fallback);
}

/* --------------------------------- solver --------------------------------- */

/** Dictionary answers that match a slot's clue and length. */
export function candidatesFor(slot: CrosswordSlot): string[] {
  return (CLUE_WORDS.get(slot.clue) ?? []).filter((word) => word.length === slot.len);
}

/**
 * Solves the puzzle the way a player does: every clue names an answer and
 * crossing cells must agree. Returns up to `limit` completed grids.
 */
export function solveFromClues(puzzle: CrosswordPuzzle, limit = 1): Cell[][] {
  const slots = [...puzzle.across, ...puzzle.down];
  const candidates = slots.map((slot) => candidatesFor(slot));
  const order = slots
    .map((_, index) => index)
    .sort((a, b) => (candidates[a]?.length ?? 0) - (candidates[b]?.length ?? 0));

  const grid: Cell[] = puzzle.solution.map((cell) => (cell === null ? null : ""));
  const solutions: Cell[][] = [];

  const search = (position: number): void => {
    if (solutions.length >= limit) return;
    if (position === order.length) {
      solutions.push(grid.slice());
      return;
    }
    const slotIndex = order[position];
    if (slotIndex === undefined) return;
    const slot = slots[slotIndex];
    if (!slot) return;
    for (const word of candidates[slotIndex] ?? []) {
      let fits = true;
      for (let k = 0; k < slot.cells.length; k += 1) {
        const cell = slot.cells[k];
        if (cell === undefined) continue;
        const current = grid[cell];
        if (current !== "" && current !== null && current !== word[k]) {
          fits = false;
          break;
        }
      }
      if (!fits) continue;

      const previous: Cell[] = [];
      for (let k = 0; k < slot.cells.length; k += 1) {
        const cell = slot.cells[k];
        if (cell === undefined) continue;
        previous.push(grid[cell] ?? null);
        grid[cell] = word[k] ?? "";
      }
      search(position + 1);
      for (let k = slot.cells.length - 1; k >= 0; k -= 1) {
        const cell = slot.cells[k];
        if (cell === undefined) continue;
        grid[cell] = previous.pop() ?? null;
      }
      if (solutions.length >= limit) return;
    }
  };

  search(0);
  return solutions;
}

/** Counts clue-consistent solutions up to `limit` (0 means a contradiction). */
export function countClueSolutions(puzzle: CrosswordPuzzle, limit = 2): number {
  return solveFromClues(puzzle, limit).length;
}

/* ------------------------------- validation ------------------------------- */

export interface CrosswordProblem {
  severity: "error" | "warning";
  code: string;
  message: string;
}

/**
 * Structural checks for one level: a 5x5 grid where every white cell is
 * clued, every slot is a dictionary word of length 2+, and the solution
 * satisfies its own slots.
 */
export function validateCrosswordPuzzle(puzzle: CrosswordPuzzle): CrosswordProblem[] {
  const problems: CrosswordProblem[] = [];
  const { solution } = puzzle;

  if (solution.length !== CELL_COUNT) {
    problems.push({
      severity: "error",
      code: "crossword/size",
      message: `Expected ${CELL_COUNT} cells, got ${solution.length}.`,
    });
    return problems;
  }
  if (solution.some((cell) => cell !== null && !/^[A-Z]$/.test(cell))) {
    problems.push({
      severity: "error",
      code: "crossword/cells",
      message: "Cells must be A-Z letters or black squares.",
    });
  }

  let whites = 0;
  for (const cell of solution) if (cell !== null) whites += 1;
  if (whites === 0) {
    problems.push({ severity: "error", code: "crossword/empty", message: "The grid has no white cells." });
    return problems;
  }
  if (puzzle.total !== whites) {
    problems.push({
      severity: "error",
      code: "crossword/total",
      message: `Puzzle total ${puzzle.total} does not match ${whites} white cells.`,
    });
  }

  const covered = new Array<boolean>(CELL_COUNT).fill(false);
  for (const dir of ["across", "down"] as const) {
    for (const slot of puzzle[dir]) {
      if (slot.len < 2) {
        problems.push({
          severity: "error",
          code: "crossword/slot-length",
          message: `${dir} ${slot.n} is shorter than two cells.`,
        });
      }
      const expected = slot.cells.map((i) => solution[i] ?? "").join("");
      if (expected !== slot.word) {
        problems.push({
          severity: "error",
          code: "crossword/slot-word",
          message: `${dir} ${slot.n} reads "${expected}" but is "${slot.word}".`,
        });
      }
      if (!WORDS[slot.word]) {
        problems.push({
          severity: "error",
          code: "crossword/unknown-word",
          message: `${dir} ${slot.n} "${slot.word}" is not in the dictionary.`,
        });
      }
      for (const cell of slot.cells) covered[cell] = true;
    }
  }

  for (let i = 0; i < CELL_COUNT; i += 1) {
    if (solution[i] !== null && !covered[i]) {
      problems.push({
        severity: "error",
        code: "crossword/unclued",
        message: `White cell ${i} belongs to no clue.`,
      });
    }
  }

  const solved = solveFromClues(puzzle, 1)[0];
  if (!solved || solved.some((cell, i) => cell !== solution[i])) {
    problems.push({
      severity: "error",
      code: "crossword/unsolvable",
      message: "The clue set does not reconstruct the intended grid.",
    });
  }
  return problems;
}
