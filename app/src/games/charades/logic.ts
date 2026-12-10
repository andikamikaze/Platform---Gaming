/*
 * Pure charades rules, word bank and reference solver. No Phaser, no DOM:
 * reused by the session, the level campaign, the scene and unit tests.
 * Ported from Gaming/charades.js so the legacy campaign stays identical.
 */

/** Handcrafted campaign levels before the endless generator. */
export const CAMPAIGN_LEVELS = 100;
/** Upper bound for endless levels (legacy MAX_LEVEL). */
export const MAX_LEVEL = 9999;
/** Party round length when none is picked (legacy DEFAULT_PARTY_TIME). */
export const DEFAULT_PARTY_TIME = 60;
/** Milliseconds removed from the clock for a wrong answer (legacy WRONG_PENALTY_MS). */
export const WRONG_PENALTY_MS = 5000;
/** Party round lengths offered by the legacy picker. */
export const PARTY_TIMES = [30, 60, 90] as const;
/** Legacy answer input maxlength. */
export const MAX_TYPED = 24;

export type CategoryId =
  | "animals"
  | "fruits"
  | "vegetables"
  | "sports"
  | "vehicles"
  | "professions"
  | "music"
  | "movies"
  | "countries"
  | "cities"
  | "famous";

export interface CategoryInfo {
  readonly label: string;
  readonly aliases: readonly string[];
}

/**
 * The 11 categories from the legacy PRD. Aliases let the reference solver
 * recognise a category mentioned in plain words inside a clue.
 */
export const CATEGORIES: Readonly<Record<CategoryId, CategoryInfo>> = {
  animals: { label: "Animals", aliases: ["animal", "animals", "creature"] },
  fruits: { label: "Fruits", aliases: ["fruit", "fruits"] },
  vegetables: { label: "Vegetables", aliases: ["vegetable", "vegetables", "veg"] },
  sports: { label: "Sports", aliases: ["sport", "sports", "game"] },
  vehicles: { label: "Vehicles", aliases: ["vehicle", "vehicles", "transport"] },
  professions: { label: "Professions", aliases: ["job", "jobs", "profession", "professions", "career"] },
  music: { label: "Music", aliases: ["music", "musical", "instrument", "song"] },
  movies: { label: "Movies", aliases: ["movie", "movies", "film", "films"] },
  countries: { label: "Countries", aliases: ["country", "countries", "nation"] },
  cities: { label: "Cities", aliases: ["city", "cities"] },
  famous: { label: "Famous People", aliases: ["famous person", "celebrity", "person", "people"] },
};

export const CATEGORY_IDS: readonly CategoryId[] = Object.keys(CATEGORIES) as CategoryId[];

/** One answer in the legacy word bank (w = answer, d = difficulty, k = keywords, h = clues). */
export interface CharadesWord {
  readonly w: string;
  readonly d: number;
  readonly k: readonly string[];
  readonly h: readonly string[];
  readonly cat: CategoryId;
}

interface WordSeed {
  w: string;
  d: number;
  k: string[];
  h: string[];
}

