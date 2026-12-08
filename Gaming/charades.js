/* ==== charades.js ==== */
/*
  Charades - party acting game turned into a solo campaign.
  ES module: export META + export mount(root, context).

  Campaign (bot-clue solo mode):
  - 100 handcrafted predefined levels stored in this file (LEVELS).
  - Level 101+ is an endless deterministic generator (generateEndlessLevel).
  - The bot gives riddle-style text clues; the player types or picks the word.
  - Every level is validated solvable: each round can be answered from the
    clues available at that level's clueQuality / hintsPerWord, and
    targetCorrect stays below the reference solver's achievable score.

  Party mode (kept in the same file):
  - One device, pass-and-play: a word is shown, the group acts it out, the
    holder guesses. Correct / Pass buttons plus horizontal swipe.
  - 30 / 60 / 90 second rounds, round summary, no campaign progress touched.

  Progress is versioned in charadesCampaignV1; legacy keys are removed so old
  random progress cannot leak into the predefined campaign.
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- charades (.ch-) ---- */
.ch{color:var(--gui-ink);font:600 12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;-webkit-user-select:none;user-select:none}
.ch [hidden]{display:none!important}
.ch.game-fill>.ch-board[data-board]{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;width:100%;padding:56px 16px 16px;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft)}
.ch.game-fill>.ch-board[data-board] .gui-board-top{z-index:3}
.ch.game-fill>.ch-board[data-board] .gui-ov{z-index:4}
.ch.game-fill>.ch-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.ch-play{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;align-items:center;gap:clamp(6px,1.5vh,12px);width:100%;max-width:760px;margin:0 auto;padding-top:2px}
.ch-top{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;flex:none}
.ch-cat{color:var(--gui-accent);font-weight:800;letter-spacing:.05em;text-transform:uppercase}
.ch-round{color:var(--gui-muted);font-weight:700;letter-spacing:.03em}
.ch-clues{display:flex;flex-direction:column;gap:6px;width:100%;flex:0 1 auto;min-height:0;overflow:auto}
.ch-clue{margin:0;padding:9px 12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-muted);font:600 12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
.ch-clue:first-child{color:var(--gui-ink);border-color:var(--gui-accent)}
.ch-clue b{color:var(--gui-accent)}
.ch-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;width:100%;flex:none}
.ch-opt{min-height:46px;padding:8px 10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:700 12px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.03em;text-transform:uppercase;cursor:pointer;touch-action:manipulation}
.ch-opt:hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent)}
.ch-opt:disabled{opacity:.45;cursor:default}
.ch-opt.ch-wrong{border-color:var(--gui-red);color:var(--gui-red);opacity:.7}
.ch-row{display:flex;gap:8px;width:100%;flex:none}
.ch-input{flex:1 1 auto;min-width:0;padding:10px 12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:14px;letter-spacing:.08em;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis}
.ch-input::placeholder{color:var(--gui-muted);letter-spacing:normal;text-transform:none}
.ch-input:disabled{opacity:.55;cursor:not-allowed}
.ch-btn{flex:none;min-height:42px;padding:8px 16px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;touch-action:manipulation}
.ch-btn.primary{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
.ch-btn.good{border-color:var(--gui-green);color:var(--gui-green)}
.ch-btn.warn{border-color:var(--gui-amber);color:var(--gui-amber)}
.ch-btn:disabled{opacity:.45;cursor:not-allowed}
.ch-fb{flex:none;min-height:18px;text-align:center;color:var(--gui-muted);font-size:11px;font-weight:700}
.ch-fb.good{color:var(--gui-green)}
.ch-fb.bad{color:var(--gui-red)}
.ch-timebar{width:100%;height:6px;border-radius:999px;background:var(--gui-line);overflow:hidden;flex:none;margin-top:auto}
.ch-timebar i{display:block;height:100%;width:100%;background:var(--gui-accent);transition:width .2s linear}
.ch-timebar i.low{background:var(--gui-red)}
.ch-party{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;flex:1 1 auto;width:100%;min-height:0;text-align:center}
.ch-partyword{font:800 clamp(34px,10vw,92px)/1.05 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.04em;color:var(--gui-ink);text-transform:uppercase;overflow-wrap:anywhere}
.ch-partymeta{color:var(--gui-accent);text-transform:uppercase;letter-spacing:.08em;font-weight:800}
.ch-partybtns{display:flex;gap:10px;width:min(100%,420px)}
.ch-partybtns .ch-btn{flex:1 1 0;min-height:54px;font-size:13px}
.ch-times{display:flex;gap:8px;justify-content:center;margin-top:12px}
.ch-times .ch-btn{min-width:64px}
.ch-seat.on{border-color:var(--gui-accent);color:var(--gui-accent)}
@media (max-width:640px){
.ch.game-fill>.ch-board[data-board]{padding:52px 10px 10px}
.ch-options{grid-template-columns:1fr}
.ch-opt{min-height:44px}
.ch-btn{min-height:44px;padding:8px 12px}
.ch-input{font-size:12px}
.ch-partybtns .ch-btn{min-height:58px}
}
@media (pointer:coarse){.ch-btn,.ch-opt{min-height:48px}}
@media (prefers-reduced-motion:reduce){.ch *{transition-duration:.01ms!important}}
`;

export const META = {
  id: "charades",
  name: "Charades",
  category: "casual",
  catLabel: "Casual",
  desc: "Guess the word from riddle clues across 100 campaign levels, then endless rounds from 101+. Party mode with acting, timer and swipe is included.",
  art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 10h16v12a8 8 0 0 1-16 0z"/><path d="M10 16h.01M18 16h.01"/><path d="M10 22c2 2 6 2 8 0"/><path d="M26 10h16v12a8 8 0 0 1-16 0z"/><path d="M30 16h.01M38 16h.01"/><path d="M30 24c2-2 6-2 8 0"/></svg>',
  bg: ["#fde68a", "#f59e0b"],
  bestKey: "charadesCampaignV1Best",
};

/* ---------------- campaign constants ---------------- */
const CAMPAIGN_LEVELS = 100;
const MAX_LEVEL = 9999;
const PROGRESS_KEY = "charadesCampaignV1";
const PROGRESS_SCHEMA = 1;
const LEGACY_KEYS = ["charadesBest", "charadesPartyBest", "charadesProgress", "charadesLevel", "charadesUnlocked"];
const DEFAULT_PARTY_TIME = 60;
const WRONG_PENALTY_MS = 5000;

/* ---------------- categories ---------------- */
/* 11 categories from the PRD. aliases are used by the reference solver when
   a clue mentions the category in plain words. */
const CATEGORIES = {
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
const CATEGORY_IDS = Object.keys(CATEGORIES);

/* ---------------- word bank ----------------
   Shape per word: { w, d, k, h }
   - w: answer (A-Z, no spaces)
   - d: difficulty tag 1 easy / 2 medium / 3 hard
   - k: solver keywords (a clue must use these words to count as a match)
   - h: 3 progressive riddle clues, vague -> obvious
*/
const WORDS = {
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

/* ---------------- campaign levels (100 handcrafted) ----------------
   Shape per level: { id, name, categoryPool, difficulty, timerSec,
   targetCorrect, passLimit, bot: { clueQuality, hintsPerWord } }.
   One level = one full session. Levels 1-100 are static handcrafted data;
   101+ is generated by generateEndlessLevel(n). */
const LEVELS = [
  { id: 1, name: "Warm-Up 1", categoryPool: ["animals"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 2, name: "Warm-Up 2", categoryPool: ["fruits"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 3, name: "Warm-Up 3", categoryPool: ["vegetables"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 4, name: "Warm-Up 4", categoryPool: ["sports"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 5, name: "Warm-Up 5", categoryPool: ["animals", "fruits"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 6, name: "Warm-Up 6", categoryPool: ["vegetables", "sports"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 7, name: "Warm-Up 7", categoryPool: ["animals", "vehicles"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 8, name: "Warm-Up 8", categoryPool: ["fruits", "music"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 9, name: "Warm-Up 9", categoryPool: ["sports", "professions"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 10, name: "Warm-Up 10", categoryPool: ["animals", "fruits", "vegetables", "sports"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 11, name: "Double Trouble 1", categoryPool: ["animals", "vehicles"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 12, name: "Double Trouble 2", categoryPool: ["fruits", "movies"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 13, name: "Double Trouble 3", categoryPool: ["sports", "music"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 14, name: "Double Trouble 4", categoryPool: ["professions", "cities"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 15, name: "Double Trouble 5", categoryPool: ["vegetables", "countries"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 16, name: "Double Trouble 6", categoryPool: ["animals", "countries"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 17, name: "Double Trouble 7", categoryPool: ["movies", "music"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 18, name: "Double Trouble 8", categoryPool: ["cities", "famous"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 19, name: "Double Trouble 9", categoryPool: ["vehicles", "professions"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 20, name: "Double Trouble 10", categoryPool: ["animals", "fruits", "sports", "music", "movies", "cities"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 21, name: "Riddle Steps 1", categoryPool: ["animals", "fruits", "vegetables"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 22, name: "Riddle Steps 2", categoryPool: ["sports", "vehicles", "professions"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 23, name: "Riddle Steps 3", categoryPool: ["music", "movies", "cities"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 24, name: "Riddle Steps 4", categoryPool: ["countries", "cities", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 25, name: "Riddle Steps 5", categoryPool: ["animals", "countries", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 26, name: "Riddle Steps 6", categoryPool: ["fruits", "vegetables", "music"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 27, name: "Riddle Steps 7", categoryPool: ["sports", "movies", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 28, name: "Riddle Steps 8", categoryPool: ["vehicles", "professions", "cities"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 29, name: "Riddle Steps 9", categoryPool: ["animals", "music", "movies"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 30, name: "Riddle Steps 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 31, name: "Tighter Clock 1", categoryPool: ["animals", "fruits", "sports"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 32, name: "Tighter Clock 2", categoryPool: ["vegetables", "vehicles", "professions"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 33, name: "Tighter Clock 3", categoryPool: ["music", "movies", "countries"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 34, name: "Tighter Clock 4", categoryPool: ["cities", "famous", "animals"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 35, name: "Tighter Clock 5", categoryPool: ["fruits", "music", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 36, name: "Tighter Clock 6", categoryPool: ["sports", "countries", "cities"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 37, name: "Tighter Clock 7", categoryPool: ["professions", "movies", "vehicles"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 38, name: "Tighter Clock 8", categoryPool: ["animals", "vegetables", "music"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 39, name: "Tighter Clock 9", categoryPool: ["movies", "cities", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 40, name: "Tighter Clock 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 41, name: "Fewer Hints 1", categoryPool: ["animals", "fruits", "vegetables"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 42, name: "Fewer Hints 2", categoryPool: ["sports", "vehicles", "professions"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 43, name: "Fewer Hints 3", categoryPool: ["music", "movies", "countries"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 44, name: "Fewer Hints 4", categoryPool: ["cities", "famous", "animals"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 45, name: "Fewer Hints 5", categoryPool: ["fruits", "vegetables", "cities"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 46, name: "Fewer Hints 6", categoryPool: ["sports", "music", "movies"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 47, name: "Fewer Hints 7", categoryPool: ["professions", "countries", "famous"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 48, name: "Fewer Hints 8", categoryPool: ["vehicles", "animals", "music"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 49, name: "Fewer Hints 9", categoryPool: ["movies", "countries", "cities"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 50, name: "Fewer Hints 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 51, name: "Pressure 1", categoryPool: ["animals", "fruits", "vegetables", "sports"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 52, name: "Pressure 2", categoryPool: ["vehicles", "professions", "music", "movies"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 53, name: "Pressure 3", categoryPool: ["countries", "cities", "famous", "animals"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 54, name: "Pressure 4", categoryPool: ["fruits", "vegetables", "countries", "cities"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 55, name: "Pressure 5", categoryPool: ["sports", "vehicles", "professions", "movies"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 56, name: "Pressure 6", categoryPool: ["music", "movies", "famous", "countries"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 57, name: "Pressure 7", categoryPool: ["animals", "music", "cities", "famous"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 58, name: "Pressure 8", categoryPool: ["professions", "countries", "cities", "movies"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 59, name: "Pressure 9", categoryPool: ["fruits", "animals", "vehicles", "music"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 60, name: "Pressure 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 61, name: "Sharp Clues 1", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 62, name: "Sharp Clues 2", categoryPool: ["professions", "music", "movies", "countries", "cities"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 63, name: "Sharp Clues 3", categoryPool: ["countries", "cities", "famous", "animals", "fruits"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 64, name: "Sharp Clues 4", categoryPool: ["sports", "vehicles", "professions", "music", "movies"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 65, name: "Sharp Clues 5", categoryPool: ["animals", "vegetables", "countries", "famous", "movies"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 66, name: "Sharp Clues 6", categoryPool: ["fruits", "music", "cities", "famous", "countries"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 67, name: "Sharp Clues 7", categoryPool: ["sports", "professions", "cities", "animals", "music"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 68, name: "Sharp Clues 8", categoryPool: ["vehicles", "movies", "countries", "cities", "famous"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 69, name: "Sharp Clues 9", categoryPool: ["vegetables", "animals", "music", "movies", "professions"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 70, name: "Sharp Clues 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 71, name: "Quick Fire 1", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 72, name: "Quick Fire 2", categoryPool: ["music", "movies", "countries", "cities", "famous", "animals"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 73, name: "Quick Fire 3", categoryPool: ["sports", "vehicles", "professions", "music", "movies", "cities"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 74, name: "Quick Fire 4", categoryPool: ["countries", "cities", "famous", "animals", "fruits", "vegetables"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 75, name: "Quick Fire 5", categoryPool: ["animals", "sports", "music", "movies", "famous", "countries"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 76, name: "Quick Fire 6", categoryPool: ["fruits", "vegetables", "vehicles", "professions", "cities", "music"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 77, name: "Quick Fire 7", categoryPool: ["animals", "movies", "countries", "famous", "sports", "vehicles"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 78, name: "Quick Fire 8", categoryPool: ["professions", "music", "movies", "cities", "famous", "vegetables"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 79, name: "Quick Fire 9", categoryPool: ["fruits", "sports", "animals", "countries", "music", "movies"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 80, name: "Quick Fire 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 81, name: "Expert 1", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 82, name: "Expert 2", categoryPool: ["movies", "countries", "cities", "famous", "animals", "music", "sports"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 83, name: "Expert 3", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 84, name: "Expert 4", categoryPool: ["countries", "cities", "famous", "movies", "music", "professions", "vehicles"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 85, name: "Expert 5", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 86, name: "Expert 6", categoryPool: ["cities", "famous", "movies", "music", "animals", "sports", "vegetables"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 87, name: "Expert 7", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 88, name: "Expert 8", categoryPool: ["famous", "movies", "music", "animals", "fruits", "sports", "cities"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 89, name: "Expert 9", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 90, name: "Expert 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 91, name: "Grand Finale 1", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 92, name: "Grand Finale 2", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 93, name: "Grand Finale 3", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 94, name: "Grand Finale 4", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 95, name: "Grand Finale 5", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 96, name: "Grand Finale 6", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 8, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 97, name: "Grand Finale 7", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 8, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 98, name: "Grand Finale 8", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 8, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 99, name: "Grand Finale 9", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 8, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 100, name: "Grand Finale 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 8, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
];

/* ---------------- pure helpers ---------------- */
function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

/* Deterministic RNG used by the endless generator and word picking. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleSeeded(list, seed) {
  const arr = list.slice();
  const rng = mulberry32(seed >>> 0);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function norm(value) {
  return String(value == null ? "" : value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

const ALL_WORDS = CATEGORY_IDS.flatMap((cat) => WORDS[cat].map((word) => ({ ...word, cat })));
const LEVEL_BY_ID = new Map(LEVELS.map((level) => [level.id, level]));

/* Clues the bot is allowed to give for a word at this level. clueQuality caps
   which clue tiers exist; hintsPerWord caps how many can be revealed. */
function cluesFor(word, cfg) {
  const bot = (cfg && cfg.bot) || {};
  const quality = clamp(Number(bot.clueQuality) || 1, 1, 3);
  const hints = clamp(Number(bot.hintsPerWord) || 1, 1, 3);
  return word.h.slice(0, Math.min(quality, hints));
}

function wordsForLevel(cfg) {
  const cats = Array.isArray(cfg.categoryPool) && cfg.categoryPool.length ? cfg.categoryPool : CATEGORY_IDS;
  const pool = [];
  for (const cat of cats) for (const word of WORDS[cat] || []) pool.push({ ...word, cat });
  const minD = cfg.difficulty >= 5 ? 3 : cfg.difficulty >= 4 ? 2 : 1;
  const maxD = cfg.difficulty <= 1 ? 1 : cfg.difficulty === 2 ? 2 : 3;
  const filtered = pool.filter((word) => word.d >= minD && word.d <= maxD);
  return filtered.length ? filtered : pool;
}

/* True when `token` appears in `text` as a whole word/phrase. */
function tokenHit(text, token) {
  const escaped = String(token).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(^|[^a-z0-9])" + escaped + "([^a-z0-9]|$)", "i").test(String(text));
}

/* Reference solver: scores every option against the clue text using the
   option's category aliases, solver keywords and explicit letter/length hints. */
function optionScore(option, clue) {
  let score = 0;
  const aliases = CATEGORIES[option.cat] ? CATEGORIES[option.cat].aliases : [];
  if (aliases.some((alias) => tokenHit(clue, alias))) score += 2;
  for (const key of option.k || []) if (tokenHit(clue, key)) score += 3;
  const first = clue.match(/(?:starts?|begins?) with ([a-z])\b/i);
  if (first) score += first[1].toUpperCase() === option.w[0] ? 5 : -5;
  const length = clue.match(/(\d+)\s+letters?/i);
  if (length) score += Number(length[1]) === option.w.length ? 4 : -4;
  return score;
}

function solveFromClues(clues, options) {
  for (const clue of clues) {
    const ranked = options
      .map((option) => ({ option, score: optionScore(option, clue) }))
      .sort((a, b) => b.score - a.score || a.option.w.localeCompare(b.option.w));
    if (ranked[0].score >= 2 && (ranked.length === 1 || ranked[0].score > ranked[1].score)) return ranked[0].option;
  }
  return null;
}

/* Pick 3 distractors so that the reference solver can still answer the word
   from the clues the bot is allowed to give. Deterministic for a given seed. */
function pickOptions(answer, clues, seed) {
  const rng = mulberry32(seed >>> 0);
  const others = shuffleSeeded(ALL_WORDS.filter((word) => word.w !== answer.w), Math.floor(rng() * 4294967296));
  const chosen = [answer];
  for (const candidate of others) {
    if (chosen.length >= 4) break;
    chosen.push(candidate);
  }
  const solved = () => {
    const pick = solveFromClues(clues, chosen);
    return Boolean(pick && pick.w === answer.w);
  };
  if (!solved()) {
    for (let i = 0; i < others.length; i++) {
      const candidate = others[i];
      if (chosen.some((word) => word.w === candidate.w)) continue;
      chosen[1 + (i % 3)] = candidate;
      if (new Set(chosen.map((word) => word.w)).size === 4 && solved()) break;
    }
  }
  return chosen;
}

function buildRound(word, cfg, seed) {
  const clues = cluesFor(word, cfg);
  const options = pickOptions(word, clues, seed);
  return { word, clues, options: shuffleSeeded(options, (seed ^ 0x9e3779b9) >>> 0) };
}

/* A level is one full session: targetCorrect + passLimit + 2 rounds. */
function sessionRoundCount(cfg) {
  return Math.max(4, (Number(cfg.targetCorrect) || 1) + (Number(cfg.passLimit) || 0) + 2);
}

function buildSession(cfg) {
  const rounds = sessionRoundCount(cfg);
  const pool = wordsForLevel(cfg);
  const rng = mulberry32(((cfg.id * 2654435761) ^ 0x85ebca6b) >>> 0);
  const picks = [];
  const used = new Set();
  const uniquePool = new Set(pool.map((word) => word.cat + ":" + word.w)).size;
  let guard = 0;
  while (picks.length < rounds && guard++ < rounds * 20) {
    const candidate = pool[Math.floor(rng() * pool.length)];
    const key = candidate.cat + ":" + candidate.w;
    if (used.has(key) && used.size < uniquePool) continue;
    used.add(key);
    picks.push(candidate);
  }
  while (picks.length < rounds) picks.push(pool[picks.length % pool.length]);
  return {
    cfg,
    rounds: picks.map((word, index) =>
      buildRound(word, cfg, ((cfg.id * 73856093) ^ (index * 19349663) ^ 0x27d4eb2f) >>> 0)),
  };
}

/* Solvability report used by the endless fairness cap and by the Node harness. */
function sessionReport(cfg) {
  const session = buildSession(cfg);
  const rounds = session.rounds.map((round) => {
    const pick = solveFromClues(round.clues, round.options);
    return { word: round.word.w, clues: round.clues.length, solved: Boolean(pick && pick.w === round.word.w) };
  });
  const score = rounds.filter((round) => round.solved).length;
  return { score, total: rounds.length, target: cfg.targetCorrect, rounds };
}

/* ---------------- endless generator (level 101+) ---------------- */
function generateEndlessLevel(n) {
  const levelNum = Math.max(CAMPAIGN_LEVELS + 1, Math.min(MAX_LEVEL, Math.floor(n)));
  const tier = levelNum - CAMPAIGN_LEVELS;
  const rng = mulberry32((levelNum * 2654435761) >>> 0);
  const categoryCount = Math.min(6, 2 + Math.floor(tier / 12));
  const categoryPool = shuffleSeeded(CATEGORY_IDS, Math.floor(rng() * 4294967296)).slice(0, categoryCount);
  const cfg = {
    id: levelNum,
    name: "Endless " + tier,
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
  let report = sessionReport(cfg);
  if (report.score <= 1) {
    cfg.difficulty = Math.min(cfg.difficulty, 3);
    cfg.bot = { clueQuality: 3, hintsPerWord: 3 };
    report = sessionReport(cfg);
  }
  cfg.targetCorrect = Math.max(1, Math.min(cfg.targetCorrect, Math.max(1, report.score - 1)));
  return cfg;
}

function getLevel(n) {
  const num = Math.max(1, Math.min(MAX_LEVEL, Math.floor(n) || 1));
  if (num <= CAMPAIGN_LEVELS) return LEVEL_BY_ID.get(num) || LEVELS[0];
  return generateEndlessLevel(num);
}

function levelLabel(n) {
  return n > CAMPAIGN_LEVELS ? "Endless " + (n - CAMPAIGN_LEVELS) : n + "/" + CAMPAIGN_LEVELS;
}

/* ---------------- progress (versioned, resets old progress) ---------------- */
function defaultProgress() {
  return { schema: PROGRESS_SCHEMA, highestCleared: 0, endlessBest: CAMPAIGN_LEVELS, bestScore: 0, partyBest: 0 };
}

function cleanupLegacyProgress() {
  try {
    for (const key of LEGACY_KEYS) localStorage.removeItem(key);
  } catch (error) { /* ignore */ }
}

function loadProgress() {
  cleanupLegacyProgress();
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
    if (raw && raw.schema === PROGRESS_SCHEMA) {
      return {
        schema: PROGRESS_SCHEMA,
        highestCleared: clamp(raw.highestCleared | 0, 0, CAMPAIGN_LEVELS),
        endlessBest: clamp(raw.endlessBest | 0, CAMPAIGN_LEVELS, MAX_LEVEL),
        bestScore: Math.max(0, raw.bestScore | 0),
        partyBest: Math.max(0, raw.partyBest | 0),
      };
    }
  } catch (error) { /* ignore */ }
  return defaultProgress();
}

function saveProgress(progress) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({
      schema: PROGRESS_SCHEMA,
      highestCleared: clamp(progress.highestCleared | 0, 0, CAMPAIGN_LEVELS),
      endlessBest: clamp(progress.endlessBest | 0, CAMPAIGN_LEVELS, MAX_LEVEL),
      bestScore: Math.max(0, progress.bestScore | 0),
      partyBest: Math.max(0, progress.partyBest | 0),
    }));
  } catch (error) { /* ignore */ }
}

function recordCampaignWin(progress, levelNum) {
  if (levelNum <= CAMPAIGN_LEVELS) {
    progress.highestCleared = Math.max(progress.highestCleared | 0, levelNum);
  } else {
    progress.highestCleared = CAMPAIGN_LEVELS;
    progress.endlessBest = Math.max(progress.endlessBest | 0, levelNum);
  }
  return progress;
}

function resumeLevel(progress) {
  if ((progress.highestCleared | 0) >= CAMPAIGN_LEVELS) return clamp((progress.endlessBest | 0) + 1, CAMPAIGN_LEVELS + 1, MAX_LEVEL);
  return Math.max(1, (progress.highestCleared | 0) + 1);
}

/* ================================================================ */
export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { onExit = () => {} } = context;
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

  let state = null;
  let progress = loadProgress();
  let helpOpen = true;   // guide shown first, like the rest of the platform
  let cheatsOpen = false;
  let partyOpen = false;
  let paused = false;
  let timerHandle = null;
  let deadline = 0;
  let remainingMs = 0;
  let transitionHandle = null;
  let nonceSeq = 0;

  function newNonce() { nonceSeq++; return nonceSeq; }

  /* ---------------- shell from the shared UI kit ---------------- */
  createGameShell(root, {
    prefix: "ch",
    category: context.category || META.category,
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "time", label: "TIME" },
        { key: "score", label: "SCORE" },
        { key: "target", label: "TARGET" },
        { key: "best", label: "BEST", priority: "low" },
      ],
      values: { level: "1", time: "90s", score: "0", target: "3", best: "0" },
    },
    info: [
      { raw: '<span class="gui-chip ch-seat" data-seat="0"><span data-status>Ready</span></span>' },
      { raw: '<span class="gui-chip">CATEGORY <b data-cat>&mdash;</b></span>' },
      { raw: '<span class="gui-chip">PASSES <b data-passes>0</b></span>' },
      { raw: '<span class="gui-chip">HINTS <b data-hints>0</b></span>' },
    ],
    controls: [
      { label: "Hint", icon: "lightbulb", attrs: ' data-hint aria-label="Reveal another clue" title="Reveal another clue"' },
      { label: "Pass", icon: "skipForward", attrs: ' data-pass aria-label="Pass this word" title="Pass this word"' },
      { label: "Party", icon: "party", attrs: ' data-party aria-label="Open party round" title="Party round"' },
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        const play = mk("div", { class: "ch-play", "data-play": "" }, board);
        const top = mk("div", { class: "ch-top" }, play);
        mk("span", { class: "ch-cat", "data-cat": "" }, top);
        mk("span", { class: "ch-round", "data-round": "" }, top);
        mk("div", { class: "ch-clues", "data-clues": "" }, play);
        mk("div", { class: "ch-options", "data-options": "" }, play);
        const row = mk("div", { class: "ch-row", "data-answer-row": "" }, play);
        mk("input", { class: "ch-input", "data-input": "", maxlength: "24", autocomplete: "off", autocapitalize: "characters", spellcheck: "false", placeholder: "type the answer", "aria-label": "Your answer" }, row);
        mk("button", { class: "ch-btn primary", type: "button", "data-act": "submit", text: "Guess" }, row);
        mk("div", { class: "ch-fb", "data-fb": "", "aria-live": "polite" }, play);
        const partyCard = mk("div", { class: "ch-party", "data-partycard": "", hidden: "" }, play);
        mk("div", { class: "ch-partyword", "data-partyword": "" }, partyCard);
        mk("div", { class: "ch-partymeta", "data-partymeta": "" }, partyCard);
        const partyBtns = mk("div", { class: "ch-partybtns" }, partyCard);
        mk("button", { class: "ch-btn warn", type: "button", "data-partyact": "pass", text: "Pass" }, partyBtns);
        mk("button", { class: "ch-btn good", type: "button", "data-partyact": "correct", text: "Correct" }, partyBtns);
        const bar = mk("div", { class: "ch-timebar", "aria-hidden": "true" }, play);
        mk("i", { "data-timebar": "" }, bar);
        return {};
      },
    },
    overlays: {
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheats-close",
        toggles: [
          { key: "cheat", value: "clue", label: "Reveal another clue" },
          { key: "cheat", value: "time", label: "Add 15 seconds" },
          { key: "cheat", value: "skip", label: "Skip this word" },
          { key: "cheat", value: "solve", label: "Solve this word" },
        ],
      },
      over: {
        title: '<span data-ovtitle>Level complete</span>',
        body: '<p data-ovscore></p><p data-ovsub></p>',
        note: "Campaign progress is saved in this browser",
        primary: "Next level", primaryAction: "next-level",
        actions: [{ label: "Replay", variant: "ghost", attrs: ' data-over-extra="1" data-act="retry-level"' }],
      },
      pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
          { title: "Campaign", items: [
            "100 handcrafted levels, then endless generated levels from 101+.",
            "The bot gives riddle clues. Type the answer or tap one of the four options.",
            "Reach the target number of correct words before the passes run out. Time running out counts as a pass.",
            "Wrong answers cost 5 seconds. Hint reveals another clue when the level allows it.",
            "Clearing a level fairly unlocks the next one. Cheats mark the session as assisted and do not unlock progress.",
          ] },
          { title: "Party round", items: [
            "Pass one phone around: the word is shown, everyone acts it out, and the holder guesses out loud.",
            "Tap Correct or Pass, or swipe right / left. Rounds last 30, 60 or 90 seconds.",
            "Party rounds never change campaign progress.",
          ] },
          { title: "Controls", items: [
            "Desktop: type + Enter, or 1-4 to pick an option. H help, C cheats, P pause, R restart, Esc close.",
          ] },
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      party: {
        title: "Party round",
        closeLabel: "Close", closeAction: "party-close",
        body: '<p>One phone, one group. The word is shown, everyone acts it out, and the holder guesses out loud. Tap <b>Correct</b> or <b>Pass</b>, or swipe right / left.</p><p>Pick a round length:</p><div class="ch-times"><button class="ch-btn" type="button" data-party-time="30">30s</button><button class="ch-btn primary" type="button" data-party-time="60">60s</button><button class="ch-btn" type="button" data-party-time="90">90s</button></div>',
        note: "Party rounds never change campaign progress",
      },
    },
  });

  /* ---------------- refs ---------------- */
  const $ = (selector) => root.querySelector(selector);
  const hud = {
    level: $('[data-hud="level"]'), time: $('[data-hud="time"]'),
    score: $('[data-hud="score"]'), target: $('[data-hud="target"]'), best: $('[data-hud="best"]'),
  };
  const statusEl = $("[data-status]"), roundEl = $("[data-round]");
  const catEls = Array.from(root.querySelectorAll("[data-cat]"));
  const passesEl = $("[data-passes]"), hintsEl = $("[data-hints]");
  const cluesEl = $("[data-clues]"), optionsEl = $("[data-options]"), answerRow = $("[data-answer-row]");
  const inputEl = $("[data-input]"), fbEl = $("[data-fb]"), timebarEl = $("[data-timebar]");
  const partyCard = $("[data-partycard]"), partyWordEl = $("[data-partyword]"), partyMetaEl = $("[data-partymeta]");
  const playEl = $("[data-play]");
  const hintBtn = $("[data-hint]"), passBtn = $("[data-pass]");
  const restartBtn = $("[data-restart]"), pauseBtnEl = $("[data-pause]");
  const ov = {
    cheat: $('[data-ov="cheat"]'), over: $('[data-ov="over"]'),
    pause: $('[data-ov="pause"]'), help: $('[data-ov="help"]'), party: $('[data-ov="party"]'),
  };
  const ovTitle = $("[data-ovtitle]"), ovScore = $("[data-ovscore]"), ovSub = $("[data-ovsub]");
  const ovOverNote = $('[data-ov="over"] .gui-note');
  const ovPrimary = $('[data-ov="over"] .gui-primary');
  const ovExtra = $("[data-over-extra]");

  /* ---------------- timer ---------------- */
  function frozen() { return paused || helpOpen || cheatsOpen || partyOpen; }
  function clearTick() { if (timerHandle) { clearInterval(timerHandle); timerHandle = null; } }
  function updateTimerUI() {
    const limit = state && state.limitMs ? state.limitMs : 1;
    const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
    hud.time.textContent = seconds + "s";
    if (timebarEl) {
      timebarEl.style.width = clamp((remainingMs / limit) * 100, 0, 100) + "%";
      timebarEl.classList.toggle("low", seconds <= 10);
    }
  }
  function tickTimer() {
    if (!state || state.phase !== "play" || frozen()) return;
    remainingMs = Math.max(0, deadline - Date.now());
    updateTimerUI();
    if (remainingMs <= 0) { clearTick(); onTimeUp(); }
  }
  function startTimer(ms) {
    clearTick();
    remainingMs = Math.max(0, ms);
    deadline = 0;
    updateTimerUI();
    if (frozen()) return;
    deadline = Date.now() + remainingMs;
    timerHandle = setInterval(tickTimer, 200);
  }
  function stopTimer() { clearTick(); }
  function freezeTimer() {
    if (!timerHandle) return;
    remainingMs = Math.max(0, deadline - Date.now());
    clearTick();
  }
  function resumeTimer() {
    if (timerHandle || !state || state.phase !== "play" || state.lock) return;
    deadline = Date.now() + remainingMs;
    timerHandle = setInterval(tickTimer, 200);
  }
  function syncFreeze() { if (frozen()) freezeTimer(); else resumeTimer(); }
  function addTime(ms) {
    remainingMs = Math.max(0, remainingMs + ms);
    if (!frozen()) deadline = Date.now() + remainingMs;
    updateTimerUI();
  }
  function after(ms, fn) {
    if (transitionHandle) clearTimeout(transitionHandle);
    const nonce = state ? state.nonce : 0;
    transitionHandle = setTimeout(() => {
      transitionHandle = null;
      if (!state || state.nonce !== nonce) return;
      if (frozen()) { after(ms, fn); return; }
      fn();
    }, ms);
  }

  /* ---------------- overlay / mode toggles ---------------- */
  function toggleHelp(on) {
    helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (helpOpen) { cheatsOpen = false; partyOpen = false; paused = false; }
    syncFreeze(); render();
  }
  function toggleCheats(on) {
    cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
    if (cheatsOpen) { helpOpen = false; partyOpen = false; paused = false; }
    syncFreeze(); render();
  }
  function toggleParty(on) {
    partyOpen = typeof on === "boolean" ? on : !partyOpen;
    if (partyOpen) { helpOpen = false; cheatsOpen = false; paused = false; }
    syncFreeze(); render();
  }
  function togglePause(on) {
    paused = typeof on === "boolean" ? on : !paused;
    if (paused) { helpOpen = false; cheatsOpen = false; partyOpen = false; }
    syncFreeze(); render();
  }
  function syncOverlays() {
    const over = Boolean(state && state.phase === "over");
    ov.over.hidden = !over || cheatsOpen || helpOpen || partyOpen || paused;
    ov.cheat.hidden = !cheatsOpen || helpOpen || partyOpen || paused;
    ov.pause.hidden = !paused || cheatsOpen || helpOpen || partyOpen;
    ov.help.hidden = !helpOpen;
    ov.party.hidden = !partyOpen || helpOpen || cheatsOpen || paused;
    if (pauseBtnEl) {
      const label = pauseBtnEl.querySelector(".gui-btn-label");
      if (label) label.textContent = paused ? "Resume" : "Pause";
      pauseBtnEl.setAttribute("aria-label", paused ? "Resume" : "Pause");
      pauseBtnEl.title = paused ? "Resume (P)" : "Pause (P)";
    }
  }

  /* ---------------- render ---------------- */
  function render() {
    if (!state) return;
    const party = state.mode === "party";
    const playing = state.phase === "play" && !state.lock && !frozen();
    const round = state.round;
    const word = party ? state.words[state.index % state.words.length] : round.word;

    hud.level.textContent = party ? "Party" : levelLabel(state.levelNum);
    hud.score.textContent = party ? String(state.partyScore) : String(state.correct);
    hud.target.textContent = party ? "free" : String(state.cfg.targetCorrect);
    hud.best.textContent = String(party ? (progress.partyBest | 0) : (progress.bestScore | 0));
    updateTimerUI();

    statusEl.textContent = state.phase === "over"
      ? (state.overKind === "party" ? "Round over" : state.overKind === "cleared" ? "Level cleared" : "Level failed")
      : party ? (frozen() ? "Paused" : "Act it out!") : (frozen() ? "Paused" : state.lock ? "Next word..." : "Your turn");
    for (const el of catEls) el.textContent = word ? (CATEGORIES[word.cat] ? CATEGORIES[word.cat].label : word.cat) : "\u2014";
    roundEl.textContent = party
      ? "Correct " + state.correctWords.length + " \u00b7 Passed " + state.passedWords.length
      : "Word " + (state.index + 1) + "/" + state.rounds.length;
    passesEl.textContent = party ? "free" : state.passes + "/" + state.cfg.passLimit;
    hintsEl.textContent = party ? "\u2014" : String(state.hintsLeft);

    cluesEl.hidden = party;
    optionsEl.hidden = party;
    answerRow.hidden = party;
    partyCard.hidden = !party;

    if (party) {
      partyWordEl.textContent = word.w;
      partyMetaEl.textContent = (CATEGORIES[word.cat] ? CATEGORIES[word.cat].label : word.cat) + " \u00b7 " + state.partyTime + "s round";
    } else {
      cluesEl.replaceChildren();
      round.clues.slice(0, state.cluesShown).forEach((text, index) => {
        const p = document.createElement("p");
        p.className = "ch-clue";
        const b = document.createElement("b");
        b.textContent = "Clue " + (index + 1) + ". ";
        p.append(b, document.createTextNode(text));
        cluesEl.appendChild(p);
      });

      optionsEl.replaceChildren();
      round.options.forEach((option, index) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ch-opt";
        btn.dataset.option = option.w;
        btn.textContent = (index + 1) + ". " + option.w;
        const wrong = state.wrongOptions.includes(option.w);
        if (wrong) btn.classList.add("ch-wrong");
        btn.disabled = !playing || wrong;
        optionsEl.appendChild(btn);
      });

      inputEl.disabled = !playing;
      inputEl.placeholder = playing ? "type the answer" : "\u2014";
      const guessBtn = $('[data-act="submit"]');
      if (guessBtn) guessBtn.disabled = !playing;
    }

    fbEl.textContent = state.fb ? state.fb.text : "";
    fbEl.className = "ch-fb" + (state.fb && state.fb.tone !== "info" ? " " + state.fb.tone : "");

    hintBtn.disabled = party || !playing || state.hintsLeft <= 0 || state.cluesShown >= round.clues.length;
    passBtn.disabled = party || !playing;
    restartBtn.disabled = false;

    if (state.phase === "over") {
      paused = false; cheatsOpen = false; partyOpen = false;
      if (party) {
        ovTitle.textContent = "Party round over";
        ovScore.textContent = "Score " + state.partyScore + " \u00b7 " + state.correctWords.length + " correct \u00b7 " + state.passedWords.length + " passed";
        ovSub.textContent = (state.correctWords.length
          ? "Guessed: " + state.correctWords.map((entry) => entry.w).join(", ")
          : "No words guessed this round - run it back!")
          + (state.passedWords.length ? " \u00b7 Passed: " + state.passedWords.map((entry) => entry.w).join(", ") : "");
        if (ovOverNote) ovOverNote.textContent = "Party rounds never change campaign progress.";
        if (ovPrimary) { ovPrimary.textContent = "Play again"; ovPrimary.dataset.act = "party-again"; }
        if (ovExtra) { ovExtra.hidden = false; ovExtra.textContent = "Back to campaign"; ovExtra.dataset.act = "party-back"; }
      } else {
        const cleared = state.overKind === "cleared";
        const milestone = cleared && state.levelNum === CAMPAIGN_LEVELS;
        ovTitle.textContent = cleared ? (milestone ? "Campaign complete!" : "Level cleared!") : "Level failed";
        ovScore.textContent = cleared
          ? "Level " + levelLabel(state.levelNum) + " cleared \u00b7 " + state.correct + "/" + state.cfg.targetCorrect + " correct"
          : "Target " + state.cfg.targetCorrect + " \u00b7 scored " + state.correct;
        ovSub.textContent = cleared
          ? (state.cheated ? "Cleared with cheats - progress was not saved." : "Campaign progress saved.")
          : "The last word was " + state.round.word.w + ". Retry - no progress was lost.";
        if (ovOverNote) ovOverNote.textContent = milestone
          ? "All 100 handcrafted levels cleared. Level 101+ is endless."
          : "Campaign progress is saved in this browser.";
        if (ovPrimary) { ovPrimary.textContent = cleared ? (milestone ? "Start endless" : "Next level") : "Retry level"; ovPrimary.dataset.act = cleared ? "next-level" : "retry-level"; }
        if (ovExtra) { ovExtra.hidden = !cleared; ovExtra.textContent = "Replay"; ovExtra.dataset.act = "retry-level"; }
      }
    } else if (ovExtra) {
      ovExtra.hidden = false;
      ovExtra.textContent = "Replay";
      ovExtra.dataset.act = "retry-level";
    }

    syncOverlays();
  }

  /* ---------------- timer expiry ---------------- */
  function onTimeUp() {
    if (!state || state.phase !== "play") return;
    if (state.mode === "party") { finishParty(); return; }
    campaignPass(true);
  }

  /* ---------------- campaign flow ---------------- */
  function startRound(index) {
    const round = state.rounds[index];
    state.index = index;
    state.round = round;
    state.cluesShown = 1;
    state.hintsLeft = Math.max(0, round.clues.length - 1);
    state.wrongOptions = [];
    state.lock = false;
    state.nonce = newNonce();
    state.limitMs = state.cfg.timerSec * 1000;
    state.fb = { tone: "info", text: index === 0 ? "Read the clue and guess the word" : "" };
    inputEl.value = "";
    render();
    startTimer(state.limitMs);
    if (!coarse && !frozen()) { try { inputEl.focus({ preventScroll: true }); } catch (error) { /* ignore */ } }
  }

  function loadLevel(levelNum) {
    stopTimer();
    if (transitionHandle) { clearTimeout(transitionHandle); transitionHandle = null; }
    paused = false; cheatsOpen = false; partyOpen = false;
    const n = clamp(Math.floor(levelNum) || 1, 1, MAX_LEVEL);
    const cfg = getLevel(n);
    const session = buildSession(cfg);
    state = {
      mode: "campaign", phase: "play", nonce: newNonce(),
      levelNum: n, cfg, rounds: session.rounds, index: 0, round: session.rounds[0],
      correct: 0, passes: 0, cluesShown: 1, hintsLeft: 0, wrongOptions: [],
      lock: false, cheated: false, overKind: null, fb: null,
      limitMs: cfg.timerSec * 1000,
    };
    startRound(0);
  }

  function nextRound() {
    if (!state) return;
    if (state.index + 1 >= state.rounds.length) { finishCampaign(false); return; }
    startRound(state.index + 1);
  }

  function finishCampaign(won) {
    if (!state) return;
    stopTimer();
    state.phase = "over";
    state.overKind = won ? "cleared" : "failed";
    state.lock = false;
    if (won && !state.cheated) {
      recordCampaignWin(progress, state.levelNum);
      progress.bestScore = Math.max(progress.bestScore | 0, state.correct);
      try { localStorage.setItem(META.bestKey, String(progress.bestScore)); } catch (error) { /* ignore */ }
      saveProgress(progress);
    }
    render();
  }

  function campaignCorrect() {
    if (!state || state.mode !== "campaign" || state.phase !== "play" || state.lock) return;
    state.lock = true;
    stopTimer();
    state.correct++;
    state.fb = { tone: "good", text: "Correct - " + state.round.word.w };
    render();
    const reached = state.correct >= state.cfg.targetCorrect;
    after(700, () => (reached ? finishCampaign(true) : nextRound()));
  }

  function campaignWrong(message, optionWord) {
    if (!state || state.lock) return;
    if (optionWord && !state.wrongOptions.includes(optionWord)) state.wrongOptions.push(optionWord);
    addTime(-WRONG_PENALTY_MS);
    state.fb = { tone: "bad", text: message + " (-5s)" };
    render();
  }

  function campaignPass(auto) {
    if (!state || state.mode !== "campaign" || state.phase !== "play" || state.lock) return;
    state.passes++;
    if (state.passes > state.cfg.passLimit) { finishCampaign(false); return; }
    state.lock = true;
    stopTimer();
    state.fb = { tone: "info", text: auto ? "Time's up - passed" : "Passed" };
    render();
    after(250, nextRound);
  }

  function submitGuess(value) {
    if (!state || state.mode !== "campaign" || state.phase !== "play" || state.lock) return;
    const guess = norm(value);
    if (!guess) return;
    if (guess === norm(state.round.word.w)) campaignCorrect();
    else campaignWrong("Not quite");
  }

  function chooseOption(word) {
    if (!state || state.mode !== "campaign" || state.phase !== "play" || state.lock) return;
    if (state.wrongOptions.includes(word)) return;
    if (word === state.round.word.w) campaignCorrect();
    else campaignWrong("Not quite", word);
  }

  function useHint() {
    if (!state || state.mode !== "campaign" || state.phase !== "play" || state.lock) return;
    if (state.hintsLeft <= 0 || state.cluesShown >= state.round.clues.length) return;
    state.hintsLeft--;
    state.cluesShown++;
    state.fb = { tone: "info", text: "Extra clue revealed" };
    render();
  }

  /* ---------------- party flow ---------------- */
  function startParty(seconds) {
    stopTimer();
    if (transitionHandle) { clearTimeout(transitionHandle); transitionHandle = null; }
    helpOpen = false; cheatsOpen = false; partyOpen = false; paused = false;
    const time = clamp(Math.floor(seconds) || DEFAULT_PARTY_TIME, 15, 180);
    state = {
      mode: "party", phase: "play", nonce: newNonce(),
      partyTime: time, limitMs: time * 1000,
      words: shuffleSeeded(ALL_WORDS, (Math.random() * 4294967296) >>> 0),
      index: 0, correctWords: [], passedWords: [], partyScore: 0,
      fb: { tone: "info", text: "Act it out - no talking!" },
    };
    render();
    startTimer(state.limitMs);
  }

  function partyNext(correct) {
    if (!state || state.mode !== "party" || state.phase !== "play" || frozen()) return;
    const word = state.words[state.index % state.words.length];
    if (correct) { state.correctWords.push(word); state.partyScore++; }
    else state.passedWords.push(word);
    state.index++;
    if (state.index % state.words.length === 0) {
      state.words = shuffleSeeded(ALL_WORDS, (Math.random() * 4294967296) >>> 0);
    }
    state.fb = { tone: correct ? "good" : "info", text: correct ? "Correct!" : "Passed" };
    render();
  }

  function finishParty() {
    if (!state) return;
    stopTimer();
    state.phase = "over";
    state.overKind = "party";
    progress.partyBest = Math.max(progress.partyBest | 0, state.partyScore);
    saveProgress(progress);
    render();
  }

  /* ---------------- cheats ---------------- */
  function applyCheat(kind) {
    if (!state || state.phase !== "play" || state.lock) return;
    if (state.mode !== "campaign") { state.fb = { tone: "info", text: "Cheats are for campaign levels" }; render(); return; }
    state.cheated = true;
    if (kind === "clue") {
      if (state.cluesShown >= state.round.clues.length) { state.fb = { tone: "info", text: "No more clues for this word" }; render(); return; }
      state.cluesShown++;
      state.fb = { tone: "info", text: "Cheat: extra clue" };
    } else if (kind === "time") {
      addTime(15000);
      state.fb = { tone: "info", text: "Cheat: +15 seconds" };
    } else if (kind === "skip") {
      state.lock = true;
      stopTimer();
      state.fb = { tone: "info", text: "Cheat: word skipped" };
      render();
      after(250, nextRound);
      return;
    } else if (kind === "solve") {
      state.lock = true;
      stopTimer();
      state.correct++;
      state.fb = { tone: "good", text: "Cheat: solved " + state.round.word.w };
      render();
      const reached = state.correct >= state.cfg.targetCorrect;
      after(400, () => (reached ? finishCampaign(true) : nextRound()));
      return;
    }
    render();
  }

  /* ---------------- campaign navigation ---------------- */
  function nextLevel() {
    if (!state) { loadLevel(resumeLevel(progress)); return; }
    if (state.mode === "party") { startParty(state.partyTime); return; }
    loadLevel(state.levelNum + 1);
  }
  function retryLevel() {
    if (!state) { loadLevel(resumeLevel(progress)); return; }
    if (state.mode === "party") { startParty(state.partyTime); return; }
    loadLevel(state.levelNum);
  }
  function backToCampaign() { loadLevel(resumeLevel(progress)); }
  function restartGame() {
    if (!state) { loadLevel(resumeLevel(progress)); return; }
    if (state.mode === "party") startParty(state.partyTime);
    else loadLevel(state.levelNum);
  }
  function activatePrimary() {
    if (!state) return;
    if (state.mode === "party") startParty(state.partyTime);
    else if (state.overKind === "cleared") nextLevel();
    else retryLevel();
  }

  /* ---------------- events ---------------- */
  function handleClick(event) {
    const target = event.target;
    if (!target || !target.closest) return;
    if (target.closest("[data-exit]")) { onExit(); return; }
    if (target.closest("[data-help]")) { toggleHelp(); return; }
    if (target.closest("[data-help-close]")) { toggleHelp(false); return; }
    if (target.closest("[data-cheats]")) { toggleCheats(); return; }
    if (target.closest("[data-cheats-close]")) { toggleCheats(false); return; }
    if (target.closest("[data-party-close]")) { toggleParty(false); return; }
    if (target.closest("[data-pause]")) { togglePause(); return; }
    if (target.closest("[data-resume]")) { togglePause(false); return; }
    if (target.closest("[data-restart]")) { restartGame(); return; }
    const partyTime = target.closest("[data-party-time]");
    if (partyTime) { startParty(Number(partyTime.dataset.partyTime) || DEFAULT_PARTY_TIME); return; }
    if (target.closest("[data-hint]")) { useHint(); return; }
    if (target.closest("[data-pass]")) { campaignPass(false); return; }
    if (target.closest("[data-party]")) { toggleParty(true); return; }
    const option = target.closest("[data-option]");
    if (option) { chooseOption(option.dataset.option); return; }
    const partyAct = target.closest("[data-partyact]");
    if (partyAct) { partyNext(partyAct.dataset.partyact === "correct"); return; }
    const cheat = target.closest("[data-cheat]");
    if (cheat) { if (cheatsOpen) applyCheat(cheat.dataset.cheat); return; }
    const action = target.closest("[data-act], [data-ui-action]");
    if (!action) return;
    const act = action.dataset.act || action.dataset.uiAction;
    if (act === "submit") submitGuess(inputEl.value);
    else if (act === "next-level") nextLevel();
    else if (act === "retry-level") retryLevel();
    else if (act === "party-again") startParty(state ? state.partyTime : DEFAULT_PARTY_TIME);
    else if (act === "party-back") backToCampaign();
    else if (act === "resume") togglePause(false);
    else if (act === "help-close") toggleHelp(false);
    else if (act === "cheats-close") toggleCheats(false);
    else if (act === "party-close") toggleParty(false);
  }

  function onInputKey(event) {
    if (event.key === "Enter") { event.preventDefault(); submitGuess(inputEl.value); }
    else if (event.key === "Escape") { event.preventDefault(); inputEl.blur(); }
  }

  function onDocKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target === inputEl) return; // input owns typing + its own Enter/Esc
    const key = event.key;
    const code = event.code || "";
    const is = (letter) => code === "Key" + letter || key === letter.toLowerCase() || key === letter.toUpperCase();
    if (is("H")) { event.preventDefault(); toggleHelp(); return; }
    if (is("C")) { event.preventDefault(); if (!helpOpen && !paused && !partyOpen) toggleCheats(); return; }
    if (is("P") || key === "Escape") {
      event.preventDefault();
      if (key === "Escape") {
        if (helpOpen) toggleHelp(false);
        else if (cheatsOpen) toggleCheats(false);
        else if (partyOpen) toggleParty(false);
        else if (paused) togglePause(false);
      } else togglePause();
      return;
    }
    if (is("R")) { event.preventDefault(); restartGame(); return; }
    if (!state || frozen()) return;
    if (state.phase === "over") {
      if (key === "Enter") { event.preventDefault(); activatePrimary(); }
      return;
    }
    if (state.mode === "party") {
      if (key === "ArrowRight") { event.preventDefault(); partyNext(true); }
      else if (key === "ArrowLeft") { event.preventDefault(); partyNext(false); }
      return;
    }
    if (/^[1-4]$/.test(key) && state.round) {
      const option = state.round.options[Number(key) - 1];
      if (option) { event.preventDefault(); chooseOption(option.w); }
    }
  }

  /* horizontal swipe for party mode */
  let swipeStart = null;
  function onPointerDown(event) {
    if (!state || state.mode !== "party" || state.phase !== "play" || frozen()) return;
    swipeStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
  }
  function onPointerUp(event) {
    if (!swipeStart || event.pointerId !== swipeStart.id) { swipeStart = null; return; }
    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
    partyNext(dx > 0);
  }

  root.addEventListener("click", handleClick);
  inputEl.addEventListener("keydown", onInputKey);
  document.addEventListener("keydown", onDocKey);
  playEl.addEventListener("pointerdown", onPointerDown);
  playEl.addEventListener("pointerup", onPointerUp);

  /* ---------------- boot ---------------- */
  loadLevel(resumeLevel(progress));

  return {
    destroy() {
      removeGameStyle(META.id);
      stopTimer();
      if (transitionHandle) clearTimeout(transitionHandle);
      root.removeEventListener("click", handleClick);
      inputEl.removeEventListener("keydown", onInputKey);
      document.removeEventListener("keydown", onDocKey);
      playEl.removeEventListener("pointerdown", onPointerDown);
      playEl.removeEventListener("pointerup", onPointerUp);
      root.replaceChildren();
    },
  };
}
