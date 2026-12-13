import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import type { CheatKey } from "./logic";
import { CircuitSprintScene } from "./scene";

class CircuitSprintGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CircuitSprintScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CircuitSprintScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartRace();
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
    const rows: Array<{ key: CheatKey; label: string }> = [
      { key: "turbo", label: "Turbo engine" },
      { key: "grip", label: "Perfect grip" },
      { key: "grass", label: "Grass grip" },
      { key: "slow", label: "Slow bots" },
      { key: "ghost", label: "Ghost mode" },
      { key: "auto", label: "Autopilot" },
    ];
    const grid = h("div", { class: "shell-cheats" });
    for (const row of rows) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${row.label}: ${this.scene.cheatEnabled(row.key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(row.key);
        button.textContent = `${row.label}: ${on ? "ON" : "OFF"}`;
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
          text: "Cheats void the best time and do not unlock levels.",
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
    section("Desktop", [
      "Up / W accelerates, Down / S brakes, Left / Right (or A / D) steer, Space is a brake.",
      "Hold the left mouse button to accelerate and steer toward the cursor; right-click brakes.",
    ]),
    section("Mobile", [
      "Hold and drag on the track to steer and accelerate; drag down or use a second finger to brake.",
      "The touch pad works too: the d-pad drives and Hint / Levels are on the right.",
    ]),
    section("Rules", [
      "Pass all 10 gates in order and complete the laps shown in the HUD.",
      "Follow the direction arrows; the pit lane runs beside the start straight.",
      "Finish at or above the target position within the target time to clear a level.",
      "Levels 1-100 are the handcrafted campaign; 101+ is the deterministic endless generator.",
      "Best times are saved under gamespace.v2.circuit-sprint; cheats void them.",
    ]),
    section("Keys", [
      "H help · C cheats · I hint · L levels · P pause · R restart · [ / ] previous / next level.",
    ]),
  );
}

export const circuitSprintGame: GameDefinition = {
  meta: {
    id: "circuit-sprint",
    name: "Circuit Sprint",
    category: "racing",
    catLabel: "Racing",
    description:
      "Sprint laps against bots on hand-built circuits. Follow the racing line, brake for the corners and beat the target. 100 campaign levels, endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "lap", label: "LAP", initial: "1/3" },
      { key: "pos", label: "POS", initial: "–" },
      { key: "spd", label: "SPD", initial: "0" },
      { key: "time", label: "TIME", initial: "0.0" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "track", label: "TRACK", initial: "Oval" },
      { key: "target", label: "TARGET", initial: "P3 · 62.0s" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "best", label: "BEST", initial: "–" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "levels", label: "Levels", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new CircuitSprintGame(shell);
  },
};
