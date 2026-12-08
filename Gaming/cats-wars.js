/*
 * Cats Wars Enhanced - Turn-based artillery clone dengan visual 3D, effects, dan banyak senjata
 * Fitur: terrain destruktif 3D-like, 60+ senjata, visual effects (screen shake, particles, trails, glow),
 * AI enhanced, multiplayer, dan mobile support
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- cats-wars (.cw-) ---- */
/* Pengaman untuk markup HUD lama (cw-chip/cw-bar/cw-btn): tetap rapi bila
   modul JS tersimpan di cache browser sebelum migrasi ke kelas gui-*. */
.cw .gui-info .cw-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface);color:var(--gui-muted);font:600 10px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:nowrap}
.cw .gui-info .cw-chip b{color:var(--gui-ink);font-weight:700;font-variant-numeric:tabular-nums}
.cw .gui-info .cw-chip .dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}
.cw .gui-info .cw-chip .cw-bar{width:58px;height:4px;border-radius:2px;background:var(--gui-line);overflow:hidden;flex:none}
.cw .gui-info .cw-chip .cw-bar i{display:block;height:100%;width:100%;background:var(--gui-accent)}
.cw .gui-info .cw-chip.turn{border-color:var(--gui-accent);color:var(--gui-accent)}
.cw .gui-info .cw-wb{flex:1 0 100%;display:flex;flex-wrap:wrap;gap:6px}
.cw .gui-info .cw-wb:empty{display:none}
.cw .cw-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:30px;padding:4px 10px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;cursor:pointer}
.cw .cw-btn:hover{border-color:var(--gui-accent);color:var(--gui-accent)}
.cw .cw-btn.on{border-color:var(--gui-accent);color:var(--gui-accent);background:var(--gui-accent-soft)}
.cw .cw-btn:disabled{opacity:.45;cursor:not-allowed}
.cw [data-ov="setup"] .cw-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px}
.cw [data-ov="setup"] .cw-row>b{min-width:96px;color:var(--gui-muted);font-size:11px}

/* Board: beri ruang untuk overlay board-top dan modal. */
.cw [data-board]{position:relative;padding-top:56px;box-sizing:border-box;overflow:hidden}
.cw [data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.cw [data-board] > canvas{display:block;max-width:100%;height:auto}

/* Hotbar senjata: bilah overlay di bagian bawah board, gaya Minecraft. */
.cw-hotbar{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:2;display:flex;gap:6px;max-width:calc(100% - 20px);padding:10px 6px 6px;border:1px solid var(--gui-line);border-radius:12px;background:color-mix(in srgb,var(--gui-surface) 86%,transparent);box-shadow:0 8px 24px rgba(0,0,0,.35);backdrop-filter:blur(6px);overflow:visible}
.cw-hotbar .cw-slot{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:64px;height:64px;flex:none;padding:4px;border:2px solid var(--gui-line);border-radius:8px;background:var(--gui-surface-soft);color:var(--gui-ink);cursor:pointer;transition:border-color .12s,transform .12s,background .12s}
.cw-hotbar .cw-slot:hover:not(:disabled){border-color:var(--gui-accent)}
.cw-hotbar .cw-slot.on{border-color:var(--gui-accent);background:var(--gui-accent-soft);transform:translateY(-4px);box-shadow:0 0 0 2px color-mix(in srgb,var(--gui-accent) 35%,transparent)}
.cw-hotbar .cw-slot:disabled{opacity:.45;cursor:not-allowed}
.cw-hotbar .cw-slot-key{position:absolute;top:2px;left:4px;font:700 9px/1 ui-monospace,monospace;color:var(--gui-muted)}
.cw-hotbar .cw-slot-icon{font-size:22px;line-height:1}
.cw-hotbar .cw-slot-name{font:700 8px/1 ui-monospace,monospace;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap;color:var(--gui-ink);max-width:56px;overflow:hidden;text-overflow:ellipsis}
.cw-hotbar .cw-slot-ammo{position:absolute;right:4px;bottom:3px;font:700 9px/1 ui-monospace,monospace;color:var(--gui-amber)}

/* Tabs kategori senjata: di atas hotbar, tetap di bawah overlay modal. */
.cw-tabs{position:absolute;left:50%;bottom:92px;transform:translateX(-50%);z-index:2;display:flex;gap:2px;padding:4px 8px;border:1px solid var(--gui-line);border-radius:8px;background:color-mix(in srgb,var(--gui-surface) 86%,transparent);backdrop-filter:blur(6px);flex-wrap:wrap;justify-content:center;max-width:calc(100% - 20px)}
.cw-tab{width:28px;height:28px;border:1px solid var(--gui-line);background:var(--gui-surface-soft);color:var(--gui-ink);border-radius:4px;cursor:pointer;font:700 11px/1 ui-monospace,monospace;transition:border-color .12s,background .12s,color .12s}
.cw-tab:hover{border-color:var(--gui-accent);color:var(--gui-accent)}
.cw-tab.on{border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent)}

