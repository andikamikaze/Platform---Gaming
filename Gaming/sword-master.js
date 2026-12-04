/* ==== GAME: sword-master.js ==== */
/* Sword Master — deckbuilding roguelike terinspirasi Slay the Spire.
 * Template: export META + mount(root, context). Jalankan: node tools/build-games-manifest.mjs
 */
import { iconSVG } from "../JS/icons.js";
import { createGameShell } from "../JS/game-ui.js";

/* Gameplay CSS recovered from pre-migration sword-master styles (sm-* -> swm-*),
 * adapted to the shared game-ui shell. Scoped to .game-app.swm. */
const SWM_CSS = `
.game-app.swm{--swm-ink:#1c1917;--swm-mut:#78716c;--swm-line:#e7e5e4;--swm-paper:#fafaf9;--swm-red:#dc2626;--swm-grn:#059669;--swm-amb:#d97706;--swm-blu:#2563eb}
.game-app.swm .swm-panel{padding:16px;background:var(--swm-paper);border:1px solid var(--swm-line);border-radius:14px;max-width:760px;width:100%;margin:0 auto;color:var(--swm-ink);font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;position:relative;display:flex;flex-direction:column;min-height:0;overflow:hidden}
.game-app.swm .swm-screen{flex:1 1 auto;min-height:0;overflow:auto;padding-top:64px}
.game-app.swm .swm-center{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;min-height:300px;text-align:center}
.game-app.swm h3{margin:0;font-size:24px;line-height:1.25;font-weight:800;letter-spacing:.5px}
.game-app.swm .swm-sub{font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--swm-mut);margin:0}
.game-app.swm button{font:600 13px/1.2 ui-sans-serif,system-ui,sans-serif;cursor:pointer}
.game-app.swm button:focus-visible{outline:2px solid var(--swm-blu);outline-offset:2px}
.game-app.swm .swm-btn{padding:12px 20px;min-height:44px;border-radius:10px;border:1px solid var(--swm-ink);background:var(--swm-ink);color:var(--swm-paper);font-weight:700;letter-spacing:.5px}
.game-app.swm .swm-ghost{padding:10px 16px;min-height:44px;border-radius:10px;border:1px solid #d6d3d1;background:#fff;color:#44403c}
.game-app.swm button:disabled{opacity:.4;cursor:default}
.game-app.swm .swm-row{display:flex;gap:8px 12px;flex-wrap:wrap;justify-content:center;align-items:center}
.game-app.swm .swm-map{width:100%;height:auto;display:block}
.game-app.swm .swm-node{cursor:pointer}
.game-app.swm .swm-node circle{fill:#fff;stroke:#d6d3d1;stroke-width:2}
.game-app.swm .swm-node.open circle{stroke:var(--swm-ink);stroke-width:3}
.game-app.swm .swm-node.done circle{fill:var(--swm-line)}
.game-app.swm .swm-node.dim{opacity:.35;cursor:default}
.game-app.swm .swm-node text{font-size:13px;font-weight:800;fill:var(--swm-ink);text-anchor:middle;pointer-events:none}
.game-app.swm .swm-edge{stroke:#d6d3d1;stroke-width:2;fill:none}
.game-app.swm .swm-foes{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin:8px 0 16px}
.game-app.swm .swm-foe{border:1px solid var(--swm-line);border-radius:12px;padding:12px 16px;min-width:130px;text-align:center;background:#fff;cursor:pointer}
.game-app.swm .swm-foe.target{border-color:var(--swm-red);box-shadow:0 0 0 2px #dc262622}
.game-app.swm .swm-foe.dead{opacity:.3}
.game-app.swm .swm-foe .nm{font-weight:800;font-size:13px}
.game-app.swm .swm-foe .intent{font-size:12px;font-weight:800;color:var(--swm-red);margin:4px 0}
.game-app.swm .swm-hpbar{height:6px;border-radius:3px;background:var(--swm-line);overflow:hidden;margin:4px 0}
.game-app.swm .swm-hpbar i{display:block;height:100%;background:var(--swm-red)}
.game-app.swm .swm-stat{font-size:10px;font-weight:700;color:var(--swm-mut);letter-spacing:.5px}
.game-app.swm .swm-you{display:flex;gap:12px 16px;align-items:center;justify-content:center;flex-wrap:wrap;border-top:1px solid var(--swm-line);padding-top:12px;margin-top:8px}
.game-app.swm .swm-hand{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:12px 0;padding-top:10px}
.game-app.swm .swm-card{width:118px;min-height:120px;border:1px solid #d6d3d1;border-radius:10px;background:#fff;padding:8px;text-align:left;display:flex;flex-direction:column;gap:4px;position:relative}
.game-app.swm .swm-card.attack{border-top:3px solid var(--swm-red)}
.game-app.swm .swm-card.skill{border-top:3px solid var(--swm-blu)}
.game-app.swm .swm-card.power{border-top:3px solid var(--swm-amb)}
.game-app.swm .swm-card .cost{position:absolute;top:-8px;left:-8px;width:24px;height:24px;border-radius:50%;background:var(--swm-ink);color:var(--swm-paper);font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center}
.game-app.swm .swm-card .cn{font-weight:800;font-size:12px;margin-top:4px}
.game-app.swm .swm-card .ct{font-size:9px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--swm-mut)}
.game-app.swm .swm-card .cx{font-size:10px;line-height:1.3;color:#44403c}
.game-app.swm .swm-card.off{opacity:.45}
.game-app.swm .swm-card.up .cn{color:var(--swm-grn)}
.game-app.swm .swm-piles{display:flex;gap:12px 16px;flex-wrap:wrap;justify-content:center;font-size:11px;font-weight:700;color:var(--swm-mut)}
.game-app.swm .swm-potions{display:flex;gap:8px}
.game-app.swm .swm-pot{width:34px;height:34px;border-radius:50%;border:1px solid #d6d3d1;background:#fff;font-size:10px;font-weight:800;color:var(--swm-grn)}
.game-app.swm .swm-pot.empty{opacity:.3}
.game-app.swm .swm-log{text-align:center;font-size:12px;font-weight:700;color:var(--swm-mut);min-height:20px;line-height:1.45;margin-top:8px}
.game-app.swm .swm-relics{display:flex;gap:8px;flex-wrap:wrap}
.game-app.swm .swm-relic{font-size:10px;font-weight:700;border:1px solid var(--swm-line);border-radius:999px;padding:4px 8px;background:#fff;color:#57534e}
.game-app.swm .swm-list{display:flex;flex-direction:column;gap:8px;max-height:240px;overflow:auto;width:100%;max-width:420px}
.game-app.swm .swm-list button{text-align:left;padding:12px;border-radius:9px;border:1px solid var(--swm-line);background:#fff}
.game-app.swm .swm-kbd{font:700 10px/1 ui-monospace,monospace;border:1px solid #d6d3d1;border-radius:5px;padding:2px 5px;color:var(--swm-mut);background:#f5f5f4}
.game-app.swm .gui-board-top{z-index:3}
.game-app.swm .gui-ov{z-index:4}
@media (max-width:560px){
.game-app.swm .swm-panel{padding:12px}
.game-app.swm h3{font-size:20px}
.game-app.swm .swm-card{width:96px;min-height:112px}
.game-app.swm .swm-foe{min-width:112px;padding:10px}
.game-app.swm .swm-center{gap:12px;min-height:300px}
}
@media (pointer:coarse){.game-app.swm .swm-kbd{display:none}.game-app.swm .swm-card{width:104px}.game-app.swm .swm-pot{width:44px;height:44px}.game-app.swm button{min-height:44px}}
@media (prefers-reduced-motion:reduce){.game-app.swm *{animation:none!important;transition:none!important}}
.game-app.swm.game-fill>.swm-panel[data-board]{flex:1 1 auto;min-height:0;aspect-ratio:auto}
@media (max-width:640px){
.game-app.swm.game-fill>.swm-panel[data-board]{flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.game-app.swm .swm-screen{padding-top:72px}
}
`;

export const META = {
    id: "sword-master", name: "Sword Master", category: "rpg", catLabel: "RPG",
    desc: "A minimalist deckbuilding roguelike: build a lean deck, climb three acts, slay the bosses.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 38L34 14"/><path d="M30 10l8 8"/><path d="M36 6l6 6"/><path d="M12 34l-4 4"/><path d="M25 21l-7-2 2 7"/></svg>',
    bg: ["#e7e5e4", "#a8a29e"], bestKey: "swordMasterBest",
};

/* ================= DATA ================= */
const HP0 = 72, ENERGY = 3, HAND = 5, ACTS = 3, POT_SLOTS = 3;
const RARITY_W = { common: 60, uncommon: 30, rare: 10 };
const PRICE = { common: 45, uncommon: 68, rare: 135 };

/* ---- Campaign level system (RPG: curated encounter/act/floor, boss/loot table) ---- */
const LEVEL_SCHEMA_VERSION = 1;
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = 'swordMasterCampaign_v' + LEVEL_SCHEMA_VERSION;
const LEGACY_PROGRESS_KEYS = ['swordMasterBest'];

