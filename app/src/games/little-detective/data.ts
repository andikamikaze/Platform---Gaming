/*
 * Legacy Little Detective content, ported verbatim from
 * Gaming/little-detective.js: the suspect pool, the shared scene hotspot
 * slots, the three floor-plan variants, the three case themes and the 100
 * handcrafted campaign case specs.
 *
 * Everything here is plain serialisable data. The case builder in case.ts
 * resolves it deterministically, exactly like the legacy buildCase().
 */

export interface SuspectBase {
  id: string;
  name: string;
  trait: string;
  phrase: string;
  mark: string;
  role: string;
  habit: string;
  item: string;
  look: number;
}

/** Twelve possible suspects; four are cast per case. */
export const POOL: readonly SuspectBase[] = [
  { id: "sam", name: "Sam", trait: "blue beanie", phrase: "the blue beanie", mark: "blue wool fibers", role: "night-shift baker", habit: "hums old radio tunes", item: "a dented flour tin", look: 0 },
  { id: "theo", name: "Theo", trait: "round glasses", phrase: "the round glasses", mark: "lens-cloth lint", role: "puzzle editor", habit: "counts his steps", item: "a pocket notebook", look: 1 },
  { id: "mia", name: "Mia", trait: "red scarf", phrase: "the red scarf", mark: "red scarf threads", role: "drama student", habit: "quotes stage plays", item: "a theatre tote", look: 3 },
  { id: "priya", name: "Priya", trait: "silver anklet", phrase: "the silver anklet", mark: "silver polish residue", role: "chess captain", habit: "taps out rhythms", item: "a chess bag", look: 2 },
  { id: "ben", name: "Ben", trait: "green cap", phrase: "the green cap", mark: "green cap fibers", role: "skate club regular", habit: "spins a coin", item: "a skate backpack", look: 0 },
  { id: "nora", name: "Nora", trait: "left-handed swing", phrase: "the left-handed swing", mark: "left-handed smear marks", role: "softball pitcher", habit: "practices dry swings", item: "a sports duffel", look: 2 },
  { id: "jax", name: "Jax", trait: "football boots", phrase: "the football boots", mark: "studded sole prints", role: "team goalie", habit: "jogs on the spot", item: "a kit bag", look: 0 },
  { id: "ivy", name: "Ivy", trait: "bubblegum", phrase: "the bubblegum habit", mark: "bubblegum wrappers", role: "comic artist", habit: "doodles in margins", item: "a pink pencil case", look: 2 },
  { id: "ava", name: "Ava", trait: "purple gloves", phrase: "the purple gloves", mark: "purple glove prints", role: "plant keeper", habit: "names every plant", item: "a pruning pouch", look: 3 },
  { id: "omar", name: "Omar", trait: "cat allergy", phrase: "the cat allergy", mark: "mint tea droplets", role: "tea critic", habit: "sniffs every cup", item: "a mint tea tin", look: 1 },
  { id: "gigi", name: "Gigi", trait: "glitter nails", phrase: "the glitter nails", mark: "fine nail glitter", role: "party planner", habit: "snaps to the beat", item: "a confetti pouch", look: 2 },
  { id: "ravi", name: "Ravi", trait: "magic tricks", phrase: "the magic tricks", mark: "coarse stage glitter", role: "street magician", habit: "shuffles a deck", item: "a black top hat", look: 1 },
];

/** Hotspot rectangles on the shared 800x440 living-room scene. */
export interface SlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const SLOTS: Readonly<Record<string, SlotRect>> = {
  sofa: { x: 436, y: 248, w: 98, h: 70 },
  table: { x: 464, y: 318, w: 156, h: 74 },
  cat: { x: 534, y: 262, w: 96, h: 58 },
  window: { x: 78, y: 40, w: 164, h: 122 },
  shelf: { x: 304, y: 122, w: 114, h: 174 },
  prints: { x: 676, y: 304, w: 46, h: 54 },
  clock: { x: 576, y: 60, w: 64, h: 64 },
  papers: { x: 360, y: 382, w: 72, h: 26 },
  door: { x: 664, y: 56, w: 112, h: 120 },
  plant: { x: 28, y: 286, w: 56, h: 96 },
  picture: { x: 484, y: 58, w: 88, h: 70 },
  lamp: { x: 238, y: 200, w: 66, h: 100 },
};

export interface MapRoom {
  id: string;
  name: string;
  col: number;
  row: number;
  cw: number;
  ch: number;
  fill: string;
  pattern: string;
  items: string[];
  zone: string;
  mark: string;
  detail: string;
}

