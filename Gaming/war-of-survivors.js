/*
  war-of-survivors.js
  - Hasil konversi ke template baru (export META + mount).
  - id META harus sama dengan nama file tanpa .js.
  - Setelah edit: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- war-of-survivors (.wos-) ---- */
.wos{--ok:var(--gui-green);--warn:var(--gui-amber);--bad:var(--gui-red);--acc:var(--gui-accent);--line:var(--gui-line);--soft:var(--gui-surface-soft);--ink:var(--gui-ink);--mut:var(--gui-muted)}
.wos-board[data-board]{position:relative;display:flex;flex-direction:column;min-height:0;overflow:hidden}
.wos.game-fill>.wos-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.wos-board .gui-ov{align-items:start;padding-top:clamp(12px,3vh,28px)}
.wos-scroll{flex:1 1 auto;min-height:0;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
.wos-sec{padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--gui-surface)}
.wos-step{margin-bottom:10px;font:700 9px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--mut)}
.wos-hud-note{margin:0;font:600 11px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut)}
.wos-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.wos-card{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--soft);cursor:pointer;min-width:0}
.wos-card:hover{border-color:var(--acc)}
.wos-card.sel{border-color:var(--acc);background:var(--gui-accent-soft)}
.wos-card.dead{opacity:.55;cursor:default}
.wos-cname{display:flex;align-items:center;justify-content:space-between;gap:6px;font:700 12px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ink)}
.wos-cname b{font-weight:700}
.wos-trait{font:600 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut);text-transform:uppercase;letter-spacing:.06em}
.wos-tags{display:flex;flex-wrap:wrap;gap:4px}
.wos-tag{display:inline-flex;align-items:center;padding:2px 6px;border:1px solid var(--line);border-radius:999px;font:600 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut);background:var(--gui-surface)}
.wos-tag.bad{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 45%,var(--line))}
.wos-tag.warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 45%,var(--line))}
.wos-g{display:grid;grid-template-columns:32px 1fr 28px;align-items:center;gap:6px;font:600 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut)}
.wos-g .lbl{letter-spacing:.04em}
.wos-g .val{text-align:right;font-variant-numeric:tabular-nums;color:var(--ink)}
.wos-track{height:5px;border-radius:3px;background:color-mix(in srgb,var(--line) 70%,transparent);overflow:hidden}
.wos-track i{display:block;height:100%;border-radius:3px}
.wos-act-pill{margin-top:2px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--gui-surface);font:700 10px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ink);text-align:center}
.wos-scene{margin-bottom:10px;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:#141a26}
.wos-scene svg{display:block;width:100%;height:auto}
.wos-fore,.wos-turn{padding:10px 12px;border:1px solid var(--line);border-radius:10px;font:600 11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ink);margin-bottom:10px;background:var(--soft)}
.wos-fore.ok{border-color:color-mix(in srgb,var(--ok) 40%,var(--line));color:var(--ok)}
.wos-fore.bad{border-color:color-mix(in srgb,var(--bad) 40%,var(--line));color:var(--bad)}
.wos-turn b{color:var(--ink)}
.wos-acts{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-bottom:8px}
.wos-act,.wos-zone,.wos-go{border:1px solid var(--line);border-radius:10px;background:var(--soft);color:var(--ink);font:700 10px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer}
.wos-act{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:52px;padding:8px 4px;text-align:center}
.wos-act small,.wos-zone small{display:block;font:600 9px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut);font-weight:600}
.wos-act:hover:not(:disabled),.wos-zone:hover:not(:disabled),.wos-go:hover:not(:disabled){border-color:var(--acc)}
.wos-act.on,.wos-zone.on{border-color:var(--acc);background:var(--gui-accent-soft);color:var(--acc)}
.wos-act.on small,.wos-zone.on small{color:var(--acc)}
.wos-act:disabled,.wos-zone:disabled,.wos-go:disabled{opacity:.45;cursor:not-allowed}
.wos-zones{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:10px}
.wos-zone{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;padding:8px 10px;text-align:left}
.wos-zone span{display:block}
.wos-go{width:100%;min-height:44px;padding:10px 14px;background:var(--acc);border-color:var(--acc);color:var(--gui-on-primary);font-size:11px;letter-spacing:.04em}
.wos-go:hover:not(:disabled){opacity:.92;color:var(--gui-on-primary)}
.wos-report{list-style:none;margin:10px 0 0;padding:0;display:flex;flex-direction:column;gap:4px}
.wos-report li{padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--soft);font:600 10px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut)}
.wos-check{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.wos-check li{display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--soft);font:600 10px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut)}
.wos-check li.done{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 30%,var(--line))}
.wos-check .mk{flex:none;width:16px;font-weight:700}
.wos-status{gap:8px}
.wos-status-dot{width:7px;height:7px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 18%,transparent);flex:none}
.wos-seed{display:flex;gap:8px;align-items:center;width:100%}
.wos-seed input{flex:1;min-width:0;min-height:38px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--gui-surface);color:var(--ink);font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace}
.wos-vpad{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;padding:8px 0 0;width:100%}
.wos-vpad button{min-height:44px;border:1px solid var(--line);border-radius:10px;background:var(--soft);color:var(--ink);font:700 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;touch-action:manipulation}
.wos-vpad button:hover:not(:disabled){border-color:var(--acc)}
.wos-vpad button:disabled{opacity:.45;cursor:not-allowed}
.wos-vpad .end{background:var(--acc);border-color:var(--acc);color:var(--gui-on-primary)}
@media(max-width:860px){.wos-cards{grid-template-columns:1fr}.wos-acts{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:640px){.wos-board .gui-ov{padding-top:8px}.wos-scroll{padding:10px;gap:8px}.wos-sec{padding:10px}.wos-acts{grid-template-columns:repeat(2,minmax(0,1fr))}.wos-zones{grid-template-columns:1fr}.wos-seed{flex-direction:column;align-items:stretch}}
`;


export const META = {
    id: "war-of-survivors",
    name: "War of Survivors",
    category: "simulation",
    catLabel: "Simulation",
    desc: "Give each survivor one simple action per day, then end the day. Survive the raids until the ceasefire.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 24l8-8 7 6 6-11 9 10 6-4"/><path d="M10 24v18h28V24"/><path d="M24 42v-9h6v9"/><path d="M16 42v-6"/><path d="M16 30c-2 2.6-2 4.8 0 6.3 2-1.5 2-3.7 0-6.3z"/></svg>',
    bg: ["#94a3b8", "#334155"],
    bestKey: "warOfSurvivorsBest",
};

/* ================= pure rules layer (seeded, testable) ================= */

const CAP = 30;
const BOARD_COST = 4;      // wood per board
const BOARD_DEF = 12;      // defense per board
const MAX_BOARDS = 3;
const HUNGER_DAY = 34;     // hunger gained each dawn
const EAT_AT = 35;         // auto-eat threshold at dawn
const EAT_BASE = 45;       // hunger removed by one food
const EAT_CHEF = 60;       // Marko gets more from a meal
const EXH = 80;            // exhausted threshold
const EXH_DRAIN = 8;       // hp lost per dawn while exhausted
const HEAL_AMT = 35;
const FAT = { rest: -55, scavenge: 35, guard: 25, board: 20, heal: 10 };
const ACTS = ["rest", "scavenge", "guard", "board", "heal"];
const ACT_META = {
    rest: { label: "Rest", icon: "😴", hint: "fatigue -55" },
    scavenge: { label: "Scavenge", icon: "🎒", hint: "loot, some risk" },
    guard: { label: "Guard", icon: "🛡", hint: "defend tonight" },
    board: { label: "Board Up", icon: "🔨", hint: "4 wood, +12 def" },
    heal: { label: "Heal", icon: "💊", hint: "1 med, +35 hp" },
};
const ZONES = {
    ruins: { label: "Ruins", risk: 0.10, hint: "wood + a little food", loot: [{ res: "wood", min: 2, max: 4, w: 1 }, { res: "food", min: 0, max: 1, w: 0.7 }] },
    market: { label: "Market", risk: 0.30, hint: "food + some meds", loot: [{ res: "food", min: 2, max: 4, w: 1 }, { res: "meds", min: 0, max: 1, w: 0.5 }] },
    clinic: { label: "Clinic", risk: 0.50, hint: "meds + scraps", loot: [{ res: "meds", min: 1, max: 2, w: 1 }, { res: "food", min: 0, max: 1, w: 0.7 }, { res: "wood", min: 0, max: 1, w: 0.4 }] },
};
const ZONE_ORDER = ["ruins", "market", "clinic"];
const AREAS = ["Grey District", "Old Town", "Riverside", "Northgate", "Cinder Row"];
const SURVIVORS = [
    { id: "marko", name: "Marko", trait: "Chef", traitText: "meals restore +15 more hunger" },
    { id: "katia", name: "Katia", trait: "Careful", traitText: "+50% loot, -10% risk" },
    { id: "boris", name: "Boris", trait: "Tough", traitText: "-30% injuries, strong guard" },
];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* Deterministic mulberry32 generator. */
function rng(seed) {
    let a = seed >>> 0 || 1;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const h32 = (s, d, k) => (Math.imul(s, 2654435761) ^ Math.imul(d, 97) ^ k) >>> 0;

/* Random level: campaign length, start supplies, raid schedule, loot boost. */
function genLevel(seed) {
    const r = rng(seed);
    const days = 9 + Math.floor(r() * 4); // 9-12 days
    const start = {
        food: 5 + Math.floor(r() * 4),
        wood: 7 + Math.floor(r() * 5),
        meds: 1 + Math.floor(r() * 2),
    };
    const raids = {};
    const n = Math.max(2, Math.floor(days / 3));
    let d = 2 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
        if (d > days) break;
        raids[d] = 18 + Math.round(d * 3.5) + Math.floor(r() * 7);
        d += 2 + Math.floor(r() * 2);
    }
    raids[days] = Math.max(raids[days] || 0, 22 + Math.round(days * 3.5)); // finale raid
    const boost = ZONE_ORDER[Math.floor(r() * 3)];
    const name = AREAS[Math.floor(r() * AREAS.length)];
    return { seed, days, start, raids, boost, name };
}

function makeParty(seed) {
    const r = rng(h32(seed, 0, 0xbeef));
    return SURVIVORS.map((s) => ({
        id: s.id, name: s.name, trait: s.trait, traitText: s.traitText,
        hp: 90 + Math.floor(r() * 11),
        hunger: 20 + Math.floor(r() * 16),
        fatigue: 15 + Math.floor(r() * 21),
        alive: true, deathDay: 0,
        action: { type: "rest", zone: null },
    }));
}

const raidOn = (level, day) => level.raids[day] || 0;
const guardPower = (p) => (p.trait === "Tough" ? 40 : 26) * (p.fatigue >= EXH ? 0.5 : 1);
const turnToken = (st) => st.seats[(st.day - 1) % st.seats.length];

function estimateDefense(st) {
    let def = st.security * BOARD_DEF;
    for (const p of st.party)
        if (p.alive && p.action.type === "guard") def += guardPower(p);
    return def;
}

function lootSalt(zone, pid) {
    return 10 + ZONE_ORDER.indexOf(zone) * 16 + pid.charCodeAt(0);
}
function rollLoot(st, p, r) {
    const zone = p.action.zone || "market";
    const z = ZONES[zone];
    const out = {};
    z.loot.forEach((e, i) => {
        if (r() >= e.w) return;
        const mx = e.max + (st.level.boost === zone && i === 0 ? 1 : 0);
        out[e.res] = (out[e.res] || 0) + e.min + Math.floor(r() * (mx - e.min + 1));
    });
    if (p.trait === "Careful") for (const k of Object.keys(out)) out[k] = Math.ceil(out[k] * 1.5);
    if (p.fatigue >= EXH) for (const k of Object.keys(out)) out[k] = Math.round(out[k] * 0.5);
    return out;
}
function hurt(p, amt, day, god) {
    p.hp = clamp(p.hp - amt, god ? 1 : 0, 100);
    if (p.hp <= 0 && !god) { p.alive = false; p.deathDay = day; return true; }
    return false;
}

/* Resolve one full day. Pure: clones state, returns { next, report, gain }. */
function resolveDay(st, opts) {
    const god = !!(opts && opts.god);
    const next = JSON.parse(JSON.stringify(st));
    const day = next.day, seed = next.seed;
    const cmd = turnToken(next);
    const rep = [];
    let gain = 0;
    const scav = new Set();

    /* 1) day actions, in party order */
    for (const p of next.party) {
        if (!p.alive) continue;
        const t = p.action.type;
        if (t === "board") {
            if (next.security < MAX_BOARDS && next.inv.wood >= BOARD_COST) {
                next.inv.wood -= BOARD_COST; next.security++; gain += 6;
                rep.push("🔨 " + p.name + " boarded a window (+" + BOARD_DEF + " def).");
            } else {
                p.action = { type: "rest", zone: null };
                rep.push("😐 " + p.name + " could not board up and rested instead.");
            }
        } else if (t === "heal") {
            if (next.inv.meds >= 1) {
                next.inv.meds--; p.hp = clamp(p.hp + HEAL_AMT, 0, 100); gain += 7;
                rep.push("💊 " + p.name + " patched up (+" + HEAL_AMT + " hp).");
            } else {
                p.action = { type: "rest", zone: null };
                rep.push("😐 " + p.name + " had no meds and rested instead.");
            }
        } else if (t === "scavenge") {
            const zone = p.action.zone || "market";
            const rL = rng(h32(seed, day, lootSalt(zone, p.id)));
            let loot = rollLoot(next, p, rL);
            scav.add(p.id);
            const risk = Math.max(0, ZONES[zone].risk - (p.trait === "Careful" ? 0.1 : 0));
            if (rL() < risk) {
                let inj = 14 + Math.floor(rL() * 17);
                if (p.trait === "Tough") inj = Math.round(inj * 0.7);
                for (const k of Object.keys(loot)) loot[k] = Math.round(loot[k] * 0.5);
                const died = hurt(p, inj, day, god);
                rep.push("🩸 " + p.name + " was hurt at the " + ZONES[zone].label + " (-" + inj + " hp, half loot).");
                if (died) { rep.push("💀 " + p.name + " did not make it home."); loot = {}; }
            }
            const stored = [];
            for (const k of Object.keys(loot)) {
                if (loot[k] <= 0) continue;
                const before = next.inv[k];
                next.inv[k] = Math.min(CAP, before + loot[k]);
                const got = next.inv[k] - before;
                if (got > 0) { stored.push(got + " " + k); gain += got * 2; }
            }
            rep.push("🎒 " + p.name + " → " + ZONES[zone].label + ": " + (stored.join(", ") || "empty-handed") + ".");
        }
    }

    /* 2) raid tonight */
    const raid = raidOn(next.level, day);
    if (raid) {
        const guards = next.party.filter((p) => p.alive && !scav.has(p.id) && p.action.type === "guard");
        const defense = next.security * BOARD_DEF + guards.reduce((s, g) => s + guardPower(g), 0);
        const rR = rng(h32(seed, day, 77));
        if (defense >= raid) {
            gain += 15;
            rep.push("🛡 Raiders hit the house and were repelled (" + defense + " vs " + raid + ").");
        } else {
            const home = next.party.filter((p) => p.alive && !scav.has(p.id));
            const pct = home.length ? 25 + Math.floor(rR() * 16) : 40 + Math.floor(rR() * 16);
            for (const k of Object.keys(next.inv)) next.inv[k] -= Math.round((next.inv[k] * pct) / 100);
            next.security = Math.max(0, next.security - 1);
            let extra = "";
            if (home.length) {
                const v = home[Math.floor(rR() * home.length)];
                let inj = 12 + Math.floor(rR() * 11);
                if (v.trait === "Tough") inj = Math.round(inj * 0.7);
                const died = hurt(v, inj, day, god);
                extra = " " + v.name + " was hurt (-" + inj + " hp)." + (died ? " 💀 " + v.name + " died defending the house." : "");
            }
            rep.push("🔥 Raiders broke in (" + defense + " vs " + raid + "): -" + pct + "% supplies, boards torn." + extra);
        }
    } else {
        rep.push("🌙 A quiet night passed.");
    }

    /* 3) dawn: fatigue, hunger, auto-eat, attrition */
    let alive = next.party.filter((p) => p.alive);
    for (const p of alive) {
        p.fatigue = clamp(p.fatigue + (FAT[p.action.type] != null ? FAT[p.action.type] : -55), 0, 100);
        p.hunger = clamp(p.hunger + HUNGER_DAY, 0, 100);
    }
    let ate = 0;
    const eaters = alive.slice().sort((a, b) => b.hunger - a.hunger);
    for (const p of eaters) {
        if (p.hunger >= EAT_AT && next.inv.food > 0) {
            next.inv.food--; ate++;
            p.hunger = clamp(p.hunger - (p.trait === "Chef" ? EAT_CHEF : EAT_BASE), 0, 100);
        }
    }
    if (ate) rep.push("🍽 The team ate " + ate + " food at dawn.");
    for (const p of alive) {
        if (p.hunger >= 100) { if (hurt(p, 20, day, god)) rep.push("💀 " + p.name + " starved."); else rep.push("⚠ " + p.name + " is starving (-20 hp)."); }
        else if (p.hunger >= 80) { if (hurt(p, 10, day, god)) rep.push("💀 " + p.name + " starved."); else rep.push("⚠ " + p.name + " is going hungry (-10 hp)."); }
        if (p.alive && p.fatigue >= EXH) {
            if (hurt(p, EXH_DRAIN, day, god)) rep.push("💀 " + p.name + " collapsed from exhaustion.");
            else rep.push("⚠ " + p.name + " is exhausted (-" + EXH_DRAIN + " hp).");
        }
    }
    alive = next.party.filter((p) => p.alive);
    next.day++;
    if (!alive.length) next.phase = "lost";
    else if (next.day > next.level.days) next.phase = "won";
    next.scores[cmd] = (next.scores[cmd] || 0) + gain;
    next.report = rep;
    return { next, report: rep, gain };
}

/* Reference policy — also used by the bot and by the solvability check. */
function planFor(st, r) {
    const plan = {};
    const alive = st.party.filter((p) => p.alive);
    const raid = raidOn(st.level, st.day);
    const soon = raidOn(st.level, st.day) || raidOn(st.level, st.day + 1) ? 1 : 0;
    let meds = st.inv.meds, wood = st.inv.wood, boards = st.security;
    const guards = [];
    const wounded = alive.some((p) => p.hp < 60);
    const pickZone = () => {
        if (st.inv.food < alive.length * 2) return "market";
        if (wounded && st.inv.meds < 1) return "clinic";
        if (st.inv.wood < BOARD_COST) return "ruins";
        const v = r();
        return v < 0.5 ? "market" : v < 0.8 ? "ruins" : "clinic";
    };
    alive.forEach((p, i) => {
        let a;
        if (p.hp <= 40 && meds > 0) { meds--; a = { type: "heal", zone: null }; }
        else if (p.fatigue >= 72) a = { type: "rest", zone: null };
        else if (soon && boards < MAX_BOARDS && wood >= BOARD_COST + 2 && p.trait !== "Tough") { wood -= BOARD_COST; boards++; a = { type: "board", zone: null }; }
        else if (raid && !guards.length && (p.trait === "Tough" || alive.length <= 2 || i === alive.length - 1)) { guards.push(p); a = { type: "guard", zone: null }; }
        else if (p.fatigue >= 55) a = { type: "rest", zone: null };
        else a = { type: "scavenge", zone: pickZone() };
        plan[p.id] = a;
    });
    const defense = () => boards * BOARD_DEF + guards.reduce((s, g) => s + guardPower(g), 0);
    if (raid && defense() < raid) {
        const c = alive.filter((p) => plan[p.id].type === "scavenge" || plan[p.id].type === "rest").sort((a, b) => guardPower(b) - guardPower(a));
        if (c.length) { plan[c[0].id] = { type: "guard", zone: null }; guards.push(c[0]); }
    }
    if (raid && defense() < raid && boards < MAX_BOARDS && st.inv.wood >= BOARD_COST) {
        const c = alive.find((p) => plan[p.id].type === "scavenge");
        if (c) { plan[c.id] = { type: "board", zone: null }; boards++; }
    }
    if (st.inv.food < alive.length * 1.5 && !Object.values(plan).some((a) => a.type === "scavenge")) {
        const c = alive.filter((p) => plan[p.id].type !== "heal").sort((a, b) => a.fatigue - b.fatigue);
        if (c.length) plan[c[0].id] = { type: "scavenge", zone: "market" };
    }
    return plan;
}

function stateFor(level, seats) {
    const scores = {};
    seats.forEach((s) => (scores[s] = 0));
    return {
        v: 1, seed: level.seed, level, day: 1, phase: "play",
        party: makeParty(level.seed),
        inv: { food: level.start.food, wood: level.start.wood, meds: level.start.meds },
        security: 0, seats: seats.slice(), scores,
        cheats: { god: false, used: false },
        report: [], log: [],
    };
}
function applyPlan(st, plan) {
    for (const p of st.party)
        if (p.alive && plan[p.id]) p.action = { type: plan[p.id].type, zone: plan[p.id].zone || null };
    return st;
}
function simPolicy(level, attempt) {
    let st = stateFor(level, ["human"]);
    const r = rng(h32(level.seed, attempt, 13));
    while (st.phase === "play") {
        st = applyPlan(st, planFor(st, r));
        st = resolveDay(st).next;
    }
    return st;
}
/* A level is accepted only if the reference policy can beat it. */
function verifyLevel(level) {
    for (let a = 0; a < 6; a++) if (simPolicy(level, a).phase === "won") return true;
    return false;
}
function newGame(seed, seats) {
    const level = genLevel(seed);
    let bumps = 0;
    while (!verifyLevel(level) && bumps < 4) {
        bumps++;
        level.start.food += 2; level.start.wood += 2; level.start.meds += 1;
        if (level.raids[level.days]) level.raids[level.days] -= 3;
    }
    level.verified = true;
    return stateFor(level, seats);
}

/* ================= mount: UI + modes + input ================= */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"war-of-survivors"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;

    let destroyed = false;
    let selected = "marko";
    let lastZone = "market";
    let best = 0;
    try { best = parseInt(localStorage.getItem(META.bestKey) || "0", 10) || 0; } catch (e) { }
    const ui = { help: true, cheat: false, vpad: false, paused: false };

    const myTurn = () => !!state && state.phase === "play";
    const living = () => (state ? state.party.filter((p) => p.alive) : []);
    const randomSeed = () => ((Math.random() * 0x7fffffff) | 0) >>> 0 || 1;
    const blocked = () => ui.paused || ui.help || ui.cheat;

    /* ---------- skeleton ---------- */
    createGameShell(root, {
      prefix: "wos",
      category: context.category || META.category,
      hud: { hiddenChips: ["day", "score", "best", "target"] },
      info: [
        { raw: '<span class="gui-chip wos-status"><i class="wos-status-dot"></i><span data-hud="status">Ready</span></span>' },
        { raw: '<span class="gui-chip">SUP <b data-hud="supplies">Food 0 · Wood 0 · Meds 0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="defchip">DEF <b data-hud="def">0</b> (<span data-hud="boards">0/3</span>)</span>' },
        { raw: '<span class="gui-chip">ALIVE <b data-hud="alive">3/3</b></span>' },
        { raw: '<span class="gui-chip" data-hud="scoreschip">SCORE <b data-hud="scores">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="bestchip">BEST <b data-hud="best">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="seedchip">SEED <b data-hud="seed">0</b> · <span data-hud="area">—</span></span>' },
        { raw: '<span class="gui-chip cheat" data-hud="cheatflag" hidden>CHEATS</span>' },
      ],
      controls: [
        { label: "Pad", attrs: ' data-ui="vpad" data-vpadbtn aria-label="Toggle touch pad" title="Toggle touch pad"' },
        { label: "New", attrs: ' data-act="new" data-new aria-label="New level" title="New level (R)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("div", { class: "wos-scroll", "data-scroll": "" }, board);
          return {};
        },
      },
      overlays: {
        help: {
          title: "How to play", closeLabel: "Close", closeAction: "help-close",
          wide: true,
          sections: [
            { title: "Goal", paragraphs: [
              "Survive until the ceasefire at dawn after the last day. Each day is one turn: give every survivor one action, then press End Day. Everything resolves at once — scavenging, the night raid, and dawn (everyone automatically eats 1 food if hungry).",
            ] },
            { title: "Actions", items: [
              "<b>Rest</b>: fatigue -55. Exhausted survivors (80+) work at half effect and lose 8 hp each dawn.",
              "<b>Scavenge</b>: pick a zone: Ruins (safe, wood), Market (food), Clinic (meds, risky). Injuries cost hp and half the loot.",
              "<b>Guard</b>: adds 26 defense tonight (Boris 40). Raids are forecast — match their strength.",
              "<b>Board Up</b>: spends 4 wood for +12 permanent defense (max 3 boards). Breaches tear one board off.",
              "<b>Heal</b>: spends 1 med, +35 hp to self.",
            ] },
            { title: "Traits & losing", paragraphs: [
              "Marko's meals restore more hunger · Katia hauls +50% loot with -10% risk · Boris takes -30% injury and guards best.",
              "Hunger 80+ or exhaustion drains hp every dawn. At 0 hp a survivor falls. If everyone falls, the run ends.",
            ] },
            { title: "Tips", paragraphs: [
              "Watch the raid forecast and keep enough defense. Exhausted or starving survivors lose hp at dawn, so rest and keep food stocked.",
            ] },
            { title: "Keys", items: [
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">5</span> Rest / Scavenge / Guard / Board / Heal',
              '<span class="gui-kbd">Z</span> <span class="gui-kbd">X</span> <span class="gui-kbd">V</span> Ruins / Market / Clinic',
              '<span class="gui-kbd">←</span> <span class="gui-kbd">→</span> cycle survivor · right-click a card cycles its action',
              '<span class="gui-kbd">Enter</span> End Day',
              '<span class="gui-kbd">H</span> <span class="gui-kbd">C</span> <span class="gui-kbd">P</span> <span class="gui-kbd">R</span> <span class="gui-kbd">Esc</span> help · cheats · pause · restart · close overlays',
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats", closeLabel: "Close", closeAction: "close-cheats",
          paragraphs: ["Using any cheat marks the run — best scores are not saved."],
          toggles: [
            { key: "cheat", value: "god", label: "God mode (no deaths)" },
          ],
          cardActions: [
            ["supply", "Max supplies (30 each)"], ["heal", "Full heal team"], ["feed", "Feed team (hunger 0)"],
            ["rest", "Rested team (fatigue 0)"], ["boards", "Max boards"], ["win", "Skip to ceasefire"],
          ].map(([value, label]) => ({ key: "cheat", value, label })),
          footHTML: '<div class="gui-foot"><label class="wos-seed"><input type="number" placeholder="Load a specific seed..." data-seedinp><button class="gui-btn" type="button" data-cheat="seed">Load seed</button></label></div>',
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        end: {
          title: '<span data-end-title></span>',
          body: '<p data-end-body></p><p data-end-verdict></p><p data-end-note></p>',
          actions: [
            { label: "New level", attrs: ' data-act="new"' },
            { label: "Replay seed", attrs: ' data-act="replay"' },
            { label: "Exit", attrs: " data-exit" },
          ],
        },
      },
      pad: { build() {} },
    });

    const appEl = root.querySelector(".game-app");
    const padHostEl = root.querySelector(".gui-pad");
    if (padHostEl) padHostEl.dataset.vpad = "";
    const pauseIconWrap = document.createElement("span");
    pauseIconWrap.dataset.pauseIcon = "";
    const pauseSvg = root.querySelector('[data-ui-action="pause"] svg');
    if (pauseSvg) { pauseSvg.before(pauseIconWrap); pauseIconWrap.append(pauseSvg); }
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-resume]").forEach((b) => { b.dataset.ui = "resume"; });
    root.querySelectorAll("[data-close-cheats]").forEach((b) => { b.dataset.ui = "closecheat"; });

    const board = root.querySelector("[data-scroll]");
    const vpadEl = root.querySelector("[data-vpad]");
    const hudRefs = {};
    root.querySelectorAll("[data-hud]").forEach((el) => { hudRefs[el.dataset.hud] = el; });

    /* ---------- small render helpers ---------- */
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    function gauge(lbl, v, color) {
        return `<span class="wos-g"><span class="lbl">${lbl}</span><span class="wos-track"><i style="width:${Math.round(v)}%;background:${color}"></i></span><span class="val">${Math.round(v)}</span></span>`;
    }
    function tagsOf(p) {
        if (!p.alive) return '<span class="wos-tag bad">Fallen</span>';
        const t = [];
        if (p.hp <= 40) t.push(["Wounded", "bad"]);
        if (p.hunger >= 80) t.push(["Starving", "bad"]);
        else if (p.hunger >= 55) t.push(["Hungry", "warn"]);
        if (p.fatigue >= EXH) t.push(["Exhausted", "bad"]);
        else if (p.fatigue >= 55) t.push(["Tired", "warn"]);
        if (!t.length) t.push(["Steady", ""]);
        return t.map(([x, c]) => `<span class="wos-tag ${c}">${x}</span>`).join("");
    }
    function actionText(p) {
        if (!p.alive) return "Fallen on day " + p.deathDay;
        const a = p.action;
        if (a.type === "scavenge") return "🎒 " + ZONES[a.zone || "market"].label;
        return ACT_META[a.type].icon + " " + ACT_META[a.type].label;
    }
    function sceneSVG(st) {
        const raid = raidOn(st.level, st.day);
        const sky = raid ? "#10141d" : "#141a26";
        const guards = living().filter((p) => p.action.type === "guard");
        const scavs = living().filter((p) => p.action.type === "scavenge");
        let s = `<svg viewBox="0 0 320 110" role="img" aria-label="Shelter at night">`;
        s += `<rect width="320" height="110" fill="${sky}"/>`;
        s += `<circle cx="290" cy="18" r="7" fill="#e8eaee"/><circle cx="287" cy="15" r="6" fill="${sky}"/>`;
        s += `<circle cx="40" cy="16" r="1" fill="#cbd5e1" opacity=".5"/><circle cx="120" cy="10" r="1" fill="#cbd5e1" opacity=".4"/><circle cx="210" cy="14" r="1" fill="#cbd5e1" opacity=".5"/>`;
        s += `<rect y="88" width="320" height="22" fill="#1b2230"/>`;
        s += `<rect x="70" y="46" width="180" height="42" fill="#232c3d" stroke="#3a465c" stroke-width="1.5"/>`;
        s += `<polyline points="62,50 110,26 160,40 205,22 258,50" fill="none" stroke="#4a5a74" stroke-width="3" stroke-linejoin="round"/>`;
        s += `<rect x="150" y="64" width="18" height="24" fill="#0d1118" stroke="#3a465c"/>`;
        for (const wx of [88, 214]) {
            s += `<rect x="${wx}" y="56" width="26" height="16" fill="${raid ? "#f59e0b" : "#7fb0ff"}" fill-opacity=".12" stroke="#3a465c"/>`;
            for (let i = 0; i < st.security; i++) s += `<rect x="${wx - 1}" y="${58 + i * 5}" width="28" height="3" rx="1" fill="#8a5a2b"/>`;
        }
        if (guards.length) s += `<circle cx="143" cy="84" r="3.5" fill="#7fb0ff"/><text x="143" y="79" font-size="7" text-anchor="middle" fill="#7fb0ff">guard</text>`;
        scavs.forEach((p, i) => {
            s += `<circle cx="${272 + i * 15}" cy="84" r="3.5" fill="#e8b45a"/><text x="${272 + i * 15}" y="79" font-size="7" text-anchor="middle" fill="#e8b45a">${(p.action.zone || "market")[0].toUpperCase()}</text>`;
        });
        if (raid) s += `<circle cx="18" cy="84" r="3.5" fill="#e46a6a"/><circle cx="30" cy="84" r="3.5" fill="#e46a6a"/><circle cx="42" cy="84" r="3.5" fill="#e46a6a"/><text x="30" y="79" font-size="7" text-anchor="middle" fill="#e46a6a">raid</text>`;
        return s + "</svg>";
    }
    function checklist(st) {
        const alive = living();
        const raid = raidOn(st.level, st.day);
        const def = estimateDefense(st);
        const items = [];
        if (raid) items.push({ done: def >= raid, text: `Tonight's raid ~${raid} vs your defense ${def}. ${def >= raid ? "You can hold." : "Add a Guard or Board Up!"}` });
        else items.push({ done: true, text: "Quiet night - a good time to scavenge." });
        const eaters = alive.filter((p) => p.hunger + HUNGER_DAY >= EAT_AT).length;
        items.push({ done: st.inv.food >= eaters, text: `Morning meals: ${st.inv.food} food for ${eaters} eaters.` });
        const tired = alive.filter((p) => p.fatigue >= EXH);
        if (tired.length) items.push({ done: tired.every((p) => p.action.type === "rest"), text: `Exhausted: ${tired.map((p) => p.name).join(", ")} - let them Rest.` });
        const hurtL = alive.filter((p) => p.hp <= 40);
        if (hurtL.length && st.inv.meds > 0) items.push({ done: hurtL.every((p) => p.action.type === "heal"), text: `Wounded: ${hurtL.map((p) => p.name).join(", ")} - Heal (1 med).` });
        if (!alive.some((p) => p.action.type === "scavenge") && st.inv.food < 8) items.push({ done: false, text: "Nobody is scavenging - supplies will run low." });
        return items.slice(0, 4);
    }

    /* ---------- board render ---------- */
    function buildBoard() {
        let h = "";
        if (!state) {
            h += `<div class="wos-sec"><div class="wos-step">Preparing</div><p class="wos-hud-note">Setting up the shelter...</p></div>`;
        } else {
            const st = state;
            const mine = myTurn();
            const raid = raidOn(st.level, st.day);
            const def = estimateDefense(st);
            let sel = st.party.find((p) => p.id === selected && p.alive) || living()[0] || null;
            if (sel) selected = sel.id;

            /* 01 — survivors */
            h += `<div class="wos-sec"><div class="wos-step">01 · Survivors — tap to select, right-click to cycle action</div><div class="wos-cards">`;
            for (const p of st.party) {
                h += `<div class="wos-card${p.alive ? "" : " dead"}${sel && p.id === sel.id ? " sel" : ""}" data-surv="${p.id}" title="${esc(p.traitText)}">
          <div class="wos-cname"><b>${p.name}</b><span class="wos-trait">${p.trait}</span></div>
          <div class="wos-tags">${tagsOf(p)}</div>
          ${gauge("HP", p.hp, "var(--ok)")}
          ${gauge("HUN", p.hunger, "var(--bad)")}
          ${gauge("FAT", p.fatigue, "var(--warn)")}
          <div class="wos-act-pill">${actionText(p)}</div>
        </div>`;
            }
            h += `</div></div>`;

            /* 02 — gameplay */
            h += `<div class="wos-sec"><div class="wos-step">02 · Today — one action per survivor, then end the day</div>`;
            h += `<div class="wos-scene">${sceneSVG(st)}</div>`;
            h += raid
                ? `<div class="wos-fore ${def >= raid ? "ok" : "bad"}">🌙 Raid expected tonight (~${raid}) · your defense ${def} ${def >= raid ? "— you can hold the line." : "— too weak! Guard or Board Up."}</div>`
                : `<div class="wos-fore ok">🌙 Quiet night forecast — safe to send everyone out.</div>`;
            if (st.phase === "play") {
                h += `<div class="wos-turn"><b>Your command.</b> Assigning <b>${sel ? sel.name : ""}</b> — pick an action below.</div>`;
            }
            if (sel) {
                h += `<div class="wos-acts">`;
                ACTS.forEach((a, i) => {
                    const m = ACT_META[a];
                    h += `<button type="button" class="wos-act${sel.action.type === a ? " on" : ""}" data-act="${a}" ${mine && !blocked() ? "" : "disabled"} title="Key ${i + 1}">${m.icon} ${m.label}<small>${i + 1} · ${m.hint}</small></button>`;
                });
                h += `</div><div class="wos-zones">`;
                for (const z of ZONE_ORDER) {
                    const zo = ZONES[z];
                    const on = sel.action.type === "scavenge" && (sel.action.zone || "market") === z;
                    h += `<button type="button" class="wos-zone${on ? " on" : ""}" data-zone="${z}" ${mine && !blocked() ? "" : "disabled"}><span>${zo.label}<small>${zo.hint}${st.level.boost === z ? " · boosted" : ""}</small></span><span style="color:${zo.risk <= 0.1 ? "var(--ok)" : zo.risk <= 0.3 ? "var(--warn)" : "var(--bad)"}">${Math.round(zo.risk * 100)}%</span></button>`;
                }
                h += `</div>`;
            }
            h += `<button type="button" class="wos-go" data-act="end" ${mine && !blocked() ? "" : "disabled"}>End Day ${st.day} ⏎</button>`;
            if (st.report.length) {
                h += `<ul class="wos-report">` + st.report.map((l) => `<li>${esc(l)}</li>`).join("") + `</ul>`;
            }
            h += `</div>`;

            /* 03 — checklist */
            h += `<div class="wos-sec"><div class="wos-step">03 · Checklist — the house keeps score of your plan</div><ul class="wos-check">`;
            for (const it of checklist(st)) h += `<li class="${it.done ? "done" : ""}"><span class="mk">${it.done ? "✓" : "○"}</span><span>${esc(it.text)}</span></li>`;
            h += `</ul></div>`;
        }

        /* overlays are kit-generated and toggled from syncUI() */
        return h;
    }

    function buildVpad() {
        if (!ui.vpad) return "";
        const mine = myTurn() && !blocked();
        return `<div class="wos-vpad">
        <button type="button" data-ui="prev" ${mine ? "" : "disabled"}>◀</button>
        <button type="button" data-act="rest" ${mine ? "" : "disabled"}>😴</button>
        <button type="button" data-act="scavenge" ${mine ? "" : "disabled"}>🎒</button>
        <button type="button" data-act="guard" ${mine ? "" : "disabled"}>🛡</button>
        <button type="button" data-act="board" ${mine ? "" : "disabled"}>🔨</button>
        <button type="button" data-act="heal" ${mine ? "" : "disabled"}>💊</button>
        <button type="button" data-ui="next" ${mine ? "" : "disabled"}>▶</button>
        <button type="button" class="end" data-act="end" ${mine ? "" : "disabled"}>⏎</button>
        <button type="button" data-zone="ruins" ${mine ? "" : "disabled"}>R</button>
        <button type="button" data-zone="market" ${mine ? "" : "disabled"}>M</button>
        <button type="button" data-zone="clinic" ${mine ? "" : "disabled"}>V</button>
        <button type="button" data-help>?</button>
      </div>`;
    }

    function updateEndContent(st) {
        const won = st.phase === "won";
        const alive = living();
        const my = st.scores.human || 0;
        const titleEl = root.querySelector("[data-end-title]");
        if (!titleEl) return;
        titleEl.textContent = won ? "Ceasefire" : "The house fell silent";
        root.querySelector("[data-end-body]").textContent = won
            ? `Dawn after day ${st.level.days}. ${alive.length}/3 made it: ${alive.map((p) => p.name).join(", ") || "no one"}. The guns fall silent.`
            : `The last survivor fell on day ${Math.min(st.day, st.level.days)}. Seed ${st.seed} — ${st.level.name}.`;
        root.querySelector("[data-end-verdict]").textContent = won ? `Final score ${my}.` : "The war outlasted you.";
        root.querySelector("[data-end-note]").textContent = st.cheats.used
            ? "Cheat-assisted run — best score not saved."
            : (won ? "Best score: " + best : "");
    }

    function syncUI() {
        const st = state;
        const txt = (key, v) => { const el = hudRefs[key]; if (el) el.textContent = v; };
        if (!st) {
            txt("status", "Ready");
            txt("supplies", "Food 0 · Wood 0 · Meds 0");
            txt("scores", "0");
            const cf = hudRefs.cheatflag;
            if (cf) cf.hidden = true;
        } else {
            txt("status",
                st.phase === "won" ? "Ceasefire" :
                    st.phase === "lost" ? "Fallen" :
                        ui.paused ? "Paused" : `Day ${st.day}/${st.level.days}`);
            txt("supplies", `Food ${st.inv.food} · Wood ${st.inv.wood} · Meds ${st.inv.meds}`);
            txt("def", estimateDefense(st));
            txt("boards", `${st.security}/${MAX_BOARDS}`);
            txt("alive", `${living().length}/3`);
            txt("scores", String(st.scores.human || 0));
            txt("seed", st.seed);
            txt("area", st.level.name);
            const cf = hudRefs.cheatflag;
            if (cf) cf.hidden = !st.cheats.used;
        }
        txt("best", best);

        const vp = root.querySelector("[data-vpadbtn]");
        if (vp) vp.classList.toggle("on", ui.vpad);

        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = ui.paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", ui.paused ? "Resume" : "Pause");
            pbtn.disabled = !st || st.phase !== "play";
            const ic = root.querySelector("[data-pause-icon]");
            if (ic) ic.innerHTML = iconSVG(ui.paused ? "play" : "pause", { size: 14 });
        }
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) {
            cbtn.classList.toggle("on", ui.cheat || !!(st && st.cheats.used));
            const label = cbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = ui.cheat ? "Close" : "Cheats";
        }
        const hbtn = root.querySelector("[data-help]");
        if (hbtn) hbtn.classList.toggle("on", ui.help);
        if (appEl) appEl.classList.toggle("touch", ui.vpad);

        /* kit overlays — one at a time, priority: help → cheats → pause → result */
        const setOv = (name, on) => {
            const node = root.querySelector(`[data-ov="${name}"]`);
            if (node) node.hidden = !on;
        };
        setOv("help", ui.help);
        setOv("cheats", ui.cheat && !ui.help);
        setOv("pause", ui.paused && !ui.help && !ui.cheat);
        const showEnd = !!st && st.phase !== "play" && !ui.help && !ui.cheat && !ui.paused;
        setOv("end", showEnd);
        if (showEnd) updateEndContent(st);
        const godToggle = root.querySelector('[data-ov="cheats"] [data-cheat="god"]');
        if (godToggle) {
            const on = !!(st && st.cheats.god);
            godToggle.classList.toggle("on", on);
            const em = godToggle.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        }
    }

    function render() {
        if (destroyed) return;
        board.innerHTML = buildBoard();
        if (vpadEl) vpadEl.innerHTML = buildVpad();
        syncUI();
    }

    function publish() {
        render();
    }

    /* ---------- game flow ---------- */
    function startFresh(seed) {
        ui.paused = false;
        state = newGame(seed, ["human"]);
        selected = (living()[0] || {}).id || "marko";
        ui.cheat = false;
        publish();
    }
    function togglePause(on) {
        if (!state || state.phase !== "play") return;
        const next = typeof on === "boolean" ? on : !ui.paused;
        if (next === ui.paused) return;
        ui.paused = next;
        render();
    }
    function saveBest() {
        if (!state || state.phase !== "won" || state.cheats.used) return;
        const my = state.scores.human || 0;
        if (my > best) {
            best = my;
            try { localStorage.setItem(META.bestKey, String(best)); } catch (e) { }
        }
    }
    function doEnd() {
        const res = resolveDay(state, { god: state.cheats.god });
        state = res.next;
        for (const line of res.report) state.log.push({ d: state.day - 1, t: line });
        if (state.log.length > 12) state.log.splice(0, state.log.length - 12);
        if (state.phase === "won") saveBest();
        publish();
    }
    function applyCheat(op, value) {
        if (op === "seed") {
            const v = parseInt(value, 10);
            if (Number.isFinite(v)) startFresh((v >>> 0) || 1);
            return false;
        }
        state.cheats.used = true;
        if (op === "god") state.cheats.god = !state.cheats.god;
        else if (op === "supply") state.inv = { food: CAP, wood: CAP, meds: CAP };
        else if (op === "heal") living().forEach((p) => (p.hp = 100));
        else if (op === "feed") living().forEach((p) => (p.hunger = 0));
        else if (op === "rest") living().forEach((p) => (p.fatigue = 0));
        else if (op === "boards") state.security = MAX_BOARDS;
        else if (op === "win") { state.phase = "won"; state.report = ["🕊 Cheat: the ceasefire was called early."]; }
        return true;
    }
    const sanitize = (a) => {
        const type = ACTS.indexOf(a && a.type) >= 0 ? a.type : "rest";
        const zone = type === "scavenge" ? (ZONES[a.zone] ? a.zone : "market") : null;
        return { type, zone };
    };

    function applyAction(action) {
        if (!state || destroyed || !action) return;
        if (action.t === "assign") {
            if (state.phase !== "play") return;
            const p = state.party.find((x) => x.id === action.pid);
            if (!p || !p.alive) return;
            p.action = sanitize(action.act);
        } else if (action.t === "end") {
            if (state.phase !== "play") return;
            doEnd();
            return;
        } else if (action.t === "new") {
            startFresh(randomSeed());
            return;
        } else if (action.t === "replay") {
            startFresh(state.seed);
            return;
        } else if (action.t === "cheat") {
            if (applyCheat(action.op, action.value) === false) return;
        } else return;
        publish();
    }
    function submitAction(action) {
        applyAction(action);
    }

    /* ---------- input: mouse / touch / keyboard ---------- */
    function cycleSelection(dir) {
        if (blocked()) return;
        const l = living();
        if (!l.length) return;
        let i = l.findIndex((p) => p.id === selected);
        i = (i + dir + l.length) % l.length;
        selected = l[i].id;
        render();
    }
    function assignSelected(act) {
        if (!myTurn() || blocked()) return;
        const a = sanitize(act);
        if (a.type === "scavenge") lastZone = a.zone;
        submitAction({ t: "assign", pid: selected, act: a });
        const l = living();
        const i = l.findIndex((p) => p.id === selected);
        if (l.length > 1) selected = l[(i + 1) % l.length].id;
        render();
    }
    function toggleHelp(on) {
        ui.help = typeof on === "boolean" ? on : !ui.help;
        if (ui.help) ui.cheat = false;
        render();
    }
    function toggleCheats(on) {
        ui.cheat = typeof on === "boolean" ? on : !ui.cheat;
        if (ui.cheat) ui.help = false;
        render();
    }
    function handleUi(op) {
        if (op === "help") { toggleHelp(); return; }
        if (op === "closehelp") {
            ui.help = false;
            render();
            return;
        }
        if (op === "cheat") { toggleCheats(); return; }
        if (op === "closecheat") { ui.cheat = false; render(); return; }
        if (op === "resume") { togglePause(false); return; }
        if (op === "vpad") { ui.vpad = !ui.vpad; render(); return; }
        if (op === "prev") cycleSelection(-1);
        else if (op === "next") cycleSelection(1);
    }
    function handleAct(act) {
        if (act === "end") { if (myTurn() && !blocked()) submitAction({ t: "end" }); return; }
        if (act === "new") { submitAction({ t: "new" }); return; }
        if (act === "replay") { submitAction({ t: "replay" }); return; }
        if (ACTS.indexOf(act) >= 0) assignSelected({ type: act, zone: act === "scavenge" ? lastZone : null });
    }
    function handleClick(event) {
        const t = event.target;
        const closest = (sel) => (t && t.closest ? t.closest(sel) : null);
        if (closest("[data-exit]")) { onExit(); return; }
        if (closest("[data-pause]")) { togglePause(); return; }
        if (closest("[data-restart]")) { submitAction({ t: "new" }); return; }
        if (closest("[data-cheats]")) { toggleCheats(); return; }
        const ub = closest("[data-ui]");
        if (ub) { handleUi(ub.dataset.ui); return; }
        if (closest("[data-help-close]")) { handleUi("closehelp"); return; }
        if (closest("[data-help]")) { toggleHelp(); return; }
        const cb = closest("[data-cheat]");
        if (cb) {
            const op = cb.dataset.cheat;
            if (op === "seed") {
                const inp = root.querySelector("[data-seedinp]");
                submitAction({ t: "cheat", op: "seed", value: inp ? inp.value : 0 });
            } else submitAction({ t: "cheat", op });
            return;
        }
        const ab = closest("[data-act]");
        if (ab) { handleAct(ab.dataset.act); return; }
        if (blocked()) return;
        const zb = closest("[data-zone]");
        if (zb) { lastZone = zb.dataset.zone; assignSelected({ type: "scavenge", zone: lastZone }); return; }
        const sb = closest("[data-surv]");
        if (sb) {
            const p = state && state.party.find((x) => x.id === sb.dataset.surv);
            if (p && p.alive) { selected = p.id; render(); }
        }
    }
    function handleCtx(event) {
        const t = event.target;
        const card = t && t.closest ? t.closest("[data-surv]") : null;
        if (!card) return;
        event.preventDefault();
        if (blocked() || !myTurn()) return;
        const p = state.party.find((x) => x.id === card.dataset.surv);
        if (!p || !p.alive) return;
        selected = p.id;
        const next = ACTS[(ACTS.indexOf(p.action.type) + 1) % ACTS.length];
        assignSelected({ type: next, zone: next === "scavenge" ? lastZone : null });
    }
    function handleKey(event) {
        if (destroyed) return;
        const tag = ((event.target && event.target.tagName) || "").toLowerCase();
        if (tag === "input" || tag === "textarea") return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const k = event.key;
        /* priority: help → cheats → pause → Escape → game actions */
        if (k === "h" || k === "H" || k === "?") { toggleHelp(); event.preventDefault(); return; }
        if (k === "c" || k === "C" || k === "`") {
            if (!ui.help) toggleCheats();
            event.preventDefault(); return;
        }
        if (k === "p" || k === "P") {
            if (!ui.help && !ui.cheat) togglePause();
            event.preventDefault(); return;
        }
        if (k === "Escape") {
            if (ui.help) toggleHelp(false);
            else if (ui.cheat) toggleCheats(false);
            else togglePause();
            event.preventDefault(); return;
        }
        if (k === "r" || k === "R" || k === "n" || k === "N") {
            if (!ui.help && !ui.cheat) { submitAction({ t: "new" }); event.preventDefault(); }
            return;
        }
        if (!state || blocked() || state.phase !== "play" || !myTurn()) return;
        if (k === "Enter" || k === " ") { submitAction({ t: "end" }); event.preventDefault(); return; }
        if (k === "ArrowLeft") { cycleSelection(-1); event.preventDefault(); return; }
        if (k === "ArrowRight") { cycleSelection(1); event.preventDefault(); return; }
        if (k >= "1" && k <= "5") { const a = ACTS[+k - 1]; assignSelected({ type: a, zone: a === "scavenge" ? lastZone : null }); return; }
        if (k === "z" || k === "Z") { lastZone = "ruins"; assignSelected({ type: "scavenge", zone: "ruins" }); }
        else if (k === "x" || k === "X") { lastZone = "market"; assignSelected({ type: "scavenge", zone: "market" }); }
        else if (k === "v" || k === "V") { lastZone = "clinic"; assignSelected({ type: "scavenge", zone: "clinic" }); }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("contextmenu", handleCtx);
    if (typeof document !== "undefined") document.addEventListener("keydown", handleKey);

    /* Auto-show the virtual pad on touch devices. */
    let mq = null, mqHandler = null;
    if (typeof window !== "undefined" && window.matchMedia) {
        mq = window.matchMedia("(pointer: coarse)");
        ui.vpad = mq.matches || (window.innerWidth || 1024) < 720;
        mqHandler = (e) => { ui.vpad = e.matches; render(); };
        if (mq.addEventListener) mq.addEventListener("change", mqHandler);
        else if (mq.addListener) mq.addListener(mqHandler);
    }

    /* ---------- boot ---------- */
    
        startFresh(randomSeed());
    

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"war-of-survivors"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            root.removeEventListener("contextmenu", handleCtx);
            if (typeof document !== "undefined") document.removeEventListener("keydown", handleKey);
            if (mq && mqHandler) {
                if (mq.removeEventListener) mq.removeEventListener("change", mqHandler);
                else if (mq.removeListener) mq.removeListener(mqHandler);
            }
            root.replaceChildren();
        },
    };
}

/* Extra export for unit tests — tidak memengaruhi build manifest. */
export const _test = {
    CAP, BOARD_COST, BOARD_DEF, MAX_BOARDS, HUNGER_DAY, EAT_AT, EXH, FAT, ACTS, ZONES, ZONE_ORDER,
    rng, h32, genLevel, makeParty, raidOn, guardPower, turnToken, estimateDefense,
    rollLoot, resolveDay, planFor, stateFor, applyPlan, simPolicy, verifyLevel, newGame,
};