const LEVELS = [
  {"id":1,"act":1,"type":"fight","enemies":[{"name":"Rat","hp":28,"dmg":7,"pat":[["atk",1],["atk",1],["block",6]]}],"gold":12},
  {"id":2,"act":1,"type":"fight","enemies":[{"name":"Bat Swarm","hp":24,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":12},
  {"id":3,"act":1,"type":"fight","enemies":[{"name":"Rat","hp":28,"dmg":7,"pat":[["atk",1],["atk",1],["block",6]]},{"name":"Bat Swarm","hp":19,"dmg":5,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":14},
  {"id":4,"act":1,"type":"rest","healPct":0.3},
  {"id":5,"act":1,"type":"fight","enemies":[{"name":"Cultist","hp":32,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":15},
  {"id":6,"act":1,"type":"shop","shopTier":1},
  {"id":7,"act":1,"type":"fight","enemies":[{"name":"Slime","hp":36,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]}],"gold":15},
  {"id":8,"act":1,"type":"event","eventIdx":0},
  {"id":9,"act":1,"type":"fight","enemies":[{"name":"Thief","hp":30,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]},{"name":"Rat","hp":25,"dmg":6,"pat":[["atk",1],["atk",1],["block",6]]}],"gold":16},
  {"id":10,"act":1,"type":"fight","enemies":[{"name":"Skeleton","hp":40,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":16},
  {"id":11,"act":1,"type":"rest","healPct":0.3},
  {"id":12,"act":1,"type":"fight","enemies":[{"name":"Cultist","hp":32,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]},{"name":"Bat Swarm","hp":24,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":17},
  {"id":13,"act":1,"type":"elite","enemies":[{"name":"Brute","hp":68,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]}],"gold":30,"relic":true},
  {"id":14,"act":1,"type":"shop","shopTier":1},
  {"id":15,"act":1,"type":"fight","enemies":[{"name":"Hex Mage","hp":34,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":17},
  {"id":16,"act":1,"type":"event","eventIdx":1},
  {"id":17,"act":1,"type":"fight","enemies":[{"name":"Slime","hp":36,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]},{"name":"Thief","hp":30,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":18},
  {"id":18,"act":1,"type":"fight","enemies":[{"name":"Skeleton","hp":40,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]},{"name":"Rat","hp":28,"dmg":7,"pat":[["atk",1],["atk",1],["block",6]]}],"gold":18},
  {"id":19,"act":1,"type":"rest","healPct":0.3},
  {"id":20,"act":1,"type":"fight","enemies":[{"name":"Cultist","hp":35,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]},{"name":"Cultist","hp":32,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":19},
  {"id":21,"act":1,"type":"shop","shopTier":1},
  {"id":22,"act":1,"type":"fight","enemies":[{"name":"Hex Mage","hp":34,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Bat Swarm","hp":24,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":19},
  {"id":23,"act":1,"type":"elite","enemies":[{"name":"Sentinel","hp":76,"dmg":11,"pat":[["block",12],["atk",2],["atk",1]]}],"gold":32,"relic":true},
  {"id":24,"act":1,"type":"event","eventIdx":2},
  {"id":25,"act":1,"type":"fight","enemies":[{"name":"Thief","hp":33,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]},{"name":"Slime","hp":36,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]}],"gold":20},
  {"id":26,"act":1,"type":"fight","enemies":[{"name":"Skeleton","hp":44,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]},{"name":"Cultist","hp":32,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":20},
  {"id":27,"act":1,"type":"rest","healPct":0.3},
  {"id":28,"act":1,"type":"shop","shopTier":1},
  {"id":29,"act":1,"type":"fight","enemies":[{"name":"Hex Mage","hp":37,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Thief","hp":30,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":21},
  {"id":30,"act":1,"type":"fight","enemies":[{"name":"Slime","hp":43,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]},{"name":"Skeleton","hp":40,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":22},
  {"id":31,"act":1,"type":"event","eventIdx":3},
  {"id":32,"act":1,"type":"fight","enemies":[{"name":"Brute","hp":58,"dmg":10,"pat":[["atk",1],["buff",2],["atk",2]]},{"name":"Rat","hp":31,"dmg":7,"pat":[["atk",1],["atk",1],["block",6]]}],"gold":24},
  {"id":33,"act":1,"type":"boss","enemies":[{"name":"The Warden","hp":120,"dmg":12,"pat":[["atk",1],["block",10],["atk",2],["atk",1]]}],"gold":60,"relic":true},
  {"id":34,"act":2,"type":"fight","enemies":[{"name":"Skeleton","hp":48,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]},{"name":"Bat Swarm","hp":29,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":20},
  {"id":35,"act":2,"type":"fight","enemies":[{"name":"Hex Mage","hp":41,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Cultist","hp":38,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":20},
  {"id":36,"act":2,"type":"shop","shopTier":2},
  {"id":37,"act":2,"type":"fight","enemies":[{"name":"Thief","hp":39,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]},{"name":"Slime","hp":43,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]}],"gold":21},
  {"id":38,"act":2,"type":"rest","healPct":0.28},
  {"id":39,"act":2,"type":"fight","enemies":[{"name":"Cultist","hp":42,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]},{"name":"Skeleton","hp":48,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":21},
  {"id":40,"act":2,"type":"event","eventIdx":4},
  {"id":41,"act":2,"type":"fight","enemies":[{"name":"Hex Mage","hp":44,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Thief","hp":36,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":22},
  {"id":42,"act":2,"type":"elite","enemies":[{"name":"Dark Knight","hp":79,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]}],"gold":35,"relic":true},
  {"id":43,"act":2,"type":"fight","enemies":[{"name":"Slime","hp":47,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]},{"name":"Slime","hp":43,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]}],"gold":22},
  {"id":44,"act":2,"type":"shop","shopTier":2},
  {"id":45,"act":2,"type":"fight","enemies":[{"name":"Skeleton","hp":52,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]},{"name":"Hex Mage","hp":41,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":23},
  {"id":46,"act":2,"type":"rest","healPct":0.28},
  {"id":47,"act":2,"type":"fight","enemies":[{"name":"Assassin","hp":60,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]}],"gold":23},
  {"id":48,"act":2,"type":"event","eventIdx":0},
  {"id":49,"act":2,"type":"fight","enemies":[{"name":"Cultist","hp":45,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]},{"name":"Thief","hp":39,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]},{"name":"Bat Swarm","hp":29,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":24},
  {"id":50,"act":2,"type":"elite","enemies":[{"name":"Brute","hp":82,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]},{"name":"Cultist","hp":38,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":38,"relic":true},
  {"id":51,"act":2,"type":"shop","shopTier":2},
  {"id":52,"act":2,"type":"fight","enemies":[{"name":"Dark Knight","hp":65,"dmg":11,"pat":[["atk",1],["block",10],["atk",2]]}],"gold":24},
  {"id":53,"act":2,"type":"fight","enemies":[{"name":"Hex Mage","hp":48,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Skeleton","hp":52,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":24},
  {"id":54,"act":2,"type":"rest","healPct":0.28},
  {"id":55,"act":2,"type":"event","eventIdx":1},
  {"id":56,"act":2,"type":"fight","enemies":[{"name":"Assassin","hp":66,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]},{"name":"Thief","hp":39,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":25},
  {"id":57,"act":2,"type":"fight","enemies":[{"name":"Slime","hp":54,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]},{"name":"Hex Mage","hp":44,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":25},
  {"id":58,"act":2,"type":"elite","enemies":[{"name":"Sentinel","hp":91,"dmg":11,"pat":[["block",12],["atk",2],["atk",1]]}],"gold":40,"relic":true},
  {"id":59,"act":2,"type":"shop","shopTier":2},
  {"id":60,"act":2,"type":"fight","enemies":[{"name":"Skeleton","hp":60,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]},{"name":"Cultist","hp":45,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":26},
  {"id":61,"act":2,"type":"rest","healPct":0.28},
  {"id":62,"act":2,"type":"fight","enemies":[{"name":"Dark Knight","hp":72,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]},{"name":"Bat Swarm","hp":34,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":26},
  {"id":63,"act":2,"type":"event","eventIdx":2},
  {"id":64,"act":2,"type":"fight","enemies":[{"name":"Assassin","hp":72,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]},{"name":"Hex Mage","hp":44,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":27},
  {"id":65,"act":2,"type":"fight","enemies":[{"name":"Brute","hp":75,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]},{"name":"Thief","hp":39,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":28},
  {"id":66,"act":2,"type":"boss","enemies":[{"name":"The Collector","hp":125,"dmg":12,"pat":[["atk",1],["buff",2],["atk",2],["block",10]]}],"gold":70,"relic":true},
  {"id":67,"act":3,"type":"fight","enemies":[{"name":"Dark Knight","hp":79,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]},{"name":"Cultist","hp":48,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":24},
  {"id":68,"act":3,"type":"shop","shopTier":3},
  {"id":69,"act":3,"type":"fight","enemies":[{"name":"Assassin","hp":72,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]},{"name":"Skeleton","hp":60,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":24},
  {"id":70,"act":3,"type":"rest","healPct":0.25},
  {"id":71,"act":3,"type":"fight","enemies":[{"name":"Hex Mage","hp":54,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Slime","hp":54,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]}],"gold":25},
  {"id":72,"act":3,"type":"event","eventIdx":3},
  {"id":73,"act":3,"type":"elite","enemies":[{"name":"Brute","hp":88,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]},{"name":"Hex Mage","hp":44,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":42,"relic":true},
  {"id":74,"act":3,"type":"fight","enemies":[{"name":"Dark Knight","hp":86,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]},{"name":"Thief","hp":45,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":25},
  {"id":75,"act":3,"type":"shop","shopTier":3},
  {"id":76,"act":3,"type":"fight","enemies":[{"name":"Assassin","hp":78,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]},{"name":"Cultist","hp":48,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":26},
  {"id":77,"act":3,"type":"rest","healPct":0.25},
  {"id":78,"act":3,"type":"fight","enemies":[{"name":"Sentinel","hp":84,"dmg":11,"pat":[["block",12],["atk",2],["atk",1]]},{"name":"Bat Swarm","hp":36,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":26},
  {"id":79,"act":3,"type":"event","eventIdx":4},
  {"id":80,"act":3,"type":"elite","enemies":[{"name":"Dark Knight","hp":94,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]},{"name":"Skeleton","hp":60,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":45,"relic":true},
  {"id":81,"act":3,"type":"fight","enemies":[{"name":"Hex Mage","hp":58,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Assassin","hp":72,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]}],"gold":27},
  {"id":82,"act":3,"type":"shop","shopTier":3},
  {"id":83,"act":3,"type":"fight","enemies":[{"name":"Brute","hp":82,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]},{"name":"Slime","hp":58,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]}],"gold":27},
  {"id":84,"act":3,"type":"rest","healPct":0.25},
  {"id":85,"act":3,"type":"fight","enemies":[{"name":"Assassin","hp":84,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]},{"name":"Thief","hp":48,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":28},
  {"id":86,"act":3,"type":"event","eventIdx":0},
  {"id":87,"act":3,"type":"elite","enemies":[{"name":"Sentinel","hp":99,"dmg":11,"pat":[["block",12],["atk",2],["atk",1]]},{"name":"Cultist","hp":48,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":48,"relic":true},
  {"id":88,"act":3,"type":"fight","enemies":[{"name":"Dark Knight","hp":101,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]},{"name":"Hex Mage","hp":51,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":28},
  {"id":89,"act":3,"type":"shop","shopTier":3},
  {"id":90,"act":3,"type":"fight","enemies":[{"name":"Brute","hp":95,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]},{"name":"Assassin","hp":78,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]}],"gold":29},
  {"id":91,"act":3,"type":"rest","healPct":0.25},
  {"id":92,"act":3,"type":"fight","enemies":[{"name":"Sentinel","hp":99,"dmg":11,"pat":[["block",12],["atk",2],["atk",1]]},{"name":"Thief","hp":48,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":29},
  {"id":93,"act":3,"type":"event","eventIdx":1},
  {"id":94,"act":3,"type":"elite","enemies":[{"name":"The Warden","hp":108,"dmg":11,"pat":[["atk",1],["block",10],["atk",2],["atk",1]]},{"name":"Cultist","hp":51,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":50,"relic":true},
  {"id":95,"act":3,"type":"fight","enemies":[{"name":"Dark Knight","hp":108,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]},{"name":"Hex Mage","hp":54,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":30},
  {"id":96,"act":3,"type":"shop","shopTier":3},
  {"id":97,"act":3,"type":"fight","enemies":[{"name":"Assassin","hp":90,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]},{"name":"Skeleton","hp":68,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":30},
  {"id":98,"act":3,"type":"rest","healPct":0.25},
  {"id":99,"act":3,"type":"fight","enemies":[{"name":"The Collector","hp":106,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2],["block",10]]},{"name":"Brute","hp":82,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]}],"gold":35},
  {"id":100,"act":3,"type":"boss","enemies":[{"name":"The Corrupt Heart","hp":140,"dmg":13,"pat":[["atk",2],["atk",1],["block",12],["buff",3]]}],"gold":80,"relic":true},
];

function getLevel(n) {
  if (n <= CAMPAIGN_LEVELS) return LEVELS[n - 1];
  return generateEndlessLevel(n);
}

function generateEndlessLevel(n) {
  const seed = n * 2654435761 >>> 0;
  const rnd = mulberry32(seed);
  const tier = Math.floor((n - CAMPAIGN_LEVELS - 1) / 10);
  const act = 3 + Math.floor(tier / 3);
  const scale = 1 + (n - 100) * 0.03;
  const roll = rnd();
  let type = 'fight';
  if (n % 25 === 0) type = 'boss';
  else if (n % 10 === 0) type = 'elite';
  else if (roll < 0.10) type = 'rest';
  else if (roll < 0.18) type = 'shop';
  else if (roll < 0.26) type = 'event';
  else if (roll < 0.36) type = 'elite';
  else type = 'fight';

  if (type === 'rest') return { id: n, act, type, healPct: Math.max(0.2, 0.25 - tier * 0.01) };
  if (type === 'shop') return { id: n, act, type, shopTier: Math.min(4, 3 + Math.floor(tier / 4)) };
  if (type === 'event') return { id: n, act, type, eventIdx: Math.floor(rnd() * EVENTS.length) };

  const pool = [
    { name: 'Void Rat', hp: 32, dmg: 8, pat: [['atk',1],['atk',1],['block',6]] },
    { name: 'Ash Cultist', hp: 36, dmg: 9, pat: [['buff',2],['atk',1],['atk',1]] },
    { name: 'Mire Slime', hp: 40, dmg: 9, pat: [['atk',1],['block',8],['atk',2]] },
    { name: 'Shade Thief', hp: 34, dmg: 9, pat: [['atk',1],['atk',2],['atk',1]] },
    { name: 'Bone Mage', hp: 38, dmg: 10, pat: [['buff',1],['atk',1],['atk',2]] },
    { name: 'Crypt Knight', hp: 74, dmg: 12, pat: [['atk',1],['block',10],['atk',2]] },
    { name: 'Dread Brute', hp: 72, dmg: 12, pat: [['atk',1],['buff',2],['atk',2]] },
    { name: 'Iron Sentinel', hp: 80, dmg: 11, pat: [['block',12],['atk',2],['atk',1]] },
  ];
  const bossPool = [
    { name: 'Endless Warden', hp: 130, dmg: 12, pat: [['atk',1],['block',10],['atk',2],['atk',1]] },
    { name: 'Endless Collector', hp: 135, dmg: 12, pat: [['atk',1],['buff',2],['atk',2],['block',10]] },
    { name: 'Endless Heart', hp: 150, dmg: 13, pat: [['atk',2],['atk',1],['block',12],['buff',3]] },
  ];
  function scaleE(e, s) { return { name: e.name, hp: Math.round(e.hp * s), dmg: Math.round(e.dmg + (s - 1) * 4), pat: e.pat.map(p => p.slice()) }; }
  let enemies;
  if (type === 'boss') {
    enemies = [scaleE(bossPool[Math.floor(rnd() * bossPool.length)], scale * 1.1)];
  } else if (type === 'elite') {
    const e = pool[5 + Math.floor(rnd() * 3)];
    enemies = [scaleE(e, scale)];
    if (rnd() < 0.3) enemies.push(scaleE(pool[Math.floor(rnd() * 5)], scale * 0.7));
  } else {
    const count = 1 + (rnd() < Math.min(0.6, 0.25 + tier * 0.03) ? 1 : 0);
    enemies = [];
    for (let i = 0; i < count; i++) enemies.push(scaleE(pool[Math.floor(rnd() * 5)], scale * (i ? 0.85 : 1)));
  }
  const gold = Math.round((type === 'boss' ? 70 : type === 'elite' ? 35 : 18) + rnd() * 10 + tier * 2);
  return { id: n, act, type, enemies, gold, relic: type === 'boss' || type === 'elite' };
}

function loadCampaignProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || 'null');
    if (raw && raw.schemaVersion === LEVEL_SCHEMA_VERSION) {
      return {
        schemaVersion: LEVEL_SCHEMA_VERSION,
        unlocked: Math.max(1, Math.min(9999, raw.unlocked | 0)),
        bestLevel: Math.max(0, raw.bestLevel | 0),
      };
    }
  } catch (_) {}
  try { LEGACY_PROGRESS_KEYS.forEach(k => localStorage.removeItem(k)); } catch (_) {}
  return { schemaVersion: LEVEL_SCHEMA_VERSION, unlocked: 1, bestLevel: 0 };
}
function saveCampaignProgress(p) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({
      schemaVersion: LEVEL_SCHEMA_VERSION,
      unlocked: Math.max(1, p.unlocked | 0),
      bestLevel: Math.max(0, p.bestLevel | 0),
    }));
  } catch (_) {}
}


/* e = efek; up = override saat upgrade. Cost X = -1. */
const CARDS = {
    strike: { name: "Strike", type: "attack", cost: 1, rarity: "common", e: { dmg: 6 }, up: { dmg: 9 } },
    defend: { name: "Defend", type: "skill", cost: 1, rarity: "common", e: { block: 5 }, up: { block: 8 } },
    bash: { name: "Bash", type: "attack", cost: 2, rarity: "common", e: { dmg: 8, vuln: 2 }, up: { dmg: 10, vuln: 3 } },
    cleave: { name: "Cleave", type: "attack", cost: 1, rarity: "common", e: { dmg: 8, aoe: 1 }, up: { dmg: 11 } },
    ironwave: { name: "Iron Wave", type: "attack", cost: 1, rarity: "common", e: { dmg: 5, block: 5 }, up: { dmg: 7, block: 7 } },
    pommel: { name: "Pommel", type: "attack", cost: 1, rarity: "common", e: { dmg: 9, draw: 1 }, up: { dmg: 10, draw: 2 } },
    twin: { name: "Twin Strike", type: "attack", cost: 1, rarity: "common", e: { dmg: 5, hits: 2 }, up: { dmg: 7 } },
    anger: { name: "Anger", type: "attack", cost: 0, rarity: "common", e: { dmg: 6, copyDiscard: 1 }, up: { dmg: 8 } },
    shrug: { name: "Shrug It Off", type: "skill", cost: 1, rarity: "common", e: { block: 8, draw: 1 }, up: { block: 11 } },
    warcry: { name: "Warcry", type: "skill", cost: 0, rarity: "common", e: { draw: 2 }, up: { draw: 3 } },
    poisonstab: { name: "Poison Stab", type: "attack", cost: 1, rarity: "common", e: { dmg: 4, poison: 3 }, up: { dmg: 6, poison: 4 } },
    clothes: { name: "Clothesline", type: "attack", cost: 2, rarity: "uncommon", e: { dmg: 12, weak: 2 }, up: { dmg: 16, weak: 3 } },
    heavy: { name: "Heavy Blade", type: "attack", cost: 2, rarity: "uncommon", e: { dmg: 14, strmult: 3 }, up: { dmg: 18 } },
    inflame: { name: "Inflame", type: "power", cost: 1, rarity: "uncommon", e: { strength: 2 }, up: { strength: 3 } },
    metal: { name: "Metallicize", type: "power", cost: 1, rarity: "uncommon", e: { metal: 3 }, up: { metal: 4 } },
    battle: { name: "Battle Trance", type: "skill", cost: 0, rarity: "uncommon", e: { draw: 3 }, up: { draw: 4 } },
    rampage: { name: "Rampage", type: "attack", cost: 1, rarity: "uncommon", e: { dmg: 8, rampage: 5 }, up: { dmg: 10, rampage: 7 } },
    deadly: { name: "Deadly Poison", type: "skill", cost: 1, rarity: "uncommon", e: { poison: 5 }, up: { poison: 7 } },
    disarm: { name: "Disarm", type: "skill", cost: 1, rarity: "uncommon", e: { enStr: 2, exhaust: 1 }, up: { enStr: 3 } },
    imperv: { name: "Impervious", type: "skill", cost: 2, rarity: "rare", e: { block: 30, exhaust: 1 }, up: { block: 40 } },
    offering: { name: "Offering", type: "skill", cost: 0, rarity: "rare", e: { selfDmg: 6, energy: 2, draw: 3, exhaust: 1 }, up: { draw: 5 } },
    demon: { name: "Demon Form", type: "power", cost: 3, rarity: "rare", e: { demon: 2 }, up: { demon: 3 } },
    limit: { name: "Limit Break", type: "skill", cost: 1, rarity: "rare", e: { doubleStr: 1, exhaust: 1 }, up: { cost: 0 } },
    whirlwind: { name: "Whirlwind", type: "attack", cost: -1, rarity: "rare", e: { dmg: 5, aoe: 1, xcost: 1 }, up: { dmg: 8 } },
    reaper: { name: "Reaper", type: "attack", cost: 2, rarity: "rare", e: { dmg: 12, aoe: 1, healOnDmg: 1, exhaust: 1 }, up: { dmg: 16 } },
    bludgeon: { name: "Bludgeon", type: "attack", cost: 3, rarity: "rare", e: { dmg: 32 }, up: { dmg: 42 } },
};
const POOL = Object.keys(CARDS).filter(k => !["strike", "defend", "bash"].includes(k));
const STARTER = ["strike", "strike", "strike", "strike", "strike", "defend", "defend", "defend", "defend", "bash"];

const RELICS = {
    burning: { name: "Burning Blood", text: "Heal 6 HP after combat." },
    vajra: { name: "Vajra", text: "Start combat with +1 Strength." },
    anchor: { name: "Anchor", text: "Start combat with 10 Block." },
    lantern: { name: "Lantern", text: "+1 Energy on turn 1." },
    bag: { name: "Bag of Prep", text: "Draw +2 on turn 1." },
    vial: { name: "Poison Vial", text: "Apply 2 Poison to all foes at start." },
    scales: { name: "Bronze Scales", text: "Reflect 3 damage when hit." },
    strawberry: { name: "Strawberry", text: "+7 Max HP." },
    meat: { name: "Meat on Bone", text: "Heal 12 after combat if HP < 50%." },
    cleat: { name: "Horn Cleat", text: "+14 Block on turn 2." },
    sunflower: { name: "Sunflower", text: "+1 Energy every 3rd turn." },
};
const RELIC_IDS = Object.keys(RELICS);

const POTIONS = {
    heal: { name: "Heal Potion", text: "Heal 20 HP." },
    block: { name: "Block Potion", text: "Gain 12 Block." },
    strength: { name: "Strength Potion", text: "+2 Strength." },
    fire: { name: "Fire Bomb", text: "Deal 15 damage to ALL." },
    swift: { name: "Swift Potion", text: "Draw 3 cards." },
};
const POTION_IDS = Object.keys(POTIONS);

/* pola: [kind, nilai] ; kind: atk(mult), block, buff(str) */
const ENEMIES = {
    small: [
        { name: "Rat", hp: 30, dmg: 8, pat: [["atk", 1], ["atk", 1], ["block", 6]] },
        { name: "Cultist", hp: 34, dmg: 7, pat: [["buff", 2], ["atk", 1], ["atk", 1]] },
        { name: "Slime", hp: 38, dmg: 9, pat: [["atk", 1], ["block", 8], ["atk", 2]] },
    ],
    elite: [
        { name: "Brute", hp: 70, dmg: 11, pat: [["atk", 1], ["buff", 2], ["atk", 2]] },
        { name: "Sentinel", hp: 80, dmg: 10, pat: [["block", 12], ["atk", 2], ["atk", 1]] },
    ],
    boss: [
        { name: "The Warden", hp: 120, dmg: 11, pat: [["atk", 1], ["block", 10], ["atk", 2], ["atk", 1]] },
        { name: "The Collector", hp: 120, dmg: 11, pat: [["atk", 1], ["buff", 2], ["atk", 2], ["block", 10]] },
        { name: "The Corrupt Heart", hp: 120, dmg: 11, pat: [["atk", 2], ["atk", 1], ["block", 12], ["buff", 3]] },
    ],
};
const ACT_HP = { 1: 1, 2: 1.2, 3: 1.4 }, ACT_DMG = { 1: 0, 2: 1, 3: 2 };

const EVENTS = [
    {
        title: "Shrine", choices: [
            { label: "Pray", run: r => { r.maxHp += 5; r.hp += 5; return "+5 Max HP."; } },
            { label: "Offer blood", run: r => { r.hp -= 8; gainRelic(r); return "-8 HP, gained a relic."; } },
            { label: "Leave", run: () => "You walk away." }]
    },
    {
        title: "Buried Chest", choices: [
            { label: "Open", run: r => { if (Math.random() < 0.25) { r.hp = Math.max(1, r.hp - 8); return "Trapped! -8 HP, +40 gold."; } r.gold += 40; return "+40 gold."; }, gold: 40 },
            { label: "Leave", run: () => "Nothing ventured." }]
    },
    {
        title: "Beggar", choices: [
            { label: "Give 15 gold", run: r => { if (r.gold >= 15) { r.gold -= 15; r.removeMode = true; return "Remove a card."; } return "Not enough gold."; } },
            { label: "Leave", run: () => "You keep your coin." }]
    },
    {
        title: "Fountain", choices: [
            { label: "Drink", run: r => { r.hp = Math.min(r.maxHp, r.hp + 20); return "Heal 20 HP."; } },
            { label: "Leave", run: () => "The water glows, untouched." }]
    },
    {
        title: "Altar", choices: [
            { label: "Sacrifice 10 HP", run: r => { r.hp -= 10; addCard(r, pickRarity("rare")); return "-10 HP, gained a rare card."; } },
            { label: "Leave", run: () => "The altar waits." }]
    },
];

/* ================= PURE HELPERS ================= */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(arr, rnd) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; }
function computeAttack(base, weak, vuln) { let d = base; if (weak) d = Math.floor(d * 0.75); if (vuln) d = Math.floor(d * 1.5); return Math.max(0, d); }
function hitUnit(u, amount) { const b = Math.min(u.block, amount); u.block -= b; u.hp -= (amount - b); return amount - b; }
let UID = 1; const mkInst = (id) => ({ uid: UID++, id, up: false, ramp: 0 });
function eff(inst) { const c = CARDS[inst.id]; return Object.assign({}, c.e, inst.up ? c.up : {}); }
function costOf(inst) { const c = CARDS[inst.id]; return inst.up && c.up.cost !== undefined ? c.up.cost : c.cost; }
function cardText(inst) {
    const e = eff(inst), p = [];
    if (e.dmg) p.push(`Deal ${e.dmg}${e.strmult ? ` (+${e.strmult}×Str)` : ''}${e.rampage ? ` (+${e.rampage}/play)` : ''} dmg${e.hits > 1 ? ` ×${e.hits}` : ''}${e.aoe ? ' to ALL' : ''}${e.xcost ? ' ×Energy' : ''}.`);
    if (e.block) p.push(`Gain ${e.block} Block.`);
    if (e.draw) p.push(`Draw ${e.draw}.`);
    if (e.strength) p.push(`+${e.strength} Strength.`);
    if (e.doubleStr) p.push(`Double Strength.`);
    if (e.metal) p.push(`End of turn: +${e.metal} Block.`);
    if (e.demon) p.push(`Start of turn: +${e.demon} Strength.`);
    if (e.vuln) p.push(`Apply ${e.vuln} Vulnerable.`);
    if (e.weak) p.push(`Apply ${e.weak} Weak.`);
    if (e.poison) p.push(`Apply ${e.poison} Poison.`);
    if (e.enStr) p.push(`Foe -${e.enStr} Strength.`);
    if (e.heal) p.push(`Heal ${e.heal}.`);
    if (e.healOnDmg) p.push(`Heal = dmg dealt.`);
    if (e.energy) p.push(`+${e.energy} Energy.`);
    if (e.selfDmg) p.push(`Lose ${e.selfDmg} HP.`);
    if (e.copyDiscard) p.push(`Copy to discard.`);
    if (e.exhaust) p.push(`Exhaust.`);
    return p.join(' ');
}
function pickRarity(force) {
    if (force) return force;
    const r = Math.random() * 100; return r < RARITY_W.common ? 'common' : r < RARITY_W.common + RARITY_W.uncommon ? 'uncommon' : 'rare';
}
function randomCard(rarity) { const pool = POOL.filter(k => CARDS[k].rarity === (rarity || pickRarity())); return pool[Math.floor(Math.random() * pool.length)] || POOL[0]; }
function gainRelic(r) { const own = new Set(r.relics); const left = RELIC_IDS.filter(x => !own.has(x)); if (!left.length) return null; const id = left[Math.floor(Math.random() * left.length)]; r.relics.push(id); if (id === 'strawberry') { r.maxHp += 7; r.hp += 7; } return id; }
function addCard(r, id) { r.deck.push(mkInst(id)); }

/* ---- Map: 3 lanes x 7 rows + boss (connectivity validated) ---- */
function genMap(seed) {
    const r = mulberry32(seed), ROWS = 7, nodes = [], edges = {}, types = {};
    for (let row = 0; row < ROWS; row++)nodes.push([0, 1, 2]);
    for (let row = 0; row < ROWS - 1; row++) {
        const ins = { 0: 0, 1: 0, 2: 0 };
        for (const l of nodes[row]) {
            const opts = nodes[row + 1].filter(x => Math.abs(x - l) <= 1);
            let keep = opts.filter(() => r() < 0.7); if (!keep.length) keep = [opts[Math.floor(r() * opts.length)]];
            edges[row + ',' + l] = keep; keep.forEach(x => ins[x]++);
        }
        for (const x of nodes[row + 1]) if (!ins[x]) { const srcs = nodes[row].filter(l => Math.abs(l - x) <= 1); const s = srcs[Math.floor(r() * srcs.length)]; edges[row + ',' + s].push(x); }
    }
    for (let row = 0; row < ROWS; row++)for (const l of nodes[row]) {
        let t;
        if (row === 0) t = 'fight'; else if (row === ROWS - 1) t = 'rest';
        else { const roll = r(); t = (row >= 3 && roll < 0.16) ? 'elite' : roll < 0.30 ? 'event' : roll < 0.42 ? 'shop' : roll < 0.52 ? 'rest' : 'fight'; }
        types[row + ',' + l] = t;
    }
    return { nodes, edges, types, rows: ROWS };
}

/* ================= MOUNT ================= */
export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = !online || room.isHost;
    const hostSeat = online ? (Math.random() < 0.5 ? 0 : 1) : 0;
    let roomData = room?.room || null;
    const unsubs = [], timers = new Set(), scheduled = [];
    function arm(item, ms) {
        item.start = Date.now(); item.remain = ms;
        item.id = setTimeout(() => {
            timers.delete(item.id);
            const i = scheduled.indexOf(item); if (i >= 0) scheduled.splice(i, 1);
            if (!paused) item.fn();
        }, ms);
        timers.add(item.id);
        if (!scheduled.includes(item)) scheduled.push(item);
        return item.id;
    }
    const later = (ms, fn) => arm({ fn }, ms);
    function freezeTimers() {
        const t = Date.now();
        for (const item of scheduled) {
            clearTimeout(item.id); timers.delete(item.id);
            item.remain = Math.max(0, item.remain - (t - item.start));
        }
    }
    function resumeTimers() { for (const item of scheduled.slice()) arm(item, item.remain); }
    const mySeat = () => online ? (isHost ? S.hostSeat : 1 - S.hostSeat) : 0;
    const viewSeat = () => online ? (isHost ? (S?.hostSeat ?? 0) : 1 - (S?.hostSeat ?? 0)) : 0;

    let S = null;                 // session
    const cheats = { god: false, energy: false, gold: false };
    let cheated = false;
    let paused = false, cheatsOpen = false, helpOpen = false;
    let pauseStart = 0, pauseOffset = 0;
    const now = () => Date.now() - pauseOffset;
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("swordMasterHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("swordMasterHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }
    let campaignProgress = loadCampaignProgress();
    function persistProgress() { saveCampaignProgress(campaignProgress); }
    function loadBest() { return campaignProgress.bestLevel ? { level: campaignProgress.bestLevel } : null; }

    /* ---------- shell (UI kit) ---------- */
    const styleEl = document.createElement("style");
    styleEl.dataset.swmStyle = META.id;
    styleEl.textContent = SWM_CSS;
    document.head.appendChild(styleEl);

    const ui = createGameShell(root, {
      prefix: "swm",
      boardClass: "swm-panel",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["hero", "score"],
        values: { act: "–", gold: "–" },
      },
      info: [
        { raw: '<span class="gui-chip swm-status" data-hud="status">READY</span>' },
        { raw: '<span class="gui-chip">HP <b data-hud="hp">–</b></span>' },
        { raw: '<span class="gui-chip">ASC <b data-hud="asc">–</b></span>' },
        { raw: '<span class="gui-chip">DECK <b data-hud="deck">–</b></span>' },
        { raw: '<span class="gui-chip swm-relics" data-hud="relics"></span>' },
        { raw: '<span class="gui-chip" data-turnchip hidden>TURN <b data-hud="turn">–</b></span>' },
        { raw: '<span class="gui-chip" data-hud="side" hidden>–</span>' },
      ],
      controls: [
        { label: "End turn", icon: "arrowRight", attrs: ' data-act="end" data-end title="End turn (E)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          return { screen: mk("div", { class: "swm-screen", "data-screen": "" }, board) };
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click a card to play it; click a foe to target it.",
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">9</span> play hand cards · <span class="gui-kbd">Z</span>/<span class="gui-kbd">X</span>/<span class="gui-kbd">V</span> use potions.',
              '<span class="gui-kbd">E</span> or <span class="gui-kbd">Enter</span> ends your turn.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Mobile", items: [
              "Tap cards, foes and potions directly.",
              "Use the End turn button above the board.",
            ] },
            { title: "Rules", items: [
              "Climb three acts: pick a connected path on the map, then fight, shop, rest or take an event.",
              "Spend Energy to play cards. Block absorbs damage; Strength, Vulnerable and Poison change the math.",
              "Win a fight to earn gold and pick one of three cards. Bosses also drop relics.",
              "Reach the third boss to win. Best progress is saved locally.",
              "Cheats are host-only and mark the run as cheated.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          note: "Host only · C or Esc to close",
          toggles: [
            { key: "act", value: "toggle", label: "Invincible", attrs: ' data-cheat="god"' },
            { key: "act", value: "toggle", label: "Unlimited Energy", attrs: ' data-cheat="energy"' },
            { key: "act", value: "toggle", label: "Unlimited Gold", attrs: ' data-cheat="gold"' },
          ],
          cardActions: [
            { key: "act", value: "cheat-heal", label: "Full heal" },
            { key: "act", value: "cheat-gold", label: "+999 gold" },
            { key: "act", value: "cheat-relic", label: "+ Relic" },
            { key: "act", value: "cheat-win", label: "Win fight" },
          ],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
      },
    });

    const $ = s => root.querySelector(s);
    const infoEl = key => root.querySelector('[data-hud="' + key + '"]');
    const screenEl = $('[data-screen]'), statusEl = infoEl("status"), relicsEl = infoEl("relics");
    const pvpChips = [$("[data-turnchip]"), infoEl("side")].map(el => el && el.closest(".gui-chip"));
    const cheatBtn = $('[data-cheats]'), pauseBtn = $('[data-pause]'), endBtn = $('[data-end]'), restartBtn = $('[data-restart]');
    const ov = { cheats: $('[data-ov="cheats"]'), pause: $('[data-ov="pause"]'), help: $('[data-ov="help"]') };
    if (online) { cheatBtn.hidden = true; restartBtn.disabled = true; }
    function setInfo(key, value) { const el = infoEl(key); if (el) el.textContent = value; }
    function clearInfo() {
      ["act", "hp", "gold", "asc", "deck"].forEach(k => setInfo(k, "–"));
      if (relicsEl) relicsEl.innerHTML = "";
    }
    function showPvpChips(on) { pvpChips.forEach(el => { if (el) el.hidden = !on; }); }

    /* ================= AI RUN ================= */
    function newRun(asc, startLevel) {
        UID = 1; cheated = false;
        const lv = Math.max(1, startLevel || 1);
        const r = {
            asc: asc || 0, hp: HP0, maxHp: HP0, gold: 99, level: lv, act: getLevel(lv).act, deck: STARTER.map(mkInst), relics: [], potions: [null, null, null],
            screen: 'map', combat: null, reward: null, shop: null, rest: null, event: null, seed: (Math.random() * 1e9) | 0,
            removeMode: false, levelDef: null
        };
        if (asc >= 5) { r.maxHp = Math.floor(HP0 * 0.9); r.hp = r.maxHp; }
        return r;
    }
    function startRun(asc, startLevel) { S = { mode: 'ai', run: newRun(asc, startLevel) }; paint(); }

    function currentLevelDef() { return getLevel(S.run.level); }
    function enterLevel() {
        const r = S.run;
        const def = currentLevelDef();
        r.levelDef = def;
        r.act = def.act;
        if (def.type === 'fight' || def.type === 'elite' || def.type === 'boss') startCombat(def);
        else if (def.type === 'rest') { r.rest = { smith: false, healPct: def.healPct || 0.3 }; r.screen = 'rest'; paint(); }
        else if (def.type === 'shop') { openShop(def); }
        else if (def.type === 'event') { r.event = { idx: def.eventIdx != null ? def.eventIdx % EVENTS.length : Math.floor(Math.random() * EVENTS.length), done: false, msg: '' }; r.screen = 'event'; paint(); }
    }
    function advanceLevel() {
        const r = S.run;
        const cleared = r.level;
        if (cleared > campaignProgress.bestLevel) { campaignProgress.bestLevel = cleared; }
        if (cleared >= campaignProgress.unlocked) { campaignProgress.unlocked = Math.min(9999, cleared + 1); }
        persistProgress();
        const prevAct = r.act;
        r.level = cleared + 1;
        const next = getLevel(r.level);
        r.act = next.act;
        r.levelDef = null;
        // Inter-act heal on boss/act transition
        if (next.act !== prevAct) {
            r.hp = Math.min(r.maxHp, r.hp + Math.floor(r.maxHp * 0.25) + 15);
        }
        r.screen = 'map';
        paint();
    }

    /* ---- combat ---- */
    function makeEnemies(defOrKind) {
        const r = S.run, asc = r.asc;
        // Level-driven encounter (campaign)
        if (defOrKind && typeof defOrKind === 'object' && defOrKind.enemies) {
            const scaleHp = 1 + 0.08 * asc;
            const scaleDmg = asc;
            return defOrKind.enemies.map(e => {
                const hp = Math.max(1, Math.round(e.hp * scaleHp));
                const dmg = Math.max(1, e.dmg + scaleDmg);
                const en = { name: e.name, hp, maxHp: hp, block: 0, str: 0, vuln: 0, weak: 0, poison: 0, dmg, pat: e.pat.map(p => p.slice()), mi: 0, intent: null };
                en.intent = nextIntent(en);
                return en;
            });
        }
        // Legacy fallback
        const kind = typeof defOrKind === 'string' ? defOrKind : 'small';
        const list = ENEMIES[kind] || ENEMIES.small; const base = list[Math.floor(Math.random() * list.length)];
        const act = r.act || 1;
        const hp = Math.round(base.hp * (ACT_HP[act] || 1) * (1 + 0.08 * asc));
        const dmg = base.dmg + (ACT_DMG[act] || 0) + asc;
        const mk = () => ({ name: base.name, hp, maxHp: hp, block: 0, str: 0, vuln: 0, weak: 0, poison: 0, dmg, pat: base.pat, mi: 0, intent: null });
        const arr = [mk()];
        arr.forEach(e => e.intent = nextIntent(e));
        return arr;
    }
    function nextIntent(e) { return e.pat[e.mi % e.pat.length]; }
    function intentText(e, p) { const m = e.intent; if (m[0] === 'atk') { const v = computeAttack(e.dmg * m[1], e.weak > 0, p.vuln > 0) + e.str; return 'ATK ' + v + (m[1] > 1 ? ' ×' + m[1] : ''); } if (m[0] === 'block') return 'BLK ' + m[1]; return 'BUFF'; }

    function startCombat(defOrKind) {
        const r = S.run;
        const def = (defOrKind && typeof defOrKind === 'object') ? defOrKind : null;
        const kind = def ? def.type : (defOrKind || 'fight');
        const byId = {}; r.deck.forEach(c => { c.ramp = 0; byId[c.uid] = c; });
        const rnd = mulberry32((r.seed ^ r.deck.length ^ r.level ^ now()) >>> 0);
        const draw = shuffle(r.deck.map(c => c.uid), rnd);
        const c = {
            kind, levelDef: def, byId, rnd, draw, hand: [], discard: [], exhaust: [], energy: ENERGY, maxEnergy: ENERGY, turn: 0, target: 0,
            p: { hp: r.hp, maxHp: r.maxHp, block: 0, str: 0, vuln: 0, weak: 0, poison: 0, metal: 0, demon: 0 },
            enemies: makeEnemies(def || kind), phase: 'player', log: ''
        };
        // relics: combat start
        if (r.relics.includes('vajra')) c.p.str += 1;
        if (r.relics.includes('anchor')) c.p.block += 10;
        if (r.relics.includes('vial')) c.enemies.forEach(e => e.poison += 2);
        S.run.combat = c; S.run.screen = 'combat';
        startPlayerTurn();
    }
    function drawCards(n) {
        const c = S.run.combat;
        for (let i = 0; i < n; i++) {
            if (!c.draw.length) { c.draw = shuffle(c.discard, c.rnd); c.discard = []; }
            if (c.draw.length) c.hand.push(c.draw.pop());
        }
    }
    function startPlayerTurn() {
        const c = S.run.combat, r = S.run; c.turn++;
        c.p.block = 0; c.p.str += c.p.demon;
        if (c.p.poison > 0) { c.p.hp -= c.p.poison; c.p.poison--; if (c.p.hp <= 0) return loseRun(); }
        c.energy = c.maxEnergy;
        if (c.turn === 1 && r.relics.includes('lantern')) c.energy += 1;
        if (r.relics.includes('sunflower') && c.turn % 3 === 0) c.energy += 1;
        if (cheats.energy) c.energy = 99;
        drawCards(HAND + (c.turn === 1 && r.relics.includes('bag') ? 2 : 0));
        if (c.turn === 2 && r.relics.includes('cleat')) c.p.block += 14;
        c.phase = 'player'; paint();
    }
    function aliveEnemies() { return S.run.combat.enemies.filter(e => e.hp > 0); }
    function applyCardEffects(inst, src, tgts, ctx) {
        const e = eff(inst);
        if (e.selfDmg) src.hp -= e.selfDmg;
        if (e.energy) ctx.energy(e.energy);
        if (e.draw) ctx.draw(e.draw);
        if (e.block) src.block += e.block;
        if (e.strength) src.str += e.strength;
        if (e.doubleStr) src.str *= 2;
        if (e.metal) src.metal += e.metal;
        if (e.demon) src.demon += e.demon;
        if (e.heal) src.hp = Math.min(src.maxHp, src.hp + e.heal);
        const primary = tgts[0];
        if (e.enStr) primary.str -= e.enStr;
        if (e.vuln) primary.vuln += e.vuln;
        if (e.weak) primary.weak += e.weak;
        if (e.poison) primary.poison += e.poison;
        if (e.dmg) {
            const base = e.dmg + (e.strmult ? src.str * e.strmult : src.str) + (e.rampage ? inst.ramp : 0);
            const hits = e.xcost ? ctx.xhits : (e.hits || 1);
            const list = e.aoe ? tgts : [primary];
            for (let h = 0; h < hits; h++)for (const t of list) { if (t.hp <= 0) continue; const amt = computeAttack(base, src.weak > 0, t.vuln > 0); const ub = hitUnit(t, amt); if (e.healOnDmg) src.hp = Math.min(src.maxHp, src.hp + ub); }
        }
        if (e.rampage) inst.ramp += e.rampage;
        if (e.copyDiscard) ctx.copy(inst);
    }
    function playCard(uid) {
        const c = S.run.combat; if (c.phase !== 'player') return;
        const idx = c.hand.indexOf(uid); if (idx < 0) return;
        const inst = c.byId[uid], cost = costOf(inst);
        const xcost = CARDS[inst.id].cost === -1;
        const pay = xcost ? c.energy : cost;
        if (!xcost && cost > c.energy) return;
        if (xcost && c.energy <= 0) return;
        c.energy -= pay;
        c.hand.splice(idx, 1);
        const e = eff(inst);
        (e.exhaust ? c.exhaust : c.discard).push(uid);
        const alive = aliveEnemies(); if (!alive.length) return;
        const target = alive[Math.min(c.target, alive.length - 1)];
        const tgts = [target, ...alive.filter(x => x !== target)];
        applyCardEffects(inst, c.p, tgts, {
            energy: n => c.energy += n, draw: n => drawCards(n), xhits: pay,
            copy: () => { const ni = mkInst(inst.id); c.byId[ni.uid] = ni; c.discard.push(ni.uid); }
        });
        c.log = `Played ${CARDS[inst.id].name}.`;
        if (c.p.hp <= 0) return loseRun();
        if (aliveEnemies().length === 0) return winCombat();
        paint();
    }
    function usePotion(slot) {
        const r = S.run, c = r.combat; if (!c || c.phase !== 'player') return;
        const id = r.potions[slot]; if (!id) return;
        const alive = aliveEnemies();
        if (id === 'heal') c.p.hp = Math.min(c.p.maxHp, c.p.hp + 20);
        else if (id === 'block') c.p.block += 12;
        else if (id === 'strength') c.p.str += 2;
        else if (id === 'swift') drawCards(3);
        else if (id === 'fire') alive.forEach(e => hitUnit(e, 15));
        r.potions[slot] = null; c.log = `Used ${POTIONS[id].name}.`;
        if (aliveEnemies().length === 0) return winCombat();
        paint();
    }
    function endTurn() {
        const c = S.run.combat; if (c.phase !== 'player') return;
        c.phase = 'enemy';
        c.discard.push(...c.hand); c.hand = [];
        if (c.p.metal) c.p.block += c.p.metal;
        if (c.p.vuln > 0) c.p.vuln--; if (c.p.weak > 0) c.p.weak--;
        paint();
        later(420, enemyTurn);
    }
    function enemyTurn() {
        const c = S.run.combat, r = S.run;
        for (const e of c.enemies) {
            if (e.hp <= 0) continue;
            e.block = 0;
            if (e.poison > 0) { e.hp -= e.poison; e.poison--; if (e.hp <= 0) continue; }
            const m = e.intent;
            if (m[0] === 'atk') {
                const amt = computeAttack(e.dmg * m[1], e.weak > 0, c.p.vuln > 0) + e.str;
                if (!(cheats.god)) hitUnit(c.p, amt);
                if (r.relics.includes('scales')) hitUnit(e, 3);
            } else if (m[0] === 'block') e.block += m[1];
            else if (m[0] === 'buff') e.str += m[1];
            if (e.vuln > 0) e.vuln--; if (e.weak > 0) e.weak--;
            e.mi++; e.intent = nextIntent(e);
            if (c.p.hp <= 0) return loseRun();
        }
        if (aliveEnemies().length === 0) return winCombat();
        startPlayerTurn();
    }
    function winCombat() {
        const r = S.run, c = r.combat; c.phase = 'won'; r.hp = Math.max(1, c.p.hp);
        if (r.relics.includes('burning')) r.hp = Math.min(r.maxHp, r.hp + 6);
        if (r.relics.includes('meat') && r.hp < r.maxHp * 0.5) r.hp = Math.min(r.maxHp, r.hp + 12);
        const def = c.levelDef || getLevel(r.level);
        const goldBase = def.gold != null ? def.gold : (c.kind === 'boss' ? 60 : c.kind === 'elite' ? 30 : 15);
        const gold = Math.round(goldBase * (r.asc >= 2 ? 0.8 : 1));
        r.gold += gold;
        const cards = [randomCard(), randomCard(), randomCard()];
        const relic = (def.relic || c.kind === 'elite' || c.kind === 'boss') ? gainRelic(r) : null;
        r.reward = { gold, cards, relic, kind: c.kind, picked: false, level: r.level };
        r.screen = 'reward'; r.combat = null; paint();
    }
    function loseRun() {
        const r = S.run; r.hp = 0;
        const cleared = Math.max(0, r.level - 1);
        if (!cheated) {
            if (cleared > campaignProgress.bestLevel) campaignProgress.bestLevel = cleared;
            campaignProgress.unlocked = Math.max(campaignProgress.unlocked, Math.min(CAMPAIGN_LEVELS, cleared + 1));
            persistProgress();
        }
        r.screen = 'over'; r.combat = null; paint();
    }
    function chooseReward(i) {
        const r = S.run, rw = r.reward; if (rw.picked) return;
        if (i >= 0) addCard(r, rw.cards[i]);
        rw.picked = true; afterReward();
    }
    function afterReward() {
        const r = S.run;
        const clearedLevel = r.reward ? r.reward.level : r.level;
        r.reward = null;
        // Milestone: cleared level 100 - show victory, but can continue to 101+
        if (clearedLevel === CAMPAIGN_LEVELS) {
            // Record completion
            if (clearedLevel > campaignProgress.bestLevel) campaignProgress.bestLevel = clearedLevel;
            campaignProgress.unlocked = Math.max(campaignProgress.unlocked, CAMPAIGN_LEVELS + 1);
            persistProgress();
            r.screen = 'win';
            paint();
            return;
        }
        advanceLevel();
    }
    function victory() {
        const r = S.run;
        if (r.level > campaignProgress.bestLevel) campaignProgress.bestLevel = r.level;
        campaignProgress.unlocked = Math.max(campaignProgress.unlocked, r.level + 1);
        persistProgress();
        r.screen = 'win'; paint();
    }

    /* ---- shop / rest / event ---- */
    function openShop(_def) {
        const r = S.run;
        const cards = [0, 1, 2].map(() => { const id = randomCard(); return { id, price: PRICE[CARDS[id].rarity] + Math.floor(Math.random() * 10) }; });
        const relicId = (() => { const own = new Set(r.relics); const left = RELIC_IDS.filter(x => !own.has(x)); return left.length ? left[Math.floor(Math.random() * left.length)] : null; })();
        const pots = [POTION_IDS[Math.floor(Math.random() * 5)], POTION_IDS[Math.floor(Math.random() * 5)]];
        r.shop = { cards, relic: relicId ? { id: relicId, price: 150 } : null, pots: pots.map(id => ({ id, price: 50 })), removePrice: 75, removed: false };
        r.screen = 'shop'; paint();
    }
    function buy(kind, i) {
        const r = S.run, s = r.shop;
        const pay = (p) => { const g = cheats.gold ? 0 : p; if (r.gold < g) return false; r.gold -= g; return true; };
        if (kind === 'card') { const it = s.cards[i]; if (it && !it.sold && pay(it.price)) { addCard(r, it.id); it.sold = true; } }
        else if (kind === 'relic') { if (s.relic && !s.relic.sold && pay(s.relic.price)) { r.relics.push(s.relic.id); if (s.relic.id === 'strawberry') { r.maxHp += 7; r.hp += 7; } s.relic.sold = true; } }
        else if (kind === 'pot') { const it = s.pots[i]; if (it && !it.sold && pay(it.price)) { const slot = r.potions.indexOf(null); if (slot >= 0) { r.potions[slot] = it.id; it.sold = true; } } }
        else if (kind === 'remove') { if (!s.removed && pay(s.removePrice)) { r.removeMode = true; s.removed = true; } }
        paint();
    }
    function restHeal() { const r = S.run; const basePct = r.rest?.healPct || 0.3; const pct = r.asc >= 3 ? Math.min(basePct, 0.25) : basePct; r.hp = Math.min(r.maxHp, r.hp + Math.floor(r.maxHp * pct)); r.rest = null; advanceLevel(); }
    function smith(uid) { const r = S.run; const c = r.deck.find(x => x.uid === uid); if (c && !c.up) { c.up = true; } r.rest = null; advanceLevel(); }
    function eventChoice(i) {
        const r = S.run, ev = r.event; if (ev.done) return;
        const msg = EVENTS[ev.idx].choices[i].run(r);
        ev.done = true; ev.msg = msg;
        if (r.hp <= 0) { r.hp = 0; return loseRun(); }
        paint();
    }
    function removeCard(uid) {
        const r = S.run; const i = r.deck.findIndex(x => x.uid === uid);
        if (i >= 0 && r.deck.length > 1) r.deck.splice(i, 1);
        r.removeMode = false; paint();
    }

    /* ================= PVP DUEL (open hand) ================= */
    function pvpSide(name) {
        const deck = STARTER.map(mkInst).concat([mkInst(randomCard('common')), mkInst(randomCard('common')), mkInst(randomCard('uncommon'))]);
        const byId = {}; deck.forEach(c => byId[c.uid] = c);
        const rnd = mulberry32((Math.random() * 1e9) | 0);
        return {
            name, hp: PVP_HP, maxHp: PVP_HP, block: 0, str: 0, vuln: 0, weak: 0, poison: 0, metal: 0, demon: 0,
            energy: ENERGY, maxEnergy: ENERGY, byId, rnd, draw: shuffle(deck.map(c => c.uid), rnd), hand: [], discard: [], exhaust: []
        };
    }
    const PVP_HP = 50;
    function startMatch() {
        const sides = [pvpSide('Player 1'), pvpSide('Player 2')];
        sides[hostSeat].name = playerName || 'Host'; sides[1 - hostSeat].name = 'Challenger';
        S = { mode: 'pvp', hostSeat, sides, active: Math.random() < 0.5 ? 0 : 1, turn: 0, screen: 'combat', winner: -1, log: '' };
        pvpStartTurn();
    }
    function pvpDraw(side, n) { for (let i = 0; i < n; i++) { if (!side.draw.length) { side.draw = shuffle(side.discard, side.rnd); side.discard = []; } if (side.draw.length) side.hand.push(side.draw.pop()); } }
    function pvpStartTurn() {
        const side = S.sides[S.active]; S.turn++;
        side.block = 0; side.str += side.demon;
        if (side.poison > 0) { side.hp -= side.poison; side.poison--; if (side.hp <= 0) return pvpWin(1 - S.active); }
        side.energy = side.maxEnergy; side.hand = []; pvpDraw(side, HAND);
        paint(); publish();
    }
    function pvpPlay(uid) {
        if (S.sides[mySeat()] !== S.sides[S.active]) return;
        const side = S.sides[S.active], other = S.sides[1 - S.active];
        const idx = side.hand.indexOf(uid); if (idx < 0) return;
        const inst = side.byId[uid], cost = costOf(inst), xcost = CARDS[inst.id].cost === -1;
        const pay = xcost ? side.energy : cost;
        if ((!xcost && cost > side.energy) || (xcost && side.energy <= 0)) return;
        side.energy -= pay; side.hand.splice(idx, 1);
        (eff(inst).exhaust ? side.exhaust : side.discard).push(uid);
        applyCardEffects(inst, side, [other], {
            energy: n => side.energy += n, draw: n => pvpDraw(side, n), xhits: pay,
            copy: () => { const ni = mkInst(inst.id); side.byId[ni.uid] = ni; side.discard.push(ni.uid); }
        });
        S.log = `${side.name} played ${CARDS[inst.id].name}.`;
        if (other.hp <= 0) return pvpWin(S.active);
        if (side.hp <= 0) return pvpWin(1 - S.active);
        paint(); publish();
    }
    function pvpEnd() {
        if (S.sides[mySeat()] !== S.sides[S.active]) return;
        const side = S.sides[S.active];
        side.discard.push(...side.hand); side.hand = [];
        if (side.metal) side.block += side.metal;
        if (side.vuln > 0) side.vuln--; if (side.weak > 0) side.weak--;
        S.active = 1 - S.active; pvpStartTurn();
    }
    function pvpWin(seat) { S.winner = seat; S.screen = 'over'; paint(); publish(); }

    /* ================= RENDER ================= */
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function statLine(u) { const p = []; if (u.block) p.push('BLK ' + u.block); if (u.str) p.push('STR ' + u.str); if (u.vuln) p.push('VULN ' + u.vuln); if (u.weak) p.push('WEAK ' + u.weak); if (u.poison) p.push('PSN ' + u.poison); if (u.metal) p.push('METAL ' + u.metal); if (u.demon) p.push('DEMON ' + u.demon); return p.join(' · '); }
    function hpBar(u) { return `<div class="swm-hpbar"><i style="width:${clamp(100 * u.hp / u.maxHp, 0, 100)}%"></i></div><div class="swm-stat">${Math.max(0, u.hp)}/${u.maxHp}</div>`; }
    function cardHtml(inst, playable, act) {
        const c = CARDS[inst.id], cost = costOf(inst);
        return `<button class="swm-card ${c.type} ${inst.up ? 'up' : ''} ${playable ? '' : 'off'}" data-${act}="${inst.uid}" ${playable ? '' : 'disabled'}>
      <span class="cost">${cost === -1 ? 'X' : cost}</span><span class="cn">${esc(c.name)}${inst.up ? '+' : ''}</span>
      <span class="ct">${c.type}</span><span class="cx">${esc(cardText(inst))}</span></button>`;
    }
    function paint() {
        syncUI();
        if (!S) { renderStart(); return; }
        if (S.mode === 'pvp') { if (!S.sides) { renderStart(); return; } renderPvp(); return; }
        const r = S.run;
        const lvlLabel = r.level > CAMPAIGN_LEVELS ? `L${r.level}` : `L${r.level}/${CAMPAIGN_LEVELS}`;
        statusEl.textContent = r.screen === 'combat' ? `L${r.level} Combat` : r.screen === 'map' ? `Level ${r.level}` : r.screen === 'win' ? 'Victory' : r.screen === 'over' ? 'Defeated' : 'Ready';
        showPvpChips(false);
        setInfo("act", lvlLabel);
        setInfo("hp", Math.max(0, r.hp) + "/" + r.maxHp);
        setInfo("gold", cheats.gold ? "∞" : r.gold);
        setInfo("asc", r.asc);
        setInfo("deck", r.deck.length);
        if (relicsEl) relicsEl.innerHTML = r.relics.map(id => `<span class="swm-relic" title="${esc(RELICS[id].text)}">${esc(RELICS[id].name)}</span>`).join('');
        if (r.removeMode) { renderRemove(); return; }
        switch (r.screen) {
            case 'map': renderMap(); break; case 'combat': renderCombat(); break; case 'reward': renderReward(); break;
            case 'shop': renderShop(); break; case 'rest': renderRest(); break; case 'event': renderEvent(); break;
            case 'over': renderEnd(false); break; case 'win': renderEnd(true); break; default: renderStart();
        }
    }
    function renderStart() {
        statusEl.textContent = 'Ready'; clearInfo(); showPvpChips(false);
        const best = campaignProgress.bestLevel;
        const unlocked = campaignProgress.unlocked;
        const bestTxt = best ? `Best: Level ${best}${best > CAMPAIGN_LEVELS ? ' (Endless)' : ''}` : 'No record yet';
        if (online) {
            screenEl.innerHTML = `<div class="swm-center"><h3>Sword Master</h3><p class="swm-sub">Card duel · open hand</p>
        <button class="swm-btn" data-act="start">Start duel</button></div>`;
        } else {
            const contBtn = unlocked > 1 ? `<button class="swm-ghost" data-act="continue">Continue L${unlocked}</button>` : '';
            screenEl.innerHTML = `<div class="swm-center"><h3>Sword Master</h3><p class="swm-sub">${esc(bestTxt)}</p>
        <p class="swm-sub">Campaign: 100 handcrafted levels, then endless 101+</p>
        <div class="swm-row"><span class="swm-sub">Ascension</span>
        <select data-asc class="swm-ghost">${[0, 1, 2, 3, 4, 5].map(a => `<option value="${a}">${a}</option>`).join('')}</select></div>
        <div class="swm-row"><button class="swm-btn" data-act="start">New run (L1)</button>${contBtn}</div></div>`;
        }
    }
    function renderMap() {
        const r = S.run;
        const cur = r.level;
        const def = getLevel(cur);
        const ICON = { fight: '⚔', elite: '★', rest: '⌂', shop: '$', event: '?', boss: '☠' };
        const W = 360, rowH = 56, top = 28;
        const start = Math.max(1, cur - 2);
        const end = Math.min(cur + 5, Math.max(cur + 5, CAMPAIGN_LEVELS + 5));
        const count = end - start + 1;
        const X = 180, Y = i => top + (i) * rowH;
        let edges = '', nodes = '';
        for (let i = 0; i < count; i++) {
            const lvl = start + i;
            const d = getLevel(lvl);
            const y = Y(i);
            if (i < count - 1) edges += `<path class="swm-edge" d="M${X},${y + 18} L${X},${Y(i + 1) - 18}"/>`;
            const done = lvl < cur;
            const open = lvl === cur;
            const cls = open ? 'open' : done ? 'done' : 'dim';
            const icon = ICON[d.type] || '⚔';
            const label = d.type.charAt(0).toUpperCase() + d.type.slice(1);
            nodes += `<g class="swm-node ${cls}" data-level="${lvl}"><circle cx="${X}" cy="${y}" r="18"/><text x="${X}" y="${y + 5}">${icon}</text></g>`;
            nodes += `<text x="${X + 34}" y="${y - 2}" font-size="11" font-weight="800" fill="${open ? '#1c1917' : '#78716c'}" text-anchor="start">L${lvl}</text>`;
            nodes += `<text x="${X + 34}" y="${y + 12}" font-size="9" font-weight="700" fill="#78716c" text-anchor="start">${esc(label)}${lvl > CAMPAIGN_LEVELS ? ' · Endless' : ''}</text>`;
        }
        const totalH = top + count * rowH + 10;
        const typeLabel = def.type.charAt(0).toUpperCase() + def.type.slice(1);
        screenEl.innerHTML = `<div class="swm-center" style="gap:8px;min-height:0">
      <p class="swm-sub">Level ${cur}${cur > CAMPAIGN_LEVELS ? ' · Endless' : ` / ${CAMPAIGN_LEVELS}`} · Act ${def.act} · ${esc(typeLabel)}</p>
      <svg class="swm-map" viewBox="0 0 ${W} ${totalH}" style="max-height:52vh">${edges}${nodes}</svg>
      <button class="swm-btn" data-act="enter-level">Enter Level ${cur} <span class="swm-kbd">Enter</span></button>
      <p class="swm-sub">Cleared: ${Math.max(0, cur - 1)} · Unlocked: ${campaignProgress.unlocked}</p>
    </div>`;
    }
    function renderCombat() {
        const c = S.run.combat;
        const alive = aliveEnemies();
        const foes = c.enemies.map((e, i) => {
            const isT = alive.indexOf(e) === Math.min(c.target, alive.length - 1);
            return `<div class="swm-foe ${e.hp <= 0 ? 'dead' : ''} ${isT && e.hp > 0 ? 'target' : ''}" data-enemy="${i}">
        <div class="nm">${esc(e.name)}</div><div class="intent">${e.hp > 0 ? intentText(e, c.p) : '—'}</div>
        ${hpBar(e)}<div class="swm-stat">${statLine(e)}</div></div>`;
        }).join('');
        const hand = c.hand.map(uid => {
            const inst = c.byId[uid]; const cost = costOf(inst); const x = CARDS[inst.id].cost === -1;
            const ok = c.phase === 'player' && (x ? c.energy > 0 : cost <= c.energy); return cardHtml(inst, ok, 'card');
        }).join('');
        const pots = S.run.potions.map((id, i) => `<button class="swm-pot ${id ? '' : 'empty'}" data-pot="${i}" ${id && c.phase === 'player' ? '' : 'disabled'} title="${id ? esc(POTIONS[id].text) : ''}">${id ? '●' : '○'}</button>`).join('');
        screenEl.innerHTML = `<div class="swm-foes">${foes}</div>
      <div class="swm-you"><div><b>YOU</b> ${hpBar(c.p)}<div class="swm-stat">${statLine(c.p)}</div></div>
      <div class="swm-stat">ENERGY <b style="font-size:18px;color:var(--swm-ink)">${c.energy}/${c.maxEnergy}</b></div>
      <div class="swm-potions">${pots}</div></div>
      <div class="swm-hand">${hand}</div>
      <div class="swm-piles"><span>Draw ${c.draw.length}</span><span>Discard ${c.discard.length}</span><span>Exhaust ${c.exhaust.length}</span>
      <button class="swm-btn" data-act="end" ${c.phase === 'player' ? '' : 'disabled'}>End turn <span class="swm-kbd">E</span></button></div>
      <div class="swm-log">${esc(c.log || '')}</div>`;
    }
    function renderReward() {
        const rw = S.run.reward;
        const cards = rw.cards.map((id, i) => cardHtml(mkInstPreview(id), !rw.picked, 'pick')).join('');
        screenEl.innerHTML = `<div class="swm-center"><h3>${rw.kind === 'boss' ? 'Boss slain' : rw.kind === 'elite' ? 'Elite slain' : 'Victory'}</h3>
      <p class="swm-sub">+${rw.gold} gold${rw.relic ? ` · relic: ${esc(RELICS[rw.relic].name)}` : ''}</p>
      <p class="swm-sub">Add a card (or skip)</p><div class="swm-row">${cards}</div>
      <button class="swm-ghost" data-act="skip" ${rw.picked ? 'disabled' : ''}>Skip card</button></div>`;
    }
    function mkInstPreview(id) { return { uid: 'p' + id, id, up: false, ramp: 0 }; }
    function renderShop() {
        const s = S.run.shop;
        const cards = s.cards.map((it, i) => `<div style="text-align:center">${cardHtml(mkInstPreview(it.id), !it.sold, 'buyc')}<div class="swm-sub">${it.sold ? 'SOLD' : it.price + 'g'}</div></div>`).join('');
        const relic = s.relic ? `<button class="swm-ghost" data-act="buyrelic" ${s.relic.sold ? 'disabled' : ''}>${esc(RELICS[s.relic.id].name)} — ${s.relic.sold ? 'SOLD' : s.relic.price + 'g'}</button>` : '';
        const pots = s.pots.map((it, i) => `<button class="swm-ghost" data-act="buyp" data-i="${i}" ${it.sold ? 'disabled' : ''}>${esc(POTIONS[it.id].name)} — ${it.sold ? 'SOLD' : it.price + 'g'}</button>`).join('');
        screenEl.innerHTML = `<div class="swm-center"><h3>Shop</h3><div class="swm-row">${cards}</div>
      <div class="swm-row">${relic}${pots}</div>
      <div class="swm-row"><button class="swm-ghost" data-act="buyremove" ${s.removed ? 'disabled' : ''}>Remove a card — ${s.removePrice}g</button>
      <button class="swm-btn" data-act="leaveshop">Leave</button></div></div>`;
    }
    function renderRest() {
        const r = S.run;
        if (r.rest.smith) {
            const list = r.deck.filter(c => !c.up).map(c => `<button data-smith="${c.uid}">${esc(CARDS[c.id].name)} → ${esc(CARDS[c.id].name)}+</button>`).join('');
            screenEl.innerHTML = `<div class="swm-center"><h3>Smith</h3><p class="swm-sub">Upgrade a card</p><div class="swm-list">${list || '<span class="swm-sub">All upgraded</span>'}</div><button class="swm-ghost" data-act="restback">Back</button></div>`;
        } else {
            const basePct = r.rest?.healPct || 0.3;
            const pct = Math.round((r.asc >= 3 ? Math.min(basePct, 0.25) : basePct) * 100);
            screenEl.innerHTML = `<div class="swm-center"><h3>Rest Site</h3>
        <div class="swm-row"><button class="swm-btn" data-act="restheal">Rest (heal ${pct}%)</button>
        <button class="swm-ghost" data-act="smith">Smith (upgrade)</button></div></div>`;
        }
    }
    function renderEvent() {
        const ev = S.run.event, E = EVENTS[ev.idx];
        const ch = ev.done ? `<p class="swm-sub">${esc(ev.msg)}</p><button class="swm-btn" data-act="leaveevent">Continue</button>`
            : `<div class="swm-row">${E.choices.map((c, i) => `<button class="swm-ghost" data-choice="${i}">${esc(c.label)}</button>`).join('')}</div>`;
        screenEl.innerHTML = `<div class="swm-center"><h3>${esc(E.title)}</h3>${ch}</div>`;
    }
    function renderRemove() {
        const list = S.run.deck.map(c => `<button data-remove="${c.uid}">${esc(CARDS[c.id].name)}${c.up ? '+' : ''} — ${esc(cardText(c))}</button>`).join('');
        screenEl.innerHTML = `<div class="swm-center"><h3>Remove a card</h3><div class="swm-list">${list}</div><button class="swm-ghost" data-act="cancelremove">Cancel</button></div>`;
    }
    function renderEnd(won) {
        const r = S.run;
        const best = campaignProgress.bestLevel;
        const cleared = won ? r.level : Math.max(0, r.level - 1);
        const isMilestone100 = won && r.level >= CAMPAIGN_LEVELS;
        const contEndless = isMilestone100 ? `<button class="swm-ghost" data-act="continue-endless">Continue to L${CAMPAIGN_LEVELS + 1}+</button>` : '';
        screenEl.innerHTML = `<div class="swm-center"><h3>${won ? (isMilestone100 ? 'Campaign Complete!' : 'Victory!') : 'Defeated'}</h3>
      <p class="swm-sub">${won ? `Cleared level ${r.level}${r.level > CAMPAIGN_LEVELS ? ' (Endless)' : ''}` : `Fell at level ${r.level} (Act ${r.act})`}${cheated ? ' · cheated' : ''}</p>
      <p class="swm-sub">${best ? `Best: Level ${best}` : ''}</p>
      <div class="swm-row"><button class="swm-btn" data-act="restart">New run</button>${contEndless}</div></div>`;
    }
    function renderPvp() {
        if (S.screen === 'over') {
            const won = S.winner === viewSeat();
            clearInfo(); showPvpChips(true);
            statusEl.textContent = won ? 'Victory' : 'Defeated';
            setInfo("side", won ? "Victory" : "Defeated");
            screenEl.innerHTML = `<div class="swm-center"><h3>${won ? 'Victory!' : 'Defeated'}</h3><p class="swm-sub">${esc(S.sides[S.winner].name)} wins</p><button class="swm-btn" data-act="start">Rematch</button></div>`;
            return;
        }
        clearInfo();
        showPvpChips(true);
        const me = viewSeat(), mine = S.active === me;
        statusEl.textContent = mine ? 'Your turn' : 'Foe turn';
        const sideHtml = (side, idx) => {
            const hand = side.hand.map(uid => {
                const inst = side.byId[uid]; const cost = costOf(inst); const x = CARDS[inst.id].cost === -1;
                const ok = mine && idx === me && (x ? side.energy > 0 : cost <= side.energy); return cardHtml(inst, ok, 'pcard');
            }).join('');
            return `<div style="border:1px solid ${idx === S.active ? 'var(--swm-ink)' : 'var(--swm-line)'};border-radius:14px;padding:10px;margin:6px 0">
        <div class="swm-row" style="justify-content:space-between"><b>${esc(side.name)}${idx === me ? ' (you)' : ''}</b>
        <span class="swm-stat">EN ${side.energy}/${side.maxEnergy} · ${statLine(side)}</span></div>
        ${hpBar(side)}<div class="swm-hand">${hand}</div>
        <div class="swm-piles"><span>Draw ${side.draw.length}</span><span>Discard ${side.discard.length}</span></div></div>`;
        };
        setInfo("turn", S.turn);
        setInfo("side", mine ? "Your turn" : "Opponent");
        screenEl.innerHTML = sideHtml(S.sides[1 - me], 1 - me) + sideHtml(S.sides[me], me) +
            `<div class="swm-row"><button class="swm-btn" data-act="pend" ${mine ? '' : 'disabled'}>End turn</button></div><div class="swm-log">${esc(S.log || '')}</div>`;
    }

    /* ================= ACTIONS / EVENTS ================= */
    function publish() { if (online && isHost && S) room.publishState(serialize()).catch(console.warn); }
    function serialize() { return JSON.parse(JSON.stringify(S)); }
    function applyAction(a, actor) {
        if (!isHost || !a) return;
        if (S.mode === 'pvp') {
            if (actor !== S.active && a.type !== 'start') return;
            if (a.type === 'play') pvpPlay(a.uid); else if (a.type === 'end') pvpEnd();
            else if (a.type === 'start' && (S.screen === 'over' || !S.sides)) startMatch();
            return;
        }
    }
    function submit(a) { if (online && !isHost) { room.sendAction(a).catch(console.warn); return; } applyAction(a, mySeat()); }

    /* ---- shell state: help / cheats / pause ---- */
    function toggleHelp(on) {
        helpOpen = typeof on === 'boolean' ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncUI();
    }
    function toggleCheats(on) {
        if (online) return;
        cheatsOpen = typeof on === 'boolean' ? on : !cheatsOpen;
        syncUI();
        refreshCheats();
    }
    function togglePause(on) {
        on = typeof on === 'boolean' ? on : !paused;
        if (paused === on) return;
        paused = on;
        if (on) { pauseStart = Date.now(); freezeTimers(); }
        else { pauseOffset += Date.now() - pauseStart; resumeTimers(); }
        syncUI();
    }
    function restart() { if (online) return; startRun(S?.mode === 'ai' ? S.run.asc : 0); }
    function syncUI() {
        ov.help.hidden = !helpOpen;
        ov.cheats.hidden = !cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || helpOpen || cheatsOpen;
        const label = pauseBtn.querySelector('.gui-btn-label');
        if (label) label.textContent = paused ? 'Resume' : 'Pause';
        pauseBtn.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
        pauseBtn.setAttribute('title', (paused ? 'Resume' : 'Pause') + ' (P)');
        const picon = pauseBtn.querySelector("svg");
        if (picon) picon.outerHTML = iconSVG(paused ? 'play' : 'pause', { size: 14 });
        const canEnd = Boolean(S && S.mode === 'ai' && S.run.combat && S.run.combat.phase === 'player');
        endBtn.disabled = paused || helpOpen || cheatsOpen || !canEnd;
        restartBtn.disabled = online || !S;
    }

    function handleClick(e) {
        const t = e.target.closest ? e.target : null; if (!t) return;
        if (t.closest('[data-exit]')) { onExit(); return; }
        if (t.closest('[data-help]')) { toggleHelp(); return; }
        if (t.closest('[data-help-close]')) { toggleHelp(false); return; }
        if (t.closest('[data-cheats]')) { toggleCheats(); return; }
        if (t.closest('[data-cheat-close]')) { toggleCheats(false); return; }
        if (t.closest('[data-pause]') || t.closest('[data-resume]')) { togglePause(); return; }
        if (t.closest('[data-restart]')) { restart(); return; }
        if (helpOpen || (paused && !cheatsOpen)) return;
        const act = t.closest('[data-act]');
        if (act) {
            const a = act.dataset.act;
            if (a === 'toggle') { cheats[act.dataset.cheat] = !cheats[act.dataset.cheat]; cheated = true; refreshCheats(); paint(); return; }
            if (a === 'cheat-heal') { cheated = true; if (S?.run) { S.run.hp = S.run.maxHp; if (S.run.combat) S.run.combat.p.hp = S.run.combat.p.maxHp; } paint(); return; }
            if (a === 'cheat-gold') { cheated = true; if (S?.run) S.run.gold += 999; paint(); return; }
            if (a === 'cheat-relic') { cheated = true; if (S?.run) gainRelic(S.run); paint(); return; }
            if (a === 'cheat-win') { cheated = true; if (S?.run?.combat) winCombat(); return; }
            if (a === 'start') { if (online) submit({ type: 'start' }); else startRun(Number(root.querySelector('[data-asc]')?.value || 0), 1); return; }
            if (a === 'continue') { startRun(Number(root.querySelector('[data-asc]')?.value || (S?.run?.asc || 0)), campaignProgress.unlocked); return; }
            if (a === 'continue-endless') { const r = S.run; r.level = CAMPAIGN_LEVELS + 1; r.act = getLevel(r.level).act; r.screen = 'map'; r.reward = null; paint(); return; }
            if (a === 'restart') { restart(); return; }
            if (a === 'end') { endTurn(); return; }
            if (a === 'skip') { chooseReward(-1); return; }
            if (a === 'enter-level') { if (S?.run?.screen === 'map') enterLevel(); return; }
            if (a === 'leaveshop') { S.run.shop = null; advanceLevel(); return; }
            if (a === 'buyrelic') { buy('relic'); return; }
            if (a === 'buyremove') { buy('remove'); return; }
            if (a === 'restheal') { restHeal(); return; }
            if (a === 'smith') { S.run.rest.smith = true; paint(); return; }
            if (a === 'restback') { S.run.rest.smith = false; paint(); return; }
            if (a === 'leaveevent') { S.run.event = null; advanceLevel(); return; }
            if (a === 'cancelremove') { S.run.removeMode = false; paint(); return; }
            if (a === 'pend') { submit({ type: 'end' }); return; }
            return;
        }
        if (!S) return;
        if (S.mode === 'pvp') { const pc = t.closest('[data-pcard]'); if (pc) { submit({ type: 'play', uid: Number(pc.dataset.pcard) }); } return; }
        const r = S.run;
        const lvlNode = t.closest('[data-level]'); if (lvlNode && r.screen === 'map') { const lvl = Number(lvlNode.dataset.level); if (lvl === r.level) enterLevel(); return; }
        const card = t.closest('[data-card]'); if (card) { playCard(Number(card.dataset.card)); return; }
        const enemy = t.closest('[data-enemy]'); if (enemy) { const alive = aliveEnemies(); const e = r.combat.enemies[Number(enemy.dataset.enemy)]; const ai = alive.indexOf(e); if (ai >= 0) r.combat.target = ai; paint(); return; }
        const pot = t.closest('[data-pot]'); if (pot) { usePotion(Number(pot.dataset.pot)); return; }
        const pick = t.closest('[data-pick]'); if (pick) { const id = pick.dataset.pick.replace(/^p/, ''); const i = r.reward.cards.indexOf(id); chooseReward(i); return; }
        const buyc = t.closest('[data-buyc]'); if (buyc) { const id = buyc.dataset.buyc.replace(/^p/, ''); const i = r.shop.cards.findIndex(x => x.id === id); buy('card', i); return; }
        const buyp = t.closest('[data-buyp]'); if (buyp) { buy('pot', Number(buyp.dataset.i)); return; }
        const sm = t.closest('[data-smith]'); if (sm) { smith(Number(sm.dataset.smith)); return; }
        const ch = t.closest('[data-choice]'); if (ch) { eventChoice(Number(ch.dataset.choice)); return; }
        const rm = t.closest('[data-remove]'); if (rm) { removeCard(Number(rm.dataset.remove)); return; }
    }
    function refreshCheats() {
        root.querySelectorAll('[data-act="toggle"]').forEach(b => {
            const on = Boolean(cheats[b.dataset.cheat]);
            b.classList.toggle('on', on);
            const em = b.querySelector('em');
            if (em) em.textContent = on ? 'ON' : 'OFF';
        });
        cheatBtn.classList.toggle('on', Object.values(cheats).some(Boolean));
    }
    function onKey(e) {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key, code = e.code || '', lower = typeof k === 'string' ? k.toLowerCase() : '';
        const hit = letter => code === 'Key' + letter || lower === letter.toLowerCase();
        /* priority: help -> cheats -> pause -> Escape -> game actions */
        if (hit('H')) { toggleHelp(); e.preventDefault(); return; }
        if (hit('C')) { if (!helpOpen && !online) toggleCheats(); e.preventDefault(); return; }
        if (hit('P')) { if (!helpOpen) togglePause(); e.preventDefault(); return; }
        if (k === 'Escape') {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            return;
        }
        if (hit('R')) { if (!helpOpen && !cheatsOpen && !paused) restart(); e.preventDefault(); return; }
        if (helpOpen || (paused && !cheatsOpen)) return;
        if (!S) return;
        if (S.mode === 'pvp') {
            if (k === 'Enter') { submit({ type: 'end' }); return; }
            const n = parseInt(k); if (n >= 1 && n <= 9) { const side = S.sides[mySeat()]; const uid = side.hand[n - 1]; if (uid) submit({ type: 'play', uid }); }
            return;
        }
        const r = S.run;
        if (r.screen === 'combat') {
            if (k === 'e' || k === 'E' || k === 'Enter') { endTurn(); return; }
            if (k === 'z' || k === 'Z') { usePotion(0); return; } if (k === 'x' || k === 'X') { usePotion(1); return; } if (k === 'v' || k === 'V') { usePotion(2); return; }
            const n = parseInt(k); if (n >= 1 && n <= 9) { const uid = r.combat.hand[n - 1]; if (uid) playCard(uid); }
        } else if (r.screen === 'map') {
            if (k === 'Enter') enterLevel();
        } else if (r.screen === 'rest') {
            if (k === '1') restHeal(); else if (k === '2') { r.rest.smith = true; paint(); }
        } else if (r.screen === 'reward') {
            const n = parseInt(k); if (n >= 1 && n <= 3) chooseReward(n - 1); else if (k === 'Enter') chooseReward(-1);
        } else if (r.screen === 'over') {
            if (k === 'Enter') startRun(r.asc, 1);
        } else if (r.screen === 'win') {
            if (k === 'Enter') {
                if (r.level >= CAMPAIGN_LEVELS) { r.level = CAMPAIGN_LEVELS + 1; r.act = getLevel(r.level).act; r.screen = 'map'; r.reward = null; paint(); }
                else startRun(r.asc, 1);
            }
        }
    }
    root.addEventListener('click', handleClick);
    document.addEventListener('keydown', onKey);

    /* ================= ROOM ================= */
    if (online) {
        const u0 = room.onRoom?.(n => { roomData = n; paint(); }); if (typeof u0 === 'function') unsubs.push(u0);
        if (isHost) {
            S = { mode: 'pvp', hostSeat, sides: null, active: 0, turn: 0, screen: 'start', winner: -1, log: '' };
            // show start screen for host too
            S.screen = 'start';
            const u1 = room.onAction?.(a => applyAction(a, 1 - hostSeat)); if (typeof u1 === 'function') unsubs.push(u1);
            publish();
        } else {
            const u2 = room.onState?.(ns => { if (!ns) return; S = ns; paint(); }); if (typeof u2 === 'function') unsubs.push(u2);
        }
    }
    // initial paint
    if (online && S && S.screen === 'start') { renderStart(); statusEl.textContent = 'Ready'; }
    else paint();

    return { destroy() { timers.forEach(id => clearTimeout(id)); timers.clear(); document.removeEventListener('keydown', onKey); root.removeEventListener('click', handleClick); unsubs.forEach(u => { try { u(); } catch (_) { } }); styleEl.remove(); root.replaceChildren(); } };
}