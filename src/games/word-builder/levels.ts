/*
 * Campaign data for word-builder. Levels 1-100 are the handcrafted racks ported
 * verbatim from Gaming/word-builder.js; 101+ is the legacy deterministic endless
 * generator (seeded rack generation with target/time tiers).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { generateLevel } from "./logic";

/** Game-specific payload for one word-builder level. Plain serialisable data. */
export interface WordBuilderLevel {
  theme: string;
  clue: string;
  /** Exactly 7 uppercase letters. */
  letters: string;
  /** Words needed to win. */
  target: number;
  /** Chess-clock bank for the level. */
  timeMs: number;
  /** Time lost when skipping a word. */
  passCostMs: number;
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  theme: string;
  clue: string;
  letters: string;
  target: number;
  timeMs: number;
  passCostMs: number;
}

export const CAMPAIGN_LEVELS = 100;
export const RACK_SIZE = 7;

/* Ported verbatim from Gaming/word-builder.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  {"id":1,"theme":"Garden Start","clue":"Kata-kata dari kebun","letters":"ARGSDEN","target":4,"timeMs":120000,"passCostMs":5000},
  {"id":2,"theme":"Play Time","clue":"Ayo main kata","letters":"RPESLAY","target":4,"timeMs":120000,"passCostMs":5000},
  {"id":3,"theme":"Desk Drawer","clue":"Benda di meja","letters":"AELSRTP","target":4,"timeMs":115000,"passCostMs":5000},
  {"id":4,"theme":"Art Corner","clue":"Dunia seni","letters":"PTNIARE","target":4,"timeMs":115000,"passCostMs":5000},
  {"id":5,"theme":"Fruit Basket","clue":"Segar dan manis","letters":"OASENGR","target":5,"timeMs":115000,"passCostMs":5000},
  {"id":6,"theme":"Fix It","clue":"Perbaiki dan susun","letters":"APSRATE","target":5,"timeMs":110000,"passCostMs":5000},
  {"id":7,"theme":"Family","clue":"Kata sehari-hari","letters":"SRNATPE","target":5,"timeMs":110000,"passCostMs":5000},
  {"id":8,"theme":"For Rent","clue":"Cari kata yang pas","letters":"LNRESTA","target":5,"timeMs":110000,"passCostMs":5000},
  {"id":9,"theme":"Stone Yard","clue":"Kuat seperti batu","letters":"AGIRETN","target":5,"timeMs":105000,"passCostMs":5000},
  {"id":10,"theme":"Gem Hunt","clue":"Permata tersembunyi","letters":"RNGAEST","target":5,"timeMs":105000,"passCostMs":5000},
  {"id":11,"theme":"Sky Trail","clue":"Jejak di langit","letters":"RESLAGN","target":5,"timeMs":105000,"passCostMs":5000},
  {"id":12,"theme":"Odd One","clue":"Sedikit aneh","letters":"ATNASER","target":5,"timeMs":100000,"passCostMs":5000},
  {"id":13,"theme":"Town Hall","clue":"Suara rakyat","letters":"ARNETSO","target":5,"timeMs":100000,"passCostMs":5000},
  {"id":14,"theme":"Secret Plot","clue":"Misteri kata","letters":"EANOSTA","target":5,"timeMs":100000,"passCostMs":5000},
  {"id":15,"theme":"Forest","clue":"Di hutan liar","letters":"TAEASNL","target":6,"timeMs":100000,"passCostMs":5000},
  {"id":16,"theme":"Harbor","clue":"Di tepi laut","letters":"GNASILE","target":6,"timeMs":100000,"passCostMs":5000},
  {"id":17,"theme":"Deal","clue":"Buat kesepakatan","letters":"AGEIALN","target":6,"timeMs":95000,"passCostMs":5000},
  {"id":18,"theme":"Stable","clue":"Di kandang kuda","letters":"TSARPNA","target":6,"timeMs":95000,"passCostMs":5000},
  {"id":19,"theme":"Workshop","clue":"Alat pertukangan","letters":"ENDALSR","target":6,"timeMs":95000,"passCostMs":5000},
  {"id":20,"theme":"Quick Sort","clue":"Pilih dengan cepat","letters":"EIGRTSA","target":6,"timeMs":95000,"passCostMs":5000},
  {"id":21,"theme":"Map Quest","clue":"Jelajahi peta","letters":"EAIRGNS","target":6,"timeMs":95000,"passCostMs":5000},
  {"id":22,"theme":"Hot Pan","clue":"Panas membara","letters":"SEGRAAN","target":6,"timeMs":90000,"passCostMs":5000},
  {"id":23,"theme":"Sharp End","clue":"Hati-hati sengat","letters":"SRENGTI","target":6,"timeMs":90000,"passCostMs":5000},
  {"id":24,"theme":"Big Size","clue":"Yang terbesar","letters":"LGSRETA","target":6,"timeMs":90000,"passCostMs":5000},
  {"id":25,"theme":"Trap Door","clue":"Jebakan kata","letters":"TPRAEAN","target":6,"timeMs":90000,"passCostMs":5000},
  {"id":26,"theme":"Wild Cat","clue":"Cepat dan lincah","letters":"BREASTN","target":6,"timeMs":90000,"passCostMs":5000},
  {"id":27,"theme":"Attitude","clue":"Sikap dan kata","letters":"GARINEA","target":6,"timeMs":90000,"passCostMs":5000},
  {"id":28,"theme":"Old Siege","clue":"Mesin kuno","letters":"OANSAER","target":6,"timeMs":90000,"passCostMs":5000},
  {"id":29,"theme":"Make Up","clue":"Perbaiki kesalahan","letters":"NERSOTB","target":6,"timeMs":90000,"passCostMs":5000},
  {"id":30,"theme":"Decoration","clue":"Penuh hiasan","letters":"EATNRSC","target":6,"timeMs":90000,"passCostMs":5000},
  {"id":31,"theme":"Compass","clue":"Arah mata angin","letters":"REOTNIS","target":6,"timeMs":90000,"passCostMs":5000},
  {"id":32,"theme":"Power Food","clue":"Energi tambahan","letters":"PENRIOT","target":6,"timeMs":90000,"passCostMs":5000},
  {"id":33,"theme":"Signpost","clue":"Tunjuk arah","letters":"APRITON","target":6,"timeMs":90000,"passCostMs":5000},
  {"id":34,"theme":"Related","clue":"Saling berkaitan","letters":"EITPNAA","target":6,"timeMs":85000,"passCostMs":5000},
  {"id":35,"theme":"Memory","clue":"Ingat baik-baik","letters":"SNEATIR","target":6,"timeMs":85000,"passCostMs":5000},
  {"id":36,"theme":"Old Tool","clue":"Alat lama","letters":"PANBTRS","target":6,"timeMs":85000,"passCostMs":5000},
  {"id":37,"theme":"Land Measure","clue":"Ukur tanah","letters":"ARPTCNS","target":6,"timeMs":85000,"passCostMs":5000},
  {"id":38,"theme":"Night Prowl","clue":"Pemburu malam","letters":"TANPHRE","target":6,"timeMs":85000,"passCostMs":5000},
  {"id":39,"theme":"Quick Bite","clue":"Gigit cepat","letters":"PSPEARN","target":6,"timeMs":85000,"passCostMs":5000},
  {"id":40,"theme":"Toolbox","clue":"Buka baut","letters":"ENRPASN","target":6,"timeMs":85000,"passCostMs":5000},
  {"id":41,"theme":"Trail Gear","clue":"Perlengkapan jalan","letters":"OGEISRT","target":6,"timeMs":85000,"passCostMs":5000},
  {"id":42,"theme":"Drama","clue":"Panggung sandiwara","letters":"STAAGIE","target":6,"timeMs":85000,"passCostMs":5000},
  {"id":43,"theme":"Rip Tide","clue":"Tarik dan sobek","letters":"EAGNITA","target":6,"timeMs":85000,"passCostMs":5000},
  {"id":44,"theme":"Coast Ride","clue":"Jalur pantai","letters":"OESARTC","target":6,"timeMs":85000,"passCostMs":5000},
  {"id":45,"theme":"Harbor Lift","clue":"Angkat beban","letters":"EASNCDR","target":6,"timeMs":85000,"passCostMs":5000},
  {"id":46,"theme":"Lab Mix","clue":"Campur reaksi","letters":"SCORAAT","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":47,"theme":"Roof Work","clue":"Atap rumah","letters":"TRBLSNE","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":48,"theme":"Stage Role","clue":"Peran panggung","letters":"CTEARNO","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":49,"theme":"Recast","clue":"Susun ulang","letters":"TRSACAE","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":50,"theme":"Scanner","clue":"Amati cermat","letters":"ACSENTA","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":51,"theme":"Deep Focus","clue":"Fokus penuh","letters":"RNATCAS","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":52,"theme":"Tin Can","clue":"Kaleng penyimpan","letters":"RSTEASN","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":53,"theme":"Crafted","clue":"Buatan tangan","letters":"AANRTEC","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":54,"theme":"Sea Bird","clue":"Burung laut","letters":"RSTNEAE","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":55,"theme":"Eye Spy","clue":"Mata tajam","letters":"ATNIERL","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":56,"theme":"Trail Map","clue":"Peta jalur","letters":"ILREATA","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":57,"theme":"Carpentry","clue":"Paku dan palu","letters":"ARLNAIT","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":58,"theme":"Flag Cross","clue":"Tanda silang","letters":"SERTLAI","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":59,"theme":"Market","clue":"Toko ramai","letters":"TAESLRA","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":60,"theme":"Sea Salt","clue":"Asin laut","letters":"IARALST","target":6,"timeMs":80000,"passCostMs":5000},
  {"id":61,"theme":"Stone Roof","clue":"Atap batu","letters":"CTRSEIL","target":7,"timeMs":80000,"passCostMs":5000},
  {"id":62,"theme":"Clear Mind","clue":"Berpikir jernih","letters":"TBARELS","target":7,"timeMs":80000,"passCostMs":5000},
  {"id":63,"theme":"Breeze","clue":"Angin sepoi","letters":"IASREAT","target":7,"timeMs":80000,"passCostMs":5000},
  {"id":64,"theme":"Sewing","clue":"Jahit rapi","letters":"LTSAIRB","target":7,"timeMs":80000,"passCostMs":5000},
  {"id":65,"theme":"Alarm","clue":"Waspada","letters":"AIESBRT","target":7,"timeMs":75000,"passCostMs":5000},
  {"id":66,"theme":"Danger Zone","clue":"Zona bahaya","letters":"SADNGAE","target":6,"timeMs":75000,"passCostMs":5000},
  {"id":67,"theme":"Range","clue":"Jarak jangkau","letters":"SGREADA","target":6,"timeMs":75000,"passCostMs":5000},
  {"id":68,"theme":"Smoothing","clue":"Haluskan","letters":"SANSDRE","target":6,"timeMs":75000,"passCostMs":5000},
  {"id":69,"theme":"Road Trip","clue":"Perjalanan darat","letters":"SEDERNS","target":6,"timeMs":75000,"passCostMs":5000},
  {"id":70,"theme":"Goose","clue":"Angsa liar","letters":"RAENDAG","target":6,"timeMs":75000,"passCostMs":5000},
  {"id":71,"theme":"Red Flag","clue":"Tanda merah","letters":"DNSEBAG","target":7,"timeMs":75000,"passCostMs":5000},
  {"id":72,"theme":"Rage Mode","clue":"Amarah","letters":"EDNRAGE","target":7,"timeMs":75000,"passCostMs":5000},
  {"id":73,"theme":"Chaos","clue":"Kacau balau","letters":"EENGAAR","target":7,"timeMs":75000,"passCostMs":5000},
  {"id":74,"theme":"Grand","clue":"Mewah","letters":"GEEBNRA","target":7,"timeMs":75000,"passCostMs":5000},
  {"id":75,"theme":"Agenda","clue":"Rencana hari ini","letters":"AEBSRGD","target":7,"timeMs":75000,"passCostMs":5000},
  {"id":76,"theme":"Storage","clue":"Gudang kata","letters":"ASEGRTO","target":7,"timeMs":70000,"passCostMs":4000},
  {"id":77,"theme":"Citrus Burst","clue":"Jeruk segar","letters":"SABRENO","target":7,"timeMs":70000,"passCostMs":4000},
  {"id":78,"theme":"Reasoning","clue":"Cari alasan","letters":"SSNAREO","target":7,"timeMs":70000,"passCostMs":4000},
  {"id":79,"theme":"Senora","clue":"Sapa dengan hormat","letters":"SSNEAOD","target":7,"timeMs":70000,"passCostMs":4000},
  {"id":80,"theme":"Nose Around","clue":"Cari-cari","letters":"NNASROE","target":7,"timeMs":70000,"passCostMs":4000},
  {"id":81,"theme":"Lesson","clue":"Belajar terus","letters":"NSRALOE","target":7,"timeMs":70000,"passCostMs":4000},
  {"id":82,"theme":"Loan","clue":"Pinjam kata","letters":"AORSAEL","target":7,"timeMs":70000,"passCostMs":4000},
  {"id":83,"theme":"Salon","clue":"Ruang tamu","letters":"EAALNOR","target":7,"timeMs":70000,"passCostMs":4000},
  {"id":84,"theme":"Arsenal","clue":"Gudang senjata","letters":"NERBOAL","target":7,"timeMs":70000,"passCostMs":4000},
  {"id":85,"theme":"Align","clue":"Luruskan","letters":"LARENIG","target":7,"timeMs":65000,"passCostMs":4000},
  {"id":86,"theme":"Realign","clue":"Atur ulang","letters":"ALRANEI","target":7,"timeMs":65000,"passCostMs":4000},
  {"id":87,"theme":"Regal","clue":"Kerajaan","letters":"RIGNEAB","target":7,"timeMs":65000,"passCostMs":4000},
  {"id":88,"theme":"Earning","clue":"Hasil kerja","letters":"LASREGA","target":7,"timeMs":65000,"passCostMs":4000},
  {"id":89,"theme":"Near","clue":"Makin dekat","letters":"RTEAAGS","target":7,"timeMs":65000,"passCostMs":4000},
  {"id":90,"theme":"Erase","clue":"Hapus jejak","letters":"IAEASRN","target":7,"timeMs":65000,"passCostMs":4000},
  {"id":91,"theme":"Sear","clue":"Panas sekali","letters":"TALPEAS","target":7,"timeMs":70000,"passCostMs":4000},
  {"id":92,"theme":"Gain","clue":"Keuntungan","letters":"LPBASET","target":7,"timeMs":70000,"passCostMs":4000},
  {"id":93,"theme":"Regina","clue":"Ratu kata","letters":"NSGATRA","target":7,"timeMs":65000,"passCostMs":4000},
  {"id":94,"theme":"Syringa","clue":"Bunga ungu","letters":"NGSBTRA","target":7,"timeMs":65000,"passCostMs":4000},
  {"id":95,"theme":"Anger","clue":"Kendalikan emosi","letters":"CAEDGSR","target":7,"timeMs":65000,"passCostMs":4000},
  {"id":96,"theme":"Ranger","clue":"Penjaga hutan","letters":"ONSAECR","target":7,"timeMs":65000,"passCostMs":4000},
  {"id":97,"theme":"Earrings","clue":"Anting-anting","letters":"TBEPARN","target":8,"timeMs":60000,"passCostMs":4000},
  {"id":98,"theme":"Final Erase","clue":"Hapus semua","letters":"RTPSAEB","target":8,"timeMs":60000,"passCostMs":4000},
  {"id":99,"theme":"Last Stand","clue":"Bertahan","letters":"DASRNET","target":8,"timeMs":60000,"passCostMs":4000},
  {"id":100,"theme":"Grand Finale","clue":"Ujian terakhir","letters":"RENTAAI","target":8,"timeMs":60000,"passCostMs":4000},
];

function toLevel(entry: LegacyLevel): WordBuilderLevel {
  return {
    theme: entry.theme,
    clue: entry.clue,
    letters: entry.letters,
    target: entry.target,
    timeMs: entry.timeMs,
    passCostMs: entry.passCostMs,
  };
}

function difficultyFor(index: number): number {
  const level = LEGACY_LEVELS[index - 1];
  if (!level) return 1;
  const timePressure = Math.round((120_000 - level.timeMs) / 12_000);
  const targetPressure = Math.round((level.target - 4) * 1.1);
  return Math.max(1, Math.min(10, 1 + timePressure + targetPressure));
}

/** Legacy endless level (101+): tiered target/time on a seeded rack. */
export function generateEndlessLevel(levelNumber: number): WordBuilderLevel {
  const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNumber));
  const tier = Math.floor((num - 101) / 10);
  const target = Math.min(10, 7 + Math.floor(tier / 3));
  const timeMs = Math.max(50_000, 75_000 - tier * 1_000);
  const passCostMs = timeMs <= 60_000 ? 4_000 : 5_000;
  const seed = ((num * 2654435761) ^ 0x9e3779b9) >>> 0;
  const generated = generateLevel(seed);
  return {
    theme: `Endless ${num}`,
    clue: "Ronde tanpa batas - susun kata secepat mungkin.",
    letters: generated.letters,
    target,
    timeMs,
    passCostMs,
    endless: true,
  };
}

export const wordBuilderCampaign: LevelCampaign<WordBuilderLevel> = {
  gameId: "word-builder",
  levels: staticLevels("word-builder", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `word-builder-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): WordBuilderLevel {
  return getLevel(wordBuilderCampaign, index).data;
}

/** Compact HUD label: "12" for the campaign, "E5" past level 100. */
export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `E${index - CAMPAIGN_LEVELS}` : String(index);
}