/* Shape per word: { w, d, k, h } - ported verbatim from Gaming/charades.js. */
const WORDS: Readonly<Record<CategoryId, readonly WordSeed[]>> = {
  animals: [
    { w: "ELEPHANT", d: 1, k: ["trunk", "grey", "ears"], h: ["I'm a huge grey animal with a long trunk and floppy ears.", "I'm the largest land animal and I live in Africa and India.", "I start with E and have 8 letters."] },
    { w: "PENGUIN", d: 1, k: ["bird", "swim", "ice"], h: ["I'm a black-and-white bird who swims but can't fly.", "I waddle on ice in the Antarctic.", "I start with P and have 7 letters."] },
    { w: "DOLPHIN", d: 1, k: ["ocean", "smart", "leap"], h: ["I'm a smart ocean mammal who leaps out of the waves.", "I click and squeak to talk under water.", "I start with D and have 7 letters."] },
    { w: "GIRAFFE", d: 1, k: ["neck", "tall", "spots"], h: ["I'm very tall with a long neck and spots.", "I eat leaves from tall trees in Africa.", "I start with G and have 7 letters."] },
    { w: "KANGAROO", d: 2, k: ["pouch", "jump", "australia"], h: ["I jump on strong legs and carry my baby in a pouch.", "I live in Australia and have a long tail.", "I start with K and have 8 letters."] },
    { w: "OCTOPUS", d: 2, k: ["eight", "arms", "ocean"], h: ["I'm an ocean creature with eight arms.", "I squirt ink when scared and hide in rocks.", "I start with O and have 7 letters."] },
    { w: "OWL", d: 2, k: ["night", "bird", "hoot"], h: ["I'm a night bird with big round eyes.", "I hoot and can turn my head almost all the way around.", "I start with O and have 3 letters."] },
    { w: "CHAMELEON", d: 3, k: ["color", "lizard", "tongue"], h: ["I'm a lizard who changes color.", "My long sticky tongue catches insects.", "I start with C and have 9 letters."] },
    { w: "PORCUPINE", d: 3, k: ["spikes", "rodent", "quills"], h: ["I'm a rodent covered in sharp spikes.", "My quills stand up when I'm threatened.", "I start with P and have 9 letters."] },
  ],
  fruits: [
    { w: "BANANA", d: 1, k: ["yellow", "peel", "curved"], h: ["I'm a long curved fruit with a yellow peel.", "Monkeys love me and I grow in bunches.", "I start with B and have 6 letters."] },
    { w: "APPLE", d: 1, k: ["round", "red", "tree"], h: ["I'm a round fruit, often red or green.", "I grow on a tree and keep the doctor away in a saying.", "I start with A and have 5 letters."] },
    { w: "GRAPE", d: 1, k: ["small", "purple", "bunch"], h: ["I'm a small round fruit that grows in a bunch.", "I can be purple or green, and I become wine.", "I start with G and have 5 letters."] },
    { w: "STRAWBERRY", d: 1, k: ["red", "seeds", "berry"], h: ["I'm a small red berry covered in tiny seeds.", "I'm often eaten with cream.", "I start with S and have 10 letters."] },
    { w: "MANGO", d: 2, k: ["orange", "tropical", "sweet"], h: ["I'm a sweet tropical fruit with orange flesh.", "I'm used in smoothies and chutney.", "I start with M and have 5 letters."] },
    { w: "WATERMELON", d: 2, k: ["green", "red", "seeds"], h: ["I'm big and green outside with red juicy inside.", "I have lots of black seeds and taste great in summer.", "I start with W and have 10 letters."] },
    { w: "PINEAPPLE", d: 2, k: ["spiky", "tropical", "yellow"], h: ["I'm a tropical fruit, spiky outside and yellow inside.", "I wear a crown of leaves.", "I start with P and have 9 letters."] },
    { w: "DRAGONFRUIT", d: 3, k: ["pink", "exotic", "scales"], h: ["I'm an exotic fruit with pink skin and green scales.", "My inside is white with tiny black seeds.", "I start with D and have 11 letters."] },
  ],
  vegetables: [
    { w: "CARROT", d: 1, k: ["orange", "root", "rabbit"], h: ["I'm an orange root vegetable, and rabbits love me.", "I'm crunchy and grow under the ground.", "I start with C and have 6 letters."] },
    { w: "TOMATO", d: 1, k: ["red", "round", "salad"], h: ["I'm round and red, often used in salad.", "I'm the base of ketchup and pasta sauce.", "I start with T and have 6 letters."] },
    { w: "CUCUMBER", d: 1, k: ["green", "long", "salad"], h: ["I'm long and green, often sliced in salad.", "I'm cool and crunchy, a partner to tomato.", "I start with C and have 8 letters."] },
    { w: "PUMPKIN", d: 1, k: ["orange", "halloween", "round"], h: ["I'm a big round orange vegetable.", "I become a jack-o'-lantern at Halloween.", "I start with P and have 7 letters."] },
    { w: "ONION", d: 2, k: ["layers", "cry", "bulb"], h: ["I'm a bulb with layers that make you cry.", "I can be white, red or yellow and flavor many dishes.", "I start with O and have 5 letters."] },
    { w: "BROCCOLI", d: 2, k: ["green", "tree", "florets"], h: ["I'm green and look like a little tree.", "I have tight florets and I'm healthy to eat.", "I start with B and have 8 letters."] },
    { w: "EGGPLANT", d: 2, k: ["purple", "big", "vegetable"], h: ["I'm a shiny purple vegetable with a green cap.", "I'm used in moussaka and curry.", "I start with E and have 8 letters."] },
    { w: "ASPARAGUS", d: 3, k: ["spear", "green", "stalks"], h: ["I'm a green vegetable shaped like a spear.", "I grow in thin stalks and can make your pee smell.", "I start with A and have 9 letters."] },
  ],
  sports: [
    { w: "SOCCER", d: 1, k: ["goal", "kicking", "ball"], h: ["I'm the world's most popular game, with a ball and goals.", "Players kick and pass, and only the keeper uses hands.", "I start with S and have 6 letters."] },
    { w: "BASKETBALL", d: 1, k: ["hoop", "orange ball", "court"], h: ["I'm played with an orange ball and a tall hoop.", "Players dribble and shoot on a court.", "I start with B and have 10 letters."] },
    { w: "TENNIS", d: 1, k: ["racket", "net", "ball"], h: ["I'm played with rackets and a small yellow ball over a net.", "Wimbledon is my famous grass tournament.", "I start with T and have 6 letters."] },
    { w: "SWIMMING", d: 2, k: ["water", "strokes", "pool"], h: ["I'm a sport done in water using strokes.", "Michael Phelps won many Olympic medals in me.", "I start with S and have 8 letters."] },
    { w: "ARCHERY", d: 2, k: ["bow", "arrow", "target"], h: ["I'm a sport using a bow and arrow at a target.", "Robin Hood was famous at me.", "I start with A and have 7 letters."] },
    { w: "VOLLEYBALL", d: 2, k: ["net", "spike", "beach"], h: ["I'm played over a high net, often on sand.", "Teams hit the ball three times before spiking it.", "I start with V and have 10 letters."] },
    { w: "FENCING", d: 3, k: ["sword", "mask", "duel"], h: ["I'm a duel sport with swords and masks.", "My three weapons are foil, epee and sabre.", "I start with F and have 7 letters."] },
    { w: "MARATHON", d: 3, k: ["running", "long", "race"], h: ["I'm a long running race of about 42 kilometres.", "I'm named after a Greek town and battle.", "I start with M and have 8 letters."] },
  ],
  vehicles: [
    { w: "BICYCLE", d: 1, k: ["wheels", "pedals", "ride"], h: ["I have two wheels, pedals and handlebars.", "You ride me for exercise or fun.", "I start with B and have 7 letters."] },
    { w: "AIRPLANE", d: 1, k: ["wings", "fly", "sky"], h: ["I'm a flying machine with wings and engines.", "I take off from runways and carry passengers.", "I start with A and have 8 letters."] },
    { w: "TRAIN", d: 1, k: ["rails", "cars", "station"], h: ["I run on rails and carry many passengers.", "I sound a whistle and stop at stations.", "I start with T and have 5 letters."] },
    { w: "MOTORCYCLE", d: 2, k: ["engine", "two wheels", "helmet"], h: ["I'm a two-wheeled vehicle with an engine.", "You lean into turns and wear a helmet on me.", "I start with M and have 10 letters."] },
    { w: "HELICOPTER", d: 2, k: ["rotor", "hover", "fly"], h: ["I fly with spinning rotor blades on top.", "I can hover and land almost anywhere.", "I start with H and have 10 letters."] },
    { w: "SAILBOAT", d: 2, k: ["wind", "sail", "sea"], h: ["I move on the sea using wind and a big cloth.", "I have a mast and a hull.", "I start with S and have 8 letters."] },
    { w: "SUBMARINE", d: 3, k: ["underwater", "periscope", "dive"], h: ["I travel underwater for long periods.", "I have a periscope and can dive deep.", "I start with S and have 9 letters."] },
    { w: "ROCKET", d: 3, k: ["space", "launch", "fuel"], h: ["I launch into space with fire and smoke.", "I carry astronauts and satellites.", "I start with R and have 6 letters."] },
  ],
  professions: [
    { w: "DOCTOR", d: 1, k: ["hospital", "patients", "medicine"], h: ["I treat sick people in a hospital or clinic.", "I wear a white coat and check your health.", "I start with D and have 6 letters."] },
    { w: "CHEF", d: 1, k: ["cook", "kitchen", "food"], h: ["I cook delicious food in a kitchen.", "I wear a tall white hat and an apron.", "I start with C and have 4 letters."] },
    { w: "PILOT", d: 2, k: ["fly", "cockpit", "plane"], h: ["I fly planes and sit in a cockpit.", "I wear a uniform and announce the flight.", "I start with P and have 5 letters."] },
    { w: "FIREFIGHTER", d: 2, k: ["fire", "hose", "rescue"], h: ["I put out fires and rescue people.", "I drive a big red truck with a ladder.", "I start with F and have 10 letters."] },
    { w: "DENTIST", d: 2, k: ["teeth", "drill", "mouth"], h: ["I check teeth and fill cavities.", "People open wide for me.", "I start with D and have 7 letters."] },
    { w: "MAGICIAN", d: 2, k: ["magic", "tricks", "hat"], h: ["I perform magic tricks with cards and hats.", "I might pull a rabbit out of a hat.", "I start with M and have 8 letters."] },
    { w: "ASTRONAUT", d: 3, k: ["space", "suit", "rocket"], h: ["I travel to space in a rocket and wear a special suit.", "I float in zero gravity at the station.", "I start with A and have 9 letters."] },
    { w: "ARCHITECT", d: 3, k: ["design", "buildings", "plans"], h: ["I design buildings and draw plans.", "I work with engineers before construction starts.", "I start with A and have 9 letters."] },
  ],
  music: [
    { w: "GUITAR", d: 1, k: ["strings", "strum", "rock"], h: ["I have six strings and a wooden body.", "I'm strummed in rock, pop and folk.", "I start with G and have 6 letters."] },
    { w: "DRUM", d: 1, k: ["beat", "sticks", "rhythm"], h: ["I'm hit with sticks to keep the beat.", "I'm the heartbeat of a band.", "I start with D and have 4 letters."] },
    { w: "PIANO", d: 1, k: ["keys", "black white", "instrument"], h: ["I have black and white keys.", "I'm played by pressing keys with fingers and feet.", "I start with P and have 5 letters."] },
    { w: "VIOLIN", d: 2, k: ["bow", "strings", "orchestra"], h: ["I'm a small wooden instrument played with a bow.", "I sit under the chin in an orchestra.", "I start with V and have 6 letters."] },
    { w: "FLUTE", d: 2, k: ["wind", "silver", "hole"], h: ["I'm a silver wind instrument held sideways.", "You blow across my mouth hole.", "I start with F and have 5 letters."] },
    { w: "TRUMPET", d: 2, k: ["brass", "mouthpiece", "jazz"], h: ["I'm a brass instrument with valves and a bell.", "I play fanfares and jazz solos.", "I start with T and have 7 letters."] },
    { w: "SAXOPHONE", d: 3, k: ["brass", "reed", "jazz"], h: ["I'm a shiny brass wind instrument with a reed.", "I'm a star of jazz music.", "I start with S and have 9 letters."] },
    { w: "HARP", d: 3, k: ["string", "angel", "pluck"], h: ["I'm a large instrument with many strings, plucked by hand.", "Angels are often painted playing me.", "I start with H and have 4 letters."] },
  ],
  movies: [
    { w: "TITANIC", d: 1, k: ["ship", "iceberg", "love"], h: ["I'm a movie about a doomed ship hitting an iceberg.", "I feature Jack and Rose and a famous door scene.", "I start with T and have 7 letters."] },
    { w: "FROZEN", d: 1, k: ["ice", "sisters", "snowman"], h: ["I'm an animated movie with ice and two royal sisters.", "I have Elsa and a snowman named Olaf.", "I start with F and have 6 letters."] },
    { w: "SHREK", d: 1, k: ["ogre", "swamp", "donkey"], h: ["I'm an animated movie about a green ogre.", "I have a talkative donkey and a princess.", "I start with S and have 5 letters."] },
    { w: "JAWS", d: 2, k: ["shark", "beach", "teeth"], h: ["I'm a thriller about a giant shark.", "My theme music is just two scary notes.", "I start with J and have 4 letters."] },
    { w: "AVATAR", d: 2, k: ["blue", "alien", "planet"], h: ["I'm a sci-fi movie set on a lush alien planet.", "My heroes are tall blue Na'vi.", "I start with A and have 6 letters."] },
    { w: "ROCKY", d: 2, k: ["boxing", "underdog", "stairs"], h: ["I'm a sports movie about an underdog boxer.", "I train to a famous theme song and run up museum stairs.", "I start with R and have 5 letters."] },
    { w: "GLADIATOR", d: 3, k: ["arena", "revenge", "rome"], h: ["I'm a historical epic about a Roman general turned arena fighter.", "I feature the line 'Are you not entertained?'", "I start with G and have 9 letters."] },
    { w: "INCEPTION", d: 3, k: ["dream", "layers", "spinning top"], h: ["I'm a sci-fi heist movie inside dreams.", "I feature a spinning top and folding city streets.", "I start with I and have 8 letters."] },
  ],
  countries: [
    { w: "JAPAN", d: 1, k: ["sushi", "cherry blossom", "island"], h: ["I'm an island country in East Asia famous for sushi.", "My capital is Tokyo and cherry blossoms bloom here.", "I start with J and have 5 letters."] },
    { w: "BRAZIL", d: 1, k: ["football", "amazon", "carnival"], h: ["I'm the largest country in South America.", "I'm famous for football, carnival and the Amazon.", "I start with B and have 6 letters."] },
    { w: "ITALY", d: 1, k: ["pizza", "pasta", "boot"], h: ["I'm shaped like a boot and famous for pizza.", "My capital is Rome.", "I start with I and have 5 letters."] },
    { w: "EGYPT", d: 2, k: ["pyramids", "nile", "desert"], h: ["I'm a country in North Africa with pyramids.", "The Nile runs through me.", "I start with E and have 5 letters."] },
    { w: "AUSTRALIA", d: 2, k: ["kangaroo", "outback", "reef"], h: ["I'm a continent-country with kangaroos.", "I have the Outback and the Great Barrier Reef.", "I start with A and have 9 letters."] },
    { w: "CANADA", d: 2, k: ["maple", "hockey", "cold"], h: ["I'm the second-largest country by area.", "My flag has a maple leaf and I love hockey.", "I start with C and have 6 letters."] },
    { w: "MONGOLIA", d: 3, k: ["steppe", "desert", "landlocked"], h: ["I'm a landlocked Asian country between Russia and China.", "I'm famous for nomads, horses and the Gobi desert.", "I start with M and have 8 letters."] },
    { w: "ICELAND", d: 3, k: ["volcano", "geyser", "nordic"], h: ["I'm a Nordic island nation with volcanoes and geysers.", "My capital is Reykjavik and I have no mosquitoes.", "I start with I and have 7 letters."] },
  ],
  cities: [
    { w: "PARIS", d: 1, k: ["eiffel", "france", "romance"], h: ["I'm the capital of France with the Eiffel Tower.", "I'm known for art, fashion and romance.", "I start with P and have 5 letters."] },
    { w: "TOKYO", d: 1, k: ["japan", "metro", "sushi"], h: ["I'm the capital of Japan.", "I'm a huge busy city with neon lights.", "I start with T and have 5 letters."] },
    { w: "VENICE", d: 2, k: ["canals", "gondola", "italy"], h: ["I'm an Italian city built on canals.", "People ride gondolas here instead of cars.", "I start with V and have 6 letters."] },
    { w: "RIO", d: 2, k: ["brazil", "carnival", "statue"], h: ["I'm a Brazilian city famous for carnival.", "I have a giant statue of Christ on a hill.", "I start with R and have 3 letters."] },
    { w: "SYDNEY", d: 2, k: ["australia", "opera", "harbour"], h: ["I'm an Australian city with a famous opera house.", "I have a big harbour bridge and beaches.", "I start with S and have 6 letters."] },
    { w: "CHICAGO", d: 2, k: ["pizza", "bull", "lake"], h: ["I'm a big US city on Lake Michigan.", "I'm famous for deep-dish pizza and a bronze bull.", "I start with C and have 7 letters."] },
    { w: "CAIRO", d: 3, k: ["egypt", "pyramids", "nile"], h: ["I'm the capital of Egypt on the Nile.", "The pyramids are just outside me.", "I start with C and have 5 letters."] },
    { w: "ISTANBUL", d: 3, k: ["turkey", "bosphorus", "continents"], h: ["I'm a Turkish city spanning two continents.", "The Bosphorus strait runs through me.", "I start with I and have 8 letters."] },
  ],
  famous: [
    { w: "EINSTEIN", d: 1, k: ["physics", "genius", "hair"], h: ["I'm a physicist famous for relativity and wild hair.", "My equation E=mc2 is world-famous.", "I start with E and have 8 letters."] },
    { w: "MOZART", d: 2, k: ["composer", "child", "classical"], h: ["I'm a classical composer who wrote music as a child.", "I composed The Magic Flute and many symphonies.", "I start with M and have 6 letters."] },
    { w: "BEYONCE", d: 2, k: ["singer", "diva", "grammy"], h: ["I'm a pop and R&B singer with a powerful voice.", "I sang Single Ladies and was in Destiny's Child.", "I start with B and have 7 letters."] },
    { w: "MESSI", d: 2, k: ["football", "argentina", "world cup"], h: ["I'm an Argentine football star famous for dribbling.", "I won the World Cup in 2022 and played for Barcelona.", "I start with M and have 5 letters."] },
    { w: "SHAKIRA", d: 2, k: ["singer", "hips", "colombia"], h: ["I'm a Colombian singer famous for Hips Don't Lie.", "I performed at many World Cups.", "I start with S and have 7 letters."] },
    { w: "CLEOPATRA", d: 3, k: ["egypt", "queen", "nile"], h: ["I was the last active ruler of ancient Egypt.", "I was a queen linked to Julius Caesar and Mark Antony.", "I start with C and have 9 letters."] },
    { w: "SHAKESPEARE", d: 3, k: ["playwright", "romeo", "sonnet"], h: ["I wrote Romeo and Juliet and Hamlet.", "I'm famous for sonnets and plays in England.", "I start with S and have 11 letters."] },
    { w: "DAVINCI", d: 3, k: ["painter", "mona lisa", "inventor"], h: ["I painted the Mona Lisa.", "I was a Renaissance painter, inventor and engineer.", "I start with D and have 7 letters."] },
  ],
};

