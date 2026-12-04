/* ==== GAME: crossword-mini.js ==== */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- crossword-mini (.cw-) ---- */
/* Tiga warna utama â€” ubah di sini:
   (1) --cw-active       : warna sel & clue aktif
   (2) --cw-crossword-bg : background kotak crossword
   (3) --cw-game-bg      : background area game / kotak hitam */
.cw{--cw-active:#4f6bed;--cw-crossword-bg:#ffffff;--cw-game-bg:#e9edf6;font-variant-numeric:tabular-nums}
:root[data-theme="dark"] .cw{--cw-active:#5b8cff;--cw-crossword-bg:#2c3a56;--cw-game-bg:#0d1422}
.cw.game-fill>.cw-board[data-board]{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;aspect-ratio:auto;padding:58px 12px 12px;border:1px solid var(--gui-line);border-radius:12px;background:var(--cw-game-bg);overflow:hidden}
.cw.game-fill>.cw-board[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.cw [data-board] .gui-board-top{z-index:3}
.cw [data-board] .gui-ov{z-index:4}
.cw-wrap{display:flex;flex-direction:column;gap:12px;flex:1 1 auto;min-height:0;width:100%}
.cw-main{display:flex;align-items:flex-start;gap:18px;flex:1 1 auto;min-height:0;min-width:0}
.cw-gridwrap{flex:0 1 min(52%,420px);min-width:0;display:flex;align-items:center;justify-content:center}
.cw-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));grid-template-rows:repeat(5,minmax(0,1fr));gap:4px;width:min(100%,420px);aspect-ratio:1;padding:6px;border:1px solid var(--gui-line);border-radius:12px;background:var(--cw-game-bg);box-shadow:0 6px 18px rgba(0,0,0,.18);touch-action:manipulation;user-select:none}
.cw-cell{position:relative;display:grid;place-items:center;min-width:0;min-height:0;border:1px solid color-mix(in srgb,var(--cw-crossword-bg) 80%,var(--gui-ink));border-radius:7px;background:var(--cw-crossword-bg);color:var(--gui-ink);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:clamp(18px,4.4vw,30px);font-weight:700;line-height:1;cursor:pointer;transition:background .12s,border-color .12s}
.cw-cell.black{background:var(--cw-game-bg);border-color:transparent;cursor:default;box-shadow:none}
.cw-cell.word{background:color-mix(in srgb,var(--cw-crossword-bg) 78%,var(--cw-active))}
.cw-cell.sel{z-index:2;background:var(--cw-active);border-color:var(--cw-active);color:var(--gui-on-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--cw-active) 35%,transparent)}
.cw-cell.bad{animation:cw-bad .6s ease-out}
@keyframes cw-bad{0%,60%{background:var(--gui-red);border-color:var(--gui-red);color:var(--gui-on-primary)}100%{background:var(--cw-crossword-bg)}}
.cw-cell.ghost>span:last-child{opacity:.4;font-style:italic}
.cw-num{position:absolute;top:2px;left:4px;font:700 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.cw-cell.sel .cw-num{color:var(--gui-on-primary);opacity:.85}
.cw-clues{flex:1 1 240px;min-width:0;min-height:0;max-height:100%;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;overflow:auto;padding-right:4px}
.cw-clues>div{min-width:0}
.cw-clues h3{margin:0 0 8px;font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--cw-active)}
.cw-clues ol{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:5px}
.cw-clue{display:grid;grid-template-columns:auto 1fr auto;align-items:baseline;gap:6px;padding:6px 8px;border:1px solid color-mix(in srgb,var(--cw-crossword-bg) 80%,var(--gui-ink));border-radius:8px;background:var(--cw-crossword-bg);color:var(--gui-muted);font-family:inherit;font-size:11px;font-weight:600;line-height:1.45}
.cw-clue b{color:var(--gui-ink);font-weight:800}
.cw-clue em{font:600 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;font-style:normal;color:var(--gui-muted)}
.cw-clue.active{border-color:var(--cw-active);background:color-mix(in srgb,var(--cw-crossword-bg) 65%,var(--cw-active));color:var(--gui-ink)}
.cw-clue.done span{text-decoration:line-through;opacity:.6}
.cw-keys{display:flex;flex-direction:column;align-items:center;gap:5px;flex:none;padding-top:6px;border-top:1px solid var(--gui-line)}
.cw-krow{display:flex;justify-content:center;gap:4px;width:100%}
.cw-key{flex:0 1 34px;min-width:0;height:40px;border:1px solid color-mix(in srgb,var(--cw-crossword-bg) 80%,var(--gui-ink));border-radius:6px;background:var(--cw-crossword-bg);color:var(--gui-ink);font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;touch-action:manipulation}
.cw-key.wide{flex:0 1 58px;font-size:10px;letter-spacing:.04em}
.cw-key:hover:not(:disabled){border-color:var(--cw-active);color:var(--cw-active)}
.cw-key:disabled{opacity:.4;cursor:default}
.cw-toast{position:absolute;left:50%;bottom:14px;z-index:3;transform:translate(-50%,8px);max-width:calc(100% - 32px);padding:8px 14px;border:1px solid color-mix(in srgb,var(--cw-crossword-bg) 80%,var(--gui-ink));border-radius:999px;background:var(--cw-crossword-bg);color:var(--gui-ink);font:700 11px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;opacity:0;pointer-events:none;transition:opacity .15s,transform .15s}
.cw-toast.on{opacity:1;transform:translate(-50%,0)}
.cw-result-sub{margin:0;color:var(--gui-muted);font:600 12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
.cw .gui-help>div:last-child{grid-column:1/-1}
@media (max-width:640px){
.cw.game-fill>.cw-board[data-board]{padding-top:68px}
.cw-main{flex-direction:column;align-items:stretch;gap:12px}
.cw-gridwrap{flex:none;width:100%}
.cw-grid{width:min(100%,360px);margin:0 auto}
.cw-clues{flex:none;max-height:none;grid-template-columns:1fr 1fr}
.cw-krow{gap:3px}
.cw-key{height:44px;font-size:11px}
}
`;

/*
- Mengikuti template game: export META + export mount(root, context).
- id META harus sama dengan nama file tanpa .js  ->  crossword-mini.js
- Setelah menaruh file ini, jalankan: node tools/build-games-manifest.mjs
*/

export const META = {
    id: "crossword-mini",
    name: "Crossword Mini",
    category: "words",
    catLabel: "Word",
    desc: "Solve a randomly generated 5x5 mini crossword at your own pace, one letter at a time.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="36" height="36" rx="3"/><path d="M18 6v36M30 6v36M6 18h36M6 30h36"/><rect x="18" y="18" width="12" height="12" fill="currentColor" stroke="none" opacity=".85"/><rect x="30" y="6" width="12" height="12" fill="currentColor" stroke="none" opacity=".85"/></svg>',
    bg: ["#e0e7ff", "#a5b4fc"],
};

/* =============================================================
   PURE LOGIC - kamus + generator crossword acak yang selalu
   bisa diselesaikan. Metode criss-cross: kata dari kamus dipasang
   saling menyilang di grid 5x5, sisanya kotak hitam, lalu diberi
   nomor & clue dengan aturan crossword sungguhan.
   ============================================================= */
const N = 5;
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

const WORDS = {};
const BY_LEN = { 3: [], 4: [], 5: [] };
const BY_LETTER = {};
DICT.split("|").forEach((pair) => {
    const eq = pair.indexOf("=");
    const w = pair.slice(0, eq), clue = pair.slice(eq + 1);
    WORDS[w] = clue;
    BY_LEN[w.length].push(w);
    Array.from(new Set(w)).forEach((ch) => {
        if (!BY_LETTER[ch]) BY_LETTER[ch] = [];
        BY_LETTER[ch].push(w);
    });
});

/* =============================================================
   CAMPAIGN - 100 level predefined handcrafted (statis di file ini)
   + generator endless mulai level 101+. Progress diversioning.
   ============================================================= */
const CAMPAIGN_LEVELS = 100;
const STORAGE_KEY = "crosswordMiniCampaign_v1";
const PROGRESS_SCHEMA = 1;

function mulberry32(a) {
    return function () {
        let t = a += 0x6D2B79F5;
        t = Math.imul(t ^ t >>> 15, t | 1);
        t ^= t + Math.imul(t ^ t >>> 7, t | 61);
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

/* 100 puzzle 5x5 terkurasi. Setiap entri: { sol } dengan sol = 25 char
   ('.' = kotak hitam, huruf = solusi). Kata/clue diturunkan dari kamus. */
const LEVELS = [
    { id: 1, sol: "BAG.OE.OILA.A.DRULE......" },
    { id: 2, sol: "BRAINU..N.DESK...P..IVY.." },
    { id: 3, sol: "ICE...U.Y.OTTERI..S.LID.." },
    { id: 4, sol: "..T..WIRE.I.U.RGAS.U..TAG" },
    { id: 5, sol: "..M..FROG.L.U.CYES.A..EAR" },
    { id: 6, sol: "..SIT..E.O.STEW.P.A..YARD" },
    { id: 7, sol: "CUP.O..E.A.PARK.A.I..NAP." },
    { id: 8, sol: "....SMUSICI.O.EN.I.NE.LIE" },
    { id: 9, sol: "..MAN.W.R.TORCH.O..AODD.T" },
    { id: 10, sol: "STAR..I...JELLY..A.EBOW.S" },
    { id: 11, sol: "LATER..O.U.SEED.K..EEYE.." },
    { id: 12, sol: ".NEST.E..ASTEELI.Y.EX.E.." },
    { id: 13, sol: "B.ASHA..I.YOUTH..S..SHED." },
    { id: 14, sol: "WHEELI..L.TEAM.C.R..HIT.." },
    { id: 15, sol: "..MANR...UORBITP.O..E.WIN" },
    { id: 16, sol: "VASE..C...YEASTA..I.M.SPY" },
    { id: 17, sol: "A.BOXR.A..CORN..N...PEACH" },
    { id: 18, sol: "PARK.U.U..MONTHP..O...GYM" },
    { id: 19, sol: "ICE.O.U..A.PACK..R..UNCLE" },
    { id: 20, sol: ".MIX...C.MOPERA.I..TSTAR." },
    { id: 21, sol: "..OLD.R.O.LAUGH.I..A.NEST" },
    { id: 22, sol: ".ROSE..I.ARULER...N.CARD." },
    { id: 23, sol: ".BAG...N..LATERO..Y.TOWER" },
    { id: 24, sol: "SOFA.I.A..NORTH.W.O..NAP." },
    { id: 25, sol: ".OUT..I..ACLOUDU.W.DTEN.." },
    { id: 26, sol: ".FROG.U.U.KNOT.I.L..T.DOG" },
    { id: 27, sol: ".PLOT.A.W..DOLL..N.O.WEST" },
    { id: 28, sol: "..PUTO..S.LASERD.P.I..YAM" },
    { id: 29, sol: "..TOPA.O.ESHEETH..G..DIG." },
    { id: 30, sol: ".TASK.W.A.SOAP.I.R..NAME." },
    { id: 31, sol: ".USE.O.H.PWHEELL.E.A..TRY" },
    { id: 32, sol: "ELM.C.O..ASTAMP..P..SCENE" },
    { id: 33, sol: "S.CARASH.IP.A.V.MINE..R.R" },
    { id: 34, sol: "GUEST.S.O.PEACHI..K.GAS.." },
    { id: 35, sol: "TOOTHE..O.NOSE...E..OCEAN" },
    { id: 36, sol: "TRAINE..C.MINE.P.A..O.PAY" },
    { id: 37, sol: "TRUST.A.O.STICKP..K.YAM.." },
    { id: 38, sol: "CAT..R.INKO.D.IWHEATN...E" },
    { id: 39, sol: "SPICE.O..LSTORM...I.SOUP." },
    { id: 40, sol: "BRAVEE....LUNCHT.A.I..PET" },
    { id: 41, sol: "..S..STAMPO.L.OA.APEPAD.T" },
    { id: 42, sol: "..OAK.W..IGIANT.S.E.WHITE" },
    { id: 43, sol: "OCEANU..R.TOOTH..R...BEAR" },
    { id: 44, sol: "A.BOWR...ICHESS..N.HRUDE." },
    { id: 45, sol: "ORBITU..N.TALK..I...TRUST" },
    { id: 46, sol: "POINTA..A.TULIP.S.L.SET.." },
    { id: 47, sol: "..M.MSLOPEO.N.AA.EATPAY.." },
    { id: 48, sol: "..M.HSCENEE.T.AEYE.R..RAT" },
    { id: 49, sol: "..M.S.POETA.U.ASIT.MH.HIP" },
    { id: 50, sol: "LOG..A...BSTONEE.L.ARED.R" },
    { id: 51, sol: "ELM.A.I..STEACHO..A.E.SPY" },
    { id: 52, sol: "E.AIDA.I..TORCH.W..U.NEST" },
    { id: 53, sol: "NEST.A.K..PRIZE.E..NADD.D" },
    { id: 54, sol: ".TWO..O..TSPACEU.N.ANET.M" },
    { id: 55, sol: "WIG.TI...OTABLE.X.O.TENT." },
    { id: 56, sol: "SEW.B.Y..AREPLYO..I.W.SPY" },
    { id: 57, sol: "M.CUTA.A.RREPLYK..I..CUP." },
    { id: 58, sol: "KOALA..S.D.SHED.E.A.STAR." },
    { id: 59, sol: "A.POPS.A.AHONEY...A..PARK" },
    { id: 60, sol: "RAW.PO.A.AWORRY...I..GAME" },
    { id: 61, sol: "NET..A.E.FPIANO.N..XSKIN." },
    { id: 62, sol: "SIN.P.C..IHEARTI.R..T.TAG" },
    { id: 63, sol: "W.PUBI.I.ASUGARH..R..LOT." },
    { id: 64, sol: "JELLYA..O.WASTE..U.A..NET" },
    { id: 65, sol: "SOUTHT.N..O.C.RVALUEE.E.D" },
    { id: 66, sol: "C.PALONE..A.N.BSENSET.Y.T" },
    { id: 67, sol: "OIL.WN.O.AEIGHT....CRANCH" },
    { id: 68, sol: ".STEWB.I..EIGHTL.E.IT.RIP" },
    { id: 69, sol: "E.SETM.H.IBREADE.E.ERAT.." },
    { id: 70, sol: ".SWIM..H.IOCEANU.E.ETILE." },
    { id: 71, sol: "C.LIPA.A.ITOWEL....OQUILT" },
    { id: 72, sol: "L.JOYA.U.ATHICKE.C..R.ELM" },
    { id: 73, sol: "SKI.O..V.CSTONEI.R.APAY.N" },
    { id: 74, sol: "C.DIML...EORBITU.A.ADRY.L" },
    { id: 75, sol: "HAT.FA.W.ISTONET...LE.BUD" },
    { id: 76, sol: "W.COWI.A..NORTHD...UYEAST" },
    { id: 77, sol: "SKY.TO.A.IUNCLEN.H..D.TOE" },
    { id: 78, sol: "..S.BLATERI.O.AMAN.VE.EYE" },
    { id: 79, sol: "RADIO....WSKILLI..I.PRIDE" },
    { id: 80, sol: "NET.B..O.UCHESS.I.E.SPEED" },
    { id: 81, sol: "UPPER.I...BEACHE.D.AE.DRY" },
    { id: 82, sol: "PRIZE.I.O..MOON..W.OSALAD" },
    { id: 83, sol: "HIT.O..W.WSPOONA..L.PANDA" },
    { id: 84, sol: "NECK.O..I.TOOTHE.I.E.PLAN" },
    { id: 85, sol: "APE.PR.A.ACORAL.U.I..TIDE" },
    { id: 86, sol: "CHESS..L.IROBINA.O..TOWER" },
    { id: 87, sol: "SPOT.T.R.SELBOWE.I.ILOT.M" },
    { id: 88, sol: "WATCHA.R..SMELLT.A.OEAT.W" },
    { id: 89, sol: "S.PAWT.A.HAPPLEI.E.AR.RAT" },
    { id: 90, sol: "FRUIT.O.D.SWEETE..A.APPLE" },
    { id: 91, sol: "VOTE.I.E.TSNAKEI.C.NT.HOT" },
    { id: 92, sol: "RUSH.A.T.BWHOLE..R.LROYAL" },
    { id: 93, sol: "SCENET....RULERA.O.UWAGON" },
    { id: 94, sol: "MAPLEA.I.ASTAIRK.N...ROLL" },
    { id: 95, sol: ".STAR..R.USMELLE.A.EWATER" },
    { id: 96, sol: "SEAL.A..I.LASERA.E.IDREAM" },
    { id: 97, sol: "ZOO.S.W..MSLICEI.V.LROYAL" },
    { id: 98, sol: "STRAW..E.AUNDER.E.L.STAMP" },
    { id: 99, sol: "OPERA.E..PSAUCEA..A.PEARL" },
    { id: 100, sol: "LUNCHO..A.TOOTH.I..OSLEEP" },
];

/* Puzzle cadangan (hasil generator, tervalidasi) bila generator
   kehabisan waktu - permainan selalu punya level yang valid. */
const FALLBACKS = [
    { sol: "HAY.UU...SGRAPE.U.A..BELT", words: [["GRAPE", "across", 2, 0], ["USE", "down", 0, 4], ["RUB", "down", 2, 1], ["PAL", "down", 2, 3], ["BELT", "across", 4, 1], ["HUG", "down", 0, 0], ["HAY", "across", 0, 0]] },
    { sol: "LEMONE..I.APPLER.I.ANIGHT", words: [["APPLE", "across", 2, 0], ["LEARN", "down", 0, 0], ["OIL", "down", 0, 3], ["NIGHT", "across", 4, 0], ["LEMON", "across", 0, 0], ["EAT", "down", 2, 4], ["PIG", "down", 2, 2]] },
    { sol: "..POPW.I.AOCEANO..I.D.ARM", words: [["OCEAN", "across", 2, 0], ["AIR", "down", 2, 3], ["ARM", "across", 4, 2], ["WOOD", "down", 1, 0], ["PIE", "down", 0, 2], ["PAN", "down", 0, 4], ["POP", "across", 0, 2]] },
];

function puzzleFromSol(sol) {
    const grid = String(sol).split("").map((ch) => (ch === "." ? null : ch));
    return buildPuzzle(grid);
}

function getLevel(levelNum) {
    const n = Math.max(1, Math.floor(levelNum));
    if (n <= CAMPAIGN_LEVELS) {
        const entry = LEVELS[n - 1] || FALLBACKS[0];
        const p = puzzleFromSol(entry.sol);
        p.levelNum = n;
        p.endless = false;
        return p;
    }
    const rng = mulberry32((n * 1103515245 + 12345) >>> 0);
    const p = generatePuzzle(rng);
    p.levelNum = n;
    p.endless = true;
    return p;
}

function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        if (raw && raw.schema === PROGRESS_SCHEMA) {
            return {
                schema: PROGRESS_SCHEMA,
                unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.unlocked) || 1))),
                completed: Math.max(0, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.completed) || 0))),
            };
        }
    } catch {}
    return { schema: PROGRESS_SCHEMA, unlocked: 1, completed: 0 };
}

function saveProgress(p) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            schema: PROGRESS_SCHEMA,
            unlocked: Math.max(1, Math.floor(p.unlocked || 1)),
            completed: Math.max(0, Math.floor(p.completed || 0)),
        }));
    } catch {}
}

function pick(arr, rng) { return arr[Math.floor(rng() * arr.length)]; }

/* Satu percobaan menyusun kata saling silang di grid 5x5. */
function crisscross(rng, maxWords) {
    const grid = new Array(N * N).fill(null);
    const orient = new Array(N * N).fill(0); // bitmask 1=across 2=down
    const placed = [];
    const used = new Set();

    function canPlace(word, r, c, horiz) {
        const L = word.length, dr = horiz ? 0 : 1, dc = horiz ? 1 : 0;
        const er = r + dr * (L - 1), ec = c + dc * (L - 1);
        if (r < 0 || c < 0 || er >= N || ec >= N) return null;
        const br = r - dr, bc = c - dc, ar = er + dr, ac = ec + dc;
        if (br >= 0 && bc >= 0 && grid[br * N + bc] !== null) return null;
        if (ar < N && ac < N && grid[ar * N + ac] !== null) return null;
        const bit = horiz ? 1 : 2;
        const cells = [];
        let crossings = 0;
        for (let k = 0; k < L; k++) {
            const rr = r + dr * k, cc = c + dc * k, i = rr * N + cc, cur = grid[i];
            if (cur === null) {
                if (horiz) {
                    if (rr > 0 && grid[i - N] !== null) return null;
                    if (rr < N - 1 && grid[i + N] !== null) return null;
                } else {
                    if (cc > 0 && grid[i - 1] !== null) return null;
                    if (cc < N - 1 && grid[i + 1] !== null) return null;
                }
            } else {
                if (cur !== word[k]) return null;
                if (orient[i] & bit) return null;
                crossings++;
            }
            cells.push(i);
        }
        return { cells, crossings };
    }

    function doPlace(word, r, c, horiz, cells) {
        const bit = horiz ? 1 : 2;
        cells.forEach((i, k) => { grid[i] = word[k]; orient[i] |= bit; });
        placed.push({ word, dir: horiz ? "across" : "down", r, c, cells });
        used.add(word);
    }

    const first = pick(BY_LEN[pick([4, 5], rng)], rng);
    const r0 = pick([1, 2, 3], rng);
    const c0 = Math.floor(rng() * (N + 1 - first.length));
    doPlace(first, r0, c0, true, canPlace(first, r0, c0, true).cells);

    while (placed.length < maxWords) {
        const options = [];
        for (const p of placed) {
            const horiz = p.dir === "down";
            for (const i of p.cells) {
                if (orient[i] === 3) continue;
                const ch = grid[i], r = Math.floor(i / N), c = i % N;
                for (const w of BY_LETTER[ch]) {
                    if (used.has(w)) continue;
                    for (let j = 0; j < w.length; j++) {
                        if (w[j] !== ch) continue;
                        const rr = horiz ? r : r - j, cc = horiz ? c - j : c;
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
        for (const o of options) if (o.score > best) best = o.score;
        const top = options.filter((o) => o.score >= best - 2);
        const o = pick(top, rng);
        doPlace(o.w, o.r, o.c, o.horiz, o.cells);
    }
    let whites = 0;
    for (const g of grid) if (g !== null) whites++;
    return { grid, placed, whites };
}

/* Nomor & daftar clue standar crossword dari grid yang terisi. */
function buildPuzzle(grid) {
    const black = (i) => grid[i] === null;
    const numbers = new Array(N * N).fill(0);
    const across = [], down = [];
    const mk = (dir, n, cells) => {
        const word = cells.map((i) => grid[i]).join("");
        return { n, dir, cells, len: cells.length, word, clue: WORDS[word] || "?" };
    };
    let num = 0;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const i = r * N + c;
        if (black(i)) continue;
        const sa = c === 0 || black(i - 1);
        const sd = r === 0 || black(i - N);
        let la = 0, ld = 0;
        if (sa) { let cc = c; while (cc < N && !black(r * N + cc)) { la++; cc++; } }
        if (sd) { let rr = r; while (rr < N && !black(rr * N + c)) { ld++; rr++; } }
        if ((sa && la >= 2) || (sd && ld >= 2)) {
            num++; numbers[i] = num;
            if (sa && la >= 2) { const cells = []; for (let x = c; x < c + la; x++) cells.push(r * N + x); across.push(mk("across", num, cells)); }
            if (sd && ld >= 2) { const cells = []; for (let x = r; x < r + ld; x++) cells.push(x * N + c); down.push(mk("down", num, cells)); }
        }
    }
    let total = 0;
    for (const g of grid) if (g !== null) total++;
    return { id: Math.random().toString(36).slice(2, 10), solution: grid.slice(), numbers, across, down, total };
}

/* Generator level acak: banyak percobaan cepat, ambil yang terbaik. */
function generatePuzzle(rng) {
    rng = rng || Math.random;
    const t0 = Date.now();
    let best = null, bestK = -1, bestW = -1;
    for (let t = 0; t < 40; t++) {
        const cand = crisscross(rng, 10);
        const na = cand.placed.filter((p) => p.dir === "across").length;
        const nd = cand.placed.length - na;
        const k = Math.min(cand.placed.length, 9);
        if (k > bestK || (k === bestK && cand.whites > bestW)) { bestK = k; bestW = cand.whites; best = cand; }
        if (cand.placed.length >= 7 && cand.whites >= 16 && na >= 2 && nd >= 2) break;
        if (Date.now() - t0 > 150) break;
    }
    if (best && best.placed.length >= 5 && best.whites >= 13) {
        const na = best.placed.filter((p) => p.dir === "across").length;
        if (na >= 2 && best.placed.length - na >= 2) return buildPuzzle(best.grid);
    }
    const fb = pick(FALLBACKS, rng);
    const grid = fb.sol.split("").map((ch) => (ch === "." ? null : ch));
    return buildPuzzle(grid);
}

/* Diekspos untuk pengujian (opsional, tidak dibaca oleh manifest). */
export const _test = { generatePuzzle, buildPuzzle, crisscross, WORDS, FALLBACKS, LEVELS, CAMPAIGN_LEVELS, getLevel, puzzleFromSol, STORAGE_KEY, PROGRESS_SCHEMA };

/* =============================================================
   MOUNT - singleplayer. Isi semua kotak putih pada grid 5x5.
   Huruf benar terkunci (+1 poin); huruf salah ditandai dan bisa
   dicoba lagi (tanpa giliran bot). Selesai saat semua kotak terisi.
   ============================================================= */
export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
    const { onExit = () => { } } = context;
    let progress = loadProgress();
    let levelNum = Math.max(1, progress.unlocked || 1);
    let state = null;

    let sel = 0;
    let dir = "across";
    let builtId = null;
    let announcedLevel = 0;
    let cheatOpen = false;
    /* Panduan internal tampil lebih dulu setiap kali game dibuka. */
    let helpOpen = true;
    let paused = false;
    let pauseStart = 0;
    let pauseOffset = 0;
    let peekUntil = 0;
    let peekTimer = null;
    let flashTimer = null;
    let destroyed = false;
    let waitToastAt = 0;
    const coarse = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    let showKeys = Boolean(coarse);

    /* Game clock excludes paused time: no timer/flash/peek jump on resume. */
    const clockNow = () => Date.now() - pauseOffset;
    const blocked = () => paused || helpOpen || cheatOpen;

    /* Pause-aware timers: freeze on pause, re-arm with the remaining delay. */
    const timers = new Map();
    let timerSeq = 0;
    const later = (fn, ms) => {
        const id = ++timerSeq;
        const due = clockNow() + ms;
        const t = setTimeout(() => runTimer(id), ms);
        timers.set(id, { fn, due, t });
        return id;
    };
    function runTimer(id) {
        const rec = timers.get(id);
        if (!rec) return;
        timers.delete(id);
        rec.fn();
    }
    function cancelTimer(id) {
        if (id == null) return;
        const rec = timers.get(id);
        if (rec && rec.t) clearTimeout(rec.t);
        timers.delete(id);
    }
    function freezeTimers() {
        for (const rec of timers.values()) { if (rec.t) clearTimeout(rec.t); rec.t = null; }
    }
    function resumeTimers() {
        for (const [id, rec] of timers) {
            rec.t = setTimeout(() => runTimer(id), Math.max(0, rec.due - clockNow()));
        }
    }

    /* ---------- shell (UI kit bersama) ---------- */
    const ui = createGameShell(root, {
      prefix: "cw",
      category: context.category || META.category,
      hud: { chips: [{ key: "level", label: "LEVEL", value: "1/" + CAMPAIGN_LEVELS }] },
      info: [
        { raw: '<span class="gui-chip" data-hud="status">Ready</span>' },
        { raw: '<span class="gui-chip cw-chip"><b data-hud="score">0</b> letters</span>' },
        { raw: '<span class="gui-chip cw-chip">MISS <b data-hud="misses">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="left">LEFT 0</span>' },
      ],
      controls: [
        { label: "Across", attrs: ' data-act="dir" data-dirbtn aria-label="Toggle word direction" title="Toggle word direction (Enter)"' },
        { label: "Keys", icon: "keyboard", attrs: ' data-act="keys" data-keysbtn aria-label="Toggle on-screen keyboard" title="Toggle on-screen keyboard" aria-pressed="false"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const wrap = mk("div", { class: "cw-wrap" }, board);
          const main = mk("div", { class: "cw-main" }, wrap);
          const gridWrap = mk("div", { class: "cw-gridwrap" }, main);
          mk("div", { class: "cw-grid", "data-grid": "" }, gridWrap);
          const clues = mk("div", { class: "cw-clues" }, main);
          for (const d of ["across", "down"]) {
            const col = mk("div", {}, clues);
            mk("h3", { text: d === "across" ? "Across" : "Down" }, col);
            mk("ol", { "data-clues": d }, col);
          }
          mk("div", { class: "cw-keys", "data-keys": "", hidden: "" }, wrap);
          mk("div", { class: "cw-toast", "data-toast": "" }, board);
          return {};
        },
      },
      overlays: {
        result: {
          title: '<span data-result-title>Puzzle complete</span>',
          body: '<p class="cw-result-sub" data-result-sub>0 letters · 0 misses</p>',
          note: "Press Enter for next level · R to replay",
          primary: "Next level", primaryAction: "next",
          secondary: "Replay", secondaryAction: "restart",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close-cheats",
          cardActions: [
            { key: "cheat", value: "letter", label: "Reveal letter" },
            { key: "cheat", value: "word", label: "Reveal word" },
            { key: "cheat", value: "peek", label: "Peek (2s)" },
            { key: "cheat", value: "solve", label: "Solve grid" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Arrow keys / click — move around the grid",
              'Type A–Z — place a letter; <span class="gui-kbd">Enter</span> — switch across/down',
              '<span class="gui-kbd">Tab</span> — next word · <span class="gui-kbd">Backspace</span> — step back',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">Esc</span> close',
              '<span class="gui-kbd">Shift+H/C/P/R</span> — shortcuts while typing letters',
            ] },
            { title: "Mobile", items: [
              "Tap a cell, then tap letters on the on-screen keyboard",
              "Use the Across / Down button to switch direction",
            ] },
            { title: "Rules", items: [
              "This is a singleplayer puzzle — no bot and no turns to wait for.",
              "Fill every white cell using the Across / Down clues.",
              "A correct letter locks in and scores one point.",
              "A wrong letter is marked briefly; try again in the same cell.",
              "The puzzle is complete when every white cell is filled.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* UI-kit alias: tombol overlay memakai data-act lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      const a = b.dataset.uiAction;
      if (a === "close-cheats" || a === "resume" || a === "next" || a === "restart") b.dataset.act = a;
    });

    const $ = (s) => root.querySelector(s);
    const gridEl = $("[data-grid]");
    const keysEl = $("[data-keys]");
    const keysBtn = $("[data-keysbtn]");
    const resultTitle = $("[data-result-title]");
    const resultSub = $("[data-result-sub]");
    const toastEl = $("[data-toast]");
    const dirBtn = $("[data-dirbtn]");
    const hud = {
        status: $('[data-hud="status"]'),
        level: $('[data-hud="level"]'),
        score: $('[data-hud="score"]'),
        misses: $('[data-hud="misses"]'),
        left: $('[data-hud="left"]'),
    };
    const ov = {
        result: $('[data-ov="result"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const clueEls = { across: root.querySelector('[data-clues="across"]'), down: root.querySelector('[data-clues="down"]') };

    /* ---------- DOM papan & keyboard virtual ---------- */
    const cellEls = [], letterEls = [], numEls = [];
    for (let i = 0; i < N * N; i++) {
        const d = document.createElement("div");
        d.className = "cw-cell";
        d.dataset.cell = String(i);
        const num = document.createElement("span");
        num.className = "cw-num";
        const letter = document.createElement("span");
        d.appendChild(num); d.appendChild(letter);
        gridEl.appendChild(d);
        cellEls.push(d); numEls.push(num); letterEls.push(letter);
    }
    function mkKey(k, label, wide) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "cw-key" + (wide ? " wide" : "");
        b.dataset.key = k;
        b.textContent = label;
        return b;
    }
    ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"].forEach((row, ri) => {
        const r = document.createElement("div");
        r.className = "cw-krow";
        if (ri === 2) r.appendChild(mkKey("word", "Word", true));
        for (const ch of row) r.appendChild(mkKey(ch, ch, false));
        if (ri === 2) r.appendChild(mkKey("del", "Del", true));
        keysEl.appendChild(r);
    });

    /* ---------- state & aturan main ---------- */
    const cellSlots = { across: new Array(N * N).fill(-1), down: new Array(N * N).fill(-1) };
    const otherDir = (d) => (d === "across" ? "down" : "across");
    const emptyCells = () => {
        const out = [];
        for (let i = 0; i < N * N; i++) if (state.puzzle.solution[i] !== null && !state.filled[i]) out.push(i);
        return out;
    };
    const isComplete = () => emptyCells().length === 0;

    function makeState(n) {
        const p = getLevel(n);
        return {
            puzzle: p,
            filled: new Array(N * N).fill(""),
            score: 0,
            misses: 0,
            over: false,
            last: null,
            levelNum: p.levelNum,
        };
    }

    function finish() {
        state.over = true;
        if (state.levelNum >= progress.unlocked) {
            progress.unlocked = Math.min(state.levelNum + 1, CAMPAIGN_LEVELS + 9999);
        }
        if (state.levelNum > progress.completed) {
            progress.completed = state.levelNum;
        }
        saveProgress(progress);
    }

    /* HUD + overlays: satu tempat menjaga label dan visibilitas. */
    function levelLabel(n) {
        const ln = Math.max(1, Math.floor(n || 1));
        return ln > CAMPAIGN_LEVELS ? "ENDLESS " + ln : ln + "/" + CAMPAIGN_LEVELS;
    }

    function syncUI() {
        const s = state;
        const ready = Boolean(s && s.puzzle);
        hud.status.textContent = ready ? (s.over ? "Complete" : "Solving") : "Ready";
        hud.level.textContent = levelLabel(s ? s.levelNum : levelNum);
        if (ready) {
            hud.score.textContent = String(s.score);
            hud.misses.textContent = String(s.misses);
        }
        hud.left.textContent = "LEFT " + (ready ? emptyCells().length : 0);
        ov.result.hidden = !ready || !s.over || paused || cheatOpen || helpOpen;
        ov.pause.hidden = !paused || cheatOpen || helpOpen;
        ov.cheat.hidden = !cheatOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", cheatOpen || (ready && clockNow() < peekUntil));
        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
            pbtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        }
    }

    function render() {
        if (!state || !state.puzzle) { syncUI(); return; }
        if (state.puzzle.id !== builtId) rebuildPuzzleDom();
        const slot = currentSlot();
        const wordSet = new Set(slot ? slot.cells : []);
        const peeking = clockNow() < peekUntil;
        const last = state.last;
        const flash = last && !last.ok && clockNow() - last.ts < 700;
        const playable = !state.over && !blocked();

        for (let i = 0; i < N * N; i++) {
            const d = cellEls[i], L = letterEls[i];
            const black = state.puzzle.solution[i] === null;
            d.classList.toggle("black", black);
            if (black) { L.textContent = ""; d.classList.remove("sel", "word", "bad", "ghost"); continue; }
            const v = state.filled[i];
            const ghost = !v && peeking;
            L.textContent = v || (ghost ? state.puzzle.solution[i] : "");
            d.classList.toggle("ghost", ghost);
            d.classList.toggle("sel", i === sel && playable);
            d.classList.toggle("word", wordSet.has(i) && i !== sel && !state.over);
            d.classList.toggle("bad", Boolean(flash) && last.i === i);
        }
        for (const d of ["across", "down"]) {
            const lis = clueEls[d].children;
            state.puzzle[d].forEach((s, si) => {
                const li = lis[si];
                if (!li) return;
                li.classList.toggle("active", slot === s && !state.over);
                li.classList.toggle("done", s.cells.every((i) => state.filled[i]));
            });
        }
        const dirLabel = dirBtn.querySelector(".gui-btn-label");
        if (dirLabel) dirLabel.textContent = dir === "across" ? "Across" : "Down";
        keysEl.hidden = !showKeys;
        const keysLabel = keysBtn.querySelector(".gui-btn-label");
        if (keysLabel) keysLabel.textContent = showKeys ? "Hide keys" : "Keys";
        keysEl.querySelectorAll("button").forEach((b) => { b.disabled = !playable; });
        if (state.over) {
            const ln = state.levelNum;
            if (ln >= CAMPAIGN_LEVELS && !state.puzzle.endless) {
                resultTitle.textContent = "Campaign complete!";
            } else if (state.puzzle.endless) {
                resultTitle.textContent = "Endless level clear!";
            } else {
                resultTitle.textContent = "Puzzle complete";
            }
            resultSub.textContent = "Level " + ln + " · " + state.score + " letters · " + state.misses + " misses";
            const nextBtn = root.querySelector('[data-act="next"], [data-ui-action="next"]');
            if (nextBtn) {
                const isLastCampaign = ln === CAMPAIGN_LEVELS;
                nextBtn.textContent = isLastCampaign ? "Start endless" : "Next level";
            }
        }
        syncUI();
        if (state.levelNum !== announcedLevel) {
            announcedLevel = state.levelNum;
            const ln = state.levelNum;
            const tag = ln > CAMPAIGN_LEVELS ? "Endless " + ln : "Level " + ln + "/" + CAMPAIGN_LEVELS;
            toast(tag + " - solve the 5x5 grid");
        }
        if (flash && !flashTimer) {
            flashTimer = later(() => { flashTimer = null; if (state && state.last === last) state.last = null; render(); }, 720);
        }
        if (peeking && !peekTimer) {
            peekTimer = later(() => { peekTimer = null; render(); }, Math.max(30, peekUntil - clockNow() + 30));
        }
    }

    function rebuildPuzzleDom() {
        const p = state.puzzle;
        for (const d of ["across", "down"]) {
            cellSlots[d].fill(-1);
            p[d].forEach((s, si) => s.cells.forEach((i) => { cellSlots[d][i] = si; }));
        }
        for (let i = 0; i < N * N; i++) numEls[i].textContent = p.numbers[i] ? String(p.numbers[i]) : "";
        for (const d of ["across", "down"]) {
            const ul = clueEls[d];
            ul.innerHTML = "";
            p[d].forEach((s) => {
                const li = document.createElement("li");
                li.className = "cw-clue";
                li.dataset.clue = "1";
                li.dataset.dir = d;
                li.dataset.n = String(s.n);
                const b = document.createElement("b"); b.textContent = String(s.n);
                const span = document.createElement("span"); span.textContent = s.clue;
                const em = document.createElement("em"); em.textContent = String(s.len);
                li.appendChild(b); li.appendChild(span); li.appendChild(em);
                ul.appendChild(li);
            });
        }
        const first = p.solution.findIndex((v) => v !== null);
        sel = first >= 0 ? first : 0;
        dir = "across";
        selectCell(sel);
        builtId = p.id;
    }

    function publish() { render(); }

    function applyAction(action) {
        if (!state || !action || typeof action !== "object") return;
        if (action.type === "restart") { state = makeState(levelNum); publish(); return; }
        if (action.type === "next") {
            const next = Math.max(1, (state.levelNum || levelNum) + 1);
            levelNum = next;
            state = makeState(levelNum);
            publish();
            return;
        }
        if (state.over) return;
        if (action.type === "place") {
            const i = action.i, ch = action.ch;
            if (!Number.isInteger(i) || i < 0 || i >= N * N) return;
            if (state.puzzle.solution[i] === null || state.filled[i]) return;
            if (typeof ch !== "string" || !/^[A-Z]$/.test(ch)) return;
            const ok = state.puzzle.solution[i] === ch;
            state.last = { i, ok, ch, ts: clockNow() };
            if (ok) {
                state.filled[i] = ch;
                state.score++;
                if (isComplete()) finish();
            } else {
                state.misses++;
            }
            publish();
        } else if (action.type === "cheat") {
            let targets = [];
            if (action.kind === "letter") {
                const i = Number.isInteger(action.i) ? action.i : -1;
                if (i >= 0 && i < N * N && state.puzzle.solution[i] !== null && !state.filled[i]) targets = [i];
                else { const e = emptyCells(); if (e.length) targets = [e[Math.floor(Math.random() * e.length)]]; }
            } else if (action.kind === "word") {
                const d = action.dir === "down" ? "down" : "across";
                const i = Number.isInteger(action.i) ? action.i : sel;
                const si = i >= 0 && i < N * N ? cellSlots[d][i] : -1;
                if (si >= 0) targets = state.puzzle[d][si].cells.filter((j) => !state.filled[j]);
                if (!targets.length) { const e = emptyCells(); if (e.length) targets = [e[Math.floor(Math.random() * e.length)]]; }
            } else if (action.kind === "solve") {
                targets = emptyCells();
            } else return;
            if (!targets.length) return;
            for (const i of targets) state.filled[i] = state.puzzle.solution[i];
            const li = targets[targets.length - 1];
            state.last = { i: li, ok: true, ch: state.filled[li], ts: clockNow(), cheat: true };
            if (isComplete()) finish();
            publish();
        }
    }

    /* ---------- navigasi pilihan ---------- */
    function currentSlot() {
        if (!state) return null;
        const si = cellSlots[dir][sel];
        return si >= 0 ? state.puzzle[dir][si] : null;
    }
    function firstEmptyOf(slot) {
        for (const i of slot.cells) if (!state.filled[i]) return i;
        return slot.cells[0];
    }
    function selectCell(i, pref) {
        sel = i;
        if (pref && cellSlots[pref][i] >= 0) dir = pref;
        if (cellSlots[dir][i] < 0 && cellSlots[otherDir(dir)][i] >= 0) dir = otherDir(dir);
    }
    function toggleDir() {
        if (state && cellSlots[otherDir(dir)][sel] >= 0) dir = otherDir(dir);
    }
    function advance() {
        const s = currentSlot();
        if (!s) return;
        const k = s.cells.indexOf(sel);
        for (let step = 1; step <= s.cells.length; step++) {
            const i = s.cells[(k + step) % s.cells.length];
            if (!state.filled[i]) { sel = i; return; }
        }
    }
    function retreat() {
        const s = currentSlot();
        if (!s) return;
        const k = s.cells.indexOf(sel);
        sel = s.cells[(k - 1 + s.cells.length) % s.cells.length];
    }
    function moveSel(dr, dc) {
        if (!state) return;
        let r = Math.floor(sel / N), c = sel % N;
        for (let step = 0; step < N; step++) {
            r += dr; c += dc;
            if (r < 0 || r >= N || c < 0 || c >= N) return;
            const i = r * N + c;
            if (state.puzzle.solution[i] !== null) { selectCell(i, dr !== 0 ? "down" : "across"); return; }
        }
    }
    function nextWord(back) {
        if (!state) return;
        const list = state.puzzle[dir];
        if (!list.length) return;
        let si = cellSlots[dir][sel];
        if (si < 0) si = 0;
        si = (si + (back ? -1 : 1) + list.length) % list.length;
        sel = firstEmptyOf(list[si]);
    }

    /* ---------- input huruf ---------- */
    function tryPlace(ch) {
        if (!state || state.over || blocked()) return;
        if (state.puzzle.solution[sel] === null) return;
        if (state.filled[sel]) {
            advance();
            if (state.filled[sel]) { const e = emptyCells(); if (!e.length) return; sel = e[0]; }
        }
        const i = sel;
        const ok = state.puzzle.solution[i] === ch;
        applyAction({ type: "place", i, ch });
        if (ok) {
            advance();
            const n = clockNow();
            if (n - waitToastAt > 2500) { waitToastAt = n; toast("Correct - keep going"); }
        } else {
            const n = clockNow();
            if (n - waitToastAt > 2500) { waitToastAt = n; toast("Not quite - try another letter"); }
        }
        render();
    }

    /* ---------- toast ---------- */
    let toastTimer = null;
    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add("on");
        cancelTimer(toastTimer);
        toastTimer = later(() => { toastEl.classList.remove("on"); toastTimer = null; }, 2400);
    }

    /* ---------- overlay controls ---------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }
    function togglePause(on) {
        if (destroyed) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        if (next) {
            paused = true;
            pauseStart = Date.now();
            freezeTimers();
            helpOpen = false;
            cheatOpen = false;
        } else {
            if (pauseStart) pauseOffset += Date.now() - pauseStart;
            pauseStart = 0;
            paused = false;
            resumeTimers();
        }
        render();
    }
    function restartGame() {
        if (paused) togglePause(false);
        helpOpen = false;
        cheatOpen = false;
        applyAction({ type: "restart" });
    }
    function nextLevel() {
        if (paused) togglePause(false);
        helpOpen = false;
        cheatOpen = false;
        applyAction({ type: "next" });
    }

    /* ---------- event: mouse / sentuh (delegasi) ---------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { helpOpen = false; cheatOpen = !cheatOpen; render(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "restart") restartGame();
            else if (a === "next") nextLevel();
            else if (a === "resume") togglePause(false);
            else if (a === "close-cheats") { cheatOpen = false; render(); }
            else if (a === "keys") { showKeys = !showKeys; render(); }
            else if (a === "dir") { toggleDir(); render(); }
            return;
        }
        if (helpOpen || paused) return;
        const cheat = t.closest("[data-cheat]");
        if (cheat) {
            const kind = cheat.dataset.cheat;
            cheatOpen = false;
            if (kind === "peek") { peekUntil = clockNow() + 2000; render(); return; }
            applyAction({ type: "cheat", kind, i: sel, dir });
            render();
            return;
        }
        const key = t.closest("[data-key]");
        if (key) {
            const k = key.dataset.key;
            if (k === "del") { retreat(); render(); }
            else if (k === "word") { nextWord(false); render(); }
            else tryPlace(k);
            return;
        }
        const clue = t.closest("[data-clue]");
        if (clue && state) {
            const d = clue.dataset.dir;
            const n = Number(clue.dataset.n);
            const slot = state.puzzle[d].find((s) => s.n === n);
            if (slot) { dir = d; sel = firstEmptyOf(slot); render(); }
            return;
        }
        const cell = t.closest("[data-cell]");
        if (cell && state) {
            const i = Number(cell.dataset.cell);
            if (state.puzzle.solution[i] === null) return;
            if (i === sel) toggleDir(); else selectCell(i);
            render();
        }
    }

    /* ---------- event: keyboard fisik (desktop) ---------- */
    function handleKey(e) {
        if (destroyed) return;
        const t = e.target;
        if (t && t.closest && t.closest("input,textarea,select,[contenteditable=true]")) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const c = e.code;
        const k = e.key;
        /* Letters are gameplay input while solving; Shift (or any
           non-typing context) turns H/C/P/R into HUD shortcuts. */
        const typing = Boolean(state && state.puzzle && !state.over && !blocked());
        const shortcut = () => e.shiftKey || !typing;
        if (c === "KeyH" && shortcut()) { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC" && shortcut()) {
            if (!helpOpen) { helpOpen = false; cheatOpen = !cheatOpen; render(); }
            e.preventDefault(); return;
        }
        if (c === "KeyP" && shortcut()) {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) { cheatOpen = false; render(); }
            else togglePause();
            e.preventDefault(); return;
        }
        if (c === "KeyR" && shortcut()) { restartGame(); e.preventDefault(); return; }
        if (c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) { cheatOpen = false; render(); }
            else if (paused) togglePause(false);
            e.preventDefault(); return;
        }
        if (helpOpen || cheatOpen || paused || !state || !state.puzzle) {
            if (c === "Enter" || c === " ") {
                if (helpOpen) toggleHelp(false);
                else if (cheatOpen) { cheatOpen = false; render(); }
                else if (paused) togglePause(false);
                else if (state && state.over) nextLevel();
                e.preventDefault();
            }
            return;
        }
        if (state.over) { if (c === "Enter" || c === " ") { nextLevel(); e.preventDefault(); } return; }
        if (c === "ArrowLeft") { e.preventDefault(); moveSel(0, -1); render(); }
        else if (c === "ArrowRight") { e.preventDefault(); moveSel(0, 1); render(); }
        else if (c === "ArrowUp") { e.preventDefault(); moveSel(-1, 0); render(); }
        else if (c === "ArrowDown") { e.preventDefault(); moveSel(1, 0); render(); }
        else if (c === "Backspace") { e.preventDefault(); retreat(); render(); }
        else if (c === "Tab") { e.preventDefault(); nextWord(e.shiftKey); render(); }
        else if (c === "Enter" || c === " ") { e.preventDefault(); toggleDir(); render(); }
        else if (/^[a-zA-Z]$/.test(k)) { e.preventDefault(); tryPlace(k.toUpperCase()); }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    /* ---------- wiring: campaign level ---------- */
    state = makeState(levelNum);
    render();

    return {
        destroy() {
            removeGameStyle(META.id);
            destroyed = true;
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            for (const rec of timers.values()) { if (rec.t) clearTimeout(rec.t); }
            timers.clear();
            root.replaceChildren();
        },
    };
}