/** Three detailed 8x7 floor-plan variants. */
export const MAP_VARIANTS: readonly (readonly MapRoom[])[] = [
  [
    { id: "kitchen", name: "KITCHEN", col: 1, row: 1, cw: 2, ch: 2, fill: "#dbeafe", pattern: "stripe", items: ["door", "table", "safe"], zone: "food preparation area", mark: "flour dust", detail: "Flour dust lies by the door and the cake stand was wiped clean." },
    { id: "pantry", name: "PANTRY", col: 3, row: 1, cw: 2, ch: 2, fill: "#fef3c7", pattern: "dots", items: ["bookshelf", "door"], zone: "dry storage area", mark: "empty spice jar", detail: "An empty spice jar sits on the shelf; nothing was carried out." },
    { id: "dining", name: "DINING", col: 5, row: 1, cw: 2, ch: 2, fill: "#dcfce7", pattern: "stripe", items: ["table", "plant", "rug"], zone: "long table area", mark: "polished glass", detail: "One glass is still polished and a chair is pushed back." },
    { id: "living", name: "LIVING ROOM", col: 7, row: 1, cw: 2, ch: 2, fill: "#ede9fe", pattern: "dots", items: ["sofa", "TV", "rug"], zone: "sitting area", mark: "warm cushion", detail: "The cushion is still warm and the projector cable is unplugged." },
    { id: "study", name: "STUDY", col: 1, row: 3, cw: 2, ch: 2, fill: "#fee2e2", pattern: "hatch", items: ["bookshelf", "lamp", "clock"], zone: "desk corner", mark: "lamp shade", detail: "The desk lamp is warm and a page is still turning." },
    { id: "hall", name: "HALLWAY", col: 3, row: 3, cw: 2, ch: 2, fill: "#fef9c3", pattern: "dots", items: ["door", "window"], zone: "camera corridor", mark: "checkered tile", detail: "The camera saw three people cross, none carrying a parcel." },
    { id: "bedroom", name: "BEDROOM", col: 5, row: 3, cw: 2, ch: 2, fill: "#fce7f3", pattern: "stripe", items: ["armchair", "plant", "lamp"], zone: "sleeping area", mark: "unmade bed", detail: "The bed is unmade and a dressing gown is on the chair." },
    { id: "bath", name: "BATHROOM", col: 7, row: 3, cw: 2, ch: 2, fill: "#e0f2fe", pattern: "hatch", items: ["window", "plant"], zone: "tiled washroom", mark: "wet floor", detail: "Wet tiles near the basin; no trace was washed away here." },
    { id: "lounge", name: "LOUNGE", col: 1, row: 5, cw: 2, ch: 3, fill: "#ede9fe", pattern: "dots", items: ["bookshelf", "armchair", "rug"], zone: "quiet reading area", mark: "red bookmark", detail: "A red bookmark lies open in a novel nobody finished." },
    { id: "storage", name: "STORAGE", col: 3, row: 5, cw: 2, ch: 3, fill: "#fef3c7", pattern: "hatch", items: ["door", "table", "safe"], zone: "locked supply room", mark: "padlock", detail: "The padlock is closed and the key is still on its hook." },
    { id: "garden", name: "GARDEN", col: 5, row: 5, cw: 4, ch: 3, fill: "#d9f99d", pattern: "stripe", items: ["plant", "door"], zone: "outdoor path", mark: "wet soil", detail: "Wet soil by the gate, but the door was locked from inside." },
  ],
  [
    { id: "entry", name: "ENTRY", col: 1, row: 1, cw: 2, ch: 2, fill: "#fef3c7", pattern: "dots", items: ["door", "plant", "rug"], zone: "front entrance", mark: "doormat", detail: "The doormat is undisturbed; nobody entered this way." },
    { id: "kitchen", name: "KITCHEN", col: 3, row: 1, cw: 2, ch: 2, fill: "#dbeafe", pattern: "stripe", items: ["table", "door", "safe"], zone: "food preparation area", mark: "flour dust", detail: "Flour dust marks the worktop but no one stayed here." },
    { id: "dining", name: "DINING", col: 5, row: 1, cw: 2, ch: 2, fill: "#dcfce7", pattern: "stripe", items: ["table", "plant", "rug"], zone: "long table area", mark: "polished glass", detail: "The glasses are arranged neatly; the meal was barely touched." },
    { id: "study", name: "STUDY", col: 7, row: 1, cw: 2, ch: 2, fill: "#fee2e2", pattern: "hatch", items: ["bookshelf", "TV", "clock"], zone: "desk corner", mark: "lamp shade", detail: "The desk clock ticked on; nothing here was interrupted." },
    { id: "hall", name: "HALLWAY", col: 1, row: 3, cw: 2, ch: 2, fill: "#fef9c3", pattern: "dots", items: ["door", "window"], zone: "camera corridor", mark: "checkered tile", detail: "The hall camera logged everyone passing at 8:02 PM." },
    { id: "pantry", name: "PANTRY", col: 3, row: 3, cw: 2, ch: 2, fill: "#fef3c7", pattern: "hatch", items: ["bookshelf", "door"], zone: "dry storage area", mark: "empty spice jar", detail: "The spice jar is empty; no one reached the back shelf." },
    { id: "living", name: "LIVING ROOM", col: 5, row: 3, cw: 4, ch: 2, fill: "#ede9fe", pattern: "dots", items: ["sofa", "TV", "plant", "rug"], zone: "sitting area", mark: "warm cushion", detail: "Cushions are bunched up beside the lamp that shattered." },
    { id: "bedroom", name: "BEDROOM", col: 1, row: 5, cw: 2, ch: 3, fill: "#fce7f3", pattern: "stripe", items: ["armchair", "lamp"], zone: "sleeping area", mark: "unmade bed", detail: "The bedroom light was off and the bed was untouched." },
    { id: "bath", name: "BATHROOM", col: 3, row: 5, cw: 2, ch: 3, fill: "#e0f2fe", pattern: "hatch", items: ["window", "plant"], zone: "tiled washroom", mark: "wet floor", detail: "The floor is dry; the lamp could not have fallen in here." },
    { id: "garden", name: "GARDEN", col: 5, row: 5, cw: 4, ch: 3, fill: "#d9f99d", pattern: "stripe", items: ["plant", "door"], zone: "outdoor path", mark: "wet soil", detail: "The cat flap was used at 7:58, before the lamp broke." },
  ],
  [
    { id: "kitchen", name: "KITCHEN", col: 1, row: 1, cw: 2, ch: 2, fill: "#dbeafe", pattern: "stripe", items: ["table", "door", "safe"], zone: "food preparation area", mark: "flour dust", detail: "The cake stand was clean; nothing was taken from here." },
    { id: "study", name: "STUDY", col: 3, row: 1, cw: 2, ch: 2, fill: "#fee2e2", pattern: "hatch", items: ["bookshelf", "TV", "clock"], zone: "desk corner", mark: "lamp shade", detail: "The desk clock still runs; this room was not disturbed." },
    { id: "living", name: "LIVING ROOM", col: 5, row: 1, cw: 2, ch: 2, fill: "#ede9fe", pattern: "dots", items: ["sofa", "TV", "rug"], zone: "sitting area", mark: "warm cushion", detail: "Everyone watched the movie from this room." },
    { id: "hall", name: "HALLWAY", col: 7, row: 1, cw: 2, ch: 2, fill: "#fef9c3", pattern: "dots", items: ["door", "window"], zone: "camera corridor", mark: "checkered tile", detail: "The hall camera recorded three guests at eight o'clock." },
    { id: "pantry", name: "PANTRY", col: 1, row: 3, cw: 2, ch: 2, fill: "#fef3c7", pattern: "hatch", items: ["bookshelf", "door"], zone: "dry storage area", mark: "empty spice jar", detail: "The pantry door was shut; nobody went in during dinner." },
    { id: "dining", name: "DINING", col: 3, row: 3, cw: 4, ch: 2, fill: "#dcfce7", pattern: "stripe", items: ["table", "plant", "armchair", "rug"], zone: "long table area", mark: "polished glass", detail: "The side table by the loud story is where the ring disappeared." },
    { id: "bath", name: "BATHROOM", col: 7, row: 3, cw: 2, ch: 2, fill: "#e0f2fe", pattern: "hatch", items: ["window", "plant"], zone: "tiled washroom", mark: "wet floor", detail: "No water was disturbed; the ring was never here." },
    { id: "bedroom", name: "BEDROOM", col: 1, row: 5, cw: 2, ch: 3, fill: "#fce7f3", pattern: "stripe", items: ["armchair", "lamp"], zone: "sleeping area", mark: "unmade bed", detail: "The guest bedroom was empty throughout dinner." },
    { id: "lounge", name: "LOUNGE", col: 3, row: 5, cw: 2, ch: 3, fill: "#ede9fe", pattern: "dots", items: ["bookshelf", "armchair", "rug"], zone: "quiet reading area", mark: "red bookmark", detail: "A guest dozed here with a book, away from the table." },
    { id: "garden", name: "GARDEN", col: 5, row: 5, cw: 4, ch: 3, fill: "#d9f99d", pattern: "stripe", items: ["plant", "door"], zone: "outdoor path", mark: "wet soil", detail: "The garden gate stayed locked; no one slipped outside." },
  ],
];