const ALL_WORDS_INTERNAL: readonly CharadesWord[] = CATEGORY_IDS.flatMap((cat) =>
  (WORDS[cat] ?? []).map((word) => ({ ...word, cat })),
);

/** Every legacy word tagged with its category. */
export const ALL_WORDS: readonly CharadesWord[] = ALL_WORDS_INTERNAL;

/** Bot tuning stored per level. */
export interface CharadesBotConfig {
  clueQuality: number;
  hintsPerWord: number;
}

/** One campaign level: a full session recipe. */
export interface CharadesConfig {
  name: string;
  categoryPool: readonly CategoryId[];
  difficulty: number;
  timerSec: number;
  targetCorrect: number;
  passLimit: number;
  bot: CharadesBotConfig;
  endless?: boolean;
}

/** A single word round: the answer, the clues the bot may show and four options. */
export interface CharadesRound {
  word: CharadesWord;
  clues: readonly string[];
  options: readonly CharadesWord[];
}

/** A whole level session: config plus its deterministic rounds. */
export interface CharadesPlan {
  config: CharadesConfig;
  rounds: readonly CharadesRound[];
}

export interface RoundReport {
  word: string;
  clues: number;
  solved: boolean;
}

/** Reference-solver result used by the endless fairness cap and the validator. */
export interface CharadesReport {
  score: number;
  total: number;
  target: number;
  rounds: readonly RoundReport[];
}

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/** Legacy mulberry32 RNG; deterministic across runs. */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Legacy Fisher-Yates shuffle driven by the seeded RNG. */
export function shuffleSeeded<T>(list: readonly T[], seed: number): T[] {
  const result = list.slice();
  const random = createSeededRandom(seed >>> 0);
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i];
    const b = result[j];
    if (a === undefined || b === undefined) continue;
    result[i] = b;
    result[j] = a;
  }
  return result;
}

