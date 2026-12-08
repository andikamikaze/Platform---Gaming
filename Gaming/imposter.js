/* ==== imposter.js ==== */
/*
  Imposter - social deduction party game (solo vs AI bots).
  Format template: export META + export mount(root, context).
  1. id META = nama file tanpa .js  -> "imposter"
  2. Setelah menaruh file ini, jalankan: node tools/build-games-manifest.mjs
  Campaign: 100 handcrafted levels (same file), endless generator from 101+.
  One level = one full match. The human plays with 3-9 bots: clues are given,
  the table discusses, everyone votes, and a caught imposter gets one last
  guess at the secret word.
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- imposter (.imp-) ---- */
.imp{color:var(--gui-ink);font:600 12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;-webkit-user-select:none;user-select:none}
.imp.game-fill>.imp-board[data-board]{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;width:100%;padding:56px 16px 16px;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft)}
.imp.game-fill>.imp-board[data-board] .gui-board-top{z-index:3}
.imp.game-fill>.imp-board[data-board] .gui-ov{z-index:4}
.imp.game-fill>.imp-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(72dvh,640px)}
.imp .gui-info .imp-chip b{color:var(--gui-accent)}
.imp-table{display:flex;flex-direction:column;gap:10px;flex:1 1 auto;min-height:0;overflow:auto;width:100%;max-width:860px;margin:0 auto}
.imp-secretbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);font-size:12px}
.imp-secretbar b{font-size:14px;letter-spacing:.03em}
.imp-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;background:var(--gui-accent-soft);color:var(--gui-accent);font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}
.imp-pill.imp{background:color-mix(in srgb,var(--gui-red) 16%,var(--gui-surface));color:var(--gui-red)}
.imp-seats{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:8px}
.imp-seat{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);font-size:11px;min-width:0}
.imp-seat.you{border-color:var(--gui-accent);box-shadow:inset 0 0 0 1px var(--gui-accent)}
.imp-seat.out{opacity:.42;text-decoration:line-through}
.imp-seat-n{display:flex;align-items:center;gap:6px;font-weight:800;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.imp-avatar{display:grid;place-items:center;flex:none;width:22px;height:22px;border-radius:50%;background:var(--gui-accent-soft);color:var(--gui-accent);font-size:10px;font-weight:900}
.imp-seat small{color:var(--gui-muted);font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.imp-feed{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);min-height:72px}
.imp-feed h4{margin:0 0 2px;font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--gui-muted)}
.imp-feed-row{display:flex;gap:8px;align-items:baseline;font-size:11px;line-height:1.35}
.imp-feed-row b{flex:none;color:var(--gui-accent);min-width:52px}
.imp-feed-row span{color:var(--gui-ink)}
.imp-feed-row em{margin-left:auto;flex:none;font-style:normal;font-size:9px;color:var(--gui-muted)}
.imp-empty{color:var(--gui-muted);font-size:11px}