export interface LegendEntry {
  id: string;
  label: string;
}

export const MAP_LEGEND: readonly LegendEntry[] = [
  { id: "plant", label: "Plant" },
  { id: "door", label: "Door" },
  { id: "bookshelf", label: "Bookshelf" },
  { id: "armchair", label: "Armchair" },
  { id: "table", label: "Table" },
  { id: "TV", label: "TV" },
  { id: "window", label: "Window" },
  { id: "sofa", label: "Sofa" },
  { id: "rug", label: "Rug" },
  { id: "clock", label: "Clock" },
  { id: "safe", label: "Safe" },
  { id: "lamp", label: "Lamp" },
];

export interface ThemeTimeline {
  time: string;
  text: string;
}

export interface FiveW1H {
  what: string;
  where: string;
  why: string;
  how: string;
  whatDecoys: string[];
  whyDecoys: string[];
  howDecoys: string[];
}

export interface Theme {
  id: string;
  title: string;
  time: string;
  sceneNoun: string;
  mapRoom: string;
  brief: string;
  fiveW1H: FiveW1H;
  timeline: ThemeTimeline[];
  slots: string[];
  keySlots: string[];
  logTitle: string;
  labels: Record<string, string>;
  fillers: Record<string, [string, string]>;
  claims: string[];
}