/** Lowercase, letters and digits only - the legacy answer comparison. */
export function normalizeAnswer(value: string | null | undefined): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function categoryLabel(category: CategoryId): string {
  return CATEGORIES[category].label;
}

/** Clues the bot may give for a word at a level's clueQuality / hintsPerWord. */
export function cluesFor(word: CharadesWord, config: CharadesConfig): string[] {
  const quality = clamp(Math.trunc(config.bot.clueQuality) || 1, 1, 3);
  const hints = clamp(Math.trunc(config.bot.hintsPerWord) || 1, 1, 3);
  return word.h.slice(0, Math.min(quality, hints));
}

/** Words eligible for a level, filtered by the legacy difficulty bands. */
export function wordsForLevel(config: CharadesConfig): CharadesWord[] {
  const categories = config.categoryPool.length > 0 ? config.categoryPool : CATEGORY_IDS;
  const pool: CharadesWord[] = [];
  for (const category of categories) {
    for (const word of WORDS[category] ?? []) pool.push({ ...word, cat: category });
  }
  const minDifficulty = config.difficulty >= 5 ? 3 : config.difficulty >= 4 ? 2 : 1;
  const maxDifficulty = config.difficulty <= 1 ? 1 : config.difficulty === 2 ? 2 : 3;
  const filtered = pool.filter((word) => word.d >= minDifficulty && word.d <= maxDifficulty);
  return filtered.length > 0 ? filtered : pool;
}

