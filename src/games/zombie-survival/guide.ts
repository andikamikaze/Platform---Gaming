/*
 * Bestiary and upgrade codex for Zombie Survival. It only reports what the
 * rules already define: enemy roles, every drafted upgrade and its rarity.
 * No controls, no invented numbers.
 */
import { h } from "../../app/dom";
import { icon } from "../../app/components/icon";
import { VGA, hex } from "../../engine/pixel";
import {
  RARITY,
  RARITY_ORDER,
  SKILLS,
  type Rarity,
  type SkillDef,
} from "./logic";
import { ZOMBIE_PALETTES, ZOMBIE_ROWS } from "./art";

const SVG_NS = "http://www.w3.org/2000/svg";
const PORTRAIT = 20;

type EnemyEntry = { name: string; role: string; rows: readonly string[]; palette: Record<string, number> };

const ENEMIES: readonly EnemyEntry[] = [
  {
    name: "Walker",
    role: "The baseline shambler. It winds up before every strike, so step out of the red arc.",
    rows: ZOMBIE_ROWS.walker,
    palette: ZOMBIE_PALETTES.walker,
  },
  {
    name: "Runner",
    role: "Fast and fragile. It closes distance quickly and lunges sooner than a walker.",
    rows: ZOMBIE_ROWS.runner,
    palette: ZOMBIE_PALETTES.runner,
  },
  {
    name: "Brute",
    role: "Heavy hitter with a wide body. Slow, tough, and hard to knock back.",
    rows: ZOMBIE_ROWS.brute,
    palette: ZOMBIE_PALETTES.brute,
  },
  {
    name: "Abomination",
    role: "The boss. Stomps the ground, charges in a straight lane and summons minions.",
    rows: ZOMBIE_ROWS.boss,
    palette: ZOMBIE_PALETTES.boss,
  },
  {
    name: "Elite",
    role: "Gold-trimmed variant with extra toughness and guaranteed loot.",
    rows: ZOMBIE_ROWS.walker,
    palette: { ...ZOMBIE_PALETTES.walker, e: VGA.yellow },
  },
];

/** Character-grid bitmap as a crisp SVG portrait. */
function portrait(rows: readonly string[], palette: Record<string, number>): SVGSVGElement {
  const width = Math.max(...rows.map((row) => row.length));
  const height = rows.length;
  const ox = Math.floor((PORTRAIT - width) / 2);
  const oy = Math.floor((PORTRAIT - height) / 2);
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${PORTRAIT} ${PORTRAIT}`);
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
      rect.setAttribute("x", String(x + ox));
      rect.setAttribute("y", String(y + oy));
      rect.setAttribute("width", String(run));
      rect.setAttribute("height", "1");
      rect.setAttribute("fill", hex(color));
      svg.append(rect);
      x += run;
    }
  });
  return svg;
}

function rarityTag(rarity: Rarity, extra?: string): HTMLElement {
  const tone = RARITY[rarity];
  const tag = h("span", {
    class: "guide-rarity-tag",
    text: extra ? `${tone.label} ${extra}` : tone.label,
  });
  tag.style.background = tone.bg;
  tag.style.color = tone.fg;
  if (tone.pips > 0) {
    tag.append(
      h(
        "span",
        { class: "guide-pips", "aria-hidden": "true" },
        ...Array.from({ length: tone.pips }, () => h("i", {})),
      ),
    );
  }
  return tag;
}

function skillRow(skill: SkillDef): HTMLElement {
  return h(
    "li",
    { class: "guide-skill" },
    h("span", { class: "guide-icon" }, icon(skill.icon)),
    h(
      "div",
      { class: "guide-skill-copy" },
      h(
        "div",
        { class: "guide-skill-head" },
        h("strong", { text: skill.name }),
        skill.ability ? h("span", { class: "guide-active-tag", text: "Active" }) : null,
        skill.maxStacks === 1 ? h("span", { class: "guide-unique-tag", text: "Unique" }) : null,
      ),
      h("p", { text: skill.desc }),
    ),
  );
}

export function buildZombieGuide(): HTMLElement {
  const byRarity = new Map<Rarity, SkillDef[]>();
  for (const rarity of RARITY_ORDER) byRarity.set(rarity, []);
  for (const skill of SKILLS as readonly SkillDef[]) {
    byRarity.get(skill.rarity)?.push(skill);
  }

  return h(
    "div",
    { class: "guide-window" },
    h(
      "section",
      { class: "guide-section" },
      h("h3", { class: "guide-heading", text: "Enemies" }),
      h(
        "ul",
        { class: "guide-enemies" },
        ...ENEMIES.map((enemy) =>
          h(
            "li",
            { class: "guide-enemy" },
            h("span", { class: "guide-portrait" }, portrait(enemy.rows, enemy.palette)),
            h(
              "div",
              { class: "guide-enemy-copy" },
              h("strong", { text: enemy.name }),
              h("p", { text: enemy.role }),
            ),
          ),
        ),
      ),
    ),
    h(
      "section",
      { class: "guide-section" },
      h("h3", { class: "guide-heading", text: "Powerups & Skills" }),
      h("p", {
        class: "guide-intro",
        text: "Passive upgrades are always on. Active abilities appear in the toolbar after they are drafted.",
      }),
      ...RARITY_ORDER.map((rarity) => {
        const skills = byRarity.get(rarity) ?? [];
        return h(
          "div",
          { class: "guide-tier" },
          h(
            "div",
            { class: "guide-tier-head" },
            rarityTag(rarity, `${RARITY[rarity].w}%`),
            h("span", { class: "guide-tier-count", text: `${skills.length} entries` }),
          ),
          h("ul", { class: "guide-skills" }, ...skills.map(skillRow)),
        );
      }),
    ),
    h(
      "p",
      { class: "guide-footnote" },
      "Rarity odds are rolled for each draft slot. Unique upgrades stop appearing once their stack limit is reached.",
    ),
  );
}