/** The three legacy mysteries, with all of their writing intact. */
export const THEMES: readonly Theme[] = [
  {
    id: "cake",
    title: "The Vanishing Cake",
    time: "8:15 PM",
    sceneNoun: "kitchen door",
    mapRoom: "kitchen",
    brief: "A chocolate cake vanished from the kitchen during movie night. Four friends stayed in this living room the whole time. Work the board, connect the evidence and close the case.",
    fiveW1H: {
      what: "A chocolate cake disappeared from the kitchen during movie night.",
      where: "The kitchen, near the kitchen door.",
      why: "A craving for chocolate.",
      how: "The cake was carried toward the kitchen door while everyone watched the movie.",
      whatDecoys: ["The movie projector was stolen.", "The cat escaped through the window."],
      whyDecoys: ["A plan to frame the cat.", "A broken kitchen appliance."],
      howDecoys: ["The cake melted under the lights.", "A stranger entered through the locked window."],
    },
    timeline: [
      { time: "7:50 PM", text: "The movie started and the lights dimmed." },
      { time: "8:05 PM", text: "A figure stepped away from the sofa." },
      { time: "8:15 PM", text: "The wall clock stopped and the cake vanished." },
      { time: "8:30 PM", text: "The empty cake stand was noticed." },
    ],
    slots: ["window", "shelf", "clock", "sofa", "table", "cat", "prints", "papers"],
    keySlots: ["sofa", "table", "papers"],
    logTitle: "Kitchen log",
    labels: { sofa: "Sofa armrest", table: "Coffee table", papers: "Old papers", cat: "Sleeping cat", window: "Window", shelf: "Bookshelf", prints: "Footprints", clock: "Wall clock" },
    fillers: {
      cat: ["Warm cushion", "Muffin the cat napped through the whole movie. Cat hair on every cushion, none on the cake stand."],
      window: ["Fogged glass", "A small hand print on the glass, too smudged to size. The latch has not moved in weeks."],
      shelf: ["Dog-eared recipe", "The cookbook falls open at the chocolate cake page, dusted with cocoa. Anyone could have browsed it."],
      prints: ["Light steps", "Small, light footprints lead toward the kitchen. No heavy boots, no slow drag marks."],
      clock: ["Stopped at 8:15", "The clock stopped at 8:15 PM, the exact minute the lights went out for the movie."],
    },
    claims: ["rewinding the movie", "making popcorn", "feeding the cat", "watching from the balcony"],
  },
  {
    id: "lamp",
    title: "The Broken Lamp",
    time: "8:02 PM",
    sceneNoun: "broken lamp",
    mapRoom: "living",
    brief: "Grandma's favourite lamp lies in pieces. Everyone blames the cat, but the flap log says otherwise. Someone swung at something indoors. Work the board and find out who.",
    fiveW1H: {
      what: "Grandma's favourite lamp was broken by an indoor practice swing.",
      where: "The living room, beside the coffee table.",
      why: "An urge to practise a swing indoors.",
      how: "Someone stood on the sofa and swung a practice bat.",
      whatDecoys: ["The potted plant was knocked over.", "The cat flap was broken."],
      whyDecoys: ["A sudden earthquake.", "The cat was chasing a moth."],
      howDecoys: ["The lamp fell because of a power surge.", "The cat pushed the lamp from the shelf."],
    },
    timeline: [
      { time: "7:45 PM", text: "Grandma switched on the favourite lamp." },
      { time: "7:58 PM", text: "The cat flap rattled and the cat went outside." },
      { time: "8:02 PM", text: "The lamp shattered beside the coffee table." },
      { time: "8:10 PM", text: "A practice bat was found behind the door." },
    ],
    slots: ["door", "clock", "shelf", "plant", "sofa", "table", "lamp", "prints"],
    keySlots: ["lamp", "table", "shelf"],
    logTitle: "Practice log",
    labels: { lamp: "Broken lamp", table: "Coffee table", shelf: "Bookshelf", prints: "Footprints", sofa: "Sofa cushions", door: "Behind the door", plant: "Potted plant", clock: "Wall clock" },
    fillers: {
      prints: ["Smooth soles", "The floor prints are smooth-soled and light. No sports cleats, no heavy heels."],
      sofa: ["Scrambled cushions", "The cushions are bunched up - someone stood on the sofa to swing at something."],
      door: ["Behind the door", "A practice bat leans behind the door, far higher than a cat could ever reach."],
      plant: ["Snapped leaves", "Two leaves are snapped off as if something flew across the room."],
      clock: ["Two minutes apart", "The cat flap rattled at 7:58 PM and the lamp shattered at 8:02 PM. The cat was already outside."],
    },
    claims: ["doing homework at the desk", "stretching by the door", "watering the plant", "reading on the sofa"],
  },
  {
    id: "ring",
    title: "The Missing Ring",
    time: "8:00 PM",
    sceneNoun: "side table",
    mapRoom: "dining",
    brief: "During a cozy dinner party, Aunt Rose's ring vanished from the side table. The door was locked and the window shut. One of the four guests is hiding a trick.",
    fiveW1H: {
      what: "Aunt Rose's ring disappeared from the side table during dinner.",
      where: "The side table in the dinner-party room.",
      why: "To keep a valuable ring for personal use.",
      how: "The ring was palmed during a loud story and hidden in a personal item.",
      whatDecoys: ["The picture frame was stolen.", "The window latch was damaged."],
      whyDecoys: ["The ring was planted as a joke.", "The cat wanted a shiny toy."],
      howDecoys: ["The ring fell into the plant pot.", "A visitor took it through the locked window."],
    },
    timeline: [
      { time: "7:40 PM", text: "Guests sat down for dinner." },
      { time: "7:55 PM", text: "A loud story drew every eye away from the side table." },
      { time: "8:00 PM", text: "The clock chimed and the ring was gone." },
      { time: "8:12 PM", text: "Aunt Rose noticed the empty velvet box." },
    ],
    slots: ["window", "clock", "picture", "shelf", "plant", "sofa", "table", "cat"],
    keySlots: ["shelf", "sofa", "picture"],
    logTitle: "Guest log",
    labels: { shelf: "Top shelf", sofa: "Between cushions", picture: "Picture frame", table: "Coffee table", window: "Window", cat: "Sleeping cat", clock: "Wall clock", plant: "Potted plant" },
    fillers: {
      table: ["Loud story", "Right before the ring vanished someone told a booming story about a rabbit. Every eye left the side table."],
      window: ["Locked tight", "The latch is locked from the inside. Nobody came in or out that way."],
      cat: ["Clean cat", "Muffin is spotless - no ring hidden in that fur. One guest kept sneezing on the far sofa."],
      clock: ["The chime", "The clock chimed eight as the lights flickered. The ring was gone seconds later."],
      plant: ["Stirred soil", "The soil was stirred up but nothing is buried. A decoy - classic misdirection."],
    },
    claims: ["admiring the picture frame", "refilling drinks at the sideboard", "petting the cat", "checking the window latch"],
  },
];

/**
 * One case spec. Campaign entries mirror the legacy LEVELS table; the
 * endless generator only sets id/theme/variant/time and lets the seeded
 * builder pick the rest, exactly like the legacy endless spec.
 */
export interface CaseSpec {
  id: number;
  theme: string;
  variant: number;
  time: number;
  culprit?: string;
  cast?: string[];
  keyTypes?: number[];
  exon?: string[];
  claims?: number[];
  tDisp?: number[];
  endless?: boolean;
}

/**
 * The 100 handcrafted campaign cases, copied from the legacy LEVELS table.
 * Each entry pins the theme, map variant, culprit, cast, key-clue types,
 * exonerated suspects, claims, timeline display order and time limit.
 */