/** True when `token` appears in `text` as a whole word/phrase. */
export function tokenHit(text: string, token: string): boolean {
  const escaped = String(token)
    .toLowerCase()
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(String(text));
}

/**
 * Reference solver score for one option against one clue: category aliases,
 * solver keywords and explicit letter/length hints.
 */
export function optionScore(option: CharadesWord, clue: string): number {
  let score = 0;
  const aliases = CATEGORIES[option.cat].aliases;
  if (aliases.some((alias) => tokenHit(clue, alias))) score += 2;
  for (const key of option.k) if (tokenHit(clue, key)) score += 3;
  const first = clue.match(/(?:starts?|begins?) with ([a-z])\b/i);
  if (first) score += first[1]?.toUpperCase() === option.w[0] ? 5 : -5;
  const length = clue.match(/(\d+)\s+letters?/i);
  if (length) score += Number(length[1]) === option.w.length ? 4 : -4;
  return score;
}

/** First clue that unambiguously ranks an option: the legacy solver. */
export function solveFromClues(
  clues: readonly string[],
  options: readonly CharadesWord[],
): CharadesWord | null {
  for (const clue of clues) {
    const ranked = options
      .map((option) => ({ option, score: optionScore(option, clue) }))
      .sort((a, b) => b.score - a.score || a.option.w.localeCompare(b.option.w));
    const best = ranked[0];
    if (!best) continue;
    const runnerUp = ranked[1];
    if (best.score >= 2 && (ranked.length === 1 || best.score > (runnerUp?.score ?? Number.NEGATIVE_INFINITY))) {
      return best.option;
    }
  }
  return null;
}

