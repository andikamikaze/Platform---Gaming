import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { CheatKey } from "./logic";
import { TrafficScene } from "./scene";

const CHEAT_LIST: ReadonlyArray<readonly [CheatKey, string]> = [
  ["ghost", "Ghost mode"],
  ["noJam", "No gridlock"],
  ["freeze", "Freeze spawns"],
  ["slow", "Slow motion"],
  ["auto", "Autopilot"],
];

class TrafficControlGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TrafficScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new TrafficScene(shell, {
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

  newGame(): void {
    this.scene.newGame();
  }

  help(): void {
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    const close = (run: () => void): void => {
      this.shell.hideDialog("cheats");
      run();
    };
    this.shell.showCheats(() => ({
      note: "Using any cheat marks the run and disables best-score saving.",
      sections: [
        cheatSection(
          "toggles",
          "Toggles",
          CHEAT_LIST.map(([key, label]) =>
            cheatToggle(key, label, this.scene.cheatEnabled(key), () =>
              this.scene.toggleCheat(key),
            ),
          ),
        ),
        cheatSection("actions", "Actions", [
          cheatAction("pass5", "+5 passed", () => this.scene.cheatAction("pass5")),
          cheatAction("clear", "Clear traffic", () => this.scene.cheatAction("clear")),
          cheatAction("skip", "Skip yellow", () => this.scene.cheatAction("skip")),
          cheatAction("hint", "Hint", () => close(() => this.scene.showHint())),
          cheatAction("prev", "Previous level", () => close(() => this.scene.prevLevel())),
          cheatAction("next", "Next level", () => close(() => this.scene.nextLevel())),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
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
      "One green at a time: North-South or East-West flows while the other roads queue at the stop line.",
      "Switch with the big button, Space, or a click/tap anywhere on the board. A short yellow plays before the other axis goes green.",
      "Yellow runners: a car at speed near the line will not stop (amber corner marker). Switch while one is crossing and it gets hit - a crash ends the run.",
      "Gridlock: if one approach fills up the city jams. Watch the Queue chip and give the busy road green in time.",
      "Duel (vs bot): control alternates every 12 s. Cars that exit during your shift score for you; a crash or jam on your shift loses the duel. First controller is a coin flip.",
    ]),
    section("Desktop", [
      "Space switches lights (or starts / restarts), I gives a hint, R restarts, H help, C cheats, P pause.",
      "Esc pauses or closes dialogs. Clicking anywhere on the board switches too.",
      "HUD chips: LEVEL, STATUS, PASSED, QUEUE, GREEN, BEST and TURN track the run.",
    ]),
    section("Mobile", [
      "Tap the board to switch lights.",
      "The touch pad has Switch lights and Hint buttons.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted intersection scenarios from the original game.",
      "Level 101+ is a deterministic endless scenario, always checked winnable before it is served.",
      "Best score and progress are saved under gamespace.v2.traffic-control; old progress is intentionally reset.",
    ]),
  );
}

export const trafficControlGame: GameDefinition = {
  meta: {
    id: "traffic-control",
    name: "Traffic Control",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Switch the lights, time the yellow and keep four-way traffic flowing across 100 handcrafted junctions, then endless 101+.",
    modes: ["solo", "soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "passed", label: "PASSED", initial: "0/0" },
      { key: "queue", label: "QUEUE", initial: "0/0" },
      { key: "green", label: "GREEN", initial: "N\u2013S" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "turn", label: "TURN", initial: "Solo" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "switch", label: "Switch lights", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new TrafficControlGame(shell);
  },
};