export const LEVEL_SPECS: readonly CaseSpec[] = [
  { id: 1, theme: "cake", variant: 0, culprit: "priya", cast: ["ivy", "gigi", "theo", "priya"], keyTypes: [0, 1, 2], exon: ["gigi", "theo"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 300 },
  { id: 2, theme: "lamp", variant: 0, culprit: "jax", cast: ["priya", "ivy", "jax", "sam"], keyTypes: [1, 0, 2], exon: ["sam", "priya"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 300 },
  { id: 3, theme: "ring", variant: 0, culprit: "omar", cast: ["sam", "omar", "nora", "ava"], keyTypes: [2, 1, 0], exon: ["sam", "nora"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 300 },
  { id: 4, theme: "cake", variant: 1, culprit: "sam", cast: ["sam", "ravi", "priya", "jax"], keyTypes: [0, 2, 1], exon: ["priya", "jax"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 300 },
  { id: 5, theme: "lamp", variant: 1, culprit: "priya", cast: ["nora", "ava", "ravi", "priya"], keyTypes: [1, 2, 0], exon: ["ravi", "nora"], claims: [0, 2, 1, 3], tDisp: [2, 1, 0, 3], time: 300 },
  { id: 6, theme: "ring", variant: 1, culprit: "jax", cast: ["theo", "ben", "jax", "gigi"], keyTypes: [2, 0, 1], exon: ["theo", "ben"], claims: [1, 3, 2, 0], tDisp: [1, 0, 3, 2], time: 300 },
  { id: 7, theme: "cake", variant: 2, culprit: "gigi", cast: ["omar", "gigi", "priya", "jax"], keyTypes: [0, 1, 2], exon: ["priya", "jax"], claims: [2, 0, 3, 1], tDisp: [3, 0, 1, 2], time: 300 },
  { id: 8, theme: "lamp", variant: 2, culprit: "theo", cast: ["theo", "omar", "sam", "ben"], keyTypes: [1, 0, 2], exon: ["ben", "omar"], claims: [3, 1, 0, 2], tDisp: [0, 3, 2, 1], time: 300 },
  { id: 9, theme: "ring", variant: 2, culprit: "ben", cast: ["mia", "jax", "omar", "ben"], keyTypes: [2, 1, 0], exon: ["mia", "jax"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 300 },
  { id: 10, theme: "cake", variant: 0, culprit: "ivy", cast: ["ravi", "mia", "ivy", "ava"], keyTypes: [0, 2, 1], exon: ["mia", "ava"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 300 },
  { id: 11, theme: "lamp", variant: 0, culprit: "gigi", cast: ["ivy", "gigi", "theo", "ben"], keyTypes: [1, 2, 0], exon: ["ben", "ivy"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 300 },
  { id: 12, theme: "ring", variant: 0, culprit: "theo", cast: ["theo", "ivy", "gigi", "mia"], keyTypes: [2, 0, 1], exon: ["ivy", "gigi"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 300 },
  { id: 13, theme: "cake", variant: 1, culprit: "ben", cast: ["sam", "priya", "ivy", "ben"], keyTypes: [0, 1, 2], exon: ["priya", "ivy"], claims: [0, 2, 1, 3], tDisp: [2, 1, 0, 3], time: 300 },
  { id: 14, theme: "lamp", variant: 1, culprit: "ava", cast: ["omar", "sam", "ava", "nora"], keyTypes: [1, 0, 2], exon: ["nora", "omar"], claims: [1, 3, 2, 0], tDisp: [1, 0, 3, 2], time: 300 },
  { id: 15, theme: "ring", variant: 1, culprit: "ravi", cast: ["nora", "ravi", "gigi", "mia"], keyTypes: [2, 1, 0], exon: ["nora", "gigi"], claims: [2, 0, 3, 1], tDisp: [3, 0, 1, 2], time: 300 },
  { id: 16, theme: "cake", variant: 2, culprit: "mia", cast: ["mia", "nora", "ava", "ravi"], keyTypes: [0, 2, 1], exon: ["ava", "ravi"], claims: [3, 1, 0, 2], tDisp: [0, 3, 2, 1], time: 300 },
  { id: 17, theme: "lamp", variant: 2, culprit: "nora", cast: ["gigi", "theo", "ben", "nora"], keyTypes: [1, 2, 0], exon: ["ben", "gigi"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 300 },
  { id: 18, theme: "ring", variant: 2, culprit: "ava", cast: ["jax", "gigi", "ava", "priya"], keyTypes: [2, 0, 1], exon: ["jax", "gigi"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 300 },
  { id: 19, theme: "cake", variant: 0, culprit: "ravi", cast: ["priya", "ravi", "ava", "sam"], keyTypes: [0, 1, 2], exon: ["ava", "sam"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 300 },
  { id: 20, theme: "lamp", variant: 0, culprit: "mia", cast: ["mia", "priya", "jax", "omar"], keyTypes: [1, 0, 2], exon: ["omar", "priya"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 300 },
  { id: 21, theme: "ring", variant: 0, culprit: "jax", cast: ["ava", "ravi", "mia", "jax"], keyTypes: [2, 1, 0], exon: ["ava", "ravi"], claims: [0, 2, 1, 3], tDisp: [2, 1, 0, 3], time: 285 },
  { id: 22, theme: "cake", variant: 1, culprit: "omar", cast: ["ben", "ivy", "omar", "theo"], keyTypes: [0, 2, 1], exon: ["ivy", "theo"], claims: [1, 3, 2, 0], tDisp: [1, 0, 3, 2], time: 285 },
  { id: 23, theme: "lamp", variant: 1, culprit: "sam", cast: ["mia", "sam", "ivy", "gigi"], keyTypes: [1, 2, 0], exon: ["gigi", "mia"], claims: [2, 0, 3, 1], tDisp: [3, 0, 1, 2], time: 285 },
  { id: 24, theme: "ring", variant: 1, culprit: "priya", cast: ["priya", "sam", "ben", "ivy"], keyTypes: [2, 0, 1], exon: ["sam", "ben"], claims: [3, 1, 0, 2], tDisp: [0, 3, 2, 1], time: 285 },
  { id: 25, theme: "cake", variant: 2, culprit: "jax", cast: ["nora", "omar", "sam", "jax"], keyTypes: [0, 1, 2], exon: ["omar", "sam"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 285 },
  { id: 26, theme: "lamp", variant: 2, culprit: "omar", cast: ["mia", "nora", "omar", "ravi"], keyTypes: [1, 0, 2], exon: ["ravi", "mia"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 285 },
  { id: 27, theme: "ring", variant: 2, culprit: "sam", cast: ["ravi", "sam", "nora", "ava"], keyTypes: [2, 1, 0], exon: ["ravi", "nora"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 285 },
  { id: 28, theme: "cake", variant: 0, culprit: "ben", cast: ["ben", "gigi", "theo", "nora"], keyTypes: [0, 2, 1], exon: ["theo", "nora"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 285 },
  { id: 29, theme: "lamp", variant: 0, culprit: "ivy", cast: ["priya", "jax", "gigi", "ivy"], keyTypes: [1, 2, 0], exon: ["gigi", "priya"], claims: [0, 2, 1, 3], tDisp: [2, 1, 0, 3], time: 285 },
  { id: 30, theme: "ring", variant: 0, culprit: "gigi", cast: ["sam", "priya", "gigi", "ava"], keyTypes: [2, 0, 1], exon: ["sam", "priya"], claims: [1, 3, 2, 0], tDisp: [1, 0, 3, 2], time: 285 },
  { id: 31, theme: "cake", variant: 1, culprit: "theo", cast: ["omar", "theo", "priya", "jax"], keyTypes: [0, 1, 2], exon: ["priya", "jax"], claims: [2, 0, 3, 1], tDisp: [3, 0, 1, 2], time: 285 },
  { id: 32, theme: "lamp", variant: 1, culprit: "ben", cast: ["ben", "ava", "ravi", "mia"], keyTypes: [1, 0, 2], exon: ["mia", "ava"], claims: [3, 1, 0, 2], tDisp: [0, 3, 2, 1], time: 285 },
  { id: 33, theme: "ring", variant: 1, culprit: "ivy", cast: ["theo", "ben", "ava", "ivy"], keyTypes: [2, 1, 0], exon: ["theo", "ben"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 285 },
  { id: 34, theme: "cake", variant: 2, culprit: "gigi", cast: ["omar", "theo", "gigi", "jax"], keyTypes: [0, 2, 1], exon: ["theo", "jax"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 285 },
  { id: 35, theme: "lamp", variant: 2, culprit: "mia", cast: ["ivy", "mia", "sam", "ben"], keyTypes: [1, 2, 0], exon: ["ben", "ivy"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 285 },
  { id: 36, theme: "ring", variant: 2, culprit: "nora", cast: ["nora", "jax", "omar", "sam"], keyTypes: [2, 0, 1], exon: ["jax", "omar"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 285 },
  { id: 37, theme: "cake", variant: 0, culprit: "ava", cast: ["ravi", "mia", "nora", "ava"], keyTypes: [0, 1, 2], exon: ["mia", "nora"], claims: [0, 2, 1, 3], tDisp: [2, 1, 0, 3], time: 285 },
  { id: 38, theme: "lamp", variant: 0, culprit: "ravi", cast: ["ivy", "gigi", "ravi", "ben"], keyTypes: [1, 0, 2], exon: ["ben", "ivy"], claims: [1, 3, 2, 0], tDisp: [1, 0, 3, 2], time: 285 },
  { id: 39, theme: "ring", variant: 0, culprit: "mia", cast: ["nora", "mia", "gigi", "theo"], keyTypes: [2, 1, 0], exon: ["nora", "gigi"], claims: [2, 0, 3, 1], tDisp: [3, 0, 1, 2], time: 285 },
  { id: 40, theme: "cake", variant: 1, culprit: "nora", cast: ["nora", "priya", "ivy", "gigi"], keyTypes: [0, 2, 1], exon: ["ivy", "gigi"], claims: [3, 1, 0, 2], tDisp: [0, 3, 2, 1], time: 285 },
  { id: 41, theme: "lamp", variant: 1, culprit: "ava", cast: ["omar", "sam", "priya", "ava"], keyTypes: [1, 2, 0], exon: ["priya", "omar"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 270 },
  { id: 42, theme: "ring", variant: 1, culprit: "sam", cast: ["jax", "omar", "sam", "priya"], keyTypes: [2, 0, 1], exon: ["jax", "omar"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 270 },
  { id: 43, theme: "cake", variant: 2, culprit: "priya", cast: ["mia", "priya", "ava", "ravi"], keyTypes: [0, 1, 2], exon: ["ava", "ravi"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 270 },
  { id: 44, theme: "lamp", variant: 2, culprit: "jax", cast: ["jax", "theo", "ben", "ava"], keyTypes: [1, 0, 2], exon: ["ava", "theo"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 270 },
  { id: 45, theme: "ring", variant: 2, culprit: "omar", cast: ["jax", "gigi", "theo", "omar"], keyTypes: [2, 1, 0], exon: ["jax", "gigi"], claims: [0, 2, 1, 3], tDisp: [2, 1, 0, 3], time: 270 },
  { id: 46, theme: "cake", variant: 0, culprit: "sam", cast: ["ben", "ivy", "sam", "theo"], keyTypes: [0, 2, 1], exon: ["ivy", "theo"], claims: [1, 3, 2, 0], tDisp: [1, 0, 3, 2], time: 270 },
  { id: 47, theme: "lamp", variant: 0, culprit: "priya", cast: ["sam", "priya", "jax", "omar"], keyTypes: [1, 2, 0], exon: ["omar", "sam"], claims: [2, 0, 3, 1], tDisp: [3, 0, 1, 2], time: 270 },
  { id: 48, theme: "ring", variant: 0, culprit: "jax", cast: ["jax", "ravi", "mia", "nora"], keyTypes: [2, 0, 1], exon: ["ravi", "mia"], claims: [3, 1, 0, 2], tDisp: [0, 3, 2, 1], time: 270 },
  { id: 49, theme: "cake", variant: 1, culprit: "gigi", cast: ["ben", "ivy", "ravi", "gigi"], keyTypes: [0, 1, 2], exon: ["ivy", "ravi"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 270 },
  { id: 50, theme: "lamp", variant: 1, culprit: "theo", cast: ["mia", "nora", "theo", "gigi"], keyTypes: [1, 0, 2], exon: ["gigi", "mia"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 270 },
  { id: 51, theme: "ring", variant: 1, culprit: "ben", cast: ["gigi", "ben", "priya", "ivy"], keyTypes: [2, 1, 0], exon: ["gigi", "priya"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 270 },
  { id: 52, theme: "cake", variant: 2, culprit: "ivy", cast: ["ivy", "omar", "sam", "priya"], keyTypes: [0, 2, 1], exon: ["sam", "priya"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 270 },
  { id: 53, theme: "lamp", variant: 2, culprit: "gigi", cast: ["mia", "nora", "ava", "gigi"], keyTypes: [1, 2, 0], exon: ["ava", "mia"], claims: [0, 2, 1, 3], tDisp: [2, 1, 0, 3], time: 270 },
  { id: 54, theme: "ring", variant: 2, culprit: "theo", cast: ["ravi", "priya", "theo", "ava"], keyTypes: [2, 0, 1], exon: ["ravi", "priya"], claims: [1, 3, 2, 0], tDisp: [1, 0, 3, 2], time: 270 },
  { id: 55, theme: "cake", variant: 0, culprit: "ben", cast: ["ava", "ben", "theo", "nora"], keyTypes: [0, 1, 2], exon: ["theo", "nora"], claims: [2, 0, 3, 1], tDisp: [3, 0, 1, 2], time: 270 },
  { id: 56, theme: "lamp", variant: 0, culprit: "ava", cast: ["ava", "jax", "gigi", "theo"], keyTypes: [1, 0, 2], exon: ["theo", "jax"], claims: [3, 1, 0, 2], tDisp: [0, 3, 2, 1], time: 270 },
  { id: 57, theme: "ring", variant: 0, culprit: "ravi", cast: ["sam", "priya", "jax", "ravi"], keyTypes: [2, 1, 0], exon: ["sam", "priya"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 270 },
  { id: 58, theme: "cake", variant: 1, culprit: "mia", cast: ["omar", "sam", "mia", "jax"], keyTypes: [0, 2, 1], exon: ["sam", "jax"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 270 },
  { id: 59, theme: "lamp", variant: 1, culprit: "nora", cast: ["jax", "nora", "ravi", "mia"], keyTypes: [1, 2, 0], exon: ["mia", "jax"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 270 },
  { id: 60, theme: "ring", variant: 1, culprit: "ava", cast: ["ava", "ben", "ivy", "ravi"], keyTypes: [2, 0, 1], exon: ["ben", "ivy"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 270 },
  { id: 61, theme: "cake", variant: 2, culprit: "ravi", cast: ["omar", "theo", "ben", "ravi"], keyTypes: [0, 1, 2], exon: ["theo", "ben"], claims: [0, 2, 1, 3], tDisp: [2, 1, 0, 3], time: 240 },
  { id: 62, theme: "lamp", variant: 2, culprit: "mia", cast: ["ivy", "gigi", "mia", "ben"], keyTypes: [1, 0, 2], exon: ["ben", "ivy"], claims: [1, 3, 2, 0], tDisp: [1, 0, 3, 2], time: 240 },
  { id: 63, theme: "ring", variant: 2, culprit: "jax", cast: ["priya", "jax", "omar", "sam"], keyTypes: [2, 1, 0], exon: ["priya", "omar"], claims: [2, 0, 3, 1], tDisp: [3, 0, 1, 2], time: 240 },
  { id: 64, theme: "cake", variant: 0, culprit: "omar", cast: ["omar", "mia", "nora", "ava"], keyTypes: [0, 2, 1], exon: ["nora", "ava"], claims: [3, 1, 0, 2], tDisp: [0, 3, 2, 1], time: 240 },
  { id: 65, theme: "lamp", variant: 0, culprit: "sam", cast: ["ava", "ravi", "priya", "sam"], keyTypes: [1, 2, 0], exon: ["priya", "ava"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 240 },
  { id: 66, theme: "ring", variant: 0, culprit: "priya", cast: ["nora", "ava", "priya", "theo"], keyTypes: [2, 0, 1], exon: ["nora", "ava"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 240 },
  { id: 67, theme: "cake", variant: 1, culprit: "jax", cast: ["theo", "jax", "ivy", "gigi"], keyTypes: [0, 1, 2], exon: ["ivy", "gigi"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 240 },
  { id: 68, theme: "lamp", variant: 1, culprit: "omar", cast: ["omar", "sam", "priya", "jax"], keyTypes: [1, 0, 2], exon: ["jax", "sam"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 240 },
  { id: 69, theme: "ring", variant: 1, culprit: "sam", cast: ["jax", "omar", "theo", "sam"], keyTypes: [2, 1, 0], exon: ["jax", "omar"], claims: [0, 2, 1, 3], tDisp: [2, 1, 0, 3], time: 240 },
  { id: 70, theme: "cake", variant: 2, culprit: "ben", cast: ["mia", "jax", "ben", "ravi"], keyTypes: [0, 2, 1], exon: ["jax", "ravi"], claims: [1, 3, 2, 0], tDisp: [1, 0, 3, 2], time: 240 },
  { id: 71, theme: "lamp", variant: 2, culprit: "ivy", cast: ["ravi", "ivy", "ben", "ava"], keyTypes: [1, 2, 0], exon: ["ava", "ravi"], claims: [2, 0, 3, 1], tDisp: [3, 0, 1, 2], time: 240 },
  { id: 72, theme: "ring", variant: 2, culprit: "gigi", cast: ["gigi", "omar", "theo", "ben"], keyTypes: [2, 0, 1], exon: ["omar", "theo"], claims: [3, 1, 0, 2], tDisp: [0, 3, 2, 1], time: 240 },
  { id: 73, theme: "cake", variant: 0, culprit: "theo", cast: ["ben", "ivy", "gigi", "theo"], keyTypes: [0, 1, 2], exon: ["ivy", "gigi"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 240 },
  { id: 74, theme: "lamp", variant: 0, culprit: "ben", cast: ["sam", "priya", "ben", "omar"], keyTypes: [1, 0, 2], exon: ["omar", "sam"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 240 },
  { id: 75, theme: "ring", variant: 0, culprit: "ivy", cast: ["omar", "ivy", "mia", "nora"], keyTypes: [2, 1, 0], exon: ["omar", "mia"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 240 },
  { id: 76, theme: "cake", variant: 1, culprit: "gigi", cast: ["gigi", "ivy", "ravi", "mia"], keyTypes: [0, 2, 1], exon: ["ravi", "mia"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 240 },
  { id: 77, theme: "lamp", variant: 1, culprit: "mia", cast: ["theo", "nora", "ava", "mia"], keyTypes: [1, 2, 0], exon: ["ava", "theo"], claims: [0, 2, 1, 3], tDisp: [2, 1, 0, 3], time: 240 },
  { id: 78, theme: "ring", variant: 1, culprit: "nora", cast: ["gigi", "theo", "nora", "ivy"], keyTypes: [2, 0, 1], exon: ["gigi", "theo"], claims: [1, 3, 2, 0], tDisp: [1, 0, 3, 2], time: 240 },
  { id: 79, theme: "cake", variant: 2, culprit: "ava", cast: ["jax", "ava", "sam", "priya"], keyTypes: [0, 1, 2], exon: ["sam", "priya"], claims: [2, 0, 3, 1], tDisp: [3, 0, 1, 2], time: 240 },
  { id: 80, theme: "lamp", variant: 2, culprit: "ravi", cast: ["ravi", "nora", "ava", "sam"], keyTypes: [1, 0, 2], exon: ["sam", "nora"], claims: [3, 1, 0, 2], tDisp: [0, 3, 2, 1], time: 240 },
  { id: 81, theme: "ring", variant: 2, culprit: "mia", cast: ["ravi", "priya", "jax", "mia"], keyTypes: [2, 1, 0], exon: ["ravi", "priya"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 210 },
  { id: 82, theme: "cake", variant: 0, culprit: "nora", cast: ["ava", "ravi", "nora", "ben"], keyTypes: [0, 2, 1], exon: ["ravi", "ben"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 210 },
  { id: 83, theme: "lamp", variant: 0, culprit: "ava", cast: ["ben", "ava", "gigi", "theo"], keyTypes: [1, 2, 0], exon: ["theo", "ben"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 210 },
  { id: 84, theme: "ring", variant: 0, culprit: "sam", cast: ["sam", "ben", "ivy", "gigi"], keyTypes: [2, 0, 1], exon: ["ben", "ivy"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 210 },
  { id: 85, theme: "cake", variant: 1, culprit: "priya", cast: ["omar", "sam", "ben", "priya"], keyTypes: [0, 1, 2], exon: ["sam", "ben"], claims: [0, 2, 1, 3], tDisp: [2, 1, 0, 3], time: 210 },
  { id: 86, theme: "lamp", variant: 1, culprit: "jax", cast: ["nora", "omar", "jax", "mia"], keyTypes: [1, 0, 2], exon: ["mia", "nora"], claims: [1, 3, 2, 0], tDisp: [1, 0, 3, 2], time: 210 },
  { id: 87, theme: "ring", variant: 1, culprit: "omar", cast: ["mia", "omar", "ivy", "ravi"], keyTypes: [2, 1, 0], exon: ["mia", "ivy"], claims: [2, 0, 3, 1], tDisp: [3, 0, 1, 2], time: 210 },
  { id: 88, theme: "cake", variant: 2, culprit: "sam", cast: ["sam", "mia", "nora", "ava"], keyTypes: [0, 2, 1], exon: ["nora", "ava"], claims: [3, 1, 0, 2], tDisp: [0, 3, 2, 1], time: 210 },
  { id: 89, theme: "lamp", variant: 2, culprit: "priya", cast: ["ivy", "gigi", "theo", "priya"], keyTypes: [1, 2, 0], exon: ["theo", "ivy"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 210 },
  { id: 90, theme: "ring", variant: 2, culprit: "jax", cast: ["priya", "ivy", "jax", "sam"], keyTypes: [2, 0, 1], exon: ["priya", "ivy"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 210 },
  { id: 91, theme: "cake", variant: 0, culprit: "gigi", cast: ["sam", "gigi", "nora", "ava"], keyTypes: [0, 1, 2], exon: ["nora", "ava"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 210 },
  { id: 92, theme: "lamp", variant: 0, culprit: "theo", cast: ["theo", "ravi", "priya", "jax"], keyTypes: [1, 0, 2], exon: ["jax", "ravi"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 210 },
  { id: 93, theme: "ring", variant: 0, culprit: "ben", cast: ["nora", "ava", "ravi", "ben"], keyTypes: [2, 1, 0], exon: ["nora", "ava"], claims: [0, 2, 1, 3], tDisp: [2, 1, 0, 3], time: 210 },
  { id: 94, theme: "cake", variant: 1, culprit: "ivy", cast: ["theo", "ben", "ivy", "gigi"], keyTypes: [0, 2, 1], exon: ["ben", "gigi"], claims: [1, 3, 2, 0], tDisp: [1, 0, 3, 2], time: 210 },
  { id: 95, theme: "lamp", variant: 1, culprit: "gigi", cast: ["omar", "gigi", "priya", "jax"], keyTypes: [1, 2, 0], exon: ["jax", "omar"], claims: [2, 0, 3, 1], tDisp: [3, 0, 1, 2], time: 210 },
  { id: 96, theme: "ring", variant: 1, culprit: "theo", cast: ["theo", "omar", "sam", "ben"], keyTypes: [2, 0, 1], exon: ["omar", "sam"], claims: [3, 1, 0, 2], tDisp: [0, 3, 2, 1], time: 210 },
  { id: 97, theme: "cake", variant: 2, culprit: "ben", cast: ["mia", "jax", "omar", "ben"], keyTypes: [0, 1, 2], exon: ["jax", "omar"], claims: [0, 1, 2, 3], tDisp: [2, 0, 3, 1], time: 210 },
  { id: 98, theme: "lamp", variant: 2, culprit: "ava", cast: ["ravi", "mia", "ava", "ivy"], keyTypes: [1, 0, 2], exon: ["ivy", "ravi"], claims: [1, 2, 3, 0], tDisp: [1, 3, 0, 2], time: 210 },
  { id: 99, theme: "ring", variant: 2, culprit: "ravi", cast: ["ivy", "ravi", "theo", "ben"], keyTypes: [2, 1, 0], exon: ["ivy", "theo"], claims: [2, 3, 0, 1], tDisp: [3, 1, 2, 0], time: 210 },
  { id: 100, theme: "cake", variant: 0, culprit: "mia", cast: ["mia", "ivy", "gigi", "theo"], keyTypes: [0, 2, 1], exon: ["gigi", "theo"], claims: [3, 0, 1, 2], tDisp: [0, 2, 1, 3], time: 210 },
];