/**
 * Picks three distractors so the reference solver can still answer the word
 * from the clues the bot is allowed to give. Deterministic for a given seed.
 */
export function pickOptions(
  answer: CharadesWord,
  clues: readonly string[],
  seed: number,
): CharadesWord[] {
  const random = createSeededRandom(seed >>> 0);
  const others = shuffleSeeded(
    ALL_WORDS.filter((word) => word.w !== answer.w),
    Math.floor(random() * 4294967296),
  );
  const chosen: CharadesWord[] = [answer];
  for (const candidate of others) {
    if (chosen.length >= 4) break;
    chosen.push(candidate);
  }
  const solved = (): boolean => {
    const pick = solveFromClues(clues, chosen);
    return Boolean(pick && pick.w === answer.w);
  };
  if (!solved()) {
    for (let i = 0; i < others.length; i += 1) {
      const candidate = others[i];
      if (!candidate || chosen.some((word) => word.w === candidate.w)) continue;
      chosen[1 + (i % 3)] = candidate;
      if (new Set(chosen.map((word) => word.w)).size === 4 && solved()) break;
    }
  }
  return chosen;
}

/** Builds one round: allowed clues, validated options, shuffled option order. */
export function buildRound(word: CharadesWord, config: CharadesConfig, seed: number): CharadesRound {
  const clues = cluesFor(word, config);
  const options = pickOptions(word, clues, seed);
  return { word, clues, options: shuffleSeeded(options, (seed ^ 0x9e3779b9) >>> 0) };
}

