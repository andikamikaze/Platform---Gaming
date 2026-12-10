/*
 * Farming Mini campaign: levels 1-100 are the handcrafted scenarios from
 * Gaming/farming-mini.js; 101+ comes from the deterministic endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { generateEndlessLevel, type FarmLevel } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/farming-mini.js LEVELS. */
const LEGACY_LEVELS: FarmLevel[] = [
  { id:1, name:"Pagi Pertama", seed:2654435761, target:70, seasonMs:258000, startMoney:30, canMax:6, events:[], note:"Capai target koin sebelum musim berakhir." },
  { id:2, name:"Benih Pertama", seed:1013904226, target:80, seasonMs:256000, startMoney:30, canMax:6, events:[], note:"Kelola air dengan cermat." },
  { id:3, name:"Petak Kecil", seed:3668339987, target:90, seasonMs:254000, startMoney:30, canMax:6, events:[], note:"Manfaatkan waktu sebaik mungkin." },
  { id:4, name:"Air Pertama", seed:2027808452, target:100, seasonMs:252000, startMoney:29, canMax:6, events:[], note:"Pilih tanaman yang paling efisien." },
  { id:5, name:"Panen Pertama", seed:387276917, target:110, seasonMs:250000, startMoney:29, canMax:6, events:[{"type":"gift","at":50000,"amount":10}], note:"Jaga tanaman tetap basah." },
  { id:6, name:"Wortel Segar", seed:3041712678, target:120, seasonMs:248000, startMoney:29, canMax:6, events:[], note:"Rencanakan panen beruntun." },
  { id:7, name:"Kebun Rapi", seed:1401181143, target:130, seasonMs:246000, startMoney:29, canMax:6, events:[{"type":"rain","at":86100,"amount":0}], note:"Capai target koin sebelum musim berakhir. Ada hujan membantu." },
  { id:8, name:"Hemat Koin", seed:4055616904, target:140, seasonMs:244000, startMoney:28, canMax:6, events:[], note:"Kelola air dengan cermat." },
  { id:9, name:"Waktu Cukup", seed:2415085369, target:150, seasonMs:242000, startMoney:28, canMax:6, events:[{"type":"market","at":121000,"amount":8}], note:"Manfaatkan waktu sebaik mungkin. Bonus pasar tersedia." },
  { id:10, name:"Ladang Mini", seed:774553834, target:160, seasonMs:240000, startMoney:28, canMax:6, events:[{"type":"gift","at":48000,"amount":10}], note:"Pilih tanaman yang paling efisien." },
  { id:11, name:"Hari Cerah", seed:3428989595, target:160, seasonMs:249000, startMoney:24, canMax:6, events:[], note:"Jaga tanaman tetap basah." },
  { id:12, name:"Tomat Merah", seed:1788458060, target:170, seasonMs:247000, startMoney:24, canMax:6, events:[], note:"Rencanakan panen beruntun." },
  { id:13, name:"Dua Petak", seed:147926525, target:180, seasonMs:246000, startMoney:24, canMax:6, events:[], note:"Capai target koin sebelum musim berakhir." },
  { id:14, name:"Irigasi", seed:2802362286, target:190, seasonMs:244000, startMoney:24, canMax:6, events:[{"type":"rain","at":85400,"amount":0}], note:"Kelola air dengan cermat. Ada hujan membantu." },
  { id:15, name:"Panen Ganda", seed:1161830751, target:200, seasonMs:243000, startMoney:23, canMax:6, events:[{"type":"gift","at":48600,"amount":15}], note:"Manfaatkan waktu sebaik mungkin." },
  { id:16, name:"Pasar Pagi", seed:3816266512, target:210, seasonMs:241000, startMoney:23, canMax:6, events:[], note:"Pilih tanaman yang paling efisien." },
  { id:17, name:"Bibit Campur", seed:2175734977, target:220, seasonMs:240000, startMoney:23, canMax:6, events:[], note:"Jaga tanaman tetap basah." },
  { id:18, name:"Ladang Luas", seed:535203442, target:230, seasonMs:238000, startMoney:23, canMax:6, events:[{"type":"market","at":119000,"amount":12}], note:"Rencanakan panen beruntun. Bonus pasar tersedia." },
  { id:19, name:"Air Hemat", seed:3189639203, target:240, seasonMs:237000, startMoney:23, canMax:6, events:[], note:"Capai target koin sebelum musim berakhir." },
  { id:20, name:"Target Naik", seed:1549107668, target:250, seasonMs:235000, startMoney:22, canMax:6, events:[{"type":"gift","at":47000,"amount":15},{"type":"drought","at":105750,"amount":3000}], note:"Kelola air dengan cermat. Waspada kekeringan." },
  { id:21, name:"Musim Sibuk", seed:4203543429, target:260, seasonMs:234000, startMoney:22, canMax:6, events:[{"type":"rain","at":81900,"amount":0}], note:"Manfaatkan waktu sebaik mungkin. Ada hujan membantu." },
  { id:22, name:"Labu Muda", seed:2563011894, target:270, seasonMs:232000, startMoney:22, canMax:6, events:[], note:"Pilih tanaman yang paling efisien." },
  { id:23, name:"Cuaca Panas", seed:922480359, target:280, seasonMs:231000, startMoney:22, canMax:6, events:[], note:"Jaga tanaman tetap basah." },
  { id:24, name:"Hujan Siang", seed:3576916120, target:290, seasonMs:229000, startMoney:22, canMax:6, events:[{"type":"drought","at":103050,"amount":3000}], note:"Rencanakan panen beruntun. Waspada kekeringan." },
  { id:25, name:"Anggaran Pas", seed:1936384585, target:300, seasonMs:228000, startMoney:21, canMax:6, events:[{"type":"gift","at":45600,"amount":15}], note:"Capai target koin sebelum musim berakhir." },
  { id:26, name:"Tiga Tanaman", seed:295853050, target:290, seasonMs:239000, startMoney:22, canMax:5, events:[], note:"Kelola air dengan cermat." },
  { id:27, name:"Jalan Jauh", seed:2950288811, target:300, seasonMs:238000, startMoney:22, canMax:5, events:[{"type":"market","at":119000,"amount":16}], note:"Manfaatkan waktu sebaik mungkin. Bonus pasar tersedia." },
  { id:28, name:"Panen Cepat", seed:1309757276, target:310, seasonMs:237000, startMoney:22, canMax:5, events:[{"type":"rain","at":82950,"amount":0},{"type":"drought","at":106650,"amount":3500}], note:"Pilih tanaman yang paling efisien. Waspada kekeringan. Ada hujan membantu." },
  { id:29, name:"Stok Air", seed:3964193037, target:320, seasonMs:236000, startMoney:22, canMax:5, events:[], note:"Jaga tanaman tetap basah." },
  { id:30, name:"Kebun Baru", seed:2323661502, target:330, seasonMs:235000, startMoney:22, canMax:5, events:[{"type":"gift","at":47000,"amount":20}], note:"Rencanakan panen beruntun." },
  { id:31, name:"Pagi Berkabut", seed:683129967, target:340, seasonMs:234000, startMoney:21, canMax:5, events:[], note:"Capai target koin sebelum musim berakhir." },
  { id:32, name:"Petani Rajin", seed:3337565728, target:350, seasonMs:233000, startMoney:21, canMax:5, events:[{"type":"drought","at":104850,"amount":3500}], note:"Kelola air dengan cermat. Waspada kekeringan." },
  { id:33, name:"Lahan Sempit", seed:1697034193, target:360, seasonMs:232000, startMoney:21, canMax:5, events:[], note:"Manfaatkan waktu sebaik mungkin." },
  { id:34, name:"Target Serius", seed:56502658, target:370, seasonMs:231000, startMoney:21, canMax:5, events:[], note:"Pilih tanaman yang paling efisien." },
  { id:35, name:"Hematan Benih", seed:2710938419, target:380, seasonMs:230000, startMoney:21, canMax:5, events:[{"type":"rain","at":80500,"amount":0},{"type":"gift","at":46000,"amount":20}], note:"Jaga tanaman tetap basah. Ada hujan membantu." },
  { id:36, name:"Siraman Pagi", seed:1070406884, target:390, seasonMs:229000, startMoney:21, canMax:5, events:[{"type":"market","at":114500,"amount":16},{"type":"drought","at":103050,"amount":3500}], note:"Rencanakan panen beruntun. Waspada kekeringan. Bonus pasar tersedia." },
  { id:37, name:"Panen Sore", seed:3724842645, target:400, seasonMs:228000, startMoney:20, canMax:5, events:[], note:"Capai target koin sebelum musim berakhir." },
  { id:38, name:"Pasar Ramai", seed:2084311110, target:410, seasonMs:227000, startMoney:20, canMax:5, events:[], note:"Kelola air dengan cermat." },
  { id:39, name:"Hari Panjang", seed:443779575, target:420, seasonMs:226000, startMoney:20, canMax:5, events:[], note:"Manfaatkan waktu sebaik mungkin." },
  { id:40, name:"Bonus Pagi", seed:3098215336, target:430, seasonMs:225000, startMoney:20, canMax:5, events:[{"type":"gift","at":45000,"amount":20},{"type":"drought","at":101250,"amount":3500}], note:"Pilih tanaman yang paling efisien. Waspada kekeringan." },
  { id:41, name:"Kemarau Ringan", seed:1457683801, target:440, seasonMs:224000, startMoney:20, canMax:5, events:[], note:"Jaga tanaman tetap basah." },
  { id:42, name:"Angin Kencang", seed:4112119562, target:450, seasonMs:223000, startMoney:20, canMax:5, events:[{"type":"rain","at":78050,"amount":0}], note:"Rencanakan panen beruntun. Ada hujan membantu." },
  { id:43, name:"Ladang Jauh", seed:2471588027, target:460, seasonMs:222000, startMoney:19, canMax:5, events:[], note:"Capai target koin sebelum musim berakhir." },
  { id:44, name:"Waktu Ketat", seed:831056492, target:470, seasonMs:221000, startMoney:19, canMax:5, events:[{"type":"drought","at":99450,"amount":3500}], note:"Kelola air dengan cermat. Waspada kekeringan." },
  { id:45, name:"Modal Tipis", seed:3485492253, target:480, seasonMs:220000, startMoney:19, canMax:5, events:[{"type":"gift","at":44000,"amount":20},{"type":"market","at":110000,"amount":16}], note:"Manfaatkan waktu sebaik mungkin. Bonus pasar tersedia." },
  { id:46, name:"Labu Besar", seed:1844960718, target:462, seasonMs:234000, startMoney:20, canMax:5, events:[], note:"Pilih tanaman yang paling efisien." },
  { id:47, name:"Tomat Banyak", seed:204429183, target:474, seasonMs:233000, startMoney:20, canMax:5, events:[], note:"Jaga tanaman tetap basah." },
  { id:48, name:"Wortel Kilat", seed:2858864944, target:486, seasonMs:232000, startMoney:20, canMax:5, events:[{"type":"drought","at":104400,"amount":4000}], note:"Rencanakan panen beruntun. Waspada kekeringan." },
  { id:49, name:"Hujan Malam", seed:1218333409, target:498, seasonMs:231000, startMoney:20, canMax:5, events:[{"type":"rain","at":80850,"amount":0}], note:"Capai target koin sebelum musim berakhir. Ada hujan membantu." },
  { id:50, name:"Rejeki Pagi", seed:3872769170, target:510, seasonMs:230000, startMoney:20, canMax:5, events:[{"type":"gift","at":46000,"amount":25}], note:"Kelola air dengan cermat." },
  { id:51, name:"Musim Kering", seed:2232237635, target:522, seasonMs:229000, startMoney:20, canMax:5, events:[], note:"Manfaatkan waktu sebaik mungkin." },
  { id:52, name:"Target Tinggi", seed:591706100, target:534, seasonMs:228000, startMoney:19, canMax:5, events:[{"type":"drought","at":102600,"amount":4000}], note:"Pilih tanaman yang paling efisien. Waspada kekeringan." },
  { id:53, name:"Lahan Berbatu", seed:3246141861, target:546, seasonMs:227000, startMoney:19, canMax:5, events:[], note:"Jaga tanaman tetap basah." },
  { id:54, name:"Jarak Jauh", seed:1605610326, target:558, seasonMs:226000, startMoney:19, canMax:5, events:[{"type":"market","at":113000,"amount":20},{"type":"rain","at":158200,"amount":0}], note:"Rencanakan panen beruntun. Ada hujan membantu. Bonus pasar tersedia." },
  { id:55, name:"Air Terbatas", seed:4260046087, target:570, seasonMs:225000, startMoney:19, canMax:5, events:[{"type":"gift","at":45000,"amount":25}], note:"Capai target koin sebelum musim berakhir." },
  { id:56, name:"Panen Besar", seed:2619514552, target:582, seasonMs:224000, startMoney:19, canMax:5, events:[{"type":"rain","at":78400,"amount":0},{"type":"drought","at":100800,"amount":4000}], note:"Kelola air dengan cermat. Waspada kekeringan. Ada hujan membantu." },
  { id:57, name:"Modal Kecil", seed:978983017, target:594, seasonMs:223000, startMoney:19, canMax:5, events:[], note:"Manfaatkan waktu sebaik mungkin." },
  { id:58, name:"Waktu Singkat", seed:3633418778, target:606, seasonMs:222000, startMoney:19, canMax:5, events:[], note:"Pilih tanaman yang paling efisien." },
  { id:59, name:"Cuaca Buruk", seed:1992887243, target:618, seasonMs:221000, startMoney:18, canMax:5, events:[], note:"Jaga tanaman tetap basah." },
  { id:60, name:"Hadiah Pagi", seed:352355708, target:630, seasonMs:220000, startMoney:18, canMax:5, events:[{"type":"gift","at":44000,"amount":25},{"type":"drought","at":99000,"amount":4000},{"type":"rain","at":154000,"amount":0}], note:"Rencanakan panen beruntun. Waspada kekeringan. Ada hujan membantu." },
  { id:61, name:"Hari Berat", seed:3006791469, target:642, seasonMs:219000, startMoney:18, canMax:5, events:[], note:"Capai target koin sebelum musim berakhir." },
  { id:62, name:"Ladang Luas", seed:1366259934, target:654, seasonMs:218000, startMoney:18, canMax:5, events:[], note:"Kelola air dengan cermat." },
  { id:63, name:"Tiga Target", seed:4020695695, target:666, seasonMs:217000, startMoney:18, canMax:5, events:[{"type":"rain","at":75950,"amount":0},{"type":"market","at":108500,"amount":20}], note:"Manfaatkan waktu sebaik mungkin. Ada hujan membantu. Bonus pasar tersedia." },
  { id:64, name:"Kering Panjang", seed:2380164160, target:678, seasonMs:216000, startMoney:18, canMax:5, events:[{"type":"drought","at":97200,"amount":4000}], note:"Pilih tanaman yang paling efisien. Waspada kekeringan." },
  { id:65, name:"Pasar Untung", seed:739632625, target:690, seasonMs:215000, startMoney:18, canMax:5, events:[{"type":"gift","at":43000,"amount":25}], note:"Jaga tanaman tetap basah." },
  { id:66, name:"Bibit Mahal", seed:3394068386, target:694, seasonMs:224000, startMoney:18, canMax:4, events:[{"type":"rain","at":156800,"amount":0}], note:"Rencanakan panen beruntun. Ada hujan membantu." },
  { id:67, name:"Sprint Pagi", seed:1753536851, target:708, seasonMs:223000, startMoney:18, canMax:4, events:[], note:"Capai target koin sebelum musim berakhir." },
  { id:68, name:"Sore Hujan", seed:113005316, target:722, seasonMs:222000, startMoney:18, canMax:4, events:[{"type":"drought","at":99900,"amount":4500}], note:"Kelola air dengan cermat. Waspada kekeringan." },
  { id:69, name:"Hemat Waktu", seed:2767441077, target:736, seasonMs:221000, startMoney:18, canMax:4, events:[], note:"Manfaatkan waktu sebaik mungkin." },
  { id:70, name:"Panen Akhir", seed:1126909542, target:750, seasonMs:220000, startMoney:18, canMax:4, events:[{"type":"rain","at":77000,"amount":0},{"type":"gift","at":44000,"amount":30}], note:"Pilih tanaman yang paling efisien. Ada hujan membantu." },
  { id:71, name:"Kemarau Panas", seed:3781345303, target:764, seasonMs:219000, startMoney:18, canMax:4, events:[], note:"Jaga tanaman tetap basah." },
  { id:72, name:"Badai Kecil", seed:2140813768, target:778, seasonMs:218000, startMoney:18, canMax:4, events:[{"type":"market","at":109000,"amount":24},{"type":"drought","at":98100,"amount":4500},{"type":"rain","at":152600,"amount":0},{"type":"drought","at":54500,"amount":2120}], note:"Rencanakan panen beruntun. Waspada kekeringan. Ada hujan membantu. Bonus pasar tersedia." },
  { id:73, name:"Modal Minim", seed:500282233, target:792, seasonMs:217000, startMoney:17, canMax:4, events:[], note:"Capai target koin sebelum musim berakhir." },
  { id:74, name:"Target Jumbo", seed:3154717994, target:806, seasonMs:216000, startMoney:17, canMax:4, events:[], note:"Kelola air dengan cermat." },
  { id:75, name:"Air Sedikit", seed:1514186459, target:820, seasonMs:215000, startMoney:17, canMax:4, events:[{"type":"gift","at":43000,"amount":30},{"type":"drought","at":53750,"amount":2300}], note:"Manfaatkan waktu sebaik mungkin. Waspada kekeringan." },
  { id:76, name:"Ladang Terjal", seed:4168622220, target:834, seasonMs:214000, startMoney:17, canMax:4, events:[{"type":"drought","at":96300,"amount":4500}], note:"Pilih tanaman yang paling efisien. Waspada kekeringan." },
  { id:77, name:"Hari Pendek", seed:2528090685, target:848, seasonMs:213000, startMoney:17, canMax:4, events:[{"type":"rain","at":74550,"amount":0}], note:"Jaga tanaman tetap basah. Ada hujan membantu." },
  { id:78, name:"Panen Presisi", seed:887559150, target:862, seasonMs:212000, startMoney:17, canMax:4, events:[{"type":"rain","at":148400,"amount":0},{"type":"drought","at":53000,"amount":2480}], note:"Rencanakan panen beruntun. Waspada kekeringan. Ada hujan membantu." },
  { id:79, name:"Pagi Mendung", seed:3541994911, target:876, seasonMs:211000, startMoney:17, canMax:4, events:[], note:"Capai target koin sebelum musim berakhir." },
  { id:80, name:"Bonus Sore", seed:1901463376, target:890, seasonMs:210000, startMoney:17, canMax:4, events:[{"type":"gift","at":42000,"amount":30},{"type":"drought","at":94500,"amount":4500}], note:"Kelola air dengan cermat. Waspada kekeringan." },
  { id:81, name:"Ujian Petani", seed:260931841, target:904, seasonMs:209000, startMoney:16, canMax:4, events:[{"type":"market","at":104500,"amount":24},{"type":"drought","at":52250,"amount":2660}], note:"Manfaatkan waktu sebaik mungkin. Waspada kekeringan. Bonus pasar tersedia." },
  { id:82, name:"Musim Sulit", seed:2915367602, target:918, seasonMs:208000, startMoney:16, canMax:4, events:[], note:"Pilih tanaman yang paling efisien." },
  { id:83, name:"Koin Banyak", seed:1274836067, target:932, seasonMs:207000, startMoney:16, canMax:4, events:[], note:"Jaga tanaman tetap basah." },
  { id:84, name:"Waktu Meleh", seed:3929271828, target:946, seasonMs:206000, startMoney:16, canMax:4, events:[{"type":"rain","at":72100,"amount":0},{"type":"drought","at":92700,"amount":4500},{"type":"rain","at":144200,"amount":0},{"type":"drought","at":51500,"amount":2840}], note:"Rencanakan panen beruntun. Waspada kekeringan. Ada hujan membantu." },
  { id:85, name:"Hampir Habis", seed:2288740293, target:960, seasonMs:205000, startMoney:16, canMax:4, events:[{"type":"gift","at":41000,"amount":30}], note:"Capai target koin sebelum musim berakhir." },
  { id:86, name:"Ladang Master", seed:648208758, target:976, seasonMs:214000, startMoney:16, canMax:4, events:[], note:"Kelola air dengan cermat." },
  { id:87, name:"Hujan Langka", seed:3302644519, target:992, seasonMs:213000, startMoney:16, canMax:4, events:[{"type":"drought","at":53250,"amount":3020}], note:"Manfaatkan waktu sebaik mungkin. Waspada kekeringan." },
  { id:88, name:"Target Puncak", seed:1662112984, target:1008, seasonMs:212000, startMoney:16, canMax:4, events:[{"type":"drought","at":95400,"amount":5000}], note:"Pilih tanaman yang paling efisien. Waspada kekeringan." },
  { id:89, name:"Tekanan Tinggi", seed:21581449, target:1024, seasonMs:211000, startMoney:16, canMax:4, events:[], note:"Jaga tanaman tetap basah." },
  { id:90, name:"Hari Terakhir", seed:2676017210, target:1040, seasonMs:210000, startMoney:16, canMax:4, events:[{"type":"gift","at":42000,"amount":35},{"type":"market","at":105000,"amount":28},{"type":"rain","at":147000,"amount":0},{"type":"drought","at":52500,"amount":3200}], note:"Rencanakan panen beruntun. Waspada kekeringan. Ada hujan membantu. Bonus pasar tersedia." },
  { id:91, name:"Master Kebun", seed:1035485675, target:1056, seasonMs:209000, startMoney:15, canMax:4, events:[{"type":"rain","at":73150,"amount":0}], note:"Capai target koin sebelum musim berakhir. Ada hujan membantu." },
  { id:92, name:"Kemarau Panjang", seed:3689921436, target:1072, seasonMs:208000, startMoney:15, canMax:4, events:[{"type":"drought","at":93600,"amount":5000}], note:"Kelola air dengan cermat. Waspada kekeringan." },
  { id:93, name:"Modal Pas-pasan", seed:2049389901, target:1088, seasonMs:207000, startMoney:15, canMax:4, events:[{"type":"drought","at":51750,"amount":3380}], note:"Manfaatkan waktu sebaik mungkin. Waspada kekeringan." },
  { id:94, name:"Sprint Akhir", seed:408858366, target:1104, seasonMs:206000, startMoney:15, canMax:4, events:[], note:"Pilih tanaman yang paling efisien." },
  { id:95, name:"Labu Emas", seed:3063294127, target:1120, seasonMs:205000, startMoney:15, canMax:4, events:[{"type":"gift","at":41000,"amount":35}], note:"Jaga tanaman tetap basah." },
  { id:96, name:"Tomat Premium", seed:1422762592, target:1136, seasonMs:204000, startMoney:15, canMax:4, events:[{"type":"drought","at":91800,"amount":5000},{"type":"rain","at":142800,"amount":0},{"type":"drought","at":51000,"amount":3560}], note:"Rencanakan panen beruntun. Waspada kekeringan. Ada hujan membantu." },
  { id:97, name:"Wortel Express", seed:4077198353, target:1152, seasonMs:203000, startMoney:14, canMax:4, events:[], note:"Capai target koin sebelum musim berakhir." },
  { id:98, name:"Panen Sempurna", seed:2436666818, target:1168, seasonMs:202000, startMoney:14, canMax:4, events:[{"type":"rain","at":70700,"amount":0}], note:"Kelola air dengan cermat. Ada hujan membantu." },
  { id:99, name:"Legendaris", seed:796135283, target:1184, seasonMs:201000, startMoney:14, canMax:4, events:[{"type":"market","at":100500,"amount":28},{"type":"drought","at":50250,"amount":3740}], note:"Manfaatkan waktu sebaik mungkin. Waspada kekeringan. Bonus pasar tersedia." },
  { id:100, name:"Panen Raya", seed:3450571044, target:1200, seasonMs:200000, startMoney:14, canMax:4, events:[{"type":"gift","at":40000,"amount":35},{"type":"drought","at":90000,"amount":5000},{"type":"gift","at":30000,"amount":20},{"type":"rain","at":90000,"amount":0},{"type":"market","at":120000,"amount":20}], note:"Pilih tanaman yang paling efisien. Waspada kekeringan. Ada hujan membantu. Bonus pasar tersedia." },
];

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const farmingCampaign: LevelCampaign<FarmLevel> = {
  gameId: "farming-mini",
  levels: staticLevels("farming-mini", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `farming-mini-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): FarmLevel {
  return getLevel(farmingCampaign, index).data;
}