/* Team turn highlight */
.cw-team[data-team="0"].turn{background:color-mix(in srgb,#f97316 18%,var(--gui-surface));border-color:#f97316}
.cw-team[data-team="1"].turn{background:color-mix(in srgb,#0d9488 18%,var(--gui-surface));border-color:#0d9488}

/* Touch pad actions */
.cw [data-pad] .cw-fire{background:color-mix(in srgb,var(--gui-red) 18%,var(--gui-surface));border-color:var(--gui-red);color:var(--gui-red);font-weight:700}
.cw [data-pad] [data-weapons]{background:color-mix(in srgb,var(--gui-accent) 14%,var(--gui-surface));border-color:var(--gui-accent);color:var(--gui-accent)}

@media (max-width:640px){
  .cw [data-board]{padding-top:48px}
  .cw .gui-info .cw-chip{padding:3px 6px;font-size:9px}
  .cw .gui-info .cw-chip .cw-bar{width:34px}
  .cw-hotbar{bottom:8px;gap:3px;padding:4px}
  .cw-hotbar .cw-slot{width:46px;height:52px}
  .cw-hotbar .cw-slot-icon{font-size:18px}
  .cw-hotbar .cw-slot-name{font-size:7px;max-width:40px}
  .cw-tabs{bottom:72px;padding:3px 6px;gap:2px}
  .cw-tab{width:24px;height:24px;font-size:9px}
}
`;


export const META = {
    id: "cats-wars",
    name: "Cats Wars Enhanced",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Kucing vs kucing dengan 60+ senjata, visual 3D, dan efek spektakuler!",
    art: '<svg viewBox="0 0 48 48"><defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbbf24"/><stop offset="1" stop-color="#f97316"/></linearGradient></defs><path d="M9 22 11 6l11 7h4l11-7 2 16v8c0 9-8 14-15 14S9 39 9 30z" fill="url(#g1)"/><circle cx="18" cy="26" r="2.8" fill="#0f172a"/><circle cx="30" cy="26" r="2.8" fill="#0f172a"/><circle cx="19" cy="25" r="0.8" fill="#fff"/><circle cx="31" cy="25" r="0.8" fill="#fff"/><path d="M22 32h4l-2 3z" fill="#f97316"/></svg>',
    bg: ["#fdba74", "#f97316"],
    bestKey: "catsWarsWins",
};

const W = 960, H = 540, WL = H - 30, DT = 1 / 60, G = 0.2;
const TEAMS = [
    { n: "Oranye", c: "#f97316", c2: "#ea580c" },
    { n: "Teal", c: "#0d9488", c2: "#0f766e" },
];

// SENJATA LENGKAP - Semua dari list yang diberikan
const WEAPONS = [
    // ===== LINE 1: Roket & Peluru Kendali =====
    { id: "bazooka", n: "Bazoka", i: "🚀", ammo: -1, line: 1, cat: "projectile", desc: "Roket yang terpengaruh angin" },
    { id: "homing_missile", n: "Homing Missile", i: "🎯", ammo: 2, line: 1, cat: "homing", desc: "Peluru kendali yang mengejar target" },
    { id: "mortar", n: "Mortar", i: "💥", ammo: 2, line: 1, cat: "mortar", desc: "Misil yang meledak jadi mini-bombs" },
    { id: "homing_pigeon", n: "Homing Pigeon", i: "🐦", ammo: 2, line: 1, cat: "homing_power", desc: "Merpati homing yang lebih kuat" },
    { id: "sheep_launcher", n: "Sheep Launcher", i: "🐑", ammo: 3, line: 1, cat: "sheep_launch", desc: "Luncurkan domba, tekan SPASI untuk ledakkan" },

    // ===== LINE 2: Granat & Melee =====
    { id: "grenade", n: "Grenade", i: "💣", ammo: 5, line: 2, cat: "thrown", desc: "Granat, meledak setelah 3 detik" },
    { id: "cluster_grenade", n: "Cluster Grenade", i: "🧨", ammo: 3, line: 2, cat: "cluster", desc: "Meledak jadi granat-granat kecil" },
    { id: "banana", n: "Banana", i: "🍌", ammo: 2, line: 2, cat: "banana", desc: "Bom pisang kuat, meledak jadi pisang kecil" },
    { id: "battleaxe", n: "Battleaxe", i: "🪓", ammo: -1, line: 2, cat: "melee", desc: "Senjata melee jarak dekat" },
    { id: "earthquake", n: "Earthquake", i: "🌋", ammo: 2, line: 2, cat: "earthquake", desc: "Guncang semua kucing di peta" },

    // ===== LINE 3: Senjata Api =====
    { id: "shotgun", n: "Shotgun", i: "🔫", ammo: 6, line: 3, cat: "firearm", shots: 2, dmg: 25, desc: "2 tembakan, 25 damage" },
    { id: "pistol", n: "Pistol", i: "🔫", ammo: 8, line: 3, cat: "firearm", shots: 6, dmg: 3, desc: "6 tembakan, 3 damage" },
    { id: "uzi", n: "Uzi", i: "🔫", ammo: 4, line: 3, cat: "firearm", shots: 8, dmg: 5, desc: "8 tembakan cepat, 5 damage" },
    { id: "minigun", n: "Minigun", i: "⚙️", ammo: 2, line: 3, cat: "firearm", shots: 15, dmg: 4, desc: "15 tembakan brutal" },
    { id: "bow", n: "Bow", i: "🏹", ammo: 6, line: 3, cat: "firearm", shots: 2, dmg: 15, desc: "Panah medieval, 2 tembakan 15 damage" },

    // ===== LINE 4: Melee & Dorongan =====
    { id: "punch", n: "Punch", i: "👊", ammo: -1, line: 4, cat: "melee_push", desc: "Pukul dan dorong ke atas" },
    { id: "dragon_ball", n: "Dragon Ball", i: "🐉", ammo: 3, line: 4, cat: "melee_strong", desc: "Dorongan kuat, mudah buang ke air" },
    { id: "kamikaze", n: "Kamikaze", i: "☠️", ammo: 1, line: 4, cat: "suicide_dir", desc: "Terbang 8 arah lalu meledak" },
    { id: "suicide_bomb", n: "Suicide Bomb", i: "💀", ammo: 2, line: 4, cat: "suicide_poison", desc: "Meledak, racuni lawan" },
    { id: "pusher", n: "Pusher", i: "👉", ammo: -1, line: 4, cat: "push_light", desc: "Dorongan kecil" },

    // ===== LINE 5: Bom Pasif & Walker =====
    { id: "dynamite", n: "Dynamite", i: "🧨", ammo: 2, line: 5, cat: "placed", desc: "Taruh dinamit, lari!" },
    { id: "mine", n: "Mine", i: "💣", ammo: 3, line: 5, cat: "placed_delay", desc: "Ranjau, meledak saat diinjak" },
    { id: "sheep", n: "Sheep", i: "🐑", ammo: 3, line: 5, cat: "walker", desc: "Domba berjalan, tekan SPASI untuk ledakkan" },
    { id: "super_sheep", n: "Super Sheep", i: "🦸", ammo: 2, line: 5, cat: "flyer", desc: "Domba terbang yang bisa dikontrol" },
    { id: "mole_bomb", n: "Mole Bomb", i: "🦔", ammo: 2, line: 5, cat: "digger", desc: "Tikus yang gali tanah" },

    // ===== LINE 6: Serangan Udara =====
    { id: "airstrike", n: "Air Strike", i: "✈️", ammo: 2, line: 6, cat: "air", desc: "Misil udara" },
    { id: "napalm", n: "Napalm Strike", i: "🔥", ammo: 2, line: 6, cat: "air_fire", desc: "Serangan api, terpengaruh angin" },
    { id: "postal_strike", n: "Postal Strike", i: "📬", ammo: 2, line: 6, cat: "air_paper", desc: "Kertas meledak dari udara" },
    { id: "mine_rain", n: "Mine Rain", i: "💣", ammo: 2, line: 6, cat: "air_mines", desc: "Hujan ranjang yang memantul" },
    { id: "mole_squad", n: "Mole Squadron", i: "🦔", ammo: 2, line: 6, cat: "air_moles", desc: "Pasukan tikus penggali" },

    // ===== LINE 7: Utilitas =====
    { id: "blowtorch", n: "Blowtorch", i: "🔥", ammo: 3, line: 7, cat: "utility_dig", desc: "Hancurkan tanah untuk lewat" },
    { id: "drill", n: "Drill", i: "⚒️", ammo: 3, line: 7, cat: "utility_hide", desc: "Gali lubang untuk sembunyi" },
    { id: "beam", n: "Beam", i: "🌉", ammo: 3, line: 7, cat: "utility_bridge", desc: "Pasang jembatan" },
    { id: "baseball_bat", n: "Baseball Bat", i: "🏏", ammo: -1, line: 7, cat: "melee_knockback", desc: "Pukul kuat, kadang home run" },
    { id: "triple_beam", n: "Triple Beam", i: "🌉", ammo: 2, line: 7, cat: "utility_bridge3", desc: "3 jembatan sekaligus" },

    // ===== LINE 8: Mobilitas =====
    { id: "rope", n: "Rope", i: "🪢", ammo: 5, line: 8, cat: "utility_rope", desc: "Tali untuk berayun" },
    { id: "bungee", n: "Bungee", i: "🪂", ammo: 3, line: 8, cat: "utility_bungee", desc: "Tali elastis anti jatuh" },
    { id: "parachute", n: "Parachute", i: "🪂", ammo: 3, line: 8, cat: "utility_parachute", desc: "Parasut penyelamat" },
    { id: "teleport", n: "Teleport", i: "✨", ammo: 2, line: 8, cat: "utility_teleport", desc: "Pindah ke mana saja" },
    { id: "scales", n: "Scales of Justice", i: "⚖️", ammo: 1, line: 8, cat: "utility_scales", desc: "Tukar HP dengan lawan" },

    // ===== LINE 9: Senjata Spesial =====
    { id: "super_banana", n: "Super Banana", i: "🍌", ammo: 2, line: 9, cat: "banana_manual", desc: "Pisang yang kamu kontrol ledakannya" },
    { id: "holy_grenade", n: "Holy Grenade", i: "✝️", ammo: 1, line: 9, cat: "thrown_holy", desc: "Granat suci yang sangat kuat" },
    { id: "flamethrower", n: "Flamethrower", i: "🔥", ammo: 3, line: 9, cat: "flame", desc: "Penyembur api" },
    { id: "salvation_army", n: "Salvation Army", i: "🥁", ammo: 1, line: 9, cat: "walker_music", desc: "Berang-berang pemain musik" },
    { id: "mb_bomb", n: "MB Bomb", i: "💣", ammo: 1, line: 9, cat: "bomb_giant", desc: "Bom raksasa terpengaruh angin" },

    // ===== LINE 10: Senjata Eksotis =====
    { id: "gasoline", n: "Gasoline Pump", i: "⛽", ammo: 2, line: 10, cat: "fire_long", desc: "Api yang bertahan lama" },
    { id: "skunk", n: "Skunk", i: "🦨", ammo: 2, line: 10, cat: "walker_stink", desc: "Sigung yang bikin sakit" },
    { id: "ming_vase", n: "Ming Vase", i: "🏺", ammo: 2, line: 10, cat: "glass_bomb", desc: "Meledak jadi pecahan kaca" },
    { id: "cattle_attack", n: "Cattle Attack", i: "🐄", ammo: 2, line: 10, cat: "air_cattle", desc: "Serangan sapi terbang berapi" },
    { id: "carpet_bomb", n: "Carpet Bomb", i: "🌯", ammo: 2, line: 10, cat: "air_burritos", desc: "Hujan burrito merah" },

    // ===== LINE 11: Senjata Pamungkas =====
    { id: "mad_cow", n: "Mad Cow", i: "🐄", ammo: 2, line: 11, cat: "herd", desc: "1-5 sapi gila yang meledak" },
    { id: "old_lady", n: "Old Lady", i: "👵", ammo: 2, line: 11, cat: "walker_granny", desc: "Nenek berjalan yang meledak" },
    { id: "concrete_donkey", n: "Concrete Donkey", i: "🫏", ammo: 1, line: 11, cat: "air_donkey", desc: "Keledai beton raksasa dari langit" },
    { id: "nuke_test", n: "Nuke Test", i: "☢️", ammo: 1, line: 11, cat: "nuke", desc: "MEGA senjata, racuni semua" },
    { id: "armageddon", n: "Armageddon", i: "💀", ammo: 1, line: 11, cat: "armageddon", desc: "Hujan bom yang hancurkan 80% peta" },

    // ===== LINE 12: Utilitas & Spesial =====
    { id: "skip", n: "Skip Turn", i: "⏭️", ammo: -1, line: 12, cat: "utility_skip", desc: "Lewati giliran" },
    { id: "surrender", n: "Surrender", i: "🏳️", ammo: -1, line: 12, cat: "utility_surrender", desc: "Menyerah" },
    { id: "select_worm", n: "Select Cat", i: "🔄", ammo: -1, line: 12, cat: "utility_switch", desc: "Ganti kucing aktif" },
    { id: "freeze", n: "Freeze", i: "❄️", ammo: 2, line: 12, cat: "utility_freeze", desc: "Bekukan diri, immune damage" },
    { id: "magic_bullet", n: "Magic Bullet", i: "✨", ammo: 1, line: 12, cat: "homing_magic", desc: "Peluru sihir homing yang sangat kuat" },
];

const WEAPON_CATEGORIES = {
    "Roket & Peluru": [0, 1, 2, 3, 4],
    "Granat & Bom": [5, 6, 7, 8, 9],
    "Senjata Api": [10, 11, 12, 13, 14],
    "Melee": [15, 16, 17, 18, 19],
    "Walker": [20, 21, 22, 23, 24],
    "Air Strike": [25, 26, 27, 28, 29],
    "Utilitas": [30, 31, 32, 33, 34],
    "Mobilitas": [35, 36, 37, 38, 39],
    "Spesial": [40, 41, 42, 43, 44],
    "Eksotis": [45, 46, 47, 48, 49],
    "Pamungkas": [50, 51, 52, 53, 54],
    "Lainnya": [55, 56, 57, 58, 59],
};

// ============= CAMPAIGN: 100 LEVEL HANDCRAFTED + ENDLESS 101+ =============
// Mekanik Arcade: tiap level = skenario battle terkurasi (terrain seed, loadout
// musuh, parameter AI) dengan target giliran. Level 101+ memakai generator endless.
const CAMPAIGN_LEVELS = 100;
const CAMPAIGN_KEY = "catsWarsCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_MAX = 99999;
// Progres lama (win count vs bot) tidak dipakai lagi oleh campaign predefined.
// META.bestKey masih bernama key lama; nilainya di-reset lalu diisi ulang dengan
// best level campaign supaya statistik launcher tetap berupa angka.
const LEGACY_PROGRESS_KEYS = ["catsWarsWins", "catsWarsLevel", "catsWarsProgress"];

function purgeLegacyProgress() {
    for (const key of LEGACY_PROGRESS_KEYS) {
        try { localStorage.removeItem(key); } catch (_) { }
    }
}

function loadCampaignProgress() {
    purgeLegacyProgress();
    let progress = { schema: CAMPAIGN_SCHEMA, unlocked: 1, best: 0 };
    try {
        const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
        if (raw && raw.schema === CAMPAIGN_SCHEMA) {
            progress = {
                schema: CAMPAIGN_SCHEMA,
                unlocked: Math.max(1, Math.min(CAMPAIGN_MAX, parseInt(raw.unlocked, 10) || 1)),
                best: Math.max(0, Math.min(CAMPAIGN_MAX, parseInt(raw.best, 10) || 0)),
            };
        }
    } catch (_) { }
    try { localStorage.setItem(META.bestKey, String(progress.best)); } catch (_) { }
    return progress;
}

function saveCampaignProgress(progress) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
            schema: CAMPAIGN_SCHEMA,
            unlocked: Math.max(1, Math.min(CAMPAIGN_MAX, progress.unlocked | 0)),
            best: Math.max(0, Math.min(CAMPAIGN_MAX, progress.best | 0)),
        }));
        localStorage.setItem(META.bestKey, String(Math.max(0, progress.best | 0)));
    } catch (_) { }
}

// Shape level: terrain seed + cuaca, loadout musuh (HP & amunisi), parameter AI,
// dan target giliran pemain. Semua data statis di file ini.
const lvl = (name, seed, cats, time, diff, enemyHp, turns, enemyAmmo = {}, weather = "clear") => ({
    name, seed, cats, time, diff, enemyHp, target: { turns }, enemyAmmo, weather,
});

const LEVELS = [
    // 1-10 · Lembah Pertama
    lvl("Lembah Pertama", 1101, 1, 60, "easy", 60, 14),
    lvl("Angin Pagi", 1102, 1, 55, "easy", 65, 14),
    lvl("Dua Bukit", 1103, 1, 55, "easy", 70, 15, { grenade: 1 }),
    lvl("Hujan Pertama", 1104, 1, 50, "easy", 75, 15, {}, "rain"),
    lvl("Jembatan Runtuh", 1105, 1, 50, "easy", 80, 16, { dynamite: 1 }),
    lvl("Kucing Kembar", 1106, 2, 50, "easy", 70, 20),
    lvl("Lembah Senja", 1107, 2, 45, "easy", 75, 20, { mortar: 1 }),
    lvl("Salju Tipis", 1108, 2, 45, "easy", 80, 21, {}, "snow"),
    lvl("Ranjau Kucing", 1109, 2, 40, "easy", 85, 21, { mine: 1 }),
    lvl("Bos Lembah", 1110, 2, 40, "easy", 100, 22, { shotgun: 1, dynamite: 1 }, "rain"),

    // 11-20 · Hutan Berkabut
    lvl("Hutan Kabut", 1201, 2, 50, "easy", 85, 22, {}, "rain"),
    lvl("Akar Tua", 1202, 2, 50, "easy", 90, 22, { mortar: 1 }),
    lvl("Sarang Lebah", 1203, 2, 45, "easy", 95, 23, { punch: 1 }),
    lvl("Sungai Deras", 1204, 2, 45, "medium", 95, 23),
    lvl("Kabut Tebal", 1205, 2, 45, "medium", 100, 24, { homing_missile: 1 }, "rain"),
    lvl("Puncak Pohon", 1206, 3, 45, "medium", 95, 28),
    lvl("Badai Daun", 1207, 3, 40, "medium", 100, 28, { shotgun: 1 }, "rain"),
    lvl("Gua Lumut", 1208, 3, 40, "medium", 105, 29, { mine: 1 }),
    lvl("Penjaga Hutan", 1209, 3, 40, "medium", 110, 29, { airstrike: 1 }),
    lvl("Bos Hutan", 1210, 3, 35, "medium", 120, 30, { homing_missile: 1, dynamite: 1 }, "rain"),

    // 21-30 · Gunung Salju
    lvl("Lereng Salju", 1301, 3, 40, "medium", 105, 29, {}, "snow"),
    lvl("Es Rapuh", 1302, 3, 40, "medium", 110, 29, { grenade: 2 }, "snow"),
    lvl("Gua Kristal", 1303, 3, 35, "medium", 110, 30, { mortar: 2 }),
    lvl("Longsor", 1304, 3, 35, "medium", 115, 30, { dynamite: 2 }),
    lvl("Jembatan Es", 1305, 3, 35, "medium", 115, 31, {}, "snow"),
    lvl("Angin Gunung", 1306, 3, 35, "medium", 120, 31, { homing_missile: 2 }, "snow"),
    lvl("Puncak Beku", 1307, 4, 35, "medium", 115, 35, {}, "snow"),
    lvl("Avalanche", 1308, 4, 30, "medium", 120, 35, { airstrike: 1 }, "snow"),
    lvl("Sarang Yeti", 1309, 4, 30, "medium", 125, 36, { shotgun: 2 }),
    lvl("Bos Gunung", 1310, 4, 30, "hard", 135, 36, { mortar: 2, airstrike: 1 }, "snow"),

    // 31-40 · Gurun Panas
    lvl("Pasir Panas", 1401, 3, 35, "medium", 120, 32),
    lvl("Oasis Tipu", 1402, 3, 35, "medium", 125, 32, { grenade: 2 }),
    lvl("Piramida Kecil", 1403, 3, 30, "medium", 125, 33, { dynamite: 2 }),
    lvl("Angin Gurun", 1404, 4, 30, "medium", 130, 37),
    lvl("Kota Hantu", 1405, 4, 30, "hard", 130, 37, { homing_pigeon: 1 }),
    lvl("Sumur Tua", 1406, 4, 30, "hard", 135, 38, { airstrike: 1 }),
    lvl("Karavan Liar", 1407, 4, 30, "hard", 135, 38, { shotgun: 2 }),
    lvl("Badai Pasir", 1408, 4, 25, "hard", 140, 39, { napalm: 1 }),
    lvl("Penjaga Piramida", 1409, 4, 25, "hard", 140, 39, { holy_grenade: 1 }),
    lvl("Bos Gurun", 1410, 4, 25, "hard", 150, 40, { dragon_ball: 1, airstrike: 1 }),

    // 41-50 · Kota Neon
    lvl("Gang Neon", 1501, 3, 30, "hard", 135, 36, {}, "rain"),
    lvl("Atap Kota", 1502, 4, 30, "hard", 140, 40, { mortar: 2 }, "rain"),
    lvl("Pasar Malam", 1503, 4, 30, "hard", 140, 40, { dynamite: 2 }),
    lvl("Menara Jam", 1504, 4, 28, "hard", 145, 41, { homing_missile: 2 }),
    lvl("Hujan Neon", 1505, 4, 28, "hard", 145, 41, {}, "rain"),
    lvl("Bawah Tanah", 1506, 4, 28, "hard", 150, 42, { mine: 2 }),
    lvl("Balap Atap", 1507, 4, 28, "hard", 150, 42, { shotgun: 3 }),
    lvl("Alarm Merah", 1508, 5, 28, "hard", 145, 46, { airstrike: 2 }, "rain"),
    lvl("Bos Mafia", 1509, 5, 25, "hard", 150, 46, { holy_grenade: 1, dragon_ball: 1 }, "rain"),
    lvl("Bos Kota", 1510, 5, 25, "hard", 160, 47, { super_banana: 1, airstrike: 1 }, "rain"),

    // 51-60 · Pelabuhan Badai
    lvl("Dermaga Basah", 1601, 4, 28, "hard", 145, 42, {}, "rain"),
    lvl("Kapal Karam", 1602, 4, 28, "hard", 150, 42, { mortar: 2 }, "rain"),
    lvl("Mercusuar", 1603, 4, 26, "hard", 150, 43, { homing_pigeon: 2 }, "rain"),
    lvl("Badai Laut", 1604, 5, 26, "hard", 155, 48, {}, "rain"),
    lvl("Hiu Galak", 1605, 5, 26, "hard", 155, 48, { dynamite: 3 }, "rain"),
    lvl("Pelabuhan Tua", 1606, 5, 26, "hard", 160, 49, { napalm: 2 }),
    lvl("Ranjau Laut", 1607, 5, 26, "hard", 160, 49, { mine: 3 }, "rain"),
    lvl("Kraken", 1608, 5, 24, "hard", 165, 50, { airstrike: 2 }, "rain"),
    lvl("Bos Admiral", 1609, 5, 24, "hard", 165, 50, { holy_grenade: 1, shotgun: 3 }, "rain"),
    lvl("Bos Pelabuhan", 1610, 5, 24, "hard", 175, 51, { dragon_ball: 2, airstrike: 2 }, "rain"),

    // 61-70 · Ruang Angkasa
    lvl("Orbit Rendah", 1701, 4, 26, "hard", 155, 46),
    lvl("Bulan Retak", 1702, 4, 26, "hard", 160, 46, { homing_missile: 2 }),
    lvl("Stasiun Tua", 1703, 4, 24, "hard", 160, 47, { mortar: 3 }),
    lvl("Hujan Meteor", 1704, 5, 24, "hard", 165, 52, { airstrike: 2 }),
    lvl("Alien Kecil", 1705, 5, 24, "hard", 165, 52, { shotgun: 3 }),
    lvl("Lubang Hitam", 1706, 5, 24, "hard", 170, 53, { mine_rain: 1 }),
    lvl("Nebula Neon", 1707, 5, 24, "hard", 170, 53),
    lvl("Kapal Induk", 1708, 5, 22, "hard", 175, 54, { airstrike: 2, napalm: 2 }),
    lvl("Bos Robot", 1709, 5, 22, "hard", 175, 54, { dragon_ball: 2, holy_grenade: 1 }),
    lvl("Bos Galaksi", 1710, 5, 22, "hard", 185, 55, { concrete_donkey: 1, airstrike: 2 }),

    // 71-80 · Dunia Mimpi
    lvl("Awan Gula", 1801, 5, 24, "hard", 165, 50),
    lvl("Hutan Permen", 1802, 5, 24, "hard", 170, 50, { dynamite: 3 }),
    lvl("Kastil Pasir", 1803, 5, 22, "hard", 170, 51, { mortar: 3 }),
    lvl("Danau Cermin", 1804, 5, 22, "hard", 175, 52, { homing_pigeon: 2 }, "rain"),
    lvl("Kucing Tidur", 1805, 5, 22, "hard", 175, 52, {}, "snow"),
    lvl("Mimpi Buruk", 1806, 5, 22, "hard", 180, 53, { napalm: 2 }, "rain"),
    lvl("Menara Mimpi", 1807, 5, 22, "hard", 180, 53, { airstrike: 2 }),
    lvl("Bayangan Raksasa", 1808, 5, 20, "hard", 185, 54, { holy_grenade: 2 }),
    lvl("Bos Mimpi", 1809, 5, 20, "hard", 185, 54, { dragon_ball: 2, airstrike: 2 }, "snow"),
    lvl("Bos Malam", 1810, 5, 20, "hard", 195, 55, { concrete_donkey: 1, nuke_test: 1 }, "rain"),

    // 81-90 · Dapur Neraka
    lvl("Panci Panas", 1901, 5, 22, "hard", 175, 54),
    lvl("Pisau Tajam", 1902, 5, 22, "hard", 180, 54, { shotgun: 4 }),
    lvl("Oven Raksasa", 1903, 5, 20, "hard", 180, 55, { napalm: 3 }),
    lvl("Hujan Minyak", 1904, 6, 20, "hard", 185, 60, {}, "rain"),
    lvl("Kucing Manja", 1905, 6, 20, "hard", 185, 60, { cluster_grenade: 2 }),
    lvl("Tulang Ikan", 1906, 6, 20, "hard", 190, 61, { mine: 3 }),
    lvl("Api Unggun", 1907, 6, 20, "hard", 190, 61, { airstrike: 3 }, "rain"),
    lvl("Bos Koki", 1908, 6, 18, "hard", 195, 62, { holy_grenade: 2 }),
    lvl("Bos Dapur", 1909, 6, 18, "hard", 200, 62, { dragon_ball: 2, napalm: 2 }),
    lvl("Bos Neraka", 1910, 6, 18, "hard", 210, 63, { concrete_donkey: 1, airstrike: 3 }, "rain"),

    // 91-100 · Menara Akhir
    lvl("Tangga Pertama", 2001, 6, 20, "hard", 190, 58),
    lvl("Lorong Sempit", 2002, 6, 20, "hard", 195, 58, { mortar: 4 }),
    lvl("Cermin Retak", 2003, 6, 18, "hard", 200, 59, { homing_missile: 3 }),
    lvl("Angin Puncak", 2004, 6, 18, "hard", 205, 60, {}, "snow"),
    lvl("Penjaga Menara", 2005, 6, 18, "hard", 210, 60, { airstrike: 3 }),
    lvl("Bayangan Kucing", 2006, 6, 16, "hard", 215, 61, { holy_grenade: 2 }),
    lvl("Hujan Bintang", 2007, 6, 16, "hard", 220, 61, { napalm: 3 }, "rain"),
    lvl("Raja Kucing", 2008, 6, 16, "hard", 230, 62, { dragon_ball: 3, airstrike: 3 }),
    lvl("Gerbang Akhir", 2009, 6, 15, "hard", 240, 64, { concrete_donkey: 2, holy_grenade: 2 }),
    lvl("Kucing Terakhir", 2010, 6, 15, "hard", 260, 66, { nuke_test: 1, armageddon: 1, airstrike: 3, dragon_ball: 3 }, "rain"),
].map((level, i) => ({ ...level, id: i + 1 }));

function generateEndlessLevel(n) {
    const levelNum = Math.max(101, n | 0);
    const i = levelNum - 101;
    const r = mkRng((levelNum * 2654435761) >>> 0);
    const cats = clamp(2 + Math.floor(i / 15), 2, 5);
    const tier = Math.floor(i / 10);
    const enemyHp = Math.min(320, 160 + Math.floor(i * 2.2));
    const turns = 40 + cats * 4 + Math.min(24, Math.floor(i / 5));
    const weather = ["clear", "rain", "snow"][i % 3];
    const seed = ((levelNum * 1664525 + 1013904223) >>> 0) % 2000000000 + 1;
    const pool = ["mortar", "shotgun", "dynamite", "airstrike", "dragon_ball", "homing_missile", "holy_grenade", "napalm"];
    const enemyAmmo = {};
    const picks = 1 + Math.min(5, Math.floor(i / 8));
    for (let k = 0; k < picks; k++) {
        const id = pool[Math.floor(r() * pool.length)];
        enemyAmmo[id] = (enemyAmmo[id] || 0) + 1;
    }
    return {
        id: levelNum, name: `Endless ${levelNum}`, seed, cats,
        time: Math.max(15, 22 - Math.floor(i / 20)), diff: "hard", enemyHp,
        target: { turns }, enemyAmmo, weather, endless: true, tier,
    };
}

function getLevelDef(n) {
    const levelNum = Math.max(1, n | 0);
    if (levelNum <= CAMPAIGN_LEVELS) return LEVELS[levelNum - 1];
    return generateEndlessLevel(levelNum);
}

// Kill feed system
const killFeed = [];
function addToKillFeed(killer, victim, weapon) {
    killFeed.push({
        killer: killer.name,
        killerTeam: killer.team,
        victim: victim.name,
        victimTeam: victim.team,
        weapon: WEAPONS[weapon]?.n || "Unknown",
        time: performance.now()
    });
    if (killFeed.length > 5) killFeed.shift();
}

// Draw kill feed
function drawKillFeed(g, T) {
    const now = performance.now();
    const visible = killFeed.filter(k => now - k.time < 5000);

    g.save();
    g.font = "bold 12px system-ui,sans-serif";
    g.textAlign = "right";

    visible.forEach((k, i) => {
        const alpha = Math.min(1, (5000 - (now - k.time)) / 1000);
        g.globalAlpha = alpha;

        const y = 60 + i * 20;
        const text = `${k.killer} [${k.weapon}] ${k.victim}`;

        // Background
        const tw = g.measureText(text).width + 20;
        g.fillStyle = "rgba(0,0,0,0.6)";
        g.fillRect(W - tw - 10, y - 12, tw, 18);

        // Text
        g.fillStyle = TEAMS[k.killerTeam].c;
        g.fillText(k.killer, W - tw / 2 - 30, y);
        g.fillStyle = "#fff";
        g.fillText(`[${k.weapon}]`, W - tw / 2, y);
        g.fillStyle = TEAMS[k.victimTeam].c;
        g.fillText(k.victim, W - 15, y);
    });

    g.restore();
}

const NAMES = ["Mochi", "Luna", "Oreo", "Simba", "Milo", "Nala", "Tiger", "Kiki", "Boba", "Coco", "Felix", "Pixel", "Ziggy", "Momo", "Garfy", "Whiskers", "Shadow", "Storm", "Blaze", "Frost"];

// ============= UTILITY FUNCTIONS =============
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const mkRng = (s) => () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rndSeed = () => (Math.random() * 1e9) | 0;

// ============= VISUAL EFFECTS SYSTEM =============
class EffectsSystem {
    constructor() {
        this.particles = [];
        this.rings = [];
        this.trails = [];
        this.screenShake = { x: 0, y: 0, intensity: 0 };
        this.glowSources = [];
        this.textPopups = [];
    }

    shake(intensity = 5) {
        this.screenShake.intensity = Math.max(this.screenShake.intensity, intensity);
    }

    addGlow(x, y, radius, color, duration = 0.5) {
        this.glowSources.push({ x, y, radius, color, life: duration, maxLife: duration });
    }

    addTextPopup(x, y, text, color = "#fff", size = 16) {
        this.textPopups.push({ x, y, text, color, size, life: 1.5, vy: -1 });
    }

    explosion(x, y, radius, intensity = 1) {
        this.shake(radius * 0.15 * intensity);
        this.addGlow(x, y, radius * 2, "#ff6600", 0.4);
        this.rings.push({ x, y, r: radius * 0.5, maxR: radius * 2, life: 1, color: "#ff4400" });
        this.rings.push({ x, y, r: radius * 0.3, maxR: radius * 1.5, life: 0.8, color: "#ffaa00" });

        // Particles
        const count = Math.floor(20 * intensity + radius * 0.5);
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 2 + Math.random() * 8 * intensity;
            const colors = ["#ff4400", "#ff6600", "#ffaa00", "#ffcc00", "#333333"];
            this.particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - Math.random() * 3,
                life: 0.5 + Math.random() * 1,
                maxLife: 0.5 + Math.random() * 1,
                size: 2 + Math.random() * 4,
                color: colors[Math.floor(Math.random() * colors.length)],
                gravity: 0.15 + Math.random() * 0.1,
                type: "fire"
            });
        }
        // Debris
        for (let i = 0; i < Math.floor(8 * intensity); i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 1 + Math.random() * 5;
            this.particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 2 - Math.random() * 4,
                life: 1 + Math.random() * 1.5,
                maxLife: 1 + Math.random() * 1.5,
                size: 1 + Math.random() * 2,
                color: "#666",
                gravity: 0.2,
                type: "debris",
                rot: Math.random() * Math.PI * 2,
                rotSpeed: (Math.random() - 0.5) * 0.3
            });
        }
    }

    splash(x, y) {
        for (let i = 0; i < 15; i++) {
            const angle = -Math.PI * Math.random();
            const speed = 2 + Math.random() * 4;
            this.particles.push({
                x, y: y - 2,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 0.6 + Math.random() * 0.4,
                maxLife: 0.6 + Math.random() * 0.4,
                size: 2 + Math.random() * 3,
                color: Math.random() > 0.5 ? "#38bdf8" : "#7dd3fc",
                gravity: 0.2,
                type: "water"
            });
        }
    }

    hit(x, y) {
        this.shake(2);
        for (let i = 0; i < 8; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 2 + Math.random() * 3;
            this.particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 0.4 + Math.random() * 0.3,
                maxLife: 0.4 + Math.random() * 0.3,
                size: 2 + Math.random() * 2,
                color: Math.random() > 0.5 ? "#ef4444" : "#fca5a5",
                gravity: 0.1,
                type: "hit"
            });
        }
    }

    trail(x, y, color = "#fff", size = 3) {
        this.trails.push({ x, y, life: 0.4, color, size });
    }

    pickup(x, y) {
        this.addGlow(x, y, 20, "#22c55e", 0.5);
        for (let i = 0; i < 12; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 1 + Math.random() * 3;
            this.particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 2,
                life: 0.5 + Math.random() * 0.3,
                maxLife: 0.5 + Math.random() * 0.3,
                size: 2 + Math.random() * 2,
                color: "#4ade80",
                gravity: 0.05,
                type: "sparkle"
            });
        }
    }

    fire(x, y, direction = 1) {
        for (let i = 0; i < 5; i++) {
            const colors = ["#ff4400", "#ff6600", "#ffaa00", "#ff0000"];
            this.particles.push({
                x: x + direction * (5 + Math.random() * 15),
                y: y - 5 + (Math.random() - 0.5) * 10,
                vx: direction * (3 + Math.random() * 5),
                vy: (Math.random() - 0.5) * 2 - 1,
                life: 0.3 + Math.random() * 0.3,
                maxLife: 0.3 + Math.random() * 0.3,
                size: 3 + Math.random() * 4,
                color: colors[Math.floor(Math.random() * colors.length)],
                gravity: -0.05,
                type: "flame"
            });
        }
    }

    update(dt) {
        // Screen shake decay
        if (this.screenShake.intensity > 0) {
            this.screenShake.x = (Math.random() - 0.5) * this.screenShake.intensity * 2;
            this.screenShake.y = (Math.random() - 0.5) * this.screenShake.intensity * 2;
            this.screenShake.intensity *= 0.85;
            if (this.screenShake.intensity < 0.1) {
                this.screenShake.intensity = 0;
                this.screenShake.x = 0;
                this.screenShake.y = 0;
            }
        }

        // Particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += p.gravity || 0.1;
            p.vx *= 0.98;
            p.life -= dt;
            if (p.rot !== undefined) p.rot += p.rotSpeed;
            if (p.life <= 0) this.particles.splice(i, 1);
        }

        // Rings
        for (let i = this.rings.length - 1; i >= 0; i--) {
            const r = this.rings[i];
            r.r = lerp(r.r, r.maxR, 0.1);
            r.life -= dt * 2;
            if (r.life <= 0) this.rings.splice(i, 1);
        }

        // Trails
        for (let i = this.trails.length - 1; i >= 0; i--) {
            this.trails[i].life -= dt * 3;
            if (this.trails[i].life <= 0) this.trails.splice(i, 1);
        }

        // Glow
        for (let i = this.glowSources.length - 1; i >= 0; i--) {
            this.glowSources[i].life -= dt;
            if (this.glowSources[i].life <= 0) this.glowSources.splice(i, 1);
        }

        // Text popups
        for (let i = this.textPopups.length - 1; i >= 0; i--) {
            const t = this.textPopups[i];
            t.y += t.vy;
            t.vy *= 0.95;
            t.life -= dt;
            if (t.life <= 0) this.textPopups.splice(i, 1);
        }
    }

    draw(ctx) {
        // Trails
        for (const t of this.trails) {
            ctx.globalAlpha = t.life;
            ctx.fillStyle = t.color;
            ctx.beginPath();
            ctx.arc(t.x, t.y, t.size * t.life, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Glow sources
        for (const g of this.glowSources) {
            const alpha = g.life / g.maxLife;
            const grad = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.radius * alpha);
            grad.addColorStop(0, g.color + Math.floor(alpha * 180).toString(16).padStart(2, "0"));
            grad.addColorStop(1, g.color + "00");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(g.x, g.y, g.radius, 0, Math.PI * 2);
            ctx.fill();
        }

        // Rings
        for (const r of this.rings) {
            ctx.globalAlpha = r.life;
            ctx.strokeStyle = r.color;
            ctx.lineWidth = 3 * r.life;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // Particles
        for (const p of this.particles) {
            const alpha = p.life / p.maxLife;
            ctx.globalAlpha = alpha;

            if (p.type === "flame") {
                const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
                grad.addColorStop(0, p.color);
                grad.addColorStop(1, "transparent");
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size * 1.5, 0, Math.PI * 2);
                ctx.fill();
            } else if (p.type === "debris") {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot || 0);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
                ctx.restore();
            } else if (p.type === "sparkle") {
                ctx.fillStyle = p.color;
                ctx.beginPath();
                const s = p.size * alpha;
                ctx.moveTo(p.x, p.y - s);
                ctx.lineTo(p.x + s * 0.3, p.y - s * 0.3);
                ctx.lineTo(p.x + s, p.y);
                ctx.lineTo(p.x + s * 0.3, p.y + s * 0.3);
                ctx.lineTo(p.x, p.y + s);
                ctx.lineTo(p.x - s * 0.3, p.y + s * 0.3);
                ctx.lineTo(p.x - s, p.y);
                ctx.lineTo(p.x - s * 0.3, p.y - s * 0.3);
                ctx.closePath();
                ctx.fill();
            } else {
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.globalAlpha = 1;

        // Text popups
        for (const t of this.textPopups) {
            ctx.globalAlpha = Math.min(1, t.life);
            ctx.fillStyle = t.color;
            ctx.strokeStyle = "#000";
            ctx.lineWidth = 3;
            ctx.font = `bold ${t.size}px system-ui,sans-serif`;
            ctx.textAlign = "center";
            ctx.strokeText(t.text, t.x, t.y);
            ctx.fillText(t.text, t.x, t.y);
        }
        ctx.globalAlpha = 1;
    }
}

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"cats-wars"), GAME_CSS);
        const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
        const online = mode === "room" && Boolean(room);
        const playerIndex = online && !room.isHost ? 1 : 0;
        const isHost = !online || room.isHost;
        const sim = isHost;
        let roomData = room?.room || null;
        let state = null;

        const campaignProgress = loadCampaignProgress();
        const ui = { setup: isHost, help: false, cheat: false, pause: false, pad: false, muted: false, weaponMenu: false };
        const setup = {
            mode: online ? "room" : mode === "local" ? "local" : "ai",
            campaign: 1, level: campaignProgress.unlocked,
            diff: "medium", cats: 3, time: 30, seed: rndSeed(),
        };
        // Preview terrain level campaign pertama saat dibuka di mode bot.
        if (setup.mode === "ai" && setup.campaign === 1) setup.seed = getLevelDef(setup.level).seed;
        const cheats = { god: -1, inf: false, freeze: false, noWind: false, max: false, big: false, tp: false, nuke: false };

        const markHelpSeen = () => { try { localStorage.setItem("catsWarsHelpSeen", "1"); } catch (_) { } };
        let seenHelp = false;
        try { seenHelp = localStorage.getItem("catsWarsHelpSeen") === "1"; } catch (_) { }

        const effects = new EffectsSystem();

        const shell = createGameShell(root, {
            prefix: "cw",
            category: context.category || META.category,
            hud: {
                hiddenChips: ["wave", "hp"],
                keys: { level: "level", score: "alive0", best: "best" },
                values: { level: "1", alive0: "0", best: "0" },
            },
            info: [
                { raw: '<span class="gui-chip" data-status>Siap</span>' },
                { raw: '<span class="gui-chip cw-team" data-team="0"><i class="gui-dot" style="background:#f97316"></i>Oranye <span class="gui-bar"><i data-hud="hp0" style="background:#f97316"></i></span></span>' },
                { raw: '<span class="gui-chip cw-team" data-team="1"><i class="gui-dot" style="background:#0d9488"></i>Teal <b data-hud="alive1">0</b> <span class="gui-bar"><i data-hud="hp1" style="background:#0d9488"></i></span></span>' },
                { raw: '<span class="gui-chip">⏱️ <b data-hud="time">30</b>s</span>' },
                { raw: '<span class="gui-chip">💨 <b data-hud="wind">—</b></span>' },
                { raw: '<span class="gui-chip">🎯 <b data-hud="weapon">—</b></span>' },
                { raw: '<span class="gui-chip" data-hud="mission" hidden>🏁 <b data-hud="target">—</b></span>' },
                { raw: '<span class="gui-chip" data-hud="powerrow" hidden>⚡ <span class="gui-bar"><i data-hud="power" style="background:#f97316"></i></span></span>' },
                { raw: '<span class="gui-chip" data-hud="banner" hidden></span>' },
            ],
            controls: [
                { icon: "gamepad2", label: "Pad", attrs: ' data-padtoggle aria-label="On-screen buttons" title="On-screen buttons"' },
                { icon: "volume1", label: "Suara", attrs: ' data-mute aria-label="Mute sound" title="Mute sound"' },
            ],
            board: {
                type: "builder",
                build(board, { mk }) {
                    mk("canvas", { width: W, height: H, "data-cv": "" }, board);
                    return {};
                },
            },
            onBuild(ui) {
                const bar = document.createElement("div");
                bar.className = "cw-hotbar";
                bar.dataset.wb = "";
                bar.hidden = true;
                ui.board.append(bar);

                // Weapon category tabs
                const tabs = document.createElement("div");
                tabs.className = "cw-tabs";
                tabs.dataset.wtabs = "";
                ui.board.append(tabs);
            },
            overlays: {
                setup: {
                    title: "Cats Wars Enhanced",
                    body: `<p class="sub">60+ senjata, visual 3D, efek spektakuler! Campaign 100 level + endless 101+.</p>
                    <div class="gui-controls" data-local data-aionly><b>Mode bot</b><button class="gui-btn gui-btn-small" data-set="campaign:1" type="button">Campaign</button><button class="gui-btn gui-btn-small" data-set="campaign:0" type="button">Custom</button></div>
                    <div class="gui-controls" data-local data-aionly data-campaign><b>Level</b><button class="gui-btn gui-btn-small" data-level-nav="-99" type="button" aria-label="Level pertama">«</button><button class="gui-btn gui-btn-small" data-level-nav="-1" type="button" aria-label="Level sebelumnya">‹</button><span data-levelcard>Level 1</span><button class="gui-btn gui-btn-small" data-level-nav="1" type="button" aria-label="Level berikutnya">›</button><button class="gui-btn gui-btn-small" data-level-nav="99" type="button" aria-label="Level terakhir yang terbuka">»</button></div>
                    <p class="sub" data-local data-aionly data-campaign data-levelmeta></p>
                    <div class="gui-controls" data-local data-aionly data-custom><b>Level bot</b><button class="gui-btn gui-btn-small" data-set="diff:easy" type="button">Mudah</button><button class="gui-btn gui-btn-small" data-set="diff:medium" type="button">Sedang</button><button class="gui-btn gui-btn-small" data-set="diff:hard" type="button">Sulit</button></div>
                    <div class="gui-controls" data-custom><b>Kucing / tim</b>${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<button class="gui-btn gui-btn-small" data-set="cats:${n}" type="button">${n}</button>`).join("")}</div>
                    <div class="gui-controls" data-custom><b>Waktu giliran</b>${[15, 20, 30, 45, 60, 90].map((n) => `<button class="gui-btn gui-btn-small" data-set="time:${n}" type="button">${n}s</button>`).join("")}</div>
                    <div class="gui-controls" data-custom><b>Peta</b><button class="gui-btn gui-btn-small" data-newmap type="button">Acak peta</button><span data-seed></span></div>
                    <p data-wins></p>`,
                    footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" data-start type="button">Mulai</button><button class="gui-btn" data-exit type="button">Keluar</button></div></div>',
                },
                wait: {
                    title: "Menunggu host…",
                    paragraphs: ["Host sedang menyiapkan permainan."],
                    footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn" data-exit type="button">Keluar</button></div></div>',
                },
                over: {
                    title: '<span data-overtitle>Selesai</span>',
                    body: '<p data-oversub></p>',
                    footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" data-again type="button">Main lagi</button><button class="gui-btn" data-exit type="button">Keluar</button></div></div>',
                },
                pause: {
                    title: "Paused",
                    primary: "Resume", primaryAction: "resume",
                },
                help: {
                    title: "Cara bermain",
                    closeLabel: "Tutup", closeAction: "help-close",
                    sections: [
                        { title: "Tujuan", paragraphs: ["Habiskan semua kucing lawan. Jatuh ke air = mati."] },
                        {
                            title: "Keyboard", items: [
                                "← → / A D: jalan",
                                "↑ ↓ / W S: atur sudut",
                                "Enter: lompat",
                                "Spasi: tahan untuk power, lepas tembak",
                                "1-9/0 atau Q/E: ganti senjata",
                                "Tab: buka menu senjata lengkap",
                                "H help · C cheat · P jeda",
                            ]
                        },
                        {
                            title: "Senjata", paragraphs: [
                                "12 kategori senjata dengan 60+ variasi!",
                                "Klik Tab atau ikon tas untuk melihat semua senjata.",
                            ]
                        },
                        {
                            title: "Campaign", paragraphs: [
                                "Mode bot punya 100 level handcrafted. Menang membuka level berikutnya.",
                                "Tiap level punya target giliran: habiskan musuh sebelum target habis.",
                                "Setelah level 100, level 101+ dibuat endless oleh generator.",
                            ]
                        },
                    ],
                    note: "Tekan H untuk membuka lagi",
                    primary: "Mengerti", primaryAction: "help-close",
                },
                cheat: {
                    title: "Cheat",
                    closeLabel: "Tutup", closeAction: "cheat-close",
                    toggles: [
                        { key: "ch", value: "god", label: "Kebal" },
                        { key: "ch", value: "inf", label: "Amunisi tak terbatas" },
                        { key: "ch", value: "freeze", label: "Bekukan waktu" },
                        { key: "ch", value: "noWind", label: "Tanpa angin" },
                        { key: "ch", value: "max", label: "Power penuh" },
                        { key: "ch", value: "big", label: "Ledakan besar" },
                        { key: "ch", value: "tp", label: "Teleport" },
                        { key: "ch", value: "nuke", label: "Mode Nuke" },
                    ],
                    cardActions: [
                        { key: "ch", value: "heal", label: "Pulihkan HP" },
                        { key: "ch", value: "ammo", label: "Isi amunisi" },
                        { key: "ch", value: "crates", label: "Jatuhkan peti" },
                        { key: "ch", value: "skip", label: "Skip turn" },
                        { key: "ch", value: "kill", label: "Kill semua lawan" },
                    ],
                },
            },
            pad: {
                build(padEl, { mk }) {
                    padEl.setAttribute("data-pad", "");
                    const g1 = mk("div", { class: "cw-g" }, padEl);
                    for (const [dir, glyph, label] of [["l", "◀", "Kiri"], ["r", "▶", "Kanan"]]) mk("button", { type: "button", "data-hold": dir, "aria-label": label, text: glyph }, g1);
                    mk("button", { type: "button", "data-jump": "", "aria-label": "Lompat", text: "⤒" }, g1);
                    const g2 = mk("div", { class: "cw-g" }, padEl);
                    for (const [dir, glyph, label] of [["u", "▲", "Naik"], ["d", "▼", "Turun"]]) mk("button", { type: "button", "data-hold": dir, "aria-label": label, text: glyph }, g2);
                    mk("button", { class: "cw-fire", type: "button", "data-fire": "", text: "🔥 TEMBAK" }, padEl);
                    mk("button", { type: "button", "data-weapons": "", "aria-label": "Senjata", text: "🎒" }, padEl);
                },
            },
        });

        const $ = (s) => root.querySelector(s);
        const $$ = (s) => [...root.querySelectorAll(s)];
        root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
        const app = $("[data-cw]");
        const board = $("[data-board]");
        const cv = $("[data-cv]");
        const ctx = cv.getContext("2d");
        const statusEl = $("[data-status]");

        const hud = {
            alive: [$('[data-hud="alive0"]'), $('[data-hud="alive1"]')],
            hp: [$('[data-hud="hp0"]'), $('[data-hud="hp1"]')],
            team: [$('[data-team="0"]'), $('[data-team="1"]')],
            time: $('[data-hud="time"]'),
            wind: $('[data-hud="wind"]'),
            weapon: $('[data-hud="weapon"]'),
            powerRow: $('[data-hud="powerrow"]'),
            power: $('[data-hud="power"]'),
            banner: $('[data-hud="banner"]'),
            level: $('[data-hud="level"]'),
            best: $('[data-chip="best"] [data-hud="best"]'),
            mission: $('[data-hud="mission"]'),
            target: $('[data-hud="target"]'),
        };

        function fitCanvas() {
            const rect = board.getBoundingClientRect();
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const cw = Math.max(320, rect.width || 640);
            const ch = cw * (H / W);
            cv.width = Math.round(cw * dpr);
            cv.height = Math.round(ch * dpr);
            ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
        }

        // ============= TERRAIN SYSTEM (3D-like) =============
        const tc = document.createElement("canvas");
        tc.width = W; tc.height = H;
        const tctx = tc.getContext("2d");
        const mask = new Uint8Array(W * H);
        let builtSeed = null, applied = 0;
        let terrainColors = { top: "#8b9467", mid: "#6b7a4a", deep: "#4a5233" };

        const solid = (x, y) => {
            x = Math.floor(x); y = Math.floor(y);
            return x >= 0 && x < W && y >= 0 && y < H && mask[y * W + x] === 1;
        };

        const surfY = (x) => {
            x = clamp(Math.floor(x), 0, W - 1);
            for (let y = 0; y < H; y++) if (mask[y * W + x]) return y;
            return H;
        };

        function genHeights(seed) {
            const r = mkRng(seed), h = new Float32Array(W);
            const base = H * 0.52 + (r() - 0.5) * 60;
            const waves = [0, 1, 2, 3].map((i) => ({
                a: (46 - i * 9) * (0.5 + r()),
                f: ((1 + i * 1.7) * (0.8 + r() * 0.4) * Math.PI * 2) / W,
                p: r() * 6.28,
            }));
            for (let x = 0; x < W; x++) h[x] = base + waves.reduce((s, w) => s + w.a * Math.sin(w.f * x + w.p), 0);
            for (let x = 1; x < W; x++) h[x] = clamp(h[x], h[x - 1] - 1, h[x - 1] + 1);
            for (let x = W - 2; x >= 0; x--) h[x] = clamp(h[x], h[x + 1] - 1, h[x + 1] + 1);
            for (let x = 0; x < W; x++) h[x] = clamp(h[x], 150, WL - 50);

            // Random terrain theme
            const themes = [
                { top: "#8b9467", mid: "#6b7a4a", deep: "#4a5233" }, // Green
                { top: "#c4956a", mid: "#a67c52", deep: "#7a5c3a" }, // Desert
                { top: "#8a8a8a", mid: "#666666", deep: "#444444" }, // Stone
                { top: "#b8d4e3", mid: "#8ab4c9", deep: "#5a8fa8" }, // Ice
                { top: "#9b6b4a", mid: "#7a4f33", deep: "#5a3822" }, // Dirt
            ];
            terrainColors = themes[Math.floor(r() * themes.length)];

            return h;
        }

        function buildTerrain(seed) {
            const h = genHeights(seed);
            const img = tctx.createImageData(W, H), d = img.data;
            mask.fill(0);

            for (let x = 0; x < W; x++) {
                const top = Math.ceil(h[x]);
                for (let y = top; y < H; y++) {
                    mask[y * W + x] = 1;
                    const o = (y * W + x) * 4, dep = y - top;
                    let r, g, b;

                    if (dep < 3) {
                        // Top layer - highlight
                        const c = hexToRgb(terrainColors.top);
                        r = Math.min(255, c.r + 20);
                        g = Math.min(255, c.g + 20);
                        b = Math.min(255, c.b + 20);
                    } else if (dep < 15) {
                        // Mid layer
                        const c = hexToRgb(terrainColors.top);
                        const t = dep / 15;
                        r = lerp(c.r, hexToRgb(terrainColors.mid).r, t);
                        g = lerp(c.g, hexToRgb(terrainColors.mid).g, t);
                        b = lerp(c.b, hexToRgb(terrainColors.mid).b, t);
                    } else if (dep < 40) {
                        const c = hexToRgb(terrainColors.mid);
                        const t = (dep - 15) / 25;
                        r = lerp(c.r, hexToRgb(terrainColors.deep).r, t);
                        g = lerp(c.g, hexToRgb(terrainColors.deep).g, t);
                        b = lerp(c.b, hexToRgb(terrainColors.deep).b, t);
                    } else {
                        const c = hexToRgb(terrainColors.deep);
                        const shadow = Math.sin(dep * 0.1) * 10;
                        r = Math.max(0, c.r - 15 + shadow);
                        g = Math.max(0, c.g - 15 + shadow);
                        b = Math.max(0, c.b - 15 + shadow);
                    }

                    // Add texture noise
                    const noise = ((x * 7 + y * 13) % 5) - 2;
                    r = clamp(r + noise, 0, 255);
                    g = clamp(g + noise, 0, 255);
                    b = clamp(b + noise, 0, 255);

                    d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
                }
            }
            tctx.clearRect(0, 0, W, H);
            tctx.putImageData(img, 0, 0);
            builtSeed = seed; applied = 0;
            return h;
        }

        function hexToRgb(hex) {
            const r = parseInt(hex.slice(1, 3), 16);
            const g = parseInt(hex.slice(3, 5), 16);
            const b = parseInt(hex.slice(5, 7), 16);
            return { r, g, b };
        }

        function carve(x, y, r) {
            tctx.save();
            tctx.globalCompositeOperation = "destination-out";
            tctx.beginPath(); tctx.arc(x, y, r, 0, Math.PI * 2); tctx.fill();
            tctx.restore();
            const r2 = r * r;
            for (let yy = Math.max(0, y - r); yy < Math.min(H, y + r + 1); yy++)
                for (let xx = Math.max(0, x - r); xx < Math.min(W, x + r + 1); xx++)
                    if ((xx - x) ** 2 + (yy - y) ** 2 <= r2) mask[yy * W + xx] = 0;
        }

        function paintBridge(x, y) {
            tctx.save();
            tctx.fillStyle = terrainColors.mid;
            tctx.fillRect(x, y - 1, 1, 4);
            tctx.fillStyle = terrainColors.top;
            tctx.fillRect(x, y - 1, 1, 1);
            tctx.restore();
        }

        function syncCraters() {
            if (!state) return;
            if (state.seed !== builtSeed) buildTerrain(state.seed);
            for (; applied < state.craters.length; applied++) {
                const [x, y, r] = state.craters[applied];
                carve(x, y, r);
            }
        }

        // ============= SOUND SYSTEM =============
        let ac = null;
        function audio() {
            if (ui.muted) return null;
            try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch (_) { return null; }
            return ac;
        }
        function tone(f0, f1, dur, type = "square", vol = 0.08) {
            const a = audio(); if (!a) return;
            const o = a.createOscillator(), g = a.createGain();
            o.type = type; o.frequency.setValueAtTime(f0, a.currentTime);
            o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), a.currentTime + dur);
            g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
            o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + dur);
        }
        function noise(dur, vol = 0.2) {
            const a = audio(); if (!a) return;
            const n = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
            for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
            const s = a.createBufferSource(), g = a.createGain();
            s.buffer = b; g.gain.value = vol; s.connect(g); g.connect(a.destination); s.start();
        }
        const sfx = (k) => {
            if (k === "boom") {
                noise(0.4, 0.25);
                tone(80, 30, 0.3, "sawtooth", 0.1);
                tone(40, 20, 0.5, "sine", 0.08); // Sub bass
            }
            else if (k === "shot") {
                tone(320 + Math.random() * 50, 90, 0.14, "sawtooth", 0.07);
                noise(0.05, 0.1); // Gunshot crack
            }
            else if (k === "hit") {
                tone(220, 110, 0.09, "square", 0.07);
                tone(440, 220, 0.05, "sine", 0.05);
            }
            else if (k === "splash") {
                noise(0.2, 0.1);
                tone(200, 100, 0.15, "sine", 0.05);
            }
            else if (k === "pick") {
                tone(600, 1000, 0.14, "sine", 0.09);
                tone(800, 1200, 0.1, "sine", 0.05);
            }
            else if (k === "melee") {
                tone(150, 80, 0.12, "square", 0.08);
                noise(0.08, 0.15); // Impact
            }
            else if (k === "jump") {
                tone(400, 600, 0.1, "sine", 0.05);
            }
            else if (k === "charge") {
                tone(200, 400, 0.05, "sine", 0.03);
            }
        };

        // ============= HELPERS =============
        const myTeam = () => (!state ? 0 : playerIndex === 0 ? state.hostTeam : 1 - state.hostTeam);
        const localTeam = (t) => (online ? t === myTeam() : state.mode === "ai" ? t === 0 : true);
        const kd = { l: 0, r: 0, u: 0, d: 0 };
        const keysFor = (t) => (localTeam(t) ? kd : state.keys[t] || {});
        const alive = (t) => state.cats.filter((c) => c.team === t && c.alive);

        function pushEvt(x, y, r, s, x2 = 0, y2 = 0) {
            state.evN++;
            state.evts.push({ n: state.evN, x: Math.round(x), y: Math.round(y), r: Math.round(r), s, x2: Math.round(x2), y2: Math.round(y2) });
            if (state.evts.length > 20) state.evts.shift();
        }

        const normalize = (s) => {
            s.projs = s.projs || []; s.crates = s.crates || []; s.craters = s.craters || [];
            s.evts = s.evts || []; s.keys = s.keys || [{}, {}]; s.winner = s.winner ?? null;
            s.walkerUnits = s.walkerUnits || [];
            return s;
        };

        // ============= FRAME-BASED DELAYS (no setTimeout) =============
        // Delayed shots/explosions live here instead of setTimeout so a restart or
        // a turn change can discard every pending task before it touches stale state.
        let pending = [], gameSeq = 0, turnSeq = 0;
        function schedule(delaySec, run) {
            const s0 = state, g = gameSeq, t = turnSeq;
            pending.push({ t: Math.max(0, delaySec), run: () => { if (state === s0 && gameSeq === g && turnSeq === t) run(); } });
        }
        function clearPending() { pending.length = 0; }
        function stepTimers() {
            if (!pending.length) return;
            for (let i = pending.length - 1; i >= 0; i--) {
                const job = pending[i];
                job.t -= DT;
                if (job.t <= 0) { pending.splice(i, 1); job.run(); }
            }
        }

        // ============= GAME SETUP =============
        function campaignDef() {
            return setup.mode === "ai" && setup.campaign === 1 && !online ? getLevelDef(setup.level) : null;
        }

        function startGame() {
            const def = campaignDef();
            if (def) {
                setup.seed = def.seed; setup.cats = def.cats; setup.time = def.time; setup.diff = def.diff;
            }
            const seed = setup.seed, h = buildTerrain(seed), r = mkRng(seed ^ 0x5bd1);
            const n = setup.cats, cats = [];
            const teams = [];
            for (let i = 0; i < n; i++) teams.push(0, 1);
            for (let i = teams.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[teams[i], teams[j]] = [teams[j], teams[i]]; }
            const names = [...NAMES].sort(() => r() - 0.5);
            teams.forEach((t, i) => {
                const x = Math.round(70 + ((W - 140) * (i + 0.5)) / teams.length + (r() - 0.5) * 20);
                cats.push({
                    id: i, team: t, name: names[i % names.length],
                    x, y: Math.ceil(h[x]), vx: 0, vy: 0,
                    hp: 100, maxHp: 100, dir: x < W / 2 ? 1 : -1, alive: true, g: true,
                    anim: { state: "idle", frame: 0, weapon: null, hurt: 0, happy: 0 },
                    status: { frozen: 0, poisoned: 0, burning: 0 }
                });
            });
            state = {
                seed, levelNum: def ? def.id : 0, level: def || null,
                mission: def ? { name: def.name, turnsLeft: def.target.turns, turnsTotal: def.target.turns } : null,
                craters: [], mode: online ? "room" : setup.mode, diff: setup.diff, cfg: { cats: n, time: setup.time },
                cats, projs: [], crates: [], evts: [], evN: 0, walkerUnits: [],
                turnTeam: def ? 0 : Math.random() < 0.5 ? 0 : 1,
                hostTeam: Math.random() < 0.5 ? 0 : 1,
                hostName: playerName,
                cur: 0, phase: "aim", timer: setup.time, wind: 0, weapon: 0, aim: 35, power: 0, charging: false, airX: W / 2,
                ammo: [WEAPONS.map((w) => w.ammo), WEAPONS.map((w) => w.ammo)], keys: [{}, {}], next: [0, 0],
                retreat: 0, settle: 0, winner: null, banner: "", bannerT: 0,
                weather: r() < 0.3 ? "rain" : r() < 0.1 ? "snow" : "clear",
            };
            if (def) {
                for (const c of state.cats) if (c.team === 1) { c.maxHp = def.enemyHp; c.hp = def.enemyHp; }
                for (const [weaponId, add] of Object.entries(def.enemyAmmo || {})) {
                    const wi = WEAPONS.findIndex((w) => w.id === weaponId);
                    if (wi >= 0 && state.ammo[1][wi] >= 0) state.ammo[1][wi] += add;
                }
                if (def.weather) state.weather = def.weather;
            }
            applied = 0; lastEv = 0;
            gameSeq++; turnSeq = 0; clearPending(); killFeed.length = 0;
            effects.particles = []; effects.rings = []; effects.trails = [];
            effects.screenShake = { x: 0, y: 0, intensity: 0 };
            effects.glowSources = []; effects.textPopups = [];
            Object.assign(cheats, { god: -1, inf: false, freeze: false, noWind: false, max: false, big: false, tp: false, nuke: false });
            ui.setup = false; ui.cheat = false; ui.pause = false; ui.weaponMenu = false;
            if (!seenHelp) { ui.help = true; markHelpSeen(); }
            startTurn(state.turnTeam);
            if (def) { state.banner = `Level ${def.id}: ${def.name}`; state.bannerT = 2.6; }
            publish(true); render();
        }

        function startTurn(team) {
            const s = state;
            turnSeq++; clearPending();
            s.turnTeam = team;
            if (team === 0 && s.mode === "ai" && s.mission) {
                if (s.mission.turnsLeft <= 0) { finishMatch(1); return; }
                s.mission.turnsLeft--;
            }
            const list = alive(team);
            const c = list[s.next[team]++ % list.length];
            s.cur = s.cats.indexOf(c);
            s.phase = "aim"; s.timer = s.cfg.time; s.weapon = 0; s.power = 0; s.charging = false;
            s.retreat = 0; s.settle = 0; s.keys = [{}, {}];
            s.wind = cheats.noWind ? 0 : Math.round(Math.random() * 20 - 10);
            const who = s.mode === "ai" ? (team === 0 ? "Giliranmu" : "Giliran Bot") : s.mode === "room" ? (team === myTeam() ? "Giliranmu" : "Giliran lawan") : `Tim ${TEAMS[team].n}`;
            s.banner = `${who} · ${c.name}`; s.bannerT = 1.8;
            c.anim.state = "happy"; c.anim.happy = 1;
            if (Math.random() < 0.35) spawnCrate();
            botReset();
        }

        function spawnCrate() {
            const x = Math.round(40 + Math.random() * (W - 80));
            if (surfY(x) < WL - 20) {
                const types = ["h", "a", "w"]; // health, ammo, weapon
                const k = types[Math.floor(Math.random() * (Math.random() < 0.3 ? 3 : 2))];
                state.crates.push({ k, x, y: 0, vy: 0, w: Math.floor(Math.random() * WEAPONS.length) });
            }
        }

        function finishMatch(winner) {
            const s = state;
            if (!s || s.phase === "over") return;
            s.phase = "over"; s.winner = winner;
            s.charging = false; s.power = 0;
            if (s.mode === "ai" && s.levelNum && winner === 0) {
                campaignProgress.best = Math.max(campaignProgress.best, s.levelNum);
                if (s.levelNum >= campaignProgress.unlocked) campaignProgress.unlocked = Math.min(CAMPAIGN_MAX, s.levelNum + 1);
                saveCampaignProgress(campaignProgress);
            }
            publish(true);
        }

        function endTurn() {
            const s = state, a = [alive(0).length, alive(1).length];
            if (!a[0] || !a[1]) { finishMatch(a[0] ? 0 : a[1] ? 1 : -1); return; }
            startTurn(a[1 - s.turnTeam] ? 1 - s.turnTeam : s.turnTeam);
        }

        // ============= PHYSICS =============
        const groundAt = (x, y) => solid(x, y) || solid(x - 3, y) || solid(x + 3, y);

        function bodyHit(x, y) {
            return solid(x, y - 1) || solid(x, y - 7) || solid(x, y - 13) || solid(x - 4, y - 7) || solid(x + 4, y - 7) || solid(x - 4, y - 13) || solid(x + 4, y - 13);
        }

        function hurt(c, dmg, attacker = null, weaponIdx = -1) {
            if (!sim || !c.alive || dmg <= 0 || cheats.god === c.team) return;
            const wasAlive = c.alive;
            c.hp -= dmg;
            c.anim.hurt = 0.5;
            effects.addTextPopup(c.x, c.y - 20, `-${dmg}`, "#ff4444", 14);

            if (c.hp <= 0) {
                c.hp = 0;
                c.alive = false;
                pushEvt(c.x, c.y - 7, 16, "boom");
                effects.explosion(c.x, c.y - 7, 20, 0.5);

                // Add to kill feed
                if (attacker && wasAlive) {
                    addToKillFeed(attacker, c, weaponIdx >= 0 ? weaponIdx : state.weapon);
                }
            } else {
                pushEvt(c.x, c.y - 8, 0, "hit");
                effects.hit(c.x, c.y - 8);
            }
        }

        function stepCat(c) {
            if (!c.alive) return;

            // Status effects
            if (c.status.burning > 0) {
                c.status.burning -= DT;
                if (Math.random() < 0.3) effects.fire(c.x, c.y - 8, c.dir);
                if (Math.random() < 0.05) hurt(c, 1);
            }
            if (c.status.poisoned > 0) {
                c.status.poisoned -= DT;
                if (Math.random() < 0.02) hurt(c, 1);
            }
            if (c.status.frozen > 0) {
                c.status.frozen -= DT;
                c.vx *= 0.5;
            }

            // Animation
            if (c.anim.hurt > 0) c.anim.hurt -= DT * 2;
            if (c.anim.happy > 0) c.anim.happy -= DT;
            if (Math.abs(c.vx) > 0.5 && c.g) {
                c.anim.state = "walk";
                c.anim.frame += Math.abs(c.vx) * 0.1;
            } else if (!c.g) {
                c.anim.state = "jump";
            } else {
                c.anim.state = "idle";
                c.anim.frame += DT * 2;
            }

            if (Math.abs(c.vx) > 0.05) {
                let rem = Math.abs(c.vx); const sg = Math.sign(c.vx);
                while (rem > 0) {
                    const st = Math.min(1, rem), nx = c.x + sg * st; let ok = false;
                    for (let k = 0; k <= (c.g ? 6 : 2) && !ok; k++) if (!bodyHit(nx, c.y - k)) { c.x = nx; c.y -= k; ok = true; }
                    if (!ok) { c.vx *= -0.25; break; }
                    rem -= st;
                }
            }
            c.vx *= c.g ? 0.82 : 0.995;
            if (Math.abs(c.vx) < 0.05) c.vx = 0;
            if (c.vy < 0) {
                const n = Math.ceil(-c.vy);
                for (let i = 0; i < n; i++) { if (bodyHit(c.x, c.y - 1)) { c.vy = 0; break; } c.y--; }
                c.vy += G; c.g = false;
            } else if (groundAt(c.x, c.y)) {
                if (!c.g && c.vy > 6.5) {
                    const fallDmg = Math.floor((c.vy - 6.5) * 6);
                    hurt(c, fallDmg);
                    if (fallDmg > 10) effects.shake(fallDmg * 0.2);
                }
                c.g = true; c.vy = 0;
            } else {
                let landed = false;
                if (c.g && c.vy === 0) for (let k = 1; k <= 4; k++) if (groundAt(c.x, c.y + k)) { c.y += k; landed = true; break; }
                if (!landed) {
                    c.g = false; c.vy = Math.min(c.vy + G, 12);
                    for (let i = 0, n = Math.ceil(c.vy); i < n; i++) { if (groundAt(c.x, c.y)) break; c.y++; }
                }
            }
            if (sim && (c.y > WL + 6 || c.x < -20 || c.x > W + 20)) {
                c.alive = false; c.hp = 0; pushEvt(clamp(c.x, 0, W), WL, 0, "splash");
                effects.splash(clamp(c.x, 0, W), WL);
            }
        }

        function walk(c, d) {
            c.dir = d;
            if (!c.g) return;
            const nx = c.x + d * 1.1;
            for (let k = 0; k <= 6; k++) if (!bodyHit(nx, c.y - k)) { c.x = nx; c.y -= k; return; }
        }

        function boom(x, y, r, dmg, kb, options = {}) {
            if (cheats.big && state.turnTeam === (state.mode === "ai" ? 0 : state.turnTeam)) { r *= 1.5; dmg *= 1.5; }
            state.craters.push([Math.round(x), Math.round(y), Math.round(r)]);
            syncCraters();
            pushEvt(x, y, r, "boom");
            effects.explosion(x, y, r, options.intensity || 1);

            const attacker = options.attacker || null;
            const weaponIdx = options.weaponIdx ?? -1;
            const R = r + 12;
            for (const c of state.cats) {
                if (!c.alive) continue;
                const dx = c.x - x, dy = c.y - 7 - y, d = Math.hypot(dx, dy);
                if (d < R) {
                    const f = 1 - d / R, a = Math.atan2(dy, dx);
                    hurt(c, Math.round(dmg * f), attacker, weaponIdx);
                    c.vx += Math.cos(a) * kb * f; c.vy += Math.sin(a) * kb * f - 1.2 * f; c.g = false;
                    if (options.burn) c.status.burning = Math.max(c.status.burning, options.burn);
                    if (options.poison) c.status.poisoned = Math.max(c.status.poisoned, options.poison);
                }
            }
            // Mutate in place: replacing the arrays here would invalidate the indices
            // of any stepCrates/stepWalkerUnits loop currently running.
            for (let i = state.crates.length - 1; i >= 0; i--) {
                if (Math.hypot(state.crates[i].x - x, state.crates[i].y - y) <= r) state.crates.splice(i, 1);
            }
            for (let i = state.walkerUnits.length - 1; i >= 0; i--) {
                if (Math.hypot(state.walkerUnits[i].x - x, state.walkerUnits[i].y - y) <= r + 10) state.walkerUnits.splice(i, 1);
            }
        }

        const hitsCat = (x, y, me) => state.cats.some((c) => c.alive && c !== me && Math.hypot(c.x - x, c.y - 7 - y) < 8);
        // Carry shooter info into every boom so the kill feed gets the right attacker/weapon.
        const boomOpts = (src, extra = {}) => ({ ...extra, attacker: src?.attacker || src?.shooter || null, weaponIdx: src?.weaponIdx ?? -1 });
        const removeWalker = (w) => { const i = state.walkerUnits.indexOf(w); if (i >= 0) state.walkerUnits.splice(i, 1); };
        const removeCrate = (cr) => { const i = state.crates.indexOf(cr); if (i >= 0) state.crates.splice(i, 1); };

        // ============= PROJECTILE STEP (EXPANDED) =============
        function stepProjs() {
            const s = state;
            for (let i = s.projs.length - 1; i >= 0; i--) {
                const p = s.projs[i];
                p.age = (p.age || 0) + 1;
                let gone = false;

                // Trail effect for projectiles
                if (p.trail && p.age % 2 === 0) {
                    effects.trail(p.x, p.y, p.trailColor || "#fff", p.trailSize || 2);
                }

                const projType = p.k;

                if (projType === "r" || projType === "rocket" || projType === "homing" || projType === "homing_power" || projType === "magic") {
                    // Homing behavior
                    if ((projType === "homing" || projType === "homing_power" || projType === "magic") && p.target) {
                        const dx = p.target.x - p.x, dy = (p.target.y - 7) - p.y;
                        const d = Math.hypot(dx, dy);
                        if (d > 5) {
                            const targetAngle = Math.atan2(dy, dx);
                            const currentAngle = Math.atan2(p.vy, p.vx);
                            const turnRate = projType === "magic" ? 0.15 : 0.08;
                            let angleDiff = targetAngle - currentAngle;
                            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
                            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
                            const newAngle = currentAngle + clamp(angleDiff, -turnRate, turnRate);
                            const speed = Math.hypot(p.vx, p.vy);
                            p.vx = Math.cos(newAngle) * speed;
                            p.vy = Math.sin(newAngle) * speed;
                        }
                    }

                    p.vy += projType === "r" ? 0.15 : 0.05;
                    if (projType === "r" || projType === "rocket") p.vx += s.wind * 0.0012;

                    const n = Math.ceil(Math.hypot(p.vx, p.vy));
                    for (let j = 0; j < n; j++) {
                        p.x += p.vx / n; p.y += p.vy / n;
                        if (solid(p.x, p.y) || (p.age > 12 && hitsCat(p.x, p.y, p.attacker || p.shooter || null))) {
                            const dmgMult = projType === "homing_power" ? 1.5 : projType === "magic" ? 2 : 1;
                            const radiusMult = projType === "magic" ? 1.3 : 1;
                            boom(p.x, p.y, 34 * radiusMult, 45 * dmgMult, 6 * dmgMult, boomOpts(p, p.boomOptions || {}));
                            gone = true; break;
                        }
                    }
                    if (!gone && (p.x < -80 || p.x > W + 80 || p.y > WL)) {
                        if (p.y > WL && p.x > 0 && p.x < W) { pushEvt(p.x, WL, 0, "splash"); effects.splash(p.x, WL); }
                        gone = true;
                    }
                } else if (projType === "mortar") {
                    // Mortar: flies then drops mini-bombs
                    p.vy += 0.1;
                    p.vx += s.wind * 0.0008;
                    const n = Math.ceil(Math.hypot(p.vx, p.vy));
                    for (let j = 0; j < n; j++) {
                        p.x += p.vx / n; p.y += p.vy / n;
                        if (solid(p.x, p.y) || p.y > WL - 5) {
                            boom(p.x, p.y, 28, 35, 5, boomOpts(p));
                            // Spawn mini-bombs
                            for (let k = 0; k < 4; k++) {
                                const angle = (k / 4) * Math.PI * 2 + Math.random() * 0.5;
                                s.projs.push({
                                    k: "g", x: p.x, y: p.y - 10,
                                    vx: Math.cos(angle) * 3, vy: -4 - Math.random() * 2,
                                    t: 1.5 + Math.random(), age: 0, mini: true,
                                    attacker: p.attacker, weaponIdx: p.weaponIdx
                                });
                            }
                            gone = true; break;
                        }
                    }
                    if (!gone && (p.x < -80 || p.x > W + 80)) gone = true;
                } else if (projType === "sheep") {
                    // Flying sheep
                    if (p.flying) {
                        if (kd.l) p.vx -= 0.3;
                        if (kd.r) p.vx += 0.3;
                        if (kd.u) p.vy -= 0.3;
                        if (kd.d) p.vy += 0.3;
                        p.vx = clamp(p.vx, -8, 8);
                        p.vy = clamp(p.vy, -8, 5);
                        p.vy += 0.02; // Slow fall
                        effects.trail(p.x, p.y + 5, "#fff", 3);
                    } else {
                        p.vy += G * 0.8;
                    }
                    p.x += p.vx;
                    p.y += p.vy;

                    if (p.detonate || (solid(p.x, p.y) && !p.flying)) {
                        boom(p.x, p.y, 36, 50, 6, boomOpts(p));
                        gone = true;
                    } else if (p.y > WL) {
                        effects.splash(p.x, WL);
                        gone = true;
                    }
                } else if (projType === "g" || projType === "grenade" || projType === "cluster" || projType === "banana" || projType === "banana_manual" || projType === "holy") {
                    p.t -= DT; p.vy += G * 0.75;
                    const e = projType === "holy" ? 0.3 : 0.55;
                    const n = Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy), 1));
                    for (let j = 0; j < n; j++) {
                        const nx = p.x + p.vx / n, ny = p.y + p.vy / n;
                        if (solid(nx, ny)) {
                            let sx = 0, sy = 0;
                            for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) if (!solid(p.x + ox, p.y + oy)) { sx += ox; sy += oy; }
                            let m = Math.hypot(sx, sy); if (!m) { sx = 0; sy = -1; m = 1; }
                            sx /= m; sy /= m;
                            const dot = p.vx * sx + p.vy * sy;
                            if (dot < 0) { p.vx -= (1 + e) * dot * sx; p.vy -= (1 + e) * dot * sy; }
                            p.vx *= 0.8;
                            if (Math.hypot(p.vx, p.vy) < 0.5) { p.vx = 0; p.vy = 0; }
                            break;
                        }
                        p.x = nx; p.y = ny;
                    }

                    let shouldExplode = p.t <= 0 || p.detonate;

                    if (shouldExplode) {
                        if (projType === "cluster") {
                            boom(p.x, p.y, 25, 30, 4, boomOpts(p));
                            for (let k = 0; k < 5; k++) {
                                s.projs.push({
                                    k: "g", x: p.x, y: p.y - 5,
                                    vx: (Math.random() - 0.5) * 6, vy: -5 - Math.random() * 4,
                                    t: 2 + Math.random(), age: 0, mini: true,
                                    attacker: p.attacker, weaponIdx: p.weaponIdx
                                });
                            }
                        } else if (projType === "banana" || projType === "banana_manual") {
                            boom(p.x, p.y, 45, 70, 8, boomOpts(p));
                            for (let k = 0; k < 3; k++) {
                                s.projs.push({
                                    k: "g", x: p.x, y: p.y - 5,
                                    vx: (Math.random() - 0.5) * 5, vy: -6 - Math.random() * 3,
                                    t: 2, age: 0, mini: true, dmg: 40,
                                    attacker: p.attacker, weaponIdx: p.weaponIdx
                                });
                            }
                        } else if (projType === "holy") {
                            boom(p.x, p.y, 70, 100, 10, boomOpts(p));
                            effects.addGlow(p.x, p.y, 100, "#ffff00", 1);
                        } else {
                            const dmg = p.mini ? 25 : p.dmg || 55;
                            const radius = p.mini ? 20 : 42;
                            boom(p.x, p.y, radius, dmg, p.mini ? 4 : 7, boomOpts(p));
                        }
                        gone = true;
                    } else if (p.y > WL) {
                        pushEvt(p.x, WL, 0, "splash");
                        effects.splash(p.x, WL);
                        gone = true;
                    }
                } else if (projType === "d" || projType === "dynamite" || projType === "mine") {
                    p.t -= DT;
                    p.vy += G;
                    p.x += p.vx; p.y += p.vy;
                    if (groundAt(p.x, p.y + 5)) { p.vy = 0; p.vx *= 0.8; }
                    if (p.t <= 0 || p.detonate) {
                        const r = projType === "mine" ? 50 : 58;
                        const d = projType === "mine" ? 70 : 80;
                        boom(p.x, p.y, r, d, 8, boomOpts(p));
                        gone = true;
                    }
                } else if (projType === "m" || projType === "missile" || projType === "napalm" || projType === "cattle" || projType === "burrito" || projType === "donkey") {
                    p.vy += projType === "donkey" ? 0.3 : 0.05;
                    if (projType === "napalm") p.vx += s.wind * 0.0015;
                    const n = Math.ceil(Math.hypot(p.vx, p.vy));
                    for (let j = 0; j < n; j++) {
                        p.x += p.vx / n; p.y += p.vy / n;
                        if (solid(p.x, p.y) || hitsCat(p.x, p.y, p.attacker || p.shooter || null)) {
                            let dmg = 40, radius = 26;
                            const options = {};
                            if (projType === "napalm") { dmg = 35; radius = 35; options.burn = 3; }
                            else if (projType === "cattle") { dmg = 50; radius = 30; options.burn = 2; }
                            else if (projType === "donkey") { dmg = 120; radius = 60; effects.shake(15); }
                            else if (projType === "burrito") { dmg = 35; radius = 25; }
                            boom(p.x, p.y, radius, dmg, 6, boomOpts(p, options));
                            gone = true; break;
                        }
                    }
                    if (!gone && p.y > WL) {
                        if (p.x > 0 && p.x < W) { pushEvt(p.x, WL, 0, "splash"); effects.splash(p.x, WL); }
                        gone = true;
                    }
                } else if (projType === "bullet" || projType === "arrow") {
                    const n = Math.ceil(Math.hypot(p.vx, p.vy));
                    for (let j = 0; j < n; j++) {
                        p.x += p.vx / n; p.y += p.vy / n;
                        const t2 = state.cats.find((o) => o !== p.shooter && o.alive && Math.hypot(o.x - p.x, o.y - 7 - p.y) < 7);
                        if (t2) {
                            // TAMBAHKAN parameter attacker dan weaponIdx
                            const weaponIdx = p.weaponIdx !== undefined ? p.weaponIdx : -1;
                            hurt(t2, p.dmg || 10, p.shooter, weaponIdx);
                            t2.vx += Math.sign(p.vx) * 2;
                            t2.vy = -2; t2.g = false;
                            effects.hit(p.x, p.y);
                            gone = true; break;
                        }
                        if (solid(p.x, p.y)) {
                            effects.hit(p.x, p.y);
                            gone = true; break;
                        }
                        if (p.x < 0 || p.x > W || p.y > WL) { gone = true; break; }
                    }
                } else if (projType === "fire") {
                    // Flamethrower particles
                    p.life = (p.life || 0.5) - DT;
                    p.x += p.vx; p.y += p.vy;
                    p.vy += 0.05;
                    effects.fire(p.x, p.y, Math.sign(p.vx));
                    // Check hit
                    for (const c of state.cats) {
                        if (c.alive && c !== p.shooter && Math.hypot(c.x - p.x, c.y - 7 - p.y) < 12) {
                            c.status.burning = Math.max(c.status.burning, 2);
                        }
                    }
                    if (p.life <= 0) gone = true;
                }

                if (gone) s.projs.splice(i, 1);
            }
        }

        function stepWalkerUnits() {
            const s = state;
            // Iterate a snapshot: boom() can remove any walker mid-frame.
            for (const w of [...s.walkerUnits]) {
                if (!s.walkerUnits.includes(w)) continue;
                w.age = (w.age || 0) + DT;

                if (w.type === "sheep" || w.type === "granny" || w.type === "skunk" || w.type === "salvation") {
                    // Walking behavior
                    w.x += w.dir * 0.8;
                    if (!groundAt(w.x, w.y + 5) || bodyHit(w.x + w.dir * 10, w.y)) {
                        w.dir *= -1;
                    }
                    if (groundAt(w.x, w.y + 5)) {
                        w.y = surfY(w.x) - 3;
                    }

                    // Detonate conditions
                    let shouldExplode = w.detonate || false;
                    if (w.type === "granny" && w.age > 5) shouldExplode = true;
                    if (w.type === "skunk" && w.age > 5) {
                        // Release stink then explode
                        for (const c of s.cats) {
                            if (c.alive && Math.abs(c.x - w.x) < 80) {
                                c.status.poisoned = Math.max(c.status.poisoned, 3);
                            }
                        }
                        if (w.age > 6) shouldExplode = true;
                    }
                    if (w.type === "salvation" && w.detonate) shouldExplode = true;

                    if (shouldExplode) {
                        let dmg = 50, radius = 40;
                        if (w.type === "granny") { dmg = 60; radius = 45; }
                        if (w.type === "salvation") {
                            dmg = 55; radius = 50;
                            // Throw tambourines
                            for (let k = 0; k < 6; k++) {
                                s.projs.push({
                                    k: "g", x: w.x, y: w.y - 5,
                                    vx: (Math.random() - 0.5) * 8, vy: -6 - Math.random() * 4,
                                    t: 2, age: 0, mini: true,
                                    attacker: w.attacker, weaponIdx: w.weaponIdx
                                });
                            }
                        }
                        boom(w.x, w.y, radius, dmg, 7, boomOpts(w));
                        removeWalker(w);
                    } else if (w.y > WL || w.x < -20 || w.x > W + 20) {
                        removeWalker(w);
                    }
                } else if (w.type === "super_sheep") {
                    // Flying sheep
                    if (w.flying) {
                        if (kd.l) w.vx -= 0.2;
                        if (kd.r) w.vx += 0.2;
                        w.vy += 0.01;
                        w.x += w.vx;
                        w.y += w.vy;
                        effects.trail(w.x, w.y + 5, "#fff", 3);

                        if (w.detonate || solid(w.x, w.y)) {
                            boom(w.x, w.y, 50, 70, 8, boomOpts(w));
                            removeWalker(w);
                        } else if (w.y > WL) {
                            removeWalker(w);
                        }
                    }
                } else if (w.type === "mole") {
                    // Mole digs and then explodes
                    if (w.digging) {
                        w.digTimer = (w.digTimer || 0) + DT;
                        if (w.digTimer > 0.5) {
                            carve(w.x, w.y, 8);
                            w.y += 5;
                            w.digTimer = 0;
                            if (w.digCount === undefined) w.digCount = 0;
                            w.digCount++;
                            if (w.digCount > 5) {
                                w.digging = false;
                                w.launched = true;
                                w.vy = -8;
                                w.vx = w.dir * 4;
                            }
                        }
                    } else if (w.launched) {
                        w.vy += G;
                        w.x += w.vx;
                        w.y += w.vy;
                        if (solid(w.x, w.y) || w.y > WL) {
                            boom(w.x, w.y, 35, 45, 6, boomOpts(w));
                            removeWalker(w);
                        }
                    }
                } else if (w.type === "cow") {
                    // Mad cow - walks and explodes on contact
                    w.x += w.dir * 1.5;
                    if (bodyHit(w.x + w.dir * 10, w.y) || !groundAt(w.x + w.dir * 5, w.y + 5)) {
                        w.dir *= -1;
                    }

                    // Check collision with cats
                    let hitCat = false;
                    for (const c of s.cats) {
                        if (c.alive && Math.hypot(c.x - w.x, c.y - 7 - w.y) < 15) {
                            boom(w.x, w.y, 35, 50, 7, boomOpts(w));
                            removeWalker(w);
                            hitCat = true;
                            break;
                        }
                    }
                    // Already exploded on contact: skip the age/out-of-bounds check.
                    if (hitCat) continue;
                    if (w.age > 8 || w.x < -20 || w.x > W + 20) {
                        boom(w.x, w.y, 30, 40, 5, boomOpts(w));
                        removeWalker(w);
                    }
                }
            }
        }

        function stepCrates() {
            const s = state;
            for (const cr of [...s.crates]) {
                if (!s.crates.includes(cr)) continue;
                if (!solid(cr.x, cr.y + 6) && !solid(cr.x - 5, cr.y + 6) && !solid(cr.x + 5, cr.y + 6)) { cr.vy = Math.min(cr.vy + 0.1, 3); cr.y += cr.vy; }
                else cr.vy = 0;
                if (!sim) continue;
                if (cr.y > WL) { removeCrate(cr); continue; }
                const c = s.cats.find((t) => t.alive && Math.abs(t.x - cr.x) < 12 && Math.abs(t.y - 7 - cr.y) < 14);
                if (c) {
                    if (cr.k === "h") {
                        c.hp = Math.min(c.maxHp || 100, c.hp + 30);
                        effects.addTextPopup(c.x, c.y - 25, "+30 HP", "#22c55e", 14);
                    } else if (cr.k === "a") {
                        if (s.ammo[c.team][cr.w] >= 0) s.ammo[c.team][cr.w] += 2;
                        effects.addTextPopup(c.x, c.y - 25, `+2 ${WEAPONS[cr.w].n}`, "#3b82f6", 12);
                    } else if (cr.k === "w") {
                        // Random powerful weapon
                        const powerful = [1, 2, 4, 10, 20, 30, 40, 50];
                        const wIdx = powerful[Math.floor(Math.random() * powerful.length)];
                        if (s.ammo[c.team][wIdx] >= 0) s.ammo[c.team][wIdx] += 1;
                        effects.addTextPopup(c.x, c.y - 25, `+1 ${WEAPONS[wIdx].n}!`, "#a855f7", 14);
                    }
                    effects.pickup(cr.x, cr.y);
                    pushEvt(cr.x, cr.y, 0, "pick");
                    s.banner = `${c.name} dapat item!`; s.bannerT = 1.4;
                    removeCrate(cr);
                }
            }
        }

        // ============= FIRING SYSTEM (EXPANDED) =============
        function fire() {
            const s = state;
            if (s.phase !== "aim") return;
            const c = s.cats[s.cur], w = WEAPONS[s.weapon], t = s.turnTeam;
            const attacker = c;
            const weaponIdx = s.weapon;
            const projStart = s.projs.length, walkerStart = s.walkerUnits.length;
            if (s.ammo[t][s.weapon] === 0) { s.charging = false; s.power = 0; return; }
            if (s.ammo[t][s.weapon] > 0 && !cheats.inf) s.ammo[t][s.weapon]--;

            const a = (s.aim * Math.PI) / 180;
            const dx = c.dir * Math.cos(a);
            const dy = -Math.sin(a);
            const sp = 2 + s.power * 0.08;
            const ox = c.x + dx * 12, oy = c.y - 8 + dy * 12;

            pushEvt(ox, oy, 0, "shot");
            sfx("shot");
            effects.shake(2);

            const weaponId = w.id;

            // === LINE 1: PROJECTILES ===
            if (weaponId === "bazooka") {
                s.projs.push({ k: "r", x: ox, y: oy, vx: dx * sp, vy: dy * sp, age: 0, attacker: c, weaponIdx: s.weapon, trail: true, trailColor: "#ff6600" });
            } else if (weaponId === "homing_missile") {
                const target = findNearestEnemy(c);
                s.projs.push({ k: "homing", x: ox, y: oy, vx: dx * sp * 0.8, vy: dy * sp * 0.8, age: 0, target, trail: true, trailColor: "#ff0000" });
            } else if (weaponId === "mortar") {
                s.projs.push({ k: "mortar", x: ox, y: oy, vx: dx * sp * 1.2, vy: dy * sp * 1.2 - 2, age: 0, trail: true, trailColor: "#888" });
            } else if (weaponId === "homing_pigeon") {
                const target = findNearestEnemy(c);
                s.projs.push({ k: "homing_power", x: ox, y: oy, vx: dx * sp, vy: dy * sp, age: 0, target, trail: true, trailColor: "#fff" });
            } else if (weaponId === "sheep_launcher") {
                s.projs.push({ k: "sheep", x: ox, y: oy, vx: dx * sp, vy: dy * sp - 3, age: 0, flying: true });
            }

            // === LINE 2: THROWN & MELEE ===
            else if (weaponId === "grenade") {
                s.projs.push({ k: "g", x: ox, y: oy, vx: dx * sp, vy: dy * sp, t: 3, age: 0 });
            } else if (weaponId === "cluster_grenade") {
                s.projs.push({ k: "cluster", x: ox, y: oy, vx: dx * sp, vy: dy * sp, t: 2.5, age: 0 });
            } else if (weaponId === "banana") {
                s.projs.push({ k: "banana", x: ox, y: oy, vx: dx * sp, vy: dy * sp, t: 3, age: 0 });
            } else if (weaponId === "battleaxe") {
                // Melee attack
                for (const o of s.cats) {
                    if (o === c || !o.alive) continue;
                    const dxx = (o.x - c.x) * c.dir;
                    if (dxx > -5 && dxx < 25 && Math.abs(o.y - c.y) < 18) {
                        hurt(o, 35);
                        o.vx += c.dir * 3; o.vy = -2; o.g = false;
                    }
                }
                sfx("melee");
                c.anim.state = "attack";
            } else if (weaponId === "earthquake") {
                effects.shake(20);
                for (const o of s.cats) {
                    if (!o.alive) continue;
                    o.vx += (Math.random() - 0.5) * 8;
                    o.vy = -5 - Math.random() * 5;
                    o.g = false;
                    hurt(o, 10 + Math.floor(Math.random() * 15));
                }
            }

            // === LINE 3: FIREARMS ===
            else if (weaponId === "shotgun" || weaponId === "pistol" || weaponId === "uzi" || weaponId === "minigun" || weaponId === "bow") {
                const shots = w.shots || 1;
                const dmg = w.dmg || 10;
                const spread = weaponId === "shotgun" ? 0.15 : weaponId === "bow" ? 0.02 : 0.05;

                for (let i = 0; i < shots; i++) {
                    schedule(i * (weaponId === "minigun" ? 50 : weaponId === "uzi" ? 80 : 150) / 1000, () => {
                        if (!state || state.phase === "over") return;
                        const aa = a + (Math.random() - 0.5) * spread;
                        const ddx = c.dir * Math.cos(aa);
                        const ddy = -Math.sin(aa);
                        const speed = weaponId === "bow" ? sp * 1.5 : sp * 2;
                        s.projs.push({
                            k: weaponId === "bow" ? "arrow" : "bullet",
                            x: c.x + ddx * 10, y: c.y - 8 + ddy * 10,
                            vx: ddx * speed, vy: ddy * speed,
                            dmg, shooter: c, age: 0,
                            attacker: c, weaponIdx,
                            trail: true, trailColor: weaponId === "bow" ? "#8b4513" : "#ffcc00", trailSize: 1
                        });
                        sfx("shot");
                        effects.shake(1);
                    });
                }
                s.settle = shots * 0.1 + 0.5;
            }

            // === LINE 4: MELEE & PUSH ===
            else if (weaponId === "punch") {
                for (const o of s.cats) {
                    if (o === c || !o.alive) continue;
                    const dxx = (o.x - c.x) * c.dir;
                    if (dxx > -4 && dxx < 22 && Math.abs(o.y - c.y) < 16) {
                        hurt(o, 25);
                        o.vx += c.dir * 3;
                        o.vy = -4;
                        o.g = false;
                    }
                }
                sfx("melee");
                c.anim.state = "attack";
            } else if (weaponId === "dragon_ball") {
                for (const o of s.cats) {
                    if (o === c || !o.alive) continue;
                    const dxx = (o.x - c.x) * c.dir;
                    if (dxx > -4 && dxx < 30 && Math.abs(o.y - c.y) < 20) {
                        hurt(o, 30);
                        o.vx += c.dir * 8;
                        o.vy = -3;
                        o.g = false;
                    }
                }
                sfx("melee");
                effects.addGlow(c.x + c.dir * 20, c.y - 8, 30, "#ff6600", 0.5);
                c.anim.state = "attack";
            } else if (weaponId === "kamikaze") {
                // Launch in 8 directions, pick one
                const dir = Math.floor(Math.random() * 8);
                const angle = (dir / 8) * Math.PI * 2;
                c.vx = Math.cos(angle) * 10;
                c.vy = Math.sin(angle) * 10 - 3;
                c.g = false;
                s.retreat = 3;
                // Explode after delay — frame-based so a restart/turn change cancels it.
                schedule(1.5, () => {
                    if (c.alive) {
                        boom(c.x, c.y - 7, 45, 60, 8, { attacker: c, weaponIdx });
                        c.alive = false;
                        c.hp = 0;
                    }
                });
            } else if (weaponId === "suicide_bomb") {
                // Explode and poison nearby
                boom(c.x, c.y - 7, 30, 0, 0, { poison: 5, attacker: c, weaponIdx });
                // Intoxicate nearby enemies
                for (const o of s.cats) {
                    if (o === c || !o.alive) continue;
                    if (Math.hypot(o.x - c.x, o.y - c.y) < 60) {
                        o.status.poisoned = 5;
                    }
                }
                c.alive = false;
                c.hp = 0;
            } else if (weaponId === "pusher") {
                for (const o of s.cats) {
                    if (o === c || !o.alive) continue;
                    const dxx = (o.x - c.x) * c.dir;
                    if (dxx > -4 && dxx < 25 && Math.abs(o.y - c.y) < 16) {
                        o.vx += c.dir * 2;
                    }
                }
                sfx("melee");
            }

            // === LINE 5: PLACED & WALKERS ===
            else if (weaponId === "dynamite") {
                s.projs.push({ k: "d", x: c.x, y: c.y - 6, vx: c.dir * 0.8, vy: -1, t: 4, age: 0 });
                s.retreat = 4.5;
            } else if (weaponId === "mine") {
                // Each mine arms itself from its own age in step() — no shared-array lookup.
                s.walkerUnits.push({ type: "mine_placed", x: c.x, y: c.y - 3, dir: 1, age: 0, armed: false });
                s.retreat = 1;
            } else if (weaponId === "sheep") {
                s.walkerUnits.push({ type: "sheep", x: c.x + c.dir * 10, y: c.y - 3, dir: c.dir, age: 0 });
            } else if (weaponId === "super_sheep") {
                const sheep = { type: "super_sheep", x: c.x + c.dir * 10, y: c.y - 10, dir: c.dir, vx: 0, vy: -2, age: 0, flying: true };
                s.walkerUnits.push(sheep);
            } else if (weaponId === "mole_bomb") {
                s.walkerUnits.push({ type: "mole", x: c.x + c.dir * 10, y: c.y, dir: c.dir, age: 0, digging: true, digTimer: 0 });
            }

            // === LINE 6: AIR STRIKES ===
            else if (weaponId === "airstrike") {
                for (let i = 0; i < 5; i++) {
                    s.projs.push({ k: "missile", x: s.airX + (i - 2) * 30 + (Math.random() - 0.5) * 10, y: -20 - i * 45, vx: 0, vy: 3, age: 0 });
                }
            } else if (weaponId === "napalm") {
                for (let i = 0; i < 5; i++) {
                    s.projs.push({ k: "napalm", x: s.airX + (i - 2) * 25 + (Math.random() - 0.5) * 15, y: -20 - i * 40, vx: 0, vy: 3.5, age: 0, trail: true, trailColor: "#ff4400" });
                }
            } else if (weaponId === "postal_strike") {
                for (let i = 0; i < 8; i++) {
                    s.projs.push({ k: "g", x: s.airX + (Math.random() - 0.5) * 100, y: -20 - i * 20, vx: s.wind * 0.02 + (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 2, t: 3, age: 0 });
                }
            } else if (weaponId === "mine_rain") {
                for (let i = 0; i < 6; i++) {
                    s.projs.push({ k: "g", x: s.airX + (i - 2.5) * 40 + (Math.random() - 0.5) * 20, y: -20 - i * 30, vx: 0, vy: 4, t: 2.5, age: 0, dmg: 40 });
                }
            } else if (weaponId === "mole_squad") {
                for (let i = 0; i < 4; i++) {
                    s.walkerUnits.push({ type: "mole", x: s.airX + (i - 1.5) * 50, y: surfY(s.airX + (i - 1.5) * 50) - 5, dir: Math.random() > 0.5 ? 1 : -1, age: 0, digging: true, digTimer: 0 });
                }
            }

            // === LINE 7: UTILITY ===
            else if (weaponId === "blowtorch") {
                // Destroy terrain in front
                for (let d = 5; d < 40; d += 3) {
                    const tx = c.x + c.dir * d;
                    const ty = c.y - 7;
                    carve(tx, ty, 6);
                }
                effects.fire(c.x + c.dir * 15, c.y - 8, c.dir);
            } else if (weaponId === "drill") {
                // Drill down
                for (let d = 0; d < 50; d += 3) {
                    carve(c.x, c.y + d, 5);
                }
                c.y += 30;
            } else if (weaponId === "beam" || weaponId === "triple_beam") {
                const count = weaponId === "triple_beam" ? 3 : 1;
                for (let i = 0; i < count; i++) {
                    const bx = c.x + c.dir * (20 + i * 40);
                    const by = surfY(bx) - 2;
                    // Create bridge
                    for (let x = bx - 20; x < bx + 20; x++) {
                        if (x >= 0 && x < W) {
                            const curY = surfY(x);
                            if (curY > by) {
                                mask[by * W + x] = 1;
                                paintBridge(x, by);
                            }
                        }
                    }
                }
                syncCraters();
            } else if (weaponId === "baseball_bat") {
                for (const o of s.cats) {
                    if (o === c || !o.alive) continue;
                    const dxx = (o.x - c.x) * c.dir;
                    if (dxx > -4 && dxx < 25 && Math.abs(o.y - c.y) < 18) {
                        hurt(o, 20);
                        // Home run!
                        o.vx += c.dir * 12;
                        o.vy = -10;
                        o.g = false;
                        effects.addTextPopup(o.x, o.y - 20, "HOME RUN!", "#ffff00", 16);
                    }
                }
                sfx("melee");
                c.anim.state = "attack";
            }

            // === LINE 8: MOBILITY ===
            else if (weaponId === "teleport") {
                c.x = clamp(s.airX, 20, W - 20);
                c.y = surfY(c.x) - 5;
                c.vx = 0; c.vy = 0;
                effects.addGlow(c.x, c.y - 7, 40, "#a855f7", 0.8);
            } else if (weaponId === "scales") {
                const enemy = alive(1 - t)[0];
                if (enemy) {
                    const tempHp = c.hp;
                    c.hp = enemy.hp;
                    enemy.hp = tempHp;
                    effects.addGlow(c.x, c.y - 7, 30, "#22c55e", 0.8);
                    effects.addGlow(enemy.x, enemy.y - 7, 30, "#ef4444", 0.8);
                    effects.addTextPopup(c.x, c.y - 30, "HP Swap!", "#ffff00", 14);
                }
            }

            // === LINE 9: SPECIAL ===
            else if (weaponId === "super_banana") {
                s.projs.push({ k: "banana_manual", x: ox, y: oy, vx: dx * sp, vy: dy * sp, t: 10, age: 0 }); // Long fuse, manual detonation
            } else if (weaponId === "holy_grenade") {
                s.projs.push({ k: "holy", x: ox, y: oy, vx: dx * sp, vy: dy * sp, t: 4, age: 0 });
            } else if (weaponId === "flamethrower") {
                // Shoot flame particles
                for (let i = 0; i < 10; i++) {
                    schedule(i * 50 / 1000, () => {
                        if (!state) return;
                        s.projs.push({
                            k: "fire",
                            x: c.x + c.dir * 10,
                            y: c.y - 8,
                            vx: c.dir * (4 + Math.random() * 3),
                            vy: (Math.random() - 0.5) * 2,
                            life: 0.5,
                            shooter: c,
                            attacker: c, weaponIdx,
                            age: 0
                        });
                    });
                }
            } else if (weaponId === "salvation_army") {
                s.walkerUnits.push({ type: "salvation", x: c.x + c.dir * 10, y: c.y - 3, dir: c.dir, age: 0 });
            } else if (weaponId === "mb_bomb") {
                s.projs.push({ k: "g", x: ox, y: oy, vx: dx * sp * 0.7, vy: dy * sp * 0.7 - 2, t: 5, age: 0, dmg: 120, big: true });
            }

            // === LINE 10: EXOTIC ===
            else if (weaponId === "gasoline") {
                s.projs.push({ k: "g", x: ox, y: oy, vx: dx * sp, vy: dy * sp, t: 3, age: 0 });
                // On explode, creates lingering fire - handled in boom options
            } else if (weaponId === "skunk") {
                s.walkerUnits.push({ type: "skunk", x: c.x + c.dir * 10, y: c.y - 3, dir: c.dir, age: 0 });
            } else if (weaponId === "ming_vase") {
                s.projs.push({ k: "g", x: ox, y: oy, vx: dx * sp, vy: dy * sp, t: 3, age: 0 });
                // On explode, throws glass shards
            } else if (weaponId === "cattle_attack") {
                for (let i = 0; i < 4; i++) {
                    s.projs.push({
                        k: "cattle",
                        x: s.airX + (i - 1.5) * 40,
                        y: -20 - i * 30,
                        vx: (Math.random() - 0.5) * 2,
                        vy: 4,
                        age: 0,
                        trail: true,
                        trailColor: "#ff4400"
                    });
                }
            } else if (weaponId === "carpet_bomb") {
                for (let i = 0; i < 8; i++) {
                    s.projs.push({
                        k: "burrito",
                        x: s.airX + (i - 3.5) * 25,
                        y: -10 - i * 15,
                        vx: 0, vy: 4 + Math.random(),
                        age: 0
                    });
                }
            }

            // === LINE 11: ULTIMATE ===
            else if (weaponId === "mad_cow") {
                const count = 1 + Math.floor(Math.random() * 5);
                for (let i = 0; i < count; i++) {
                    s.walkerUnits.push({
                        type: "cow",
                        x: c.x + c.dir * (15 + i * 20),
                        y: c.y - 3,
                        dir: c.dir,
                        age: i * 0.3
                    });
                }
            } else if (weaponId === "old_lady") {
                s.walkerUnits.push({ type: "granny", x: c.x + c.dir * 10, y: c.y - 3, dir: c.dir, age: 0 });
            } else if (weaponId === "concrete_donkey") {
                // Giant donkey falls from sky
                for (let i = 0; i < 3; i++) {
                    s.projs.push({
                        k: "donkey",
                        x: s.airX + (i - 1) * 50,
                        y: -50 - i * 60,
                        vx: 0, vy: 2 + i * 0.5,
                        age: 0
                    });
                }
            } else if (weaponId === "nuke_test") {
                // Nuke! Poison all enemies
                effects.shake(25);
                effects.addGlow(W / 2, H / 2, 400, "#ffff00", 2);
                for (const o of s.cats) {
                    if (o.team !== t && o.alive) {
                        o.status.poisoned = 10;
                        hurt(o, 30);
                    }
                }
                // Water rises faster
                s.nukeMode = true;
            } else if (weaponId === "armageddon") {
                // Rain of bombs everywhere
                effects.shake(30);
                for (let i = 0; i < 20; i++) {
                    schedule(i * 200 / 1000, () => {
                        if (!state) return;
                        const rx = Math.random() * W;
                        s.projs.push({
                            k: "missile",
                            x: rx,
                            y: -20 - Math.random() * 100,
                            vx: 0, vy: 4,
                            age: 0, attacker: c, weaponIdx
                        });
                    });
                }
            }

            // === LINE 12: UTILITY ===
            else if (weaponId === "skip") {
                s.timer = 0;
                s.charging = false;
                s.power = 0;
                s.phase = "resolve";
                s.settle = 0;
                return;
            } else if (weaponId === "surrender") {
                for (const cat of s.cats) {
                    if (cat.team === t) {
                        cat.alive = false;
                        cat.hp = 0;
                    }
                }
                s.phase = "resolve";
                s.settle = 0;
                return;
            } else if (weaponId === "freeze") {
                c.status.frozen = 3;
                effects.addGlow(c.x, c.y - 7, 25, "#88ccff", 1);
            } else if (weaponId === "magic_bullet") {
                const target = findNearestEnemy(c);
                s.projs.push({
                    k: "magic",
                    x: ox, y: oy,
                    vx: dx * sp * 1.2, vy: dy * sp * 1.2,
                    age: 0, target,
                    trail: true, trailColor: "#a855f7",
                    boomOptions: { burn: 2 }
                });
            }

            // Tag everything this shot spawned so explosions credit the right cat/weapon.
            for (let i = projStart; i < s.projs.length; i++) {
                if (s.projs[i].attacker === undefined && s.projs[i].shooter === undefined) {
                    s.projs[i].attacker = attacker;
                    s.projs[i].weaponIdx = weaponIdx;
                }
            }
            for (let i = walkerStart; i < s.walkerUnits.length; i++) {
                if (s.walkerUnits[i].attacker === undefined) {
                    s.walkerUnits[i].attacker = attacker;
                    s.walkerUnits[i].weaponIdx = weaponIdx;
                }
            }

            s.charging = false; s.power = 0; s.phase = "resolve"; s.settle = 0;
        }

        function findNearestEnemy(c) {
            const enemies = alive(1 - c.team);
            if (enemies.length === 0) return null;
            let nearest = enemies[0], minDist = Infinity;
            for (const e of enemies) {
                const d = Math.hypot(e.x - c.x, e.y - c.y);
                if (d < minDist) { minDist = d; nearest = e; }
            }
            return nearest;
        }

        function applyAction(a, actor) {
            const s = state;
            if (!s) return;
            const team = online ? (actor === 0 ? s.hostTeam : 1 - s.hostTeam) : actor;
            if (s.phase !== "aim" && s.phase !== "resolve") return;
            if (team !== s.turnTeam) return;
            const c = s.cats[s.cur];
            if (!c || !c.alive) return;
            const aim = s.phase === "aim";

            switch (a.type) {
                case "keys": s.keys[team] = { l: a.l ? 1 : 0, r: a.r ? 1 : 0, u: a.u ? 1 : 0, d: a.d ? 1 : 0 }; break;
                case "jump": if (c.g && (aim || s.retreat > 0)) { c.vy = -4.2; c.vx = c.dir * 1.6; c.g = false; } break;
                case "weapon": if (aim && !s.charging) s.weapon = clamp(a.w | 0, 0, WEAPONS.length - 1); break;
                case "aim": if (aim) { c.dir = a.dir > 0 ? 1 : -1; s.aim = clamp(+a.a || 0, -60, 85); } break;
                case "airx": if (aim) s.airX = clamp(+a.x || 0, 10, W - 10); break;
                case "charge": if (aim && !s.charging && s.ammo[team][s.weapon] !== 0) { s.charging = true; s.power = cheats.max ? 100 : 0; } break;
                case "release":
                    if (aim && s.charging) fire();
                    // Also detonate sheep/banana
                    else if (s.phase === "resolve") {
                        for (const p of s.projs) {
                            if (p.k === "sheep" || p.k === "banana_manual") p.detonate = true;
                        }
                        for (const w of s.walkerUnits) {
                            if (w.type === "sheep" || w.type === "salvation" || w.type === "super_sheep") w.detonate = true;
                        }
                    }
                    break;
                default: break;
            }
        }

        function submitAction(a) {
            if (online && !isHost) { room.sendAction(a).catch(console.warn); return; }
            applyAction(a, online ? 0 : state.turnTeam);
        }

        function canAct() {
            const s = state;
            if (!s || ui.setup) return false;
            if (ui.help || ui.cheat || ui.pause || ui.weaponMenu) return false;
            if (s.phase !== "aim" && s.phase !== "resolve") return false;
            return online ? s.turnTeam === myTeam() : s.mode === "local" || s.turnTeam === 0;
        }
        const act = (a) => { if (canAct()) submitAction(a); };

        // ============= BOT AI (IMPROVED) =============
        let bot = {};
        const botReset = () => { bot = { st: "wait", w: 0.9, mv: 0, lx: 0, lt: 0, flee: 0 }; };

        function simRocket(x, y, vx, vy, wind, tx, ty, me) {
            for (let i = 0; i < 500; i++) {
                vy += 0.15; vx += wind * 0.0012;
                const n = Math.ceil(Math.hypot(vx, vy));
                for (let j = 0; j < n; j++) {
                    x += vx / n; y += vy / n;
                    if (solid(x, y) || hitsCat(x, y, me)) {
                        let pen = 0;
                        for (const o of state.cats) if (o.alive && o !== me && o.team === me.team && Math.hypot(o.x - x, o.y - 7 - y) < 40) pen += 150;
                        if (Math.hypot(me.x - x, me.y - 7 - y) < 48) pen += 250;
                        return Math.hypot(x - tx, y - ty) + pen;
                    }
                }
                if (x < -50 || x > W + 50 || y > H) return 1e9;
            }
            return 1e9;
        }

        function solveRocket(c, dir, t, wind) {
            let best = { d: 1e9, a: 30, p: 60 };
            for (let a = -15; a <= 80; a += 2.5) for (let p = 20; p <= 100; p += 4) {
                const r = (a * Math.PI) / 180, spd = 2 + p * 0.08;
                const d = simRocket(c.x + dir * Math.cos(r) * 12, c.y - 8 - Math.sin(r) * 12, dir * Math.cos(r) * spd, -Math.sin(r) * spd, wind, t.x, t.y - 7, c);
                if (d < best.d) best = { d, a, p };
            }
            return best;
        }

        function botPlan(c) {
            const s = state, df = s.diff;
            const enemies = alive(0);
            const score = (t) => Math.abs(t.x - c.x) + (df === "easy" ? 0 : t.hp * (df === "medium" ? 1.2 : 2.5));
            const t = enemies.sort((a, b) => score(a) - score(b))[0];
            bot.t = t;
            const dx = t.x - c.x, ad = Math.abs(dx);
            let gx = c.x;
            if (ad > 380) gx = c.x + Math.sign(dx) * (ad - 340);
            else if (df !== "easy" && ad > 60) {
                let by = surfY(c.x), bx = c.x;
                for (let x = c.x - 90; x <= c.x + 90; x += 6) {
                    if (x < 20 || x > W - 20) continue;
                    const y = surfY(x); if (y < by - 10) { by = y; bx = x; }
                }
                gx = bx;
            }
            bot.gx = clamp(gx, 16, W - 16); bot.st = "move"; bot.mv = 0; bot.lx = c.x; bot.lt = 0;
        }

        function botSolve(c) {
            const s = state;
            const t = bot.t && bot.t.alive ? bot.t : alive(0)[0];
            if (!t) { bot.shot = { w: 0, aim: 30, pow: 50, dir: c.dir }; return; }
            const dx = t.x - c.x, dy = c.y - 8 - (t.y - 7), ad = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
            const E = { easy: [10, 18], medium: [4, 7], hard: [1.2, 2] }[s.diff];
            const rnd = () => Math.random() * 2 - 1, has = (w) => s.ammo[1][w] !== 0;
            let sh = null;

            // Smarter weapon selection
            if (ad < 22 && Math.abs(dy) < 16) sh = { w: 15, aim: 0, pow: 1 }; // Punch
            else if (ad < 35 && has(16) && Math.random() < 0.7) sh = { w: 16, aim: 0, pow: 1 }; // Dragon ball
            else if (ad < 48 && s.diff !== "easy" && has(20) && Math.random() < 0.7) sh = { w: 20, aim: 0, pow: 1 }; // Dynamite (WEAPONS[20])
            else if (ad < 150 && has(10) && Math.random() < 0.5) sh = { w: 10, aim: clamp((Math.atan2(dy, ad) * 180) / Math.PI + rnd() * E[0], -60, 85), pow: 1 }; // Shotgun
            else if (ad < 240 && has(2) && Math.random() < 0.45) sh = { w: 2, aim: clamp((Math.atan2(dy, ad) * 180) / Math.PI + rnd() * E[0], -60, 85), pow: 1 };
            else if (ad > 220 && has(25) && s.diff !== "easy" && Math.random() < 0.4) sh = { w: 25, aim: 0, pow: 1, ax: clamp(t.x + rnd() * E[0] * 8, 10, W - 10) }; // Airstrike
            else if (ad > 160 && has(26) && Math.random() < 0.3) sh = { w: 26, aim: 0, pow: 1, ax: clamp(t.x + rnd() * E[0] * 6, 10, W - 10) }; // Napalm
            else if (ad > 120 && has(1) && Math.random() < 0.28) sh = { w: 1, aim: clamp((Math.atan2(dy, ad) * 180) / Math.PI + rnd() * E[0], -60, 85), pow: 1 }; // Homing
            else if (ad < 280 && has(41) && Math.random() < 0.2) sh = { w: 41, aim: clamp((Math.atan2(dy, ad) * 180) / Math.PI + rnd() * E[0], -60, 85), pow: clamp(45 + Math.random() * 35, 20, 100) }; // Holy grenade
            if (!sh) {
                const b = solveRocket(c, dir, t, s.wind);
                sh = { w: 0, aim: clamp(b.a + rnd() * E[0], -60, 85), pow: clamp(b.p * (1 + (rnd() * E[1]) / 100), 10, 100) };
            }
            sh.dir = dir; bot.shot = sh;
        }

        function botStep() {
            const s = state;
            if (s.mode !== "ai" || s.turnTeam !== 1) return;
            const c = s.cats[s.cur];
            if (!c || !c.alive) return;
            const k = (s.keys[1] = { l: 0, r: 0, u: 0, d: 0 });
            if (s.phase === "resolve") { if (s.retreat > 0 && bot.flee) (bot.flee > 0 ? (k.r = 1) : (k.l = 1)); return; }
            if (s.phase !== "aim") return;
            if (s.timer < 1.5 && bot.st !== "shoot") { botSolve(c); bot.st = "shoot"; }
            if (bot.st === "wait") { bot.w -= DT; if (bot.w <= 0) botPlan(c); return; }
            if (bot.st === "move") {
                const dx = bot.gx - c.x; bot.mv += DT;
                if (Math.abs(dx) < 5 || bot.mv > 7) { botSolve(c); bot.st = "shoot"; return; }
                dx > 0 ? (k.r = 1) : (k.l = 1);
                bot.lt += DT;
                if (bot.lt > 0.5) { if (Math.abs(c.x - bot.lx) < 3) applyAction({ type: "jump" }, 1); bot.lx = c.x; bot.lt = 0; }
                return;
            }
            if (bot.st === "shoot") {
                const sh = bot.shot;
                c.dir = sh.dir; s.weapon = sh.w; if (sh.ax !== undefined) s.airX = sh.ax;
                const da = sh.aim - s.aim;
                if (Math.abs(da) > 1.2) { s.aim += Math.sign(da) * Math.min(Math.abs(da), 70 * DT); return; }
                s.aim = sh.aim;
                if (!s.charging) { applyAction({ type: "charge" }, 1); return; }
                if (s.power >= sh.pow) { if (sh.w === 20) bot.flee = -sh.dir; applyAction({ type: "release" }, 1); bot.st = "done"; }
            }
        }

        // ============= MAIN STEP =============
        function control(c) {
            const s = state, k = keysFor(s.turnTeam) || {};
            if (s.phase === "aim") {
                if (!s.charging) {
                    const w = WEAPONS[s.weapon];
                    if (w.cat === "air" || w.cat === "air_fire" || w.cat === "air_paper" || w.cat === "air_mines" || w.cat === "air_moles" || w.cat === "air_cattle" || w.cat === "air_burritos" || w.cat === "air_donkey") {
                        if (k.l) s.airX = clamp(s.airX - 4, 10, W - 10);
                        if (k.r) s.airX = clamp(s.airX + 4, 10, W - 10);
                    } else if (w.id === "teleport") {
                        if (k.l) s.airX = clamp(s.airX - 4, 10, W - 10);
                        if (k.r) s.airX = clamp(s.airX + 4, 10, W - 10);
                    } else {
                        if (k.l) walk(c, -1); else if (k.r) walk(c, 1);
                    }
                }
                if (k.u) s.aim = clamp(s.aim + 60 * DT, -60, 85);
                if (k.d) s.aim = clamp(s.aim - 60 * DT, -60, 85);
            } else if (s.phase === "resolve" && s.retreat > 0) {
                if (k.l) walk(c, -1); else if (k.r) walk(c, 1);
            }
        }

        function motion() {
            const s = state;
            for (const p of s.projs) { p.x += p.vx; p.y += p.vy; p.vy += p.k === "m" ? 0.05 : 0.12; }
            if (s.phase === "aim") s.timer = Math.max(0, s.timer - DT);
            if (s.charging) s.power = Math.min(100, s.power + 70 * DT);
        }

        function step() {
            const s = state;
            if (!s) return;
            if (s.bannerT > 0) s.bannerT -= DT;

            effects.update(DT);

            s.cats.forEach(stepCat);
            stepWalkerUnits();
            stepCrates();

            // Check mine collisions (arming is age-based — every mine tracks its own timer)
            for (const w of [...s.walkerUnits]) {
                if (!s.walkerUnits.includes(w)) continue;
                if (w.type !== "mine_placed") continue;
                if (!w.armed && w.age >= 2) w.armed = true;
                if (!w.armed) continue;
                for (const c of s.cats) {
                    if (c.alive && Math.hypot(c.x - w.x, c.y - w.y) < 15) {
                        boom(w.x, w.y, 45, 60, 8, boomOpts(w));
                        removeWalker(w);
                        break;
                    }
                }
            }

            if (!sim) { motion(); return; }
            stepTimers();
            stepProjs();
            if (s.phase === "over") return;
            const c = s.cats[s.cur];
            botStep();
            if (c && c.alive) control(c);
            if (s.charging) { s.power = Math.min(100, s.power + 70 * DT); if (s.power >= 100) fire(); }
            if (s.phase === "aim") {
                if (!cheats.freeze) s.timer -= DT;
                if (s.timer <= 0 || !c || !c.alive) { s.timer = 0; s.charging = false; s.power = 0; s.phase = "resolve"; s.settle = 0; }
            } else if (s.phase === "resolve") {
                if (s.retreat > 0) s.retreat -= DT;
                const busy = s.projs.length > 0 || s.walkerUnits.length > 0 || s.cats.some((t) => t.alive && (!t.g || Math.abs(t.vx) > 0.1)) || s.crates.some((cr) => cr.vy > 0);
                if (!busy && s.retreat <= 0) { s.settle += DT; if (s.settle > 0.8) endTurn(); } else s.settle = 0;
            }
        }

        // ============= DRAWING (3D-like visuals) =============
        let lastEv = 0;

        function processEvents() {
            for (const e of state.evts) {
                if (e.n <= lastEv) continue;
                lastEv = e.n;
                sfx(e.s === "tr" ? "shot" : e.s);
            }
        }

        function drawCat3D(g, c, isCur, T) {
            const col = TEAMS[c.team].c;
            const col2 = TEAMS[c.team].c2;
            const hurtFlash = c.anim.hurt > 0 ? Math.sin(c.anim.hurt * 30) * 0.5 + 0.5 : 0;

            g.save();
            g.translate(c.x + effects.screenShake.x, c.y + effects.screenShake.y);

            // Shadow
            g.fillStyle = "rgba(0,0,0,0.2)";
            g.beginPath();
            g.ellipse(0, 0, 8, 3, 0, 0, Math.PI * 2);
            g.fill();

            // Scale based on facing
            g.scale(c.dir, 1);

            const bodyBob = c.anim.state === "idle" ? Math.sin(T * 3 + c.id) * 0.5 : 0;
            const walkCycle = c.anim.state === "walk" ? Math.sin(c.anim.frame) * 2 : 0;

            // Body - 3D effect with gradient
            const bodyGrad = g.createLinearGradient(-6, -14 + bodyBob, 6, -14 + bodyBob);
            bodyGrad.addColorStop(0, hurtFlash > 0.3 ? "#fff" : col);
            bodyGrad.addColorStop(0.5, hurtFlash > 0.3 ? "#faa" : col);
            bodyGrad.addColorStop(1, col2);
            g.fillStyle = bodyGrad;
            g.beginPath();
            g.ellipse(0, -8 + bodyBob, 7, 9, 0, 0, Math.PI * 2);
            g.fill();

            // Body highlight
            g.fillStyle = "rgba(255,255,255,0.3)";
            g.beginPath();
            g.ellipse(-2, -12 + bodyBob, 3, 4, -0.3, 0, Math.PI * 2);
            g.fill();

            // Legs
            const legColor = col2;
            g.fillStyle = legColor;
            // Back leg
            g.beginPath();
            g.ellipse(-3, -1 + walkCycle * 0.5, 3, 4, 0, 0, Math.PI * 2);
            g.fill();
            // Front leg
            g.beginPath();
            g.ellipse(3, -1 - walkCycle * 0.5, 3, 4, 0, 0, Math.PI * 2);
            g.fill();

            // Tail
            g.strokeStyle = col;
            g.lineWidth = 3;
            g.lineCap = "round";
            const tailWag = Math.sin(T * 4 + c.id) * 0.3;
            g.beginPath();
            g.moveTo(-5, -5 + bodyBob);
            g.quadraticCurveTo(-12, -8 + tailWag * 5, -10, -14 + tailWag * 3);
            g.stroke();

            // Ears
            const earColor = hurtFlash > 0.3 ? "#faa" : col;
            g.fillStyle = earColor;
            // Left ear
            g.beginPath();
            g.moveTo(-4, -15 + bodyBob);
            g.lineTo(-7, -21 + bodyBob);
            g.lineTo(-1, -17 + bodyBob);
            g.closePath();
            g.fill();
            // Inner ear
            g.fillStyle = "#ffb3b3";
            g.beginPath();
            g.moveTo(-4, -16 + bodyBob);
            g.lineTo(-5.5, -19 + bodyBob);
            g.lineTo(-2.5, -17 + bodyBob);
            g.closePath();
            g.fill();

            // Right ear
            g.fillStyle = earColor;
            g.beginPath();
            g.moveTo(4, -15 + bodyBob);
            g.lineTo(7, -21 + bodyBob);
            g.lineTo(1, -17 + bodyBob);
            g.closePath();
            g.fill();
            g.fillStyle = "#ffb3b3";
            g.beginPath();
            g.moveTo(4, -16 + bodyBob);
            g.lineTo(5.5, -19 + bodyBob);
            g.lineTo(2.5, -17 + bodyBob);
            g.closePath();
            g.fill();

            // Head (slightly bigger, overlapping body)
            const headGrad = g.createRadialGradient(0, -14 + bodyBob, 2, 0, -14 + bodyBob, 7);
            headGrad.addColorStop(0, hurtFlash > 0.3 ? "#fff" : col);
            headGrad.addColorStop(1, col2);
            g.fillStyle = headGrad;
            g.beginPath();
            g.arc(0, -14 + bodyBob, 6, 0, Math.PI * 2);
            g.fill();

            // Eyes
            const blinkPhase = Math.sin(T * 0.5 + c.id * 2);
            const eyeOpen = blinkPhase > 0.95 ? 0.2 : 1;

            // Eye whites
            g.fillStyle = "#fff";
            g.beginPath();
            g.ellipse(2.5, -15 + bodyBob, 2.2, 2.2 * eyeOpen, 0, 0, Math.PI * 2);
            g.fill();
            g.beginPath();
            g.ellipse(-1, -15 + bodyBob, 2, 2 * eyeOpen, 0, 0, Math.PI * 2);
            g.fill();

            // Pupils
            if (eyeOpen > 0.5) {
                g.fillStyle = "#1a1a2e";
                g.beginPath();
                g.arc(3, -15 + bodyBob, 1.2, 0, Math.PI * 2);
                g.fill();
                g.beginPath();
                g.arc(-0.5, -15 + bodyBob, 1.1, 0, Math.PI * 2);
                g.fill();

                // Eye shine
                g.fillStyle = "#fff";
                g.beginPath();
                g.arc(3.3, -15.5 + bodyBob, 0.5, 0, Math.PI * 2);
                g.fill();
            }

            // Nose
            g.fillStyle = "#ff8888";
            g.beginPath();
            g.moveTo(4, -13 + bodyBob);
            g.lineTo(5.5, -12.5 + bodyBob);
            g.lineTo(4, -12 + bodyBob);
            g.closePath();
            g.fill();

            // Mouth
            g.strokeStyle = "#333";
            g.lineWidth = 0.8;
            g.beginPath();
            g.moveTo(4, -11.5 + bodyBob);
            g.quadraticCurveTo(5, -11 + bodyBob, 5.5, -12 + bodyBob);
            g.stroke();

            // Whiskers
            g.strokeStyle = "rgba(255,255,255,0.6)";
            g.lineWidth = 0.5;
            for (let i = -1; i <= 1; i += 2) {
                g.beginPath();
                g.moveTo(5, -13 + bodyBob + i * 1.5);
                g.lineTo(10, -13.5 + bodyBob + i * 2);
                g.stroke();
                g.beginPath();
                g.moveTo(5, -12 + bodyBob + i * 1.5);
                g.lineTo(10, -11.5 + bodyBob + i * 2);
                g.stroke();
            }

            // Status effects visual
            if (c.status.frozen > 0) {
                g.fillStyle = "rgba(136,204,255,0.5)";
                g.beginPath();
                g.arc(0, -10, 12, 0, Math.PI * 2);
                g.fill();
                g.strokeStyle = "#88ccff";
                g.lineWidth = 2;
                g.stroke();
            }
            if (c.status.burning > 0) {
                // Fire particles handled by effects system
            }
            if (c.status.poisoned > 0) {
                g.fillStyle = "rgba(100,255,100,0.3)";
                g.beginPath();
                g.arc(0, -10, 10, 0, Math.PI * 2);
                g.fill();
            }

            g.restore();

            // Name and HP
            g.save();
            g.translate(effects.screenShake.x, effects.screenShake.y);

            // HP bar background
            const barWidth = 30;
            const barX = c.x - barWidth / 2;
            const barY = c.y - 32;
            g.fillStyle = "rgba(0,0,0,0.5)";
            g.fillRect(barX - 1, barY - 1, barWidth + 2, 6);

            // HP bar fill
            const hpRatio = clamp(c.hp / (c.maxHp || 100), 0, 1);
            const hpColor = hpRatio > 0.5 ? "#22c55e" : hpRatio > 0.25 ? "#eab308" : "#ef4444";
            g.fillStyle = hpColor;
            g.fillRect(barX, barY, barWidth * hpRatio, 4);

            // Name label
            g.font = "bold 10px system-ui,sans-serif";
            g.textAlign = "center";
            const label = isCur ? `${c.name}` : `${c.name}`;
            const tw = g.measureText(label).width + 8;

            g.fillStyle = "rgba(0,0,0,0.6)";
            g.fillRect(c.x - tw / 2, barY - 14, tw, 12);
            g.fillStyle = "#fff";
            g.fillText(label, c.x, barY - 5);

            // HP text
            g.font = "bold 8px system-ui";
            g.fillStyle = "#fff";
            g.fillText(`${Math.ceil(c.hp)}`, c.x, barY + 3);

            g.restore();

            // Current indicator — shake together with the cat so it stays glued to it.
            if (isCur && state.phase === "aim") {
                g.save();
                g.translate(effects.screenShake.x, effects.screenShake.y);
                const by = Math.sin(T * 6) * 2;
                g.fillStyle = col;
                g.strokeStyle = "#000";
                g.lineWidth = 2;
                g.beginPath();
                g.moveTo(c.x - 6, c.y - 42 + by);
                g.lineTo(c.x + 6, c.y - 42 + by);
                g.lineTo(c.x, c.y - 36 + by);
                g.closePath();
                g.fill();
                g.stroke();
                g.restore();
            }
        }

        function drawProjectile3D(g, p, T) {
            g.save();
            g.translate(p.x, p.y);

            const k = p.k;

            if (k === "r" || k === "rocket") {
                // Rocket with 3D body
                const angle = Math.atan2(p.vy, p.vx);
                g.rotate(angle);

                // Body
                const bodyGrad = g.createLinearGradient(-6, -3, -6, 3);
                bodyGrad.addColorStop(0, "#666");
                bodyGrad.addColorStop(0.5, "#333");
                bodyGrad.addColorStop(1, "#111");
                g.fillStyle = bodyGrad;
                g.beginPath();
                g.moveTo(8, 0);
                g.lineTo(-6, -3);
                g.lineTo(-6, 3);
                g.closePath();
                g.fill();

                // Nose cone
                g.fillStyle = "#ef4444";
                g.beginPath();
                g.moveTo(8, 0);
                g.lineTo(5, -2);
                g.lineTo(5, 2);
                g.closePath();
                g.fill();

                // Fins
                g.fillStyle = "#444";
                g.beginPath();
                g.moveTo(-6, -3);
                g.lineTo(-10, -5);
                g.lineTo(-8, -2);
                g.closePath();
                g.fill();
                g.beginPath();
                g.moveTo(-6, 3);
                g.lineTo(-10, 5);
                g.lineTo(-8, 2);
                g.closePath();
                g.fill();

                // Flame
                const flameLen = 4 + Math.random() * 3;
                const flameGrad = g.createLinearGradient(-6, 0, -6 - flameLen, 0);
                flameGrad.addColorStop(0, "#ff6600");
                flameGrad.addColorStop(0.5, "#ffcc00");
                flameGrad.addColorStop(1, "transparent");
                g.fillStyle = flameGrad;
                g.beginPath();
                g.moveTo(-6, -2);
                g.lineTo(-6 - flameLen, 0);
                g.lineTo(-6, 2);
                g.closePath();
                g.fill();
            } else if (k === "homing" || k === "homing_power" || k === "magic") {
                const angle = Math.atan2(p.vy, p.vx);
                g.rotate(angle);

                const color = k === "magic" ? "#a855f7" : k === "homing_power" ? "#fff" : "#ff4444";

                // Missile body
                g.fillStyle = "#333";
                g.beginPath();
                g.ellipse(0, 0, 8, 3, 0, 0, Math.PI * 2);
                g.fill();

                // Glow
                g.shadowColor = color;
                g.shadowBlur = 10;
                g.fillStyle = color;
                g.beginPath();
                g.arc(5, 0, 2, 0, Math.PI * 2);
                g.fill();
                g.shadowBlur = 0;
            } else if (k === "mortar") {
                const angle = Math.atan2(p.vy, p.vx);
                g.rotate(angle);

                g.fillStyle = "#4a5";
                g.beginPath();
                g.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2);
                g.fill();
                g.fillStyle = "#2a3";
                g.beginPath();
                g.arc(7, 0, 3, 0, Math.PI * 2);
                g.fill();
            } else if (k === "sheep") {
                // Flying sheep!
                const bounce = Math.sin(T * 8) * 2;

                // Body (wool)
                g.fillStyle = "#f5f5f5";
                g.beginPath();
                g.ellipse(0, bounce, 8, 6, 0, 0, Math.PI * 2);
                g.fill();

                // Wool puffs
                g.fillStyle = "#fff";
                for (let i = 0; i < 5; i++) {
                    const a = (i / 5) * Math.PI * 2;
                    g.beginPath();
                    g.arc(Math.cos(a) * 5, bounce + Math.sin(a) * 4, 3, 0, Math.PI * 2);
                    g.fill();
                }

                // Head
                g.fillStyle = "#333";
                g.beginPath();
                g.arc(6, -2 + bounce, 4, 0, Math.PI * 2);
                g.fill();

                // Eyes
                g.fillStyle = "#fff";
                g.beginPath();
                g.arc(7, -3 + bounce, 1.5, 0, Math.PI * 2);
                g.fill();
                g.fillStyle = "#000";
                g.beginPath();
                g.arc(7.5, -3 + bounce, 0.7, 0, Math.PI * 2);
                g.fill();
            } else if (k === "g" || k === "grenade" || k === "cluster") {
                // Grenade
                const pulse = p.t < 1 ? Math.sin(T * 20) * 0.3 + 0.7 : 1;

                g.fillStyle = p.mini ? "#666" : "#334155";
                g.beginPath();
                g.arc(0, 0, p.mini ? 3 : 5, 0, Math.PI * 2);
                g.fill();

                // Highlight
                g.fillStyle = "rgba(255,255,255,0.3)";
                g.beginPath();
                g.arc(-1, -1, p.mini ? 1 : 2, 0, Math.PI * 2);
                g.fill();

                // Fuse
                g.strokeStyle = "#888";
                g.lineWidth = 1;
                g.beginPath();
                g.moveTo(0, -5);
                g.lineTo(2, -7);
                g.stroke();

                // Spark
                if (p.t < 1.5) {
                    g.fillStyle = `rgba(255,${100 + Math.random() * 155},0,${pulse})`;
                    g.beginPath();
                    g.arc(2, -7, 2, 0, Math.PI * 2);
                    g.fill();
                }

                // Timer
                if (!p.mini && p.t > 0) {
                    g.fillStyle = "#fff";
                    g.font = "bold 8px system-ui";
                    g.textAlign = "center";
                    g.fillText(Math.ceil(p.t), 0, -10);
                }
            } else if (k === "banana" || k === "banana_manual") {
                // Banana bomb
                g.rotate(Math.sin(T * 5) * 0.3);

                g.fillStyle = "#fbbf24";
                g.beginPath();
                g.arc(0, 0, 5, 0.3, Math.PI - 0.3);
                g.quadraticCurveTo(0, 8, -2, 3);
                g.closePath();
                g.fill();

                g.fillStyle = "#92400e";
                g.beginPath();
                g.arc(4, -2, 1.5, 0, Math.PI * 2);
                g.fill();
            } else if (k === "holy") {
                // Holy grenade - glowing
                g.shadowColor = "#ffff00";
                g.shadowBlur = 15;

                g.fillStyle = "#fff";
                g.beginPath();
                g.arc(0, 0, 6, 0, Math.PI * 2);
                g.fill();

                g.fillStyle = "#ffd700";
                g.beginPath();
                g.arc(0, 0, 4, 0, Math.PI * 2);
                g.fill();

                g.shadowBlur = 0;

                // Cross
                g.strokeStyle = "#fff";
                g.lineWidth = 2;
                g.beginPath();
                g.moveTo(0, -3);
                g.lineTo(0, 3);
                g.moveTo(-2, -1);
                g.lineTo(2, -1);
                g.stroke();
            } else if (k === "d" || k === "dynamite") {
                // Dynamite sticks
                g.fillStyle = "#dc2626";
                g.fillRect(-2, -7, 4, 12);

                // Bands
                g.fillStyle = "#000";
                g.fillRect(-2, -5, 4, 1);
                g.fillRect(-2, 2, 4, 1);

                // Fuse
                g.strokeStyle = "#888";
                g.lineWidth = 1;
                g.beginPath();
                g.moveTo(0, -7);
                g.quadraticCurveTo(3, -10, 2, -12);
                g.stroke();

                // Spark
                g.fillStyle = "#ff6600";
                g.beginPath();
                g.arc(2, -12, 2 + Math.random(), 0, Math.PI * 2);
                g.fill();

                // Timer
                g.fillStyle = "#fff";
                g.font = "bold 10px system-ui";
                g.textAlign = "center";
                g.fillText(Math.max(0, Math.ceil(p.t)), 0, -16);
            } else if (k === "m" || k === "missile" || k === "napalm" || k === "cattle" || k === "burrito" || k === "donkey") {
                // Air strike missiles
                if (k === "cattle") {
                    // Flaming sheep
                    g.fillStyle = "#f5f5f5";
                    g.beginPath();
                    g.ellipse(0, 0, 6, 5, 0, 0, Math.PI * 2);
                    g.fill();
                    g.fillStyle = "#333";
                    g.beginPath();
                    g.arc(4, -2, 3, 0, Math.PI * 2);
                    g.fill();
                    // Fire trail
                    g.fillStyle = "rgba(255,100,0,0.7)";
                    g.beginPath();
                    g.arc(0, -8, 4, 0, Math.PI * 2);
                    g.fill();
                } else if (k === "donkey") {
                    // Concrete donkey - BIG
                    g.fillStyle = "#666";
                    g.beginPath();
                    g.ellipse(0, 0, 12, 15, 0, 0, Math.PI * 2);
                    g.fill();
                    g.fillStyle = "#444";
                    g.beginPath();
                    g.ellipse(0, -12, 6, 8, 0, 0, Math.PI * 2);
                    g.fill();
                    // Ears
                    g.beginPath();
                    g.ellipse(-4, -18, 2, 5, -0.3, 0, Math.PI * 2);
                    g.fill();
                    g.beginPath();
                    g.ellipse(4, -18, 2, 5, 0.3, 0, Math.PI * 2);
                    g.fill();
                } else if (k === "burrito") {
                    g.fillStyle = "#dc2626";
                    g.beginPath();
                    g.ellipse(0, 0, 4, 6, 0, 0, Math.PI * 2);
                    g.fill();
                    g.fillStyle = "#fbbf24";
                    g.beginPath();
                    g.ellipse(0, -3, 3, 2, 0, 0, Math.PI * 2);
                    g.fill();
                } else {
                    const color = k === "napalm" ? "#ff4400" : "#ef4444";
                    g.fillStyle = color;
                    g.beginPath();
                    g.moveTo(0, 5);
                    g.lineTo(-3, -3);
                    g.lineTo(3, -3);
                    g.closePath();
                    g.fill();

                    // Fins
                    g.fillStyle = "#333";
                    g.beginPath();
                    g.moveTo(-3, -1);
                    g.lineTo(-6, 2);
                    g.lineTo(-3, 2);
                    g.closePath();
                    g.fill();
                    g.beginPath();
                    g.moveTo(3, -1);
                    g.lineTo(6, 2);
                    g.lineTo(3, 2);
                    g.closePath();
                    g.fill();
                }
            } else if (k === "bullet" || k === "arrow") {
                const angle = Math.atan2(p.vy, p.vx);
                g.rotate(angle);

                if (k === "arrow") {
                    // Arrow
                    g.strokeStyle = "#8b4513";
                    g.lineWidth = 2;
                    g.beginPath();
                    g.moveTo(-8, 0);
                    g.lineTo(6, 0);
                    g.stroke();

                    // Arrowhead
                    g.fillStyle = "#666";
                    g.beginPath();
                    g.moveTo(8, 0);
                    g.lineTo(5, -2);
                    g.lineTo(5, 2);
                    g.closePath();
                    g.fill();

                    // Feathers
                    g.fillStyle = "#fff";
                    g.beginPath();
                    g.moveTo(-8, 0);
                    g.lineTo(-10, -2);
                    g.lineTo(-7, 0);
                    g.closePath();
                    g.fill();
                    g.beginPath();
                    g.moveTo(-8, 0);
                    g.lineTo(-10, 2);
                    g.lineTo(-7, 0);
                    g.closePath();
                    g.fill();
                } else {
                    // Bullet
                    g.fillStyle = "#ffd700";
                    g.beginPath();
                    g.ellipse(0, 0, 4, 1.5, 0, 0, Math.PI * 2);
                    g.fill();
                    g.fillStyle = "#ff6600";
                    g.beginPath();
                    g.arc(-3, 0, 1, 0, Math.PI * 2);
                    g.fill();
                }
            } else if (k === "fire") {
                // Flamethrower fire
                const size = (p.life || 0.5) * 10;
                const grad = g.createRadialGradient(0, 0, 0, 0, 0, size);
                grad.addColorStop(0, "rgba(255,255,200,0.8)");
                grad.addColorStop(0.3, "rgba(255,150,0,0.6)");
                grad.addColorStop(0.7, "rgba(255,50,0,0.3)");
                grad.addColorStop(1, "transparent");
                g.fillStyle = grad;
                g.beginPath();
                g.arc(0, 0, size, 0, Math.PI * 2);
                g.fill();
            }

            g.restore();
        }

        function drawWalkerUnit(g, w, T) {
            g.save();
            g.translate(w.x, w.y);
            g.scale(w.dir, 1);

            if (w.type === "sheep" || w.type === "salvation") {
                // Walking sheep
                const walk = Math.sin(T * 6) * 1;

                // Body
                g.fillStyle = w.type === "salvation" ? "#8b4513" : "#f5f5f5";
                g.beginPath();
                g.ellipse(0, -4 + walk * 0.5, 8, 6, 0, 0, Math.PI * 2);
                g.fill();

                // Legs
                g.fillStyle = "#333";
                g.fillRect(-4, 0, 2, 4 + walk);
                g.fillRect(2, 0, 2, 4 - walk);

                // Head
                g.fillStyle = "#333";
                g.beginPath();
                g.arc(6, -6, 4, 0, Math.PI * 2);
                g.fill();

                // Eyes
                g.fillStyle = "#fff";
                g.beginPath();
                g.arc(7, -7, 1.5, 0, Math.PI * 2);
                g.fill();

                if (w.type === "salvation") {
                    // Hat
                    g.fillStyle = "#dc2626";
                    g.fillRect(3, -12, 6, 4);
                    // Tambourine
                    g.fillStyle = "#ffd700";
                    g.beginPath();
                    g.arc(0, -12, 3, 0, Math.PI * 2);
                    g.fill();
                }
            } else if (w.type === "super_sheep") {
                // Flying sheep with cape
                g.fillStyle = "#f5f5f5";
                g.beginPath();
                g.ellipse(0, 0, 10, 7, 0, 0, Math.PI * 2);
                g.fill();

                // Cape
                g.fillStyle = "#dc2626";
                g.beginPath();
                g.moveTo(-5, -2);
                g.lineTo(-12, 3);
                g.lineTo(-8, 5);
                g.closePath();
                g.fill();

                // Head
                g.fillStyle = "#333";
                g.beginPath();
                g.arc(8, -3, 5, 0, Math.PI * 2);
                g.fill();

                // Mask
                g.fillStyle = "#1a1a2e";
                g.fillRect(5, -5, 6, 3);
            } else if (w.type === "cow") {
                // Mad cow
                const shake = Math.sin(T * 15) * 1;

                g.fillStyle = "#fff";
                g.beginPath();
                g.ellipse(shake, -4, 10, 7, 0, 0, Math.PI * 2);
                g.fill();

                // Spots
                g.fillStyle = "#333";
                g.beginPath();
                g.ellipse(-3 + shake, -6, 3, 2, 0, 0, Math.PI * 2);
                g.fill();
                g.beginPath();
                g.ellipse(3 + shake, -2, 2, 3, 0.5, 0, Math.PI * 2);
                g.fill();

                // Head
                g.fillStyle = "#fff";
                g.beginPath();
                g.arc(9 + shake, -6, 5, 0, Math.PI * 2);
                g.fill();

                // Angry eyes
                g.fillStyle = "#f00";
                g.beginPath();
                g.arc(10 + shake, -7, 2, 0, Math.PI * 2);
                g.fill();
                g.fillStyle = "#000";
                g.beginPath();
                g.arc(10.5 + shake, -7, 1, 0, Math.PI * 2);
                g.fill();

                // Horns
                g.fillStyle = "#888";
                g.beginPath();
                g.moveTo(7 + shake, -10);
                g.lineTo(5 + shake, -14);
                g.lineTo(9 + shake, -11);
                g.closePath();
                g.fill();
                g.beginPath();
                g.moveTo(11 + shake, -10);
                g.lineTo(13 + shake, -14);
                g.lineTo(9 + shake, -11);
                g.closePath();
                g.fill();
            } else if (w.type === "granny") {
                // Old lady
                const walk = Math.sin(T * 4) * 1;

                // Dress
                g.fillStyle = "#9333ea";
                g.beginPath();
                g.moveTo(-5, -2);
                g.lineTo(-8, 6);
                g.lineTo(8, 6);
                g.lineTo(5, -2);
                g.closePath();
                g.fill();

                // Body
                g.fillStyle = "#f5deb3";
                g.beginPath();
                g.ellipse(0, -6 + walk * 0.3, 5, 6, 0, 0, Math.PI * 2);
                g.fill();

                // Head
                g.fillStyle = "#f5deb3";
                g.beginPath();
                g.arc(0, -14 + walk * 0.3, 5, 0, Math.PI * 2);
                g.fill();

                // Hair
                g.fillStyle = "#ccc";
                g.beginPath();
                g.arc(0, -16 + walk * 0.3, 4, Math.PI, 0);
                g.fill();

                // Glasses
                g.strokeStyle = "#333";
                g.lineWidth = 1;
                g.beginPath();
                g.arc(-2, -14 + walk * 0.3, 2, 0, Math.PI * 2);
                g.stroke();
                g.beginPath();
                g.arc(2, -14 + walk * 0.3, 2, 0, Math.PI * 2);
                g.stroke();
                g.beginPath();
                g.moveTo(0, -14 + walk * 0.3);
                g.lineTo(0, -14 + walk * 0.3);
                g.stroke();

                // Cane
                g.strokeStyle = "#8b4513";
                g.lineWidth = 2;
                g.beginPath();
                g.moveTo(6, -4);
                g.lineTo(8, 8);
                g.stroke();
            } else if (w.type === "skunk") {
                // Skunk
                const walk = Math.sin(T * 5) * 1;

                g.fillStyle = "#1a1a1a";
                g.beginPath();
                g.ellipse(0, -4 + walk * 0.3, 8, 5, 0, 0, Math.PI * 2);
                g.fill();

                // White stripe
                g.fillStyle = "#fff";
                g.beginPath();
                g.moveTo(-2, -8 + walk * 0.3);
                g.lineTo(2, -8 + walk * 0.3);
                g.lineTo(1, 0 + walk * 0.3);
                g.lineTo(-1, 0 + walk * 0.3);
                g.closePath();
                g.fill();

                // Tail
                g.fillStyle = "#1a1a1a";
                g.beginPath();
                g.moveTo(-6, -3);
                g.quadraticCurveTo(-10, -8, -8, -12);
                g.quadraticCurveTo(-6, -10, -4, -5);
                g.fill();

                // Stink clouds (if old enough)
                if (w.age > 4) {
                    g.fillStyle = "rgba(100,200,100,0.3)";
                    for (let i = 0; i < 3; i++) {
                        g.beginPath();
                        g.arc(-5 + Math.sin(T * 3 + i) * 5, -10 - i * 4, 4 + i, 0, Math.PI * 2);
                        g.fill();
                    }
                }
            } else if (w.type === "mole") {
                // Mole
                if (w.digging) {
                    // Half buried
                    g.fillStyle = "#8b4513";
                    g.beginPath();
                    g.ellipse(0, -2, 6, 4, 0, 0, Math.PI * 2);
                    g.fill();

                    // Dirt particles
                    g.fillStyle = "#654321";
                    for (let i = 0; i < 3; i++) {
                        g.beginPath();
                        g.arc(Math.cos(T * 5 + i) * 5, -4 - i * 2, 2, 0, Math.PI * 2);
                        g.fill();
                    }
                } else {
                    // Flying mole
                    g.fillStyle = "#8b4513";
                    g.beginPath();
                    g.ellipse(0, 0, 6, 5, 0, 0, Math.PI * 2);
                    g.fill();

                    // Nose
                    g.fillStyle = "#ff8888";
                    g.beginPath();
                    g.arc(5, 0, 3, 0, Math.PI * 2);
                    g.fill();
                }
            } else if (w.type === "mine_placed") {
                // Mine
                const pulse = w.armed ? Math.sin(T * 8) * 0.3 + 0.7 : 1;

                g.fillStyle = "#333";
                g.beginPath();
                g.ellipse(0, -2, 8, 4, 0, 0, Math.PI * 2);
                g.fill();

                // Spikes
                g.fillStyle = "#555";
                for (let i = 0; i < 6; i++) {
                    const a = (i / 6) * Math.PI * 2;
                    g.beginPath();
                    g.moveTo(Math.cos(a) * 6, -2 + Math.sin(a) * 3);
                    g.lineTo(Math.cos(a) * 9, -2 + Math.sin(a) * 5);
                    g.lineTo(Math.cos(a + 0.2) * 6, -2 + Math.sin(a + 0.2) * 3);
                    g.closePath();
                    g.fill();
                }

                // Red light
                if (w.armed) {
                    g.fillStyle = `rgba(255,0,0,${pulse})`;
                    g.beginPath();
                    g.arc(0, -4, 2, 0, Math.PI * 2);
                    g.fill();
                }
            }

            g.restore();
        }

        function drawCrate3D(g, cr, T) {
            g.save();
            g.translate(cr.x, cr.y);

            const bob = Math.sin(T * 3) * 2;

            // Shadow
            g.fillStyle = "rgba(0,0,0,0.2)";
            g.beginPath();
            g.ellipse(0, 6, 8, 2, 0, 0, Math.PI * 2);
            g.fill();

            // Box
            const boxColor = cr.k === "h" ? "#22c55e" : cr.k === "a" ? "#3b82f6" : "#a855f7";
            const boxGrad = g.createLinearGradient(-6, -6 + bob, 6, 6 + bob);
            boxGrad.addColorStop(0, boxColor);
            boxGrad.addColorStop(1, cr.k === "h" ? "#16a34a" : cr.k === "a" ? "#2563eb" : "#7c3aed");
            g.fillStyle = boxGrad;
            g.fillRect(-7, -7 + bob, 14, 14);

            // Border
            g.strokeStyle = "rgba(0,0,0,0.3)";
            g.lineWidth = 1;
            g.strokeRect(-7, -7 + bob, 14, 14);

            // Highlight
            g.fillStyle = "rgba(255,255,255,0.3)";
            g.fillRect(-6, -6 + bob, 12, 3);

            // Icon
            g.fillStyle = "#fff";
            g.font = "bold 10px system-ui";
            g.textAlign = "center";
            g.textBaseline = "middle";

            if (cr.k === "h") {
                // Health cross
                g.fillRect(-1, -4 + bob, 3, 9);
                g.fillRect(-4, -1 + bob, 9, 3);
            } else if (cr.k === "a") {
                g.fillText("📦", 0, bob);
            } else {
                g.fillText("⭐", 0, bob);
            }

            // Glow
            g.shadowColor = boxColor;
            g.shadowBlur = 10;
            g.strokeStyle = boxColor;
            g.lineWidth = 1;
            g.strokeRect(-8, -8 + bob, 16, 16);
            g.shadowBlur = 0;

            g.restore();
        }

        function drawWater(g, T) {
            // 3D-like water with reflections
            const waterGrad = g.createLinearGradient(0, WL - 10, 0, H);
            waterGrad.addColorStop(0, "rgba(56,189,248,0.6)");
            waterGrad.addColorStop(0.3, "rgba(14,165,233,0.7)");
            waterGrad.addColorStop(1, "rgba(3,105,161,0.8)");
            g.fillStyle = waterGrad;

            g.beginPath();
            g.moveTo(0, H);
            for (let x = 0; x <= W; x += 8) {
                const wave = Math.sin(x * 0.03 + T * 2) * 3 + Math.sin(x * 0.07 + T * 3) * 1.5;
                g.lineTo(x, WL + wave);
            }
            g.lineTo(W, H);
            g.closePath();
            g.fill();

            // Highlights
            g.strokeStyle = "rgba(255,255,255,0.3)";
            g.lineWidth = 1;
            for (let x = 0; x < W; x += 40) {
                const wave = Math.sin(x * 0.03 + T * 2) * 3;
                g.beginPath();
                g.moveTo(x, WL + wave);
                g.lineTo(x + 20, WL + wave + 1);
                g.stroke();
            }
        }

        function drawWeather(g, T) {
            if (!state) return;

            if (state.weather === "rain") {
                g.strokeStyle = "rgba(100,180,255,0.4)";
                g.lineWidth = 1;
                for (let i = 0; i < 50; i++) {
                    const x = (i * 37 + T * 200) % W;
                    const y = (i * 53 + T * 400) % (WL + 20);
                    g.beginPath();
                    g.moveTo(x, y);
                    g.lineTo(x - 2, y + 8);
                    g.stroke();
                }
            } else if (state.weather === "snow") {
                g.fillStyle = "rgba(255,255,255,0.6)";
                for (let i = 0; i < 30; i++) {
                    const x = (i * 43 + Math.sin(T + i) * 20 + T * 30) % W;
                    const y = (i * 67 + T * 50) % (WL + 20);
                    g.beginPath();
                    g.arc(x, y, 2, 0, Math.PI * 2);
                    g.fill();
                }
            }
        }

        function drawFrame() {
            const g = ctx, s = state, T = performance.now() / 1000;

            // Apply screen shake
            g.save();
            g.translate(effects.screenShake.x, effects.screenShake.y);

            // Sky gradient
            const skyGrad = g.createLinearGradient(0, 0, 0, WL);
            if (s && s.nukeMode) {
                skyGrad.addColorStop(0, "#1a1a2e");
                skyGrad.addColorStop(1, "#4a1a1a");
            } else {
                skyGrad.addColorStop(0, "#87ceeb");
                skyGrad.addColorStop(0.5, "#b0e0e6");
                skyGrad.addColorStop(1, "#e0f2fe");
            }
            g.fillStyle = skyGrad;
            g.fillRect(-10, -10, W + 20, H + 20);

            // Clouds
            if (!s || !s.nukeMode) {
                g.fillStyle = "rgba(255,255,255,0.6)";
                for (let i = 0; i < 5; i++) {
                    const cx = ((i * 200 + T * 10) % (W + 100)) - 50;
                    const cy = 40 + i * 25;
                    g.beginPath();
                    g.ellipse(cx, cy, 40, 15, 0, 0, Math.PI * 2);
                    g.fill();
                    g.beginPath();
                    g.ellipse(cx + 25, cy + 5, 30, 12, 0, 0, Math.PI * 2);
                    g.fill();
                    g.beginPath();
                    g.ellipse(cx - 20, cy + 3, 25, 10, 0, 0, Math.PI * 2);
                    g.fill();
                }
            }

            // Terrain
            g.drawImage(tc, 0, 0);

            // Weather
            drawWeather(g, T);

            if (!s) {
                drawWater(g, T);
                g.restore();
                return;
            }

            processEvents();

            // Crates
            for (const cr of s.crates) {
                drawCrate3D(g, cr, T);
            }

            // Walker units
            for (const w of s.walkerUnits) {
                drawWalkerUnit(g, w, T);
            }

            // Cats
            s.cats.forEach((c, i) => c.alive && drawCat3D(g, c, i === s.cur && s.phase !== "over", T));

            // Projectiles
            for (const p of s.projs) {
                drawProjectile3D(g, p, T);
            }

            // Water (on top of everything underwater)
            drawWater(g, T);

            // Aim UI
            const c = s.cats[s.cur];
            if (c && c.alive && s.phase === "aim") {
                const w = WEAPONS[s.weapon];
                const isAirWeapon = w.cat && w.cat.startsWith("air");

                if (isAirWeapon || w.id === "teleport") {
                    // Air strike / teleport target
                    g.strokeStyle = w.id === "teleport" ? "#a855f7" : "#ef4444";
                    g.setLineDash([5, 5]);
                    g.lineWidth = 2;
                    g.beginPath();
                    g.moveTo(s.airX, 0);
                    g.lineTo(s.airX, surfY(s.airX));
                    g.stroke();
                    g.setLineDash([]);

                    // Target marker
                    g.fillStyle = w.id === "teleport" ? "#a855f7" : "#ef4444";
                    g.beginPath();
                    g.moveTo(s.airX - 8, 0);
                    g.lineTo(s.airX + 8, 0);
                    g.lineTo(s.airX, 12);
                    g.closePath();
                    g.fill();

                    // Crosshair at target
                    const ty = surfY(s.airX);
                    g.strokeStyle = w.id === "teleport" ? "#a855f7" : "#ef4444";
                    g.lineWidth = 2;
                    g.beginPath();
                    g.arc(s.airX, ty - 5, 10, 0, Math.PI * 2);
                    g.moveTo(s.airX - 15, ty - 5);
                    g.lineTo(s.airX + 15, ty - 5);
                    g.moveTo(s.airX, ty - 20);
                    g.lineTo(s.airX, ty + 10);
                    g.stroke();
                } else if (w.cat !== "melee" && w.cat !== "melee_push" && w.cat !== "melee_strong" && w.cat !== "melee_knockback" && w.cat !== "push_light" && w.cat !== "earthquake" && w.cat !== "utility_skip" && w.cat !== "utility_surrender" && w.cat !== "utility_switch" && w.cat !== "utility_freeze") {
                    // Aiming line
                    const a = (s.aim * Math.PI) / 180, dx = c.dir * Math.cos(a), dy = -Math.sin(a);

                    // Power indicator when charging
                    if (s.charging) {
                        const col = TEAMS[c.team].c;
                        g.strokeStyle = col;
                        g.lineWidth = 4;
                        g.lineCap = "round";
                        g.beginPath();
                        g.moveTo(c.x + dx * 16, c.y - 8 + dy * 16);
                        g.lineTo(c.x + dx * (16 + s.power * 0.6), c.y - 8 + dy * (16 + s.power * 0.6));
                        g.stroke();

                        // Arrow at end
                        const endX = c.x + dx * (16 + s.power * 0.6);
                        const endY = c.y - 8 + dy * (16 + s.power * 0.6);
                        g.fillStyle = col;
                        g.beginPath();
                        g.moveTo(endX + dx * 8, endY + dy * 8);
                        g.lineTo(endX - dx * 4 + dy * 4, endY - dy * 4 - dx * 4);
                        g.lineTo(endX - dx * 4 - dy * 4, endY - dy * 4 + dx * 4);
                        g.closePath();
                        g.fill();
                    }

                    // Crosshair
                    const rx = c.x + dx * 40, ry = c.y - 8 + dy * 40;
                    g.strokeStyle = "rgba(0,0,0,0.7)";
                    g.lineWidth = 2;
                    g.beginPath();
                    g.arc(rx, ry, 5, 0, Math.PI * 2);
                    g.moveTo(rx - 9, ry);
                    g.lineTo(rx + 9, ry);
                    g.moveTo(rx, ry - 9);
                    g.lineTo(rx, ry + 9);
                    g.stroke();

                    g.strokeStyle = "#fff";
                    g.lineWidth = 1;
                    g.beginPath();
                    g.arc(rx, ry, 5, 0, Math.PI * 2);
                    g.moveTo(rx - 8, ry);
                    g.lineTo(rx + 8, ry);
                    g.moveTo(rx, ry - 8);
                    g.lineTo(rx, ry + 8);
                    g.stroke();
                }
            }

            // Weather is drawn once above (drawWeather) — no duplicate particle pass here.

            // Wind indicator visualization
            if (s && s.phase === "aim" && Math.abs(s.wind) > 0) {
                const windDir = s.wind > 0 ? 1 : -1;
                const windStrength = Math.abs(s.wind);
                g.save();
                g.globalAlpha = 0.3;
                g.strokeStyle = "#fff";
                g.lineWidth = 1;
                for (let i = 0; i < windStrength; i++) {
                    const startX = W / 2 + windDir * (20 + i * 15);
                    const startY = 30;
                    g.beginPath();
                    g.moveTo(startX, startY);
                    g.lineTo(startX + windDir * 10, startY + 3);
                    g.stroke();
                }
                g.restore();
            }

            // Visual effects
            effects.draw(g);

            g.restore(); // End screen shake

            // Kill feed is UI: draw it after restore so screen shake doesn't jitter the text.
            drawKillFeed(g, T);
        }

        // ============= DOM RENDER =============
        let wbSig = "";
        let currentWeaponLine = 1;

        function render() {
            const s = state;
            const modal = ui.help || ui.cheat || ui.pause;
            const show = (n, v) => { const el = $(`[data-ov="${n}"]`); if (el) el.hidden = !v; };
            show("setup", ui.setup && isHost && !modal);
            show("wait", !isHost && !s && !modal);
            show("over", !!s && s.phase === "over" && !modal);
            show("pause", ui.pause && !ui.help && !ui.cheat);
            show("cheat", ui.cheat && !ui.help && !online);
            show("help", ui.help);
            $$("[data-set]").forEach((b) => { const [k, v] = b.dataset.set.split(":"); b.classList.toggle("on", String(setup[k]) === v); });
            $$("[data-local]").forEach((el) => (el.hidden = online));
            $$("[data-aionly]").forEach((el) => (el.hidden = online || setup.mode !== "ai"));
            $$("[data-custom]").forEach((el) => { el.hidden = setup.mode === "ai" && setup.campaign === 1; });
            $$("[data-campaign]").forEach((el) => { el.hidden = online || setup.mode !== "ai" || setup.campaign !== 1; });
            const seedEl = $("[data-seed]"); if (seedEl) seedEl.textContent = `#${setup.seed}`;
            const def = getLevelDef(setup.level);
            const levelCard = $("[data-levelcard]");
            if (levelCard) levelCard.textContent = def.endless ? `Endless ${def.id}` : `Level ${def.id}: ${def.name}`;
            $$("[data-level-nav]").forEach((b) => {
                const dir = +b.dataset.levelNav;
                b.disabled = dir < 0 ? setup.level <= 1 : setup.level >= campaignProgress.unlocked;
            });
            const levelMeta = $("[data-levelmeta]");
            if (levelMeta) levelMeta.textContent = `${def.cats}v${def.cats} · HP musuh ${def.enemyHp} · ${def.diff} · target ${def.target.turns} giliran · ${def.weather}${def.endless ? " · endless" : ""}`;
            const startBtn = $("[data-start]");
            if (startBtn) startBtn.textContent = setup.mode === "ai" && setup.campaign === 1 ? `Mulai Level ${setup.level}` : "Mulai";
            const wins = $("[data-wins]");
            if (wins) wins.textContent = campaignProgress.best ? `Campaign best: Level ${campaignProgress.best}` : "";
            const shownLevel = s ? (s.levelNum || 0) : setup.mode === "ai" ? setup.level : 0;
            if (hud.level) hud.level.textContent = shownLevel ? String(shownLevel) : "∞";
            if (hud.best) hud.best.textContent = String(campaignProgress.best || 0);
            if (hud.mission) {
                const mission = s && s.mission;
                hud.mission.hidden = !mission;
                if (mission && hud.target) {
                    const left = s.phase === "over" ? 0 : Math.max(1, mission.turnsLeft + 1);
                    hud.target.textContent = `${mission.name} · ${left} giliran`;
                }
            }
            $$("[data-ch]").forEach((b) => {
                const k = b.dataset.ch;
                if (k in cheats) {
                    const on = k === "god" ? cheats.god >= 0 : !!cheats[k];
                    b.classList.toggle("on", on);
                    const em = b.querySelector("em");
                    if (em) em.textContent = on ? "ON" : "OFF";
                }
            });
            const cbtn = $("[data-cheats]");
            if (cbtn) {
                const active = Object.keys(cheats).filter((k) => (typeof cheats[k] === "boolean" ? cheats[k] : k === "god" && cheats[k] >= 0)).length;
                cbtn.classList.toggle("on", active > 0 || ui.cheat);
                cbtn.disabled = online;
                const label = cbtn.querySelector(".gui-btn-label");
                if (label) label.textContent = active ? `Cheats ${active}` : "Cheats";
            }
            const pbtn = $("[data-pause]");
            if (pbtn) {
                const label = pbtn.querySelector(".gui-btn-label");
                if (label) label.textContent = ui.pause ? "Resume" : "Pause";
                pbtn.setAttribute("aria-label", ui.pause ? "Resume" : "Pause");
                pbtn.title = ui.pause ? "Resume (P)" : "Pause (P)";
                pbtn.classList.toggle("on", ui.pause);
                pbtn.disabled = online && !isHost;
            }
            const rbtn = $("[data-restart]"); if (rbtn) rbtn.disabled = !isHost;
            const padBtn = $("[data-padtoggle]");
            if (padBtn) {
                padBtn.classList.toggle("on", ui.pad);
                const label = padBtn.querySelector(".gui-btn-label");
                if (label) label.textContent = ui.pad ? "Pad on" : "Pad";
            }
            $("[data-pad]").classList.toggle("on", ui.pad);
            const muteBtn = $("[data-mute]");
            if (muteBtn) {
                muteBtn.classList.toggle("on", ui.muted);
                const label = muteBtn.querySelector(".gui-btn-label");
                if (label) label.textContent = ui.muted ? "Bisukan" : "Suara";
                muteBtn.setAttribute("aria-label", ui.muted ? "Unmute sound" : "Mute sound");
            }
            if (s && s.phase === "over") {
                const w = s.winner;
                let title = "Seri", sub = "Semua kucing tumbang.";
                if (w >= 0) {
                    title = s.mode === "room" ? (w === myTeam() ? "Kamu menang! 🎉" : "Kamu kalah") : s.mode === "ai" ? (w === 0 ? "Kamu menang! 🎉" : "Bot menang") : `Tim ${TEAMS[w].n} menang!`;
                    sub = `Tim ${TEAMS[w].n} bertahan sampai akhir.`;
                }
                if (s.mode === "ai" && s.levelNum) {
                    sub = w === 0 ? `Level ${s.levelNum} selesai! Level berikutnya terbuka.`
                        : s.mission && s.mission.turnsLeft <= 0 ? `Target ${s.mission.turnsTotal} giliran habis.`
                            : `Level ${s.levelNum} gagal. Coba lagi.`;
                }
                $("[data-overtitle]").textContent = title; $("[data-oversub]").textContent = sub;
                const again = $("[data-again]");
                if (again) {
                    again.hidden = !isHost;
                    again.textContent = s.mode === "ai" && s.levelNum ? (w === 0 ? "Level berikutnya" : "Coba lagi") : "Main lagi";
                }
                if (!isHost) $("[data-oversub]").textContent += " Menunggu host memulai ulang.";
            }
            let st = !s ? (isHost ? "Atur permainan lalu mulai" : "Menunggu host…") : "Selesai";
            if (s && s.phase !== "over") {
                const c = s.cats[s.cur], mine = online ? s.turnTeam === myTeam() : false;
                st = `Tim ${TEAMS[s.turnTeam].n} · ${c ? c.name : ""}${mine ? " (giliranmu)" : ""}${online ? ` · kamu Tim ${TEAMS[myTeam()].n}` : ""}`;
            }
            statusEl.textContent = st;
            if (hud.banner) {
                hud.banner.hidden = !s || s.bannerT <= 0;
                if (s && s.bannerT > 0) hud.banner.textContent = s.banner;
            }
            // ===== TEAM HUD =====
            for (const t of [0, 1]) {
                const cats = s ? s.cats.filter((c) => c.team === t) : [];
                const hp = cats.reduce((a, c) => a + Math.max(0, c.hp), 0);
                const max = cats.reduce((sum, c) => sum + (c.maxHp || 100), 0) || (s ? s.cfg.cats : setup.cats) * 100;
                if (hud.alive[t]) hud.alive[t].textContent = String(cats.filter((c) => c.alive).length);
                if (hud.hp[t]) hud.hp[t].style.width = `${clamp(hp / max, 0, 1) * 100}%`;
                if (hud.team[t]) {
                    const active = !!s && s.turnTeam === t && s.phase !== "over";
                    hud.team[t].classList.toggle("turn", active);
                    hud.team[t].querySelector(".gui-dot")?.classList.toggle("on", active);
                }
            }
            // ===== TIME / WIND / WEAPON / POWER HUD =====
            if (hud.time) hud.time.textContent = s && s.phase === "aim" ? String(Math.ceil(s.timer)) : s ? "·" : String(setup.time);
            if (hud.wind) hud.wind.textContent = s ? (s.wind > 0 ? `→ ${s.wind}` : s.wind < 0 ? `← ${-s.wind}` : "0") : "—";
            if (hud.weapon) hud.weapon.textContent = s ? `${WEAPONS[s.weapon].i} ${WEAPONS[s.weapon].n}` : "—";
            if (hud.powerRow) hud.powerRow.hidden = !s || !s.charging;
            if (hud.power) hud.power.style.width = `${s ? s.power : 0}%`;
            // ===== WEAPON BAR (HOTBAR + TABS) =====
            const t = s ? s.turnTeam : 0, can = canAct();
            const lineWeapons = WEAPONS.filter(w => w.line === currentWeaponLine);
            const lineWeaponsIndices = lineWeapons.map(w => WEAPONS.indexOf(w));
            const sig = s ? `${t}|${s.weapon}|${currentWeaponLine}|${s.ammo[t].join(",")}|${can}|${cheats.inf}` : "";
            if (sig !== wbSig) {
                wbSig = sig;
                const wb = $("[data-wb]");
                wb.hidden = !s;
                if (s) {
                    const tabs = $("[data-wtabs]");
                    if (tabs) {
                        tabs.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(line =>
                            `<button class="cw-tab${currentWeaponLine === line ? " on" : ""}" data-line="${line}" type="button">${line}</button>`
                        ).join("");
                    }
                    wb.innerHTML = lineWeaponsIndices.map(i => {
                        const w = WEAPONS[i];
                        const a = s.ammo[t][i];
                        return `<button class="cw-slot${i === s.weapon ? " on" : ""}" data-w="${i}" type="button" title="${w.n}: ${w.desc || ''}" aria-label="${w.n}"${a === 0 || !can ? " disabled" : ""}>` +
                            `<span class="cw-slot-icon" aria-hidden="true">${w.i}</span>` +
                            `<span class="cw-slot-name">${w.n}</span>` +
                            `<span class="cw-slot-ammo">${a < 0 ? "∞" : `×${a}`}</span></button>`;
                    }).join("");
                } else {
                    wb.innerHTML = "";
                }
            }
        }
        // ============= NETWORK PUBLISH =============
        let lastPub = 0;
        function publish(force) {
            if (online && isHost && state) {
                const n = performance.now();
                if (force || n - lastPub > 110) { lastPub = n; room.publishState(state).catch(console.warn); }
            }
        }

        // ============= INPUT HELPERS =============
        const toGame = (e) => {
            const r = cv.getBoundingClientRect();
            return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
        };
        let mouse = { x: W / 2, y: H / 2 }, lastAimSend = 0, lastAimVal = 999, mouseCharging = false;

        function syncKeys() {
            if (online && !isHost) {
                const sig = `${kd.l}${kd.r}${kd.u}${kd.d}`;
                if (sig !== syncKeys.last) {
                    syncKeys.last = sig;
                    room.sendAction({ type: "keys", l: kd.l, r: kd.r, u: kd.u, d: kd.d }).catch(console.warn);
                }
            }
        }
        const cycle = (d) => {
            if (!state) return;
            let w = state.weapon;
            for (let i = 0; i < WEAPONS.length; i++) {
                w = (w + d + WEAPONS.length) % WEAPONS.length;
                if (state.ammo[state.turnTeam][w] !== 0) break;
            }
            act({ type: "weapon", w });
        };

        function clearHeld() {
            kd.l = kd.r = kd.u = kd.d = 0;
            mouseCharging = false;
            if (state && state.charging) { state.charging = false; state.power = 0; }
            syncKeys();
        }
        function toggleHelp(on) {
            const next = typeof on === "boolean" ? on : !ui.help;
            if (next === ui.help) { render(); return; }
            ui.help = next;
            if (ui.help) { ui.cheat = false; clearHeld(); }
            else markHelpSeen();
            render();
        }
        function toggleCheat(on) {
            if (online) return;
            ui.cheat = typeof on === "boolean" ? on : !ui.cheat;
            if (ui.cheat) { ui.help = false; clearHeld(); }
            render();
        }
        function togglePause(on) {
            if (online && !isHost) return;
            ui.pause = typeof on === "boolean" ? on : !ui.pause;
            if (ui.pause) { ui.cheat = false; clearHeld(); }
            else { last = performance.now(); acc = 0; lastPub = performance.now(); }
            render();
        }
        function restartGame() {
            if (!isHost) return;
            if (ui.help) toggleHelp(false);
            ui.cheat = false;
            if (ui.pause) togglePause(false);
            if (state && state.levelNum) setup.level = state.levelNum;
            const def = campaignDef();
            setup.seed = def ? def.seed : rndSeed();
            startGame();
        }

        function onKey(e, down) {
            if (e.target && e.target.closest && e.target.closest("input,textarea")) return;
            const code = e.code || (e.key && e.key.length === 1 && /[a-z]/i.test(e.key) ? `Key${e.key.toUpperCase()}` : e.key || "");
            if (down && !e.repeat) {
                // Prioritas: help → cheats → pause/Escape → restart → aksi game.
                if (code === "KeyH") { toggleHelp(); e.preventDefault(); syncKeys(); return; }
                if (code === "KeyC") { toggleCheat(); e.preventDefault(); syncKeys(); return; }
                if (code === "KeyP" || code === "Escape") {
                    if (ui.help) toggleHelp(false);
                    else if (ui.cheat) toggleCheat(false);
                    else togglePause();
                    e.preventDefault(); syncKeys(); return;
                }
                if (code === "KeyR") {
                    if (ui.help) toggleHelp(false);
                    else if (ui.cheat) toggleCheat(false);
                    else if (ui.pause) togglePause(false);
                    else restartGame();
                    e.preventDefault(); syncKeys(); return;
                }
                if (code === "Enter" && (ui.help || ui.cheat || ui.pause)) {
                    if (ui.help) toggleHelp(false);
                    else if (ui.cheat) toggleCheat(false);
                    else togglePause(false);
                    e.preventDefault(); syncKeys(); return;
                }
            }
            if (ui.help || ui.cheat || ui.pause) { e.preventDefault(); syncKeys(); return; }
            const k = e.key; let used = true;
            switch (k) {
                case "ArrowLeft": case "a": case "A": kd.l = down ? 1 : 0; break;
                case "ArrowRight": case "d": case "D": kd.r = down ? 1 : 0; break;
                case "ArrowUp": case "w": case "W": kd.u = down ? 1 : 0; break;
                case "ArrowDown": case "s": case "S": kd.d = down ? 1 : 0; break;
                case "Enter": if (down && !e.repeat) act({ type: "jump" }); break;
                case " ": if (down) { if (!e.repeat) act({ type: "charge" }); } else act({ type: "release" }); break;
                case "1": case "2": case "3": case "4": case "5":
                case "6": case "7": case "8": case "9": if (down) act({ type: "weapon", w: +k - 1 }); break;
                case "0": if (down) act({ type: "weapon", w: 9 }); break;
                case "q": case "Q": if (down) cycle(-1); break;
                case "e": case "E": if (down) cycle(1); break;
                default: used = false;
            }
            if (used && state) e.preventDefault();
            syncKeys();
        }
    const kdown = (e) => onKey(e, true), kup = (e) => onKey(e, false);
    const blur = () => { kd.l = kd.r = kd.u = kd.d = 0; syncKeys(); if (mouseCharging) { mouseCharging = false; act({ type: "release" }); } };
    const winUp = () => { if (mouseCharging) { mouseCharging = false; act({ type: "release" }); } };
    document.addEventListener("keydown", kdown);
    document.addEventListener("keyup", kup);
    window.addEventListener("blur", blur);
    window.addEventListener("pointerup", winUp);

    cv.addEventListener("pointermove", (e) => {
        mouse = toGame(e);
        if (e.pointerType !== "mouse" || !state || !canAct() || state.phase !== "aim") return;
        const c = state.cats[state.cur]; if (!c) return;
        const w = WEAPONS[state.weapon];
        const isAirWeapon = w.cat && w.cat.startsWith("air");
        if (isAirWeapon || w.id === "teleport") return;
        if (w.cat === "melee" || w.cat === "melee_push" || w.cat === "melee_strong" || w.cat === "melee_knockback" || w.cat === "push_light" || w.cat === "earthquake" || w.cat === "utility_skip" || w.cat === "utility_surrender" || w.cat === "utility_switch" || w.cat === "utility_freeze") return;

        const dx = mouse.x - c.x, dy = c.y - 8 - mouse.y, a = clamp((Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI, -60, 85);
        const now = performance.now();
        if (Math.abs(a - lastAimVal) > 0.8 && now - lastAimSend > 60) { lastAimVal = a; lastAimSend = now; act({ type: "aim", dir: dx >= 0 ? 1 : -1, a }); }
    });

    cv.addEventListener("pointerdown", (e) => {
        mouse = toGame(e);
        if (!state) return;
        if (cheats.tp && !online) {
            const c = state.cats[state.cur];
            if (c) { c.x = clamp(mouse.x, 10, W - 10); c.y = solid(mouse.x, mouse.y) ? surfY(mouse.x) : mouse.y; c.vx = c.vy = 0; c.g = false; }
            cheats.tp = false; render(); return;
        }
        if (!canAct()) return;
        const w = WEAPONS[state.weapon];
        const isAirWeapon = w.cat && w.cat.startsWith("air");
        if (isAirWeapon || w.id === "teleport") { act({ type: "airx", x: mouse.x }); return; }
        mouseCharging = true; act({ type: "charge" });
    });

    cv.addEventListener("wheel", (e) => { if (!state) return; e.preventDefault(); cycle(e.deltaY > 0 ? 1 : -1); }, { passive: false });

    // On-screen buttons
    $$("[data-hold]").forEach((b) => {
        const key = b.dataset.hold;
        const set = (v) => { kd[key] = v; syncKeys(); };
        b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); set(1); });
        ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => b.addEventListener(ev, () => set(0)));
    });
    $("[data-jump]").addEventListener("pointerdown", (e) => { e.preventDefault(); act({ type: "jump" }); });
    const fireBtn = $("[data-fire]");
    fireBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); fireBtn.setPointerCapture?.(e.pointerId); act({ type: "charge" }); });
    ["pointerup", "pointercancel"].forEach((ev) => fireBtn.addEventListener(ev, () => act({ type: "release" })));

    // Weapons button (mobile)
    const weaponsBtn = $("[data-weapons]");
    if (weaponsBtn) {
        weaponsBtn.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            currentWeaponLine = ((currentWeaponLine) % 12) + 1;
            wbSig = "";
            render();
        });
    }

    function cheatAction(k) {
        const s = state, ct = s ? (s.mode === "ai" ? 0 : s.turnTeam) : 0;
        if (k in cheats && typeof cheats[k] === "boolean") { cheats[k] = !cheats[k]; if (k === "noWind" && cheats.noWind && s) s.wind = 0; }
        else if (k === "god") cheats.god = cheats.god >= 0 ? -1 : ct;
        else if (!s) return;
        else if (k === "heal") s.cats.forEach((c) => { if (c.team === ct && c.alive) c.hp = c.maxHp || 100; });
        else if (k === "ammo") s.ammo[ct] = s.ammo[ct].map((a) => (a < 0 ? a : 99));
        else if (k === "crates") for (let i = 0; i < 3; i++) spawnCrate();
        else if (k === "skip") { if (s.phase === "aim") { s.charging = false; s.phase = "resolve"; s.settle = 0; } }
        else if (k === "kill") { s.cats.forEach((c) => { if (c.team !== ct && c.alive) { c.hp = 0; c.alive = false; pushEvt(c.x, c.y - 7, 16, "boom"); effects.explosion(c.x, c.y - 7, 20); } }); if (s.phase === "aim") { s.phase = "resolve"; s.settle = 0; } }
        if (k === "god") cheats.god = cheats.god >= 0 ? cheats.god : -1;
        render();
    }

    function handleClick(event) {
        const b = event.target.closest("button");
        if (!b) return;
        if (b.matches("[data-exit]")) { onExit(); return; }
        if (b.dataset.set) {
            const [k, v] = b.dataset.set.split(":");
            setup[k] = /^\d+$/.test(v) ? +v : v;
            if (k === "campaign" && setup.mode === "ai" && setup.campaign === 1) {
                setup.seed = getLevelDef(setup.level).seed;
                if (isHost) buildTerrain(setup.seed);
            }
            render(); return;
        }
        if (b.dataset.levelNav !== undefined) {
            const dir = +b.dataset.levelNav;
            const next = clamp(setup.level + dir, 1, Math.max(1, campaignProgress.unlocked));
            if (next !== setup.level) {
                setup.level = next;
                if (setup.mode === "ai" && setup.campaign === 1 && isHost) {
                    setup.seed = getLevelDef(next).seed;
                    buildTerrain(setup.seed);
                }
                render();
            }
            return;
        }
        if (b.matches("[data-newmap]")) { setup.seed = rndSeed(); buildTerrain(setup.seed); render(); return; }
        if (b.matches("[data-start]")) { startGame(); return; }
        if (b.matches("[data-again]")) {
            if (!isHost) return;
            if (state && state.mode === "ai" && state.levelNum) {
                setup.campaign = 1;
                setup.level = state.winner === 0 ? Math.min(state.levelNum + 1, campaignProgress.unlocked) : state.levelNum;
                setup.seed = getLevelDef(setup.level).seed;
            } else setup.seed = rndSeed();
            startGame();
            return;
        }
        if (b.matches("[data-help]")) { toggleHelp(); return; }
        if (b.matches("[data-help-close]")) { toggleHelp(false); return; }
        if (b.matches("[data-cheats]")) { toggleCheat(); return; }
        if (b.matches("[data-cheat-close]")) { toggleCheat(false); return; }
        if (b.matches("[data-pause]")) { togglePause(); return; }
        if (b.matches("[data-resume]")) { togglePause(false); return; }
        if (b.matches("[data-restart]")) { restartGame(); return; }
        if (b.matches("[data-padtoggle]")) { ui.pad = !ui.pad; render(); return; }
        if (b.matches("[data-mute]")) { ui.muted = !ui.muted; render(); return; }
        if (b.dataset.ch) { cheatAction(b.dataset.ch); return; }
        if (b.dataset.w !== undefined) {
            act({ type: "weapon", w: +b.dataset.w });
            currentWeaponLine = WEAPONS[+b.dataset.w].line;
            wbSig = "";
            render();
            return;
        }
        if (b.dataset.line !== undefined) {
            currentWeaponLine = +b.dataset.line;
            wbSig = "";
            render();
            return;
        }
    }
    root.addEventListener("click", handleClick);

    // ============= GAME LOOP =============
    let raf = 0, last = performance.now(), acc = 0, frame = 0, lastTurnSeen = -1;
    function loop(now) {
        raf = requestAnimationFrame(loop);
        if (ui.pause || ui.help || ui.cheat) {
            // Modal / pause: freeze waktu, geser timestamp saat lanjut
            last = now; acc = 0;
            if (online && isHost) lastPub = performance.now();
            return;
        }
        acc += Math.min(0.1, (now - last) / 1000); last = now;
        while (acc >= DT) { step(); acc -= DT; }
        if (state && !sim && state.turnTeam !== lastTurnSeen) { lastTurnSeen = state.turnTeam; syncKeys.last = ""; syncKeys(); }
        drawFrame();
        publish(false);
        if (++frame % 6 === 0) { if (state && state.phase !== "over" && state.phase !== "setup") wbSig = wbSig; render(); }
    }

    // ============= ONLINE WIRING =============
    if (online) {
        room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
        if (isHost) room.onAction((action) => applyAction(action, 1));
        else {
            room.onState((next) => {
                if (!next) return;
                state = normalize(next);
                ui.setup = false;
                syncCraters();
                render();
            });
        }
    }

    // ============= INITIALIZATION =============
    if (isHost) buildTerrain(setup.seed);
    fitCanvas();
    const onResize = () => { fitCanvas(); render(); };
    let ro = null;
    if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(onResize); ro.observe(board); }
    else window.addEventListener("resize", onResize);
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) app.classList.add("touch");
    render();
    raf = requestAnimationFrame(loop);

    return {
        destroy() {
            removeGameStyle(((typeof META!=="undefined"&&META.id)||"cats-wars"));
            document.getElementById('cats-wars-enhanced-css')?.remove();
            cancelAnimationFrame(raf);
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", kdown);
            document.removeEventListener("keyup", kup);
            window.removeEventListener("blur", blur);
            window.removeEventListener("pointerup", winUp);
            window.removeEventListener("resize", onResize);
            if (ro) ro.disconnect();
            try { ac && ac.close(); } catch (_) { }
            root.replaceChildren();
        },
    };
}