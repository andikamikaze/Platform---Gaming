import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { GolfMiniScene } from "./scene";

class GolfMiniGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: GolfMiniScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new GolfMiniScene(shell, {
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
    this.shell.showCheats(() => ({
      note: "Offline only. Cheat runs still unlock levels, but hints and cheats are reported in the result.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("noCap", "Ignore stroke cap", this.scene.cheats.noCap, () =>
            this.scene.toggleCheat("noCap"),
          ),
          cheatToggle("noPenalty", "No water penalty", this.scene.cheats.noPenalty, () =>
            this.scene.toggleCheat("noPenalty"),
          ),
          cheatToggle("maxPower", "Always full power", this.scene.cheats.maxPower, () =>
            this.scene.toggleCheat("maxPower"),
          ),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("skip", "Skip to next level", () => {
            this.shell.hideDialog("cheats");
            this.scene.cheatSkip();
          }),
          cheatAction("sink", "Sink current ball", () => {
            this.shell.hideDialog("cheats");
            this.scene.cheatSink();
          }),
          cheatAction("reset", "Reset strokes", () => {
            this.shell.hideDialog("cheats");
            this.scene.cheatReset();
          }),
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
      "Putt the ball into the cup within the level's target strokes. Water costs a penalty stroke and resets the ball; sand slows the roll; wind nudges it.",
      "Each hole caps at 8 strokes. The rival target is the score to beat for bragging rights.",
    ]),
    section("Reading the table", [
      "The fairway is green, sand is the tan patch, water is the blue patch and the white lines are walls you bounce off. The flag stamps the cup.",
      "The aim arrow shows the angle in degrees; the segmented meter on the left fills bottom-up while you charge.",
      "Wind is an arrow plus its x,y values - the arrow points the way the ball gets pushed. Calm wind shows a dash and WIND CALM.",
    ]),
    section("Desktop", [
      "Move the mouse over the course to point the aim arrow.",
      "Hold the left mouse button to charge the power bar, release to putt. Keep moving while holding to fine-tune the aim.",
      "Arrow keys (or A/D) rotate the aim; Up/Down (or W/S) set power. Hold Space or Enter to charge and release to putt.",
      "H help, C cheats, I hint, R restart, B toggle the touch pad, P pause, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Touch and drag on the course to aim, keep holding to charge, then release to putt.",
      "Or use the pad: the d-pad rotates (left/right) and changes power (up/down); Hint shows a suggested shot and holding Putt charges it.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted holes from the original game, grouped into difficulty tiers with wind, sand, tighter cups and extra walls.",
      "Level 101+ is the endless deterministic generator with rising conditions.",
      "Clearing a level with a lower stroke count saves a new best. Progress uses gamespace.v2.golf (old progress is reset).",
    ]),
    section("HUD", [
      "LEVEL is your progress, PAR and TARGET are the hole's numbers, STROKES is your count, RIVAL is the rival's target, WIND is the x,y push and BEST is your saved score.",
      "MODE shows Aim, Charge %, Roll or Done. STATUS carries hints, splashes and results.",
    ]),
  );
}

export const golfMiniGame: GameDefinition = {
  meta: {
    id: "golf",
    name: "Golf",
    category: "sports",
    catLabel: "Sports",
    description:
      "Top-down mini golf: aim, charge, avoid water and sand. 100 handcrafted holes, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "par", label: "PAR", initial: "2" },
      { key: "target", label: "TARGET", initial: "5" },
      { key: "strokes", label: "STROKES", initial: "0" },
      { key: "rival", label: "RIVAL", initial: "-" },
      { key: "wind", label: "WIND", initial: "0,0" },
      { key: "best", label: "BEST", initial: "\u2013" },
      { key: "mode", label: "MODE", initial: "Aim" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "putt", label: "Putt", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new GolfMiniGame(shell);
  },
};
