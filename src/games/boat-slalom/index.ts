import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { BoatSlalomScene } from "./scene";
import { CHEAT_LIST } from "./session";

class BoatSlalomGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BoatSlalomScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BoatSlalomScene(shell, {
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
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const grid = h("div", { class: "shell-cheats" });
    for (const [key, label] of CHEAT_LIST) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${label}: ${this.scene.cheatEnabled(key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(key);
        button.textContent = `${label}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheat or hint runs are marked assisted: they still win the match but do not advance the campaign or save a best total.",
        }),
        grid,
      ),
    });
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Steer the boat between the buoy pairs and pass every gate on the river.",
      "Your run is scored by total time: elapsed time plus penalties. The lowest total wins the match.",
      "The rival's run is simulated from the level's rival skill, so the race is always close to its difficulty.",
    ]),
    section("Penalties", [
      "Touch a gate buoy: +1s. Miss a gate completely: +3s.",
      "Hit a patrolling boat: +2s. Clip a floating log: +1s.",
      "The result dialog breaks down clean gates, buoys, misses, patrols and logs.",
    ]),
    section("Controls", [
      "Left/Right or A/D steer. Tap or drag on the left/right half of the river to steer that way.",
      "Touch pad: hold the arrow keys to steer; Start begins a run; Hint auto-steers for two seconds.",
      "Space/Enter start a run (and the next run after the result), I hint, H help, C cheats, P pause, R restart, [ / ] previous / next level, B pad.",
    ]),
    section("Levels", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Win a level to unlock the next one. Best totals are kept per level.",
      "Progress and best totals are stored under gamespace.v2.boat-slalom; old progress is intentionally reset.",
    ]),
    section("Cheats", [
      "Slow motion, wide gates, no penalties, ghost hull, auto-steer, turbo and the rival ghost.",
      "Assisted runs do not advance the campaign or save a best total.",
    ]),
  );
}

export const boatSlalomGame: GameDefinition = {
  meta: {
    id: "boat-slalom",
    name: "Boat Slalom",
    category: "racing",
    catLabel: "Racing",
    description:
      "Steer through 100 winding slalom courses, then endless 101+. Pass the gates, dodge patrols and logs, and beat the rival's total time.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "gate", label: "GATE", initial: "0/10" },
      { key: "time", label: "TIME", initial: "0.0" },
      { key: "pen", label: "PEN", initial: "0" },
      { key: "target", label: "TARGET", initial: "27.6s" },
      { key: "first", label: "FIRST", initial: "YOU" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "best", label: "BEST", initial: "\u2013" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "left", label: "\u25c0" },
        { id: "right", label: "\u25b6" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "start", label: "Start", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new BoatSlalomGame(shell);
  },
};