/** A level is one full session: targetCorrect + passLimit + 2 rounds. */
export function sessionRoundCount(config: CharadesConfig): number {
  return Math.max(4, (Number(config.targetCorrect) || 1) + (Number(config.passLimit) || 0) + 2);
}

/** Deterministic session plan for a level; `levelId` feeds the legacy seeds. */
export function buildSession(config: CharadesConfig, levelId: number): CharadesPlan {
  const roundCount = sessionRoundCount(config);
  const pool = wordsForLevel(config);
  const random = createSeededRandom(((levelId * 2654435761) ^ 0x85ebca6b) >>> 0);
  const picks: CharadesWord[] = [];
  const used = new Set<string>();
  const uniquePool = new Set(pool.map((word) => `${word.cat}:${word.w}`)).size;
  let guard = 0;

  while (picks.length < roundCount && guard < roundCount * 20) {
    guard += 1;
    const candidate = pool[Math.floor(random() * pool.length)];
    if (!candidate) break;
    const key = `${candidate.cat}:${candidate.w}`;
    if (used.has(key) && used.size < uniquePool) continue;
    used.add(key);
    picks.push(candidate);
  }
  while (picks.length < roundCount) {
    const fallback = pool[picks.length % Math.max(1, pool.length)];
    if (!fallback) break;
    picks.push(fallback);
  }

  return {
    config,
    rounds: picks.map((word, index) =>
      buildRound(word, config, ((levelId * 73856093) ^ (index * 19349663) ^ 0x27d4eb2f) >>> 0),
    ),
  };
}

