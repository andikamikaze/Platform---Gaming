/*
 * Guide content for Space Shooter: enemy stat cards with pixel portraits and
 * the player skill sheet. Plain DOM only (no Phaser), so the main menu can open
 * it through the shared help book.
 */
import { h } from "../../app/dom";
import { VGA, cartridge, hex } from "../../engine/pixel";
import type { HelpSection } from "../../shell/HelpBook";
import { BOSS_ROWS, ENEMY_ROWS } from "./art";

const C = cartridge("space-shooter");

interface GuideEnemy {
  name: string;
  stats: string;
  behavior: string;
  rows: readonly string[];
  palette: Record<string, string>;
}

const ENEMIES: readonly GuideEnemy[] = [
  {
    name: "Drone",
    stats: "HP 1 \u00b7 SPEED 51-161 \u00b7 DRIFT 10-60 \u00b7 CONTACT 25 \u00b7 LEAK 10 \u00b7 SCORE 15",
    behavior:
      "Standard wave enemy. Falls in a sine-wave drift and pops from a single bullet. A collision costs 25 hull; letting one slip past costs 10.",
    rows: ENEMY_ROWS,
    palette: { E: hex(C.rival), W: hex(VGA.white) },
  },
  {
    name: "Flagship",
    stats: "HP 10-60 \u00b7 SPEED 80-260 \u00b7 BOMBS 0.6s+ \u00b7 BOMB 18 \u00b7 CONTACT 35 \u00b7 SCORE 5/hit + 300",
    behavior:
      "Boss sector enemy. Strafes across the top of the arena and drops bombs aimed at your ship. Every bullet removes 1 hull point.",
    rows: BOSS_ROWS,
    palette: { B: hex(VGA.purple), D: hex(VGA.red), W: hex(VGA.magenta) },
  },
];

/** One-pixel-per-cell bitmap on a tiny canvas; CSS scales it up crisply. */
function portrait(rows: readonly string[], palette: Record<string, string>): HTMLCanvasElement {
  const width = Math.max(1, ...rows.map((row) => row.length));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = rows.length;
  canvas.setAttribute("aria-hidden", "true");
  // Fit the 48px guide slot while keeping the bitmap's aspect ratio.
  canvas.style.width = "48px";
  canvas.style.height = "auto";
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const color = palette[row[x] ?? "."];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  });
  return canvas;
}

/** Help-book sections for the Guide entry in the main menu. */
export function spaceGuideSections(): HelpSection[] {
  const enemies = h(
    "div",
    { class: "guide-enemies" },
    ...ENEMIES.map((enemy) =>
      h(
        "div",
        { class: "guide-enemy" },
        h("div", { class: "guide-enemy-art" }, portrait(enemy.rows, enemy.palette)),
        h(
          "div",
          { class: "guide-enemy-copy" },
          h("strong", { text: enemy.name }),
          h("span", { class: "guide-enemy-stats", text: enemy.stats }),
          h("p", { text: enemy.behavior }),
        ),
      ),
    ),
  );

  return [
    { title: "Enemies", body: enemies },
    {
      title: "Player skills",
      items: [
        "Move: A/D or arrow keys, drag on touch, or follow the pointer. Ship speed 300 px/s.",
        "Fire: Space, hold the mouse button, or the FIRE pad. 0.27 s cooldown, bullets travel at 460 px/s.",
        "Hull: 100 HP. After a hit you get 1.6 s of invulnerability, so use it to reposition.",
        "Hint: I key or the Hint pad button shows a tactical tip for the current sector.",
        "VS Bot first strike: a coin flip decides who may shoot first; the other ship waits 2.2 s.",
        "Assists (C): rapid fire, triple shot, god mode, slow motion, full heal and sector skip. A cheated run unlocks nothing.",
      ],
    },
    {
      title: "Controls",
      items: [
        "Keyboard: A/D or arrows move, Space fires, H help, C cheats, I hint, R restart, P or Esc pause.",
        "Mouse or touch: hold to fire at the pointer, drag to steer; the pad has FIRE and Hint.",
        "Goal: wave sectors end when every drone is cleared, flagship sectors when the flagship falls. One sector per level, endless after 100.",
      ],
    },
  ];
}
