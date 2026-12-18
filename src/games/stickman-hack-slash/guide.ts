/*
 * Bestiary for Stickman Hack Slash: pixel portraits of every enemy and boss
 * with the skills their AI actually uses. It only reports what logic.ts
 * defines, no invented numbers.
 */
import { h } from "../../app/dom";
import { MIX, VGA, hex } from "../../engine/pixel";
import { BOSS_SPEC } from "./logic";

const SVG_NS = "http://www.w3.org/2000/svg";
const GRID = 20;

type Palette = Record<string, number>;

interface Skill {
  name: string;
  desc: string;
  tag?: string;
}

interface GuideEntry {
  name: string;
  title?: string;
  intro: string;
  rows: string[][];
  palette: Palette;
  skills: Skill[];
}

/* ------------------------------- sprite grid ------------------------------ */

function blank(): string[][] {
  return Array.from({ length: GRID }, () => Array.from({ length: GRID }, () => "."));
}

function put(g: string[][], x: number, y: number, ch: string): void {
  if (x < 0 || y < 0 || x >= GRID || y >= GRID) return;
  const row = g[y];
  if (row) row[x] = ch;
}

function line(g: string[][], x1: number, y1: number, x2: number, y2: number, ch: string): void {
  let x = x1;
  let y = y1;
  const dx = Math.abs(x2 - x1);
  const sx = x1 < x2 ? 1 : -1;
  const dy = -Math.abs(y2 - y1);
  const sy = y1 < y2 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    put(g, x, y, ch);
    if (x === x2 && y === y2) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function ellipse(g: string[][], cx: number, cy: number, rx: number, ry: number, ch: string): void {
  for (let y = -ry; y <= ry; y += 1) {
    for (let x = -rx; x <= rx; x += 1) {
      if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) put(g, cx + x, cy + y, ch);
    }
  }
}

interface StickOptions {
  headR: number;
  cy: number;
  horns?: boolean;
  cloak?: boolean;
  blade?: boolean;
  crown?: boolean;
}

/** One masked stickman skeleton, the same silhouette language as the scene. */
function stickRows(opts: StickOptions): string[][] {
  const g = blank();
  const cx = 10;
  const hip = 14;
  const feet = 18;
  const neck = opts.cy + opts.headR + 1;
  const shoulder = neck + 1;

  if (opts.cloak) {
    for (let row = 0; row < 7; row += 1) {
      const y = shoulder + row;
      if (y > feet - 2) break;
      const half = 3 + row;
      for (let x = cx - half; x <= cx + half; x += 1) put(g, x, y, "c");
    }
  }

  ellipse(g, cx, opts.cy, opts.headR + 1, opts.headR + 1, "o");
  ellipse(g, cx, opts.cy, opts.headR, opts.headR, "m");
  put(g, cx - 1, opts.cy, "o");
  put(g, cx + 1, opts.cy, "o");
  if (opts.horns) {
    line(g, cx - opts.headR + 1, opts.cy - 1, cx - opts.headR - 2, opts.cy - 4, "m");
    line(g, cx + opts.headR - 1, opts.cy - 1, cx + opts.headR + 2, opts.cy - 4, "m");
  }
  if (opts.crown) {
    put(g, cx - 2, opts.cy - opts.headR - 2, "y");
    put(g, cx, opts.cy - opts.headR - 3, "y");
    put(g, cx + 2, opts.cy - opts.headR - 2, "y");
  }

  line(g, cx, neck, cx, hip, "b");
  line(g, cx, shoulder, cx - 3, shoulder + 2, "b");
  line(g, cx, shoulder, cx + 3, shoulder + 2, "b");
  line(g, cx, hip, cx - 2, feet, "b");
  line(g, cx, hip, cx + 2, feet, "b");
  if (opts.blade) line(g, cx + 3, shoulder + 2, cx + 6, shoulder - 1, "w");
  return g;
}