/** Runs the reference solver across a session; used by the validator and generator cap. */
export function sessionReport(config: CharadesConfig, levelId: number): CharadesReport {
  const session = buildSession(config, levelId);
  const rounds = session.rounds.map((round) => {
    const pick = solveFromClues(round.clues, round.options);
    return {
      word: round.word.w,
      clues: round.clues.length,
      solved: Boolean(pick && pick.w === round.word.w),
    };
  });
  return {
    score: rounds.filter((round) => round.solved).length,
    total: rounds.length,
    target: config.targetCorrect,
    rounds,
  };
}

/** Legacy display label: campaign is n/100, endless restarts from 1. */
export function levelLabel(level: number): string {
  return level > CAMPAIGN_LEVELS ? `Endless ${level - CAMPAIGN_LEVELS}` : `${level}/${CAMPAIGN_LEVELS}`;
}

/** Endless generator for level 101+, ported from the legacy fairness-capped version. */
export function generateEndlessConfig(levelNumber: number): CharadesConfig {
  const levelNum = Math.max(
    CAMPAIGN_LEVELS + 1,
    Math.min(MAX_LEVEL, Math.floor(levelNumber) || CAMPAIGN_LEVELS + 1),
  );
  const tier = levelNum - CAMPAIGN_LEVELS;
  const random = createSeededRandom((levelNum * 2654435761) >>> 0);
  const categoryCount = Math.min(6, 2 + Math.floor(tier / 12));
  const categoryPool = shuffleSeeded(CATEGORY_IDS, Math.floor(random() * 4294967296)).slice(
    0,
    categoryCount,
  );
  const config: CharadesConfig = {
    name: `Endless ${tier}`,
    categoryPool,
    difficulty: Math.min(5, 3 + Math.floor(tier / 10)),
    timerSec: Math.max(25, 60 - Math.floor(tier / 5) * 5),
    targetCorrect: Math.min(10, 4 + Math.floor(tier / 15)),
    passLimit: Math.max(1, 3 - Math.floor(tier / 15)),
    bot: {
      clueQuality: Math.max(1, 3 - Math.floor(tier / 10)),
      hintsPerWord: Math.max(1, 3 - Math.floor(tier / 6)),
    },
    endless: true,
  };
  // Fairness cap: never ask for a target the reference solver cannot beat.
  let report = sessionReport(config, levelNum);
  if (report.score <= 1) {
    config.difficulty = Math.min(config.difficulty, 3);
    config.bot = { clueQuality: 3, hintsPerWord: 3 };
    report = sessionReport(config, levelNum);
  }
  config.targetCorrect = Math.max(1, Math.min(config.targetCorrect, Math.max(1, report.score - 1)));
  return config;
}

/** Deterministic party deck shuffle. */
export function shufflePartyWords(seed: number): CharadesWord[] {
  return shuffleSeeded(ALL_WORDS, seed >>> 0);
}
