import { defineCampaign, staticLevels } from "../../engine/levels";
import type {
  LevelCampaign,
  LevelEnvelope,
  LevelProblem,
  LevelValidator,
} from "../../engine/levels";
import {
  BUILD,
  MAX_LV,
  RES_OF,
  cityNode,
  genMap,
  newState,
  runBotTurn,
  tot,
} from "./logic";
import type { BuildingType, RoeLevelData, RoeState, Seat } from "./logic";

export const GAME_ID = "rise-of-empires";
export const LEGACY_LEVEL_COUNT = 100;

/*
 * The 100 handcrafted levels are the legacy campaign table, extracted verbatim
 * from `Gaming/rise-of-empires.js` (level 1 "Perkemahan Pertama" ... level 100
 * "Kejatuhan Kaisar"). The legacy file already ships a complete campaign, so
 * nothing had to be extended.
 */
export const ROE_LEVELS: readonly RoeLevelData[] = [
  {"id":1,"name":"Perkemahan Pertama","seed":1361,"briefing":"Kuasai sumber daya sekitar dan hancurkan kota musuh.","pRes":{"food":520,"wood":520,"stone":280,"gold":90},"eRes":{"food":220,"wood":220,"stone":100,"gold":20},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":4,"cav":2,"arc":2,"sie":0},"pHP":100,"eHP":80,"botCap":30,"botAggro":0.75,"botPassive":true,"first":"player","pSlots":["farm","lumber","barracks",null,null,null,null,null]},
  {"id":2,"name":"Ladang Terbuka","seed":1722,"briefing":"Bangun ekonomi lalu kirim serangan pertama.","pRes":{"food":518,"wood":518,"stone":279,"gold":90},"eRes":{"food":223,"wood":223,"stone":102,"gold":21},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":4,"cav":2,"arc":2,"sie":0},"pHP":100,"eHP":81,"botCap":32,"botAggro":0.76,"botPassive":true,"first":"coin","pSlots":["farm","lumber",null,null,null,null,null,null]},
  {"id":3,"name":"Hutan Pagar","seed":2083,"briefing":"Amankan hutan dan batu sebelum musuh menguat.","pRes":{"food":516,"wood":516,"stone":278,"gold":89},"eRes":{"food":226,"wood":226,"stone":104,"gold":22},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":4,"cav":2,"arc":2,"sie":0},"pHP":100,"eHP":81,"botCap":33,"botAggro":0.77,"botPassive":false,"first":"coin"},
  {"id":4,"name":"Tambang Awal","seed":2444,"briefing":"Gunakan ladang dekat untuk mempercepat latihan.","pRes":{"food":515,"wood":515,"stone":276,"gold":89},"eRes":{"food":228,"wood":228,"stone":107,"gold":24},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":5,"cav":2,"arc":2,"sie":0},"pHP":100,"eHP":82,"botCap":35,"botAggro":0.78,"botPassive":false,"first":"coin"},
  {"id":5,"name":"Emas Kecil","seed":1750,"briefing":"Rebut emas awal untuk unggul ekonomi.","pRes":{"food":513,"wood":513,"stone":275,"gold":89},"eRes":{"food":231,"wood":231,"stone":109,"gold":25},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":5,"cav":3,"arc":3,"sie":0},"pHP":100,"eHP":83,"botCap":37,"botAggro":0.78,"botPassive":false,"first":"coin"},
  {"id":6,"name":"Patroli Pagi","seed":2111,"briefing":"Bot masih lambat - manfaatkan waktu membangun.","pRes":{"food":511,"wood":511,"stone":274,"gold":88},"eRes":{"food":234,"wood":234,"stone":111,"gold":26},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":5,"cav":3,"arc":3,"sie":0},"pHP":100,"eHP":84,"botCap":39,"botAggro":0.79,"botPassive":false,"first":"coin"},
  {"id":7,"name":"Jembatan Kayu","seed":2101,"briefing":"Kirim pasukan kecil untuk mengumpulkan lalu serang camp.","pRes":{"food":509,"wood":509,"stone":273,"gold":88},"eRes":{"food":237,"wood":237,"stone":113,"gold":27},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":5,"cav":3,"arc":3,"sie":0},"pHP":100,"eHP":84,"botCap":40,"botAggro":0.8,"botPassive":false,"first":"coin"},
  {"id":8,"name":"Bukit Batu","seed":2462,"briefing":"Naikkan barracks dan latih pasukan campuran.","pRes":{"food":507,"wood":507,"stone":272,"gold":88},"eRes":{"food":240,"wood":240,"stone":116,"gold":28},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":6,"cav":3,"arc":3,"sie":0},"pHP":100,"eHP":85,"botCap":42,"botAggro":0.81,"botPassive":false,"first":"coin"},
  {"id":9,"name":"Sungai Dangkal","seed":2823,"briefing":"Pertahankan kota sambil membuka peta.","pRes":{"food":505,"wood":505,"stone":270,"gold":88},"eRes":{"food":243,"wood":243,"stone":118,"gold":30},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":6,"cav":3,"arc":3,"sie":0},"pHP":100,"eHP":86,"botCap":44,"botAggro":0.82,"botPassive":false,"first":"coin"},
  {"id":10,"name":"Gerbang Kayu","seed":2129,"briefing":"Serangan terarah akan meruntuhkan gerbang kayu.","pRes":{"food":504,"wood":504,"stone":269,"gold":87},"eRes":{"food":245,"wood":245,"stone":120,"gold":31},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":6,"cav":3,"arc":3,"sie":0},"pHP":100,"eHP":86,"botCap":45,"botAggro":0.83,"botPassive":false,"first":"enemy"},
  {"id":11,"name":"Penjaga Utara","seed":2490,"briefing":"Musuh mulai melatih pasukan lebih rutin.","pRes":{"food":502,"wood":502,"stone":268,"gold":87},"eRes":{"food":248,"wood":248,"stone":122,"gold":32},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":6,"cav":3,"arc":3,"sie":0},"pHP":100,"eHP":87,"botCap":47,"botAggro":0.84,"botPassive":false,"first":"coin"},
  {"id":12,"name":"Rawa Kabut","seed":2851,"briefing":"Jaga jarak, kumpulkan sumber daya, lalu tekan.","pRes":{"food":500,"wood":500,"stone":267,"gold":87},"eRes":{"food":251,"wood":251,"stone":124,"gold":33},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":6,"cav":4,"arc":4,"sie":0},"pHP":100,"eHP":88,"botCap":49,"botAggro":0.84,"botPassive":false,"first":"coin"},
  {"id":13,"name":"Lembah Gandum","seed":3212,"briefing":"Ekonomi kuat adalah kunci kemenangan.","pRes":{"food":498,"wood":498,"stone":265,"gold":86},"eRes":{"food":254,"wood":254,"stone":127,"gold":35},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":7,"cav":4,"arc":4,"sie":0},"pHP":100,"eHP":88,"botCap":51,"botAggro":0.85,"botPassive":false,"first":"coin"},
  {"id":14,"name":"Tebing Abu","seed":3202,"briefing":"Musuh punya lebih banyak batu - waspadai tembok.","pRes":{"food":496,"wood":496,"stone":264,"gold":86},"eRes":{"food":257,"wood":257,"stone":129,"gold":36},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":7,"cav":4,"arc":4,"sie":0},"pHP":100,"eHP":89,"botCap":52,"botAggro":0.86,"botPassive":false,"first":"coin"},
  {"id":15,"name":"Pos Emas","seed":2508,"briefing":"Rebut node emas untuk mempercepat upgrade.","pRes":{"food":495,"wood":495,"stone":263,"gold":86},"eRes":{"food":260,"wood":260,"stone":131,"gold":37},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":7,"cav":4,"arc":4,"sie":0},"pHP":100,"eHP":90,"botCap":54,"botAggro":0.87,"botPassive":false,"first":"coin"},
  {"id":16,"name":"Serangan Fajar","seed":2869,"briefing":"Serang cepat sebelum bot menumpuk pasukan.","pRes":{"food":493,"wood":493,"stone":262,"gold":85},"eRes":{"food":262,"wood":262,"stone":133,"gold":38},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":7,"cav":4,"arc":4,"sie":0},"pHP":100,"eHP":91,"botCap":56,"botAggro":0.88,"botPassive":false,"first":"coin"},
  {"id":17,"name":"Jalur Kavaleri","seed":3230,"briefing":"Campur kavaleri dan pemanah untuk counter.","pRes":{"food":491,"wood":491,"stone":261,"gold":85},"eRes":{"food":265,"wood":265,"stone":136,"gold":39},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":8,"cav":4,"arc":4,"sie":0},"pHP":100,"eHP":91,"botCap":57,"botAggro":0.89,"botPassive":false,"first":"coin"},
  {"id":18,"name":"Benteng Pasir","seed":3591,"briefing":"Kota musuh lebih siap; bawa pasukan cukup.","pRes":{"food":489,"wood":489,"stone":259,"gold":85},"eRes":{"food":268,"wood":268,"stone":138,"gold":41},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":8,"cav":4,"arc":4,"sie":0},"pHP":100,"eHP":92,"botCap":59,"botAggro":0.9,"botPassive":false,"first":"coin"},
  {"id":19,"name":"Hutan Lebat","seed":3952,"briefing":"Medan luas - manfaatkan march paralel.","pRes":{"food":487,"wood":487,"stone":258,"gold":85},"eRes":{"food":271,"wood":271,"stone":140,"gold":42},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":8,"cav":5,"arc":5,"sie":0},"pHP":100,"eHP":93,"botCap":61,"botAggro":0.9,"botPassive":false,"first":"coin"},
  {"id":20,"name":"Tambang Tua","seed":3258,"briefing":"Tambang tua memberi sumber daya besar, rebut cepat.","pRes":{"food":485,"wood":485,"stone":257,"gold":84},"eRes":{"food":274,"wood":274,"stone":142,"gold":43},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":8,"cav":5,"arc":5,"sie":0},"pHP":100,"eHP":93,"botCap":63,"botAggro":0.91,"botPassive":false,"first":"enemy"},
  {"id":21,"name":"Pagar Besi","seed":3248,"briefing":"Musuh mulai agresif. Siapkan pertahanan.","pRes":{"food":484,"wood":484,"stone":256,"gold":84},"eRes":{"food":277,"wood":277,"stone":144,"gold":44},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":8,"cav":5,"arc":5,"sie":0},"pHP":100,"eHP":94,"botCap":64,"botAggro":0.92,"botPassive":false,"first":"coin"},
  {"id":22,"name":"Perbukitan","seed":3609,"briefing":"Gunakan siege saat menyerang kota.","pRes":{"food":482,"wood":482,"stone":255,"gold":84},"eRes":{"food":279,"wood":279,"stone":147,"gold":45},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":9,"cav":5,"arc":5,"sie":1},"pHP":100,"eHP":95,"botCap":66,"botAggro":0.93,"botPassive":false,"first":"coin"},
  {"id":23,"name":"Rute Karavan","seed":3970,"briefing":"Karavan musuh kuat di ekonomi - tekan lebih awal.","pRes":{"food":480,"wood":480,"stone":253,"gold":83},"eRes":{"food":282,"wood":282,"stone":149,"gold":47},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":9,"cav":5,"arc":5,"sie":1},"pHP":100,"eHP":96,"botCap":68,"botAggro":0.94,"botPassive":false,"first":"coin"},
  {"id":24,"name":"Garnisun Kecil","seed":4331,"briefing":"Garnisun musuh lebih besar dari sebelumnya.","pRes":{"food":478,"wood":478,"stone":252,"gold":83},"eRes":{"food":285,"wood":285,"stone":151,"gold":48},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":9,"cav":5,"arc":5,"sie":1},"pHP":100,"eHP":96,"botCap":69,"botAggro":0.95,"botPassive":false,"first":"coin"},
  {"id":25,"name":"Benteng Merah","seed":3637,"briefing":"Benteng merah butuh pasukan campuran.","pRes":{"food":476,"wood":476,"stone":251,"gold":83},"eRes":{"food":288,"wood":288,"stone":153,"gold":49},"pArmy":{"inf":10,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":9,"cav":5,"arc":5,"sie":1},"pHP":100,"eHP":97,"botCap":71,"botAggro":0.96,"botPassive":false,"first":"coin"},
  {"id":26,"name":"Padang Angin","seed":3998,"briefing":"Cuaca buruk di padang - rencanakan march dengan baik.","pRes":{"food":475,"wood":475,"stone":250,"gold":82},"eRes":{"food":291,"wood":291,"stone":156,"gold":50},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":10,"cav":6,"arc":6,"sie":1},"pHP":100,"eHP":98,"botCap":73,"botAggro":0.96,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":27,"name":"Dermaga Batu","seed":4359,"briefing":"Dermaga batu dijaga ketat.","pRes":{"food":473,"wood":473,"stone":248,"gold":82},"eRes":{"food":294,"wood":294,"stone":158,"gold":52},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":10,"cav":6,"arc":6,"sie":1},"pHP":100,"eHP":98,"botCap":75,"botAggro":0.97,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":28,"name":"Hutan Pinus","seed":4349,"briefing":"Musuh punya pasukan awal lebih banyak.","pRes":{"food":471,"wood":471,"stone":247,"gold":82},"eRes":{"food":296,"wood":296,"stone":160,"gold":53},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":10,"cav":6,"arc":6,"sie":1},"pHP":100,"eHP":99,"botCap":76,"botAggro":0.98,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":29,"name":"Lereng Emas","seed":4710,"briefing":"Emas jadi rebutan utama level ini.","pRes":{"food":469,"wood":469,"stone":246,"gold":82},"eRes":{"food":299,"wood":299,"stone":162,"gold":54},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":10,"cav":6,"arc":6,"sie":1},"pHP":100,"eHP":100,"botCap":78,"botAggro":0.99,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":30,"name":"Menara Jaga","seed":4016,"briefing":"Menara jaga musuh memperlambat seranganmu.","pRes":{"food":467,"wood":467,"stone":245,"gold":81},"eRes":{"food":302,"wood":302,"stone":164,"gold":55},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":10,"cav":6,"arc":6,"sie":1},"pHP":100,"eHP":101,"botCap":80,"botAggro":1,"botPassive":false,"first":"enemy","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":31,"name":"Badai Pasir","seed":4377,"briefing":"Badai pasir: sumber daya awal lebih ketat.","pRes":{"food":465,"wood":465,"stone":244,"gold":81},"eRes":{"food":305,"wood":305,"stone":167,"gold":56},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":11,"cav":6,"arc":6,"sie":1},"pHP":100,"eHP":101,"botCap":82,"botAggro":1.01,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":32,"name":"Jalur Gunung","seed":4738,"briefing":"Jalur gunung memaksa march lebih panjang.","pRes":{"food":464,"wood":464,"stone":242,"gold":81},"eRes":{"food":308,"wood":308,"stone":169,"gold":58},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":11,"cav":6,"arc":6,"sie":1},"pHP":100,"eHP":102,"botCap":83,"botAggro":1.02,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":33,"name":"Rawa Gelap","seed":5099,"briefing":"Rawa gelap menyembunyikan ancaman camp kuat.","pRes":{"food":462,"wood":462,"stone":241,"gold":80},"eRes":{"food":311,"wood":311,"stone":171,"gold":59},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":11,"cav":7,"arc":7,"sie":1},"pHP":100,"eHP":103,"botCap":85,"botAggro":1.02,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":34,"name":"Benteng Ganda","seed":5460,"briefing":"Musuh punya dua jalur serangan.","pRes":{"food":460,"wood":460,"stone":240,"gold":80},"eRes":{"food":313,"wood":313,"stone":173,"gold":60},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":11,"cav":7,"arc":7,"sie":2},"pHP":100,"eHP":103,"botCap":87,"botAggro":1.03,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":35,"name":"Gerbang Batu","seed":4395,"briefing":"Gerbang batu butuh siege yang matang.","pRes":{"food":458,"wood":458,"stone":239,"gold":80},"eRes":{"food":316,"wood":316,"stone":176,"gold":61},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":12,"cav":7,"arc":7,"sie":2},"pHP":100,"eHP":104,"botCap":88,"botAggro":1.04,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":36,"name":"Pasukan Bayaran","seed":4756,"briefing":"Pasukan bayaran musuh lebih kuat.","pRes":{"food":456,"wood":456,"stone":238,"gold":79},"eRes":{"food":319,"wood":319,"stone":178,"gold":62},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":12,"cav":7,"arc":7,"sie":2},"pHP":100,"eHP":105,"botCap":90,"botAggro":1.05,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":37,"name":"Lembah Besi","seed":5117,"briefing":"Lembah besi kaya batu - rebut untuk tembok.","pRes":{"food":455,"wood":455,"stone":236,"gold":79},"eRes":{"food":322,"wood":322,"stone":180,"gold":64},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":12,"cav":7,"arc":7,"sie":2},"pHP":100,"eHP":105,"botCap":92,"botAggro":1.06,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":38,"name":"Kota Tua","seed":5478,"briefing":"Kota tua musuh punya HP lebih tinggi.","pRes":{"food":453,"wood":453,"stone":235,"gold":79},"eRes":{"food":325,"wood":325,"stone":182,"gold":65},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":12,"cav":7,"arc":7,"sie":2},"pHP":100,"eHP":106,"botCap":94,"botAggro":1.07,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":39,"name":"Puncak Kabut","seed":5839,"briefing":"Kabut tebal: main aman dan kumpulkan intel lewat serangan kecil.","pRes":{"food":451,"wood":451,"stone":234,"gold":78},"eRes":{"food":327,"wood":327,"stone":184,"gold":66},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":12,"cav":7,"arc":7,"sie":2},"pHP":100,"eHP":107,"botCap":95,"botAggro":1.08,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":40,"name":"Ladang Luas","seed":5145,"briefing":"Ladang luas memberi keuntungan ekonomi jika kamu cepat.","pRes":{"food":449,"wood":449,"stone":233,"gold":78},"eRes":{"food":330,"wood":330,"stone":187,"gold":67},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":13,"cav":8,"arc":8,"sie":2},"pHP":100,"eHP":108,"botCap":97,"botAggro":1.08,"botPassive":false,"first":"enemy","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":41,"name":"Serbu Cepat","seed":5506,"briefing":"Bot akan menyerang lebih cepat dari biasa.","pRes":{"food":447,"wood":447,"stone":232,"gold":78},"eRes":{"food":333,"wood":333,"stone":189,"gold":68},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":13,"cav":8,"arc":8,"sie":2},"pHP":100,"eHP":108,"botCap":99,"botAggro":1.09,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":42,"name":"Pertahanan Kuat","seed":5496,"briefing":"Pertahanan musuh diperkuat sejak awal.","pRes":{"food":445,"wood":445,"stone":230,"gold":78},"eRes":{"food":336,"wood":336,"stone":191,"gold":70},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":13,"cav":8,"arc":8,"sie":2},"pHP":100,"eHP":109,"botCap":100,"botAggro":1.1,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":43,"name":"Tambang Dalam","seed":5857,"briefing":"Tambang dalam diperebutkan - jangan terlambat.","pRes":{"food":444,"wood":444,"stone":229,"gold":77},"eRes":{"food":339,"wood":339,"stone":193,"gold":71},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":13,"cav":8,"arc":8,"sie":2},"pHP":100,"eHP":110,"botCap":102,"botAggro":1.11,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":44,"name":"Hutan Terlarang","seed":6218,"briefing":"Hutan terlarang penuh camp berbahaya.","pRes":{"food":442,"wood":442,"stone":228,"gold":77},"eRes":{"food":342,"wood":342,"stone":196,"gold":72},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":14,"cav":8,"arc":8,"sie":2},"pHP":100,"eHP":110,"botCap":104,"botAggro":1.12,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":45,"name":"Benteng Sungai","seed":5524,"briefing":"Benteng sungai punya garnisun besar.","pRes":{"food":440,"wood":440,"stone":227,"gold":77},"eRes":{"food":344,"wood":344,"stone":198,"gold":73},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":14,"cav":8,"arc":8,"sie":2},"pHP":100,"eHP":111,"botCap":106,"botAggro":1.13,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":46,"name":"Pengepungan","seed":5885,"briefing":"Pengepungan butuh persiapan logistik.","pRes":{"food":438,"wood":438,"stone":225,"gold":76},"eRes":{"food":347,"wood":347,"stone":200,"gold":75},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":14,"cav":8,"arc":8,"sie":2},"pHP":100,"eHP":112,"botCap":107,"botAggro":1.14,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":47,"name":"Jalur Emas","seed":6246,"briefing":"Jalur emas menentukan pemenang level ini.","pRes":{"food":436,"wood":436,"stone":224,"gold":76},"eRes":{"food":350,"wood":350,"stone":202,"gold":76},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":14,"cav":9,"arc":9,"sie":3},"pHP":100,"eHP":113,"botCap":109,"botAggro":1.14,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":48,"name":"Dataran Tinggi","seed":6607,"briefing":"Dataran tinggi memberi posisi strategis.","pRes":{"food":435,"wood":435,"stone":223,"gold":76},"eRes":{"food":353,"wood":353,"stone":204,"gold":77},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":14,"cav":9,"arc":9,"sie":3},"pHP":100,"eHP":113,"botCap":111,"botAggro":1.15,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":49,"name":"Kubu Selatan","seed":6597,"briefing":"Kubu selatan punya pasukan awal kuat.","pRes":{"food":433,"wood":433,"stone":222,"gold":75},"eRes":{"food":356,"wood":356,"stone":207,"gold":78},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":15,"cav":9,"arc":9,"sie":3},"pHP":100,"eHP":114,"botCap":112,"botAggro":1.16,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks",null,"hospital",null,null,null]},
  {"id":50,"name":"Benteng Baja","seed":5903,"briefing":"Benteng baja membutuhkan siege berulang.","pRes":{"food":431,"wood":431,"stone":221,"gold":75},"eRes":{"food":359,"wood":359,"stone":209,"gold":79},"pArmy":{"inf":9,"cav":5,"arc":5,"sie":0},"eArmy":{"inf":15,"cav":9,"arc":9,"sie":3},"pHP":100,"eHP":115,"botCap":114,"botAggro":1.17,"botPassive":false,"first":"enemy","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":51,"name":"Armada Darat","seed":6264,"briefing":"Armada darat musuh menyerang dalam gelombang.","pRes":{"food":429,"wood":429,"stone":219,"gold":75},"eRes":{"food":361,"wood":361,"stone":211,"gold":81},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":0},"eArmy":{"inf":15,"cav":9,"arc":9,"sie":3},"pHP":100,"eHP":115,"botCap":116,"botAggro":1.18,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":52,"name":"Badai Panah","seed":6625,"briefing":"Pemanah musuh dominan - kirim infanteri.","pRes":{"food":427,"wood":427,"stone":218,"gold":75},"eRes":{"food":364,"wood":364,"stone":213,"gold":82},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":0},"eArmy":{"inf":15,"cav":9,"arc":9,"sie":3},"pHP":100,"eHP":116,"botCap":118,"botAggro":1.19,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":53,"name":"Dinding Tebal","seed":6986,"briefing":"Dinding musuh tebal; siapkan siege ekstra.","pRes":{"food":425,"wood":425,"stone":217,"gold":74},"eRes":{"food":367,"wood":367,"stone":216,"gold":83},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":0},"eArmy":{"inf":16,"cav":9,"arc":9,"sie":3},"pHP":100,"eHP":117,"botCap":119,"botAggro":1.2,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":54,"name":"Lembah Perang","seed":7347,"briefing":"Lembah perang penuh pertempuran kecil.","pRes":{"food":424,"wood":424,"stone":216,"gold":74},"eRes":{"food":370,"wood":370,"stone":218,"gold":84},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":0},"eArmy":{"inf":16,"cav":9,"arc":9,"sie":3},"pHP":100,"eHP":117,"botCap":121,"botAggro":1.21,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":55,"name":"Kota Baja","seed":6653,"briefing":"Kota baja musuh sangat tangguh.","pRes":{"food":422,"wood":422,"stone":215,"gold":74},"eRes":{"food":373,"wood":373,"stone":220,"gold":85},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":0},"eArmy":{"inf":16,"cav":10,"arc":10,"sie":3},"pHP":100,"eHP":118,"botCap":123,"botAggro":1.21,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":56,"name":"Serangan Malam","seed":6643,"briefing":"Serangan malam: bot lebih agresif.","pRes":{"food":420,"wood":420,"stone":213,"gold":73},"eRes":{"food":376,"wood":376,"stone":222,"gold":87},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":0},"eArmy":{"inf":16,"cav":10,"arc":10,"sie":3},"pHP":100,"eHP":119,"botCap":124,"botAggro":1.22,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":57,"name":"Bukit Berdarah","seed":7004,"briefing":"Bukit berdarah - ekspektasi korban tinggi.","pRes":{"food":418,"wood":418,"stone":212,"gold":73},"eRes":{"food":378,"wood":378,"stone":224,"gold":88},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":0},"eArmy":{"inf":16,"cav":10,"arc":10,"sie":3},"pHP":100,"eHP":120,"botCap":126,"botAggro":1.23,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":58,"name":"Jalur Pasokan","seed":7365,"briefing":"Jalur pasokan musuh kuat; putus dengan tekanan.","pRes":{"food":416,"wood":416,"stone":211,"gold":73},"eRes":{"food":381,"wood":381,"stone":227,"gold":89},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":0},"eArmy":{"inf":17,"cav":10,"arc":10,"sie":3},"pHP":100,"eHP":120,"botCap":128,"botAggro":1.24,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":59,"name":"Benteng Api","seed":7726,"briefing":"Benteng api menyerang lebih awal.","pRes":{"food":415,"wood":415,"stone":210,"gold":72},"eRes":{"food":384,"wood":384,"stone":229,"gold":90},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":0},"eArmy":{"inf":17,"cav":10,"arc":10,"sie":4},"pHP":100,"eHP":121,"botCap":130,"botAggro":1.25,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":60,"name":"Garnisun Besar","seed":7032,"briefing":"Garnisun besar menunggu di kota musuh.","pRes":{"food":413,"wood":413,"stone":208,"gold":72},"eRes":{"food":387,"wood":387,"stone":231,"gold":92},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":17,"cav":10,"arc":10,"sie":4},"pHP":100,"eHP":122,"botCap":131,"botAggro":1.26,"botPassive":false,"first":"enemy","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":61,"name":"Raja Bukit","seed":7393,"briefing":"Raja bukit menguasai tengah peta.","pRes":{"food":411,"wood":411,"stone":207,"gold":72},"eRes":{"food":390,"wood":390,"stone":233,"gold":93},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":17,"cav":10,"arc":10,"sie":4},"pHP":100,"eHP":122,"botCap":133,"botAggro":1.27,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":62,"name":"Pagar Baja","seed":7754,"briefing":"Pagar baja musuh naik cepat.","pRes":{"food":409,"wood":409,"stone":206,"gold":72},"eRes":{"food":393,"wood":393,"stone":236,"gold":94},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":18,"cav":11,"arc":11,"sie":4},"pHP":100,"eHP":123,"botCap":135,"botAggro":1.27,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":63,"name":"Hutan Hitam","seed":7744,"briefing":"Hutan hitam menyulitkan ekonomi.","pRes":{"food":407,"wood":407,"stone":205,"gold":71},"eRes":{"food":395,"wood":395,"stone":238,"gold":95},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":18,"cav":11,"arc":11,"sie":4},"pHP":100,"eHP":124,"botCap":136,"botAggro":1.28,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":64,"name":"Tambang Emas","seed":8105,"briefing":"Tambang emas musuh memberi keunggulan besar.","pRes":{"food":405,"wood":405,"stone":204,"gold":71},"eRes":{"food":398,"wood":398,"stone":240,"gold":96},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":18,"cav":11,"arc":11,"sie":4},"pHP":100,"eHP":125,"botCap":138,"botAggro":1.29,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":65,"name":"Benteng Utara","seed":7411,"briefing":"Benteng utara adalah target utama.","pRes":{"food":404,"wood":404,"stone":202,"gold":71},"eRes":{"food":401,"wood":401,"stone":242,"gold":98},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":18,"cav":11,"arc":11,"sie":4},"pHP":100,"eHP":125,"botCap":140,"botAggro":1.3,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":66,"name":"Gelombang Besi","seed":7772,"briefing":"Gelombang besi musuh datang bertubi-tubi.","pRes":{"food":402,"wood":402,"stone":201,"gold":70},"eRes":{"food":404,"wood":404,"stone":244,"gold":99},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":18,"cav":11,"arc":11,"sie":4},"pHP":100,"eHP":126,"botCap":142,"botAggro":1.31,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":67,"name":"Pengepung Tangguh","seed":8133,"briefing":"Pengepung musuh membawa siege lebih awal.","pRes":{"food":400,"wood":400,"stone":200,"gold":70},"eRes":{"food":407,"wood":407,"stone":247,"gold":100},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":19,"cav":11,"arc":11,"sie":4},"pHP":100,"eHP":127,"botCap":143,"botAggro":1.32,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":68,"name":"Lembah Api","seed":8494,"briefing":"Lembah api memaksa pertempuran sengit.","pRes":{"food":398,"wood":398,"stone":199,"gold":70},"eRes":{"food":409,"wood":409,"stone":249,"gold":101},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":19,"cav":11,"arc":11,"sie":4},"pHP":100,"eHP":127,"botCap":145,"botAggro":1.33,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":69,"name":"Kota Benteng","seed":8855,"briefing":"Kota benteng musuh punya HP tinggi.","pRes":{"food":396,"wood":396,"stone":198,"gold":69},"eRes":{"food":412,"wood":412,"stone":251,"gold":102},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":19,"cav":12,"arc":12,"sie":4},"pHP":100,"eHP":128,"botCap":147,"botAggro":1.33,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":70,"name":"Menara Ganda","seed":7790,"briefing":"Menara ganda menjaga pendekatan kota.","pRes":{"food":395,"wood":395,"stone":196,"gold":69},"eRes":{"food":415,"wood":415,"stone":253,"gold":104},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":19,"cav":12,"arc":12,"sie":4},"pHP":100,"eHP":129,"botCap":148,"botAggro":1.34,"botPassive":false,"first":"enemy","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":71,"name":"Pasukan Elite","seed":8151,"briefing":"Pasukan elite musuh lebih kuat dari biasa.","pRes":{"food":393,"wood":393,"stone":195,"gold":69},"eRes":{"food":418,"wood":418,"stone":256,"gold":105},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":20,"cav":12,"arc":12,"sie":4},"pHP":100,"eHP":129,"botCap":150,"botAggro":1.35,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":72,"name":"Serangan Kilat","seed":8512,"briefing":"Serangan kilat - jangan buang giliran.","pRes":{"food":391,"wood":391,"stone":194,"gold":68},"eRes":{"food":421,"wood":421,"stone":258,"gold":106},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":20,"cav":12,"arc":12,"sie":5},"pHP":100,"eHP":130,"botCap":152,"botAggro":1.36,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":73,"name":"Dinding Ganda","seed":8873,"briefing":"Dinding ganda musuh sangat keras.","pRes":{"food":389,"wood":389,"stone":193,"gold":68},"eRes":{"food":424,"wood":424,"stone":260,"gold":107},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":20,"cav":12,"arc":12,"sie":5},"pHP":100,"eHP":131,"botCap":154,"botAggro":1.37,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":74,"name":"Kubu Pegunungan","seed":9234,"briefing":"Kubu pegunungan sulit ditembus.","pRes":{"food":387,"wood":387,"stone":192,"gold":68},"eRes":{"food":426,"wood":426,"stone":262,"gold":108},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":20,"cav":12,"arc":12,"sie":5},"pHP":100,"eHP":132,"botCap":155,"botAggro":1.38,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {"id":75,"name":"Benteng Naga","seed":8540,"briefing":"Benteng naga adalah ujian besar.","pRes":{"food":385,"wood":385,"stone":190,"gold":68},"eRes":{"food":429,"wood":429,"stone":264,"gold":110},"pArmy":{"inf":9,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":20,"cav":12,"arc":12,"sie":5},"pHP":100,"eHP":132,"botCap":157,"botAggro":1.39,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":76,"name":"Perang Total","seed":8901,"briefing":"Perang total: semua sumber daya dipertaruhkan.","pRes":{"food":384,"wood":384,"stone":189,"gold":67},"eRes":{"food":432,"wood":432,"stone":267,"gold":111},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":21,"cav":13,"arc":13,"sie":5},"pHP":100,"eHP":133,"botCap":159,"botAggro":1.39,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":77,"name":"Jalur Maut","seed":8891,"briefing":"Jalur maut penuh bahaya.","pRes":{"food":382,"wood":382,"stone":188,"gold":67},"eRes":{"food":435,"wood":435,"stone":269,"gold":112},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":21,"cav":13,"arc":13,"sie":5},"pHP":100,"eHP":134,"botCap":161,"botAggro":1.4,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":78,"name":"Kota Terakhir","seed":9252,"briefing":"Kota terakhir sebelum fase akhir.","pRes":{"food":380,"wood":380,"stone":187,"gold":67},"eRes":{"food":438,"wood":438,"stone":271,"gold":113},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":21,"cav":13,"arc":13,"sie":5},"pHP":100,"eHP":134,"botCap":162,"botAggro":1.41,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":79,"name":"Pengepungan Besar","seed":9613,"briefing":"Pengepungan besar membutuhkan ekonomi matang.","pRes":{"food":378,"wood":378,"stone":185,"gold":66},"eRes":{"food":441,"wood":441,"stone":273,"gold":115},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":21,"cav":13,"arc":13,"sie":5},"pHP":100,"eHP":135,"botCap":164,"botAggro":1.42,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":80,"name":"Gerbang Neraka","seed":8919,"briefing":"Gerbang neraka dijaga pasukan elit.","pRes":{"food":376,"wood":376,"stone":184,"gold":66},"eRes":{"food":443,"wood":443,"stone":276,"gold":116},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":22,"cav":13,"arc":13,"sie":5},"pHP":100,"eHP":136,"botCap":166,"botAggro":1.43,"botPassive":false,"first":"enemy","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":81,"name":"Badai Baja","seed":9280,"briefing":"Badai baja: musuh sangat agresif.","pRes":{"food":375,"wood":375,"stone":183,"gold":66},"eRes":{"food":446,"wood":446,"stone":278,"gold":117},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":22,"cav":13,"arc":13,"sie":5},"pHP":100,"eHP":137,"botCap":167,"botAggro":1.44,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":82,"name":"Benteng Agung","seed":9641,"briefing":"Benteng agung musuh hampir sempurna.","pRes":{"food":373,"wood":373,"stone":182,"gold":65},"eRes":{"food":449,"wood":449,"stone":280,"gold":118},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":22,"cav":13,"arc":13,"sie":5},"pHP":100,"eHP":137,"botCap":169,"botAggro":1.45,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":83,"name":"Lembah Raja","seed":10002,"briefing":"Lembah raja menentukan calon kaisar.","pRes":{"food":371,"wood":371,"stone":181,"gold":65},"eRes":{"food":452,"wood":452,"stone":282,"gold":119},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":22,"cav":14,"arc":14,"sie":5},"pHP":100,"eHP":138,"botCap":171,"botAggro":1.45,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":84,"name":"Kota Perunggu","seed":9992,"briefing":"Kota perunggu punya pertahanan berlapis.","pRes":{"food":369,"wood":369,"stone":179,"gold":65},"eRes":{"food":455,"wood":455,"stone":284,"gold":121},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":22,"cav":14,"arc":14,"sie":6},"pHP":100,"eHP":139,"botCap":173,"botAggro":1.46,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":85,"name":"Pasukan Kaisar","seed":9298,"briefing":"Pasukan kaisar sudah menunggu.","pRes":{"food":367,"wood":367,"stone":178,"gold":65},"eRes":{"food":458,"wood":458,"stone":287,"gold":122},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":23,"cav":14,"arc":14,"sie":6},"pHP":100,"eHP":139,"botCap":174,"botAggro":1.47,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":86,"name":"Dinding Titan","seed":9659,"briefing":"Dinding titan butuh banyak siege.","pRes":{"food":365,"wood":365,"stone":177,"gold":64},"eRes":{"food":460,"wood":460,"stone":289,"gold":123},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":23,"cav":14,"arc":14,"sie":6},"pHP":100,"eHP":140,"botCap":176,"botAggro":1.48,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":87,"name":"Hutan Maut","seed":10020,"briefing":"Hutan maut: sumber daya terbatas.","pRes":{"food":364,"wood":364,"stone":176,"gold":64},"eRes":{"food":463,"wood":463,"stone":291,"gold":124},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":23,"cav":14,"arc":14,"sie":6},"pHP":100,"eHP":141,"botCap":178,"botAggro":1.49,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":88,"name":"Tambang Raja","seed":10381,"briefing":"Tambang raja membuat musuh kaya.","pRes":{"food":362,"wood":362,"stone":175,"gold":64},"eRes":{"food":466,"wood":466,"stone":293,"gold":125},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":23,"cav":14,"arc":14,"sie":6},"pHP":100,"eHP":142,"botCap":179,"botAggro":1.5,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":89,"name":"Pengepungan Akhir","seed":10742,"briefing":"Pengepungan akhir dimulai.","pRes":{"food":360,"wood":360,"stone":173,"gold":63},"eRes":{"food":469,"wood":469,"stone":296,"gold":127},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":24,"cav":14,"arc":14,"sie":6},"pHP":100,"eHP":142,"botCap":181,"botAggro":1.51,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":2},
  {"id":90,"name":"Benteng Kaisar","seed":10048,"briefing":"Benteng kaisar sangat kuat.","pRes":{"food":358,"wood":358,"stone":172,"gold":63},"eRes":{"food":472,"wood":472,"stone":298,"gold":128},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":24,"cav":15,"arc":15,"sie":6},"pHP":100,"eHP":143,"botCap":183,"botAggro":1.51,"botPassive":false,"first":"enemy","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":3},
  {"id":91,"name":"Armada Baja","seed":10038,"briefing":"Armada baja musuh terus berdatangan.","pRes":{"food":356,"wood":356,"stone":171,"gold":63},"eRes":{"food":475,"wood":475,"stone":300,"gold":129},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":24,"cav":15,"arc":15,"sie":6},"pHP":100,"eHP":144,"botCap":185,"botAggro":1.52,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":3},
  {"id":92,"name":"Kota Naga","seed":10399,"briefing":"Kota naga adalah tantangan legendaris.","pRes":{"food":355,"wood":355,"stone":170,"gold":62},"eRes":{"food":477,"wood":477,"stone":302,"gold":130},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":24,"cav":15,"arc":15,"sie":6},"pHP":100,"eHP":144,"botCap":186,"botAggro":1.53,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":3},
  {"id":93,"name":"Dataran Kematian","seed":10760,"briefing":"Dataran kematian tanpa ampun.","pRes":{"food":353,"wood":353,"stone":168,"gold":62},"eRes":{"food":480,"wood":480,"stone":304,"gold":132},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":24,"cav":15,"arc":15,"sie":6},"pHP":100,"eHP":145,"botCap":188,"botAggro":1.54,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":3},
  {"id":94,"name":"Gerbang Akhir","seed":11121,"briefing":"Gerbang akhir hampir terbuka.","pRes":{"food":351,"wood":351,"stone":167,"gold":62},"eRes":{"food":483,"wood":483,"stone":307,"gold":133},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":25,"cav":15,"arc":15,"sie":6},"pHP":100,"eHP":146,"botCap":190,"botAggro":1.55,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":3},
  {"id":95,"name":"Benteng Terakhir","seed":10427,"briefing":"Benteng terakhir sebelum kaisar.","pRes":{"food":349,"wood":349,"stone":166,"gold":62},"eRes":{"food":486,"wood":486,"stone":309,"gold":134},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":25,"cav":15,"arc":15,"sie":6},"pHP":100,"eHP":146,"botCap":191,"botAggro":1.56,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":3},
  {"id":96,"name":"Raja Perang","seed":10788,"briefing":"Raja perang memimpin pertahanan terakhir.","pRes":{"food":347,"wood":347,"stone":165,"gold":61},"eRes":{"food":489,"wood":489,"stone":311,"gold":135},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":25,"cav":15,"arc":15,"sie":6},"pHP":100,"eHP":147,"botCap":193,"botAggro":1.57,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":3},
  {"id":97,"name":"Istana Besi","seed":11149,"briefing":"Istana besi adalah benteng paling keras.","pRes":{"food":345,"wood":345,"stone":164,"gold":61},"eRes":{"food":492,"wood":492,"stone":313,"gold":136},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":25,"cav":16,"arc":16,"sie":7},"pHP":100,"eHP":148,"botCap":195,"botAggro":1.57,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":3},
  {"id":98,"name":"Takhta Berdarah","seed":11139,"briefing":"Takhta berdarah: pertarungan penentu.","pRes":{"food":344,"wood":344,"stone":162,"gold":61},"eRes":{"food":494,"wood":494,"stone":316,"gold":138},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":26,"cav":16,"arc":16,"sie":7},"pHP":100,"eHP":149,"botCap":197,"botAggro":1.58,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":3},
  {"id":99,"name":"Perang Kaisar","seed":11500,"briefing":"Perang kaisar - semuanya atau tidak sama sekali.","pRes":{"food":342,"wood":342,"stone":161,"gold":60},"eRes":{"food":497,"wood":497,"stone":318,"gold":139},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":26,"cav":16,"arc":16,"sie":7},"pHP":100,"eHP":149,"botCap":198,"botAggro":1.59,"botPassive":false,"first":"coin","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":3},
  {"id":100,"name":"Kejatuhan Kaisar","seed":10806,"briefing":"Kalahkan kaisar dan taklukkan kekaisaran.","pRes":{"food":340,"wood":340,"stone":160,"gold":60},"eRes":{"food":500,"wood":500,"stone":320,"gold":140},"pArmy":{"inf":8,"cav":4,"arc":4,"sie":1},"eArmy":{"inf":26,"cav":16,"arc":16,"sie":7},"pHP":100,"eHP":150,"botCap":200,"botAggro":1.6,"botPassive":false,"first":"enemy","eSlots":["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],"eLv":3},
];

/** Deterministic endless generator for 101+, ported from the legacy `generateEndlessLevel`. */
export function generateEndlessLevel(num: number): RoeLevelData {
  const i = num;
  const seed = ((i * 131) ^ ((i % 9) * 977) ^ 0xa53) >>> 0;
  const botCap = Math.round(200 + Math.min(80, (i - 100) * 1.5));
  const botAggro = Number((1.6 + Math.min(0.6, (i - 100) * 0.01)).toFixed(2));
  const eHP = Math.round(150 + Math.min(80, (i - 100) * 1.2));
  const eArmy = {
    inf: Math.round(26 + Math.min(24, (i - 100) * 0.4)),
    cav: Math.round(16 + Math.min(16, (i - 100) * 0.25)),
    arc: Math.round(16 + Math.min(16, (i - 100) * 0.25)),
    sie: Math.round(7 + Math.min(10, (i - 100) * 0.15)),
  };
  const eRes = {
    food: 500 + (i - 100) * 4,
    wood: 500 + (i - 100) * 4,
    stone: 320 + (i - 100) * 3,
    gold: 140 + (i - 100) * 2,
  };
  const pRes = {
    food: Math.max(260, 340 - (i - 100) * 1),
    wood: Math.max(260, 340 - (i - 100) * 1),
    stone: Math.max(120, 160 - (i - 100) * 1),
    gold: Math.max(40, 60),
  };
  const names = ["Frontier Tanpa Akhir", "Perang Abadi", "Medan Liar", "Takhta Bergeser", "Badai Kekal"];
  const name = `${names[(i - 101) % names.length] ?? "Medan Liar"} #${i}`;
  const briefing =
    "Mode endless: skenario terkurasi otomatis (deterministik) dengan musuh yang makin kuat. Hancurkan kota musuh.";
  const first = i % 3 === 0 ? "enemy" : "coin";
  const eSlots: BuildingType[] = [
    "farm",
    "lumber",
    "barracks",
    "quarry",
    "hospital",
    "goldmine",
    "warehouse",
    "wall",
  ];
  return {
    id: i,
    name,
    seed,
    briefing,
    endless: true,
    pRes,
    eRes,
    pArmy: { inf: 8, cav: 4, arc: 4, sie: 1 },
    eArmy,
    pHP: 100,
    eHP,
    botCap,
    botAggro,
    botPassive: false,
    first,
    eSlots,
    eLv: i >= 130 ? 3 : 2,
  };
}

/** Level payload for a 1-based campaign index (static 1-100, generated 101+). */
export function levelFor(index: number): RoeLevelData {
  const level = Math.max(1, Math.floor(index) || 1);
  if (level <= ROE_LEVELS.length) {
    const data = ROE_LEVELS[level - 1];
    if (!data) throw new Error(`Missing static level ${level}`);
    return data;
  }
  return generateEndlessLevel(level);
}

export function levelLabel(index: number): string {
  const data = levelFor(index);
  return `Level ${data.id} - ${data.name}${data.endless ? " (endless)" : ""}`;
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const riseOfEmpiresCampaign: LevelCampaign<RoeLevelData> = defineCampaign({
  gameId: GAME_ID,
  levels: staticLevels(GAME_ID, ROE_LEVELS, { difficulty: difficultyFor }),
  generate(index: number): LevelEnvelope<RoeLevelData> {
    return {
      id: `${GAME_ID}-endless-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
});

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function inRange(value: unknown, min: number, max: number): boolean {
  return isFiniteNumber(value) && value >= min && value <= max;
}

function checkBag(
  bag: Record<string, number> | undefined,
  keys: readonly string[],
  max: number,
  push: (code: string, message: string) => void,
  code: string,
): void {
  if (bag === undefined) return;
  for (const [key, value] of Object.entries(bag)) {
    if (!keys.includes(key)) push(`${code}-key`, `Unknown ${code} key "${key}".`);
    else if (!inRange(value, 0, max)) push(`${code}-value`, `${code}.${key} ${value} outside 0..${max}.`);
  }
}

/** Structural checks shared by static and generated levels. */
export function validateRoeLevel(data: RoeLevelData, index: number): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (
    code: string,
    message: string,
    severity: LevelProblem["severity"] = "error",
  ): void => {
    problems.push({ severity, code, message });
  };

  if (!Number.isInteger(data.id) || data.id !== index) {
    push("roe/id", `Level id ${data.id} does not match index ${index}.`);
  }
  if (typeof data.name !== "string" || data.name.trim() === "") {
    push("roe/name", "Level name is empty.");
  }
  if (!Number.isInteger(data.seed) || data.seed < 0 || data.seed > 0xffffffff) {
    push("roe/seed", `Seed ${data.seed} is not a uint32.`);
  }
  if (data.briefing !== undefined && typeof data.briefing !== "string") {
    push("roe/briefing", "Briefing must be a string.");
  }
  checkBag(data.pRes, ["food", "wood", "stone", "gold"], 1_000_000, push, "pRes");
  checkBag(data.eRes, ["food", "wood", "stone", "gold"], 1_000_000, push, "eRes");
  checkBag(data.pArmy, ["inf", "cav", "arc", "sie"], 10_000, push, "pArmy");
  checkBag(data.eArmy, ["inf", "cav", "arc", "sie"], 10_000, push, "eArmy");
  if (data.pHP !== undefined && !inRange(data.pHP, 1, 1000)) {
    push("roe/pHP", `pHP ${data.pHP} outside 1..1000.`);
  }
  if (data.eHP !== undefined && !inRange(data.eHP, 1, 1000)) {
    push("roe/eHP", `eHP ${data.eHP} outside 1..1000.`);
  }
  if (data.botCap !== undefined && !inRange(data.botCap, 1, 1000)) {
    push("roe/botCap", `botCap ${data.botCap} outside 1..1000.`);
  }
  if (data.botAggro !== undefined && !inRange(data.botAggro, 0, 5)) {
    push("roe/botAggro", `botAggro ${data.botAggro} outside 0..5.`);
  }
  if (data.botPassive !== undefined && typeof data.botPassive !== "boolean") {
    push("roe/botPassive", "botPassive must be a boolean.");
  }
  if (data.first !== undefined && !["player", "enemy", "coin"].includes(data.first)) {
    push("roe/first", `Unknown first turn "${String(data.first)}".`);
  }
  for (const [label, slots] of [
    ["pSlots", data.pSlots],
    ["eSlots", data.eSlots],
  ] as const) {
    if (slots === undefined) continue;
    if (!Array.isArray(slots) || slots.length > 9) {
      push(`roe/${label}`, `${label} must be an array of at most 9 slots.`);
      continue;
    }
    slots.forEach((slot, i) => {
      if (slot === null) return;
      if (!(slot in BUILD) || slot === "tc") {
        push(`roe/${label}-type`, `${label}[${i}] has invalid building "${String(slot)}".`);
      }
    });
  }
  for (const [label, value] of [
    ["pLv", data.pLv],
    ["eLv", data.eLv],
  ] as const) {
    if (value !== undefined && !inRange(value, 1, MAX_LV)) {
      push(`roe/${label}`, `${label} ${value} outside 1..${MAX_LV}.`);
    }
  }
  return problems;
}

function stateHealthy(state: RoeState): boolean {
  for (const player of state.players) {
    if (!Number.isFinite(player.hp) || player.hp < 0) return false;
    for (const key of ["food", "wood", "stone", "gold"] as const) {
      if (!Number.isFinite(player.res[key]) || player.res[key] < 0) return false;
    }
    for (const kind of ["inf", "cav", "arc", "sie"] as const) {
      if (!Number.isFinite(player.army[kind]) || player.army[kind] < 0) return false;
      if (!Number.isFinite(player.wounded[kind]) || player.wounded[kind] < 0) return false;
    }
  }
  return true;
}

/**
 * A level is playable when its seeded battlefield honours the generator
 * guarantees (two cities, resources near both, enough camps) and a
 * deterministic 40 half-turn play-out keeps every counter finite. The map is
 * fully open with never-depleting resources and respawning camps, so marches
 * can always reach the enemy city; a full adversarial search is not feasible
 * for a strategy match, so solvability means "the rules engine can run this
 * level to a healthy state without a dead end".
 */
export function isRoeLevelSolvable(data: RoeLevelData): boolean {
  try {
    const map = genMap(data.seed >>> 0);
    const cities = map.nodes.filter((node) => node.type === "city");
    if (cities.length !== 2) return false;
    if (!cities.some((city) => city.owner === 0) || !cities.some((city) => city.owner === 1)) {
      return false;
    }
    for (const city of cities) {
      const near = (type: string, radius: number): boolean =>
        map.nodes.some(
          (node) => node.type === type && Math.hypot(node.col - city.col, node.row - city.row) <= radius,
        );
      if (!(near("farm", 3.5) && near("forest", 3.5) && near("quarry", 3.5) && near("gold", 4.5))) {
        return false;
      }
    }
    if (map.nodes.filter((node) => node.type === "camp" && node.tier === 1).length < 2) return false;
    if (map.nodes.length < 20) return false;
    if (!RES_OF.farm || !RES_OF.forest || !RES_OF.quarry || !RES_OF.gold) return false;

    const state = newState(data, Math.max(1, Math.floor(data.id || 1)));
    cityNode(state, 0);
    cityNode(state, 1);
    if (tot(state.players[0].army) <= 0 || tot(state.players[1].army) <= 0) return false;
    for (let step = 0; step < 40 && state.winner === null; step += 1) {
      const seat: Seat = state.current;
      runBotTurn(state, seat);
      if (!stateHealthy(state)) return false;
    }
    return stateHealthy(state);
  } catch {
    return false;
  }
}

export const riseOfEmpiresLevelValidator: LevelValidator<RoeLevelData> = {
  validate(level) {
    return validateRoeLevel(level.data, level.index);
  },
  isSolvable(level) {
    return isRoeLevelSolvable(level.data);
  },
  // No countSolutions: a conquest match has many valid ways to win.
};