/** Character-grid bitmap as a crisp SVG portrait. */
function portrait(rows: string[][], palette: Palette): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${GRID} ${GRID}`);
  svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x] ?? ".";
      const color = palette[ch];
      if (color === undefined) {
        x += 1;
        continue;
      }
      let run = 1;
      while (row[x + run] === ch) run += 1;
      const rect = document.createElementNS(SVG_NS, "rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(run));
      rect.setAttribute("height", "1");
      rect.setAttribute("fill", hex(color));
      svg.append(rect);
      x += run;
    }
  });
  return svg;
}

/* ---------------------------------- data ---------------------------------- */

const INK = VGA.black;

const ENEMIES: readonly GuideEntry[] = [
  {
    name: "Grunt",
    intro: "Stickman merah kecil. Cepat mendekat dan memukul ringan.",
    rows: stickRows({ headR: 2, cy: 8 }),
    palette: { m: VGA.red, b: VGA.red, o: INK, w: VGA.white, y: VGA.yellow },
    skills: [{ name: "Kejar & tebas", desc: "Mendekat lalu memukul saat jarak dekat. Damage ringan." }],
  },
  {
    name: "Brute",
    intro: "Stickman ungu besar. HP lebih tebal dan pukulan lebih berat.",
    rows: stickRows({ headR: 3, cy: 7, horns: true }),
    palette: { m: VGA.purple, b: VGA.purple, o: INK, w: VGA.white, y: VGA.yellow },
    skills: [{ name: "Pukulan berat", desc: "Serangan jarak dekat dengan damage besar. Jangan ditahan tanpa dash." }],
  },
];

function bossEntry(
  type: keyof typeof BOSS_SPEC,
  palette: Palette,
  skills: Skill[],
): GuideEntry {
  const spec = BOSS_SPEC[type];
  return {
    name: spec.name,
    title: spec.title,
    intro: `Boss arena. Punya fase 2 di HP 50% dan fase 3 di HP 25%.`,
    rows: stickRows({ headR: 3, cy: 6, horns: true, cloak: true, blade: true }),
    palette: { c: MIX.deepPurple, o: INK, w: VGA.white, y: VGA.yellow, ...palette },
    skills,
  };
}

const COMMON_BOSS_SKILLS: readonly Skill[] = [
  { name: "Spin", desc: "Berputar dan menyerang area sekitar. Menjauh atau dash menembusnya.", tag: "Fase 3" },
  { name: "Rain", desc: "Menjatuhkan proyektil dari langit arena.", tag: "Fase 3" },
];

const BOSSES: readonly GuideEntry[] = [
  bossEntry(
    "gruntKing",
    { m: VGA.red, b: VGA.red },
    [
      { name: "Dash Slash", desc: "Meluncur cepat ke arah pemain. Lompati atau dash menembusnya." },
      { name: "Leap", desc: "Melompat ke posisi pemain." },
      { name: "Summon Minion", desc: "Memanggil grunt atau brute, dibatasi jumlah level." },
      ...COMMON_BOSS_SKILLS,
    ],
  ),
  bossEntry(
    "bruteWarden",
    { m: VGA.purple, b: VGA.purple },
    [
      { name: "Slam Leap", desc: "Lompat lalu menghantam tanah; shockwave menyusur ke kiri dan kanan." },
      { name: "Dash Slash", desc: "Meluncur cepat ke arah pemain." },
      { name: "Summon Minion", desc: "Memanggil grunt atau brute, dibatasi jumlah level." },
      ...COMMON_BOSS_SKILLS,
    ],
  ),
  bossEntry(
    "shadowKnight",
    { m: VGA.magenta, b: VGA.magenta },
    [
      { name: "Volley", desc: "Melempar 2 proyektil melengkung, 3 saat fase 2 ke atas." },
      { name: "Blink", desc: "Berpindah mendekat lalu langsung menebas." },
      { name: "Rain", desc: "Hujan proyektil dari langit, tersedia mulai fase 2." },
      { name: "Summon Minion", desc: "Memanggil grunt atau brute, dibatasi jumlah level." },
      { name: "Spin", desc: "Berputar dan menyerang area sekitar.", tag: "Fase 3" },
    ],
  ),
  {
    name: "Elite",
    title: "Mini-boss",
    intro: "Boss yang sama dengan HP 35% lebih tebal, ukuran lebih besar dan mahkota emas. Muncul setiap level kelipatan 10.",
    rows: stickRows({ headR: 3, cy: 6, horns: true, cloak: true, blade: true, crown: true }),
    palette: { m: VGA.yellow, b: VGA.silver, c: MIX.deepGray, o: INK, w: VGA.white, y: VGA.yellow },
    skills: [{ name: "Semua skill boss dasar", desc: "Pola sama dengan tipe aslinya, hanya lebih tebal dan lebih agresif." }],
  },
];

/* --------------------------------- layout --------------------------------- */

function skillRow(skill: Skill): HTMLElement {
  return h(
    "li",
    { class: "guide-skill" },
    h(
      "div",
      { class: "guide-skill-copy" },
      h(
        "div",
        { class: "guide-skill-head" },
        h("strong", { text: skill.name }),
        skill.tag ? h("span", { class: "guide-unique-tag", text: skill.tag }) : null,
      ),
      h("p", { text: skill.desc }),
    ),
  );
}

function enemyCard(entry: GuideEntry): HTMLElement {
  return h(
    "li",
    { class: "guide-enemy" },
    h("span", { class: "guide-portrait" }, portrait(entry.rows, entry.palette)),
    h(
      "div",
      { class: "guide-enemy-copy" },
      h("strong", { text: entry.title ? `${entry.name} (${entry.title})` : entry.name }),
      h("p", { text: entry.intro }),
    ),
  );
}

export function buildHackGuide(): HTMLElement {
  return h(
    "div",
    { class: "guide-window" },
    h(
      "section",
      { class: "guide-section" },
      h("h3", { class: "guide-heading", text: "Musuh" }),
      h("ul", { class: "guide-enemies" }, ...ENEMIES.map(enemyCard)),
      h("ul", { class: "guide-skills" }, ...ENEMIES.flatMap((entry) => entry.skills.map(skillRow))),
    ),
    ...BOSSES.map((entry) =>
      h(
        "section",
        { class: "guide-section" },
        h("h3", { class: "guide-heading", text: entry.name }),
        h("ul", { class: "guide-enemies" }, enemyCard(entry)),
        h("ul", { class: "guide-skills" }, ...entry.skills.map(skillRow)),
      ),
    ),
    h("p", {
      class: "guide-footnote",
      text: "Semua boss terhuyung (stagger) di HP 50% dan 25%: jendela serang dengan damage lebih besar. Duri arena muncul di fase 3. Minion yang dipanggil dibatasi maxFoes level.",
    }),
  );
}
