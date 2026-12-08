/* ==== GAME: selling-simulator.js ==== */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- selling-simulator (.ss-) ---- */
.ss{--ss-wood:#3a2417;--ss-wood-2:#4a2f1b;--ss-gold:#ffcf4d;--ss-cream:#fff3d9;--ss-green:#37c26e;--ss-red:#e5533c;--ss-line:#6b4423;--ss-ink:#4a2f1b}
.ss-panel{position:relative}
.ss.game-fill>.ss-panel[data-board]{flex:1 1 auto;min-height:0;aspect-ratio:auto;display:flex;flex-direction:column;overflow:hidden}
.ss :where(svg,canvas,img){max-width:100%;height:auto}
.ss .ss-board{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:8px;padding:10px;border:2px solid var(--ss-line);border-radius:14px;background:linear-gradient(#f9edcf 0 46%,#e8d3a8 46% 52%,#b07a42 52% 100%);overflow:auto}
.ss[data-weather="hujan"] .ss-board,.ss .ss-board[data-view="desa"]{background:linear-gradient(#dfe8ee 0 40%,#c8d8b8 40% 100%)}
.ss[data-part="malam"] .ss-board{background:linear-gradient(#2c3c55 0 46%,#22304a 46% 52%,#4a3524 52% 100%)}
.ss .ss-topbar{display:flex;gap:8px;flex-wrap:wrap}
.ss .ss-customer{flex:1 1 280px;position:relative;background:var(--ss-cream);border:3px solid var(--ss-line);border-radius:14px;padding:9px 12px;color:var(--ss-ink);box-shadow:0 4px 12px #0004;overflow:hidden}
.ss .ss-customer::before{content:"";position:absolute;left:0;right:0;top:0;height:6px;background:repeating-linear-gradient(90deg,#e5533c 0 22px,#ffcf4d 22px 44px)}
.ss .ss-cust-top{display:flex;align-items:center;gap:8px;margin-top:4px;font-size:13px;flex-wrap:wrap}
.ss .ss-cust-top b{color:#c0392b}
.ss .ss-tag{background:var(--ss-gold);border:1px solid #c79a1e;color:#3a2417;border-radius:8px;padding:1px 7px;font-size:10px;font-weight:700}
.ss .ss-cust-pat{margin-left:auto;font-size:11px;font-weight:700;color:#8a6d1a}
.ss .ss-cust-say{font-size:12px;line-height:1.4;margin:5px 0}
.ss .ss-cust-say b{color:#8e2318}
.ss .ss-cust-items{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px}
.ss .ss-order-chip{background:#fff;border:1px solid #d9c49c;border-radius:999px;padding:2px 8px;font-size:10.5px;font-weight:700}
.ss .ss-pat{height:8px;border-radius:4px;background:#eee3c8;overflow:hidden}
.ss .ss-pat i{display:block;height:100%;background:var(--ss-green);transition:width .15s linear}
.ss .ss-season{flex:0 0 auto;min-width:180px;background:#2b1c10cc;border:2px solid var(--ss-line);border-radius:12px;padding:6px 10px;color:#ffe9a8;font-size:10px;font-weight:700;display:flex;flex-direction:column;gap:2px}
.ss .ss-season span:last-child{color:#8dff9f}
.ss .ss-cols{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:1.12fr 1fr;gap:10px}
.ss .ss-board[data-view="desa"] .ss-cols{display:none}
.ss .ss-col{display:flex;flex-direction:column;gap:10px;min-height:0}
.ss .ss-card{display:flex;flex-direction:column;min-height:0;padding:10px;border:2px solid var(--ss-line);border-radius:14px;background:linear-gradient(#4a2f1b,#33200f);box-shadow:0 6px 16px #0005;color:var(--ss-cream)}
.ss .ss-head{flex:none;font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--ss-gold);text-align:center;padding-bottom:7px;margin-bottom:7px;border-bottom:1px dashed #ffffff30}
.ss .ss-sub{font-size:9px;letter-spacing:0;text-transform:none;color:#e8d3a8;font-weight:600}
.ss .ss-menu{flex:1 1 auto;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(94px,1fr));gap:7px;padding-right:2px}
.ss .ss-tile{border:2px solid transparent;border-radius:10px;background:#ffffff0d;padding:5px 3px;text-align:center;cursor:pointer;transition:transform .12s,background .15s,border-color .15s}
.ss .ss-tile:hover{transform:translateY(-2px);background:#ffffff1c;border-color:var(--ss-gold)}
.ss .ss-tile.zero{opacity:.5}
.ss .ss-tile-top{display:flex;align-items:flex-start;justify-content:center;position:relative}
.ss .ss-emoji{font-size:25px;line-height:1.1}
.ss .ss-cnt{position:absolute;top:-2px;right:4px;min-width:19px;height:19px;border-radius:10px;background:#20130a;border:1px solid #8a6a42;color:#fff;font-size:10px;display:grid;place-items:center;padding:0 3px}
.ss .ss-tile-name{font-size:9.5px;line-height:1.2;margin-top:2px;color:#f3e2c2}
.ss .ss-tile-price{font-size:10px;font-weight:700;color:var(--ss-gold)}
.ss .ss-cook{width:100%;margin-top:4px;padding:4px 2px;border-radius:7px;border:1px solid #2eb562;background:linear-gradient(#5fe394,#2eb562);color:#fff;font-size:9px;font-weight:700;cursor:pointer}
.ss .ss-cook:disabled{opacity:.4;cursor:not-allowed}
.ss .ss-ing{flex:none;display:flex;flex-wrap:wrap;gap:5px;max-height:120px;overflow:auto}
.ss .ss-pill{display:inline-flex;align-items:center;gap:6px;border:1px solid #8a6a42;border-radius:999px;background:#fff3d9;color:var(--ss-ink);padding:3px 8px;font-size:10px;font-weight:700;cursor:pointer}
.ss .ss-pill:hover:not(:disabled){background:var(--ss-gold)}
.ss .ss-pill b{color:#8e2318}
.ss .ss-pill em{font-style:normal;font-size:9px;color:#9c6a12}
.ss .ss-pill:disabled{opacity:.45;cursor:not-allowed}
.ss .ss-plate{flex:none;display:grid;grid-template-columns:repeat(8,1fr);gap:5px}
.ss .ss-slot{aspect-ratio:1;display:grid;place-items:center;border:2px dashed #ffffff40;border-radius:9px;background:#ffffff08;font-size:21px}
.ss .ss-slot.filled{border-style:solid;border-color:var(--ss-gold);background:var(--ss-cream)}
.ss .ss-barwrap{flex:none;margin-top:8px}
.ss .ss-bar{position:relative;height:16px;border-radius:8px;overflow:hidden;border:1px solid #00000060;background:linear-gradient(90deg,#e5533c 0 40%,#ffcf4d 40% 60%,#e5533c 60%)}
.ss .ss-zone{position:absolute;left:40%;width:20%;top:0;bottom:0;border:2px dashed #fff;background:#ffffff35}
.ss .ss-marker{position:absolute;top:-3px;width:5px;height:22px;border-radius:3px;background:#1d1d24;box-shadow:0 0 0 1px #fff8;left:0}
.ss .ss-barwrap.ss-fry .ss-bar{background:linear-gradient(90deg,#e5533c 0 65%,#37c26e 65% 90%,#e5533c 90%)}
.ss .ss-barwrap.ss-fry .ss-zone{left:65%;width:25%}
.ss .ss-barhint{font-size:9.5px;text-align:center;color:#ffe9a8;margin-top:4px;font-weight:600}
.ss .ss-actions{flex:none;display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.ss .ss-btn{display:inline-flex;align-items:center;gap:5px;min-height:32px;padding:5px 10px;border:1px solid #8a6a42;border-radius:9px;background:#2b1c10;color:#ffe9a8;font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;cursor:pointer}
.ss .ss-btn:hover:not(:disabled){border-color:var(--ss-gold);color:var(--ss-gold)}
.ss .ss-btn:disabled{opacity:.4;cursor:not-allowed}
.ss .ss-btn.ss-primary{background:linear-gradient(#ffd76e,#f0a92e);border-color:#c79a1e;color:#3a2417}
.ss .ss-btn.ss-close{margin-top:8px;width:100%;justify-content:center;background:linear-gradient(#ff8a72,#e5533c);border-color:#a53225;color:#fff}
.ss .ss-btn kbd{font:inherit;opacity:.65;font-size:9px}
.ss .ss-pulse{animation:ssPulse .7s ease-in-out infinite}
@keyframes ssPulse{50%{box-shadow:0 0 0 3px #ffcf4d55}}
.ss .ss-note{flex:none;min-height:16px;margin-top:6px;font-size:10.5px;font-weight:600;line-height:1.35;color:#ffe0a8}
.ss .ss-change{flex:none;margin-top:7px;padding:8px;border:2px solid var(--ss-gold);border-radius:11px;background:var(--ss-cream);color:var(--ss-ink)}
.ss .ss-change-head{font-size:11px;font-weight:700;margin-bottom:6px}
.ss .ss-denoms{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
.ss .ss-denoms button,.ss .ss-change-foot button{border:1px solid #c79a1e;border-radius:8px;background:linear-gradient(#ffd76e,#f0a92e);color:#3a2417;font-size:10px;font-weight:800;padding:5px;cursor:pointer}
.ss .ss-denoms button:disabled{opacity:.4;cursor:not-allowed}
.ss .ss-change-foot{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:6px;font-size:10px}
.ss .ss-change-foot span{margin-right:auto}
.ss .ss-change-time{height:5px;border-radius:3px;background:#e5d9c0;overflow:hidden;margin-top:6px}
.ss .ss-change-time i{display:block;height:100%;background:var(--ss-green)}
.ss .ss-ledger{flex:none;font-size:11px}
.ss .ss-kasrow{display:flex;justify-content:space-between;gap:8px;padding:3px 2px;border-bottom:1px dashed #ffffff25}
.ss .ss-kasrow b{color:#fff}
.ss .ss-kasrow b.plus{color:#8dff9f}
.ss .ss-kasrow b.minus{color:#ff9a8a}
.ss .ss-progress{height:7px;border-radius:4px;background:#ffffff20;overflow:hidden;margin-top:7px}
.ss .ss-progress i{display:block;height:100%;background:linear-gradient(#8dff9f,#37c26e)}
.ss .ss-target-note{font-size:9.5px;color:#e8d3a8;margin-top:3px;text-align:center}
.ss .ss-packs{flex:none;max-height:96px;overflow:auto;margin-top:6px}
.ss .ss-packrow{display:flex;align-items:center;gap:6px;justify-content:space-between;font-size:10px;padding:4px 2px;border-bottom:1px dashed #ffffff25}
.ss .ss-packrow button{border:1px solid #2eb562;border-radius:7px;background:#37c26e;color:#fff;font-size:9px;font-weight:700;padding:3px 7px;cursor:pointer}
.ss .ss-turn{border-color:var(--ss-gold);color:var(--ss-gold)}
.ss .ss-report{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.ss .ss-report div{display:flex;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:9px;background:#fff3d9;border:1px solid #d9c49c;color:#4a2f1b;font-size:11px}
.ss .ss-report b{color:#8e2318}
.ss .ss-village{flex:1 1 auto;min-height:0;overflow:auto;padding:6px 2px}
.ss .ss-vil-head{display:flex;justify-content:space-between;align-items:center;gap:8px;color:var(--ss-ink);font-weight:800;font-size:12px;margin-bottom:8px}
.ss .ss-vil-head span{font-size:10px;font-weight:600;color:#6b4a2f}
.ss .ss-vil-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;margin-bottom:10px}
.ss .ss-vil-spot{border:2px solid #8a6a42;border-radius:12px;background:#fff7e6;color:var(--ss-ink);padding:10px;text-align:left;cursor:pointer}
.ss .ss-vil-spot:hover{border-color:var(--ss-gold);background:#fff1c8}
.ss .ss-vil-spot i{font-style:normal;font-size:22px;display:block}
.ss .ss-vil-spot b{display:block;font-size:11px;margin-top:4px}
.ss .ss-vil-spot small{display:block;font-size:9px;color:#6b4a2f;line-height:1.3}
.ss .ss-vil-panel{background:#ffffffcc;border:2px solid #d9c49c;border-radius:12px;padding:10px;color:var(--ss-ink)}
.ss .ss-phone{color:var(--ss-ink)}
.ss .ss-ph-nav{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px}
.ss .ss-ph-app{border:1px solid #d9c49c;border-radius:8px;background:#fff7e6;color:#4a2f1b;padding:4px 8px;font-size:10px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px}
.ss .ss-ph-app.on{background:#fff0c2;border-color:#c79a1e}
.ss .ss-ph-body{max-height:60vh;overflow:auto}
.ss .ss-ph-home{display:flex;flex-direction:column;gap:10px}
.ss .ss-ph-hero{background:linear-gradient(#4a2f1b,#33200f);color:#ffe9a8;border-radius:12px;padding:12px}
.ss .ss-ph-hero b{font-size:22px;display:block;color:#8dff9f}
.ss .ss-ph-hero span{font-size:11px}
.ss .ss-ph-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}
.ss .ss-ph-tile{border:1px solid #d9c49c;border-radius:12px;background:#fff7e6;padding:10px;text-align:center;cursor:pointer;color:#4a2f1b}
.ss .ss-ph-tile i{font-style:normal;font-size:22px;display:block}
.ss .ss-ph-tile span{font-size:10px;font-weight:700}
.ss .ss-ph-sec h4{font-size:12px;margin:8px 0 4px;color:#4a2f1b}
.ss .ss-ph-sec h4 small{font-weight:600;color:#6b4a2f}
.ss .ss-ph-list{display:flex;flex-direction:column;gap:4px}
.ss .ss-ph-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 6px;border-bottom:1px dashed #e5d9c0;font-size:11px}
.ss .ss-ph-row.col{flex-direction:column;align-items:flex-start}
.ss .ss-ph-row.me{background:#fff0c2;border-radius:6px}
.ss .ss-ph-row span small,.ss .ss-ph-note small{color:#6b4a2f;font-size:10px}
.ss .ss-ph-row b.ok{color:#1e8a4a}
.ss .ss-ph-row b.bad{color:#c0392b}
.ss .ss-ph-note{font-size:10px;color:#6b4a2f;margin-top:4px;line-height:1.4}
.ss .ss-ph-btn{border:1px solid #c79a1e;border-radius:7px;background:#fff3d9;color:#4a2f1b;padding:3px 8px;font-size:10px;font-weight:700;cursor:pointer}
.ss .ss-ph-btn.on{background:linear-gradient(#ffd76e,#f0a92e)}
.ss .ss-ph-btn.bad{background:#ffe0da;border-color:#c0392b;color:#a93226}
.ss .ss-ph-btn.wide{width:100%;justify-content:center;margin-top:6px}
.ss .ss-ph-btn:disabled{opacity:.5;cursor:not-allowed}
.ss .ss-ph-bar{width:100%;height:6px;border-radius:3px;background:#eee3c8;overflow:hidden}
.ss .ss-ph-bar i{display:block;height:100%;background:linear-gradient(#8dff9f,#37c26e)}
.ss .ss-ph-stats{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px}
.ss .ss-ph-stats div{background:#fff3d9;border:1px solid #e5d9c0;border-radius:8px;padding:6px;font-size:10px}
.ss .ss-ph-stats b{display:block;font-size:13px;color:#1e8a4a}
.ss .ss-ph-stats u{text-decoration:none;color:#6b4a2f;font-size:9px}
.ss .ss-ph-markup{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px}
.ss .ss-ph-cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin:6px 0}
.ss .ss-cal-d{background:#fff;border:1px solid #e5d9c0;border-radius:6px;padding:4px 2px;text-align:center;font-size:10px;font-weight:700;color:#4a2f1b;min-height:28px}
.ss .ss-cal-d.on{background:#ffd76e;border-color:#c79a1e}
.ss .ss-cal-d small{display:block;font-size:8px}
@media (max-width:760px){
.ss .ss-topbar{flex-direction:column}
.ss .ss-season{min-width:auto}
.ss .ss-board{padding:8px;gap:8px}
.ss .ss-cols{grid-template-columns:1fr;overflow:auto}
.ss .ss-card{min-height:auto}
.ss .ss-menu{grid-template-columns:repeat(auto-fill,minmax(78px,1fr));max-height:220px}
.ss .ss-plate{grid-template-columns:repeat(8,1fr)}
.ss .ss-slot{font-size:18px}
.ss .ss-ing{max-height:none}
}
@media (pointer:coarse){
.ss .ss-cook,.ss .ss-btn,.ss .ss-pill{min-height:40px}
}
`;


/* Selling Simulator — village warung tycoon (Phase A+).
   Core loop: stock etalase, time the wok/fry, serve patient customers, make change.
   Meta: upgrades, level/missions, employees, promo, random events, kasbon/loan,
   reviews, achievements, seasons/Ramadan/Lebaran, Sunday market, HP overlay panel,
   warung/desa board view, full versioned save state. */

export const META = {
    id: "selling-simulator",
    name: "Selling Simulator",
    category: "simulation",
    catLabel: "Simulation",
    desc: "Jalankan warung kampung: stok bahan, goreng tepat waktu, layani pelanggan, upgrade warung, dan kejar omzet harian.",
    art: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10h18l-1.5-6h-15z"/><path d="M5 10v10h14V10"/><path d="M9 20v-6h6v6"/><path d="M3 10c0 2 2 3 4 3s4-1 4-3c0 2 2 3 4 3s4-1 4-3"/></svg>',
    bg: ["#fff3d9", "#b07a42"],
    bestKey: "sellingSimBestProfit_v2",
};

const SAVE_KEY = "sellingSimSave_v2";
const SAVE_VER = 3;

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"selling-simulator"), GAME_CSS);
    const { category = META.category, onExit = () => { } } = context;

    /* ---------------- constants ---------------- */
    const TRAY_MAX = 8;
    const TIME_RATE = 4; // game minutes per real second at x1
    const OPEN_AT = 6 * 60;
    const CLOSE_AT = 22 * 60;
    const WEEKDAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
    const SEASONS = [
        { name: "Musim Panas", icon: "☀️", rain: 0.08 },
        { name: "Musim Cerah", icon: "🌤️", rain: 0.25 },
        { name: "Musim Hujan", icon: "🌧️", rain: 0.62 },
    ];

    const INGREDIENTS = {
        beras: { name: "Beras", emoji: "🍚", base: 9000 },
        ayam: { name: "Ayam", emoji: "🍗", base: 14000 },
        telur: { name: "Telur", emoji: "🥚", base: 6000 },
        tempe: { name: "Tempe", emoji: "🟫", base: 5000 },
        kangkung: { name: "Kangkung", emoji: "🥬", base: 4000 },
        kentang: { name: "Kentang", emoji: "🥔", base: 6000 },
        cabai: { name: "Cabai", emoji: "🌶️", base: 5000 },
        sayur: { name: "Sayur segar", emoji: "🥗", base: 4000 },
        krupuk: { name: "Krupuk", emoji: "🍘", base: 3000 },
        minyak: { name: "Minyak", emoji: "🌻", base: 8000 },
        ikan: { name: "Ikan", emoji: "🐟", base: 10000 },
    };
    const ING_IDS = Object.keys(INGREDIENTS);

    const MENU = [
        { id: "nasi", name: "Nasi Putih", emoji: "🍚", price: 3000, ing: "beras", out: 5, fry: false },
        { id: "ayam", name: "Ayam Goreng", emoji: "🍗", price: 8000, ing: "ayam", out: 2, fry: true },
        { id: "ikan", name: "Ikan Bakar", emoji: "🐟", price: 10000, ing: "ikan", out: 1, fry: true },
        { id: "telur", name: "Telur Ceplok", emoji: "🍳", price: 4000, ing: "telur", out: 2, fry: true },
        { id: "tempe", name: "Orek Tempe", emoji: "🟫", price: 3000, ing: "tempe", out: 4, fry: false },
        { id: "kangkung", name: "Tumis Kangkung", emoji: "🥬", price: 3000, ing: "kangkung", out: 4, fry: false },
        { id: "kentang", name: "Balado Kentang", emoji: "🥔", price: 4000, ing: "kentang", out: 4, fry: false },
        { id: "merah", name: "Sambal Merah", emoji: "🌶️", price: 1000, ing: "cabai", out: 5, fry: false },
        { id: "ijo", name: "Sambal Ijo", emoji: "🫑", price: 1000, ing: "cabai", out: 5, fry: false },
        { id: "lalapan", name: "Lalapan", emoji: "🥗", price: 1000, ing: "sayur", out: 4, fry: false },
        { id: "krupuk", name: "Kerupuk", emoji: "🍘", price: 1000, ing: "krupuk", out: 6, fry: false },
    ];
    const MENU_MAP = {};
    MENU.forEach((m) => { MENU_MAP[m.id] = m; });
    const MAIN_IDS = ["ayam", "ikan", "telur", "tempe", "kangkung", "kentang"];
    const EXTRA_IDS = ["merah", "ijo", "lalapan", "krupuk"];
    const NAMES = ["Pak Damar", "Bu Siti", "Kang Jamal", "Mbak Yanti", "Pak RT", "Ustaz Fadhli", "Ibu Sumi", "Bang Jaya", "Nia", "Ucup", "Teh Nisa", "Mang Ujang"];
    const DENOMS = [500, 1000, 2000, 5000, 10000, 20000, 50000];
    const EMP_NAMES = ["Budi", "Sari", "Agus", "Dewi", "Rian", "Fitri", "Joko", "Lina", "Hendra", "Maya"];

    const UPGRADES = [
        { id: "kipas", name: "Kipas Angin", icon: "🌀", cost: 90000, lv: 1, desc: "Pelanggan 15% lebih sabar" },
        { id: "radio", name: "Radio Dangdut", icon: "📻", cost: 120000, lv: 1, desc: "Pelanggan datang lebih sering" },
        { id: "rak2", name: "Rak Tambahan", icon: "🗄️", cost: 180000, lv: 2, desc: "Kapasitas stok etalase +4/menu" },
        { id: "etalase", name: "Etalase Kaca", icon: "🪟", cost: 260000, lv: 2, desc: "Pelanggan 20% lebih sabar" },
        { id: "lampu", name: "Lampu Neon", icon: "💡", cost: 160000, lv: 3, desc: "Malam tetap ramai" },
        { id: "qris", name: "QRIS", icon: "🔳", cost: 240000, lv: 3, desc: "50% bayar QRIS, tanpa kembalian" },
        { id: "teras", name: "Teras & Tenda", icon: "⛺", cost: 380000, lv: 4, desc: "Pelanggan lebih sabar + promo efektif" },
        { id: "cctv", name: "CCTV", icon: "📹", cost: 300000, lv: 4, desc: "Mencegah maling stok" },
        { id: "wifi", name: "WiFi Gratis", icon: "📶", cost: 450000, lv: 5, desc: "Pelanggan makin ramai & sabar" },
        { id: "gudang", name: "Gudang Belakang", icon: "🏚️", cost: 520000, lv: 6, desc: "Kapasitas stok etalase +8/menu" },
    ];

    const ACHIEVEMENTS = [
        { id: "first", name: "Penjualan Pertama", icon: "🎉", check: (s) => s.stats.served >= 1 },
        { id: "s50", name: "50 Pelanggan", icon: "🛒", check: (s) => s.stats.served >= 50 },
        { id: "s200", name: "200 Pelanggan", icon: "🏅", check: (s) => s.stats.served >= 200 },
        { id: "m1", name: "Omzet Rp1 Juta", icon: "💰", check: (s) => s.stats.earned >= 1e6 },
        { id: "m10", name: "Omzet Rp10 Juta", icon: "💎", check: (s) => s.stats.earned >= 1e7 },
        { id: "l5", name: "Warung Level 5", icon: "🏪", check: (s) => s.level >= 5 },
        { id: "l10", name: "Boss Kampung", icon: "👑", check: (s) => s.level >= 10 },
        { id: "e1", name: "Karyawan Pertama", icon: "🧑‍💼", check: (s) => s.employees.length >= 1 },
        { id: "upg5", name: "5 Upgrade", icon: "🏗️", check: (s) => Object.keys(s.upgrades).length >= 5 },
        { id: "rep5", name: "Reputasi 5 Bintang", icon: "⭐", check: (s) => s.rep >= 98 },
        { id: "chg15", name: "15 Kembalian Sempurna", icon: "💵", check: (s) => s.stats.changePerfect >= 15 },
        { id: "kas5", name: "5 Kasbon Dilunasi", icon: "📒", check: (s) => s.stats.kasbonPaid >= 5 },
        { id: "loan1", name: "Pinjaman Lunas", icon: "🏦", check: (s) => s.stats.loansPaid >= 1 },
        { id: "thr1", name: "THR Lebaran", icon: "🌙", check: (s) => s.stats.thrGot >= 1 },
        { id: "promo5", name: "5x Promosi", icon: "📣", check: (s) => s.stats.promos >= 5 },
        { id: "fish1", name: "Tangkapan Pertama", icon: "🎣", check: (s) => s.stats.fishCaught >= 1 },
        { id: "fish12", name: "Fishdex 12 Ikan", icon: "🐟", check: (s) => Object.keys(s.fishdex || {}).length >= 12 },
        { id: "job5", name: "5 Kerja Sampingan", icon: "💪", check: (s) => s.stats.jobsDone >= 5 },
        { id: "fest1", name: "Juara Festival", icon: "🎪", check: (s) => s.stats.festWins >= 1 },
        { id: "story1", name: "Cerita Warga", icon: "📖", check: (s) => s.stats.storiesSeen >= 1 },
        { id: "wish5", name: "5 Wishlist Terpenuhi", icon: "💖", check: (s) => s.stats.wishesDone >= 5 },
    ];

    const VILLAGERS = [
        { id: "damar", name: "Pak Damar", icon: "👨‍🌾", fav: "ayam", job: "galon", bday: 5, spot: "rumah-damar" },
        { id: "siti", name: "Bu Siti", icon: "🧕", fav: "tempe", job: "panen", bday: 12, spot: "sawah" },
        { id: "jamal", name: "Mas Jamal", icon: "🧑", fav: "ikan", job: null, bday: 19, spot: "kolam" },
        { id: "rt", name: "Bu RT", icon: "👩", fav: "kentang", job: null, bday: 23, spot: "rumah-rt" },
        { id: "ustaz", name: "Pak Ustaz", icon: "👳", fav: "telur", job: null, bday: 8, spot: "masjid" },
    ];
    const STORIES = {
        damar: [{ req: 25, text: "Dulu Bapak jual galon pakai sepeda tua. Tetangga patungan belikan sepeda baru. Jujur itu berkah.", reward: { rep: 5 }, rewardText: "+5 reputasi" }, { req: 60, text: "Bapak titip resep ayam bakar keluarga. Pakai baik-baik ya!", reward: { money: 30000 }, rewardText: "+Rp30.000" }],
        siti: [{ req: 25, text: "Ibu dulu masak kolak subuh-subuh untuk dijual. Capek tapi bahagia.", reward: { rep: 5 }, rewardText: "+5 reputasi" }, { req: 60, text: "Ini sedikit tabungan Ibu untuk modalmu.", reward: { money: 30000 }, rewardText: "+Rp30.000" }],
        jamal: [{ req: 25, text: "Kata kakekku, ada ikan langka di kolam saat hujan malam.", reward: { rep: 5 }, rewardText: "+5 reputasi" }, { req: 60, text: "Sebut namaku, dapat diskon joran! (sudah kubilang ke penjual)", reward: { rodDisc: true }, rewardText: "Diskon joran 25%" }],
        rt: [{ req: 25, text: "Sejak warungmu ramai, kampung jadi hidup lagi.", reward: { rep: 5 }, rewardText: "+5 reputasi" }, { req: 60, text: "Ibu urus diskon upgrade dari kas desa.", reward: { upgDisc: true }, rewardText: "Diskon upgrade 10%" }],
        ustaz: [{ req: 25, text: "Rezeki berkah dari kejujuran dan kerja keras.", reward: { rep: 5 }, rewardText: "+5 reputasi" }, { req: 60, text: "Doa jamaah menyertai usahamu.", reward: { rep: 10 }, rewardText: "+10 reputasi" }],
    };
    const RODS = [
        { name: "Joran Bambu", cost: 0 },
        { name: "Joran Fiber", cost: 100000 },
        { name: "Joran Carbon", cost: 250000 },
    ];
    const FISH = [
        { id: "lele", name: "Lele", icon: "🐟", value: 4000, w: 26, rod: 0 },
        { id: "nila", name: "Nila", icon: "🐟", value: 5000, w: 22, rod: 0 },
        { id: "mas", name: "Ikan Mas", icon: "🐠", value: 7000, w: 18, rod: 0 },
        { id: "mujair", name: "Mujair", icon: "🐟", value: 6000, w: 18, rod: 0, time: "day" },
        { id: "udang", name: "Udang", icon: "🦐", value: 8000, w: 14, rod: 0 },
        { id: "gabus", name: "Gabus", icon: "🐟", value: 11000, w: 10, rod: 1, weather: "rain" },
        { id: "patin", name: "Patin", icon: "🐟", value: 10000, w: 12, rod: 1 },
        { id: "gurame", name: "Gurame", icon: "🐠", value: 12000, w: 10, rod: 1 },
        { id: "kepiting", name: "Kepiting", icon: "🦀", value: 15000, w: 8, rod: 2 },
        { id: "bawal", name: "Bawal", icon: "🐡", value: 14000, w: 8, rod: 2 },
        { id: "koi", name: "Ikan Koi", icon: "🎏", value: 60000, w: 3, rod: 2, weather: "rain" },
        { id: "arwana", name: "Arwana", icon: "🐉", value: 80000, w: 2, rod: 2, time: "night" },
    ];
    const JOBS = {
        galon: { name: "Antar Galon", icon: "🪣", goal: 12, time: 7, pay: 25000, en: 15, desc: "Ketuk cepat untuk antar galon!" },
        panen: { name: "Bantu Panen Padi", icon: "🌾", goal: 15, time: 8, pay: 30000, en: 18, desc: "Ketuk cepat untuk panen!" },
        bakti: { name: "Kerja Bakti", icon: "🧹", goal: 18, time: 8, pay: 40000, en: 20, desc: "Kerja bakti desa! Upah 2x di tgl 17." },
    };
    const QUIZ = [
        { q: "Ibukota Indonesia?", a: ["Bandung", "Jakarta", "Surabaya", "Medan"], c: 1 },
        { q: "1 kilogram = ... gram", a: ["10", "100", "1000", "10000"], c: 2 },
        { q: "Hewan berkaki empat?", a: ["Ayam", "Bebek", "Kambing", "Angsa"], c: 2 },
        { q: "Bahan utama tempe?", a: ["Kedelai", "Beras", "Jagung", "Gandum"], c: 0 },
        { q: "5 x 12 = ...", a: ["50", "55", "60", "65"], c: 2 },
        { q: "Ikan bernapas dengan...", a: ["Paru-paru", "Insang", "Kulit", "Sayap"], c: 1 },
        { q: "Warna bendera Indonesia?", a: ["Merah Putih", "Putih Merah", "Merah Biru", "Hijau Putih"], c: 0 },
        { q: "20 ribu + 35 ribu = ...", a: ["45 ribu", "50 ribu", "55 ribu", "65 ribu"], c: 2 },
    ];

    /* ---------------- campaign levels (100 handcrafted) ---------------- */
    // Simulation category mechanic: setiap level = skenario/hari dengan target KPI
    // (profit, pelanggan terlayani, survivability/efisiensi). L101+ generator skenario/event acak.
    // Shape: { id, name, target:{profit,served}, time:{open,close}, weather, start:{money,rep,energy,stockMul,ingMul},
    //         events:[{atMin,type}], mod:{spawnMul,patienceMul,priceMul} }
    const LEVEL_SPECS = [
        // 1-10: Tutorial / warung baru
        [1,"Warung Pertama",120000,2,"Cerah",360,1320,{money:300000,rep:50,energy:100,stockMul:1,ingMul:1},{spawnMul:1.15,patienceMul:1.2,priceMul:1},[]],
        [2,"Sarapan Tetangga",150000,3,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:1.1,patienceMul:1.15,priceMul:1},[]],
        [3,"Menu Nasi Rame",180000,4,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:1.05,patienceMul:1.1,priceMul:1},[{atMin:720,type:"big"}]],
        [4,"Siang yang Ramai",220000,5,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:1,patienceMul:1.1,priceMul:1},[{atMin:660,type:"big"}]],
        [5,"Belajar Kembalian",250000,5,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:1,patienceMul:1.05,priceMul:1},[{atMin:900,type:"big"}]],
        [6,"Hujan Tipis",280000,6,"Hujan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:1.05,patienceMul:1.1,priceMul:1},[{atMin:780,type:"shower"}]],
        [7,"Jumat Berkah",320000,7,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.98,patienceMul:1.05,priceMul:1},[{atMin:690,type:"big"}]],
        [8,"Promo Pertama",350000,8,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.95,patienceMul:1.05,priceMul:1},[{atMin:600,type:"big"},{atMin:1020,type:"big"}]],
        [9,"Malam Mingguan",380000,8,"Berawan",360,1350,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.95,patienceMul:1,priceMul:1},[{atMin:1140,type:"big"}]],
        [10,"Ujian Minggu 1",420000,10,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.92,patienceMul:1,priceMul:1},[{atMin:720,type:"big"},{atMin:1080,type:"big"}]],
        // 11-25: Awal berkembang
        [11,"Pasar Pagi",450000,10,"Cerah",330,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1.1},{spawnMul:0.92,patienceMul:1,priceMul:1},[{atMin:480,type:"big"}]],
        [12,"Pelanggan Tetap",480000,11,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.9,patienceMul:1,priceMul:1},[{atMin:720,type:"big"}]],
        [13,"Cuaca Panas",500000,11,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.9,patienceMul:0.95,priceMul:1},[{atMin:840,type:"shower"}]],
        [14,"Hujan Deras",520000,12,"Hujan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.95,patienceMul:1.05,priceMul:1},[{atMin:660,type:"rain"},{atMin:1020,type:"big"}]],
        [15,"Gajian Kampung",560000,12,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.88,patienceMul:1,priceMul:1.02},[{atMin:600,type:"big"},{atMin:1140,type:"big"}]],
        [16,"Order Bungkus",580000,13,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.9,patienceMul:0.98,priceMul:1},[{atMin:780,type:"big"}]],
        [17,"Kerja Bakti",600000,13,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.88,patienceMul:1,priceMul:1},[{atMin:540,type:"big"},{atMin:900,type:"big"}]],
        [18,"Mati Lampu",620000,14,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.9,patienceMul:0.95,priceMul:1},[{atMin:780,type:"blackout"},{atMin:1080,type:"big"}]],
        [19,"Lomba Masak",650000,14,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1.1},{spawnMul:0.86,patienceMul:0.95,priceMul:1},[{atMin:720,type:"big"}]],
        [20,"Puncak Bulan",700000,15,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1.1},{spawnMul:0.85,patienceMul:0.95,priceMul:1.02},[{atMin:660,type:"big"},{atMin:1020,type:"big"}]],
        [21,"Pagi Mendung",720000,15,"Berawan",330,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.86,patienceMul:0.98,priceMul:1},[{atMin:480,type:"big"}]],
        [22,"Serbuan Anak Sekolah",750000,16,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.84,patienceMul:0.95,priceMul:1},[{atMin:900,type:"big"},{atMin:960,type:"big"}]],
        [23,"Harga Naik",780000,16,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:0.9},{spawnMul:0.86,patienceMul:0.95,priceMul:1.05},[{atMin:720,type:"big"}]],
        [24,"Hujan Petir",800000,17,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.9,patienceMul:0.95,priceMul:1},[{atMin:600,type:"blackout"},{atMin:960,type:"rain"}]],
        [25,"Separuh Jalan",850000,18,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.15,ingMul:1.1},{spawnMul:0.82,patienceMul:0.95,priceMul:1.02},[{atMin:660,type:"big"},{atMin:1080,type:"big"}]],
        // 26-40: Ramai & variasi
        [26,"Rombongan Arisan",880000,18,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.82,patienceMul:0.93,priceMul:1},[{atMin:840,type:"big"},{atMin:870,type:"big"}]],
        [27,"Hari Sial",900000,18,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.84,patienceMul:0.92,priceMul:1},[{atMin:600,type:"blackout"},{atMin:1020,type:"thief"}]],
        [28,"Festival Kecil",950000,20,"Cerah",330,1350,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.8,patienceMul:0.95,priceMul:1.03},[{atMin:480,type:"big"},{atMin:900,type:"big"},{atMin:1200,type:"big"}]],
        [29,"Pelanggan Rewel",980000,20,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.82,patienceMul:0.88,priceMul:1},[{atMin:720,type:"big"}]],
        [30,"Banjir Kanal",1000000,20,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.9,patienceMul:0.9,priceMul:1},[{atMin:540,type:"rain"},{atMin:780,type:"blackout"}]],
        [31,"Shift Panjang",1050000,21,"Cerah",330,1380,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.82,patienceMul:0.92,priceMul:1},[{atMin:720,type:"big"},{atMin:1140,type:"big"}]],
        [32,"Warung Viral",1100000,22,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.76,patienceMul:0.9,priceMul:1.05},[{atMin:600,type:"big"},{atMin:840,type:"big"},{atMin:1080,type:"big"}]],
        [33,"Stok Tipis",1120000,22,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.8,ingMul:0.8},{spawnMul:0.84,patienceMul:0.92,priceMul:1},[{atMin:720,type:"big"}]],
        [34,"Borongan Kantor",1150000,23,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.82,patienceMul:0.9,priceMul:1},[{atMin:660,type:"big"},{atMin:690,type:"big"},{atMin:720,type:"big"}]],
        [35,"Minggu Sibuk",1200000,24,"Cerah",330,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.8,patienceMul:0.9,priceMul:1.02},[{atMin:480,type:"big"},{atMin:960,type:"big"}]],
        [36,"Hujan Seharian",1220000,24,"Hujan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.92,patienceMul:0.95,priceMul:1},[{atMin:600,type:"rain"},{atMin:900,type:"rain"},{atMin:1140,type:"big"}]],
        [37,"Promo Gila",1250000,25,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.78,patienceMul:0.9,priceMul:0.95},[{atMin:540,type:"big"},{atMin:780,type:"big"},{atMin:1020,type:"big"}]],
        [38,"Pelanggan Malam",1280000,25,"Berawan",420,1410,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.8,patienceMul:0.9,priceMul:1},[{atMin:1200,type:"big"},{atMin:1260,type:"big"}]],
        [39,"Audit Rasa",1300000,26,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.8,patienceMul:0.85,priceMul:1.05},[{atMin:720,type:"big"}]],
        [40,"Ujian Tengah",1400000,28,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.76,patienceMul:0.88,priceMul:1.02},[{atMin:600,type:"big"},{atMin:900,type:"blackout"},{atMin:1140,type:"big"}]],
        // 41-60: Sulit / operasi serius
        [41,"Serbuan Pabrik",1450000,28,"Cerah",330,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.76,patienceMul:0.88,priceMul:1},[{atMin:480,type:"big"},{atMin:510,type:"big"},{atMin:900,type:"big"}]],
        [42,"Cuaca Ekstrem",1480000,28,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.85,patienceMul:0.85,priceMul:1},[{atMin:600,type:"blackout"},{atMin:840,type:"rain"},{atMin:1080,type:"big"}]],
        [43,"Bahan Mahal",1500000,29,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.9,ingMul:0.8},{spawnMul:0.78,patienceMul:0.88,priceMul:1.08},[{atMin:720,type:"big"}]],
        [44,"Antrean Panjang",1550000,30,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.74,patienceMul:0.86,priceMul:1},[{atMin:660,type:"big"},{atMin:720,type:"big"},{atMin:1080,type:"big"}]],
        [45,"Jumat Padat",1600000,30,"Cerah",360,1350,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.74,patienceMul:0.88,priceMul:1.02},[{atMin:690,type:"big"},{atMin:1200,type:"big"}]],
        [46,"Komplain Beruntun",1620000,30,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.76,patienceMul:0.8,priceMul:1},[{atMin:780,type:"big"},{atMin:960,type:"thief"}]],
        [47,"Malam Takbiran",1650000,31,"Berawan",420,1410,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.72,patienceMul:0.9,priceMul:1.03},[{atMin:1080,type:"big"},{atMin:1200,type:"big"},{atMin:1260,type:"big"}]],
        [48,"Blackout Panjang",1680000,31,"Hujan",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.82,patienceMul:0.85,priceMul:1},[{atMin:600,type:"blackout"},{atMin:900,type:"blackout"}]],
        [49,"Order Spesial",1700000,32,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.74,patienceMul:0.86,priceMul:1.05},[{atMin:720,type:"big"},{atMin:750,type:"big"}]],
        [50,"Setengah Abad",1800000,34,"Cerah",330,1350,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.72,patienceMul:0.86,priceMul:1.03},[{atMin:480,type:"big"},{atMin:840,type:"big"},{atMin:1140,type:"big"}]],
        [51,"Pasar Sengit",1850000,34,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.72,patienceMul:0.84,priceMul:1},[{atMin:660,type:"big"},{atMin:1020,type:"big"}]],
        [52,"Hujan & Listrik",1880000,34,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.78,patienceMul:0.84,priceMul:1},[{atMin:540,type:"rain"},{atMin:780,type:"blackout"},{atMin:1080,type:"big"}]],
        [53,"Menu Langka",1900000,35,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.85,ingMul:0.85},{spawnMul:0.74,patienceMul:0.86,priceMul:1.08},[{atMin:720,type:"big"}]],
        [54,"Rush Hour",1950000,36,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.25,ingMul:1.15},{spawnMul:0.7,patienceMul:0.84,priceMul:1},[{atMin:720,type:"big"},{atMin:780,type:"big"},{atMin:840,type:"big"}]],
        [55,"Kritik Pedas",2000000,36,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.72,patienceMul:0.78,priceMul:1},[{atMin:900,type:"big"}]],
        [56,"Bahan Terbatas",2050000,36,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.8,ingMul:0.75},{spawnMul:0.76,patienceMul:0.86,priceMul:1.1},[{atMin:660,type:"big"}]],
        [57,"Minggu Penuh",2100000,38,"Cerah",330,1350,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.7,patienceMul:0.84,priceMul:1.02},[{atMin:480,type:"big"},{atMin:900,type:"big"},{atMin:1200,type:"big"}]],
        [58,"Badai",2150000,38,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.8,patienceMul:0.82,priceMul:1},[{atMin:540,type:"blackout"},{atMin:720,type:"rain"},{atMin:960,type:"blackout"}]],
        [59,"Borongan Besar",2200000,38,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.35,ingMul:1.2},{spawnMul:0.72,patienceMul:0.84,priceMul:1.04},[{atMin:600,type:"big"},{atMin:630,type:"big"},{atMin:1020,type:"big"}]],
        [60,"Target Korporat",2300000,40,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.7,patienceMul:0.82,priceMul:1.03},[{atMin:660,type:"big"},{atMin:900,type:"big"},{atMin:1140,type:"big"}]],
        // 61-80: Expert
        [61,"Reputasi Dipertaruhkan",2350000,40,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.7,patienceMul:0.78,priceMul:1},[{atMin:720,type:"thief"},{atMin:1020,type:"big"}]],
        [62,"Jam Sibuk Ganda",2400000,42,"Cerah",330,1320,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.68,patienceMul:0.82,priceMul:1},[{atMin:480,type:"big"},{atMin:540,type:"big"},{atMin:1080,type:"big"},{atMin:1140,type:"big"}]],
        [63,"Cuaca Buruk",2450000,42,"Hujan",360,1260,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.76,patienceMul:0.8,priceMul:1},[{atMin:600,type:"blackout"},{atMin:840,type:"rain"},{atMin:1020,type:"blackout"}]],
        [64,"Harga Tinggi",2500000,42,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:0.9},{spawnMul:0.72,patienceMul:0.78,priceMul:1.1},[{atMin:720,type:"big"}]],
        [65,"Maraton Ramadhan",2550000,44,"Berawan",420,1410,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.68,patienceMul:0.84,priceMul:1.02},[{atMin:1020,type:"big"},{atMin:1080,type:"big"},{atMin:1140,type:"big"}]],
        [66,"Stok Krisis",2600000,44,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:0.75,ingMul:0.7},{spawnMul:0.74,patienceMul:0.82,priceMul:1.12},[{atMin:660,type:"big"},{atMin:960,type:"big"}]],
        [67,"Operasi Malam",2650000,44,"Berawan",420,1440,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.7,patienceMul:0.8,priceMul:1.03},[{atMin:1200,type:"big"},{atMin:1260,type:"big"},{atMin:1320,type:"big"}]],
        [68,"Kombo Bencana",2700000,45,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.74,patienceMul:0.78,priceMul:1},[{atMin:540,type:"blackout"},{atMin:780,type:"thief"},{atMin:1020,type:"rain"}]],
        [69,"Pesta Kampung",2800000,46,"Cerah",330,1380,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.66,patienceMul:0.82,priceMul:1.05},[{atMin:480,type:"big"},{atMin:720,type:"big"},{atMin:960,type:"big"},{atMin:1200,type:"big"}]],
        [70,"Ujian Master",2900000,48,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.66,patienceMul:0.78,priceMul:1.03},[{atMin:600,type:"big"},{atMin:840,type:"blackout"},{atMin:1080,type:"big"}]],
        [71,"Serangan Lapar",2950000,48,"Cerah",330,1320,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.65,patienceMul:0.8,priceMul:1},[{atMin:480,type:"big"},{atMin:540,type:"big"},{atMin:900,type:"big"},{atMin:960,type:"big"}]],
        [72,"Badai Petir",3000000,48,"Hujan",360,1260,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.72,patienceMul:0.76,priceMul:1},[{atMin:540,type:"blackout"},{atMin:720,type:"blackout"},{atMin:960,type:"rain"}]],
        [73,"Inflasi",3050000,48,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.85,ingMul:0.75},{spawnMul:0.7,patienceMul:0.78,priceMul:1.12},[{atMin:720,type:"big"}]],
        [74,"Double Shift",3100000,50,"Cerah",300,1410,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.68,patienceMul:0.8,priceMul:1.02},[{atMin:480,type:"big"},{atMin:840,type:"big"},{atMin:1200,type:"big"}]],
        [75,"Pelanggan VIP",3200000,50,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.68,patienceMul:0.75,priceMul:1.08},[{atMin:660,type:"big"},{atMin:1020,type:"big"}]],
        [76,"Krisis Minyak",3250000,50,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.9,ingMul:0.7},{spawnMul:0.7,patienceMul:0.8,priceMul:1.1},[{atMin:780,type:"big"},{atMin:1080,type:"big"}]],
        [77,"Hujan Badai",3300000,52,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.72,patienceMul:0.76,priceMul:1},[{atMin:540,type:"rain"},{atMin:780,type:"blackout"},{atMin:1020,type:"blackout"}]],
        [78,"Kota Rame",3400000,52,"Cerah",330,1350,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.64,patienceMul:0.78,priceMul:1.04},[{atMin:480,type:"big"},{atMin:720,type:"big"},{atMin:960,type:"big"},{atMin:1200,type:"big"}]],
        [79,"Reputasi Nol Toleransi",3450000,52,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.66,patienceMul:0.72,priceMul:1},[{atMin:720,type:"thief"},{atMin:960,type:"big"}]],
        [80,"Gerbang Legenda",3600000,55,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.64,patienceMul:0.76,priceMul:1.05},[{atMin:600,type:"big"},{atMin:840,type:"big"},{atMin:1080,type:"big"}]],
        // 81-99: Legendaris
        [81,"Malam Tanpa Henti",3700000,55,"Berawan",420,1440,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.64,patienceMul:0.76,priceMul:1.03},[{atMin:1020,type:"big"},{atMin:1140,type:"big"},{atMin:1260,type:"big"},{atMin:1380,type:"big"}]],
        [82,"Badai Total",3750000,55,"Hujan",360,1260,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.7,patienceMul:0.72,priceMul:1},[{atMin:540,type:"blackout"},{atMin:720,type:"rain"},{atMin:900,type:"blackout"},{atMin:1080,type:"thief"}]],
        [83,"Modal Pas-pasan",3800000,56,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:0.75,ingMul:0.65},{spawnMul:0.68,patienceMul:0.78,priceMul:1.15},[{atMin:660,type:"big"},{atMin:960,type:"big"}]],
        [84,"Serbu Serentak",3900000,58,"Cerah",330,1320,{money:0,rep:0,energy:100,stockMul:1.5,ingMul:1.4},{spawnMul:0.62,patienceMul:0.76,priceMul:1.02},[{atMin:480,type:"big"},{atMin:510,type:"big"},{atMin:900,type:"big"},{atMin:930,type:"big"}]],
        [85,"Hari Terpanas",3950000,58,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.66,patienceMul:0.7,priceMul:1},[{atMin:780,type:"blackout"},{atMin:1020,type:"big"}]],
        [86,"Mega Borongan",4000000,58,"Cerah",360,1350,{money:0,rep:0,energy:100,stockMul:1.5,ingMul:1.4},{spawnMul:0.64,patienceMul:0.76,priceMul:1.06},[{atMin:600,type:"big"},{atMin:630,type:"big"},{atMin:660,type:"big"},{atMin:1140,type:"big"}]],
        [87,"Hujan Malam",4050000,60,"Hujan",420,1410,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.68,patienceMul:0.74,priceMul:1},[{atMin:900,type:"rain"},{atMin:1140,type:"blackout"},{atMin:1260,type:"big"}]],
        [88,"Ekonomi Sulit",4100000,60,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.8,ingMul:0.7},{spawnMul:0.7,patienceMul:0.76,priceMul:1.15},[{atMin:720,type:"big"},{atMin:1080,type:"big"}]],
        [89,"Tanpa Ampun",4200000,60,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.62,patienceMul:0.7,priceMul:1.02},[{atMin:660,type:"big"},{atMin:900,type:"thief"},{atMin:1140,type:"big"}]],
        [90,"Maraton Final",4300000,62,"Cerah",300,1410,{money:0,rep:0,energy:100,stockMul:1.5,ingMul:1.4},{spawnMul:0.62,patienceMul:0.74,priceMul:1.04},[{atMin:480,type:"big"},{atMin:720,type:"big"},{atMin:960,type:"big"},{atMin:1200,type:"big"}]],
        [91,"Badai Legendaris",4400000,62,"Hujan",360,1260,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.68,patienceMul:0.7,priceMul:1},[{atMin:480,type:"blackout"},{atMin:720,type:"rain"},{atMin:960,type:"blackout"},{atMin:1140,type:"big"}]],
        [92,"Stok Minimal",4500000,62,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.7,ingMul:0.65},{spawnMul:0.66,patienceMul:0.76,priceMul:1.18},[{atMin:600,type:"big"},{atMin:900,type:"big"}]],
        [93,"Rush Tanpa Akhir",4600000,64,"Cerah",330,1380,{money:0,rep:0,energy:100,stockMul:1.5,ingMul:1.4},{spawnMul:0.6,patienceMul:0.74,priceMul:1.03},[{atMin:480,type:"big"},{atMin:660,type:"big"},{atMin:900,type:"big"},{atMin:1140,type:"big"},{atMin:1260,type:"big"}]],
        [94,"Kombo Maut",4700000,64,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.66,patienceMul:0.7,priceMul:1},[{atMin:600,type:"blackout"},{atMin:780,type:"thief"},{atMin:960,type:"rain"},{atMin:1140,type:"big"}]],
        [95,"Harga Puncak",4800000,65,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:0.9},{spawnMul:0.64,patienceMul:0.72,priceMul:1.2},[{atMin:720,type:"big"},{atMin:1020,type:"big"}]],
        [96,"Kampung Gempar",4900000,66,"Cerah",300,1410,{money:0,rep:0,energy:100,stockMul:1.6,ingMul:1.5},{spawnMul:0.6,patienceMul:0.72,priceMul:1.05},[{atMin:420,type:"big"},{atMin:660,type:"big"},{atMin:900,type:"big"},{atMin:1140,type:"big"},{atMin:1320,type:"big"}]],
        [97,"Ujian Hati",5000000,68,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.62,patienceMul:0.68,priceMul:1.05},[{atMin:600,type:"thief"},{atMin:840,type:"blackout"},{atMin:1080,type:"big"}]],
        [98,"Hampir Puncak",5200000,70,"Cerah",330,1350,{money:0,rep:0,energy:100,stockMul:1.5,ingMul:1.4},{spawnMul:0.6,patienceMul:0.7,priceMul:1.06},[{atMin:480,type:"big"},{atMin:720,type:"big"},{atMin:960,type:"big"},{atMin:1200,type:"big"}]],
        [99,"Penentuan",5500000,72,"Hujan",360,1320,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.6,patienceMul:0.68,priceMul:1.05},[{atMin:540,type:"blackout"},{atMin:780,type:"big"},{atMin:1020,type:"rain"},{atMin:1200,type:"big"}]],
        [100,"Festival Sumber Rasa",6000000,75,"Cerah",300,1440,{money:0,rep:0,energy:100,stockMul:1.8,ingMul:1.6},{spawnMul:0.58,patienceMul:0.72,priceMul:1.08},[{atMin:420,type:"big"},{atMin:600,type:"big"},{atMin:840,type:"big"},{atMin:1020,type:"big"},{atMin:1200,type:"big"},{atMin:1320,type:"big"}]],
    ];

    const LEVELS = LEVEL_SPECS.map(([id,name,profit,served,weather,openMin,closeMin,start,mod,events]) => ({
        id, name,
        target: { profit, served },
        time: { open: openMin, close: closeMin },
        weather,
        start,
        mod,
        events: events.map(e => ({ ...e })),
    }));

    function getLevelDef(day) {
        const d = Math.max(1, Math.floor(day));
        if (d <= LEVELS.length) return LEVELS[d - 1];
        return generateEndlessLevel(d);
    }

    function generateEndlessLevel(day) {
        // Endless generator 101+: deterministic per day, scales KPI + difficulty gradually.
        const n = day - 100;
        const rng = (k) => seed(day * 97 + k * 41);
        const weathers = ["Cerah", "Cerah", "Berawan", "Hujan", "Cerah", "Berawan"];
        const weather = weathers[Math.floor(rng(1) * weathers.length)];
        const open = 300 + Math.floor(rng(2) * 3) * 30; // 300-360
        const close = 1260 + Math.floor(rng(3) * 7) * 30; // 1260-1440
        const profit = 6000000 + n * 120000 + Math.floor(rng(4) * 250000);
        const served = 75 + Math.floor(n * 0.8) + Math.floor(rng(5) * 8);
        const spawnMul = clamp(0.58 - n * 0.0015, 0.42, 0.58);
        const patienceMul = clamp(0.72 - n * 0.0012, 0.55, 0.72);
        const priceMul = 1.05 + Math.min(0.2, n * 0.002);
        const stockMul = 1.4 + Math.min(0.6, n * 0.01);
        const ingMul = 1.3 + Math.min(0.5, n * 0.008);
        const evCount = Math.min(8, 4 + Math.floor(n / 8) + Math.floor(rng(6) * 2));
        const types = ["big", "blackout", "rain", "thief", "shower"];
        const events = [];
        const span = close - open - 120;
        for (let i = 0; i < evCount; i++) {
            const atMin = open + 60 + Math.floor(rng(10 + i) * Math.max(60, span));
            const type = types[Math.floor(rng(30 + i) * types.length)];
            events.push({ atMin, type });
        }
        events.sort((a, b) => a.atMin - b.atMin);
        const namesA = ["Endless Rush", "Skenario Acak", "Ujian Warung", "Puncak Kampung", "Operasi Dadakan", "Hari Ekstrem"];
        const namesB = ["Badai", "Ramai", "Krisis", "Borongan", "Maraton", "Kecepatan"];
        const name = namesA[Math.floor(rng(7) * namesA.length)] + " " + namesB[Math.floor(rng(8) * namesB.length)] + " #" + n;
        return {
            id: day, name,
            target: { profit, served },
            time: { open, close },
            weather,
            start: { money: 0, rep: 0, energy: 100, stockMul, ingMul },
            mod: { spawnMul, patienceMul, priceMul },
            events,
            endless: true,
        };
    }

    function activeLevelDef() { return getLevelDef(state ? state.day : 1); }

    /* ---------------- helpers ---------------- */
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const fmt = (n) => "Rp" + Math.round(n).toLocaleString("id-ID");
    const fmtN = (n) => Math.round(n).toLocaleString("id-ID");
    const seed = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    const dayInfo = (day = state.day) => {
        const d = Math.max(1, day);
        return { wd: (d - 1) % 7, dom: ((d - 1) % 28) + 1, seasonIdx: Math.floor(((d - 1) % 84) / 28), year: Math.floor((d - 1) / 84) + 1 };
    };
    const seasonOf = (day = state.day) => SEASONS[dayInfo(day).seasonIdx];
    const isRamadan = () => dayInfo().seasonIdx === 2; // Musim Hujan = Ramadan vibe in this compact port
    const isLebaran = () => dayInfo().year > 1 && (((state.day - 1) % 84) + 1) <= 2;
    const doy = () => ((state.day - 1) % 84) + 1;
    const weekNum = () => Math.floor((state.day - 1) / 7) + 1;
    const clockStr = (min) => { const h = Math.floor(min / 60) % 24; const m = Math.floor(min % 60); return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0"); };
    const partOfDay = () => { const h = state.time / 60; return h < 11 ? "Pagi" : h < 15 ? "Siang" : h < 19 ? "Sore" : "Malam"; };
    const dailyTarget = (day = state.day) => {
        const def = getLevelDef(day);
        return def && def.target ? def.target.profit : (250000 + day * 50000);
    };
    const dailyServeTarget = (day = state.day) => {
        const def = getLevelDef(day);
        return def && def.target ? (def.target.served || 0) : 0;
    };
    const stockCap = (id) => 8 + (state.level - 1) * 2 + (state.upgrades.rak2 ? 4 : 0) + (state.upgrades.gudang ? 8 : 0);
    const ingCap = 24;
    const stars = () => clamp(Math.round(state.rep / 20), 0, 5);

    function rollWeather(day = state.day) {
        const def = getLevelDef(day);
        if (def && def.weather) return def.weather;
        const di = dayInfo(day);
        const r = seed(day * 17 + 3);
        const rain = SEASONS[di.seasonIdx].rain;
        if (r < rain) return "Hujan";
        if (r < rain + 0.25) return "Berawan";
        return "Cerah";
    }
    function ingPrice(id) {
        const m0 = 0.85 + seed(weekNum() * 131 + ING_IDS.indexOf(id) * 7) * 0.35;
        const m = m0 * (dayInfo().wd === 6 ? 0.9 : 1);
        return Math.max(50, Math.round(INGREDIENTS[id].base * m / 50) * 50);
    }
    function menuSellPrice(id) {
        const base = MENU_MAP[id].price;
        const def = activeLevelDef();
        const pm = def && def.mod && def.mod.priceMul ? def.mod.priceMul : 1;
        return Math.max(50, Math.round((base * (state.markup / 100) * pm) / 50) * 50);
    }
    function upgCost(u) { return Math.round(u.cost * (state.perks && state.perks.upgDisc ? 0.9 : 1)); }

    function patienceMult() {
        let m = 1;
        if (state.upgrades.kipas) m *= 1.15;
        if (state.upgrades.etalase) m *= 1.2;
        if (state.upgrades.wifi) m *= 1.1;
        if (state.upgrades.teras) m *= 1.05;
        if (state.weather === "Hujan" || state.showerT > 0) m *= 1.2;
        else if (state.weather === "Berawan") m *= 1.05;
        if (state.energy < 15) m *= 0.8;
        if (state.rep >= 75) m *= 1.1;
        m *= 1 / (0.55 + (0.45 * state.markup) / 100);
        const def = activeLevelDef();
        if (def && def.mod && def.mod.patienceMul) m *= def.mod.patienceMul;
        return m;
    }
    function spawnInterval() {
        let iv = 8.5 - state.rep / 18 - state.level * 0.15;
        if (state.upgrades.radio) iv -= 0.7;
        if (state.upgrades.wifi) iv -= 0.8;
        if (state.weather === "Hujan") iv *= 1.25;
        if (state.blackoutT > 0) iv *= 1.8;
        if (state.promoT > 0) iv *= 0.45;
        if (isLebaran()) iv *= 0.55;
        if (isRamadan()) { const h = state.time / 60; if (h >= 16 && h < 19) iv *= 0.55; else if (h < 16) iv *= 1.5; }
        iv *= 0.8 + ((state.markup - 100) / 100) * 1.1;
        const def = activeLevelDef();
        if (def && def.mod && def.mod.spawnMul) iv *= def.mod.spawnMul;
        return clamp(iv, 2.2, 14);
    }
    function sameOrder(a, b) { return a.length === b.length && a.slice().sort().join(",") === b.slice().sort().join(","); }
    function orderText(items) {
        const names = items.map((id) => "<b>" + esc(MENU_MAP[id].name) + "</b>");
        if (!names.length) return "";
        if (names.length === 1) return names[0];
        return names.slice(0, -1).join(", ") + " sama " + names[names.length - 1];
    }
    function dishQuality(order, plate, pos) {
        const counts = {}; order.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
        let matched = 0, extra = 0;
        plate.forEach((id) => { if (counts[id] > 0) { counts[id]--; matched++; } else extra++; });
        const ing = clamp(Math.round((matched / Math.max(1, order.length)) * 100 - extra * 15), 0, 100);
        const timing = clamp(Math.round(100 - Math.abs(pos - 0.5) * 200), 0, 100);
        return { quality: Math.round(ing * 0.5 + timing * 0.5), ing, timing };
    }

    /* ---------------- save/load ---------------- */
    function defaultStats() {
        return { served: 0, earned: 0, spent: 0, restocked: 0, changePerfect: 0, kasbonPaid: 0, loansPaid: 0, thrGot: 0, promos: 0, reviews: 0, jobs: 0, fishCaught: 0, jobsDone: 0, festWins: 0, storiesSeen: 0, wishesDone: 0 };
    }
    function applyLevelToState(s, day, opts = {}) {
        const def = getLevelDef(day);
        s.day = day;
        s.weather = def.weather || rollWeather(day);
        s.time = (def.time && def.time.open) ? def.time.open : (7 * 60);
        s.energy = 100;
        s.dayEarned = 0; s.daySpent = 0; s.dayServed = 0;
        s.promoT = 0; s.promoCd = 0; s.blackoutT = 0; s.showerT = 0; s.nextBig = false;
        s.customer = null; s.plate = []; s.frying = null; s.change = null;
        s.phase = "between"; s.spawnIn = 1.6; s.over = false; s.early = false;
        s._evDone = {};
        // Start conditions only on fresh campaign start (or explicit reset)
        if (opts.fresh) {
            const st = def.start || {};
            if (typeof st.money === "number" && st.money > 0) s.money = st.money;
            if (typeof st.rep === "number" && st.rep > 0) s.rep = st.rep;
            if (typeof st.energy === "number") s.energy = st.energy;
            // scale starting stock/ingredients by level def
            const sm = (st.stockMul || 1);
            const im = (st.ingMul || 1);
            MENU.forEach((m) => { const base = m.id === "nasi" ? 6 : m.fry ? 2 : 3; s.stock[m.id] = Math.max(1, Math.round(base * sm)); });
            ING_IDS.forEach((id, i) => { const base = [5, 3, 3, 3, 3, 3, 3, 3, 4, 5, 2][i] || 2; s.ing[id] = Math.max(1, Math.round(base * im)); });
        } else {
            // carry-over tycoon: gently top up based on scenario multipliers (no wipe)
            const st = def.start || {};
            const sm = (st.stockMul || 1);
            const im = (st.ingMul || 1);
            if (sm !== 1) MENU.forEach((m) => { const base = m.id === "nasi" ? 6 : m.fry ? 2 : 3; s.stock[m.id] = Math.max(s.stock[m.id] || 0, Math.round(base * sm)); });
            if (im !== 1) ING_IDS.forEach((id, i) => { const base = [5, 3, 3, 3, 3, 3, 3, 3, 4, 5, 2][i] || 2; s.ing[id] = Math.max(s.ing[id] || 0, Math.round(base * im)); });
        }
        s.levelName = def.name || ("Hari " + day);
        s.levelEndless = !!def.endless || day > 100;
        return s;
    }

    function newState() {
        const stock = {}; const ing = {};
        MENU.forEach((m) => { stock[m.id] = m.id === "nasi" ? 6 : m.fry ? 2 : 3; });
        ING_IDS.forEach((id, i) => { ing[id] = [5, 3, 3, 3, 3, 3, 3, 3, 4, 5, 2][i] || 2; });
        const s = {
            ver: SAVE_VER,
            day: 1, time: 7 * 60, weather: rollWeather(1),
            money: 300000, rep: 50, energy: 100, level: 1,
            markup: 100, speed: 1, muted: false, changeGame: true,
            best: loadBest(),
            served: 0, earned: 0, dayEarned: 0, daySpent: 0, dayServed: 0,
            stock, ing, packs: [],
            upgrades: {}, employees: [],
            stats: defaultStats(),
            kas: [], reviews: [], ach: [],
            hutang: [], loan: { amt: 0, due: 0 },
            promoT: 0, promoCd: 0, blackoutT: 0, showerT: 0, nextBig: false,
            thrYear: 0, pasarBought: {},
            customer: null, plate: [], phase: "between", frying: null, change: null,
            spawnIn: 1.6, last: { kind: "open" },
            over: false, early: false,
            view: "warung", // warung | desa
            phoneOpen: false, phoneApp: "home",
            perks: {},
            // Phase B
            affinity: { damar: 5, siti: 5, jamal: 5, rt: 5, ustaz: 5 },
            stories: {},
            wishes: [],
            fish: [],
            rod: 0,
            fishdex: {},
            jobDay: {},
            quizDay: 0,
            gameDay: {},
            festWins: 0,
            mini: null, // runtime minigame
            prayedDay: 0,
            sedekahDay: 0,
            // campaign
            levelName: "",
            levelEndless: false,
            _evDone: {},
        };
        applyLevelToState(s, 1, { fresh: true });
        return s;
    }
    function loadState() {
        try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (!raw) return null;
            const d = JSON.parse(raw);
            if (!d || d.ver !== SAVE_VER) return null;
            const base = newState();
            // shallow merge safe fields
            const keys = ["day","time","weather","money","rep","energy","level","markup","speed","muted","changeGame","best","served","earned","dayEarned","daySpent","dayServed","upgrades","employees","kas","reviews","ach","hutang","loan","promoT","promoCd","blackoutT","showerT","nextBig","thrYear","pasarBought","view","perks","affinity","stories","wishes","fish","rod","fishdex","jobDay","quizDay","gameDay","festWins","prayedDay","sedekahDay"];
            keys.forEach((k) => { if (d[k] !== undefined) base[k] = d[k]; });
            base.stats = Object.assign(defaultStats(), d.stats || {});
            base.stock = Object.assign({}, base.stock, d.stock || {});
            base.ing = Object.assign({}, base.ing, d.ing || {});
            base.packs = Array.isArray(d.packs) ? d.packs : [];
            base.employees = Array.isArray(d.employees) ? d.employees.slice(0, 10) : [];
            base.hutang = Array.isArray(d.hutang) ? d.hutang : [];
            base.reviews = Array.isArray(d.reviews) ? d.reviews.slice(0, 30) : [];
            base.kas = Array.isArray(d.kas) ? d.kas.slice(0, 80) : [];
            base.ach = Array.isArray(d.ach) ? d.ach : [];
            base.loan = Object.assign({ amt: 0, due: 0 }, d.loan || {});
            base.upgrades = d.upgrades && typeof d.upgrades === "object" ? d.upgrades : {};
            base.pasarBought = d.pasarBought && typeof d.pasarBought === "object" ? d.pasarBought : {};
            base.perks = d.perks && typeof d.perks === "object" ? d.perks : {};
            base.affinity = Object.assign({ damar: 5, siti: 5, jamal: 5, rt: 5, ustaz: 5 }, d.affinity || {});
            base.stories = d.stories && typeof d.stories === "object" ? d.stories : {};
            base.wishes = Array.isArray(d.wishes) ? d.wishes : [];
            base.fish = Array.isArray(d.fish) ? d.fish : [];
            base.rod = clamp(Number(d.rod) || 0, 0, RODS.length - 1);
            base.fishdex = d.fishdex && typeof d.fishdex === "object" ? d.fishdex : {};
            base.jobDay = d.jobDay && typeof d.jobDay === "object" ? d.jobDay : {};
            base.quizDay = Number(d.quizDay) || 0;
            base.gameDay = d.gameDay && typeof d.gameDay === "object" ? d.gameDay : {};
            base.festWins = Number(d.festWins) || 0;
            base.ver = SAVE_VER;
            base.mini = null;
            // runtime reset
            base.customer = null; base.plate = []; base.phase = "between"; base.frying = null; base.change = null;
            base.spawnIn = 2; base.over = false; base.early = false; base.phoneOpen = false; base.phoneApp = "home";
            base.speed = [1, 2, 4].includes(base.speed) ? base.speed : 1;
            base.markup = clamp(Math.round(base.markup / 5) * 5, 80, 130);
            base._evDone = (d._evDone && typeof d._evDone === 'object') ? d._evDone : {};
            const def = getLevelDef(base.day);
            base.levelName = def.name || ('Hari ' + base.day);
            base.levelEndless = !!def.endless || base.day > 100;
            return base;
        } catch (_) { return null; }
    }
    function saveState() {
        try {
            const d = { ...state };
            // exclude runtime-only/heavy transient refs not needed
            delete d.customer; delete d.plate; delete d.frying; delete d.change; delete d.over; delete d.early; delete d.mini; delete d.phoneOpen; delete d.phoneApp;
            d.ver = SAVE_VER;
            localStorage.setItem(SAVE_KEY, JSON.stringify(d));
        } catch (_) { /* ignore */ }
    }
    function saveBest() {
        try { const prev = Number(localStorage.getItem(META.bestKey)) || 0; if (state.dayEarned > prev) localStorage.setItem(META.bestKey, String(state.dayEarned)); } catch (_) {}
    }
    function loadBest() { try { return Number(localStorage.getItem(META.bestKey)) || 0; } catch (_) { return 0; } }

    /* ---------------- state ---------------- */
    let state = loadState() || newState();
    if (!state.wishes || !state.wishes.length) genWishes();
    let markerT = 0, markerDir = 1, rafId = 0, lastTs = 0, saveT = 0, achT = 0, empT = 0, lastHour = -1;
    let helpOpen = false, cheatOpen = false, userPaused = false, paused = false;
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("sellingSimulatorHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) { helpOpen = true; try { localStorage.setItem("sellingSimulatorHelpSeen", "1"); } catch (_) {} }
    const cheat = { perfect: false, patient: false, noChange: false };

    /* ---------------- UI shell ---------------- */
    const ui = createGameShell(root, {
        prefix: "ss",
        boardClass: "ss-panel",
        category,
        hud: {
            chips: [
                { key: "day", label: "HARI" },
                { key: "money", label: "UANG" },
                { key: "rep", label: "REP" },
                { key: "clock", label: "JAM" },
                { key: "target", label: "TARGET", priority: "low" },
                { key: "best", label: "BEST", priority: "low" },
            ],
            values: { day: "1", money: "Rp0", rep: "50", clock: "06:00", target: "—", best: "Rp0" },
        },
        info: [
            { raw: '<span class="gui-chip">CUACA <b data-hud="weather">Cerah</b></span>' },
            { raw: '<span class="gui-chip">ENERGI <b data-hud="energy">100</b></span>' },
            { raw: '<span class="gui-chip">LVL <b data-hud="level">1</b></span>' },
            { raw: '<span class="gui-chip ss-turn" data-hud="status">Buka</span>' },
        ],
        controls: [
            { label: "HP", icon: "grid", attrs: { "data-act": "phone", "data-ui-action": "phone" } },
            { label: "Desa", icon: "map", attrs: { "data-act": "village", "data-ui-action": "village" } },
            { label: "x1", icon: "timer", attrs: { "data-act": "speed", "data-ui-action": "speed", "data-speed-btn": "" } },
            { label: "Promo", icon: "megaphone", attrs: { "data-act": "promo", "data-ui-action": "promo" } },
        ],
        board: {
            type: "builder",
            build(board) {
                board.insertAdjacentHTML("beforeend", `
    <div class="ss-board" data-view="warung">
      <div class="ss-topbar">
        <div class="ss-customer" data-customer></div>
        <div class="ss-season" data-season></div>
      </div>
      <div class="ss-cols">
        <section class="ss-col">
          <div class="ss-card">
            <div class="ss-head">Etalase <span class="ss-sub" data-stock-note></span></div>
            <div class="ss-menu" data-menu></div>
          </div>
          <div class="ss-card">
            <div class="ss-head">Bahan dapur <span class="ss-sub">klik +2</span></div>
            <div class="ss-ing" data-ing></div>
          </div>
        </section>
        <section class="ss-col">
          <div class="ss-card">
            <div class="ss-head">Piring <span class="ss-sub" data-exact></span></div>
            <div class="ss-plate" data-plate></div>
            <div class="ss-barwrap" data-barwrap hidden>
              <div class="ss-bar" data-bar><div class="ss-zone"></div><div class="ss-marker" data-marker></div></div>
              <div class="ss-barhint" data-barhint></div>
            </div>
            <div class="ss-actions">
              <button class="ss-btn" type="button" data-act="undo">Undo <kbd>Bksp</kbd></button>
              <button class="ss-btn ss-primary" type="button" data-act="main"><span data-main-label>Masak</span> <kbd>Space</kbd></button>
              <button class="ss-btn" type="button" data-act="wrap">Bungkus <kbd>B</kbd></button>
              <button class="ss-btn" type="button" data-act="clear">Clear <kbd>X</kbd></button>
            </div>
            <div class="ss-note" data-note></div>
            <div class="ss-change" data-change hidden></div>
          </div>
          <div class="ss-card">
            <div class="ss-head">Laporan hari ini</div>
            <div class="ss-ledger" data-ledger></div>
            <div class="ss-packs" data-packs></div>
            <div class="ss-actions"><button class="ss-btn ss-close" type="button" data-act="closeDay">Tutup warung</button></div>
          </div>
        </section>
      </div>
      <div class="ss-village" data-village hidden></div>
    </div>`);
                return {};
            },
        },
        overlays: {
            phone: {
                title: '📱 HP Warung',
                closeLabel: "Tutup", closeAction: "phone-close",
                body: '<div class="ss-phone" data-phone-root></div>',
                wide: true,
            },
            over: {
                title: '<span data-ov-title></span>',
                body: '<p data-ov-sub></p><div class="ss-report" data-report></div><b data-hud="score" hidden>0</b>',
                note: "Tekan R untuk mulai lagi",
                primary: "Lanjut hari", primaryAction: "nextDay",
                actions: [{ label: "Selesai", variant: "ghost", attrs: ' data-ui-action="endRun" data-end-run' }],
            },
            pause: { title: "Dijeda", primary: "Lanjut", primaryAction: "resume" },
            cheat: {
                title: "Cheat", closeLabel: "Tutup", closeAction: "closeCheats",
                toggles: [
                    { key: "cheat", value: "perfect", label: "Timing selalu sempurna" },
                    { key: "cheat", value: "patient", label: "Pelanggan tak pernah kesal" },
                    { key: "cheat", value: "noChange", label: "Lewati mini-game kembalian" },
                ],
                cardActions: [
                    { key: "act", value: "fill", label: "Isi piring otomatis", hint: "RUN" },
                    { key: "act", value: "points", label: "+Rp100.000", hint: "RUN" },
                    { key: "act", value: "restock", label: "Penuhkan etalase", hint: "RUN" },
                ],
                note: "Cheat lokal saja",
            },
            help: {
                title: "Cara bermain", closeLabel: "Tutup", closeAction: "help-close",
                sections: [
                    { title: "Warteg", items: [
                        "Klik etalase untuk isi piring, <span class=\"gui-kbd\">Space</span> masak/stop, goreng angkat di zona hijau.",
                        "<span class=\"gui-kbd\">B</span> bungkus, <span class=\"gui-kbd\">Bksp</span> undo, <span class=\"gui-kbd\">X</span> clear.",
                        "Kembalian tunai memberi tip jika pas; QRIS (upgrade) bisa otomatis.",
                    ] },
                    { title: "Tycoon", items: [
                        "Buka HP untuk Belanja, Upgrade, Misi, Harga, Dompet, Kasbon, Ulasan, Prestasi, Kontak, Wishlist.",
                        "Naik level dengan menyelesaikan 5 misi. Rekrut karyawan untuk auto-serve & passive income.",
                        "Event: promo, borongan, maling, blackout, hujan, kasbon, pasar Minggu, musim/Ramadan/Lebaran.",
                    ] },
                    { title: "Desa (Fase B)", items: [
                        "Kolam: memancing, jual ikan, upgrade joran, lengkapi fishdex.",
                        "Sawah/Lapangan: kerja sampingan (panen/galon/bakti) untuk uang & energi.",
                        "Sekolah: kuis harian. Lapangan tgl 28: festival (kerupuk, balap karung, cerdas cermat).",
                        "Kontak/Wishlist: ngobrol, hadiah menu, cerita warga, wishlist harian.",
                    ] },
                    { title: "Kontrol", items: [
                        "<span class=\"gui-kbd\">H</span> bantuan, <span class=\"gui-kbd\">C</span> cheat, <span class=\"gui-kbd\">P</span>/Esc jeda, <span class=\"gui-kbd\">R</span> ulang.",
                        "Tombol HP/Desa/Speed/Promo ada di bar atas board.",
                    ] },
                ],
                note: "Progress tersimpan otomatis",
                primary: "Mengerti", primaryAction: "help-close",
            },
        },
    });

    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });

    /* ---------------- refs ---------------- */
    const q = (s) => root.querySelector(s);
    const app = ui.app;
    const boardEl = ui.board;
    const hudDay = q('[data-hud="day"]');
    const hudMoney = q('[data-hud="money"]');
    const hudRep = q('[data-hud="rep"]');
    const hudClock = q('[data-hud="clock"]');
    const hudTarget = q('[data-hud="target"]');
    const hudBest = q('[data-hud="best"]');
    const hudWeather = q('[data-hud="weather"]');
    const hudEnergy = q('[data-hud="energy"]');
    const hudLevel = q('[data-hud="level"]');
    const hudStatus = q('[data-hud="status"]');
    const pauseBtn = q("[data-pause]");
    const cheatsBtn = q("[data-cheats]");
    const speedBtn = q("[data-speed-btn]");
    const customerEl = q("[data-customer]");
    const seasonEl = q("[data-season]");
    const stockNoteEl = q("[data-stock-note]");
    const menuEl = q("[data-menu]");
    const ingEl = q("[data-ing]");
    const plateEl = q("[data-plate]");
    const exactEl = q("[data-exact]");
    const barWrap = q("[data-barwrap]");
    const markerEl = q("[data-marker]");
    const barHint = q("[data-barhint]");
    const mainBtn = q('[data-act="main"]');
    const mainLabel = q("[data-main-label]");
    const undoBtn = q('[data-act="undo"]');
    const wrapBtn = q('[data-act="wrap"]');
    const clearBtn = q('[data-act="clear"]');
    const noteEl = q("[data-note]");
    const changeEl = q("[data-change]");
    const ledgerEl = q("[data-ledger]");
    const packsEl = q("[data-packs]");
    const closeBtn = q('[data-act="closeDay"]');
    const ovOver = q('[data-ov="over"]');
    const ovPause = q('[data-ov="pause"]');
    const ovCheat = q('[data-ov="cheat"]');
    const ovHelp = q('[data-ov="help"]');
    const ovPhone = q('[data-ov="phone"]');
    const phoneRoot = q("[data-phone-root]");
    const villageEl = q("[data-village]");
    const ovTitle = q("[data-ov-title]");
    const ovSub = q("[data-ov-sub]");
    const ovReport = q("[data-report]");
    const ovScore = q('[data-hud="score"]');
    const fillBtn = q('[data-act="fill"]');
    const pointsBtn = q('[data-act="points"]');
    const restockBtn = q('[data-act="restock"]');
    const perfectBox = q('[data-cheat="perfect"]');
    const patientBox = q('[data-cheat="patient"]');
    const noChangeBox = q('[data-cheat="noChange"]');

    /* ---------------- game logic helpers ---------------- */
    function syncPause() { paused = Boolean(userPaused || cheatOpen || helpOpen || state.phoneOpen) || Boolean(state && state.over); }
    function pushKas(label, amount) {
        state.kas.unshift({ d: state.day, t: clockStr(state.time), l: label, a: amount });
        if (state.kas.length > 80) state.kas.pop();
    }
    function gainMoney(n, label) { state.money += n; if (n > 0) { state.earned += n; state.dayEarned += n; } pushKas(label, n); }
    function spendMoney(n, label) {
        if (state.money < n) { setNote("warn", "Uang tidak cukup! Butuh " + fmt(n)); return false; }
        state.money -= n; state.daySpent += n; state.stats.spent = (state.stats.spent || 0) + n; pushKas(label, -n); return true;
    }
    function setNote(kind, text, extra = {}) { state.last = Object.assign({ kind, text }, extra); }
    function toastNote(msg) { setNote("warn", msg); render(); }

    function addReview(name, good) {
        const starsN = clamp(good ? (state.rep >= 80 ? 5 : 4) : 2, 1, 5);
        const txt = good ? pick(["Puas banget!", "Cepat & ramah.", "Makanannya enak.", "Harga pas."]) : pick(["Lama banget…", "Stoknya habis.", "Kurang puas."]);
        state.reviews.unshift({ n: name, s: starsN, t: txt, d: state.day });
        if (state.reviews.length > 30) state.reviews.pop();
        state.stats.reviews++;
    }
    function levelMissions() {
        const L = state.level;
        const serveT = 2 * L * L + 8 * L;
        const earnT = 120000 * L * L;
        const restockT = 5 * L * L + 25 * L;
        const upgT = L;
        const specials = [
            { icon: "⭐", label: "Reputasi 55", cur: state.rep, tgt: 55 },
            { icon: "🧑‍💼", label: "Rekrut 1 karyawan", cur: state.employees.length, tgt: 1 },
            { icon: "📣", label: "Promosi 2 kali", cur: state.stats.promos, tgt: 2 },
            { icon: "💵", label: "5 kembalian sempurna", cur: state.stats.changePerfect, tgt: 5 },
            { icon: "📒", label: "2 kasbon dilunasi", cur: state.stats.kasbonPaid, tgt: 2 },
            { icon: "⭐", label: "10 ulasan pelanggan", cur: state.stats.reviews, tgt: 10 },
            { icon: "🏗️", label: "Punya 6 upgrade", cur: Object.keys(state.upgrades).length, tgt: 6 },
            { icon: "💰", label: "Omzet Rp3.000.000", cur: state.stats.earned, tgt: 3000000 },
            { icon: "👥", label: "3 karyawan", cur: state.employees.length, tgt: 3 },
            { icon: "👑", label: "Layani 320 pelanggan", cur: state.stats.served, tgt: 320 },
        ];
        const sp = specials[Math.min(L - 1, specials.length - 1)];
        return [
            { icon: "🛒", label: "Layani " + serveT + " pelanggan", cur: state.stats.served, tgt: serveT },
            { icon: "💰", label: "Raih omzet " + fmt(earnT), cur: state.stats.earned, tgt: earnT },
            { icon: "📦", label: "Restok " + restockT + " unit", cur: state.stats.restocked, tgt: restockT },
            { icon: "🔧", label: "Miliki " + upgT + " upgrade", cur: Object.keys(state.upgrades).length, tgt: upgT },
            sp,
        ];
    }
    function levelReady() { return state.level < 10 && levelMissions().every((m) => m.cur >= m.tgt); }
    function doLevelUp() {
        if (!levelReady()) return;
        state.level++;
        const bonus = 25000 * state.level;
        gainMoney(bonus, "Bonus naik level");
        setNote("levelup", "Naik Level " + state.level + "! Bonus " + fmt(bonus));
        saveState();
        render();
    }

    function checkAchievements() {
        let got = false;
        ACHIEVEMENTS.forEach((a) => {
            if (!state.ach.includes(a.id) && a.check(state)) {
                state.ach.push(a.id);
                setNote("ach", "Prestasi: " + a.icon + " " + a.name);
                got = true;
            }
        });
        if (got) render();
    }

    function genWishes() {
        state.wishes = [];
        const picks = [...VILLAGERS].sort(() => Math.random() - 0.5).slice(0, 3);
        picks.forEach((v) => { const m = pick(MENU.filter(x => x.id !== "nasi")); state.wishes.push({ v: v.id, id: m.id }); });
    }
    function giftToVillager(vid, menuId) {
        const v = VILLAGERS.find(x => x.id === vid); const m = MENU_MAP[menuId];
        if (!v || !m) return;
        if ((state.stock[menuId] || 0) <= 0) { setNote("warn", "Stok " + m.name + " habis."); render(); return; }
        state.stock[menuId]--;
        const wish = state.wishes.find(w => w.v === vid && w.id === menuId);
        let gain = menuId === v.fav ? 6 : 3;
        if (wish) { gain += 4; state.wishes = state.wishes.filter(w => !(w.v === vid && w.id === menuId)); state.stats.wishesDone++; gainMoney(5000, "Bonus wishlist"); }
        if (dayInfo().dom === v.bday) { gain *= 2; setNote("gift", "🎂 Ultah " + v.name + "! Hadiah 2x disukai."); }
        state.affinity[vid] = clamp((state.affinity[vid] || 0) + gain, 0, 100);
        state.rep = clamp(state.rep + 1, 0, 100);
        setNote("gift", "🎁 " + v.name + " senang! ❤️+" + gain);
        render(); saveState();
    }
    function talkToVillager(vid) {
        const v = VILLAGERS.find(x => x.id === vid); if (!v) return;
        state.affinity[vid] = clamp((state.affinity[vid] || 0) + 2, 0, 100);
        setNote("talk", "💬 Ngobrol dengan " + v.name + ". ❤️+2");
        render(); saveState();
    }
    function showStory(vid) {
        const v = VILLAGERS.find(x => x.id === vid); if (!v) return;
        const stn = state.stories[vid] || 0; const st = (STORIES[vid] || [])[stn];
        if (!st || (state.affinity[vid] || 0) < st.req) { setNote("warn", "Belum cukup akrab untuk cerita berikutnya."); render(); return; }
        state.stories[vid] = stn + 1; state.stats.storiesSeen++;
        if (st.reward.rep) state.rep = clamp(state.rep + st.reward.rep, 0, 100);
        if (st.reward.money) gainMoney(st.reward.money, "Hadiah cerita " + v.name);
        if (st.reward.rodDisc) state.perks.rodDisc = true;
        if (st.reward.upgDisc) state.perks.upgDisc = true;
        setNote("story", "📖 " + v.name + ": " + st.text + " (" + st.rewardText + ")");
        render(); saveState();
    }

    /* ---------------- runtime actions ---------------- */
    function newGame() {
        state = newState();
        markerT = 0; markerDir = 1; lastHour = -1; empT = 0; saveT = 0; achT = 0;
        genWishes();
        render();
        saveState();
    }
    function startChange(total, name) {
        if (state.upgrades.qris && Math.random() < 0.5) {
            setNote("qris", name + " bayar QRIS — otomatis diterima!");
            state.phase = "between"; state.spawnIn = spawnInterval();
            return;
        }
        const bills = [20000, 50000, 100000, 200000, 500000];
        const bill = bills.find((v) => v >= total) || Math.ceil(total / 100000) * 100000;
        if (bill - total <= 0) { state.phase = "between"; state.spawnIn = spawnInterval(); return; }
        state.change = { total, bill, due: bill - total, given: 0, left: 12, span: 12, name };
        state.phase = "change";
    }
    function resolveChange(kind) {
        const c = state.change; if (!c) return;
        if (kind === "give") {
            if (c.given === c.due) {
                const tip = Math.round(c.total * 0.1);
                gainMoney(tip, "Tip kembalian sempurna");
                state.stats.changePerfect++;
                state.rep = clamp(state.rep + 1, 0, 100);
                setNote("change", "Kembalian pas! Tip +" + fmt(tip), { good: true, tip });
            } else {
                state.rep = clamp(state.rep - 1, 0, 100);
                setNote("change", "Kembalian salah — reputasi -1", { good: false });
            }
        } else {
            setNote("change", kind === "timeout" ? "Waktu habis, kembalian dilewati." : "Kembalian dilewati.");
        }
        state.change = null; state.phase = "between"; state.spawnIn = spawnInterval(); render();
    }

    function spawnCustomer() {
        const mains = [];
        while (mains.length < randInt(1, 2)) { const m = pick(MAIN_IDS); if (!mains.includes(m)) mains.push(m); }
        const extras = EXTRA_IDS.filter(() => Math.random() < 0.3);
        const big = state.nextBig; state.nextBig = false;
        state.customer = { name: pick(NAMES), items: ["nasi", ...mains, ...extras], bungkus: Math.random() < 0.35, patience: 100, big };
        state.plate = []; state.phase = "prep";
        setNote("arrive", state.customer.name + " datang" + (big ? " (BORONGAN!)" : "") + ". Isi piring sesuai pesanan!");
        render();
    }
    function angryLeave() {
        state.plate.forEach((id) => { state.stock[id] = (state.stock[id] || 0) + 1; });
        state.plate = []; state.rep = clamp(state.rep - 3, 0, 100);
        addReview(state.customer ? state.customer.name : "Pelanggan", false);
        setNote("angry", (state.customer ? state.customer.name : "Pelanggan") + " pergi kelaparan. Reputasi -3.");
        state.customer = null; state.phase = "between"; state.spawnIn = spawnInterval(); render();
    }
    function maybeKasbon(total, name) {
        if (state.changeGame === false || state.phoneOpen) return false;
        if (total > 30000 || Math.random() > 0.08) return false;
        state.hutang.push({ n: name, amt: total, d: state.day, late: false });
        setNote("kasbonAsk", name + " minta kasbon " + fmt(total) + ". Dicatat di Buku Hutang.");
        return true;
    }

    function completeSale(total, name, qualityGood) {
        state.stats.served++; state.served++; state.dayServed++;
        state.rep = clamp(state.rep + (qualityGood ? 2 : 1), 0, 100);
        state.energy = clamp(state.energy - 0.5, 0, 100);
        addReview(name, qualityGood);
        if (maybeKasbon(total, name)) {
            state.customer = null; state.phase = "between"; state.spawnIn = spawnInterval();
            return;
        }
        gainMoney(total, "Penjualan " + name);
        if (!cheat.noChange && state.changeGame) startChange(total, name);
        else { state.phase = "between"; state.spawnIn = spawnInterval(); }
        state.customer = null;
        if (state.phase !== "change") { /* keep */ }
    }

    function endDay(early) {
        if (!state || state.over) return;
        if (state.frying) state.frying = null;
        if (state.customer) { state.plate.forEach((id) => { state.stock[id] = (state.stock[id] || 0) + 1; }); state.plate = []; state.customer = null; }
        if (state.change) { state.change = null; }
        // salary
        const sal = state.employees.length * 25000;
        if (sal > 0) { const pay = Math.min(state.money, sal); state.money -= pay; pushKas("Gaji karyawan", -pay); if (pay < sal) state.rep = clamp(state.rep - 5, 0, 100); }
        // kasbon auto-pay
        for (let i = state.hutang.length - 1; i >= 0; i--) {
            const k = state.hutang[i];
            if (k.d < state.day && !k.late) {
                if (seed(state.day * 31 + i * 7) < 0.9) {
                    const pay = Math.round((k.amt * 1.1) / 50) * 50;
                    gainMoney(pay, "Kasbon lunas: " + k.n); state.stats.kasbonPaid++; state.hutang.splice(i, 1);
                } else { k.late = true; }
            }
        }
        if (state.loan.amt > 0 && state.day > state.loan.due) { state.rep = clamp(state.rep - 3, 0, 100); }
        state.phase = "dayend"; state.over = true; state.early = Boolean(early);
        saveBest(); state.best = Math.max(state.best, state.dayEarned);
        saveState(); render();
    }

    function nextDay() {
        if (!state || !state.over) return;
        const prev = state.day;
        const next = prev + 1;
        applyLevelToState(state, next, { fresh: false });
        // Lebaran THR
        const di = dayInfo();
        if (isLebaran() && state.thrYear < di.year) {
            state.thrYear = di.year;
            const thr = 100000 * state.level;
            gainMoney(thr, "THR Idul Fitri"); state.stats.thrGot++;
        }
        state.jobDay = {}; state.quizDay = state.quizDay === next - 1 ? state.quizDay : 0; state.gameDay = {};
        genWishes();
        const def = getLevelDef(next);
        const tag = next > 100 ? " [ENDLESS]" : (next === 100 ? " [FINAL]" : "");
        setNote("newday", "Hari " + next + tag + ": " + (def.name || "") + " (" + WEEKDAYS[dayInfo().wd] + "). Target " + fmt(dailyTarget(next)) + " · Cuaca: " + state.weather + ".");
        saveState(); render();
    }

    /* ---------------- applyAction ---------------- */
    function applyAction(a) {
        if (!state || !a || typeof a !== "object") return;
        if (a.type === "restart") { newGame(); return; }
        if (state.over && a.type !== "nextDay" && a.type !== "endRun") return;
        if (paused && !["resume", "phone-close", "phone", "village", "speed"].includes(a.type)) return;

        switch (a.type) {
            case "pick": {
                if (state.phase !== "prep" || !state.customer) return;
                const id = a.id; const m = MENU_MAP[id];
                if (!m || (state.stock[id] || 0) <= 0 || state.plate.length >= TRAY_MAX) return;
                state.stock[id]--; state.plate.push(id); render(); return;
            }
            case "undo": {
                if (state.phase !== "prep" || !state.plate.length) return;
                const id = state.plate.pop(); state.stock[id] = (state.stock[id] || 0) + 1; render(); return;
            }
            case "clear": case "returnPlate": {
                if (!state.plate.length) return;
                state.plate.forEach((id) => { state.stock[id] = (state.stock[id] || 0) + 1; }); state.plate = []; render(); return;
            }
            case "cook": {
                if (state.phase !== "prep" || !state.customer || !state.plate.length) return;
                state.phase = "cook"; markerT = 0; markerDir = 1; render(); return;
            }
            case "stop": {
                if (state.phase !== "cook") return;
                const pos = cheat.perfect ? 0.5 : clamp(Number(a.pos) || 0, 0, 1);
                const c = state.customer; if (!c) { state.phase = "prep"; render(); return; }
                const res = dishQuality(c.items, state.plate, pos);
                const base = state.plate.reduce((s, id) => s + menuSellPrice(id), 0);
                const exact = sameOrder(state.plate, c.items);
                let tip = c.patience > 65 && res.quality >= 60 ? Math.round(base * 0.1) : 0;
                let total = Math.round((base * (0.4 + res.quality / 100 * 0.6) + tip + (exact ? 500 : 0)) / 500) * 500;
                if (c.big) total = Math.round(total * 1.5);
                setNote("result", c.name + ": +" + fmt(total) + " (bahan " + res.ing + " / timing " + res.timing + ")" + (exact ? " · tepat!" : ""), { total, quality: res.quality, name: c.name });
                state.plate = [];
                completeSale(total, c.name, res.quality >= 60);
                render(); return;
            }
            case "cookTray": {
                const m = MENU_MAP[a.id]; if (!m || state.frying) return;
                if ((state.ing[m.ing] || 0) <= 0) { setNote("warn", "Bahan " + INGREDIENTS[m.ing].name + " habis — beli dulu."); render(); return; }
                if (m.fry) {
                    if ((state.ing.minyak || 0) <= 0) { setNote("warn", "Minyak habis!"); render(); return; }
                    state.ing[m.ing]--; state.ing.minyak--;
                    state.frying = { id: m.id, t: 0 }; state.phase = "fry";
                    setNote("fryStart", "Wajan panas — angkat " + m.name + " di zona hijau!");
                } else {
                    state.ing[m.ing]--;
                    state.stock[m.id] = Math.min(stockCap(m.id), (state.stock[m.id] || 0) + m.out);
                    state.stats.restocked += m.out;
                    setNote("restock", m.name + " +" + m.out + " porsi.");
                }
                render(); return;
            }
            case "fryStop": {
                if (!state.frying) return;
                const t = state.frying.t; const m = MENU_MAP[state.frying.id];
                state.frying = null; state.phase = state.customer ? "prep" : "between";
                if (!a.auto && t >= 65 && t <= 90) {
                    const bonus = t >= 72 && t <= 85 ? 1 : 0;
                    state.stock[m.id] = Math.min(stockCap(m.id), (state.stock[m.id] || 0) + m.out + bonus);
                    state.stats.restocked += m.out + bonus;
                    setNote("fryGood", "✅ " + m.name + " matang!" + (bonus ? " Sempurna +1!" : ""));
                } else {
                    setNote("fryBad", "😖 " + m.name + (a.auto ? " gosong!" : t < 65 ? " masih mentah!" : " gosong!") + " Bahan terbuang.");
                }
                render(); return;
            }
            case "buyIng": {
                const id = a.id; if (!INGREDIENTS[id]) return;
                const cost = ingPrice(id) * 2;
                if (!spendMoney(cost, "Beli " + INGREDIENTS[id].name)) { render(); return; }
                state.ing[id] = Math.min(ingCap, (state.ing[id] || 0) + 2);
                state.stats.restocked += 2;
                setNote("buy", "Beli " + INGREDIENTS[id].name + " +2 (" + fmt(cost) + ").");
                render(); return;
            }
            case "wrap": {
                if (state.phase !== "prep" || !state.plate.length || !state.plate.includes("nasi")) { setNote("warn", "Nasi bungkus harus pakai nasi."); render(); return; }
                const value = state.plate.reduce((s, id) => s + menuSellPrice(id), 0) + 500;
                const sig = state.plate.slice().sort().join("+");
                if (state.customer && state.customer.bungkus && sameOrder(state.plate, state.customer.items)) {
                    completeSale(value, state.customer.name, true);
                    setNote("wrapSale", "🥡 Terjual bungkus: +" + fmt(value));
                    state.plate = []; state.customer = null;
                    if (state.phase !== "change") { state.phase = "between"; state.spawnIn = spawnInterval(); }
                } else {
                    const found = state.packs.find((p) => p.sig === sig);
                    if (found) { found.count++; found.value = Math.max(found.value, value); }
                    else state.packs.push({ sig, items: state.plate.slice(), count: 1, value });
                    state.plate = []; setNote("wrap", "🥡 Nasi bungkus disimpan (" + fmt(value) + ").");
                }
                render(); return;
            }
            case "sellPack": {
                const i = Number(a.index); const p = state.packs[i]; if (!p) return;
                const value = Math.round(p.value * 0.8 / 500) * 500;
                gainMoney(value, "Jual nasi bungkus"); p.count--; if (p.count <= 0) state.packs.splice(i, 1);
                setNote("packSale", "Jual nasi bungkus: +" + fmt(value)); render(); return;
            }
            case "denom": { if (!state.change) return; const d = Number(a.value); if (!DENOMS.includes(d) || state.change.given + d > state.change.due) return; state.change.given += d; render(); return; }
            case "resetChange": { if (state.change) { state.change.given = 0; render(); } return; }
            case "giveChange": { if (state.change) resolveChange("give"); return; }
            case "skipChange": { if (state.change) resolveChange("skip"); return; }
            case "closeDay": { endDay(true); return; }
            case "nextDay": { nextDay(); return; }
            case "endRun": { saveState(); onExit(); return; }
            case "fill": {
                if (state.phase !== "prep" || !state.customer) return;
                state.plate = [];
                state.customer.items.forEach((id) => { if ((state.stock[id] || 0) > 0 && state.plate.length < TRAY_MAX) { state.stock[id]--; state.plate.push(id); } });
                setNote("fill", "Piring diisi otomatis (cheat)."); render(); return;
            }
            case "points": { gainMoney(100000, "Cheat uang"); setNote("cheat", "Cheat: +Rp100.000"); render(); return; }
            case "restock": {
                MENU.forEach((m) => { state.stock[m.id] = Math.max(state.stock[m.id] || 0, m.out); });
                ING_IDS.forEach((id) => { state.ing[id] = Math.max(state.ing[id] || 0, 5); });
                setNote("cheatRestock", "Etalase & bahan diisi penuh (cheat)."); render(); return;
            }
            case "speed": { state.speed = state.speed === 1 ? 2 : state.speed === 2 ? 4 : 1; render(); saveState(); return; }
            case "promo": {
                if (state.promoCd > 0 || state.promoT > 0) { setNote("warn", "Promo masih aktif/cooldown."); render(); return; }
                if (!spendMoney(20000, "Promosi warung")) { render(); return; }
                state.promoT = 45; state.promoCd = 120; state.stats.promos++;
                setNote("promo", "📣 Promosi aktif 45 detik! Pelanggan membludak."); render(); return;
            }
            case "phone": { state.phoneOpen = !state.phoneOpen; if (state.phoneOpen) { state.phoneApp = "home"; state.view = "warung"; } syncPause(); render(); return; }
            case "phone-close": { state.phoneOpen = false; syncPause(); render(); return; }
            case "phone-app": { state.phoneApp = a.app || "home"; render(); return; }
            case "village": { state.view = state.view === "desa" ? "warung" : "desa"; if (state.view === "desa") state.phoneOpen = false; syncPause(); render(); return; }
            case "buy-upg": {
                const u = UPGRADES.find((x) => x.id === a.id); if (!u || state.upgrades[u.id]) return;
                if (state.level < u.lv) { setNote("warn", "Butuh level " + u.lv); render(); return; }
                if (!spendMoney(upgCost(u), "Upgrade " + u.name)) { render(); return; }
                state.upgrades[u.id] = 1; setNote("upg", u.icon + " " + u.name + " terpasang!"); render(); saveState(); return;
            }
            case "hire": {
                const n = state.employees.length; if (n >= 10) { setNote("warn", "Maks 10 karyawan."); render(); return; }
                const cost = 250000 + 60000 * n;
                if (!spendMoney(cost, "Rekrut " + EMP_NAMES[n])) { render(); return; }
                state.employees.push(EMP_NAMES[n]); setNote("hire", "🧑‍💼 " + EMP_NAMES[n] + " bergabung!"); render(); saveState(); return;
            }
            case "fire": { const i = Number(a.index); if (state.employees[i]) { const n = state.employees.splice(i, 1)[0]; setNote("warn", "👋 " + n + " berhenti."); render(); saveState(); } return; }
            case "levelup": { doLevelUp(); return; }
            case "markup": { state.markup = clamp(Number(a.value), 80, 130); render(); saveState(); return; }
            case "borrow": {
                if (state.loan.amt > 0) { setNote("warn", "Lunasi pinjaman dulu!"); render(); return; }
                state.loan = { amt: 550000, due: state.day + 7 }; gainMoney(500000, "Pinjaman bank desa");
                setNote("loan", "🏦 Rp500.000 cair! Kembalikan 550rb dalam 7 hari."); render(); saveState(); return;
            }
            case "repay": {
                if (state.loan.amt <= 0) return;
                if (!spendMoney(state.loan.amt, "Lunasi pinjaman")) { render(); return; }
                state.loan = { amt: 0, due: 0 }; state.stats.loansPaid++; setNote("loan", "🏦 Pinjaman lunas!"); render(); saveState(); return;
            }
            case "tagih": {
                const i = Number(a.index); const k = state.hutang[i]; if (!k) return;
                if (Math.random() < 0.5) { const pay = Math.round((k.amt * 1.1) / 50) * 50; gainMoney(pay, "Tagih kasbon: " + k.n); state.stats.kasbonPaid++; state.hutang.splice(i, 1); setNote("kasbon", "💰 Ditagih! " + fmt(pay)); }
                else setNote("warn", "🙏 " + k.n + " belum bisa bayar.");
                render(); saveState(); return;
            }
            case "ikhlas": { const i = Number(a.index); if (state.hutang[i]) { state.hutang.splice(i, 1); state.rep = clamp(state.rep + 2, 0, 100); setNote("kasbon", "🤲 Diikhlaskan. +2 reputasi."); render(); saveState(); } return; }
            case "pasar-buy": {
                const k = Number(a.k); const pid = a.pid; const m = MENU_MAP[pid]; if (!m) return;
                if (state.pasarBought[k] === state.day) return;
                const price = Math.round((ingPrice(m.ing) * 2 * 0.5) / 50) * 50; // half of 2x ingredient bundle approximation
                const cost = Math.max(1000, price);
                if (!spendMoney(cost, "Pasar kaget: " + m.name)) { render(); return; }
                const cap = stockCap(pid); const add = Math.min(5, cap - (state.stock[pid] || 0));
                state.stock[pid] = (state.stock[pid] || 0) + Math.max(1, add);
                state.pasarBought[k] = state.day; state.stats.restocked += Math.max(1, add);
                setNote("buy", "🛒 Pasar kaget: " + m.name + " +" + Math.max(1, add)); render(); saveState(); return;
            }
            case "toggle-setting": { if (a.key === "muted") state.muted = !state.muted; if (a.key === "changeGame") state.changeGame = !state.changeGame; render(); saveState(); return; }
            case "reset-save": { try { localStorage.removeItem(SAVE_KEY); } catch (_) {} newGame(); setNote("warn", "Save direset."); return; }
            case "talk-v": { talkToVillager(a.id); return; }
            case "gift-v": { const v = VILLAGERS.find(x => x.id === a.id); if (!v) return; const cand = [v.fav, ...MENU.map(m=>m.id)].find(id => (state.stock[id]||0) > 0); if (!cand) { setNote("warn", "Tidak ada stok menu untuk dihadiahkan."); render(); return; } giftToVillager(a.id, cand); return; }
            case "story-v": { showStory(a.id); return; }
            case "gift-wish": { giftToVillager(a.v, a.id); return; }
            case "fish-cast": { castLine(); return; }
            case "fish-hook": { hookFish(); return; }
            case "fish-sell": { sellFishAll(); return; }
            case "fish-rod": { buyRod(); return; }
            case "job-start": { startJob(a.id); return; }
            case "job-tap": { tapJob(); return; }
            case "quiz-a": { answerQuiz(Number(a.index)); return; }
            case "fest-start": { startFestival(a.id); return; }
            case "fest-tap": { tapFest(); return; }
            case "festquiz-a": { answerFestQuiz(Number(a.index)); return; }
            case "mini-close": { closeMini(); return; }
            case "sleep": { endDay(false); return; }
            case "sleep-now": {
                closeMini();
                endDay(false);
                setTimeout(() => { if (state && state.over) nextDay(); }, 60);
                return;
            }
            case "rest-home": {
                if (state.energy >= 100) { setNote("warn", "Energi sudah penuh."); render(); return; }
                state.energy = clamp(state.energy + 15, 0, 100);
                state.time = Math.min(CLOSE_AT - 1, state.time + 30);
                setNote("warn", "☕ Istirahat sebentar. +15 energi, waktu +30 menit."); render(); saveState(); return;
            }
            case "pray": {
                if (state.prayedDay === state.day) { setNote("warn", "Kamu sudah berdoa hari ini."); render(); return; }
                state.prayedDay = state.day;
                const di = dayInfo();
                const jumatBonus = di.wd === 4 && state.time >= 11 * 60 && state.time <= 13 * 60;
                const repGain = jumatBonus ? 5 : 2;
                const enGain = jumatBonus ? 20 : 10;
                state.rep = clamp(state.rep + repGain, 0, 100);
                state.energy = clamp(state.energy + enGain, 0, 100);
                setNote("warn", jumatBonus ? "🕌 Sholat Jumat khusyuk! +" + repGain + " rep, +" + enGain + " energi." : "🕌 Doa & tenang. +" + repGain + " rep, +" + enGain + " energi.");
                render(); saveState(); return;
            }
            case "sedekah": {
                if (state.sedekahDay === state.day) { setNote("warn", "Sedekah hari ini sudah tercatat. Besok lagi ya."); render(); return; }
                if (!spendMoney(5000, "Sedekah masjid")) { render(); return; }
                state.sedekahDay = state.day;
                state.rep = clamp(state.rep + 3, 0, 100);
                setNote("warn", "🤲 Sedekah Rp5.000 diterima. +3 reputasi.");
                render(); saveState(); return;
            }
        }
    }

    /* ---------------- simulation ---------------- */
    function triggerEvent(type) {
        if (type === "blackout") { state.blackoutT = Math.max(state.blackoutT, 45); setNote("warn", "? Mati listrik! Pelanggan berkurang 45 detik."); }
        else if (type === "big") { state.nextBig = true; setNote("warn", "?? Ada pelanggan BORONGAN!"); }
        else if (type === "thief") {
            if (state.upgrades.cctv) { setNote("warn", "?? CCTV mengusir maling!"); }
            else {
                const stocked = MENU.filter((m) => (state.stock[m.id] || 0) > 0);
                if (stocked.length) { const m = pick(stocked); const k = Math.min(state.stock[m.id], randInt(1, 3)); state.stock[m.id] -= k; state.rep = clamp(state.rep - 1, 0, 100); setNote("warn", "??? Maling! " + m.name + " -" + k + ". Pasang CCTV."); }
            }
        }
        else if (type === "rain" || type === "shower") { state.showerT = Math.max(state.showerT, 90); setNote("warn", "??? Hujan sebentar? pelanggan lebih sabar."); }
    }

    function runScriptedEvents() {
        const def = activeLevelDef();
        if (!def || !Array.isArray(def.events)) return;
        if (!state._evDone) state._evDone = {};
        def.events.forEach((ev, idx) => {
            const k = String(idx) + "@" + ev.atMin + ":" + ev.type;
            if (state._evDone[k]) return;
            if (state.time >= ev.atMin) { state._evDone[k] = true; triggerEvent(ev.type); }
        });
    }

    function eventsHourly(h) {
        if (state.over) return;
        if (h >= 6 && h < 22) {
            if (Math.random() < 0.04 && state.blackoutT <= 0) triggerEvent("blackout");
            if (!state.upgrades.cctv && Math.random() < 0.03) triggerEvent("thief");
            if (Math.random() < 0.035) triggerEvent("big");
            if (state.weather !== "Hujan" && state.showerT <= 0 && Math.random() < 0.06) triggerEvent("shower");
        }
        const low = MENU.some((m) => (state.stock[m.id] || 0) <= 1);
        if (low && Math.random() < 0.5) setNote("warn", "?? Stok menipis! Restok bahan/masak menu.");
    }

    function step(dt) {
        if (state.change) { state.change.left -= dt; if (state.change.left <= 0) resolveChange("timeout"); return; }
        state.time += dt * TIME_RATE * state.speed;
        const h = Math.floor(state.time / 60);
        if (h !== lastHour) { lastHour = h; eventsHourly(h); }
        runScriptedEvents();
        const def = activeLevelDef();
        const closeAt = (def && def.time && def.time.close) ? def.time.close : CLOSE_AT;
        if (state.time >= closeAt) { endDay(false); return; }

        if (state.frying) { state.frying.t += dt * 42 * state.speed; if (state.frying.t >= 100) applyAction({ type: "fryStop", auto: true }); }
        else if (state.phase === "cook") {
            markerT += markerDir * (0.55 + Math.min(6, state.day) * 0.01) * dt * state.speed;
            if (markerT >= 1) { markerT = 1; markerDir = -1; } else if (markerT <= 0) { markerT = 0; markerDir = 1; }
        }

        if (state.customer) {
            if (!cheat.patient) { state.customer.patience -= dt * state.speed * (100 / 32) / patienceMult(); if (state.customer.patience <= 0) angryLeave(); }
        } else if (state.phase === "between") {
            const def2 = activeLevelDef();
            const openAt = (def2 && def2.time && def2.time.open) ? def2.time.open : OPEN_AT;
            const closeAt2 = (def2 && def2.time && def2.time.close) ? def2.time.close : CLOSE_AT;
            if (state.time >= openAt && state.time < closeAt2 - 30) {
                state.spawnIn -= dt * state.speed;
                if (state.spawnIn <= 0) spawnCustomer();
            }
        }

        // employees auto-serve
        if (state.employees.length && state.customer && state.phase === "prep" && !state.frying) {
            empT += dt * state.speed;
            const iv = clamp(10 - 0.7 * state.employees.length, 4, 10);
            if (empT >= iv) {
                empT = 0;
                const c = state.customer;
                const plateOk = sameOrder(state.plate, c.items);
                const canBuild = state.plate.length === 0 && c.items.every((id) => (state.stock[id] || 0) > 0) && c.items.length <= TRAY_MAX;
                if (plateOk || canBuild) {
                    if (!plateOk) c.items.forEach((id) => { state.stock[id]--; state.plate.push(id); });
                    const base = state.plate.reduce((s, id) => s + menuSellPrice(id), 0);
                    const total = Math.round((base * 0.85 + (c.patience > 65 ? base * 0.05 : 0) + (c.big ? base * 0.5 : 0)) / 500) * 500;
                    state.plate = []; state.customer = null;
                    state.stats.served++; state.served++; state.dayServed++; state.rep = clamp(state.rep + 1, 0, 100);
                    gainMoney(total, "Penjualan (karyawan)"); setNote("emp", "🧑‍💼 Karyawan melayani: +" + fmt(total));
                    state.phase = "between"; state.spawnIn = spawnInterval();
                }
            }
        } else { empT = 0; }

        state.promoT = Math.max(0, state.promoT - dt * state.speed);
        state.promoCd = Math.max(0, state.promoCd - dt * state.speed);
        state.blackoutT = Math.max(0, state.blackoutT - dt * state.speed);
        state.showerT = Math.max(0, state.showerT - dt * state.speed);

        // minigame ticks
        if (state.mini) {
            const m = state.mini;
            const before = m.phase + '|' + Math.ceil(m.left||0) + '|' + (m.taps||0) + '|' + (m.msg||'');
            if (m.type === 'fish' && m.phase === 'wait') { m.biteT -= dt * state.speed; if (m.biteT <= 0) { m.phase = 'bite'; m.hookT = 1.2; m.msg = 'GIGITAN! Tarik sekarang!'; } }
            else if (m.type === 'fish' && m.phase === 'bite') { m.hookT -= dt * state.speed; if (m.hookT <= 0) { m.phase = 'idle'; m.msg = 'Ikan lepas...'; } }
            if ((m.type === 'job' || m.type === 'fest') && !m.done) { m.left -= dt * state.speed; if (m.left <= 0) { m.left = 0; if (m.type === 'job') finishJob(m.taps >= m.goal); else finishFest(m.taps >= m.goal); } }
            const after = m.phase + '|' + Math.ceil(m.left||0) + '|' + (m.taps||0) + '|' + (m.msg||'');
            if (before !== after && state.mini) render();
        }
        achT += dt; if (achT > 2.5) { achT = 0; checkAchievements(); }
        saveT += dt; if (saveT > 8) { saveT = 0; saveState(); }
    }

    /* ---------------- render helpers ---------------- */
    function statusText() {
        if (state.over) return "Selesai";
        if (state.change) return "Kembalian";
        if (state.frying) return "Menggoreng";
        if (state.phase === "cook") return "Stop marker!";
        return state.customer ? "Melayani" : "Menunggu";
    }
    function noteText() {
        const L = state.last || {}; const n = (v) => fmt(v || 0);
        switch (L.kind) {
            case "arrive": return L.text;
            case "result": return L.text;
            case "change": return L.text;
            case "angry": return L.text;
            case "buy": return L.text;
            case "restock": return L.text;
            case "fryStart": return L.text;
            case "fryGood": return L.text;
            case "fryBad": return L.text;
            case "wrap": return L.text;
            case "wrapSale": return L.text;
            case "packSale": return L.text;
            case "cheat": return L.text;
            case "cheatRestock": return L.text;
            case "fill": return L.text;
            case "warn": return L.text;
            case "promo": return L.text;
            case "upg": return L.text;
            case "hire": return L.text;
            case "levelup": return L.text;
            case "kasbonAsk": return L.text;
            case "kasbon": return L.text;
            case "loan": return L.text;
            case "ach": return L.text;
            case "qris": return L.text;
            case "emp": return L.text;
            case "newday": return L.text;
            default: return L.text || "";
        }
    }

    function renderPhone() {
        if (!phoneRoot) return;
        if (!state.phoneOpen) return;
        const appId = state.phoneApp || "home";
        const di = dayInfo();
        const apps = [
            ["home", "🏠", "Home"], ["belanja", "🛒", "Belanja"], ["harga", "🏷️", "Harga"], ["upgrade", "🏗️", "Upgrade"],
            ["dompet", "👛", "Dompet"], ["kas", "📊", "Buku Kas"], ["misi", "🎯", "Misi"], ["hutang", "📒", "Hutang"],
            ["kontak", "👥", "Kontak"], ["wishlist", "💖", "Wishlist"], ["ulasan", "⭐", "Ulasan"], ["kalender", "📅", "Kalender"],
            ["prestasi", "🏆", "Prestasi"], ["peringkat", "📈", "Peringkat"], ["panduan", "📖", "Panduan"],
        ];
        const nav = apps.map(([id, ic, nm]) => `<button class="ss-ph-app${appId === id ? " on" : ""}" data-act="phone-app" data-app="${id}"><span>${ic}</span><b>${nm}</b></button>`).join("");
        let body = "";
        if (appId === "home") {
            body = `<div class="ss-ph-home"><div class="ss-ph-hero"><b>${fmt(state.money)}</b><span>Level ${state.level} · ${stars()}★ · ${WEEKDAYS[di.wd]}, Tgl ${di.dom}</span></div>
            <div class="ss-ph-grid">${apps.filter(([id]) => id !== "home").map(([id, ic, nm]) => `<button class="ss-ph-tile" data-act="phone-app" data-app="${id}"><i>${ic}</i><span>${nm}</span></button>`).join("")}</div></div>`;
        } else if (appId === "belanja") {
            const capNote = "Kap menu ~" + stockCap("nasi") + " · bahan max " + ingCap;
            body = `<div class="ss-ph-sec"><h4>🛒 Belanja Bahan <small>${capNote}${dayInfo().wd === 6 ? " · PASAR MINGGU -10%" : ""}</small></h4>
            <div class="ss-ph-list">${ING_IDS.map((id) => { const g = INGREDIENTS[id]; const cost = ingPrice(id) * 2; return `<div class="ss-ph-row"><span>${g.emoji} ${esc(g.name)} <small>stok ${state.ing[id] || 0}</small></span><button class="ss-ph-btn" data-act="buyIng" data-id="${id}" ${state.money < cost ? "disabled" : ""}>+2 ${fmt(cost)}</button></div>`; }).join("")}</div>
            <div class="ss-ph-note">Harga berubah tiap minggu. Hari Minggu diskon 10%.</div></div>`;
        } else if (appId === "harga") {
            body = `<div class="ss-ph-sec"><h4>🏷️ Markup Harga Jual <small>${state.markup}%</small></h4>
            <p class="ss-ph-note">Markup mempengaruhi harga jual, tip, dan kesabaran pelanggan.</p>
            <div class="ss-ph-markup">${[80,90,100,110,120,130].map((v) => `<button class="ss-ph-btn${state.markup === v ? " on" : ""}" data-act="markup" data-value="${v}">${v}%</button>`).join("")}</div>
            <div class="ss-ph-list">${MENU.map((m) => `<div class="ss-ph-row"><span>${m.emoji} ${esc(m.name)}</span><b>${fmt(menuSellPrice(m.id))}</b></div>`).join("")}</div></div>`;
        } else if (appId === "upgrade") {
            body = `<div class="ss-ph-sec"><h4>🏗️ Upgrade Warung</h4><div class="ss-ph-list">${UPGRADES.map((u) => { const own = !!state.upgrades[u.id]; const can = !own && state.level >= u.lv && state.money >= upgCost(u); return `<div class="ss-ph-row"><span>${u.icon} ${esc(u.name)} <small>${esc(u.desc)}</small></span>${own ? '<b class="ok">✓</b>' : `<button class="ss-ph-btn${can ? " on" : ""}" data-act="buy-upg" data-id="${u.id}" ${state.level < u.lv ? "disabled" : ""}>${state.level < u.lv ? "Lv" + u.lv : fmtN(upgCost(u))}</button>`}</div>`; }).join("")}</div>
            <h4>🧑‍💼 Karyawan (${state.employees.length}/10)</h4>
            <div class="ss-ph-list">${state.employees.map((n, i) => `<div class="ss-ph-row"><span>🧑‍💼 ${esc(n)}</span><button class="ss-ph-btn bad" data-act="fire" data-index="${i}">Pecat</button></div>`).join("") || '<div class="ss-ph-note">Belum ada karyawan. Gaji 25rb/hari, auto-serve & bantu omzet.</div>'}</div>
            ${state.employees.length < 10 ? `<button class="ss-ph-btn on wide" data-act="hire">Rekrut ${EMP_NAMES[state.employees.length]} - ${fmt(250000 + 60000 * state.employees.length)}</button>` : ""}</div>`;
        } else if (appId === "dompet") {
            const profit = state.dayEarned - state.daySpent;
            body = `<div class="ss-ph-sec"><h4>👛 Dompet</h4>
            <div class="ss-ph-stats"><div><u>Saldo</u><b>${fmt(state.money)}</b></div><div><u>Masuk</u><b>+${fmt(state.dayEarned)}</b></div><div><u>Keluar</u><b>-${fmt(state.daySpent)}</b></div><div><u>Laba</u><b>${fmt(profit)}</b></div></div>
            <h4>🥡 Nasi Bungkus</h4><div class="ss-ph-list">${state.packs.length ? state.packs.map((p, i) => `<div class="ss-ph-row"><span>🥡 ${esc(p.sig.replace(/\+/g, " + "))} x${p.count}</span><button class="ss-ph-btn on" data-act="sellPack" data-index="${i}">Jual ${fmt(Math.round(p.value * 0.8 / 500) * 500)}</button></div>`).join("") : '<div class="ss-ph-note">Belum ada bungkus. Buat di warteg: susun piring + BUNGKUS.</div>'}</div></div>`;
        } else if (appId === "kas") {
            body = `<div class="ss-ph-sec"><h4>📊 Buku Kas</h4><div class="ss-ph-list">${state.kas.length ? state.kas.slice(0, 30).map((k) => `<div class="ss-ph-row"><span><small>H${k.d} ${k.t}</small> ${esc(k.l)}</span><b class="${k.a >= 0 ? "ok" : "bad"}">${k.a >= 0 ? "+" : "-"}${fmtN(Math.abs(k.a))}</b></div>`).join("") : '<div class="ss-ph-note">Belum ada transaksi.</div>'}</div></div>`;
        } else if (appId === "misi") {
            const ms = levelMissions(); const ready = levelReady();
            body = `<div class="ss-ph-sec"><h4>🎯 Misi Level ${state.level}${state.level >= 10 ? " (MAX)" : ""}</h4>
            ${ready ? '<button class="ss-ph-btn on wide" data-act="levelup">Naik Level!</button>' : ""}
            <div class="ss-ph-list">${ms.map((m) => { const ok = m.cur >= m.tgt; const pct = clamp((m.cur / m.tgt) * 100, 0, 100); return `<div class="ss-ph-row col"><span>${m.icon} ${esc(m.label)} <small>${fmtN(Math.min(m.cur, m.tgt))}/${fmtN(m.tgt)}</small></span><div class="ss-ph-bar"><i style="width:${pct}%"></i></div></div>`; }).join("")}</div></div>`;
        } else if (appId === "hutang") {
            const tot = state.hutang.reduce((s, k) => s + k.amt, 0);
            body = `<div class="ss-ph-sec"><h4>📒 Kasbon Warga <small>piutang ${fmt(tot)}</small></h4>
            <div class="ss-ph-list">${state.hutang.length ? state.hutang.map((k, i) => `<div class="ss-ph-row"><span>🙏 ${esc(k.n)} <small>H${k.d} ${k.late ? "· telat" : "· janji bayar"}</small></span><b>${fmt(k.amt)}</b>${k.late ? `<button class="ss-ph-btn" data-act="tagih" data-index="${i}">Tagih</button><button class="ss-ph-btn on" data-act="ikhlas" data-index="${i}">Ikhlas</button>` : ""}</div>`).join("") : '<div class="ss-ph-note">Tidak ada kasbon.</div>'}</div>
            <h4>🏦 Pinjaman Bank Desa</h4>${state.loan.amt > 0 ? `<div class="ss-ph-note">Sisa ${fmt(state.loan.amt)} · jatuh tempo H${state.loan.due}${state.day > state.loan.due ? ' · <b class="bad">TELAT!</b>' : ""}</div><button class="ss-ph-btn on wide" data-act="repay">Lunasi ${fmt(state.loan.amt)}</button>` : `<div class="ss-ph-note">Pinjam 500rb, kembali 550rb dalam 7 hari.</div><button class="ss-ph-btn wide" data-act="borrow">Pinjam Rp500.000</button>`}</div>`;
        } else if (appId === "kontak") {
            body = `<div class="ss-ph-sec"><h4>👥 Kontak Warga</h4><div class="ss-ph-list">${VILLAGERS.map((v) => { const a = state.affinity[v.id] || 0; const stn = (state.stories[v.id] || 0); const wish = state.wishes.find((w) => w.v === v.id); return `<div class="ss-ph-row col"><span>${v.icon} <b>${esc(v.name)}</b> <small>❤️${a} · cerita ${stn}/${(STORIES[v.id]||[]).length}</small></span><small>Fav: ${MENU_MAP[v.fav] ? MENU_MAP[v.fav].emoji + " " + MENU_MAP[v.fav].name : v.fav}${wish ? " · 💖 ingin " + (MENU_MAP[wish.id]?MENU_MAP[wish.id].name:wish.id) : ""}</small><div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px"><button class="ss-ph-btn" data-act="talk-v" data-id="${v.id}">Ngobrol</button><button class="ss-ph-btn" data-act="gift-v" data-id="${v.id}">Hadiah</button>${(STORIES[v.id]||[])[stn] && a >= (STORIES[v.id]||[])[stn].req ? `<button class="ss-ph-btn on" data-act="story-v" data-id="${v.id}">Cerita!</button>` : ""}</div></div>`; }).join("")}</div></div>`;
        } else if (appId === "wishlist") {
            body = `<div class="ss-ph-sec"><h4>💖 Wishlist Warga</h4><div class="ss-ph-note">Hadiahkan menu favorit warga (punya stok) untuk +rep & +affinity. Wishlist reset harian.</div><div class="ss-ph-list">${state.wishes.length ? state.wishes.map((w) => { const v = VILLAGERS.find(x=>x.id===w.v); const m = MENU_MAP[w.id]; const has = m && (state.stock[m.id]||0) > 0; return `<div class="ss-ph-row"><span>${v?v.icon:"👤"} ${v?esc(v.name):w.v} ingin ${m?m.emoji+" "+esc(m.name):w.id}</span>${has ? `<button class="ss-ph-btn on" data-act="gift-wish" data-v="${w.v}" data-id="${w.id}">Hadiahkan</button>` : '<small>stok habis</small>'}</div>`; }).join("") : '<div class="ss-ph-note">Belum ada wishlist hari ini.</div>'}</div></div>`;
        } else if (appId === "ulasan") {
            const avg = state.reviews.length ? (state.reviews.reduce((s, r) => s + r.s, 0) / state.reviews.length).toFixed(1) : "-";
            body = `<div class="ss-ph-sec"><h4>⭐ Ulasan <small>${avg}★ · ${state.reviews.length} ulasan</small></h4><div class="ss-ph-list">${state.reviews.length ? state.reviews.map((r) => `<div class="ss-ph-row col"><span><b>${esc(r.n)}</b> ${"★".repeat(r.s)}${"☆".repeat(5 - r.s)} <small>H${r.d}</small></span><small>${esc(r.t)}</small></div>`).join("") : '<div class="ss-ph-note">Belum ada ulasan.</div>'}</div></div>`;
        } else if (appId === "kalender") {
            const seas = seasonOf();
            body = `<div class="ss-ph-sec"><h4>📅 Kalender <small>${seas.icon} ${seas.name} · Tahun ${di.year}</small></h4>
            <div class="ss-ph-note">Hari ini ${WEEKDAYS[di.wd]}, tanggal ${di.dom}. ${state.weather}. ${isRamadan() ? "🌙 Bulan Ramadan: siang sepi, 16-19 ramai takjil!" : ""}${isLebaran() ? " 🎉 Lebaran! THR & pembeli ramai." : ""}</div>
            <div class="ss-ph-cal">${Array.from({ length: 28 }, (_, i) => { const d = i + 1; const cls = d === di.dom ? " on" : ""; const ev = d === 17 ? "🧹" : d === 28 ? "🎉" : ""; return `<span class="ss-cal-d${cls}">${d}${ev ? "<small>" + ev + "</small>" : ""}</span>`; }).join("")}</div>
            <div class="ss-ph-note">17: Kerja Bakti. 28: Festival. Minggu: Pasar Minggu diskon 10%.</div></div>`;
        } else if (appId === "peta") {
            body = `<div class="ss-ph-sec"><h4>🗺️ Peta Desa</h4><div class="ss-ph-note">Gunakan tombol <b>Desa</b> di bar atas board untuk membuka panel peta kampung.</div><button class="ss-ph-btn on wide" data-act="open-desa">Buka Panel Desa</button></div>`;
        } else if (appId === "prestasi") {
            body = `<div class="ss-ph-sec"><h4>🏆 Prestasi <small>${state.ach.length}/${ACHIEVEMENTS.length}</small></h4>
            <div class="ss-ph-list">${ACHIEVEMENTS.map((a) => { const got = state.ach.includes(a.id); return `<div class="ss-ph-row"><span style="opacity:${got ? 1 : .45}">${a.icon} ${esc(a.name)}</span>${got ? '<b class="ok">✓</b>' : '<small>…</small>'}</div>`; }).join("")}</div></div>`;
        } else if (appId === "peringkat") {
            const rows = [
                { n: "Warung Bu Tejo", om: 9200000 + 520000 * (state.day - 1) },
                { n: "Toko Bang Jaya", om: 7600000 + 430000 * (state.day - 1) },
                { n: "Warung Kang Ohan", om: 5900000 + 360000 * (state.day - 1) },
                { n: "Toserba Makmur", om: 4700000 + 300000 * (state.day - 1) },
                { n: "Warung Kamu", om: state.stats.earned, me: true },
            ].sort((a, b) => b.om - a.om);
            body = `<div class="ss-ph-sec"><h4>📈 Peringkat Kampung</h4><div class="ss-ph-list">${rows.map((r, i) => `<div class="ss-ph-row${r.me ? " me" : ""}"><span>${i + 1}. ${esc(r.n)}</span><b>${fmt(r.om)}</b></div>`).join("")}</div></div>`;
        } else if (appId === "panduan") {
            body = `<div class="ss-ph-sec"><h4>📖 Panduan</h4>
            <div class="ss-ph-note"><b>Loop:</b> masak/goreng → sajikan pelanggan → dapat uang & reputasi → belanja bahan → upgrade/level up.</div>
            <div class="ss-ph-note"><b>Kembalian/QRIS:</b> beri kembalian pas untuk tip. QRIS bisa otomatis.</div>
            <div class="ss-ph-note"><b>Level/Misi:</b> selesaikan 5 misi untuk naik level, dapat bonus & buka upgrade.</div>
            <div class="ss-ph-note"><b>Desa Fase B:</b> memancing/fishdex, kerja sampingan, kuis, festival tgl 28, kontak/warga/wishlist/cerita.</div>
            <div class="ss-ph-note"><b>Save:</b> progres tersimpan otomatis (key versioned, migrasi v1→v2).</div></div>`;
        }
        phoneRoot.innerHTML = `<div class="ss-ph-nav">${nav}</div><div class="ss-ph-body">${body}</div>`;
    }


    /* ---------------- Phase B minigames ---------------- */
    function startFishing() {
        state.mini = { type: 'fish', phase: 'idle', msg: 'Tekan Lempar Kail, lalu tarik saat ada gigitan!', biteT: 0, hookT: 0 };
        state.view = 'desa'; render();
    }
    function fishPool() {
        const h = state.time / 60; const night = h >= 19 || h < 5; const rain = state.weather === 'Hujan' || state.showerT > 0;
        return FISH.filter(f => f.rod <= state.rod && (!f.time || (f.time === 'night') === night) && (f.weather !== 'rain' || rain) && (f.weather !== 'sun' || !rain));
    }
    function castLine() {
        if (!state.mini || state.mini.type !== 'fish') return;
        state.mini.phase = 'wait'; state.mini.msg = 'Menunggu gigitan...'; state.mini.biteT = randInt(12, 28) / 10; state.mini.hookT = 0; render();
    }
    function hookFish() {
        const m = state.mini; if (!m || m.type !== 'fish') return;
        if (m.phase !== 'bite') { m.phase = 'idle'; m.msg = 'Belum ada ikan! Coba lagi.'; render(); return; }
        const pool = fishPool(); let tw = pool.reduce((s,f)=>s+f.w,0), r = Math.random()*tw, fish = pool[0];
        for (const f of pool) { r -= f.w; if (r <= 0) { fish = f; break; } }
        state.fish.push(fish.id); state.stats.fishCaught++; state.fishdex[fish.id] = (state.fishdex[fish.id]||0)+1;
        if (fish.value >= 50000) { state.rep = clamp(state.rep+2,0,100); setNote('ach','🌟 Langka: '+fish.name+'!'); }
        m.phase = 'idle'; m.msg = 'Dapat ' + fish.icon + ' ' + fish.name + ' (' + fmt(fish.value) + ')!'; render(); saveState();
    }
    function sellFishAll() {
        if (!state.fish.length) { setNote('warn','Tidak ada ikan di ember.'); render(); return; }
        const total = state.fish.reduce((s,id)=>{ const f=FISH.find(x=>x.id===id); return s+(f?f.value:0); },0);
        gainMoney(total,'Jual ikan'); state.fish = []; if (state.mini && state.mini.type==='fish') state.mini.msg='Ikan terjual: +'+fmt(total); render(); saveState();
    }
    function buyRod() {
        const next = state.rod + 1; if (next >= RODS.length) return;
        const cost = Math.round(RODS[next].cost * (state.perks.rodDisc ? 0.75 : 1));
        if (!spendMoney(cost,'Beli '+RODS[next].name)) { render(); return; }
        state.rod = next; setNote('upg','🎣 '+RODS[next].name+' dibeli!'); render(); saveState();
    }

    function startJob(id) {
        const j = JOBS[id]; if (!j) return;
        if (state.jobDay[id] === state.day) { setNote('warn','Job ini sudah dikerjakan hari ini.'); render(); return; }
        if (state.energy < j.en) { setNote('warn','Energi tidak cukup.'); render(); return; }
        state.mini = { type:'job', id, taps:0, left:j.time, goal:j.goal, done:false };
        state.view='desa'; render();
    }
    function tapJob() {
        const m = state.mini; if (!m || m.type!=='job' || m.done) return;
        m.taps++; if (m.taps >= m.goal) finishJob(true); else render();
    }
    function finishJob(ok) {
        const m = state.mini; if (!m || m.type!=='job' || m.done) return;
        m.done = true; const j = JOBS[m.id];
        state.energy = clamp(state.energy - j.en, 0, 100);
        state.jobDay[m.id] = state.day;
        if (ok) {
            let pay = j.pay; if (m.id === 'bakti' && dayInfo().dom === 17) pay *= 2;
            gainMoney(pay,'Kerja: '+j.name); state.stats.jobsDone++; setNote('emp','💪 '+j.name+' selesai! +'+fmt(pay));
        } else { setNote('warn','😅 Belum selesai. Coba lagi besok.'); }
        m.msg = ok ? 'Selesai!' : 'Gagal';
        render(); saveState();
    }

    function startQuiz() {
        if (state.quizDay === state.day) { setNote('warn','Kuis hari ini sudah dikerjakan.'); render(); return; }
        const qs = [...QUIZ].sort(()=>Math.random()-0.5).slice(0,3);
        state.mini = { type:'quiz', qs, qi:0, score:0, answered:false }; state.view='desa'; render();
    }
    function answerQuiz(i) {
        const m = state.mini; if (!m || m.type!=='quiz' || m.answered) return;
        m.answered = true; m.lastPick = i; m.correct = i === m.qs[m.qi].c; if (m.correct) m.score++;
        render();
        setTimeout(() => { if (!state.mini || state.mini.type!=='quiz') return; m.qi++; m.answered = false; m.lastPick = -1; if (m.qi >= m.qs.length) finishQuiz(); else render(); }, 700);
    }
    function finishQuiz() {
        const m = state.mini; if (!m || m.type!=='quiz') return;
        state.quizDay = state.day; const pay = m.score * 10000;
        if (pay) gainMoney(pay,'Hadiah kuis');
        m.done = true; m.msg = 'Skor '+m.score+'/3 · +'+fmt(pay);
        setNote('ach','🏫 Kuis selesai: '+m.score+'/3');
        render(); saveState();
    }

    function startFestival(kind) {
        const di = dayInfo();
        if (di.dom !== 28) { setNote('warn','Festival hanya tanggal 28!'); render(); return; }
        if (state.gameDay[kind] === state.day) { setNote('warn','Lomba ini sudah dicoba hari ini.'); render(); return; }
        if (kind === 'kerupuk') state.mini = { type:'fest', kind, taps:0, left:8, goal:18, done:false };
        else if (kind === 'karung') state.mini = { type:'fest', kind, taps:0, left:7, goal:16, done:false };
        else if (kind === 'cerdas') { const qs=[...QUIZ].sort(()=>Math.random()-0.5).slice(0,3); state.mini = { type:'festQuiz', kind, qs, qi:0, score:0, answered:false }; }
        else return;
        state.view='desa'; render();
    }
    function tapFest() {
        const m = state.mini; if (!m || m.type!=='fest' || m.done) return;
        m.taps++; if (m.taps >= m.goal) finishFest(true); else render();
    }
    function finishFest(ok) {
        const m = state.mini; if (!m || m.type!=='fest' || m.done) return;
        m.done = true; state.gameDay[m.kind] = state.day;
        if (ok) { const pay = m.kind === 'karung' ? 35000 : 30000; gainMoney(pay,'Juara festival'); state.stats.festWins++; state.festWins++; state.rep = clamp(state.rep+2,0,100); setNote('ach','🏆 Juara '+(m.kind==='karung'?'Balap Karung':'Makan Kerupuk')+'! +'+fmt(pay)); m.msg='Menang!'; }
        else { setNote('warn','Belum menang. Coba tahun depan!'); m.msg='Gagal'; }
        render(); saveState();
    }
    function answerFestQuiz(i) {
        const m = state.mini; if (!m || m.type!=='festQuiz' || m.answered) return;
        m.answered=true; m.lastPick=i; m.correct=i===m.qs[m.qi].c; if(m.correct)m.score++; render();
        setTimeout(()=>{ if(!state.mini||state.mini.type!=='festQuiz')return; m.qi++; m.answered=false; m.lastPick=-1; if(m.qi>=m.qs.length){ state.gameDay[m.kind]=state.day; m.done=true; const ok=m.score>=2; if(ok){ gainMoney(60000,'Juara Cerdas Cermat'); state.stats.festWins++; state.festWins++; state.rep=clamp(state.rep+5,0,100); setNote('ach','🏆 Juara Cerdas Cermat!'); m.msg='Menang!'; } else { setNote('warn','Skor kurang untuk juara.'); m.msg='Belum juara'; } render(); saveState(); } else render(); },700);
    }

    function closeMini() { state.mini = null; render(); saveState(); }

    function renderMini() {
        const m = state.mini; if (!m) return '';
        if (m.type === 'fish') {
            const pool = fishPool();
            const dex = Object.keys(state.fishdex).length;
            const inv = state.fish.map(id=>FISH.find(f=>f.id===id)).filter(Boolean);
            const val = inv.reduce((s,f)=>s+f.value,0);
            return `<div class="ss-ph-sec"><h4>🎣 Kolam Ikan <small>${RODS[state.rod].name}</small></h4>
              <div class="ss-ph-note">${esc(m.msg||'')}</div>
              <div class="ss-ph-stats"><div><u>Fishdex</u><b>${dex}/${FISH.length}</b></div><div><u>Ember</u><b>${inv.length} ikan</b></div><div><u>Nilai</u><b>${fmt(val)}</b></div><div><u>Joran</u><b>${state.rod+1}/${RODS.length}</b></div></div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">${m.phase==='wait'?'<span class="ss-ph-note">...menunggu...</span>':m.phase==='bite'?'<button class="ss-ph-btn on" data-act="fish-hook">TARIK!</button>':'<button class="ss-ph-btn on" data-act="fish-cast">Lempar Kail</button>'}<button class="ss-ph-btn" data-act="fish-sell">Jual Ikan</button>${state.rod < RODS.length-1 ? `<button class="ss-ph-btn" data-act="fish-rod">Upgrade Joran (${fmt(Math.round(RODS[state.rod+1].cost*(state.perks.rodDisc?0.75:1)))})</button>` : ''}<button class="ss-ph-btn bad" data-act="mini-close">Tutup</button></div>
              <div class="ss-ph-note">Ikan tersedia sekarang: ${pool.map(f=>f.icon).join(' ')||'-'}</div></div>`;
        }
        if (m.type === 'job') {
            const j = JOBS[m.id];
            return `<div class="ss-ph-sec"><h4>${j.icon} ${esc(j.name)}</h4><div class="ss-ph-note">${esc(j.desc)}</div>
              <div class="ss-ph-stats"><div><u>Taps</u><b>${m.taps}/${m.goal}</b></div><div><u>Sisa</u><b>${Math.ceil(m.left)}s</b></div></div>
              <div class="ss-ph-bar"><i style="width:${clamp(m.taps/m.goal*100,0,100)}%"></i></div>
              ${m.done ? `<div class="ss-ph-note">${esc(m.msg||'')}</div><button class="ss-ph-btn" data-act="mini-close">Tutup</button>` : `<button class="ss-ph-btn on wide" data-act="job-tap" style="min-height:48px;font-size:14px">TAP!</button>`}</div>`;
        }
        if (m.type === 'quiz') {
            const q = m.qs[m.qi]; if (!q) return '';
            return `<div class="ss-ph-sec"><h4>🏫 Kuis Sekolah <small>Soal ${m.qi+1}/3 · Skor ${m.score}</small></h4>
              ${m.done ? `<div class="ss-ph-note">${esc(m.msg||'')}</div><button class="ss-ph-btn" data-act="mini-close">Tutup</button>` : `<div class="ss-ph-note" style="font-size:12px;color:#4a2f1b"><b>${esc(q.q)}</b></div><div class="ss-ph-list">${q.a.map((a,i)=>{ let cls='ss-ph-btn wide'; if(m.answered){ if(i===q.c) cls+=' on'; else if(i===m.lastPick) cls+=' bad'; } return `<button class="${cls}" data-act="quiz-a" data-index="${i}" ${m.answered?'disabled':''}>${esc(a)}</button>`; }).join('')}</div>`}</div>`;
        }
        if (m.type === 'fest') {
            const name = m.kind==='karung'?'Balap Karung':'Makan Kerupuk';
            return `<div class="ss-ph-sec"><h4>🎪 ${name}</h4><div class="ss-ph-stats"><div><u>Taps</u><b>${m.taps}/${m.goal}</b></div><div><u>Sisa</u><b>${Math.ceil(m.left)}s</b></div></div>
              <div class="ss-ph-bar"><i style="width:${clamp(m.taps/m.goal*100,0,100)}%"></i></div>
              ${m.done? `<div class="ss-ph-note">${esc(m.msg||'')}</div><button class="ss-ph-btn" data-act="mini-close">Tutup</button>` : `<button class="ss-ph-btn on wide" data-act="fest-tap" style="min-height:48px;font-size:14px">TAP CEPAT!</button>`}</div>`;
        }
        if (m.type === 'festQuiz') {
            const q = m.qs[m.qi]; if(!q) return '';
            return `<div class="ss-ph-sec"><h4>🎪 Cerdas Cermat <small>${m.qi+1}/3 · Skor ${m.score}</small></h4>
              ${m.done ? `<div class="ss-ph-note">${esc(m.msg||'')}</div><button class="ss-ph-btn" data-act="mini-close">Tutup</button>` : `<div class="ss-ph-note" style="font-size:12px;color:#4a2f1b"><b>${esc(q.q)}</b></div><div class="ss-ph-list">${q.a.map((a,i)=>{ let cls='ss-ph-btn wide'; if(m.answered){ if(i===q.c) cls+=' on'; else if(i===m.lastPick) cls+=' bad'; } return `<button class="${cls}" data-act="festquiz-a" data-index="${i}" ${m.answered?'disabled':''}>${esc(a)}</button>`; }).join('')}</div>`}</div>`;
        }
        if (m.type === 'jobpick') {
            return `<div class="ss-ph-sec"><h4>💪 Kerja Sampingan</h4><div class="ss-ph-list">${m.jobs.map(id=>{ const j=JOBS[id]; const done=state.jobDay[id]===state.day; return `<div class="ss-ph-row"><span>${j.icon} ${esc(j.name)} <small>${fmt(j.pay)} · -${j.en} energi</small></span><button class="ss-ph-btn ${done?'':'on'}" data-act="job-start" data-id="${id}" ${done?'disabled':''}>${done?'Selesai':'Kerja'}</button></div>`; }).join('')}</div><button class="ss-ph-btn bad wide" data-act="mini-close">Tutup</button></div>`;
        }
        if (m.type === 'festpick') {
            const di = dayInfo(); const isFest = di.dom === 28;
            return `<div class="ss-ph-sec"><h4>🎪 Lapangan Desa</h4><div class="ss-ph-note">${isFest ? 'Festival hari ini! Pilih lomba:' : 'Festival lomba diadakan tanggal 28. Kamu tetap bisa latihan kerja bakti.'}</div>
              <div class="ss-ph-list">
                <div class="ss-ph-row"><span>🍘 Makan Kerupuk <small>30rb</small></span><button class="ss-ph-btn ${isFest?'on':''}" data-act="fest-start" data-id="kerupuk" ${!isFest?'disabled':''}>Main</button></div>
                <div class="ss-ph-row"><span>🏃 Balap Karung <small>35rb</small></span><button class="ss-ph-btn ${isFest?'on':''}" data-act="fest-start" data-id="karung" ${!isFest?'disabled':''}>Main</button></div>
                <div class="ss-ph-row"><span>🧠 Cerdas Cermat <small>60rb</small></span><button class="ss-ph-btn ${isFest?'on':''}" data-act="fest-start" data-id="cerdas" ${!isFest?'disabled':''}>Main</button></div>
                <div class="ss-ph-row"><span>🧹 Kerja Bakti <small>${fmt(dayInfo().dom===17?80000:40000)}</small></span><button class="ss-ph-btn on" data-act="job-start" data-id="bakti" ${state.jobDay.bakti===state.day?'disabled':''}>${state.jobDay.bakti===state.day?'Selesai':'Kerja'}</button></div>
              </div><button class="ss-ph-btn bad wide" data-act="mini-close">Tutup</button></div>`;
        }
        if (m.type === 'bank') {
            const tot = state.hutang.reduce((s,k)=>s+k.amt,0);
            return `<div class="ss-ph-sec"><h4>🏦 Bank Desa</h4>
              <div class="ss-ph-stats"><div><u>Saldo</u><b>${fmt(state.money)}</b></div><div><u>Piutang Kasbon</u><b>${fmt(tot)}</b></div><div><u>Pinjaman</u><b>${state.loan.amt>0?fmt(state.loan.amt):'Tidak ada'}</b></div><div><u>Jatuh Tempo</u><b>${state.loan.amt>0?'H'+state.loan.due:'-'}</b></div></div>
              <h4>Pinjaman</h4>
              ${state.loan.amt>0 ? `<div class="ss-ph-note">Sisa ${fmt(state.loan.amt)} · jatuh tempo H${state.loan.due}${state.day>state.loan.due?' · <b class="bad">TELAT! Rep turun/hari</b>':''}</div><button class="ss-ph-btn on wide" data-act="repay">Lunasi Pinjaman</button>` : `<div class="ss-ph-note">Pinjam 500rb, kembalikan 550rb dalam 7 hari. Telat = reputasi turun.</div><button class="ss-ph-btn wide" data-act="borrow">Pinjam Rp500.000</button>`}
              <h4>Kasbon Warga</h4>
              <div class="ss-ph-list">${state.hutang.length ? state.hutang.map((k,i)=>`<div class="ss-ph-row"><span>🙏 ${esc(k.n)} <small>H${k.d} ${k.late?'· telat':''}</small></span><b>${fmt(k.amt)}</b>${k.late?`<button class="ss-ph-btn" data-act="tagih" data-index="${i}">Tagih</button><button class="ss-ph-btn on" data-act="ikhlas" data-index="${i}">Ikhlas</button>`:''}</div>`).join('') : '<div class="ss-ph-note">Tidak ada kasbon aktif.</div>'}</div>
              <button class="ss-ph-btn bad wide" data-act="mini-close">Tutup</button></div>`;
        }
        if (m.type === 'rumah') {
            return `<div class="ss-ph-sec"><h4>🏠 Rumah</h4>
              <div class="ss-ph-stats"><div><u>Energi</u><b>${Math.round(state.energy)}%</b></div><div><u>Hari</u><b>H${state.day}</b></div><div><u>Jam</u><b>${clockStr(state.time)}</b></div><div><u>Cuaca Besok</u><b>${rollWeather(state.day+1)}</b></div></div>
              <div class="ss-ph-note">Tidur akan menutup hari, membayar gaji, memproses kasbon/pinjaman, dan memulai hari berikutnya dengan energi penuh.</div>
              <button class="ss-ph-btn on wide" data-act="sleep-now">😴 Tidur & Ganti Hari</button>
              <button class="ss-ph-btn wide" data-act="rest-home">☕ Istirahat (+15 energi, -30 menit)</button>
              <button class="ss-ph-btn bad wide" data-act="mini-close">Tutup</button></div>`;
        }
        if (m.type === 'masjid') {
            const prayed = state.prayedDay === state.day;
            const sedekahDone = state.sedekahDay === state.day;
            const di = dayInfo();
            const jumatNow = di.wd === 4 && state.time >= 11 * 60 && state.time <= 13 * 60;
            return `<div class="ss-ph-sec"><h4>🕌 Masjid Kampung</h4>
              <div class="ss-ph-stats"><div><u>Reputasi</u><b>${Math.round(state.rep)}</b></div><div><u>Energi</u><b>${Math.round(state.energy)}%</b></div><div><u>Waktu</u><b>${clockStr(state.time)}</b></div><div><u>Status</u><b>${prayed?'Sudah doa':'Belum'}</b></div></div>
              <div class="ss-ph-note">${jumatNow ? '🕌 Waktu Sholat Jumat! Bonus doa lebih besar sekarang.' : 'Berdoa/menenangkan diri memberi bonus kecil sekali sehari. Sholat Jumat (Jumat 11:00-13:00) memberi bonus lebih besar.'}</div>
              <button class="ss-ph-btn ${prayed?'':'on'} wide" data-act="pray" ${prayed?'disabled':''}>${prayed?'Sudah berdoa hari ini':'🙏 Doa & Tenang (+' + (jumatNow?5:2) + ' rep, +' + (jumatNow?20:10) + ' energi)'}</button>
              <button class="ss-ph-btn ${sedekahDone?'':'on'} wide" data-act="sedekah" ${(sedekahDone||state.money<5000)?'disabled':''}>${sedekahDone?'Sudah sedekah hari ini':'🤲 Sedekah Rp5.000 (+3 rep)'}</button>
              <button class="ss-ph-btn bad wide" data-act="mini-close">Tutup</button></div>`;
        }
        return '<div class="ss-ph-note">Minigame tidak dikenal.</div>';
    }
    function renderVillage() {
        if (!villageEl) return;
        const show = state.view === "desa";
        villageEl.hidden = !show;
        if (!show) return;
        const di = dayInfo(); const seas = seasonOf();
        const spots = [
            { id: "warung", icon: "🏪", name: "Warungku", sub: "Kembali jualan" },
            { id: "kolam", icon: "🎣", name: "Kolam Ikan", sub: "Mancing & fishdex" },
            { id: "sawah", icon: "🌾", name: "Sawah", sub: "Kerja panen" },
            { id: "sekolah", icon: "🏫", name: "Sekolah", sub: "Kuis harian" },
            { id: "lapangan", icon: "🎪", name: "Lapangan", sub: "Festival & job" },
            { id: "pasar", icon: "🛒", name: "Pasar Minggu", sub: dayInfo().wd === 6 ? "DISKON 10%!" : "Buka Minggu" },
            { id: "bank", icon: "🏦", name: "Bank Desa", sub: state.loan.amt > 0 ? "Hutang aktif" : "Pinjaman" },
            { id: "masjid", icon: "🕌", name: "Masjid", sub: "Tenang & reputasi" },
            { id: "rumah", icon: "🏠", name: "Rumah", sub: "Istirahat / tidur" },
        ];
        const pasarDeals = dayInfo().wd === 6 ? [0, 1, 2].map((k) => { const pool = MENU.filter((m) => m.id !== "nasi"); return { k, m: pool[Math.floor(seed(weekNum() * 17 + k * 31) * pool.length)] }; }) : [];
        let panel = "";
        if (state.mini) panel = renderMini();
        else if (dayInfo().wd === 6) panel = `<div class="ss-ph-sec"><h4>🛒 Pasar Kaget Minggu</h4><div class="ss-ph-list">${pasarDeals.map(({ k, m }) => { const bought = state.pasarBought[k] === state.day; const cost = Math.max(1000, Math.round(ingPrice(m.ing) * 0.5 / 50) * 50); return `<div class="ss-ph-row"><span>${m.emoji} ${esc(m.name)} <small>paket hemat</small></span><button class="ss-ph-btn${bought ? "" : " on"}" data-act="pasar-buy" data-k="${k}" data-pid="${m.id}" ${bought ? "disabled" : ""}>${bought ? "Habis" : fmt(cost)}</button></div>`; }).join("")}</div></div>`;
        else panel = `<div class="ss-ph-note">Tip: Kolam untuk mancing/fishdex, Sawah/Sekolah untuk kerja sampingan & kuis, Lapangan untuk festival (tgl 28). Klik spot di atas.</div>`;
        villageEl.innerHTML = `
          <div class="ss-vil-head"><b>🗺️ Peta Kampung</b><span>${seas.icon} ${seas.name} · ${WEEKDAYS[di.wd]} ${clockStr(state.time)}</span></div>
          <div class="ss-vil-grid">${spots.map((s) => `<button class="ss-vil-spot" data-act="spot" data-spot="${s.id}"><i>${s.icon}</i><b>${esc(s.name)}</b><small>${esc(s.sub)}</small></button>`).join("")}</div>
          <div class="ss-vil-panel" data-vil-panel>${panel}</div>`;
    }

    /* ---------------- main render ---------------- */
    function render() {
        syncPause();
        if (!state) return;
        const def = activeLevelDef();
        hudDay.textContent = state.day > 100 ? (state.day + " ?") : (state.day + "/100");
        hudMoney.textContent = fmt(state.money);
        hudRep.textContent = Math.round(state.rep) + " *" + stars();
        hudClock.textContent = clockStr(state.time);
        hudTarget.textContent = fmt(dailyTarget(state.day)) + " ? " + dailyServeTarget(state.day) + "org";
        hudBest.textContent = fmt(Math.max(state.best, loadBest()));
        hudWeather.textContent = state.weather;
        hudEnergy.textContent = String(Math.round(state.energy));
        hudLevel.textContent = String(state.level);
        hudStatus.textContent = statusText();
        app.dataset.weather = state.weather.toLowerCase();
        app.dataset.part = partOfDay().toLowerCase();
        if (speedBtn) { const lbl = speedBtn.querySelector(".gui-btn-label"); if (lbl) lbl.textContent = "x" + state.speed; speedBtn.setAttribute("title", "Speed x" + state.speed); }

        // season bar
        const di = dayInfo(); const seas = seasonOf();
        const lvlTag = state.day > 100 ? "ENDLESS" : (state.day === 100 ? "FINAL" : "LV " + state.day);
        seasonEl.innerHTML = `<span>${seas.icon} ${seas.name} ? ${WEEKDAYS[di.wd]} Tgl ${di.dom} ? <b>${lvlTag}</b></span><span>${esc(def.name || "")}${isRamadan() ? " ? Ramadan" : ""}${isLebaran() ? " ? Lebaran" : ""}${state.promoT > 0 ? " ? Promo " + Math.ceil(state.promoT) + "s" : ""}${state.blackoutT > 0 ? " ? Blackout" : ""}</span>`;

        // customer
        if (state.customer) {
            const c = state.customer;
            customerEl.innerHTML = `<div class="ss-cust-top"><b>${esc(c.name)}</b>${c.bungkus ? '<span class="ss-tag">🥡 Bungkus</span>' : ""}${c.big ? '<span class="ss-tag">BORONGAN</span>' : ""}<span class="ss-cust-pat" data-pat-text>100%</span></div>
            <div class="ss-cust-say">"Mbak, minta ${orderText(c.items)}${c.bungkus ? '. <b>Bungkus</b> ya!' : '. Makan di sini ya.'}"</div>
            <div class="ss-cust-items">${c.items.map((id) => `<span class="ss-order-chip">${MENU_MAP[id].emoji} ${esc(MENU_MAP[id].name)}</span>`).join("")}</div>
            <div class="ss-pat"><i data-pat-fill style="width:100%"></i></div>`;
        } else {
            customerEl.innerHTML = `<div class="ss-cust-top"><b>🍛 Warung "Sumber Rasa"</b><span class="ss-cust-pat">${state.over ? "Tutup" : state.change ? "Kembalian dulu" : "Menunggu pelanggan…"}</span></div>
            <div class="ss-cust-say">${partOfDay()} · ${clockStr(state.time)} · ${state.weather}${state.blackoutT > 0 ? " · ⚡ Mati listrik" : ""}</div>`;
        }

        // etalase
        menuEl.innerHTML = MENU.map((m) => {
            const cnt = state.stock[m.id] || 0; const cap = stockCap(m.id);
            const canCook = (state.ing[m.ing] || 0) > 0 && (!m.fry || (!state.frying && (state.ing.minyak || 0) > 0));
            return `<div class="ss-tile${cnt <= 0 ? " zero" : ""}" data-menu="${m.id}"><div class="ss-tile-top"><span class="ss-emoji">${m.emoji}</span><b class="ss-cnt">${cnt}</b></div><div class="ss-tile-name">${esc(m.name)}</div><div class="ss-tile-price">${fmt(menuSellPrice(m.id))}</div><button class="ss-cook" type="button" data-cooktray="${m.id}" ${canCook ? "" : "disabled"}>${m.fry ? "🔥 Goreng" : "🍲 Masak"} · ${INGREDIENTS[m.ing].emoji}</button></div>`;
        }).join("");
        const low = MENU.filter((m) => (state.stock[m.id] || 0) <= 0).length;
        stockNoteEl.textContent = low ? low + " habis" : "cap " + stockCap("nasi");

        // ingredients
        ingEl.innerHTML = ING_IDS.map((id) => { const cost = ingPrice(id) * 2; const g = INGREDIENTS[id]; return `<button class="ss-pill" type="button" data-ing="${id}" ${state.money < cost ? "disabled" : ""}><span>${g.emoji} ${esc(g.name)} <b>${state.ing[id] || 0}</b></span><em>${fmt(cost)}</em></button>`; }).join("");

        // plate
        let plateHtml = ""; for (let k = 0; k < TRAY_MAX; k++) { const id = state.plate[k]; plateHtml += `<div class="ss-slot${id ? " filled" : ""}">${id ? MENU_MAP[id].emoji : ""}</div>`; }
        plateEl.innerHTML = plateHtml;
        exactEl.textContent = state.customer && state.plate.length ? (sameOrder(state.plate, state.customer.items) ? "✓ sesuai pesanan" : (state.plate.length > state.customer.items.length ? "terlalu banyak" : "belum lengkap")) : "";
        exactEl.classList.toggle("ok", Boolean(state.customer && state.plate.length && sameOrder(state.plate, state.customer.items)));

        // actions/bar
        const showBar = Boolean(state.frying || state.phase === "cook");
        barWrap.hidden = !showBar; barWrap.classList.toggle("ss-fry", Boolean(state.frying));
        if (barHint) barHint.textContent = state.frying ? "Angkat di zona hijau 65–90% (sempurna 72–85%)" : "Stop marker tepat di tengah!";
        const canMain = state.phase === "prep" ? Boolean(state.customer && state.plate.length) : state.phase === "cook" || Boolean(state.frying);
        mainBtn.disabled = !canMain; mainLabel.textContent = state.frying ? "Angkat" : state.phase === "cook" ? "Stop!" : "Masak";
        mainBtn.classList.toggle("ss-pulse", canMain && (state.frying || state.phase === "cook"));
        undoBtn.disabled = state.phase !== "prep" || !state.plate.length;
        clearBtn.disabled = !state.plate.length;
        wrapBtn.disabled = state.phase !== "prep" || !state.plate.length || !state.plate.includes("nasi");
        closeBtn.disabled = state.over;
        noteEl.textContent = noteText();

        // change
        if (state.change) {
            const c = state.change; changeEl.hidden = false;
            changeEl.innerHTML = `<div class="ss-change-head">💵 Kembalian · bayar ${fmt(c.total)}, uang ${fmt(c.bill)} · beri <b>${fmt(c.due - c.given)}</b></div>
            <div class="ss-denoms">${DENOMS.map((d) => `<button type="button" data-denom="${d}" ${c.given + d > c.due ? "disabled" : ""}>${fmt(d)}</button>`).join("")}</div>
            <div class="ss-change-foot"><span>Terima: <b data-given>${fmt(c.given)}</b></span><button type="button" data-act="giveChange">Berikan</button><button type="button" data-act="resetChange">Reset</button><button type="button" data-act="skipChange">Lewati</button></div>
            <div class="ss-change-time"><i data-change-fill style="width:100%"></i></div>`;
        } else { changeEl.hidden = true; changeEl.innerHTML = ""; }

        // ledger
        const profit = state.dayEarned - state.daySpent; const pct = clamp(Math.round(state.dayEarned / dailyTarget(state.day) * 100), 0, 100);
        ledgerEl.innerHTML = `<div class="ss-kasrow"><span>Pemasukan</span><b class="plus">+${fmt(state.dayEarned)}</b></div><div class="ss-kasrow"><span>Pengeluaran</span><b class="minus">−${fmt(state.daySpent)}</b></div><div class="ss-kasrow"><span>Laba hari ini</span><b>${fmt(profit)}</b></div><div class="ss-progress"><i style="width:${pct}%"></i></div><div class="ss-target-note">Target ${pct}% · ${fmt(dailyTarget(state.day))}</div>`;
        packsEl.innerHTML = state.packs.length ? state.packs.map((p, i) => `<div class="ss-packrow"><span>🥡 ${esc(p.sig.replace(/\+/g, " + "))} ×${p.count}</span><button type="button" data-act="sellPack" data-index="${i}">Jual ${fmt(Math.round(p.value * 0.8 / 500) * 500)}</button></div>`).join("") : "";

        // village / phone
        renderVillage();
        renderPhone();
        ovPhone.hidden = !state.phoneOpen;
        // sync village view class
        const boardInner = q(".ss-board"); if (boardInner) boardInner.dataset.view = state.view;

        // overlays
        const resultVisible = state.over;
        if (resultVisible) {
            const profitDay = state.dayEarned - state.daySpent;
            const def = activeLevelDef();
            const profitOk = state.dayEarned >= dailyTarget(state.day);
            const serveOk = state.dayServed >= dailyServeTarget(state.day);
            const allOk = profitOk && serveOk;
            ovTitle.textContent = allOk ? "Target tercapai!" : (profitOk ? "Omzet cukup, pelanggan kurang" : "Warung tutup");
            const tag = state.day > 100 ? " [ENDLESS]" : (state.day === 100 ? " [FINAL]" : " / 100");
            ovSub.textContent = `Hari ${state.day}${tag} - ${esc(def.name || "")} ? ${state.weather}${state.early ? " ? tutup lebih awal" : " ? pukul " + clockStr((def.time && def.time.close) || CLOSE_AT)}`;
            ovReport.innerHTML = `<div><span>Pemasukan</span><b>+${fmt(state.dayEarned)}</b></div><div><span>Pengeluaran</span><b>-${fmt(state.daySpent)}</b></div><div><span>Laba</span><b>${fmt(profitDay)}</b></div><div><span>Pelanggan</span><b>${state.dayServed} / ${dailyServeTarget(state.day)}</b></div><div><span>Target omzet</span><b>${fmt(dailyTarget(state.day))}</b></div><div><span>Total layani</span><b>${state.stats.served}</b></div><div><span>Reputasi</span><b>${Math.round(state.rep)}</b></div><div><span>Warung Lv</span><b>${state.level}</b></div><div><span>Best omzet</span><b>${fmt(Math.max(state.best, state.dayEarned))}</b></div>`;
            if (ovScore) ovScore.textContent = String(state.dayEarned);
        }
        ovOver.hidden = !resultVisible || helpOpen || cheatOpen || userPaused || state.phoneOpen;
        ovPause.hidden = !userPaused || helpOpen || cheatOpen || state.phoneOpen;
        ovCheat.hidden = !cheatOpen || helpOpen;
        ovHelp.hidden = !helpOpen;

        // hud buttons
        const activeCheats = Object.keys(cheat).filter((k) => cheat[k]).length;
        if (cheatsBtn) { const lbl = cheatsBtn.querySelector(".gui-btn-label"); if (lbl) lbl.textContent = cheatOpen ? "Close" : (activeCheats ? "Cheats " + activeCheats : "Cheats"); cheatsBtn.classList.toggle("on", cheatOpen || activeCheats > 0); }
        if (pauseBtn) { const lbl = pauseBtn.querySelector(".gui-btn-label"); if (lbl) lbl.textContent = userPaused ? "Resume" : "Pause"; pauseBtn.setAttribute("aria-label", userPaused ? "Resume" : "Pause"); }

        for (const node of [perfectBox, patientBox, noChangeBox]) { if (!node) continue; const on = Boolean(cheat[node.dataset.cheat]); node.classList.toggle("on", on); const em = node.querySelector("em"); if (em) em.textContent = on ? "ON" : "OFF"; }
        if (fillBtn) fillBtn.disabled = !state || state.over || state.phase !== "prep" || !state.customer;
        if (pointsBtn) pointsBtn.disabled = !state || state.over;
        if (restockBtn) restockBtn.disabled = !state || state.over;

        updateDynamic();
    }

    function updateDynamic() {
        if (!state) return;
        hudClock.textContent = clockStr(state.time);
        hudEnergy.textContent = String(Math.round(state.energy));
        const patFill = q("[data-pat-fill]");
        if (patFill && state.customer) { const p = clamp(state.customer.patience, 0, 100); patFill.style.width = p.toFixed(1) + "%"; patFill.style.background = p > 50 ? "#37c26e" : p > 25 ? "#f0a92e" : "#e5533c"; const t = q("[data-pat-text]"); if (t) t.textContent = Math.round(p) + "%"; }
        const showBar = Boolean(state.frying || state.phase === "cook");
        if (barWrap) barWrap.hidden = !showBar;
        if (showBar) { barWrap.classList.toggle("ss-fry", Boolean(state.frying)); const pos = state.frying ? state.frying.t / 100 : markerT; if (markerEl) markerEl.style.left = (clamp(pos, 0, 1) * 100).toFixed(1) + "%"; }
        const cf = q("[data-change-fill]"); if (cf && state.change) cf.style.width = clamp(state.change.left / state.change.span * 100, 0, 100).toFixed(1) + "%";
    }

    function loop(ts) { rafId = 0; if (!lastTs) lastTs = ts; const dt = Math.min(0.05, (ts - lastTs) / 1000); lastTs = ts; if (state && !paused && !state.over) step(dt); updateDynamic(); rafId = requestAnimationFrame(loop); }

    /* ---------------- input ---------------- */
    function setCheat(key, value) { if (!(key in cheat)) return; cheat[key] = Boolean(value); render(); }
    function tryMain() { if (!state || state.over || paused) return; if (state.frying) applyAction({ type: "fryStop" }); else if (state.phase === "cook") applyAction({ type: "stop", pos: markerT }); else applyAction({ type: "cook" }); }
    function toggleHelp(on) { helpOpen = typeof on === "boolean" ? on : !helpOpen; if (helpOpen) { cheatOpen = false; state.phoneOpen = false; } render(); }
    function toggleCheats(on) { cheatOpen = typeof on === "boolean" ? on : !cheatOpen; if (cheatOpen) { helpOpen = false; state.phoneOpen = false; } render(); }
    function togglePause(on) { userPaused = typeof on === "boolean" ? on : !userPaused; if (userPaused) { helpOpen = false; cheatOpen = false; state.phoneOpen = false; } render(); }

    function handleClick(event) {
        const el = event.target; if (!el || !el.closest) return;
        if (el.closest("[data-help]")) { toggleHelp(); return; }
        if (el.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (el.closest("[data-exit]")) { saveState(); onExit(); return; }
        if (el.closest("[data-cheats]")) { toggleCheats(); return; }
        if (el.closest('[data-act="closeCheats"]')) { toggleCheats(false); return; }
        if (el.closest("[data-pause]")) { togglePause(); return; }
        if (el.closest("[data-resume]")) { togglePause(false); return; }
        if (el.closest("[data-restart]")) { if (!helpOpen && !cheatOpen) newGame(); return; }
        if (el.closest("[data-end-run]")) { saveState(); onExit(); return; }

        const cookTray = el.closest("[data-cooktray]"); if (cookTray) { if (!cookTray.disabled) applyAction({ type: "cookTray", id: cookTray.dataset.cooktray }); return; }
        const menuTile = el.closest("[data-menu]"); if (menuTile) { applyAction({ type: "pick", id: menuTile.dataset.menu }); return; }
        const ingBtn = el.closest("[data-ing]"); if (ingBtn) { applyAction({ type: "buyIng", id: ingBtn.dataset.ing }); return; }
        const denom = el.closest("[data-denom]"); if (denom) { applyAction({ type: "denom", value: Number(denom.dataset.denom) }); return; }
        if (el.closest("[data-bar]")) { tryMain(); return; }
        const cheatToggle = el.closest("[data-cheat]"); if (cheatToggle) { setCheat(cheatToggle.dataset.cheat, !cheat[cheatToggle.dataset.cheat]); return; }

        const btn = el.closest("[data-act]"); if (!btn || btn.disabled) return;
        const act = btn.dataset.act;
        const ds = btn.dataset;
        if (act === "main") tryMain();
        else if (act === "phone-close") { state.phoneOpen = false; syncPause(); render(); }
        else if (act === "phone-app") applyAction({ type: "phone-app", app: ds.app });
        else if (act === "open-desa") { state.view = "desa"; state.phoneOpen = false; syncPause(); render(); }
        else if (act === "spot") {
            const spot = ds.spot;
            if (spot === "warung") { state.view = "warung"; state.mini=null; render(); }
            else if (spot === "pasar") { if (dayInfo().wd === 6) { renderVillage(); setNote("warn", "Pasar kaget tersedia di panel desa!"); render(); } else { setNote("warn", "Pasar Minggu hanya buka hari Minggu."); render(); } }
            else if (spot === "bank") { state.mini = { type: 'bank' }; state.view = 'desa'; render(); }
            else if (spot === "rumah") { state.mini = { type: 'rumah' }; state.view = 'desa'; render(); }
            else if (spot === "masjid") { state.mini = { type: 'masjid' }; state.view = 'desa'; render(); }
            else if (spot === "kolam") { startFishing(); }
            else if (spot === "sawah") { state.mini = { type:'jobpick', jobs:['panen','galon'] }; state.view='desa'; render(); }
            else if (spot === "sekolah") { startQuiz(); }
            else if (spot === "lapangan") { state.mini = { type:'festpick' }; state.view='desa'; render(); }
        }
        else applyAction({ type: act, id: ds.id, index: ds.index, value: ds.value, app: ds.app, key: ds.key, k: ds.k, pid: ds.pid, v: ds.v });
    }

    function handleKey(event) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const tag = event.target && event.target.tagName; if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const code = event.code;
        if (code === "KeyH") { toggleHelp(); event.preventDefault(); return; }
        if (code === "KeyC") { if (helpOpen) toggleHelp(false); else toggleCheats(); event.preventDefault(); return; }
        if (code === "KeyP" || code === "Escape") { if (state.phoneOpen) { state.phoneOpen = false; syncPause(); render(); event.preventDefault(); return; } if (helpOpen) toggleHelp(false); else if (cheatOpen) toggleCheats(false); else togglePause(); event.preventDefault(); return; }
        if (code === "KeyR") { if (!helpOpen && !cheatOpen) newGame(); event.preventDefault(); return; }
        if (paused) return;
        if (code === "Space" || code === "Enter") { event.preventDefault(); if (event.repeat) return; if (state && state.over) { applyAction({ type: "nextDay" }); return; } tryMain(); return; }
        if (code === "Backspace") { event.preventDefault(); applyAction({ type: "undo" }); return; }
        if (code === "KeyX") { applyAction({ type: "clear" }); return; }
        if (code === "KeyB") { applyAction({ type: "wrap" }); return; }
        const n = Number(event.key); if (n >= 1 && n <= MENU.length) applyAction({ type: "pick", id: MENU[n - 1].id });
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    /* ---------------- init ---------------- */
    render();
    rafId = requestAnimationFrame(loop);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"selling-simulator"));
            try { saveState(); } catch (_) {}
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            if (rafId) cancelAnimationFrame(rafId); rafId = 0;
            root.replaceChildren();
        },
    };
}
