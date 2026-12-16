/*
 * Campaign data for word-finder. Levels 1-100 are the static wheels in the
 * LEVELS block; 101+ is the deterministic endless generator from logic.ts.
 *
 * The block between the markers is a frozen snapshot (its former generator
 * was retired with the top-level tools/ folder); edit it directly and re-run
 * the word-finder tests when a level must change.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  type WordFinderLevelData,
  generateLevel,
  levelDifficulty,
} from "./logic";

export const LEVELS: readonly WordFinderLevelData[] = [
  // WORD_FINDER_LEVELS_BEGIN
  { "letters": "anp", "grid": ["NAP","##A","##N"], "words": ["NAP","PAN"] },
  { "letters": "top", "grid": ["#T#","POT","#P#"], "words": ["POT","TOP"] },
  { "letters": "deb", "grid": ["D##","E##","BED"], "words": ["BED","DEB"] },
  { "letters": "urbc", "grid": ["#C##","CURB","#B##"], "words": ["CURB","CUB"] },
  { "letters": "pals", "grid": ["S###","L###","A###","PALS"], "words": ["PALS","SLAP"] },
  { "letters": "andb", "grid": ["##B#","##A#","BAND"], "words": ["BAND","BAN"] },
  { "letters": "oecd", "grid": ["#D##","CODE","#C##"], "words": ["CODE","DOC"] },
  { "letters": "pkac", "grid": ["PACK","##A#","##P#"], "words": ["PACK","CAP"] },
  { "letters": "oilm", "grid": ["LIMO","###I","###L"], "words": ["LIMO","OIL"] },
  { "letters": "etnr", "grid": ["RENT","##E#","##T#"], "words": ["RENT","NET"] },
  { "letters": "seog", "grid": ["#E##","#G##","GOES"], "words": ["GOES","EGO"] },
  { "letters": "ansg", "grid": ["#G##","SANG","#S##"], "words": ["SANG","GAS"] },
  { "letters": "busle", "grid": ["##B##","BLUES","L#S##","U####","E####"], "words": ["BLUES","BLUE","BUS"] },
  { "letters": "ablum", "grid": ["##L##","##A#B","##M#U","ALBUM"], "words": ["ALBUM","LAMB","BUM"] },
  { "letters": "etsbu", "grid": ["#TUBES","###E##","BUST##","###S##"], "words": ["TUBES","BETS","BUST"] },
  { "letters": "mendo", "grid": ["###D#","DEMON","E##M#","M##E#","O####"], "words": ["DEMON","DEMO","DOME"] },
  { "letters": "imesl", "grid": ["LIES###","###M###","##MILES","###L###","###E###"], "words": ["MILES","SMILE","LIES"] },
  { "letters": "icrem", "grid": ["####R","M###I","I###C","CRIME","E####"], "words": ["CRIME","MICE","RICE"] },
  { "letters": "gerad", "grid": ["A####","GRADE","E##A#","D##R#","###E#"], "words": ["GRADE","AGED","DARE"] },
  { "letters": "hcair", "grid": ["####H","####A","####I","CHAIR","##R##","##C##","##H##"], "words": ["CHAIR","ARCH","HAIR"] },
  { "letters": "iartn", "grid": ["TRAIN","#A###","AIR##","#N###"], "words": ["TRAIN","RAIN","AIR"] },
  { "letters": "nalde", "grid": ["###L","###E","#L#A","LAND","#N##","#E##"], "words": ["LAND","LANE","LEAD"] },
  { "letters": "debla", "grid": ["###B#","###A#","A##L#","BLADE","L####","E####"], "words": ["BLADE","ABLE","BALD"] },
  { "letters": "eangt", "grid": ["##G##","##A##","##T##","AGENT","###E#","###A#","###T#"], "words": ["AGENT","GATE","NEAT"] },
  { "letters": "rshuc", "grid": ["###R#","###U#","CRUSH","###H#"], "words": ["CRUSH","RUSH"] },
  { "letters": "ifals", "grid": ["##F##","##A##","FAILS","##L#A","####I","####L"], "words": ["FAILS","FAIL","SAIL"] },
  { "letters": "rweso", "grid": ["W####","O###O","R###W","SWORE","E###S"], "words": ["SWORE","WORSE","OWES"] },
  { "letters": "agsin", "grid": ["###S","###I","#S#G","GAIN","#N##","#G##"], "words": ["GAIN","SANG","SIGN"] },
  { "letters": "etpys", "grid": ["###P###","TYPES##","###T###","###STEP"], "words": ["TYPES","PETS","STEP"] },
  { "letters": "raeht", "grid": ["##H##","##A##","EARTH","##T#A","####T","####E"], "words": ["EARTH","HART","HATE"] },
  { "letters": "spmuj", "grid": ["##J##","##U##","JUMPS","##P#U","####M"], "words": ["JUMPS","JUMP","SUM"] },
  { "letters": "scpie", "grid": ["##E#P##","##P#ICE","SPICE##","##C#S##"], "words": ["SPICE","EPIC","PIES","ICE"] },
  { "letters": "kwlear", "grid": ["####L##","####E##","####A##","#WALKER","###A###","###K###","WAKE###"], "words": ["WALKER","LAKE","LEAK","WAKE"] },
  { "letters": "obsexr", "grid": ["###S##","##BORE","#B#B##","BOXER#","#X#R##","#E####","#S####"], "words": ["BOXER","BOXES","SOBER","BORE"] },
  { "letters": "oyiplc", "grid": ["C##C##","O##L##","POLICY","Y##P##"], "words": ["POLICY","CLIP","COPY"] },
  { "letters": "ridybh", "grid": ["###B","#H#I","BIRD","#D##"], "words": ["BIRD","BID","HID"] },
  { "letters": "epltan", "grid": ["####PLANT","####L####","####A####","##P#N####","PLANET###","##N######","##E######","##L######"], "words": ["PLANET","PANEL","PLANE","PLANT"] },
  { "letters": "tserik", "grid": ["T#####","R#S##T","I#K##I","E#I##R","STRIKE","##T##S"], "words": ["STRIKE","SKIRT","TIRES","TRIES"] },
  { "letters": "elyrus", "grid": ["###L#R","###U#E","###R#L","SURELY","##U###","##L###","##E###","##S###"], "words": ["SURELY","RULES","LURE","RELY"] },
  { "letters": "cherwt", "grid": ["###T####","###H####","##WRETCH","###E####","CHEW####","R#######","E#######","W#######"], "words": ["WRETCH","THREW","CHEW","CREW"] },
  { "letters": "tnihag", "grid": ["##GAIN","##I###","##A#H#","##N#A#","HATING","####G#"], "words": ["HATING","GIANT","GAIN","HANG"] },
  { "letters": "nisebg", "grid": ["###B##","###E##","###G##","BEGINS","E##N#I","I####G","N####N","G#####","S#####"], "words": ["BEGINS","BEINGS","BEGIN","SIGN"] },
  { "letters": "meupka", "grid": ["###P#A","MAKEUP","A##A#E","E##K##"], "words": ["MAKEUP","PEAK","APE","MAE"] },
  { "letters": "otlrpe", "grid": ["##P###","##L##P","##O##O","PETROL","O####E","E#####","T#####"], "words": ["PETROL","PLOT","POET","POLE"] },
  { "letters": "aciols", "grid": ["#####S#","#SOCIAL","###O#I#","###A#L#","SOIL###"], "words": ["SOCIAL","COAL","SAIL","SOIL"] },
  { "letters": "avgnwi", "grid": ["###G#W##","##WAVING","###I#N##","VAIN#G##"], "words": ["WAVING","GAIN","VAIN","WING"] },
  { "letters": "nitysg", "grid": ["##T##","##Y##","STING","##N##","SIGN#","I####","N####","G####"], "words": ["STING","TYING","SIGN","SING"] },
  { "letters": "rsadet", "grid": ["######D#","######A#","####R#T#","###DARES","####T#S#","####E###","READS###"], "words": ["DARES","DATES","RATES","READS"] },
  { "letters": "lreish", "grid": ["#L#HIRE","#I#E###","HEIR###","#S#S###"], "words": ["HEIR","HERS","HIRE","LIES"] },
  { "letters": "tdeoms", "grid": ["#D#D##","#E#O##","#M#M##","MODEST","##O###","##S###","##E###"], "words": ["MODEST","DEMO","DOME","DOSE"] },
  { "letters": "vsurce", "grid": ["####C#","###CUE","#C##R#","CURSE#","#R####","#V####","#E####"], "words": ["CURSE","CURVE","CURE","CUE"] },
  { "letters": "dmonse", "grid": ["###DOME","###E###","#D#M###","DEMONS#","#M#####","#O#####","#N#####"], "words": ["DEMONS","DEMON","DEMO","DOME"] },
  { "letters": "rswoel", "grid": ["######L#","######O#","######W#","##SLOWER","###O##R#","###S####","ROLES###","###R####"], "words": ["SLOWER","LOSER","LOWER","ROLES"] },
  { "letters": "rioftp", "grid": ["#####P","#####O","#####R","PROFIT","###O##","###R##","RIOT##"], "words": ["PROFIT","FORT","PORT","RIOT"] },
  { "letters": "alfser", "grid": ["SAFER#","##E###","#FALSE","##R###","LASER#"], "words": ["FALSE","FEARS","LASER","SAFER"] },
  { "letters": "smkera", "grid": ["##M#####","A#A#E###","R#R#A###","MAKER###","S#S#SAKE"], "words": ["MAKER","MARKS","ARMS","EARS","SAKE"] },
  { "letters": "dtmisa", "grid": ["######M#","####MAID","#M##I#S#","#A##D#T#","#I##S###","ADMIT###","#S######"], "words": ["ADMIT","MAIDS","MIDST","MAID","MIST"] },
  { "letters": "grueif", "grid": ["#####U","#####R","#####G","FIGURE","##R###","#RIG##","##E###","##FUR#"], "words": ["FIGURE","GRIEF","URGE","FUR","RIG"] },
  { "letters": "evsdli", "grid": ["######L##","##L##DIES","SLIDE#V##","##V###E##","#DEVILS##","##D######"], "words": ["DEVILS","LIVED","LIVES","SLIDE","DIES"] },
  { "letters": "detvir", "grid": ["####T###","####R###","##T#I###","DRIVE###","I#R#DIRT","E#E#####","T#D#####"], "words": ["DRIVE","TIRED","TRIED","DIET","DIRT"] },
  { "letters": "eslivr", "grid": ["#####L###","###L#I###","##SILVER#","###V#E###","###E#RISE","LIES#####"], "words": ["SILVER","LIVER","LIVES","LIES","RISE"] },
  { "letters": "ensyoj", "grid": ["####ONES","#####O##","ENJOYS##","N####E##","JOY#####","O#######","Y#######"], "words": ["ENJOYS","ENJOY","NOSE","ONES","JOY"] },
  { "letters": "latrvse", "grid": ["######T#A##","####S#R#L##","####TRAVELS","####A#V#R##","ALTER#E#T##","####V#L####","####E######"], "words": ["TRAVELS","STARVE","TRAVEL","ALERT","ALTER"] },
  { "letters": "poasuty", "grid": ["#######P#","#######A#","##P##P#Y#","##AUTOPSY","##S##S###","POTS#T###"], "words": ["AUTOPSY","PAST","PAYS","POST","POTS"] },
  { "letters": "gshowin", "grid": ["########S#","########W#","########I#","###SHOWING","###H####G#","###O######","###WINGS##","GOWN######"], "words": ["SHOWING","SHOWN","SWING","WINGS","GOWN"] },
  { "letters": "yleituq", "grid": ["#####LIT#","###Q#I###","##QUIETLY","###I#####","###E#####","QUIT#####"], "words": ["QUIETLY","QUIET","QUIT","LIE","LIT"] },
  { "letters": "arpedgu", "grid": ["#####A","#####G","#####E","ARGUED","R#R###","GUARD#","U#D###","E#E###"], "words": ["ARGUED","ARGUE","GRADE","GUARD","AGED"] },
  { "letters": "tohiels", "grid": ["##H####","#HOLES#","##T####","##E####","##L###H","HOSTILE","O#####I","T#####S","E#####T","L######"], "words": ["HOSTILE","HOTELS","HEIST","HOLES","HOTEL"] },
  { "letters": "napocym", "grid": ["####C#C###","##C#O#O###","##A#M#PONY","COMPANY###","##P#######"], "words": ["COMPANY","CAMP","COMA","COPY","PONY"] },
  { "letters": "fsnrige", "grid": ["#####R##S#","#####E##I#","#####S##N#","#####I##G#","#####G##E#","###FINGERS","###I######","###N######","###G######","FIRES#####","###R######"], "words": ["FINGERS","FINGER","RESIGN","SINGER","FIRES"] },
  { "letters": "iswethc", "grid": ["######W","###E##H","###T##I","#S#H##T","#W#I##E","WITCHES","#T#S###","#C#####","CHEST##"], "words": ["WITCHES","ETHICS","SWITCH","WHITES","CHEST"] },
  { "letters": "ukcyqli", "grid": ["######L#","######U#","####LICK","####U#K#","#Q##C###","QUICKLY#","#I##Y###","#C######","#K######"], "words": ["QUICKLY","LUCKY","QUICK","LICK","LUCK"] },
  { "letters": "ervgaof", "grid": ["##G######","##R#FARE#","##A#O####","FAVOR####","##E#GROVE","####E####"], "words": ["FAVOR","FORGE","GRAVE","GROVE","FARE"] },
  { "letters": "seodtip", "grid": ["###P######","###O######","DIES##D###","###T##E#S#","###E##P#P#","###DEPOSIT","######T#T#","########E#"], "words": ["DEPOSIT","POSTED","DEPOT","SPITE","DIES"] },
  { "letters": "dsriutp", "grid": ["######T#","###S##R#","##STUPID","###R##P#","###I##S#","DRIP####","U#######","S#######","T#######"], "words": ["STUPID","STRIP","TRIPS","DRIP","DUST"] },
  { "letters": "aktigln", "grid": ["LINK#","I####","N#G##","GIANT","##I##","KING#"], "words": ["GIANT","GAIN","KING","LING","LINK"] },
  { "letters": "medapsw", "grid": ["S######","W######","A#M####","PEAS#D#","##P##A#","##SWAMP","#####P#"], "words": ["SWAMP","DAMP","MAPS","PEAS","SWAP"] },
  { "letters": "xinetay", "grid": ["T#E#N###","ANXIETY#","X#I#A###","I#T#TINY"], "words": ["ANXIETY","EXIT","NEAT","TAXI","TINY"] },
  { "letters": "ecouhts", "grid": ["#S####C#","#C####H#","#O####O#","#U####S#","#TOUCHES","####H###","####E###","####S###","SHOUT###"], "words": ["TOUCHES","CHEST","CHOSE","SCOUT","SHOUT"] },
  { "letters": "gsunkil", "grid": ["###L###","##SUING","#L#N###","KINGS##","#N#S###","#K#####","USING##"], "words": ["KINGS","LINKS","LUNGS","SUING","USING"] },
  { "letters": "nlwoihg", "grid": ["#########W","#########I","######LION","######I##G","#G#G##N###","HOWLING###","#W#O######","#N#W######"], "words": ["HOWLING","GLOW","GOWN","LING","LION","WING"] },
  { "letters": "cmiboen", "grid": ["###I####B##","COIN###COMB","###C####N##","##COMBINE##","###M#######","MICE#######"], "words": ["COMBINE","INCOME","BONE","COIN","COMB","MICE"] },
  { "letters": "yilrhgt", "grid": ["##TIL","#R##I","LIGHT","#G###"], "words": ["LIGHT","LIT","RIG","TIL"] },
  { "letters": "rubapek", "grid": ["###B#####","###R#BARK","###A#A###","#BAKER###","#R#E#E###","#E#######","BAKE#####","#K#######"], "words": ["BAKER","BRAKE","BREAK","BAKE","BARE","BARK"] },
  { "letters": "tclesni", "grid": ["######I###","######N###","######S###","###CLIENTS","###L##C##I","###I##T##L","NICEST###E","###N#####N","CENTS####T"], "words": ["CLIENTS","CLIENT","INSECT","NICEST","SILENT","CENTS"] },
  { "letters": "ravngci", "grid": ["###G####","###R#C##","#R#A#I##","CARING##","#C#N#A##","#I##GRAN","#N######","#GAIN###"], "words": ["CARING","RACING","CIGAR","GRAIN","GAIN","GRAN"] },
  { "letters": "otdusie", "grid": ["#####S#","#####U#","#####I#","#####T#","#D###E#","OUTSIDE","#T#T###","#I#U#D#","#E#D#I#","#SUITE#","###O#S#"], "words": ["OUTSIDE","DUTIES","STUDIO","SUITED","SUITE","DIES"] },
  { "letters": "ofgrtes", "grid": ["#######F###","######FORGE","#####F#S###","#####O#T###","###FORGETS#","###R#E#R###","###O#S#####","###G#T#####","FROST######"], "words": ["FORGETS","FOREST","FOSTER","FORGE","FROGS","FROST"] },
  { "letters": "efiucrl", "grid": ["########F","######R#U","#####FILE","######F#L","######L##","###CRUEL#","###L#####","###U#####","CURE#####"], "words": ["CRUEL","RIFLE","CLUE","CURE","FILE","FUEL"] },
  { "letters": "tdenrip", "grid": ["#####PRINT","#####R####","###TRIED##","##D##D####","PRINTED###","##N#######","##E#######","TIRED#####"], "words": ["PRINTED","DINER","PRIDE","PRINT","TIRED","TRIED"] },
  { "letters": "dtsuamr", "grid": ["###A####","###R####","#D#T####","ARMS#S##","#U###M##","#MUSTARD","#S###R#R","#####T#U","#######M"], "words": ["MUSTARD","DRUMS","SMART","ARMS","ARTS","DRUM"] },
  { "letters": "narmfgi", "grid": ["####FIRM","##F#A###","GRAIN###","##I#GAIN","FARM####"], "words": ["GRAIN","FAIR","FANG","FARM","FIRM","GAIN"] },
  { "letters": "iskgnha", "grid": ["#####A#K#","H####S#I#","A#SHAKING","N##A#I#G#","GAIN#N#S#","###G#G###","###S#####"], "words": ["SHAKING","ASKING","HANGS","KINGS","GAIN","HANG"] },
  { "letters": "ehtdnru", "grid": ["########T##","########U##","####H#HERD#","####U###N##","####N#H#E##","####THUNDER","####E#N####","TUNED#T####"], "words": ["THUNDER","HUNTED","TURNED","TUNED","HERD","HUNT"] },
  { "letters": "eldrwac", "grid": ["#####C#C#","###CRADLE","###R#R#E#","###A#E#A#","CLAW#D#R#","R##L#####","E########","W########"], "words": ["CRADLE","CARED","CLEAR","CRAWL","CLAW","CREW"] },
  { "letters": "lactriy", "grid": ["######C#","######L#","######A#","###CITY#","###A#R##","LIAR#I##","###TRAIL","#####L##"], "words": ["TRAIL","TRIAL","CART","CITY","CLAY","LIAR"] },
  { "letters": "hpngsui", "grid": ["HIPS#USING","##U###U###","GUNS##I###","##I###N###","PUSHING###","##H#######"], "words": ["PUSHING","PUNISH","SUING","USING","GUNS","HIPS"] },
  { "letters": "hweylat", "grid": ["####W####","####H##W#","##WEALTHY","##E#L##E#","##A#E##A#","HALT###T#","##T######","##HATE###"], "words": ["WEALTHY","WEALTH","WHALE","WHEAT","HALT","HATE"] },
  { "letters": "oecaldt", "grid": ["####COAL#","######C##","##LOCATED","##O#O#E##","##C#A#D##","DEALT####","##T######","##E######"], "words": ["LOCATED","LOCATE","ACTED","DEALT","COAL","COAT"] },
  { "letters": "necrwdo", "grid": ["######D#","######R#","######O#","####C#W#","###DRONE","##C#O###","##R#W###","#WONDER#","##W#####","OWNED###"], "words": ["WONDER","CROWD","CROWN","DRONE","DROWN","OWNED"] },
  // WORD_FINDER_LEVELS_END
];

export { CAMPAIGN_LEVELS };
export type { WordFinderLevelData };

export const wordFinderCampaign: LevelCampaign<WordFinderLevelData> = {
  gameId: "word-finder",
  levels: staticLevels("word-finder", LEVELS, { difficulty: levelDifficulty }),
  generate(index) {
    const safe = Math.max(1, Math.floor(index) || 1);
    return {
      id: `word-finder-${safe}`,
      index: safe,
      difficulty: levelDifficulty(safe),
      data: generateLevel(safe),
    };
  },
};

export function levelConfig(index: number): WordFinderLevelData {
  return getLevel(wordFinderCampaign, index).data;
}