/* Stage overlay content */
.imp-reveal{display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;padding:6px 0}
.imp-role{display:inline-flex;align-items:center;gap:8px;padding:8px 18px;border-radius:999px;font-size:16px;font-weight:900;letter-spacing:.12em;text-transform:uppercase}
.imp-role.crew{background:color-mix(in srgb,var(--gui-green) 15%,var(--gui-surface));color:var(--gui-green);border:1px solid color-mix(in srgb,var(--gui-green) 45%,var(--gui-line))}
.imp-role.imp{background:color-mix(in srgb,var(--gui-red) 15%,var(--gui-surface));color:var(--gui-red);border:1px solid color-mix(in srgb,var(--gui-red) 45%,var(--gui-line))}
.imp-secret{width:min(100%,340px);padding:12px;border:1px dashed var(--gui-line);border-radius:12px;background:var(--gui-surface-soft)}
.imp-secret small{display:block;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--gui-muted)}
.imp-secret strong{display:block;margin-top:2px;font-size:26px;line-height:1.15;color:var(--gui-ink);letter-spacing:.02em}
.imp-muted{margin:0;color:var(--gui-muted);font-size:11px;line-height:1.5;font-weight:600}
.imp-clue-list{display:flex;flex-direction:column;gap:6px;max-height:34dvh;overflow:auto;padding-right:2px}
.imp-clue{display:flex;gap:8px;align-items:baseline;padding:7px 9px;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface-soft);font-size:11px}
.imp-clue-name{flex:none;min-width:58px;font-weight:800;color:var(--gui-accent)}
.imp-clue-text{color:var(--gui-ink);line-height:1.35}
.imp-tag{margin-left:auto;flex:none;font-size:9px;letter-spacing:.04em;color:var(--gui-muted);text-transform:uppercase}
.imp-row{display:flex;gap:8px;align-items:stretch;flex-wrap:wrap}
.imp-input{flex:1 1 180px;min-width:0;padding:10px 12px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:13px}
.imp-input:focus{outline:2px solid var(--gui-accent);outline-offset:1px}
.imp-btn{flex:none;min-height:40px;padding:8px 16px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;cursor:pointer}
.imp-btn.primary{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
.imp-btn.danger{background:var(--gui-red);border-color:var(--gui-red);color:#fff}
.imp-btn:disabled{opacity:.45;cursor:not-allowed}
.imp-suggest{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px}
.imp-suggest button{padding:5px 9px;border:1px dashed var(--gui-line);border-radius:999px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:10px;cursor:pointer}
.imp-suggest button:hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent)}
.imp-chat{display:flex;flex-direction:column;gap:5px;max-height:30dvh;overflow:auto;padding:8px 10px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface-soft)}
.imp-line{font-size:11px;line-height:1.4;color:var(--gui-ink)}
.imp-line b{color:var(--gui-accent)}
.imp-timer{display:flex;align-items:center;gap:8px;font-size:10px;color:var(--gui-muted)}
.imp-timer .imp-bar{flex:1 1 auto;height:7px;border-radius:999px;background:var(--gui-line);overflow:hidden}
.imp-timer .imp-bar i{display:block;height:100%;width:100%;background:var(--gui-accent);transition:width .4s linear}
.imp-timer.low .imp-bar i{background:var(--gui-red)}
.imp-vote-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:8px;max-height:38dvh;overflow:auto;padding:2px}
.imp-vote{display:flex;flex-direction:column;gap:2px;align-items:flex-start;padding:8px 10px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:11px;text-align:left;cursor:pointer;min-width:0}
.imp-vote:hover:not(:disabled){border-color:var(--gui-accent)}
.imp-vote.on{border-color:var(--gui-accent);background:var(--gui-accent-soft);box-shadow:inset 0 0 0 1px var(--gui-accent)}
.imp-vote:disabled{opacity:.4;cursor:not-allowed}
.imp-vote b{font-size:12px}
.imp-vote small{color:var(--gui-muted);font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.imp-result{display:flex;flex-direction:column;gap:10px}
.imp-banner{padding:10px 12px;border-radius:10px;font-size:15px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;text-align:center}
.imp-banner.win{background:color-mix(in srgb,var(--gui-green) 16%,var(--gui-surface));color:var(--gui-green);border:1px solid color-mix(in srgb,var(--gui-green) 40%,var(--gui-line))}
.imp-banner.lose{background:color-mix(in srgb,var(--gui-red) 16%,var(--gui-surface));color:var(--gui-red);border:1px solid color-mix(in srgb,var(--gui-red) 40%,var(--gui-line))}
.imp-kv{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;font-size:11px}
.imp-kv dt{color:var(--gui-muted);text-transform:uppercase;letter-spacing:.05em;font-size:9px}
.imp-kv dd{margin:0;color:var(--gui-ink);font-weight:700}
.imp-log{display:flex;flex-direction:column;gap:4px;padding:8px 10px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface-soft);font-size:10px;color:var(--gui-muted);max-height:24dvh;overflow:auto}
.imp-log b{color:var(--gui-ink)}
.imp-note{font-size:10px;color:var(--gui-muted);line-height:1.4}
@media (max-width:640px){
.imp.game-fill>.imp-board[data-board]{padding:52px 10px 10px}
.imp-seats{grid-template-columns:repeat(auto-fill,minmax(104px,1fr))}
.imp-secret strong{font-size:22px}
.imp-btn{min-height:44px;flex:1 1 auto}
.imp-input{font-size:12px}
.imp-vote-grid{grid-template-columns:repeat(auto-fill,minmax(112px,1fr))}
}
@media (pointer:coarse){.imp-btn{min-height:44px}}
@media (prefers-reduced-motion:reduce){.imp *{transition-duration:.01ms!important}}
`;


export const META = {
    id: "imposter",
    name: "Imposter",
    category: "casual",
    catLabel: "Casual",
    desc: "Blend in, give clues, and vote out the liar. 100 campaign matches vs AI bots, then endless tables.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 20c0-7 5-12 12-12 5 0 9 3 11 7 2-4 6-7 11-7 7 0 12 5 12 12 0 11-10 18-18 18h-10C16 38 6 31 6 20z"/><path d="M16 20c2-2 5-2 7 0M34 20c-2-2-5-2-7 0"/><path d="M22 28c2 1 4 1 6 0"/></svg>',
    bg: ["#fecdd3", "#e11d48"],
    bestKey: "imposterCampaignV1",
};

/* ---------------- campaign / progress constants ---------------- */
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "imposterCampaignV1";
const PROGRESS_SCHEMA = 1;
const LEGACY_PROGRESS_KEYS = ["imposterBest", "imposterWins", "imposterProgress"];
const BOT_NAMES = ["Maya", "Bimo", "Nadia", "Rafi", "Sinta", "Dewa", "Laras", "Yoga", "Citra"];

/* Generic category bluffs. Imposters only know the category, so their clues
   sound like the category without proving they know the exact word. */
const CATEGORY_BLUFF = {
    Animals: ["it's an animal", "something in nature", "you might see it at a zoo", "it moves around", "a living creature", "common in the wild", "it has a habitat", "one of the classics"],
    Countries: ["it's a place", "somewhere on a map", "a nation", "people live there", "you might travel there", "it has a capital", "a well-known country", "far from here"],
    Cities: ["it's a city", "a busy place", "you could visit", "lots of people", "on a map somewhere", "a famous spot", "streets and buildings", "a travel stop"],
    "Famous People": ["a famous person", "known around the world", "in the history books", "people admire them", "a household name", "from another era", "they did something big", "you have heard of them"],
    Movies: ["a movie", "you have probably seen it", "a big screen classic", "popcorn material", "a famous scene", "from Hollywood", "a well-known title", "people quote it"],
    Music: ["music", "you have heard them", "a famous sound", "on the radio", "a stage performer", "a well-known act", "people sing along", "a classic playlist"],
    Professions: ["a job", "someone who works", "you might meet one", "a profession", "they help people", "trained for it", "a workplace role", "a common career"],
    Sports: ["a sport", "played for fun", "you might watch it", "there is a winner", "athletes compete", "rules and a field", "a popular game", "people cheer"],
    Vehicles: ["a vehicle", "it moves you", "you might ride in it", "wheels or wings", "on the road or sky", "a way to travel", "it has a driver", "common transport"],
    Fruits: ["a fruit", "something sweet", "you might eat it", "grows on a plant", "a healthy snack", "often in a bowl", "juicy and fresh", "a market favorite"],
    Vegetables: ["a vegetable", "something healthy", "you might eat it", "grows in a garden", "often cooked", "a dinner side", "fresh from the market", "a plant part"],
};

/* Safe bluffs: category-flavored but not tied to the hidden word. A clever
   imposter uses these to sound plausible without echoing a generic excuse. */
const SAFE_BLUFF = {
    Animals: ["four legs maybe", "varies by region", "ask a child"],
    Countries: ["has a border", "different hemisphere", "check the globe"],
    Cities: ["worth a walk", "has neighborhoods", "bring a camera"],
    "Famous People": ["left a mark", "from a different time", "worth a statue"],
    Movies: ["worth a rewatch", "grab snacks", "has a poster"],
    Music: ["has a beat", "one good chorus", "turn it up"],
    Professions: ["uses tools", "early mornings", "needs training"],
    Sports: ["needs practice", "there's a score", "bring a friend"],
    Vehicles: ["gets you there", "needs fuel", "has a seat"],
    Fruits: ["good in season", "you'd peel it maybe", "try one chilled"],
    Vegetables: ["try it roasted", "needs seasoning", "good in soup"],
};

/* ---------------- word bank (11 categories, 30 words each, difficulty 1-3) ---------------- */
const WORD_BANK = {
  Animals: [
    { w: "Lion", d: 1, c: ["mane and a roar", "king of the savanna"] },
    { w: "Elephant", d: 1, c: ["big ears and a trunk", "never forgets"] },
    { w: "Penguin", d: 1, c: ["tuxedo of the bird world", "waddles on ice"] },
    { w: "Dolphin", d: 1, c: ["clever ocean mammal", "clicks and leaps"] },
    { w: "Giraffe", d: 1, c: ["long neck, spotted coat", "tallest in the savanna"] },
    { w: "Tiger", d: 1, c: ["orange with black stripes", "big cat that swims"] },
    { w: "Monkey", d: 1, c: ["climbs and chatters", "loves bananas"] },
    { w: "Whale", d: 1, c: ["giant of the sea", "spouts water"] },
    { w: "Kangaroo", d: 1, c: ["pockets and big hops", "Australian jumper"] },
    { w: "Owl", d: 1, c: ["wide eyes at night", "hoots in the trees"] },
    { w: "Crocodile", d: 2, c: ["armored river reptile", "powerful jaw"] },
    { w: "Butterfly", d: 1, c: ["wings from a cocoon", "flutters flower to flower"] },
    { w: "Horse", d: 1, c: ["gallops and neighs", "ridden with a saddle"] },
    { w: "Shark", d: 2, c: ["fin above the water", "ocean predator"] },
    { w: "Panda", d: 1, c: ["black and white bamboo eater", "cuddly from China"] },
    { w: "Wolf", d: 2, c: ["howls in a pack", "wild cousin of the dog"] },
    { w: "Turtle", d: 1, c: ["carries its shell", "slow and steady"] },
    { w: "Eagle", d: 2, c: ["sharp eyes from above", "national bird of the USA"] },
    { w: "Frog", d: 1, c: ["jumps from lily pads", "croaks in ponds"] },
    { w: "Octopus", d: 2, c: ["eight arms in the sea", "squirts ink"] },
    { w: "Cheetah", d: 2, c: ["fastest land animal", "spotted sprinter"] },
    { w: "Hippo", d: 2, c: ["huge river grazer", "big mouth in the water"] },
    { w: "Parrot", d: 2, c: ["bright feathers, repeats words", "tropical talker"] },
    { w: "Snake", d: 1, c: ["slithers without legs", "some are venomous"] },
    { w: "Bee", d: 1, c: ["buzzes and pollinates", "makes honey"] },
    { w: "Fox", d: 2, c: ["sly and orange", "bushy tail"] },
    { w: "Koala", d: 2, c: ["sleeps in eucalyptus", "Australian pouch animal"] },
    { w: "Peacock", d: 2, c: ["fans a colorful tail", "proud display"] },
    { w: "Rhino", d: 2, c: ["horn on its nose", "thick gray hide"] },
    { w: "Jellyfish", d: 3, c: ["wobbly sea blob", "some sting"] },
  ],
  Countries: [
    { w: "Japan", d: 1, c: ["land of the rising sun", "sushi and cherry blossoms"] },
    { w: "Brazil", d: 1, c: ["Amazon and carnival", "Portuguese-speaking giant"] },
    { w: "Canada", d: 1, c: ["maple leaf", "polite northern neighbor"] },
    { w: "Egypt", d: 1, c: ["pyramids and the Nile", "pharaohs"] },
    { w: "India", d: 1, c: ["Taj Mahal", "spice and Bollywood"] },
    { w: "France", d: 1, c: ["Eiffel Tower", "wine and cheese"] },
    { w: "Australia", d: 1, c: ["kangaroos and the outback", "island continent"] },
    { w: "Mexico", d: 1, c: ["tacos and pyramids", "north of Central America"] },
    { w: "Italy", d: 1, c: ["boot-shaped country", "pasta and pizza"] },
    { w: "Kenya", d: 1, c: ["safari and the Great Rift", "Nairobi"] },
    { w: "Norway", d: 2, c: ["fjords and midnight sun", "Oslo"] },
    { w: "Thailand", d: 2, c: ["tuk-tuks and temples", "Bangkok"] },
    { w: "Argentina", d: 2, c: ["tango and pampas", "Buenos Aires"] },
    { w: "Spain", d: 2, c: ["flamenco and tapas", "Madrid"] },
    { w: "Turkey", d: 2, c: ["bridge between two continents", "Istanbul"] },
    { w: "Vietnam", d: 2, c: ["pho and lanterns", "Hanoi"] },
    { w: "Morocco", d: 2, c: ["souks and the Sahara", "Marrakesh"] },
    { w: "Chile", d: 2, c: ["long and thin on the map", "Santiago"] },
    { w: "Greece", d: 2, c: ["islands and ancient ruins", "Athens"] },
    { w: "Iceland", d: 2, c: ["geysers and glaciers", "Reykjavik"] },
    { w: "South Korea", d: 2, c: ["K-pop and kimchi", "Seoul"] },
    { w: "Nigeria", d: 2, c: ["Africa's most populous", "Lagos"] },
    { w: "Peru", d: 2, c: ["Machu Picchu", "Lima"] },
    { w: "Portugal", d: 2, c: ["explorers and port wine", "Lisbon"] },
    { w: "Philippines", d: 2, c: ["7,000+ islands", "Manila"] },
    { w: "Saudi Arabia", d: 3, c: ["desert and Mecca", "Riyadh"] },
    { w: "Sweden", d: 3, c: ["Vikings and flat-pack furniture", "Stockholm"] },
    { w: "Switzerland", d: 2, c: ["alps and neutrality", "Bern"] },
    { w: "Colombia", d: 3, c: ["coffee and emeralds", "Bogota"] },
    { w: "New Zealand", d: 3, c: ["kiwis and fjords", "Wellington"] },
  ],
  Cities: [
    { w: "Tokyo", d: 1, c: ["sushi and neon", "Japan's capital"] },
    { w: "Paris", d: 1, c: ["tower and croissants", "city of light"] },
    { w: "London", d: 1, c: ["Big Ben and tea", "capital of the UK"] },
    { w: "New York", d: 1, c: ["statue and skyscrapers", "city that never sleeps"] },
    { w: "Rome", d: 1, c: ["colosseum and pasta", "all roads lead here"] },
    { w: "Sydney", d: 1, c: ["opera house and harbor", "Australian city"] },
    { w: "Cairo", d: 1, c: ["pyramids nearby", "Egypt's capital"] },
    { w: "Rio de Janeiro", d: 1, c: ["carnival and beaches", "Christ statue"] },
    { w: "Istanbul", d: 2, c: ["bridge of two continents", "bazaars"] },
    { w: "Bangkok", d: 2, c: ["temples and tuk-tuks", "Thailand's capital"] },
    { w: "Barcelona", d: 2, c: ["Gaudi and beaches", "Catalan city"] },
    { w: "Berlin", d: 2, c: ["wall history", "Germany's capital"] },
    { w: "Dubai", d: 2, c: ["tall towers and desert", "UAE glitter"] },
    { w: "Hong Kong", d: 2, c: ["harbor skyline", "dim sum"] },
    { w: "Los Angeles", d: 2, c: ["movies and sunshine", "Hollywood"] },
    { w: "Madrid", d: 2, c: ["tapas and museums", "Spain's capital"] },
    { w: "Mexico City", d: 2, c: ["Aztec history", "capital of Mexico"] },
    { w: "Moscow", d: 2, c: ["Red Square", "Russia's capital"] },
    { w: "Mumbai", d: 2, c: ["Bollywood and street food", "India's financial hub"] },
    { w: "Nairobi", d: 2, c: ["safari gateway", "Kenya's capital"] },
    { w: "Seoul", d: 2, c: ["K-pop and palaces", "South Korea's capital"] },
    { w: "Singapore", d: 2, c: ["island city-state", "hawker centers"] },
    { w: "Toronto", d: 2, c: ["CN tower", "Canadian metropolis"] },
    { w: "Venice", d: 2, c: ["canals and gondolas", "sinking city"] },
    { w: "Amsterdam", d: 2, c: ["canals and bicycles", "Dutch capital"] },
    { w: "Chicago", d: 2, c: ["deep dish pizza", "windy city"] },
    { w: "Lisbon", d: 2, c: ["trams and tiles", "Portugal's capital"] },
    { w: "Prague", d: 2, c: ["castle and old square", "Czech capital"] },
    { w: "San Francisco", d: 2, c: ["golden gate", "tech hub"] },
    { w: "Cape Town", d: 3, c: ["table mountain", "South African port"] },
  ],
  "Famous People": [
    { w: "Albert Einstein", d: 1, c: ["theory of relativity", "wild white hair"] },
    { w: "Cleopatra", d: 2, c: ["last pharaoh of Egypt", "Nile queen"] },
    { w: "Leonardo da Vinci", d: 1, c: ["painted the Mona Lisa", "renaissance polymath"] },
    { w: "Marie Curie", d: 2, c: ["pioneered radioactivity research", "Nobel Prize in two sciences"] },
    { w: "Nelson Mandela", d: 2, c: ["ended apartheid", "South African president"] },
    { w: "William Shakespeare", d: 1, c: ["wrote Hamlet", "bard of Avon"] },
    { w: "Wolfgang Amadeus Mozart", d: 2, c: ["child prodigy composer", "wrote The Magic Flute"] },
    { w: "Napoleon Bonaparte", d: 2, c: ["French emperor", "Waterloo"] },
    { w: "Mahatma Gandhi", d: 2, c: ["nonviolent resistance", "led India's independence"] },
    { w: "Amelia Earhart", d: 2, c: ["aviation pioneer", "vanished over the Pacific"] },
    { w: "Steve Jobs", d: 1, c: ["co-founded Apple", "black turtleneck"] },
    { w: "Frida Kahlo", d: 2, c: ["self-portraits with flowers", "Mexican painter"] },
    { w: "Julius Caesar", d: 2, c: ["Roman general", "crossed the Rubicon"] },
    { w: "Ada Lovelace", d: 3, c: ["early computing visionary", "wrote the first algorithm"] },
    { w: "Martin Luther King Jr", d: 2, c: ["civil rights leader", "had a dream"] },
    { w: "Vincent van Gogh", d: 2, c: ["painted Starry Night", "cut off his ear"] },
    { w: "Confucius", d: 3, c: ["ancient Chinese philosopher", "teachings on harmony"] },
    { w: "Joan of Arc", d: 2, c: ["French maiden in battle", "burned at the stake"] },
    { w: "Nikola Tesla", d: 3, c: ["AC electricity pioneer", "rival of Edison"] },
    { w: "Queen Elizabeth II", d: 2, c: ["longest-reigning British monarch", "corgis"] },
    { w: "Bruce Lee", d: 2, c: ["martial arts icon", "Enter the Dragon"] },
    { w: "Malala Yousafzai", d: 3, c: ["youngest Nobel laureate", "advocates for girls' education"] },
    { w: "Genghis Khan", d: 3, c: ["founded a vast Asian empire", "Mongol leader"] },
    { w: "Charles Darwin", d: 2, c: ["evolution by natural selection", "voyage of the Beagle"] },
    { w: "Serena Williams", d: 2, c: ["tennis champion", "23 Grand Slam singles titles"] },
    { w: "Lionel Messi", d: 1, c: ["Argentine footballer", "World Cup winner"] },
    { w: "Oprah Winfrey", d: 2, c: ["talk show queen", "media mogul"] },
    { w: "Plato", d: 3, c: ["student of Socrates", "founded the Academy"] },
    { w: "Christopher Columbus", d: 2, c: ["sailed west in 1492", "Italian explorer"] },
    { w: "Rosa Parks", d: 3, c: ["refused to give up a bus seat", "civil rights icon"] },
  ],
  Movies: [
    { w: "Titanic", d: 1, c: ["shipwreck romance", "king of the world"] },
    { w: "The Lion King", d: 1, c: ["Simba's journey", "Hakuna Matata"] },
    { w: "Harry Potter", d: 1, c: ["boy wizard", "Hogwarts"] },
    { w: "Star Wars", d: 1, c: ["galaxy far away", "lightsabers"] },
    { w: "Jurassic Park", d: 1, c: ["dinosaurs run wild", "spared no expense"] },
    { w: "The Godfather", d: 2, c: ["Mafia family saga", "an offer he can't refuse"] },
    { w: "Toy Story", d: 1, c: ["toys come alive", "Woody and Buzz"] },
    { w: "Avatar", d: 1, c: ["blue aliens on Pandora", "giant box office"] },
    { w: "Frozen", d: 1, c: ["Let It Go", "sisters in Arendelle"] },
    { w: "The Matrix", d: 2, c: ["red pill or blue pill", "chosen hacker"] },
    { w: "Spider-Man", d: 1, c: ["web-slinger", "friendly neighborhood hero"] },
    { w: "Finding Nemo", d: 1, c: ["lost clownfish", "just keep swimming"] },
    { w: "The Wizard of Oz", d: 2, c: ["yellow brick road", "there's no place like home"] },
    { w: "Inception", d: 2, c: ["dream within a dream", "spinning top"] },
    { w: "Shrek", d: 1, c: ["ogre in a swamp", "fairy tale spoof"] },
    { w: "Black Panther", d: 2, c: ["Wakanda forever", "vibranium hero"] },
    { w: "Back to the Future", d: 2, c: ["DeLorean time machine", "88 miles per hour"] },
    { w: "The Dark Knight", d: 2, c: ["Joker's chaos", "Gotham caped crusader"] },
    { w: "Forrest Gump", d: 2, c: ["box of chocolates", "ran across America"] },
    { w: "Gladiator", d: 2, c: ["Roman arena revenge", "are you not entertained"] },
    { w: "Interstellar", d: 3, c: ["space travel and time", "love across dimensions"] },
    { w: "Jaws", d: 1, c: ["shark in the water", "bigger boat"] },
    { w: "Kung Fu Panda", d: 1, c: ["noodle-loving warrior", "skadoosh"] },
    { w: "La La Land", d: 3, c: ["jazz and dreams", "city of stars"] },
    { w: "Madagascar", d: 1, c: ["zoo escapees in Africa", "move it move it"] },
    { w: "Pirates of the Caribbean", d: 2, c: ["Jack Sparrow", "curse of the black pearl"] },
    { w: "Rocky", d: 2, c: ["boxing underdog", "training montage"] },
    { w: "The Avengers", d: 1, c: ["assembled heroes", "infinity stones"] },
    { w: "The Truman Show", d: 3, c: ["life on camera", "good morning, good evening"] },
    { w: "Up", d: 1, c: ["balloons lift a house", "old man and a scout"] },
  ],
  Music: [
    { w: "The Beatles", d: 1, c: ["British invasion", "Hey Jude"] },
    { w: "Michael Jackson", d: 1, c: ["moonwalk", "king of pop"] },
    { w: "Beyonce", d: 1, c: ["Queen Bey", "Destiny's Child"] },
    { w: "Wolfgang Amadeus Mozart", d: 2, c: ["classical prodigy", "Eine kleine Nachtmusik"] },
    { w: "Bob Marley", d: 2, c: ["reggae legend", "One Love"] },
    { w: "Taylor Swift", d: 1, c: ["eras tour", "writes breakup anthems"] },
    { w: "Ludwig van Beethoven", d: 2, c: ["deaf composer", "Ode to Joy"] },
    { w: "Elvis Presley", d: 1, c: ["king of rock and roll", "Graceland"] },
    { w: "Madonna", d: 2, c: ["material girl", "pop chameleon"] },
    { w: "Queen", d: 1, c: ["Bohemian Rhapsody", "Freddie Mercury"] },
    { w: "Nirvana", d: 2, c: ["grunge breakthrough", "Smells Like Teen Spirit"] },
    { w: "Adele", d: 1, c: ["British balladeer", "Hello"] },
    { w: "Ed Sheeran", d: 1, c: ["ginger songwriter", "Shape of You"] },
    { w: "Lady Gaga", d: 2, c: ["poker face", "meat dress"] },
    { w: "Johnny Cash", d: 2, c: ["man in black", "Folsom Prison"] },
    { w: "Daft Punk", d: 3, c: ["robot helmets", "Get Lucky"] },
    { w: "Rihanna", d: 2, c: ["Barbados pop star", "Umbrella"] },
    { w: "David Bowie", d: 2, c: ["Ziggy Stardust", "chameleon of rock"] },
    { w: "Aretha Franklin", d: 2, c: ["queen of soul", "Respect"] },
    { w: "Drake", d: 1, c: ["Toronto rapper", "Hotline Bling"] },
    { w: "Billie Eilish", d: 2, c: ["whispered pop", "Bad Guy"] },
    { w: "Louis Armstrong", d: 2, c: ["jazz trumpet", "What a Wonderful World"] },
    { w: "Pink Floyd", d: 2, c: ["psychedelic rock", "The Wall"] },
    { w: "Shakira", d: 2, c: ["hips don't lie", "Colombian singer"] },
    { w: "Bruno Mars", d: 2, c: ["Uptown Funk", "24K Magic"] },
    { w: "Whitney Houston", d: 2, c: ["powerhouse voice", "I Will Always Love You"] },
    { w: "Coldplay", d: 2, c: ["Yellow and Fix You", "British band"] },
    { w: "Eminem", d: 2, c: ["Rap God", "8 Mile"] },
    { w: "ABBA", d: 2, c: ["Dancing Queen", "Swedish supergroup"] },
    { w: "Kendrick Lamar", d: 3, c: ["Pulitzer-winning rapper", "To Pimp a Butterfly"] },
  ],
  Professions: [
    { w: "Doctor", d: 1, c: ["treats the sick", "white coat"] },
    { w: "Teacher", d: 1, c: ["runs a classroom", "grades papers"] },
    { w: "Chef", d: 1, c: ["rules the kitchen", "plates the food"] },
    { w: "Pilot", d: 1, c: ["flies the plane", "cockpit"] },
    { w: "Firefighter", d: 1, c: ["puts out flames", "red truck"] },
    { w: "Police Officer", d: 1, c: ["keeps the peace", "badge"] },
    { w: "Dentist", d: 1, c: ["checks teeth", "drill and mirror"] },
    { w: "Lawyer", d: 1, c: ["argues in court", "legal briefs"] },
    { w: "Engineer", d: 1, c: ["designs and builds", "calculations"] },
    { w: "Architect", d: 1, c: ["draws buildings", "blueprints"] },
    { w: "Farmer", d: 1, c: ["works the fields", "harvests crops"] },
    { w: "Photographer", d: 1, c: ["captures moments", "lens and light"] },
    { w: "Journalist", d: 1, c: ["chases the story", "byline"] },
    { w: "Nurse", d: 1, c: ["cares for patients", "hospital shifts"] },
    { w: "Electrician", d: 2, c: ["wires buildings", "deals with currents"] },
    { w: "Plumber", d: 2, c: ["fixes pipes", "wrench and drain"] },
    { w: "Astronaut", d: 1, c: ["travels beyond Earth", "space suit"] },
    { w: "Musician", d: 1, c: ["performs on stage", "plays an instrument"] },
    { w: "Actor", d: 1, c: ["performs a role", "on set"] },
    { w: "Scientist", d: 1, c: ["runs experiments", "lab coat"] },
    { w: "Barber", d: 1, c: ["cuts hair", "clippers and chair"] },
    { w: "Carpenter", d: 2, c: ["works with wood", "hammer and saw"] },
    { w: "Gardener", d: 1, c: ["tends plants", "green thumb"] },
    { w: "Lifeguard", d: 2, c: ["watches the pool", "whistle"] },
    { w: "Mechanic", d: 1, c: ["fixes engines", "under the hood"] },
    { w: "Pharmacist", d: 2, c: ["dispenses medicine", "counts pills"] },
    { w: "Judge", d: 2, c: ["hears the case", "gavel"] },
    { w: "Translator", d: 2, c: ["bridges languages", "converts meaning"] },
    { w: "Veterinarian", d: 2, c: ["treats animals", "clinic for pets"] },
    { w: "Waiter", d: 1, c: ["takes orders", "carries the tray"] },
  ],
  Sports: [
    { w: "Soccer", d: 1, c: ["world's game", "eleven a side"] },
    { w: "Basketball", d: 1, c: ["hoops and dribbles", "slam dunk"] },
    { w: "Tennis", d: 1, c: ["rackets and nets", "Wimbledon"] },
    { w: "Swimming", d: 1, c: ["strokes in water", "Olympic lanes"] },
    { w: "Cricket", d: 1, c: ["wickets and overs", "bat and ball"] },
    { w: "Baseball", d: 1, c: ["home runs", "diamond field"] },
    { w: "Golf", d: 1, c: ["clubs and greens", "hole in one"] },
    { w: "Boxing", d: 1, c: ["gloves in a ring", "knockout"] },
    { w: "Volleyball", d: 1, c: ["net and spikes", "beach version"] },
    { w: "Rugby", d: 1, c: ["oval ball and tackles", "scrum"] },
    { w: "Badminton", d: 1, c: ["shuttlecock", "light rackets"] },
    { w: "Table Tennis", d: 1, c: ["paddles and tiny ball", "ping pong"] },
    { w: "Marathon", d: 1, c: ["26.2 miles", "endurance race"] },
    { w: "Gymnastics", d: 2, c: ["flips and balance beams", "Olympic grace"] },
    { w: "Surfing", d: 1, c: ["rides waves", "board and ocean"] },
    { w: "Skiing", d: 1, c: ["down the slopes", "poles and snow"] },
    { w: "Ice Hockey", d: 1, c: ["skates and a puck", "Stanley Cup"] },
    { w: "Formula 1", d: 2, c: ["fastest cars on a circuit", "Grand Prix"] },
    { w: "Cycling", d: 1, c: ["two wheels and pedals", "Tour de France"] },
    { w: "Archery", d: 2, c: ["bows and targets", "bullseye"] },
    { w: "Fencing", d: 2, c: ["swords and masks", "parry and thrust"] },
    { w: "Rowing", d: 2, c: ["oars in sync", "eight-person shell"] },
    { w: "Wrestling", d: 2, c: ["grappling on a mat", "takedowns"] },
    { w: "Skateboarding", d: 1, c: ["board and tricks", "ollie"] },
    { w: "Climbing", d: 2, c: ["ropes and walls", "summit"] },
    { w: "Darts", d: 2, c: ["flight and board", "checkout"] },
    { w: "Bowling", d: 1, c: ["lanes and pins", "strike"] },
    { w: "Karate", d: 2, c: ["martial arts strikes", "belt ranks"] },
    { w: "Sailing", d: 2, c: ["wind in the sails", "regatta"] },
    { w: "Polo", d: 3, c: ["horses and mallets", "field sport"] },
  ],
  Vehicles: [
    { w: "Car", d: 1, c: ["four wheels and a wheel", "garage and highway"] },
    { w: "Bicycle", d: 1, c: ["two wheels and pedals", "no engine needed"] },
    { w: "Airplane", d: 1, c: ["wings in the sky", "airport and runway"] },
    { w: "Train", d: 1, c: ["rails and cars", "station platform"] },
    { w: "Boat", d: 1, c: ["floats on water", "dock and waves"] },
    { w: "Motorcycle", d: 1, c: ["two wheels, engine roar", "leather jacket"] },
    { w: "Bus", d: 1, c: ["many passengers", "stops and schedule"] },
    { w: "Helicopter", d: 1, c: ["spinning blades", "hovers"] },
    { w: "Submarine", d: 2, c: ["dives underwater", "periscope"] },
    { w: "Truck", d: 1, c: ["carries cargo", "big rig"] },
    { w: "Taxi", d: 1, c: ["metered ride", "yellow cab"] },
    { w: "Tram", d: 2, c: ["street rails", "electric city car"] },
    { w: "Scooter", d: 1, c: ["small and zippy", "kick or electric"] },
    { w: "Rocket", d: 1, c: ["leaves the atmosphere", "launch pad"] },
    { w: "Hot air balloon", d: 2, c: ["basket under a bubble", "drifts with wind"] },
    { w: "Yacht", d: 2, c: ["luxury on water", "marina"] },
    { w: "Skateboard", d: 1, c: ["deck and trucks", "kickflip"] },
    { w: "Ambulance", d: 1, c: ["siren and stretcher", "emergency"] },
    { w: "Fire truck", d: 1, c: ["ladder and hose", "red and loud"] },
    { w: "Tractor", d: 1, c: ["plows a field", "big rear wheels"] },
    { w: "Bulldozer", d: 2, c: ["pushes earth", "heavy blade"] },
    { w: "Jet ski", d: 2, c: ["fast on water", "handlebars"] },
    { w: "Ferry", d: 2, c: ["crosses the harbor", "car decks"] },
    { w: "Glider", d: 3, c: ["rides thermals", "towed to the sky"] },
    { w: "Hovercraft", d: 3, c: ["rides on air", "skirt and fan"] },
    { w: "Limousine", d: 2, c: ["long luxury ride", "prom night"] },
    { w: "Snowmobile", d: 2, c: ["tracks in snow", "skis and engine"] },
    { w: "Tank", d: 2, c: ["armored and tracked", "military"] },
    { w: "Canoe", d: 2, c: ["paddle-powered", "narrow hull"] },
    { w: "Space shuttle", d: 2, c: ["orbits and lands", "NASA"] },
  ],
  Fruits: [
    { w: "Apple", d: 1, c: ["crisp and red", "keeps the doctor away"] },
    { w: "Banana", d: 1, c: ["peels and curves", "monkey favorite"] },
    { w: "Orange", d: 1, c: ["citrus and round", "juice at breakfast"] },
    { w: "Strawberry", d: 1, c: ["seeds on the outside", "red and sweet"] },
    { w: "Mango", d: 1, c: ["tropical and golden", "sticky sweet"] },
    { w: "Pineapple", d: 1, c: ["spiky crown", "tropical tart"] },
    { w: "Watermelon", d: 1, c: ["green rind, red inside", "summer picnic"] },
    { w: "Grapes", d: 1, c: ["bunch on a vine", "wine source"] },
    { w: "Cherry", d: 1, c: ["pair on a stem", "bright red"] },
    { w: "Lemon", d: 1, c: ["sour and yellow", "goes in tea"] },
    { w: "Peach", d: 2, c: ["fuzzy skin", "stone inside"] },
    { w: "Pear", d: 1, c: ["bell-shaped", "green and juicy"] },
    { w: "Kiwi", d: 2, c: ["fuzzy brown skin", "green with tiny seeds"] },
    { w: "Coconut", d: 1, c: ["hard shell", "tropical water inside"] },
    { w: "Blueberry", d: 2, c: ["tiny and blue", "muffin favorite"] },
    { w: "Raspberry", d: 2, c: ["bumpy red clusters", "tart and sweet"] },
    { w: "Papaya", d: 2, c: ["orange flesh", "tropical seeds"] },
    { w: "Pomegranate", d: 2, c: ["jeweled seeds", "deep red"] },
    { w: "Avocado", d: 1, c: ["creamy green", "toast topping"] },
    { w: "Fig", d: 3, c: ["soft and seedy", "Mediterranean"] },
    { w: "Plum", d: 2, c: ["smooth purple", "stone fruit"] },
    { w: "Apricot", d: 2, c: ["small and golden", "dried version"] },
    { w: "Lime", d: 2, c: ["green citrus", "cocktail garnish"] },
    { w: "Grapefruit", d: 2, c: ["big citrus", "pink and bitter"] },
    { w: "Lychee", d: 3, c: ["rough shell", "sweet translucent flesh"] },
    { w: "Dragon fruit", d: 3, c: ["pink spiky skin", "white speckled inside"] },
    { w: "Passion fruit", d: 3, c: ["wrinkled purple", "tart seeds"] },
    { w: "Guava", d: 3, c: ["tropical and seedy", "pink inside"] },
    { w: "Cantaloupe", d: 2, c: ["orange melon", "netted rind"] },
    { w: "Cranberry", d: 2, c: ["tart little red", "Thanksgiving sauce"] },
  ],
  Vegetables: [
    { w: "Carrot", d: 1, c: ["orange and crunchy", "rabbit favorite"] },
    { w: "Broccoli", d: 1, c: ["green florets", "tree-like"] },
    { w: "Potato", d: 1, c: ["starchy tuber", "fries and mash"] },
    { w: "Onion", d: 1, c: ["layers and tears", "savory base"] },
    { w: "Tomato", d: 1, c: ["red and juicy", "salad staple"] },
    { w: "Cucumber", d: 1, c: ["green and crisp", "pickle source"] },
    { w: "Spinach", d: 1, c: ["leafy green", "Popeye's fuel"] },
    { w: "Pumpkin", d: 1, c: ["orange and round", "carved in autumn"] },
    { w: "Cauliflower", d: 2, c: ["white florets", "rice substitute"] },
    { w: "Bell pepper", d: 2, c: ["crunchy and colorful", "stuffed favorite"] },
    { w: "Cabbage", d: 2, c: ["layered leaves", "coleslaw base"] },
    { w: "Peas", d: 2, c: ["little green spheres", "pod family"] },
    { w: "Corn", d: 1, c: ["kernels on a cob", "popcorn source"] },
    { w: "Eggplant", d: 2, c: ["purple and glossy", "parmesan favorite"] },
    { w: "Lettuce", d: 1, c: ["leafy salad base", "crisp head"] },
    { w: "Mushroom", d: 2, c: ["fungus among us", "pizza topping"] },
    { w: "Beetroot", d: 2, c: ["deep red root", "turns everything pink"] },
    { w: "Radish", d: 2, c: ["small and peppery", "red and white"] },
    { w: "Asparagus", d: 2, c: ["spears in a bundle", "spring vegetable"] },
    { w: "Celery", d: 2, c: ["crunchy stalks", "peanut butter log"] },
    { w: "Garlic", d: 2, c: ["pungent cloves", "vampire repellent"] },
    { w: "Ginger", d: 2, c: ["knobby root", "spicy and warm"] },
    { w: "Zucchini", d: 2, c: ["green summer squash", "bread favorite"] },
    { w: "Sweet potato", d: 2, c: ["orange tuber", "marshmallow casserole"] },
    { w: "Green beans", d: 2, c: ["long and snappy", "casserole classic"] },
    { w: "Kale", d: 3, c: ["curly dark leaves", "smoothie green"] },
    { w: "Leek", d: 3, c: ["tall onion cousin", "soup base"] },
    { w: "Turnip", d: 3, c: ["purple and white root", "root cellar"] },
    { w: "Artichoke", d: 3, c: ["layered leaves", "dip favorite"] },
    { w: "Brussels sprout", d: 3, c: ["tiny cabbage lookalikes", "roasted favorite"] },
  ],
};

/* ---------------- campaign levels (100 handcrafted) ---------------- */
/* One level = one full match. botSkill 1-10 drives clue quality and vote
   accuracy; imposterCount 2 is only used with enough players; categoryPool
   narrows toward less common categories at higher levels. mods:
   humanImposter | noDiscussion | sharpBots | sloppyBots. */
const LEVELS = [
    { id: 1, name: "First Look", botCount: 3, botSkill: 1, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 20, mods: [] },
    { id: 2, name: "Two Faces", botCount: 3, botSkill: 1, imposterCount: 1, categoryPool: ["Animals", "Sports"], clueRounds: 1, discussionSec: 20, mods: [] },
    { id: 3, name: "Common Ground", botCount: 3, botSkill: 1, imposterCount: 1, categoryPool: ["Fruits", "Vegetables"], clueRounds: 1, discussionSec: 19, mods: [] },
    { id: 4, name: "The Quiet Table", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Animals", "Fruits", "Sports"], clueRounds: 1, discussionSec: 19, mods: [] },
    { id: 5, name: "Odd One Out", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Animals", "Professions"], clueRounds: 1, discussionSec: 19, mods: [] },
    { id: 6, name: "Straight Face", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Fruits", "Sports", "Vehicles"], clueRounds: 1, discussionSec: 18, mods: [] },
    { id: 7, name: "Wild Guess", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 18, mods: ["sloppyBots"] },
    { id: 8, name: "Read the Room", botCount: 3, botSkill: 1, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 18, mods: ["humanImposter"] },
    { id: 9, name: "Crossed Wires", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Sports", "Professions"], clueRounds: 1, discussionSec: 18, mods: [] },
    { id: 10, name: "First Vote", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Animals", "Fruits", "Sports"], clueRounds: 1, discussionSec: 18, mods: [] },
    { id: 11, name: "Mixed Signals", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Countries", "Cities"], clueRounds: 1, discussionSec: 17, mods: [] },
    { id: 12, name: "Loose Lips", botCount: 4, botSkill: 2, imposterCount: 1, categoryPool: ["Animals", "Movies"], clueRounds: 2, discussionSec: 17, mods: [] },
    { id: 13, name: "The Echo", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 17, mods: [] },
    { id: 14, name: "Too Specific", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Fruits", "Vehicles"], clueRounds: 1, discussionSec: 17, mods: [] },
    { id: 15, name: "Under the Table", botCount: 4, botSkill: 5, imposterCount: 1, categoryPool: ["Professions", "Sports"], clueRounds: 1, discussionSec: 16, mods: ["sloppyBots"] },
    { id: 16, name: "Side Eye", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Countries", "Famous People"], clueRounds: 1, discussionSec: 16, mods: [] },
    { id: 17, name: "Blank Stare", botCount: 4, botSkill: 2, imposterCount: 1, categoryPool: ["Animals", "Cities"], clueRounds: 1, discussionSec: 16, mods: ["humanImposter"] },
    { id: 18, name: "Overexplained", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 16, mods: [] },
    { id: 19, name: "The Mimic", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Fruits", "Vegetables"], clueRounds: 1, discussionSec: 16, mods: [] },
    { id: 20, name: "Split Vote", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Animals", "Countries", "Sports"], clueRounds: 1, discussionSec: 16, mods: [] },
    { id: 21, name: "Cold Read", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Cities", "Famous People"], clueRounds: 1, discussionSec: 15, mods: [] },
    { id: 22, name: "Warm Seat", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Movies", "Music", "Professions"], clueRounds: 1, discussionSec: 15, mods: [] },
    { id: 23, name: "Doubt Circle", botCount: 4, botSkill: 4, imposterCount: 1, categoryPool: ["Countries", "Cities"], clueRounds: 1, discussionSec: 15, mods: [] },
    { id: 24, name: "The Pause", botCount: 4, botSkill: 4, imposterCount: 1, categoryPool: ["Animals", "Vehicles"], clueRounds: 2, discussionSec: 15, mods: [] },
    { id: 25, name: "Fuzzy Logic", botCount: 4, botSkill: 5, imposterCount: 1, categoryPool: ["Fruits", "Vegetables"], clueRounds: 1, discussionSec: 15, mods: ["sloppyBots"] },
    { id: 26, name: "Narrow Eyes", botCount: 5, botSkill: 3, imposterCount: 1, categoryPool: ["Animals", "Movies"], clueRounds: 1, discussionSec: 15, mods: ["humanImposter"] },
    { id: 27, name: "Fast Talker", botCount: 4, botSkill: 4, imposterCount: 1, categoryPool: ["Sports", "Music"], clueRounds: 1, discussionSec: 14, mods: [] },
    { id: 28, name: "The Diplomat", botCount: 5, botSkill: 4, imposterCount: 1, categoryPool: ["Countries", "Famous People"], clueRounds: 1, discussionSec: 14, mods: [] },
    { id: 29, name: "Honest Mistake", botCount: 5, botSkill: 4, imposterCount: 1, categoryPool: ["Cities", "Professions"], clueRounds: 1, discussionSec: 14, mods: [] },
    { id: 30, name: "Table Talk", botCount: 5, botSkill: 4, imposterCount: 1, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 14, mods: ["noDiscussion"] },
    { id: 31, name: "Quiet Storm", botCount: 5, botSkill: 4, imposterCount: 1, categoryPool: ["Animals", "Vegetables"], clueRounds: 1, discussionSec: 13, mods: [] },
    { id: 32, name: "The Accuser", botCount: 5, botSkill: 4, imposterCount: 1, categoryPool: ["Fruits", "Countries"], clueRounds: 1, discussionSec: 13, mods: [] },
    { id: 33, name: "Defensive Play", botCount: 5, botSkill: 4, imposterCount: 1, categoryPool: ["Sports", "Vehicles"], clueRounds: 1, discussionSec: 13, mods: ["sloppyBots"] },
    { id: 34, name: "Soft Tell", botCount: 5, botSkill: 5, imposterCount: 1, categoryPool: ["Cities", "Movies"], clueRounds: 1, discussionSec: 13, mods: [] },
    { id: 35, name: "Hard Sell", botCount: 5, botSkill: 5, imposterCount: 1, categoryPool: ["Famous People", "Music"], clueRounds: 1, discussionSec: 13, mods: [] },
    { id: 36, name: "The Chorus", botCount: 5, botSkill: 5, imposterCount: 1, categoryPool: ["Animals", "Countries", "Professions"], clueRounds: 2, discussionSec: 13, mods: [] },
    { id: 37, name: "Copycat", botCount: 6, botSkill: 4, imposterCount: 1, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 12, mods: ["humanImposter"] },
    { id: 38, name: "Half Truth", botCount: 5, botSkill: 5, imposterCount: 1, categoryPool: ["Fruits", "Vegetables"], clueRounds: 1, discussionSec: 12, mods: [] },
    { id: 39, name: "Full Circle", botCount: 6, botSkill: 5, imposterCount: 1, categoryPool: ["Cities", "Famous People"], clueRounds: 1, discussionSec: 12, mods: [] },
    { id: 40, name: "Pressure Test", botCount: 6, botSkill: 5, imposterCount: 1, categoryPool: ["Animals", "Sports", "Vehicles"], clueRounds: 1, discussionSec: 12, mods: [] },
    { id: 41, name: "The Interrogation", botCount: 6, botSkill: 5, imposterCount: 1, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 11, mods: [] },
    { id: 42, name: "Cross Talk", botCount: 6, botSkill: 5, imposterCount: 1, categoryPool: ["Countries", "Cities"], clueRounds: 1, discussionSec: 11, mods: [] },
    { id: 43, name: "Dead Air", botCount: 6, botSkill: 5, imposterCount: 1, categoryPool: ["Famous People", "Professions"], clueRounds: 1, discussionSec: 11, mods: [] },
    { id: 44, name: "The Alibi", botCount: 6, botSkill: 4, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 11, mods: ["humanImposter"] },
    { id: 45, name: "Double Blind", botCount: 6, botSkill: 6, imposterCount: 1, categoryPool: ["Movies", "Music", "Sports"], clueRounds: 1, discussionSec: 11, mods: ["sharpBots"] },
    { id: 46, name: "Twin Shadows", botCount: 6, botSkill: 7, imposterCount: 2, categoryPool: ["Countries", "Cities"], clueRounds: 2, discussionSec: 11, mods: [] },
    { id: 47, name: "The Long Con", botCount: 6, botSkill: 6, imposterCount: 1, categoryPool: ["Famous People", "Movies"], clueRounds: 1, discussionSec: 10, mods: [] },
    { id: 48, name: "Split Focus", botCount: 6, botSkill: 6, imposterCount: 1, categoryPool: ["Music", "Professions"], clueRounds: 1, discussionSec: 10, mods: [] },
    { id: 49, name: "Two Tickets", botCount: 7, botSkill: 6, imposterCount: 2, categoryPool: ["Animals", "Vehicles"], clueRounds: 1, discussionSec: 10, mods: [] },
    { id: 50, name: "The Frame", botCount: 7, botSkill: 6, imposterCount: 2, categoryPool: ["Cities", "Famous People"], clueRounds: 1, discussionSec: 10, mods: [] },
    { id: 51, name: "Cold Case", botCount: 6, botSkill: 6, imposterCount: 1, categoryPool: ["Countries", "Movies"], clueRounds: 1, discussionSec: 10, mods: [] },
    { id: 52, name: "Silent Partner", botCount: 6, botSkill: 7, imposterCount: 1, categoryPool: ["Music", "Cities"], clueRounds: 1, discussionSec: 10, mods: [] },
    { id: 53, name: "The Handoff", botCount: 7, botSkill: 6, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 9, mods: ["humanImposter"] },
    { id: 54, name: "Bluff Call", botCount: 7, botSkill: 7, imposterCount: 1, categoryPool: ["Famous People", "Movies"], clueRounds: 1, discussionSec: 9, mods: [] },
    { id: 55, name: "Layered Lies", botCount: 7, botSkill: 7, imposterCount: 2, categoryPool: ["Countries", "Cities", "Music"], clueRounds: 1, discussionSec: 9, mods: [] },
    { id: 56, name: "The Decoy", botCount: 7, botSkill: 6, imposterCount: 1, categoryPool: ["Vegetables", "Professions"], clueRounds: 1, discussionSec: 9, mods: ["sloppyBots"] },
    { id: 57, name: "Quick Draw", botCount: 7, botSkill: 7, imposterCount: 1, categoryPool: ["Sports", "Vehicles"], clueRounds: 1, discussionSec: 9, mods: [] },
    { id: 58, name: "The Jury", botCount: 7, botSkill: 7, imposterCount: 1, categoryPool: ["Movies", "Famous People"], clueRounds: 1, discussionSec: 9, mods: ["noDiscussion"] },
    { id: 59, name: "Sharp Eyes", botCount: 7, botSkill: 8, imposterCount: 1, categoryPool: ["Cities", "Countries"], clueRounds: 1, discussionSec: 9, mods: [] },
    { id: 60, name: "Hung Vote", botCount: 8, botSkill: 7, imposterCount: 2, categoryPool: ["Animals", "Music"], clueRounds: 2, discussionSec: 9, mods: [] },
    { id: 61, name: "The Filter", botCount: 7, botSkill: 7, imposterCount: 1, categoryPool: ["Famous People", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 62, name: "Pattern Break", botCount: 8, botSkill: 7, imposterCount: 1, categoryPool: ["Fruits", "Animals"], clueRounds: 1, discussionSec: 8, mods: ["humanImposter"] },
    { id: 63, name: "The Outsider", botCount: 8, botSkill: 8, imposterCount: 1, categoryPool: ["Countries", "Cities"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 64, name: "Double Back", botCount: 8, botSkill: 8, imposterCount: 2, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 65, name: "The Whisper", botCount: 8, botSkill: 8, imposterCount: 1, categoryPool: ["Famous People", "Professions"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 66, name: "No Tell", botCount: 8, botSkill: 8, imposterCount: 1, categoryPool: ["Animals", "Vegetables"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 67, name: "The Anchor", botCount: 8, botSkill: 8, imposterCount: 1, categoryPool: ["Cities", "Sports"], clueRounds: 1, discussionSec: 8, mods: ["sharpBots"] },
    { id: 68, name: "Fault Line", botCount: 8, botSkill: 9, imposterCount: 1, categoryPool: ["Movies", "Countries"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 69, name: "Last Word", botCount: 8, botSkill: 8, imposterCount: 1, categoryPool: ["Music", "Famous People"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 70, name: "High Table", botCount: 8, botSkill: 9, imposterCount: 2, categoryPool: ["Cities", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 71, name: "The Veteran", botCount: 8, botSkill: 8, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 8, mods: ["humanImposter"] },
    { id: 72, name: "Mind Maze", botCount: 8, botSkill: 9, imposterCount: 1, categoryPool: ["Famous People", "Music"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 73, name: "The Perfect Clue", botCount: 9, botSkill: 8, imposterCount: 1, categoryPool: ["Movies", "Countries"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 74, name: "Glass House", botCount: 8, botSkill: 9, imposterCount: 1, categoryPool: ["Vegetables", "Professions"], clueRounds: 1, discussionSec: 8, mods: ["sloppyBots"] },
    { id: 75, name: "The Inquisitor", botCount: 9, botSkill: 9, imposterCount: 2, categoryPool: ["Cities", "Famous People"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 76, name: "Thin Ice", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Music", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 77, name: "The Final Read", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Countries", "Animals"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 78, name: "Checkmate", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Famous People", "Cities"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 79, name: "The Magician", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 8, mods: ["noDiscussion"] },
    { id: 80, name: "Deep Cover", botCount: 9, botSkill: 9, imposterCount: 2, categoryPool: ["Countries", "Cities"], clueRounds: 2, discussionSec: 8, mods: [] },
    { id: 81, name: "The Puppet", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 8, mods: ["humanImposter"] },
    { id: 82, name: "Smoke Screen", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Famous People", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 83, name: "The Collector", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Music", "Cities"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 84, name: "Blind Spot", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Vegetables", "Animals"], clueRounds: 1, discussionSec: 8, mods: ["humanImposter"] },
    { id: 85, name: "The Architect", botCount: 9, botSkill: 10, imposterCount: 2, categoryPool: ["Movies", "Famous People"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 86, name: "Vanishing Act", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Countries", "Music"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 87, name: "The Tightrope", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Cities", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 88, name: "Last Chance", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Famous People", "Countries"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 89, name: "The Oracle", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Music", "Animals"], clueRounds: 1, discussionSec: 8, mods: ["sharpBots"] },
    { id: 90, name: "Mastermind", botCount: 9, botSkill: 10, imposterCount: 2, categoryPool: ["Movies", "Cities"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 91, name: "The Ghost", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Famous People", "Music"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 92, name: "Endgame", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Countries", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 93, name: "Perfect Crime", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 8, mods: ["humanImposter"] },
    { id: 94, name: "The Long Night", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Cities", "Famous People"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 95, name: "Zero Doubt", botCount: 9, botSkill: 10, imposterCount: 2, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 96, name: "The Final Table", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Countries", "Cities"], clueRounds: 2, discussionSec: 8, mods: [] },
    { id: 97, name: "Close Call", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Famous People", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 98, name: "The Last Imposter", botCount: 9, botSkill: 10, imposterCount: 2, categoryPool: ["Music", "Animals"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 99, name: "Final Whistle", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Sports", "Cities"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 100, name: "Grand Finale", botCount: 9, botSkill: 10, imposterCount: 2, categoryPool: ["Famous People", "Movies", "Music"], clueRounds: 2, discussionSec: 8, mods: [] },
];

/* ---------------- seeded helpers ---------------- */
function clamp(value, lo, hi) { return Math.max(lo, Math.min(hi, value)); }
function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
        t += 0x6D2B79F5;
        let x = Math.imul(t ^ (t >>> 15), 1 | t);
        x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
        return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
}
function seededShuffle(arr, rng) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}
function pickFrom(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
function seedFor(n) { return (Math.imul(n >>> 0, 2654435761) ^ 0x9e3779b9) >>> 0; }

/* ---------------- level loading: static 1-100, generated 101+ ---------------- */
const LEVEL_BY_ID = new Map(LEVELS.map((level) => [level.id, level]));
const ALL_CATEGORIES = Object.keys(WORD_BANK);
function cloneLevel(level) {
    return { ...level, categoryPool: level.categoryPool.slice(), mods: level.mods.slice() };
}
function generateEndlessLevel(n) {
    const tier = Math.max(1, n - CAMPAIGN_LEVELS);
    const rng = mulberry32(seedFor(n));
    const botCount = Math.min(9, 4 + Math.floor(tier / 6));
    let botSkill = Math.min(10, 6 + Math.floor(tier / 10));
    const imposterCount = botCount + 1 >= 6 && tier % 3 === 0 ? 2 : 1;
    const categoryPool = seededShuffle(ALL_CATEGORIES, rng).slice(0, 3);
    const clueRounds = imposterCount === 2 || tier % 4 === 0 || tier % 7 === 0 ? 2 : 1;
    const discussionSec = Math.max(8, 16 - Math.floor(tier / 10));
    const mods = [];
    if (tier % 7 === 0) { mods.push("humanImposter"); botSkill = Math.max(4, botSkill - 2); }
    if (tier % 5 === 0) mods.push("sharpBots");
    return {
        id: n, name: `Endless ${tier}`, botCount, botSkill, imposterCount,
        categoryPool, clueRounds, discussionSec, mods, endless: true,
    };
}
function getLevel(n) {
    const num = Math.max(1, Math.floor(n));
    if (num <= CAMPAIGN_LEVELS) return cloneLevel(LEVEL_BY_ID.get(num) || LEVELS[0]);
    return generateEndlessLevel(num);
}
function levelLabel(n) {
    return n > CAMPAIGN_LEVELS ? `Endless ${n - CAMPAIGN_LEVELS}` : `${n}/${CAMPAIGN_LEVELS}`;
}

/* ---------------- match engine ---------------- */
function wordTierForLevel(level) {
    const n = level.id || 1;
    const scaled = n <= CAMPAIGN_LEVELS ? n : CAMPAIGN_LEVELS + Math.min(60, n - CAMPAIGN_LEVELS);
    return Math.min(3, 1 + Math.floor((scaled - 1) / 34));
}
function wordsForTier(category, tier) {
    const all = WORD_BANK[category] || [];
    const exact = all.filter((entry) => entry.d === tier);
    if (exact.length >= 6) return exact;
    const below = all.filter((entry) => entry.d <= tier);
    return below.length ? below : all;
}
function createGame(level, seed = level.id) {
    const rng = mulberry32(seedFor(seed));
    const category = pickFrom(rng, level.categoryPool.length ? level.categoryPool : ALL_CATEGORIES);
    const wordEntry = pickFrom(rng, wordsForTier(category, wordTierForLevel(level)));
    const players = [{ id: 0, name: "You", human: true, imposter: false, alive: true }];
    const names = seededShuffle(BOT_NAMES, rng).slice(0, level.botCount);
    names.forEach((name, i) => players.push({ id: i + 1, name, human: false, imposter: false, alive: true }));
    const imposterCount = Math.min(level.imposterCount, Math.max(1, Math.floor((players.length - 1) / 3)));
    const humanImposter = level.mods.includes("humanImposter") && imposterCount > 0;
    if (humanImposter) players[0].imposter = true;
    const botOrder = seededShuffle(players.slice(1), rng);
    for (let i = 0; i < imposterCount - (humanImposter ? 1 : 0); i++) botOrder[i].imposter = true;
    return {
        level, seed, rng, category,
        word: wordEntry.w, wordClues: wordEntry.c.slice(),
        players, imposterCount, humanImposter,
        round: 1, clueRound: 1,
        clues: [], usedTexts: [],
        ejected: [], voteHistory: [],
        outcome: null, winReason: "", pendingGuess: 0, cheated: false,
    };
}
function remainingImposters(game) {
    return game.players.filter((p) => p.alive && p.imposter).length;
}
function categoryBluff(game) {
    const pool = CATEGORY_BLUFF[game.category] || CATEGORY_BLUFF.Animals;
    const unused = pool.filter((text) => !game.usedTexts.includes(text));
    return pickFrom(game.rng, unused.length ? unused : pool);
}
function makeBotClue(game, player) {
    if (player.imposter) return { playerId: player.id, kind: "generic", text: categoryBluff(game) };
    const specificProb = clamp(0.62 + 0.035 * game.level.botSkill, 0.5, 0.97);
    if (game.rng() < specificProb) {
        const idx = (game.clueRound - 1) % game.wordClues.length;
        let text = game.wordClues[idx];
        if (game.usedTexts.includes(text)) text = game.wordClues[(idx + 1) % game.wordClues.length];
        return { playerId: player.id, kind: "specific", text };
    }
    return { playerId: player.id, kind: "generic", text: categoryBluff(game) };
}
function addClue(game, clue) {
    if (clue.round == null) clue.round = game.clueRound;
    game.clues.push(clue);
    if (!game.usedTexts.includes(clue.text)) game.usedTexts.push(clue.text);
}
function fillBotClues(game) {
    for (const player of game.players) {
        if (player.alive && !player.human) addClue(game, makeBotClue(game, player));
    }
}

/* Human clues are free text: compare their words with the stored word clues
   and the generic category bluffs to decide whether the table reads them as
   specific, generic or neutral. */
const STOPWORDS = new Set(["the", "and", "with", "from", "that", "this", "its", "for", "you", "your", "are", "was", "has", "have", "a", "an", "of", "in", "on", "at", "to", "or", "is", "it"]);
function tokensOf(text) {
    return String(text).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((token) => token.length > 2 && !STOPWORDS.has(token));
}
function classifyClue(text, game) {
    const tokens = tokensOf(text);
    const wordTokens = new Set(tokensOf([game.word, ...game.wordClues].join(" ")));
    const genericTokens = new Set(tokensOf((CATEGORY_BLUFF[game.category] || []).join(" ")));
    let wordHits = 0;
    let genericHits = 0;
    for (const token of tokens) {
        if (wordTokens.has(token)) wordHits++;
        if (genericTokens.has(token)) genericHits++;
    }
    if (wordHits > genericHits) return "specific";
    if (genericHits > wordHits) return "generic";
    return "neutral";
}
function clueWordCount(text) {
    return String(text || "").trim().split(/\s+/).filter(Boolean).length;
}
function clueProblem(text, game) {
    const trimmed = String(text || "").trim();
    if (!trimmed) return "Write a clue first.";
    if (clueWordCount(trimmed) > 3) return "Keep it to 3 words or fewer.";
    const human = game.players[0];
    if (!human.imposter) {
        const clueTokens = trimmed.toLowerCase().split(/\s+/);
        const wordParts = game.word.toLowerCase().split(/\s+/).filter((part) => part.length >= 2);
        if (wordParts.some((part) => clueTokens.includes(part))) {
            return "Do not use the secret word or part of it.";
        }
    }
    if (game.usedTexts.some((used) => used.toLowerCase() === trimmed.toLowerCase())) return "That clue was already used.";
    return "";
}
function suspicionScores(game) {
    const scores = {};
    for (const player of game.players) if (player.alive) scores[player.id] = 0;
    const seen = new Set();
    for (const clue of game.clues) {
        const base = clue.kind === "generic" ? 2 : clue.kind === "specific" ? -0.6 : 0.6;
        scores[clue.playerId] = (scores[clue.playerId] || 0) + base;
        if (seen.has(clue.text.toLowerCase())) scores[clue.playerId] += 1.5;
        seen.add(clue.text.toLowerCase());
    }
    return scores;
}
function topByScore(game, scores, excludeId) {
    const candidates = game.players.filter((p) => p.alive && p.id !== excludeId);
    if (!candidates.length) return null;
    const max = Math.max(...candidates.map((p) => scores[p.id] || 0));
    return pickFrom(game.rng, candidates.filter((p) => (scores[p.id] || 0) === max));
}
function topImposterByScore(game, scores) {
    const imposters = game.players.filter((p) => p.alive && p.imposter);
    if (!imposters.length) return null;
    const max = Math.max(...imposters.map((p) => scores[p.id] || 0));
    return pickFrom(game.rng, imposters.filter((p) => (scores[p.id] || 0) === max));
}
function botSkillValue(game) {
    let skill = game.level.botSkill;
    if (game.level.mods.includes("sharpBots")) skill += 1;
    if (game.level.mods.includes("sloppyBots")) skill -= 1;
    return clamp(skill, 1, 10);
}
function botVote(game, player, scores) {
    const alive = game.players.filter((p) => p.alive);
    if (player.imposter) {
        const crew = alive.filter((p) => !p.imposter && p.id !== player.id)
            .sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0));
        const target = crew[0] || alive.find((p) => p.id !== player.id);
        return target ? target.id : null;
    }
    const skill = botSkillValue(game);
    const accuracy = clamp(0.2 + 0.085 * skill, 0.22, 0.97);
    const imposter = topImposterByScore(game, scores);
    const top = topByScore(game, scores, player.id);
    if (imposter && game.rng() < accuracy) return imposter.id;
    if (top) return top.id;
    const others = alive.filter((p) => p.id !== player.id);
    return others.length ? pickFrom(game.rng, others).id : null;
}
function collectBotVotes(game, scores) {
    const votes = {};
    for (const player of game.players) if (player.alive && !player.human) votes[player.id] = botVote(game, player, scores);
    return votes;
}
function tallyVotes(votes, alive) {
    const counts = {};
    for (const player of alive) counts[player.id] = 0;
    for (const target of Object.values(votes)) {
        if (target != null && counts[target] !== undefined) counts[target]++;
    }
    const max = Math.max(0, ...Object.values(counts));
    const tied = Object.keys(counts).filter((id) => counts[id] === max).map(Number);
    return { counts, max, tied };
}
function botRunoffVote(game, player, candidates, scores) {
    const options = candidates.filter((id) => id !== player.id);
    if (!options.length) return candidates[0];
    if (player.imposter) {
        const crew = options.find((id) => !game.players[id].imposter);
        return crew ?? options[0];
    }
    const skill = botSkillValue(game);
    const imposterOptions = options.filter((id) => game.players[id].imposter);
    const top = options.slice().sort((a, b) => (scores[b] || 0) - (scores[a] || 0))[0];
    if (imposterOptions.length && game.rng() < clamp(0.18 + 0.07 * skill, 0.2, 0.95)) return imposterOptions[0];
    return top;
}
function runoffVotes(game, candidates, humanTarget, scores) {
    const votes = {};
    for (const player of game.players) {
        if (player.alive && !player.human) votes[player.id] = botRunoffVote(game, player, candidates, scores);
    }
    if (game.players[0].alive && humanTarget != null) votes[0] = humanTarget;
    return votes;
}
function ejectPlayer(game, id) {
    const player = game.players[id];
    player.alive = false;
    game.ejected.push(id);
    return player;
}
function resolveBotGuess(game, player) {
    const chance = clamp(0.02 + 0.012 * game.level.botSkill, 0.02, 0.16);
    const correct = game.rng() < chance;
    if (correct) {
        game.outcome = "imposters";
        game.winReason = "lastGuess";
    } else if (remainingImposters(game) === 0) {
        game.outcome = "crew";
        game.winReason = "caught";
    } else {
        nextRound(game);
    }
    return { correct, guess: game.word };
}
function resolveEjection(game, id) {
    const player = ejectPlayer(game, id);
    game.voteHistory.push({ round: game.round, ejected: id, imposter: player.imposter });
    if (!player.imposter) {
        game.outcome = "imposters";
        game.winReason = "innocent";
        return { ejected: player, needsGuess: false };
    }
    if (player.human) {
        game.pendingGuess = id;
        return { ejected: player, needsGuess: true };
    }
    return { ejected: player, needsGuess: false, guess: resolveBotGuess(game, player) };
}
function nextRound(game) {
    game.round++;
    game.clueRound = 1;
    game.clues = [];
}
function normalizeGuess(text) {
    return String(text || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function submitHumanGuess(game, text) {
    const correct = normalizeGuess(text) === normalizeGuess(game.word);
    game.pendingGuess = 0;
    if (correct) {
        game.outcome = "imposters";
        game.winReason = "lastGuess";
    } else if (remainingImposters(game) === 0) {
        game.outcome = "crew";
        game.winReason = "caught";
    } else {
        nextRound(game);
    }
    return correct;
}
function humanCrewTarget(game, scores) {
    const top = topByScore(game, scores, 0);
    if (top) return top.id;
    const others = game.players.filter((p) => p.alive && !p.human);
    return others.length ? others[0].id : null;
}
function humanImposterTarget(game, scores) {
    const crew = game.players.filter((p) => p.alive && !p.imposter && !p.human)
        .sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0));
    if (crew.length) return crew[0].id;
    const others = game.players.filter((p) => p.alive && !p.human);
    return others.length ? others[0].id : null;
}
function chooseHumanRunoff(game, candidates, scores) {
    const options = candidates.filter((id) => id !== 0);
    if (!options.length) return null;
    const human = game.players[0];
    if (!human.imposter) {
        const imposter = options.find((id) => game.players[id].imposter);
        if (imposter != null) return imposter;
    } else {
        const crew = options.find((id) => !game.players[id].imposter);
        if (crew != null) return crew;
    }
    return options.slice().sort((a, b) => (scores[b] || 0) - (scores[a] || 0))[0];
}

/* Reference simulation used by the campaign fairness check. The human plays
   the best available deduction: crew votes the most suspicious player,
   imposters frame the most suspicious crew, and a caught human imposter
   guesses from the number of specific clues heard. */
function simulateReferenceMatch(level, seed = level.id) {
    const game = createGame(cloneLevel(level), seed);
    const human = game.players[0];
    let guard = 0;
    while (!game.outcome && guard++ < 8) {
        game.clues = [];
        for (let clueRound = 1; clueRound <= game.level.clueRounds; clueRound++) {
            game.clueRound = clueRound;
            fillBotClues(game);
            if (human.alive) {
                const bluff = pickFrom(game.rng, SAFE_BLUFF[game.category] || ["depends on the day"]);
                const text = human.imposter
                    ? bluff
                    : game.wordClues[(clueRound - 1) % game.wordClues.length];
                addClue(game, { playerId: 0, kind: human.imposter ? classifyClue(text, game) : "specific", text });
            }
        }
        const scores = suspicionScores(game);
        const target = human.alive
            ? (human.imposter ? humanImposterTarget(game, scores) : humanCrewTarget(game, scores))
            : null;
        const votes = collectBotVotes(game, scores);
        if (target != null) votes[0] = target;
        const alive = game.players.filter((p) => p.alive);
        const first = tallyVotes(votes, alive);
        let ejectedId = first.tied.length === 1 ? first.tied[0] : null;
        if (ejectedId == null) {
            const humanRunoff = human.alive ? chooseHumanRunoff(game, first.tied, scores) : null;
            const second = tallyVotes(runoffVotes(game, first.tied, humanRunoff, scores), alive);
            if (second.tied.length === 1) ejectedId = second.tied[0];
            else { game.outcome = "imposters"; game.winReason = "doubleTie"; break; }
        }
        const result = resolveEjection(game, ejectedId);
        if (result.needsGuess) {
            const specific = game.clues.filter((clue) => clue.kind === "specific").length;
            const chance = clamp(0.2 + 0.1 * specific, 0.2, 0.85);
            if (game.rng() < chance) { game.outcome = "imposters"; game.winReason = "lastGuess"; }
            else if (remainingImposters(game) === 0) { game.outcome = "crew"; game.winReason = "caught"; }
            else nextRound(game);
            game.pendingGuess = 0;
        }
    }
    if (!game.outcome) game.outcome = "imposters";
    const humanWon = human.imposter ? game.outcome === "imposters" : game.outcome === "crew";
    return { outcome: game.outcome, humanWon, rounds: game.round, reason: game.winReason };
}

/* Bot-only continuation when the human imposter is already out but another
   imposter is still alive. */
function autoPlayBots(game) {
    let guard = 0;
    while (!game.outcome && guard++ < 8) {
        game.clues = [];
        for (let clueRound = 1; clueRound <= game.level.clueRounds; clueRound++) {
            game.clueRound = clueRound;
            fillBotClues(game);
        }
        const scores = suspicionScores(game);
        const votes = collectBotVotes(game, scores);
        const alive = game.players.filter((p) => p.alive);
        const first = tallyVotes(votes, alive);
        let ejectedId = first.tied.length === 1 ? first.tied[0] : null;
        if (ejectedId == null) {
            const second = tallyVotes(runoffVotes(game, first.tied, null, scores), alive);
            if (second.tied.length === 1) ejectedId = second.tied[0];
            else { game.outcome = "imposters"; game.winReason = "doubleTie"; break; }
        }
        resolveEjection(game, ejectedId);
    }
    if (!game.outcome) game.outcome = "imposters";
}

export { LEVELS, WORD_BANK, CATEGORY_BLUFF, getLevel, generateEndlessLevel, createGame, simulateReferenceMatch, autoPlayBots, clueProblem, classifyClue, submitHumanGuess, tallyVotes, suspicionScores };

/* ---------------- progress (versioned campaign save) ---------------- */
function defaultProgress() {
    return { schema: PROGRESS_SCHEMA, highestCleared: 0, endlessBest: CAMPAIGN_LEVELS };
}
function loadProgress() {
    try {
        for (const key of LEGACY_PROGRESS_KEYS) localStorage.removeItem(key);
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
        if (raw && raw.schema === PROGRESS_SCHEMA) {
            return {
                schema: PROGRESS_SCHEMA,
                highestCleared: clamp(raw.highestCleared | 0, 0, CAMPAIGN_LEVELS),
                endlessBest: Math.max(CAMPAIGN_LEVELS, raw.endlessBest | 0),
            };
        }
    } catch (error) { /* storage can be unavailable */ }
    return defaultProgress();
}
function saveProgress(progress) {
    try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({
            schema: PROGRESS_SCHEMA,
            highestCleared: clamp(progress.highestCleared | 0, 0, CAMPAIGN_LEVELS),
            endlessBest: Math.max(CAMPAIGN_LEVELS, progress.endlessBest | 0),
        }));
    } catch (error) { /* ignore */ }
}
function resumeLevel(progress) {
    if (progress.highestCleared >= CAMPAIGN_LEVELS) return Math.max(CAMPAIGN_LEVELS + 1, progress.endlessBest | 0);
    return clamp((progress.highestCleared | 0) + 1, 1, CAMPAIGN_LEVELS);
}
function bestLabel(progress) {
    if (progress.highestCleared >= CAMPAIGN_LEVELS) return `100+${Math.max(0, (progress.endlessBest | 0) - CAMPAIGN_LEVELS)}`;
    return String(progress.highestCleared | 0);
}

/* ---------------- mount ---------------- */
export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { onExit = () => { } } = context;
    let progress = loadProgress();
    let levelNum = resumeLevel(progress);
    let attempt = 0;
    let game = null;
    let phase = "reveal";
    let helpOpen = false;
    let cheatOpen = false;
    let paused = false;
    let cheatRevealWord = false;
    let cheatRevealImposters = false;
    let selectedVote = null;
    let runoffCandidates = null;
    let runoffSelection = null;
    let clueDraft = "";
    let clueDraftKind = "";
    let clueMessage = "";
    let guessDraft = "";
    let discussionLeft = 0;
    let discussionTick = 0;
    let matchRecorded = false;

    createGameShell(root, {
        prefix: "imp",
        category: "casual",
        hud: {
            values: {
                level: levelLabel(levelNum),
                score: String(progress.highestCleared | 0),
                best: bestLabel(progress),
                left: "4",
            },
        },
        info: [
            { raw: '<span class="gui-chip imp-chip">ROLE <b data-role>Crew</b></span>' },
            { raw: '<span class="gui-chip imp-chip">ROUND <b data-round>1</b></span>' },
            { raw: '<span class="gui-chip imp-chip">CATEGORY <b data-cat>Animals</b></span>' },
            { raw: '<span class="gui-chip"><i class="imp-pill" data-phase>Ready</i></span>' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const table = mk("div", { class: "imp-table" }, board);
                mk("div", { class: "imp-secretbar", "data-secretbar": "" }, table);
                mk("div", { class: "imp-seats", "data-seats": "" }, table);
                mk("div", { class: "imp-feed", "data-feed": "" }, table);
                return {};
            },
        },
        overlays: {
            stage: {
                title: '<span data-stage-title>Role</span>',
                body: '<div data-stage-body></div>',
                note: " ",
                primary: "Next", primaryAction: "stage-next",
            },
            over: {
                title: '<span data-over-title>Match over</span>',
                body: '<div data-over-body></div>',
                note: "Campaign progress is saved in this browser",
                primary: "Next level", primaryAction: "over-next",
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    { title: "Goal", items: [
                        "Most players are <b>Crew</b> and share one secret word. The <b>Imposter</b> only knows the category.",
                        "Crew win by voting out every imposter and surviving their last guess. Imposters win if an innocent is voted out, or if a caught imposter guesses the word.",
                    ] },
                    { title: "One match", items: [
                        "Everyone gives a one-word clue (three words max). Crew clues should prove you know the word without saying it. Imposters bluff.",
                        "Read the clues, discuss at the table, then vote. You cannot vote for yourself.",
                        "A tied vote goes to a runoff. If the runoff ties again, imposters win.",
                        "If an imposter is voted out they get one last guess at the secret word.",
                    ] },
                    { title: "Campaign", items: [
                        "100 handcrafted matches, then endless tables from level 101+.",
                        "Each level adds bots, sharper bots, shorter discussion or a second imposter. Some levels make you the imposter.",
                        "A fair win unlocks the next level. Progress is saved in this browser.",
                    ] },
                    { title: "Controls", items: [
                        '<span class="gui-kbd">H</span> help &middot; <span class="gui-kbd">C</span> cheats &middot; <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause &middot; <span class="gui-kbd">R</span> restart.',
                    ] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
            cheat: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheats-close",
                toggles: [
                    { key: "cheat", value: "word", label: "Reveal secret word" },
                    { key: "cheat", value: "imposters", label: "Reveal imposters" },
                    { key: "cheat", value: "crew", label: "Crew win now" },
                    { key: "cheat", value: "imp", label: "Imposters win now" },
                ],
            },
        },
    });

    const $ = (selector) => root.querySelector(selector);
    const stageOverlay = $('[data-ov="stage"]');
    const overOverlay = $('[data-ov="over"]');
    const helpOverlay = $('[data-ov="help"]');
    const cheatOverlay = $('[data-ov="cheat"]');
    const pauseOverlay = $('[data-ov="pause"]');
    const stageTitle = $("[data-stage-title]");
    const stageBody = $("[data-stage-body]");
    const stageButton = $('[data-ov="stage"] .gui-primary');
    const stageNote = $('[data-ov="stage"] .gui-note');
    const overTitle = $("[data-over-title]");
    const overBody = $("[data-over-body]");
    const overButton = $('[data-ov="over"] .gui-primary');
    const overNote = $('[data-ov="over"] .gui-note');
    const roleEl = $("[data-role]");
    const roundEl = $("[data-round]");
    const catEl = $("[data-cat]");
    const phaseEl = $("[data-phase]");
    const seatsEl = $("[data-seats]");
    const feedEl = $("[data-feed]");
    const secretbarEl = $("[data-secretbar]");
    const levelChip = $('[data-hud="level"]');
    const scoreChip = $('[data-hud="score"]');
    const bestChip = $('[data-hud="best"]');
    const leftChip = $('[data-hud="left"]');

    function esc(value) {
        return String(value ?? "").replace(/[&<>"']/g, (char) => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
        })[char]);
    }
    function playerName(id) {
        const player = game && game.players[id];
        return player ? player.name : "?";
    }
    function latestClue(id) {
        if (!game) return "";
        const list = game.clues.filter((clue) => clue.playerId === id);
        return list.length ? list[list.length - 1].text : "";
    }
    function human() { return game ? game.players[0] : null; }
    function humanWon() {
        if (!game || !game.outcome) return false;
        return human().imposter ? game.outcome === "imposters" : game.outcome === "crew";
    }
    function stopDiscussionTimer() {
        if (discussionTick) clearInterval(discussionTick);
        discussionTick = 0;
    }
    function recordClear(n) {
        if (n <= CAMPAIGN_LEVELS) {
            progress.highestCleared = Math.max(progress.highestCleared | 0, n);
        } else {
            progress.highestCleared = CAMPAIGN_LEVELS;
            progress.endlessBest = Math.max(progress.endlessBest | 0, n);
        }
        saveProgress(progress);
    }

    /* ---------------- overlays ---------------- */
    function syncOverlays() {
        const busy = helpOpen || cheatOpen || paused;
        if (stageOverlay) stageOverlay.hidden = busy || !game || phase === "result";
        if (overOverlay) overOverlay.hidden = busy || !game || phase !== "result";
        if (helpOverlay) helpOverlay.hidden = !helpOpen;
        if (cheatOverlay) cheatOverlay.hidden = !cheatOpen || helpOpen || paused;
        if (pauseOverlay) pauseOverlay.hidden = !paused || helpOpen || cheatOpen;
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        syncOverlays();
    }
    function toggleCheats(on) {
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) { helpOpen = false; paused = false; }
        syncOverlays();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { cheatOpen = false; helpOpen = false; }
        syncOverlays();
    }

    /* ---------------- stage / result content ---------------- */
    function setStage(title, body, options = {}) {
        if (!stageTitle || !stageBody || !stageButton) return;
        stageTitle.innerHTML = title;
        stageBody.innerHTML = body;
        stageButton.textContent = options.primary || "Next";
        stageButton.dataset.act = options.action || "stage-next";
        stageButton.disabled = Boolean(options.disabled);
        if (stageNote) stageNote.textContent = options.note || " ";
    }
    function setOver(title, body, options = {}) {
        if (!overTitle || !overBody || !overButton) return;
        overTitle.innerHTML = title;
        overBody.innerHTML = body;
        overButton.textContent = options.primary || "Next level";
        overButton.dataset.act = options.action || "next-level";
        if (overNote) overNote.textContent = options.note || "Campaign progress is saved in this browser";
    }
    function clueRows() {
        if (!game.clues.length) return '<span class="imp-empty">No clues yet.</span>';
        return game.clues.map((clue) => {
            const tag = clue.round ? `R${clue.round}` : "";
            return `<div class="imp-clue"><span class="imp-clue-name">${esc(playerName(clue.playerId))}</span><span class="imp-clue-text">${esc(clue.text)}</span><span class="imp-tag">${tag}</span></div>`;
        }).join("");
    }
    function genericSuggestion() {
        const pool = CATEGORY_BLUFF[game.category] || [];
        return pool.find((text) => !game.usedTexts.includes(text)) || pool[0] || "";
    }
    function clueOptions() {
        const me = human();
        if (me.imposter) {
            const safe = SAFE_BLUFF[game.category] || ["depends on the day"];
            const first = safe[(game.clueRound - 1) % safe.length];
            const second = safe[game.clueRound % safe.length];
            return [
                { text: first, kind: classifyClue(first, game) },
                { text: second, kind: classifyClue(second, game) },
                { text: genericSuggestion(), kind: "generic" },
            ].filter((option, index, list) => option.text && !game.usedTexts.includes(option.text)
                && list.findIndex((other) => other.text === option.text) === index);
        }
        const idx = (game.clueRound - 1) % game.wordClues.length;
        return [
            { text: game.wordClues[idx], kind: "specific" },
            { text: game.wordClues[(idx + 1) % game.wordClues.length], kind: "specific" },
            { text: genericSuggestion(), kind: "generic" },
        ].filter((option, index, list) => option.text && !game.usedTexts.includes(option.text)
            && list.findIndex((other) => other.text === option.text) === index);
    }
    function discussionLines() {
        const scores = suspicionScores(game);
        let top = null;
        let best = -Infinity;
        for (const player of game.players) {
            if (!player.alive) continue;
            const score = scores[player.id] || 0;
            if (score > best) { best = score; top = player; }
        }
        const lines = [];
        for (const bot of game.players.filter((player) => player.alive && !player.human).slice(0, 6)) {
            if (bot.imposter) {
                const crew = game.players.filter((player) => player.alive && !player.imposter && player.id !== bot.id);
                const target = crew[bot.id % Math.max(1, crew.length)];
                const jab = target ? (target.human ? "You sounded very sure of yourself." : `${target.name} sounded very sure of themselves.`) : "I have nothing yet.";
                lines.push(`<div class="imp-line"><b>${bot.name}:</b> ${jab}</div>`);
            } else if (top) {
                const read = top.human ? "Your clue felt a little thin." : `${top.name}'s clue felt a little thin.`;
                lines.push(`<div class="imp-line"><b>${bot.name}:</b> ${top.id === bot.id ? "I stand by my clue." : read}</div>`);
            }
        }
        if (!lines.length) lines.push('<div class="imp-line">The table is quiet...</div>');
        return lines.join("");
    }
    function timerHTML() {
        const total = Math.max(1, game.level.discussionSec);
        const pct = clamp((discussionLeft / total) * 100, 0, 100);
        return `<div class="imp-timer${discussionLeft <= 5 ? " low" : ""}" data-timer><span data-timer-label>${discussionLeft}s</span><span class="imp-bar"><i data-timer-bar style="width:${pct}%"></i></span></div>`;
    }
    function updateTimerUI() {
        const total = Math.max(1, game ? game.level.discussionSec : 1);
        const bar = $("[data-timer-bar]");
        const label = $("[data-timer-label]");
        const wrap = $("[data-timer]");
        if (bar) bar.style.width = `${clamp((discussionLeft / total) * 100, 0, 100)}%`;
        if (label) label.textContent = `${discussionLeft}s`;
        if (wrap) wrap.classList.toggle("low", discussionLeft <= 5);
    }
    function voteButtons(candidates) {
        const list = game.players.filter((player) => player.alive && !player.human && (!candidates || candidates.includes(player.id)));
        if (!list.length) return '<span class="imp-empty">No one left to vote for.</span>';
        return `<div class="imp-vote-grid">` + list.map((player) => {
            const on = candidates ? runoffSelection === player.id : selectedVote === player.id;
            const clue = latestClue(player.id);
            return `<button type="button" class="imp-vote${on ? " on" : ""}" data-vote="${player.id}"><b>${esc(player.name)}</b><small>${esc(clue || "no clue yet")}</small></button>`;
        }).join("") + "</div>";
    }
    function renderStage() {
        if (!game) return;
        if (phase === "reveal") {
            const me = human();
            if (me.imposter) {
                setStage("Your role", `<div class="imp-reveal">
                    <div class="imp-role imp">Imposter</div>
                    <p class="imp-muted">You do not know the secret word. You only know the category.</p>
                    <div class="imp-secret"><small>Category</small><strong>${game.category}</strong></div>
                    <p class="imp-muted">Bluff a clue, sound confident, and survive the vote. If you are caught, you get one last guess.</p>
                </div>`, { primary: "Start clues", action: "stage-next", note: "One full match = one campaign level" });
            } else {
                setStage("Your role", `<div class="imp-reveal">
                    <div class="imp-role crew">Crew</div>
                    <div class="imp-secret"><small>Your secret word</small><strong>${game.word}</strong></div>
                    <p class="imp-muted">Category: <b>${game.category}</b>. Give a clue that proves you know the word without saying it.</p>
                </div>`, { primary: "Start clues", action: "stage-next", note: "One full match = one campaign level" });
            }
            return;
        }
        if (phase === "clue") {
            const me = human();
            const already = game.clues.some((clue) => clue.playerId === 0 && clue.round === game.clueRound);
            const canClue = me.alive && !already;
            const suggestions = canClue ? clueOptions().map((option) =>
                `<button type="button" data-suggest="${esc(option.text)}" data-kind="${option.kind}">${esc(option.text)}</button>`).join("") : "";
            const turn = canClue
                ? `<div class="imp-row"><input class="imp-input" data-clue-input maxlength="42" autocomplete="off" spellcheck="false" placeholder="your clue (max 3 words)" value="${esc(clueDraft)}"><button type="button" class="imp-btn primary" data-act="give-clue">Give clue</button></div>
                   <div class="imp-suggest">${suggestions}</div>
                   <p class="imp-muted">${clueMessage || "Pick a suggestion or type your own. Crew clues should be specific; vague clues look suspicious."}</p>`
                : `<p class="imp-muted">${me.alive ? "Clue given. The table is waiting." : "You are out. The table continues."}</p>`;
            setStage(`Clue round ${game.clueRound}/${game.level.clueRounds}`,
                `<div class="imp-clue-list">${clueRows()}</div>${turn}`,
                { primary: canClue ? "Give clue" : "Continue", action: canClue ? "give-clue" : "stage-next", disabled: false, note: `Round ${game.round} · ${game.players.filter((p) => p.alive).length} alive` });
            return;
        }
        if (phase === "discussion") {
            setStage("Discussion", `<div class="imp-chat">${discussionLines()}</div>${timerHTML()}`,
                { primary: "Vote now", action: "vote-now", note: "Discuss the clues, then vote" });
            return;
        }
        if (phase === "vote") {
            setStage("Vote", voteButtons(null) + '<p class="imp-muted">You cannot vote for yourself.</p>',
                { primary: "Confirm vote", action: "confirm-vote", disabled: selectedVote == null, note: "Who is the imposter?" });
            return;
        }
        if (phase === "runoff") {
            const votable = (runoffCandidates || []).filter((id) => id !== 0);
            setStage("Runoff vote", voteButtons(runoffCandidates) + '<p class="imp-muted">The first vote tied. Vote again between the tied players.</p>',
                { primary: "Confirm runoff", action: "confirm-runoff", disabled: votable.length > 0 && runoffSelection == null, note: "A second tie means the imposters win" });
            return;
        }
        if (phase === "guess") {
            setStage("Last guess", `<p class="imp-muted">You were voted out. You get one last guess at the secret word.</p>
                <div class="imp-row"><input class="imp-input" data-guess-input maxlength="42" autocomplete="off" spellcheck="false" placeholder="your guess" value="${esc(guessDraft)}"><button type="button" class="imp-btn primary" data-act="submit-guess">Guess</button></div>
                <p class="imp-muted">Category: <b>${game.category}</b>. Use the clues you heard.</p>`,
                { primary: "Submit guess", action: "submit-guess", note: "Correct guess = imposters win" });
        }
    }
    function renderResult() {
        const me = human();
        const won = humanWon();
        const imposters = game.players.filter((player) => player.imposter).map((player) => player.name).join(", ");
        const reason = game.winReason === "innocent" ? "The table voted out an innocent. Imposters win."
            : game.winReason === "lastGuess" ? "The imposter guessed the secret word. Imposters win."
                : game.winReason === "caught" ? "The imposters were caught and could not guess the word. Crew wins."
                    : game.winReason === "doubleTie" ? "The vote tied twice. Imposters win."
                        : game.outcome === "crew" ? "Crew wins." : "Imposters win.";
        const history = game.voteHistory.map((vote) =>
            `<div><b>Round ${vote.round}</b> · ${playerName(vote.ejected)} was ejected ${vote.imposter ? "(imposter)" : "(innocent)"}</div>`).join("") || "<div>No votes recorded.</div>";
        const body = `<div class="imp-result">
            <div class="imp-banner ${won ? "win" : "lose"}">${won ? "You win" : "You lose"} · ${game.outcome === "crew" ? "Crew wins" : "Imposters win"}</div>
            <dl class="imp-kv">
                <dt>Secret word</dt><dd>${game.word}</dd>
                <dt>Category</dt><dd>${game.category}</dd>
                <dt>Imposters</dt><dd>${imposters}</dd>
                <dt>Your role</dt><dd>${me.imposter ? "Imposter" : "Crew"}</dd>
            </dl>
            <p class="imp-note">${reason}</p>
            <div class="imp-log">${history}</div>
        </div>`;
        const milestone = won && levelNum === CAMPAIGN_LEVELS;
        setOver(won ? "Victory" : "Defeat", body, {
            primary: won ? (milestone ? "Start endless" : "Next level") : "Retry level",
            action: won ? "next-level" : "retry-level",
            note: won ? (game.cheated ? "Cheats used: this win does not unlock progress." : milestone ? "All 100 handcrafted levels cleared. Level 101+ is endless." : "Campaign progress saved.") : "Retry this level for a new table.",
        });
    }
    function render() {
        if (!game) return;
        const me = human();
        if (roleEl) roleEl.textContent = me.imposter ? "Imposter" : "Crew";
        if (roundEl) roundEl.textContent = String(game.round);
        if (catEl) catEl.textContent = game.category;
        if (phaseEl) phaseEl.textContent = phase === "result" ? "Finished" : phase;
        if (levelChip) levelChip.textContent = levelLabel(levelNum);
        if (scoreChip) scoreChip.textContent = String(progress.highestCleared | 0);
        if (bestChip) bestChip.textContent = bestLabel(progress);
        if (leftChip) leftChip.textContent = String(game.players.filter((p) => p.alive).length);
        if (secretbarEl) {
            const showWord = !me.imposter || cheatRevealWord || game.outcome;
            secretbarEl.innerHTML = `<span class="imp-pill${me.imposter ? " imp" : ""}">${me.imposter ? "Imposter" : "Crew"}</span>
                <span>Category <b>${game.category}</b></span>
                <span>Secret word <b>${showWord ? game.word : "???"}</b></span>`;
        }
        if (seatsEl) {
            const reveal = Boolean(game.outcome) || cheatRevealImposters;
            seatsEl.innerHTML = game.players.map((player) => {
                const out = !player.alive;
                const role = reveal && player.imposter ? " · IMPOSTER" : "";
                return `<div class="imp-seat${player.human ? " you" : ""}${out ? " out" : ""}">
                    <span class="imp-seat-n"><i class="imp-avatar">${player.name.charAt(0)}</i>${player.name}${player.human ? " (you)" : ""}</span>
                    <small>${out ? "ejected" : "alive"}${role}</small>
                </div>`;
            }).join("");
        }
        if (feedEl) {
            feedEl.innerHTML = `<h4>Clues</h4>` + (game.clues.length ? game.clues.map((clue) =>
                `<div class="imp-feed-row"><b>${esc(playerName(clue.playerId))}</b><span>${esc(clue.text)}</span><em>R${clue.round || 1}</em></div>`).join("")
                : '<span class="imp-empty">No clues yet.</span>');
        }
        if (phase === "result") renderResult();
        else renderStage();
        syncOverlays();
    }

    /* ---------------- match flow ---------------- */
    function startMatch() {
        stopDiscussionTimer();
        matchRecorded = false;
        cheatRevealWord = false;
        cheatRevealImposters = false;
        selectedVote = null;
        runoffCandidates = null;
        runoffSelection = null;
        clueDraft = "";
        clueDraftKind = "";
        clueMessage = "";
        guessDraft = "";
        phase = "reveal";
        const level = getLevel(levelNum);
        game = createGame(level, level.id + attempt * 104729);
        render();
    }
    function startClues() {
        phase = "clue";
        game.clueRound = 1;
        game.clues = [];
        fillBotClues(game);
        clueMessage = "";
        render();
    }
    function nextClueRound() {
        if (game.clueRound < game.level.clueRounds) {
            game.clueRound++;
            fillBotClues(game);
            clueMessage = "";
            render();
        } else {
            startDiscussion();
        }
    }
    function submitClue() {
        const me = human();
        if (!me.alive) { nextClueRound(); return; }
        const text = clueDraft.trim();
        const problem = clueProblem(text, game);
        if (problem) { clueMessage = problem; render(); return; }
        const kind = clueDraftKind || classifyClue(text, game);
        addClue(game, { playerId: 0, kind, text });
        clueDraft = "";
        clueDraftKind = "";
        clueMessage = "";
        nextClueRound();
    }
    function startDiscussion() {
        stopDiscussionTimer();
        discussionLeft = game.level.mods.includes("noDiscussion") ? 0 : game.level.discussionSec;
        phase = "discussion";
        if (discussionLeft > 0) {
            discussionTick = setInterval(() => {
                if (helpOpen || cheatOpen || paused) return;
                discussionLeft = Math.max(0, discussionLeft - 1);
                updateTimerUI();
                if (discussionLeft <= 0) {
                    stopDiscussionTimer();
                    if (phase === "discussion") openVote();
                }
            }, 1000);
        }
        render();
    }
    function openVote() {
        stopDiscussionTimer();
        phase = "vote";
        selectedVote = null;
        render();
    }
    function confirmVote() {
        if (selectedVote == null) return;
        const scores = suspicionScores(game);
        const votes = collectBotVotes(game, scores);
        votes[0] = selectedVote;
        const alive = game.players.filter((player) => player.alive);
        const first = tallyVotes(votes, alive);
        if (first.tied.length === 1) {
            resolveAndContinue(first.tied[0]);
            return;
        }
        runoffCandidates = first.tied;
        runoffSelection = null;
        phase = "runoff";
        render();
    }
    function confirmRunoff() {
        const votable = (runoffCandidates || []).filter((id) => id !== 0);
        if (votable.length && runoffSelection == null) return;
        const scores = suspicionScores(game);
        const alive = game.players.filter((player) => player.alive);
        const second = tallyVotes(runoffVotes(game, runoffCandidates, runoffSelection, scores), alive);
        if (second.tied.length === 1) resolveAndContinue(second.tied[0]);
        else {
            game.outcome = "imposters";
            game.winReason = "doubleTie";
            finishMatch();
        }
    }
    function resolveAndContinue(id) {
        const result = resolveEjection(game, id);
        if (result.needsGuess) {
            phase = "guess";
            guessDraft = "";
            render();
            return;
        }
        if (game.outcome) { finishMatch(); return; }
        phase = "clue";
        game.clueRound = 1;
        game.clues = [];
        fillBotClues(game);
        render();
    }
    function submitGuess() {
        if (!guessDraft.trim()) return;
        submitHumanGuess(game, guessDraft);
        guessDraft = "";
        if (game.outcome) { finishMatch(); return; }
        if (!human().alive) {
            autoPlayBots(game);
            finishMatch();
            return;
        }
        phase = "clue";
        game.clueRound = 1;
        game.clues = [];
        fillBotClues(game);
        render();
    }
    function finishMatch() {
        if (phase === "result") return;
        phase = "result";
        stopDiscussionTimer();
        if (humanWon() && !game.cheated && !matchRecorded) {
            matchRecorded = true;
            recordClear(levelNum);
        }
        render();
    }
    function nextLevel() {
        levelNum = Math.max(1, levelNum + 1);
        attempt = 0;
        startMatch();
    }
    function retryLevel() {
        attempt++;
        startMatch();
    }
    function applyCheat(id) {
        if (!game) return;
        if (id === "word") { game.cheated = true; cheatRevealWord = true; render(); }
        else if (id === "imposters") { game.cheated = true; cheatRevealImposters = true; render(); }
        else if (id === "crew") { game.cheated = true; game.outcome = "crew"; game.winReason = "cheat"; finishMatch(); }
        else if (id === "imp") { game.cheated = true; game.outcome = "imposters"; game.winReason = "cheat"; finishMatch(); }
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
        if (target.closest("[data-pause]")) { togglePause(); return; }
        if (target.closest("[data-resume]")) { togglePause(false); return; }
        if (target.closest("[data-restart]")) { retryLevel(); return; }
        const cheat = target.closest("[data-cheat]");
        if (cheat) { applyCheat(cheat.dataset.cheat); return; }
        const suggest = target.closest("[data-suggest]");
        if (suggest) {
            clueDraft = suggest.dataset.suggest || "";
            clueDraftKind = suggest.dataset.kind || "";
            render();
            const input = $("[data-clue-input]");
            if (input) { try { input.focus({ preventScroll: true }); input.setSelectionRange(input.value.length, input.value.length); } catch (error) { } }
            return;
        }
        const vote = target.closest("[data-vote]");
        if (vote) {
            if (phase === "runoff") runoffSelection = Number(vote.dataset.vote);
            else selectedVote = Number(vote.dataset.vote);
            render();
            return;
        }
        const action = target.closest("[data-act]");
        if (!action) return;
        const kind = action.dataset.act;
        if (kind === "stage-next") {
            if (phase === "reveal") startClues();
            else if (phase === "clue") nextClueRound();
        } else if (kind === "give-clue") submitClue();
        else if (kind === "vote-now") openVote();
        else if (kind === "confirm-vote") confirmVote();
        else if (kind === "confirm-runoff") confirmRunoff();
        else if (kind === "submit-guess") submitGuess();
        else if (kind === "next-level") nextLevel();
        else if (kind === "retry-level") retryLevel();
    }
    function handleInput(event) {
        const target = event.target;
        if (!target || !target.matches) return;
        if (target.matches("[data-clue-input]")) { clueDraft = target.value; clueDraftKind = ""; }
        else if (target.matches("[data-guess-input]")) { guessDraft = target.value; }
    }
    function handleKeyDown(event) {
        const target = event.target;
        if (target && target.matches && target.matches("[data-clue-input]")) {
            if (event.key === "Enter") { event.preventDefault(); submitClue(); }
            return;
        }
        if (target && target.matches && target.matches("[data-guess-input]")) {
            if (event.key === "Enter") { event.preventDefault(); submitGuess(); }
            return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const key = String(event.key || "").toLowerCase();
        if (key === "h") { event.preventDefault(); toggleHelp(); }
        else if (key === "c") { event.preventDefault(); if (!helpOpen && !paused) toggleCheats(); }
        else if (key === "p") { event.preventDefault(); togglePause(); }
        else if (key === "escape") {
            event.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (paused) togglePause(false);
        } else if (key === "r") { event.preventDefault(); retryLevel(); }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("input", handleInput);
    document.addEventListener("keydown", handleKeyDown);

    startMatch();

    return {
        destroy() {
            stopDiscussionTimer();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("input", handleInput);
            document.removeEventListener("keydown", handleKeyDown);
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}
