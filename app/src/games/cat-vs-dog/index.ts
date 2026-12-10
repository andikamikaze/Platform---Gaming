/*
 * Cat vs Dog - projectile duel migrated from Gaming/cat-vs-dog.js.
 * The campaign keeps the legacy 100 handcrafted duel scenarios and the
 * deterministic endless generator for 101+, with progress stored under
 * gamespace.v2.cat-vs-dog.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CatVsDogScene } from "./scene";
import { MAX_LEVEL, type CheatKey } from "./session";

class CatVsDogGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CatVsDogScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CatVsDogScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play \u2014 Cat vs Dog",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const session = this.scene.session;
    const grid = h("div", { class: "shell-cheats" });
    const action = (label: string, run: () => void, keepOpen = true): void => {
      const button = h("button", { class: "shell-button", type: "button" }, label);
      button.addEventListener("click", () => {
        run();
        if (keepOpen) this.cheats();
      });
      grid.append(button);
    };
    const onOff = (value: boolean): string => (value ? "ON" : "OFF");
    const cheat = (key: CheatKey, label: string): void => {
      action(`${label}: ${onOff(session.cheats[key])}`, () => {
        session.toggleCheat(key);
      });
    };

    cheat("god", "God mode");
    cheat("ohko", "One-hit KO");
    cheat("noWind", "No wind");
    cheat("fullAim", "Full trajectory");
    cheat("ready", "Ability always ready");
    cheat("botMiss", "Bot often misses");
    action("Auto-aim now", () => this.scene.autoAim(), false);
    action("Previous level", () => this.scene.previousLevel(), false);
    action("Next level", () => this.scene.nextLevel(), false);
    action("Pick level...", () => this.openLevels(), false);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Solo mode only. Like the legacy game, cheats still clear the level; progress and stats are kept in gamespace.v2.cat-vs-dog.",
        }),
        grid,
      ),
    });
  }

  destroy(): void {}

  private openLevels(): void {
    this.shell.hideDialog("cheats");
    const session = this.scene.session;
    const input = h("input", {
      type: "number",
      min: 1,
      max: MAX_LEVEL,
      value: String(session.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.shell.hideDialog("levels");
      this.scene.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Campaign levels",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `Levels 1-100 are handcrafted, 101+ is the endless generator. Best level: ${session.bestLevel}. Wins ${session.wins} - losses ${session.losses}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h(
            "button",
            { class: "shell-button", type: "button", onclick: () => load(session.levelIndex - 1) },
            "Previous",
          ),
          h(
            "button",
            { class: "shell-button", type: "button", onclick: () => load(session.levelIndex + 1) },
            "Next",
          ),
          input,
          h(
            "button",
            { class: "shell-button", type: "button", onclick: () => load(Number(input.value)) },
            "Load level",
          ),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Duel the bot: hit it with the ball while it tries to hit you.",
      "Mind the wind and the center wall: low shots hit the wall, strong wind bends the ball.",
      "Win a level to unlock the next. Levels 1-100 are handcrafted; 101+ is the endless generator.",
    ]),
    section("Controls", [
      "Mouse: move to aim, first click locks the angle, second click throws at the moving power bar.",
      "Touch: drag to aim, release to lock, tap again to throw.",
      "Arrows / W-S adjust the angle (Shift = 5) \u00b7 Space/Enter lock then throw \u00b7 A ability.",
      "H help \u00b7 C cheats \u00b7 R restart \u00b7 P/Esc pause \u00b7 B toggle the touch pad.",
    ]),
    section("Abilities", [
      "Cat \u2014 Nine Lives: heal 22 HP (4-turn cooldown).",
      "Dog \u2014 Power Bark: double the damage of your next hit (3-turn cooldown).",
      "Auto-aim solves the current shot and freezes angle + power; some levels disable it.",
    ]),
    section("Campaign", [
      "Mission targets: win the duel, win with enough HP left, or win within a throw limit.",
      "Progress and stats are saved under gamespace.v2.cat-vs-dog.",
    ]),
  );
}

export const catVsDogGame: GameDefinition = {
  meta: {
    id: "cat-vs-dog",
    name: "Cat vs Dog",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Cat vs Dog ball duel: aim, mind the wind and the center wall, use character abilities across 100 handcrafted scenarios, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "mission", label: "MISSION", initial: "Win duel" },
      { key: "hp", label: "HP YOU/FOE", initial: "100 / 100" },
      { key: "wind", label: "WIND", initial: "0" },
      { key: "angle", label: "ANGLE", initial: "45\u00b0" },
      { key: "power", label: "POWER", initial: "20" },
      { key: "best", label: "BEST", initial: "Lv 1" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "throw", label: "Throw", variant: "primary" },
        { id: "ability", label: "Ability" },
        { id: "auto", label: "Auto", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new CatVsDogGame(shell);
  },
};
