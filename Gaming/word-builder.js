/* ==== GAME: word-builder.js ==== */

/*
    Word Builder — turn-based word duel (template: META + mount).
    - Simpan file ini sebagai: js/games/word-builder.js  (id === nama file)
    - Regenerate manifest: node tools/build-games-manifest.mjs
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- word-builder (.wb-) ---- */
.wb-board[data-board]{position:relative;display:flex;flex-direction:column;min-height:0;padding:14px;overflow:hidden}
.wb-play{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;gap:12px}
.wb-rack{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;padding:8px 0}
.wb-tile{position:relative;width:clamp(44px,7vw,62px);height:clamp(50px,7.5vw,68px);border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface,#fff);color:var(--gui-ink);font:700 clamp(20px,3vw,28px)/1 system-ui,sans-serif;cursor:pointer;display:grid;place-items:center;box-shadow:0 2px 0 var(--gui-line);transition:transform .08s ease,box-shadow .08s ease,border-color .12s ease}
.wb-tile:hover:not(:disabled){transform:translateY(-1px);border-color:var(--gui-accent)}
.wb-tile:active:not(:disabled){transform:translateY(1px);box-shadow:none}
.wb-tile:disabled{cursor:default}
.wb-tile.wb-used{opacity:.35;box-shadow:none}
.wb-tile.wb-lock:not(.wb-used){opacity:.72}
.wb-idx{position:absolute;right:6px;bottom:4px;font:600 10px/1 system-ui,sans-serif;color:var(--gui-muted);font-style:normal}
.wb-tray{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px;min-height:52px;padding:10px 12px;border:1px dashed var(--gui-line);border-radius:12px;background:var(--gui-surface-soft,var(--gui-surface))}
.wb-chip-in{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border:1px solid var(--gui-accent);border-radius:10px;background:rgba(14,165,233,.1);color:var(--gui-ink);font:700 16px/1 system-ui,sans-serif;cursor:pointer}
.wb-chip-in i{font-style:normal;color:var(--gui-muted);font-size:12px;line-height:1}
.wb-chip-in:hover{background:rgba(14,165,233,.16)}
.wb-ghost{color:var(--gui-muted);font-size:13px}
.wb-keys{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.wb-btn{min-height:40px;padding:8px 14px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface,#fff);color:var(--gui-ink);font:600 13px/1 system-ui,sans-serif;cursor:pointer}
.wb-btn:hover:not(:disabled){border-color:var(--gui-accent)}
.wb-btn:disabled{opacity:.45;cursor:default}
.wb-btn.wb-primary{background:var(--gui-accent);border-color:var(--gui-accent);color:#fff}
.wb-btn.wb-primary:hover:not(:disabled){filter:brightness(.96)}
.wb-msg{min-height:22px;text-align:center;font-size:13px;color:var(--gui-muted)}
.wb-msg.wb-good{color:var(--gui-green,#10b981)}
.wb-msg.wb-bad{color:var(--gui-red,#ef4444)}
.wb-hint{padding:10px 12px;border:1px solid rgba(245,158,11,.35);border-radius:10px;background:rgba(245,158,11,.08);color:var(--gui-ink);font-size:13px;text-align:center}
.wb-hint small{display:block;margin-top:4px;color:var(--gui-muted);font-size:11px}
.wb-found{display:flex;flex-wrap:wrap;gap:8px;align-content:flex-start;min-height:40px;padding:10px 12px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft,var(--gui-surface));overflow:auto}
.wb-chip-found{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface,#fff);color:var(--gui-ink);font:600 12px/1 system-ui,sans-serif;white-space:nowrap}
.wb-dot{width:8px;height:8px;border-radius:50%;background:#9ca3af;display:inline-block;flex:none;margin-right:6px;vertical-align:middle}
.wb-sub{margin:0;color:var(--gui-muted);font-size:13px;line-height:1.5}
.wb-rules{margin:0;padding-left:18px;color:var(--gui-muted);font-size:13px;line-height:1.55;display:grid;gap:6px}
.wb-rules b{color:var(--gui-ink)}
.wb-info{margin:0;color:var(--gui-muted);font-size:12px}
.wb-results{display:grid;gap:10px}
.wb-res{padding:10px 12px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft,var(--gui-surface));display:grid;gap:4px}
.wb-res b{color:var(--gui-ink);font-size:13px}
.wb-res span,.wb-res em{color:var(--gui-muted);font-size:12px;font-style:normal;line-height:1.4}
.wb-res em{word-break:break-word}
.wb-answer{display:grid;gap:8px;margin-top:8px}
.wb-answer p{margin:0;color:var(--gui-muted);font-size:12px}
.wb-wordpick{display:inline-flex;align-items:center;gap:6px;margin:2px 4px 2px 0;padding:6px 10px;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface,#fff);color:var(--gui-ink);font:600 12px/1 system-ui,sans-serif;cursor:pointer}
.wb-wordpick small{color:var(--gui-muted);font-size:10px}
.wb-wordpick:hover{border-color:var(--gui-accent)}
.wb-win{color:var(--gui-green,#10b981)}
.wb-lose{color:var(--gui-red,#ef4444)}
@media (max-width:640px){
  .wb-board[data-board]{padding:10px}
  .wb-rack{gap:8px}
  .wb-tile{width:clamp(40px,12vw,52px);height:clamp(46px,13vw,58px);border-radius:10px}
  .wb-keys{gap:6px}
  .wb-btn{flex:1 1 0;min-width:0;padding:8px 10px}
}
`;


export const META = {
    id: "word-builder",
    name: "Word Builder",
    category: "words",
    catLabel: "Word",
    desc: "Susun kata dari 7 huruf. Temukan 6 kata sebelum waktu habis untuk menang.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="8" width="10" height="12" rx="2.5"/><rect x="19" y="8" width="10" height="12" rx="2.5"/><rect x="12" y="27" width="14" height="16" rx="3"/><path d="M36 24v12M30 30h12"/></svg>',
    bg: ["#ffe4e6", "#fda4af"],
    bestKey: "wordBuilderBest",
};

/* =============================================================
   PURE LOGIC (no DOM) — deterministic, testable via _test export
============================================================= */
const TARGET = 6;          // words needed to win
const TIME_MS = 90000;     // chess-clock bank per player
const MIN_LEN = 3;
const MIN_WORDS = 16;      // rack must allow >= this many words (2 x TARGET + buffer)
const PASS_COST_MS = 5000;
const TICK_MS = 250;
const COMMON = "AEIORSTLN";

/* Seed pool: every entry verified to yield >= MIN_WORDS buildable words. */
const SEEDS = [
    "GARDENS", "PLAYERS", "SILENCE", "ORANGES", "NETWORK", "STRANGE",
    "PAINTER", "PAINTED", "PARENTS", "PLASTER", "STAPLER", "ANTLERS",
    "RENTALS", "ENTRAPS", "GRANITE", "INGRATE", "TEARING", "GARNETS",
    "NEGATOR", "ONAGERS", "SENATOR", "TREASON", "ATONERS", "ORNATES",
    "ORIENTS", "PROTEIN", "POINTER", "PERTAIN", "PASTERN", "PANTERS",
    "TREPANS", "ARPENTS", "PANTHER", "SPANNER", "SNAPPER", "SEALING",
    "LEASING", "ANGLERS", "GLEANER", "SEARING", "REGAINS", "SEAGIRT",
    "GAITERS", "TRIAGES", "LARGEST", "STINGER",
];

/* ---- 100 handcrafted predefined campaign levels (static, same file) ---- */
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "wordBuilderCampaign_v1";
const OLD_PROGRESS_KEYS = ["wordBuilderBest"];

const LEVELS = [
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
  {"id":100,"theme":"Grand Finale","clue":"Ujian terakhir","letters":"RENTAAI","target":8,"timeMs":60000,"passCostMs":4000}
];

function clearOldProgress() {
    try { for (const k of OLD_PROGRESS_KEYS) localStorage.removeItem(k); } catch (_) {}
}
function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
        if (raw && raw.schemaVersion === 1) {
            return {
                schemaVersion: 1,
                maxUnlocked: Math.max(1, Math.min(9999, Number(raw.maxUnlocked) || 1)),
                bestLevel: Math.max(0, Number(raw.bestLevel) || 0),
                bestScore: Math.max(0, Number(raw.bestScore) || 0),
            };
        }
    } catch (_) {}
    return { schemaVersion: 1, maxUnlocked: 1, bestLevel: 0, bestScore: 0 };
}
function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({
        schemaVersion: 1,
        maxUnlocked: Math.max(1, Math.min(9999, Number(p.maxUnlocked) || 1)),
        bestLevel: Math.max(0, Number(p.bestLevel) || 0),
        bestScore: Math.max(0, Number(p.bestScore) || 0),
    })); } catch (_) {}
}
function levelDef(n) {
    const num = Math.max(1, n | 0);
    if (num <= CAMPAIGN_LEVELS) return LEVELS[num - 1];
    return generateEndlessLevel(num);
}
function generateEndlessLevel(n) {
    const num = Math.max(CAMPAIGN_LEVELS + 1, n | 0);
    const tier = Math.floor((num - 101) / 10);
    const target = Math.min(10, 7 + Math.floor(tier / 3));
    const timeMs = Math.max(50000, 75000 - tier * 1000);
    const passCostMs = timeMs <= 60000 ? 4000 : 5000;
    const seed = ((num * 2654435761) ^ 0x9e3779b9) >>> 0;
    const gen = generateLevel(seed);
    return {
        id: num,
        theme: "Endless " + num,
        clue: "Ronde tanpa batas - susun kata secepat mungkin.",
        letters: gen.letters,
        target,
        timeMs,
        passCostMs,
        endless: true,
    };
}


const DICT = Array.from(new Set([
    /* original dictionary */
    "AGE", "AGENT", "AGENTS", "AGES", "AGO", "ANGER", "ANGERS", "ANT", "APES", "ARE",
    "ARGON", "ARSON", "ART", "ASP", "DANGER", "DANGERS", "DARE", "DEAN", "DEANS", "DEAR",
    "DEN", "DENS", "EAR", "EARLS", "EARN", "EARNS", "EARS", "EAT", "EEL", "EELS",
    "EGO", "ELSE", "EON", "EONS", "ERA", "ERAS", "ERGO", "GARDEN", "GARDENS", "GARNET",
    "GAS", "GATE", "GATES", "GEAR", "GEARS", "GET", "GONE", "GORE", "GRAND", "GRANDS",
    "GRANT", "GRANTS", "GRATE", "GRATES", "GROAN", "GROANS", "KEN", "KNEW", "KNOT", "LASER",
    "LAYER", "LAYERS", "LEAP", "LEAPS", "LEI", "LEIS", "LENS", "LIE", "LIEN", "LIES",
    "LINE", "LINES", "LYRE", "NAG", "NAGS", "NEAR", "NEARS", "NET", "NETWORK", "NEW",
    "NEWT", "NICE", "NIECE", "NIL", "NOR", "NOTE", "NOW", "OAR", "OARS", "ONE",
    "ONES", "ORANGE", "ORANGES", "ORE", "ORGAN", "ORGANS", "OWE", "PAL", "PALE", "PALS",
    "PAR", "PARE", "PARES", "PARLEY", "PARSE", "PAY", "PAYER", "PAYS", "PEA", "PEAL",
    "PEALS", "PEAR", "PEARL", "PEARLS", "PEAS", "PLAY", "PLAYER", "PLAYERS", "PLAYS", "PRAY",
    "PRAYS", "PRY", "RAGE", "RAGES", "RAN", "RANGE", "RANGES", "RANT", "RANTS", "RASP",
    "RAT", "RATES", "RATS", "RAY", "RAYS", "READ", "READS", "REAP", "REAPS", "REASON",
    "RED", "REDS", "RELAY", "REPLAY", "ROE", "ROSE", "ROT", "ROTE", "ROW", "SAD",
    "SAG", "SAGE", "SALE", "SANE", "SANER", "SAND", "SANDER", "SAY", "SCENE", "SEA",
    "SEAR", "SEEN", "SEE", "SEND", "SET", "ICE", "ICES", "SIN", "SINCE", "SINE",
    "SILENCE", "SLAP", "SLICE", "SNAG", "SNARE", "SON", "SONAR", "SONG", "SORE", "SPA",
    "SPARE", "STAGE", "STARE", "STRANGE", "TAG", "TAN", "TAR", "TEA", "TEARS", "TEN",
    "TENOR", "TERN", "TOE", "TOKEN", "TON", "TONE", "TONER", "TORE", "TOW", "TOWER",
    "TREK", "TWO", "NOT", "RENT", "WET", "WOKEN", "WOK", "WON", "WORE", "WORT",
    "WREN", "WROTE", "YAP", "YAPS", "YEA", "YES",
    /* expanded dictionary (more solvable racks, fewer "that's a word!" moments) */
    "ANTE", "ANTES", "ARTS", "EAST", "EATS", "EATEN", "NEAT", "GNAT", "GNATS", "GNAW",
    "GNAWS", "LATE", "LATER", "LEAN", "LEANS", "LANE", "LANES", "ELAN", "LEARN", "LEARNS",
    "RENAL", "SNARL", "SNARLS", "REGAL", "LAGER", "LARGE", "GLARE", "GALE", "GALES", "GRAN",
    "GRANS", "RANG", "SANG", "TANG", "TANGS", "ANGST", "DARN", "DARNS", "NERD", "NERDS",
    "PANE", "PANES", "PANT", "PANTS", "PAST", "PASTE", "PATE", "PATES", "PELT", "PELTS",
    "PET", "PETS", "RATE", "SATE", "SEAT", "SEATS", "STAR", "TARE", "TARES", "TARS",
    "TEAR", "TEAS", "TERNS", "RENTS", "LICE", "CEIL", "CEILS", "LENSE", "LEE", "LEES",
    "NILS", "SIC", "NAP", "NAPS", "PAN", "PANS", "SNAP", "SPAN", "TAP", "TAPS",
    "PAT", "PATS", "APT", "PEAT", "PEATS", "TAPE", "TAPES", "TRAP", "TRAPS", "PART",
    "PARTS", "TARP", "TARPS", "RAPT", "PASTEL", "STAPLE", "STAPLER", "PLASTER", "ALTER",
    "ALTERS", "ALERT", "ALERTS", "SALT", "SALTS", "SLAT", "SLATS", "LAST", "LATS", "ALT",
    "ALTS", "SEAL", "SEALS", "LEASE", "EASEL", "LEAST", "SLATE", "STALE", "STEAL", "STEALS",
    "TALE", "TALES", "TEAL", "TEALS", "OWN", "OWNS", "OWNER", "OWNERS", "TOWN", "TOWNS",
    "WONT", "WONK", "KENO", "TOKENS", "WORK", "WORKS", "TREKS", "NEWTS", "WETS", "TOWS",
    "ROWS", "OWES", "ROES", "ROTS", "TOES", "TONS", "TONES", "TONERS", "TORES", "TENS",
    "TENORS", "NETS", "WOKS", "WORTS", "WRENS", "APE", "APER", "APERS", "ARES", "AYE",
    "AYES", "LAPSE", "PALSY", "PARLEYS", "PARSLEY", "PAYERS", "PERT", "PERTS", "PLEA", "PLEAS",
    "PREY", "PREYS", "PYRE", "PYRES", "RELY", "REP", "REPS", "RYE", "RYES", "SAP",
    "SAYER", "SLAY", "SLAYER", "SPLAY", "SPRAY", "SPRY", "YELP", "YELPS", "LYRES", "PALER",
    "PALES", "GOER", "GOERS", "GONER", "GONERS", "GORES", "NOES", "NOSE", "OGRE", "OGRES",
    "SENOR", "SENORS", "SENORA", "SNORE", "ARGONS", "EGOS", "ONAGER", "AND", "ANDS", "DEARS",
    "DREG", "DREGS", "GRADE", "GRADES", "GRAD", "GRADS", "SNARED", "RANGED", "DRAG", "DRAGS",
    "DANG", "DANGS", "GNAR", "GNARS", "RAGED", "RAG", "RAGS", "END", "ENDS", "SEDAN",
    "RAND", "ASTER", "TASER", "RETAG", "STERN", "NEST", "SENT", "SAT", "ATE", "STAG",
    "STAGS", "GETS", "TAGS", "TANS", "ANTS", "GARNETS", "STAGES", "TARN", "TARNS", "GREAT",
    "GREATS", "CENSE", "LIENS", "SNOG", "SAGO",
])).sort();

function rng(seed) {
    let t = seed >>> 0;
    return function () {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
function shuffle(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}
function canMake(word, letters) {
    const bag = {};
    for (const ch of letters) bag[ch] = (bag[ch] || 0) + 1;
    for (const ch of word) {
        if (!bag[ch]) return false;
        bag[ch]--;
    }
    return true;
}
function buildableWords(letters) {
    return DICT.filter((w) => canMake(w, letters));
}
function isFind(found, word, letters) {
    if (word.length < MIN_LEN) return { ok: false, reason: "short" };
    if (DICT.indexOf(word) < 0) return { ok: false, reason: "dict" };
    if (found.indexOf(word) >= 0) return { ok: false, reason: "used" };
    if (!canMake(word, letters)) return { ok: false, reason: "tiles" };
    return { ok: true, reason: "" };
}
function wordScore(word) { return word.length * 10; }

/* Random level generator — guaranteed solvable.
   Picks a seed, optionally mutates one letter, then VERIFIES the rack
   allows >= MIN_WORDS distinct words. Retries until valid. */
function generateLevel(levelSeed) {
    const rnd = rng(levelSeed >>> 0);
    for (let attempt = 0; attempt < 40; attempt++) {
        const base = SEEDS[Math.floor(rnd() * SEEDS.length)];
        const arr = base.split("");
        if (rnd() < 0.5) {
            const i = Math.floor(rnd() * arr.length);
            arr[i] = COMMON[Math.floor(rnd() * COMMON.length)];
        }
        const letters = shuffle(arr, rnd).join("");
        if (buildableWords(letters).length >= MIN_WORDS) return { letters, seedWord: base };
    }
    const base = SEEDS[Math.floor(rnd() * SEEDS.length)];
    return { letters: shuffle(base.split(""), rnd).join(""), seedWord: base };
}
function hintPattern(word, reveal) {
    return word.split("").map((c, i) => (i < reveal ? c : "_")).join(" ");
}

/* Optional: pure-logic exports for unit tests (safe to remove). */
export const _test = {
    TARGET, TIME_MS, MIN_LEN, MIN_WORDS, SEEDS, DICT,
    rng, shuffle, canMake, buildableWords, isFind, wordScore, generateLevel, hintPattern,
};

/* =============================================================
   MOUNT — UI, singleplayer flow, cheats, input
============================================================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"word-builder"), GAME_CSS);
    const { playerName = "Player", onExit = () => { } } = context;
    let state = null;

    /* ---------- local UI state ---------- */
    let tray = [];            // tile indices composing the current word
    let lastLetters = "";     // for remapping tray when the rack reshuffles
    let localMsg = null;
    let showHelp = true, showCheats = false, paused = false;
    let cheatReveal = false, freezeClock = false;
    let tickTimer = null;

    /* Virtual timers: freeze while help/cheats/pause are open, then shift
       every due time by the frozen span so messages never jump. */
    let timers = [], timerTick = null, frozenAt = 0;
    const virtualNow = () => frozenAt || Date.now();
    const frozen = () => paused || showHelp || showCheats;

    function ensureTimer() {
        if (timerTick || frozen() || !timers.length) return;
        const next = Math.min.apply(null, timers.map((t) => t.due));
        timerTick = setTimeout(() => {
            timerTick = null;
            if (frozen()) return;
            const now = Date.now();
            const due = timers.filter((t) => t.due <= now);
            timers = timers.filter((t) => t.due > now);
            due.forEach((t) => t.fn());
            ensureTimer();
        }, Math.max(0, next - Date.now()));
    }
    const later = (fn, ms) => {
        const t = { fn, due: virtualNow() + ms };
        timers.push(t);
        ensureTimer();
        return t;
    };
    const cancelLater = (t) => {
        if (!t) return;
        timers = timers.filter((x) => x !== t);
        if (!timers.length && timerTick) { clearTimeout(timerTick); timerTick = null; }
    };
    const clearTimers = () => {
        if (timerTick) { clearTimeout(timerTick); timerTick = null; }
        timers = [];
    };
    function freezeTimers() {
        if (frozenAt) return;
        frozenAt = Date.now();
        if (timerTick) { clearTimeout(timerTick); timerTick = null; }
        stopTick();
    }
    function thawTimers() {
        if (!frozenAt) return;
        const shift = Date.now() - frozenAt;
        frozenAt = 0;
        timers.forEach((t) => { t.due += shift; });
        ensureTimer();
        startTick();
    }
    const syncFreeze = () => { if (frozen()) freezeTimers(); else thawTimers(); };

    /* ---------- shell (UI kit bersama) ---------- */
    const ui = createGameShell(root, {
      prefix: "wb",
      category: context.category || META.category,
      hud: { hiddenChips: ["score", "best", "time"] },
      info: [
        { raw: '<span class="gui-chip"><i class="wb-dot" data-dot></i><b data-hud="status">Ready</b></span>' },
        { raw: '<span class="gui-chip">WORDS <b data-hud="words">0/' + TARGET + '</b></span>' },
        { raw: '<span class="gui-chip">SCORE <b data-hud="score">0</b></span>' },
        { raw: '<span class="gui-chip">TIME <b data-clock="0">' + (TIME_MS / 1000) + 's</b></span>' },
        { raw: '<span class="gui-chip" data-hud="bestchip">BEST <b data-hud="best">0</b></span>' },
      ],
      controls: [
        { label: "Shuffle", icon: "repeat", attrs: ' data-act="shuffle" aria-label="Shuffle rack" title="Shuffle rack (Space)"' },
        { label: "Skip (-5s)", icon: "skipForward", attrs: ' data-act="pass" data-passbtn aria-label="Skip word" title="Skip (-5s)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const play = mk("div", { class: "wb-play" }, board);
          mk("div", { class: "wb-rack", "data-tiles": "" }, play);
          mk("div", { class: "wb-tray", "data-tray": "" }, play);
          const keys = mk("div", { class: "wb-keys" }, play);
          mk("button", { class: "wb-btn", type: "button", "data-act": "back", title: "Backspace", text: "Backspace" }, keys);
          mk("button", { class: "wb-btn", type: "button", "data-act": "clear", text: "Clear" }, keys);
          mk("button", { class: "wb-btn wb-primary", type: "button", "data-act": "submit", title: "Enter", text: "Submit" }, keys);
          mk("div", { class: "wb-msg", "data-msg": "", "aria-live": "polite" }, play);
          mk("div", { class: "wb-hint", "data-hint": "", hidden: "" }, play);
          mk("div", { class: "wb-found", "data-found": "" }, play);
          return {};
        },
      },
      overlays: {
        start: {
          title: "Word Builder",
          headExtra: '<span class="gui-note">LV <span data-startlevel>1</span></span>',
          body: '<p class="wb-sub">Susun kata dari 7 huruf. Temukan target kata sebelum waktu habis. 100 level handcrafted, lalu endless dari level 101+.</p>' +
            '<ul class="wb-rules">' +
            '<li>Buat kata <b>' + MIN_LEN + '+ huruf</b> dari rak; setiap ubin hanya sekali per kata.</li>' +
            '<li>Setiap kata hanya bisa diklaim <b>sekali</b> per ronde.</li>' +
            '<li>Kamu punya waktu <b>terbatas</b> per level. Skip mengurangi waktu. Kata lebih panjang memberi skor lebih tinggi.</li>' +
            '<li>Dua tebakan salah berturut-turut membuka <b>petunjuk</b> — makin banyak salah, makin banyak huruf terbuka.</li>' +
            '</ul><p class="wb-info" data-startinfo></p>',
          primary: "Start game", primaryAction: "start",
          actions: [{ label: "How to play", variant: "ghost", attrs: ' data-act="help"' }],
        },
        over: {
          title: '<span data-overtitle>Game over</span>',
          headExtra: '<span class="gui-note">LV <span data-overlevel>1</span></span>',
          body: '<p class="wb-sub" data-overreason></p><div class="wb-results" data-overresults></div><p class="wb-info" data-overbest></p>',
          primary: "Next level", primaryAction: "next", primaryAttrs: ' data-act="next"',
          actions: [{ label: "Replay level", attrs: ' data-act="restart"' }],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "helpclose",
          sections: [
            { title: "Goal", items: [
              "Susun kata (≥ " + MIN_LEN + " huruf) dari 7 ubin bersama. Setiap ubin sekali per kata, setiap kata sekali per ronde.",
              "Temukan <b>target kata</b> tiap level untuk menang. Jika rak habis, ronde selesai. Jika waktu habis, kamu kalah.",
              "Skor = jumlah huruf x 10. <b>Skip</b> mengurangi waktu (tergantung level).",
            ] },
            { title: "Hints", items: [
              "Setelah <b>2 tebakan salah berturut-turut</b>, muncul petunjuk: panjang + huruf pertama kata termudah yang tersisa. Setiap salah tambahan membuka satu huruf lagi. Kata benar mereset hitungan.",
            ] },
            { title: "Desktop", items: [
              'Ketik <span class="gui-kbd">A</span>–<span class="gui-kbd">Z</span> untuk menambah huruf, atau tekan <span class="gui-kbd">1</span>–<span class="gui-kbd">7</span> / klik ubin.',
              '<span class="gui-kbd">Enter</span> submit · <span class="gui-kbd">Backspace</span> hapus · <span class="gui-kbd">Space</span> acak · <span class="gui-kbd">Esc</span> tutup panel · <span class="gui-kbd">?</span> panduan ini.',
              '<span class="gui-kbd">H</span> bantuan · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">P</span> jeda · <span class="gui-kbd">R</span> ulang rak — tahan <span class="gui-kbd">Shift</span> saat mengetik huruf.',
              "Klik chip huruf di tray untuk menghapusnya.",
            ] },
            { title: "Mobile", items: [
              "Ketuk ubin huruf sebagai keyboard, lalu gunakan Backspace / Clear / Submit di layar. Ketuk chip tray untuk menghapus huruf. Shuffle dan Skip ada di bar kontrol.",
            ] },
            { title: "Levels", items: [
              "Setiap rak dibuat acak dan <b>terjamin bisa diselesaikan</b> (≥ " + MIN_WORDS + " kata valid). Level berikutnya = rak baru.",
              "Permainan dijeda saat panduan, cheat console, atau panel jeda terbuka.",
            ] },
            { title: "Cheats", items: [
              "Cheat console hanya tersedia di mode solo.",
            ] },
          ],
          note: "Tekan H untuk membuka panduan ini lagi",
          primary: "Got it", primaryAction: "helpclose",
        },
        cheats: {
          title: "Cheat console",
          closeLabel: "Close", closeAction: "cheatclose",
          paragraphs: [
            '<p class="wb-sub">Mode solo saja. Waktu dijeda saat panel ini terbuka.</p>',
            '<div class="wb-answer" data-answers hidden></div>',
          ],
          toggles: [
            { key: "cheat", value: "reveal", label: "Reveal answers", attrs: ' data-act="cheat-reveal"' },
            { key: "cheat", value: "freeze", label: "Freeze clock", attrs: ' data-act="cheat-freeze"' },
          ],
          cardActions: [
            { key: "act", value: "cheat-time", label: "+30s clock", attrs: ' data-cheat="needplay"' },
            { key: "act", value: "cheat-auto", label: "Auto-play best word", attrs: ' data-cheat="needplay"' },
            { key: "act", value: "cheat-win", label: "Win instantly", attrs: ' data-cheat="needplay"' },
          ],
        },
      },
    });

    /* UI-kit alias: tombol overlay memakai data-act lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      const a = b.dataset.uiAction;
      if (["start", "next", "resume", "helpclose", "cheatclose"].includes(a)) b.dataset.act = a;
    });

    /* ---------- refs ---------- */
    const $ = (s, r) => (r || root).querySelector(s);
    const hud = {
        status: $('[data-hud="status"]'), dot: $('[data-dot]'),
        level: $('[data-hud="level"]'),
        words: $('[data-hud="words"]'),
        score: $('[data-hud="score"]'),
        best: $('[data-hud="best"]'), bestChip: $('[data-hud="bestchip"]'),
    };
    const tilesEl = $("[data-tiles]"), trayEl = $("[data-tray]");
    const msgEl = $("[data-msg]"), hintEl = $("[data-hint]"), foundEl = $("[data-found]");
    const ovStart = $('[data-ov="start"]'), ovOver = $('[data-ov="over"]');
    const ovPause = $('[data-ov="pause"]'), ovHelp = $('[data-ov="help"]'), ovCheats = $('[data-ov="cheats"]');
    const startInfo = $("[data-startinfo]"), startLevel = $("[data-startlevel]");
    const overTitle = $("[data-overtitle]"), overLevel = $("[data-overlevel]");
    const overReason = $("[data-overreason]"), overResults = $("[data-overresults]"), overBest = $("[data-overbest]");
    const answersEl = $("[data-answers]");
    const btnSubmit = $('[data-act="submit"]'), btnBack = $('[data-act="back"]');
    const btnClear = $('[data-act="clear"]'), btnShuffle = $('[data-act="shuffle"]');
    const btnPass = $("[data-passbtn]");
    const btnCheats = $("[data-cheats]");

    /* ---------- small helpers ---------- */
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const playing = () => Boolean(state && state.phase === "playing");
    const trayWord = () => tray.map((i) => state.letters[i]).join("");
    const player = () => (state ? state.players[0] : null);

    clearOldProgress();
    let progress = loadProgress();
    function bestScore() { return progress.bestScore || 0; }
    function saveBest() {
        try {
            const my = state.players[0]?.score || 0;
            const lvl = state.level || 1;
            let changed = false;
            if (my > (progress.bestScore || 0)) { progress.bestScore = my; changed = true; }
            if (state.winner === 0 && lvl >= (progress.bestLevel || 0)) { progress.bestLevel = lvl; changed = true; }
            if (state.winner === 0 && (lvl + 1) > (progress.maxUnlocked || 1)) { progress.maxUnlocked = lvl + 1; changed = true; }
            if (changed) saveProgress(progress);
        } catch { /* storage unavailable */ }
    }
    function msgLocal(text, mood) {
        localMsg = { text, mood };
        later(() => { localMsg = null; renderMsg(); }, 1900);
        renderMsg();
    }
    function remainingWords(s) {
        const used = new Set(s.players[0].words);
        return buildableWords(s.letters)
            .filter((w) => !used.has(w))
            .sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
    }
    function reasonText(reason, word) {
        return reason === "short" ? `Words need at least ${MIN_LEN} letters.`
            : reason === "dict" ? `“${word}” is not in the game dictionary.`
                : reason === "used" ? `“${word}” was already claimed — try another.`
                    : "Your tiles cannot spell that word.";
    }

    /* ---------- tray (tile-index based: duplicate letters are safe) ---------- */
    function addTile(i) {
        if (!playing() || frozen()) return;
        if (tray.includes(i)) { msgLocal("That tile is already used.", "bad"); return; }
        if (tray.length >= state.letters.length) return;
        tray.push(i);
        render();
    }
    function addLetter(ch) {
        if (!playing() || frozen()) return;
        for (let i = 0; i < state.letters.length; i++) {
            if (state.letters[i] === ch && !tray.includes(i)) { tray.push(i); render(); return; }
        }
        msgLocal(`No free “${ch}” tile left.`, "bad");
    }
    function removeAt(pos) {
        if (pos < 0 || pos >= tray.length || frozen()) return;
        tray.splice(pos, 1);
        render();
    }
    function fillTray(word) {
        const next = [], used = new Set();
        for (const ch of word) {
            let found = -1;
            for (let i = 0; i < state.letters.length; i++) {
                if (state.letters[i] === ch && !used.has(i)) { found = i; break; }
            }
            if (found < 0) return false;
            used.add(found); next.push(found);
        }
        tray = next;
        return true;
    }
    function remapTray(oldL, newL) {
        const selected = tray.map((i) => oldL[i]);
        const used = new Set(), next = [];
        for (const ch of selected) {
            for (let i = 0; i < newL.length; i++) {
                if (newL[i] === ch && !used.has(i)) { used.add(i); next.push(i); break; }
            }
        }
        tray = next;
    }

    /* ---------- state factory / lifecycle ---------- */
    function buildInitialState(level) {
        const def = levelDef(level);
        const letters = String(def.letters || "GARDENS").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 7);
        const target = Math.max(4, Number(def.target) || TARGET);
        const timeMs = Math.max(30000, Number(def.timeMs) || TIME_MS);
        const passCostMs = Math.max(1000, Number(def.passCostMs) || PASS_COST_MS);
        return {
            v: 3, seq: 0, phase: "ready", level, levelDef: def,
            letters, seedWord: def.seedWord || letters,
            target, timeMs, passCostMs,
            theme: String(def.theme || ("Level " + level)),
            clue: String(def.clue || ""),
            players: [{ name: playerName || "Player", words: [], score: 0, timeMs, wrong: 0 }],
            log: [], hint: null, lastMove: null, winner: null, endReason: "",
        };
    }
    function newGame(next) {
        const level = next ? (state ? state.level + 1 : 1) : (state ? state.level : 1);
        state = buildInitialState(level);
        state.phase = "playing";
        tray = []; lastLetters = state.letters;
        commit();
    }
    function endByExhausted() {
        const p = state.players[0];
        endGame(p.words.length >= (state.target || TARGET) ? 0 : -1, "exhausted");
    }
    function endGame(winner, reason) {
        state.phase = "over";
        state.winner = winner;
        state.endReason = reason;
        state.seq++;
        saveBest();
        commit();
    }

    /* ---------- action handling ---------- */
    function applyAction(action) {
        if (!state || !action || typeof action !== "object") return;
        switch (action.type) {
            case "start": {
                if (state.phase !== "ready") return;
                state.phase = "playing";
                state.lastMove = null;
                state.seq++;
                break;
            }
            case "submit": {
                if (state.phase !== "playing") return;
                const word = String(action.word || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, state.letters.length);
                const all = state.players[0].words;
                const v = isFind(all, word, state.letters);
                state.seq++;
                if (!v.ok) {
                    const p = state.players[0];
                    p.wrong++;
                    state.lastMove = { ok: false, word, reason: v.reason };
                    if (p.wrong >= 2) {
                        const rem = remainingWords(state);
                        if (rem.length) {
                            const target = rem[0];
                            state.hint = { word: target, reveal: Math.min(p.wrong - 1, target.length - 1) };
                        }
                    }
                    break;
                }
                const p = state.players[0];
                p.words.push(word);
                p.score += wordScore(word);
                p.wrong = 0;
                state.hint = null;
                state.log.push({ word, pts: wordScore(word) });
                state.lastMove = { ok: true, word };
                if (p.words.length >= (state.target || TARGET)) { endGame(0, "target"); return; }
                if (remainingWords(state).length === 0) { endByExhausted(); return; }
                break;
            }
            case "shuffle": {
                if (state.phase !== "playing") return;
                state.letters = shuffle(state.letters.split(""), rng((Math.random() * 1e9) | 0)).join("");
                state.seq++;
                break;
            }
            case "pass": {
                if (state.phase !== "playing") return;
                const p = state.players[0];
                p.timeMs = Math.max(0, p.timeMs - (state.passCostMs || PASS_COST_MS));
                state.seq++;
                state.lastMove = { ok: true, pass: true };
                if (p.timeMs <= 0) { endGame(-1, "time"); return; }
                break;
            }
            case "restart": {
                newGame(action.next === true);
                return;
            }
            case "cheat": {
                applyCheat(action.op);
                return;
            }
            default: return;
        }
        commit();
    }
    function applyCheat(op) {
        switch (op) {
            case "time": state.players[0].timeMs += 30000; state.seq++; commit(); break;
            case "win": if (playing()) endGame(0, "cheat"); break;
            case "auto": {
                if (!playing()) return;
                const rem = remainingWords(state);
                if (!rem.length) { endByExhausted(); return; }
                applyAction({ type: "submit", word: rem[rem.length - 1] });
                break;
            }
        }
    }
    function submitAction(action) {
        if (!action || typeof action !== "object") return;
        if (frozen() && ["submit", "shuffle", "pass", "start"].indexOf(action.type) >= 0) return;
        applyAction(action);
    }
    function trySubmit() {
        const word = trayWord();
        if (!word || !playing() || frozen()) return;
        submitAction({ type: "submit", word });
    }

    /* ---------- sync local UI ---------- */
    function syncLocal() {
        if (!state) return;
        if (state.letters !== lastLetters) {
            const sameBag = lastLetters && lastLetters.split("").sort().join("") === state.letters.split("").sort().join("");
            if (sameBag) remapTray(lastLetters, state.letters); else tray = [];
            lastLetters = state.letters;
        }
        const lm = state.lastMove;
        if (lm && lm.ok && lm.word && lm.word === trayWord()) tray = [];
    }
    function commit() {
        syncLocal();
        render();
    }



    /* ---------- clocks ---------- */
    function startTick() {
        if (tickTimer || frozen()) return;
        stopTick();
        tickTimer = setInterval(() => {
            if (!state || state.phase !== "playing") return;
            if (frozen()) return;
            const p = state.players[0];
            if (freezeClock) { renderClocks(); return; }
            p.timeMs = Math.max(0, p.timeMs - TICK_MS);
            if (p.timeMs <= 0) { endGame(-1, "time"); return; }
            renderClocks();
        }, TICK_MS);
    }
    function stopTick() { if (tickTimer) { clearInterval(tickTimer); tickTimer = null; } }
    function renderClocks() {
        if (!state) return;
        const ms = state.players[0].timeMs;
        const el = $(`[data-clock="0"]`);
        if (el) {
            el.textContent = Math.ceil(ms / 1000) + "s";
            el.classList.toggle("wb-low", ms <= 15000 && ms > 0);
        }
    }

    /* ---------- rendering ---------- */
    function renderStatus() {
        let text = "Ready", color = "#9ca3af";
        if (!state) { text = "Loading…"; }
        else if (state.phase === "ready") { text = "Ready"; }
        else if (state.phase === "playing") { text = "Playing"; color = "#10b981"; }
        else {
            text = state.winner === 0 ? "You win!" : "Time's up";
            color = state.winner === 0 ? "#10b981" : "#ef4444";
        }
        hud.status.textContent = text;
        hud.dot.style.background = color;
    }
    function renderScore() {
        const p = state.players[0];
        hud.level.textContent = String(state.level);
        if (hud.words) hud.words.textContent = `${p.words.length}/${state.target || TARGET}`;
        if (hud.score) hud.score.textContent = String(p.score);
        const b = bestScore();
        if (hud.best) hud.best.textContent = b > 0 ? String(b) : "0";
        if (hud.bestChip) hud.bestChip.hidden = b <= 0;
        renderClocks();
    }
    function renderTiles() {
        const locked = !playing() || frozen();
        tilesEl.innerHTML = state.letters.split("").map((ch, i) => {
            const used = tray.includes(i);
            const dis = used || locked;
            return `<button type="button" class="wb-tile${used ? " wb-used" : ""}${locked && !used ? " wb-lock" : ""}" data-tile="${i}" ${dis ? "disabled" : ""} aria-label="Letter ${ch}"><span>${ch}</span><i class="wb-idx">${i + 1}</i></button>`;
        }).join("");
    }
    function renderTray() {
        trayEl.innerHTML = tray.length
            ? tray.map((ti, pos) => `<button type="button" class="wb-chip-in" data-traychip="${pos}" title="Remove ${state.letters[ti]}">${state.letters[ti]}<i>×</i></button>`).join("")
            : `<span class="wb-ghost">${playing() && !frozen() ? "Tap tiles or type a word…" : "Ready"}</span>`;
        const locked = !playing() || frozen();
        btnSubmit.disabled = locked || !tray.length;
        btnBack.disabled = locked || !tray.length;
        btnClear.disabled = locked || !tray.length;
        btnShuffle.disabled = locked;
        btnPass.disabled = locked;
    }
    function renderMsg() {
        let text = "", mood = "";
        if (localMsg) { text = localMsg.text; mood = localMsg.mood || ""; }
        else if (!state) text = "Loading…";
        else if (state.phase === "ready") text = "Press Start to begin.";
        else if (state.phase === "over") text = state.winner === 0 ? "Nice! Ready for the next rack?" : "Time's up. Try again!";
        else {
            const lm = state.lastMove;
            if (!lm) text = `Find ${state.target || TARGET} words before time runs out.`;
            else if (lm.pass) text = `Skipped (-${(state.passCostMs || PASS_COST_MS) / 1000}s).`;
            else if (lm.ok) { text = `Nice! ${lm.word} (+${wordScore(lm.word)}).`; mood = "good"; }
            else { text = reasonText(lm.reason, lm.word); mood = "bad"; }
        }
        msgEl.textContent = text;
        msgEl.className = "wb-msg" + (mood ? " wb-" + mood : "");
    }
    function renderHint() {
        const h = state.hint;
        const show = Boolean(h && state.phase === "playing");
        hintEl.hidden = !show;
        if (show) hintEl.innerHTML = `Hint · ${h.word.length} letters: ${hintPattern(h.word, h.reveal)}<small>Wrong guesses reveal more letters. A correct word clears the streak.</small>`;
    }
    function renderFound() {
        foundEl.innerHTML = state.log.length
            ? state.log.map((m) => `<span class="wb-chip-found">${m.word} +${m.pts}</span>`).join("")
            : `<span class="wb-ghost">No words found yet — first to ${state.target || TARGET} wins.</span>`;
    }
    function renderOverlays() {
        const ready = Boolean(state && state.phase === "ready");
        ovStart.hidden = !ready || showHelp || showCheats || paused;
        ovOver.hidden = !(state && state.phase === "over") || showHelp || showCheats || paused;
        ovPause.hidden = !paused || showHelp || showCheats;
        ovCheats.hidden = !showCheats || showHelp || paused;
        ovHelp.hidden = !showHelp;
        if (!ovStart.hidden) {
            startLevel.textContent = String(state.level);
            const def = state.levelDef || {};
            const theme = state.theme ? `<b>${esc(state.theme)}</b>${def.endless ? ' <span class="gui-note">ENDLESS</span>' : ''}<br>` : '';
            const clue = state.clue ? `<span class="wb-sub">${esc(state.clue)}</span><br>` : '';
            startInfo.innerHTML = `${theme}${clue}Temukan <b>${state.target || TARGET} kata</b> dari 7 huruf dalam <b>${Math.ceil((state.timeMs || TIME_MS)/1000)} detik</b>.`;
        }
        if (!ovOver.hidden) {
            const won = state.winner === 0;
            const p = state.players[0];
            overTitle.textContent = won ? "You win!" : "Game over";
            overTitle.className = won ? "wb-win" : "wb-lose";
            overLevel.textContent = String(state.level) + (state.levelDef && state.levelDef.endless ? '+' : '');
            const r = state.endReason;
            overReason.textContent =
                r === "target" ? `Kamu menemukan ${state.target || TARGET} kata!`
                    : r === "time" ? "Waktu habis."
                        : r === "exhausted" ? "Semua kata yang mungkin sudah ditemukan."
                            : "Cheat console yang memutuskan ronde ini.";
            overResults.innerHTML = `<div class="wb-res"><b>${esc(p.name)}</b><span>${p.score} pts · ${p.words.length} words · ${Math.ceil(p.timeMs / 1000)}s left</span><em>${p.words.join(", ") || "—"}</em></div>`;
            overBest.textContent = bestScore() > 0 ? `Best score so far: ${bestScore()} pts` : "";
        }
    }
    function renderCheats() {
        if (btnCheats) {
            btnCheats.disabled = false;
            btnCheats.title = "Open the cheat console";
            btnCheats.classList.toggle("on", showCheats);
        }
        if (!showCheats || !state) return;
        const revealBtn = $('[data-cheat="reveal"]'), freezeBtn = $('[data-cheat="freeze"]');
        if (revealBtn) {
            const revealEm = revealBtn.querySelector("em");
            if (revealEm) revealEm.textContent = cheatReveal ? "ON" : "OFF";
            revealBtn.classList.toggle("on", cheatReveal);
        }
        if (freezeBtn) {
            const freezeEm = freezeBtn.querySelector("em");
            if (freezeEm) freezeEm.textContent = freezeClock ? "ON" : "OFF";
            freezeBtn.classList.toggle("on", freezeClock);
        }
        root.querySelectorAll('[data-cheat="needplay"]').forEach((b) => { b.disabled = !playing(); });
        answersEl.hidden = !cheatReveal;
        if (cheatReveal) {
            const rem = remainingWords(state);
            answersEl.innerHTML = `<p>Seed word: <b>${state.seedWord}</b> (rack = shuffle, possibly ±1 letter). ${rem.length} words left — tap one to fill your tray:</p>` +
                (rem.map((w) => `<button type="button" class="wb-wordpick" data-wordpick="${w}">${w}<small>${w.length}</small></button>`).join("") || "<p>Nothing left!</p>");
        }
    }
    function syncHudButtons() {
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause", disabled: false });
    }
    function render() {
        renderStatus();
        syncHudButtons();
        if (!state) {
            ovStart.hidden = true;
            ovOver.hidden = true;
            ovPause.hidden = !paused || showHelp || showCheats;
            ovCheats.hidden = !showCheats || showHelp;
            ovHelp.hidden = !showHelp;
            btnSubmit.disabled = btnBack.disabled = btnClear.disabled = btnShuffle.disabled = btnPass.disabled = true;
            return;
        }
        renderScore();
        renderTiles();
        renderTray();
        renderMsg();
        renderHint();
        renderFound();
        renderOverlays();
        renderCheats();
    }

    /* ---------- overlay toggles (mutually exclusive, freeze-aware) ---------- */
    function toggleHelp(on) {
        showHelp = typeof on === "boolean" ? on : !showHelp;
        if (showHelp) { showCheats = false; paused = false; }
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        showCheats = typeof on === "boolean" ? on : !showCheats;
        if (showCheats) { showHelp = false; paused = false; }
        syncFreeze();
        render();
    }
    function setPaused(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { showHelp = false; showCheats = false; }
        syncFreeze();
        render();
    }

    /* ---------- input: mouse / touch (delegated) ---------- */
    function handleClick(event) {
        const el = event.target.closest("[data-exit],[data-act],[data-tile],[data-traychip],[data-wordpick],[data-help],[data-cheats],[data-pause],[data-restart]");
        if (!el || !root.contains(el)) return;
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        if (el.hasAttribute("data-help")) { toggleHelp(); return; }
        if (el.hasAttribute("data-cheats")) { toggleCheats(); return; }
        if (el.hasAttribute("data-pause")) { setPaused(); return; }
        if (el.hasAttribute("data-restart")) { submitAction({ type: "restart", next: false }); return; }
        if (el.dataset.tile !== undefined) { addTile(Number(el.dataset.tile)); return; }
        if (el.dataset.traychip !== undefined) { removeAt(Number(el.dataset.traychip)); return; }
        if (el.dataset.wordpick) {
            if (playing() && !paused && !showHelp && fillTray(el.dataset.wordpick)) { showCheats = false; syncFreeze(); render(); }
            return;
        }
        switch (el.dataset.act) {
            case "start": submitAction({ type: "start" }); break;
            case "resume": setPaused(false); break;
            case "submit": trySubmit(); break;
            case "back": removeAt(tray.length - 1); break;
            case "clear": tray = []; render(); break;
            case "shuffle": submitAction({ type: "shuffle" }); break;
            case "pass": submitAction({ type: "pass" }); break;
            case "restart": submitAction({ type: "restart", next: false }); break;
            case "next": submitAction({ type: "restart", next: true }); break;
            case "help": toggleHelp(); break;
            case "helpclose": toggleHelp(false); break;
            case "cheats": toggleCheats(); break;
            case "cheatclose": toggleCheats(false); break;
            case "cheat-reveal": cheatReveal = !cheatReveal; render(); break;
            case "cheat-freeze": freezeClock = !freezeClock; render(); break;
            case "cheat-time": submitAction({ type: "cheat", op: "time" }); break;
            case "cheat-auto": submitAction({ type: "cheat", op: "auto" }); break;
            case "cheat-win": submitAction({ type: "cheat", op: "win" }); break;
        }
    }

    /* ---------- input: physical keyboard (desktop) ---------- */
    function onKey(event) {
        if (!root.isConnected) return;
        const t = event.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if ((event.key === "Enter" || event.key === " ") && t && t.closest && t.closest("button")) return;
        const k = event.key, c = event.code;
        /* Letters are gameplay input; Shift (or non-typing context) turns H/C/P/R into shortcuts. */
        const typing = Boolean(state && state.phase === "playing" && !frozen());
        const shortcut = () => event.shiftKey || !typing;
        /* priority: help → cheats → pause/Escape → restart → game actions */
        if (c === "KeyH" && shortcut()) { toggleHelp(); event.preventDefault(); return; }
        if (k === "?") { toggleHelp(); event.preventDefault(); return; }
        if (c === "KeyC" && shortcut()) { toggleCheats(); event.preventDefault(); return; }
        if (c === "KeyP" && shortcut()) {
            if (showHelp) toggleHelp(false);
            else if (showCheats) toggleCheats(false);
            else setPaused();
            event.preventDefault(); return;
        }
        if (k === "Escape") {
            if (showHelp) toggleHelp(false);
            else if (showCheats) toggleCheats(false);
            else if (paused) setPaused(false);
            event.preventDefault(); return;
        }
        if (c === "KeyR" && shortcut()) { submitAction({ type: "restart", next: false }); event.preventDefault(); return; }
        if (frozen()) {
            if (k === "Enter" || k === " ") {
                if (showHelp) toggleHelp(false);
                else if (showCheats) toggleCheats(false);
                else if (paused) setPaused(false);
                event.preventDefault();
            }
            return;
        }
        if (!state) return;
        if (state.phase === "ready") {
            if (k === "Enter") { submitAction({ type: "start" }); event.preventDefault(); }
            return;
        }
        if (state.phase === "over") {
            if (k === "Enter") { submitAction({ type: "restart", next: true }); event.preventDefault(); }
            return;
        }
        if (k === "Enter") { event.preventDefault(); trySubmit(); return; }
        if (k === "Backspace") { event.preventDefault(); removeAt(tray.length - 1); return; }
        if (k === " ") { event.preventDefault(); submitAction({ type: "shuffle" }); return; }
        if (k.length === 1 && /[a-z]/i.test(k)) { event.preventDefault(); addLetter(k.toUpperCase()); return; }
        if (/^[1-9]$/.test(k)) {
            const i = Number(k) - 1;
            if (i < state.letters.length) { event.preventDefault(); addTile(i); }
        }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);

    /* ---------- boot ---------- */
    state = buildInitialState(1);
    lastLetters = state.letters;
    commit();
    startTick();
    syncFreeze();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"word-builder"));
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            stopTick();
            clearTimers();
            root.replaceChildren();
        },
    };
}
