import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { GolfMiniScene } from "./scene";
import type { GolfCheatKey } from "./session";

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
    const toggle = (
      key: GolfCheatKey,
      label: string,
    ): { label: string; close: boolean; onClick: () => void } => ({
      label: `${label}: ${this.scene.cheats[key] ? "ON" : "OFF"}`,
      close: false,
      onClick: () => {
        this.scene.toggleCheat(key);
        this.cheats();
      },
    });
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Offline only. Cheat runs still unlock levels, but hints and cheats are reported in the result.",
      }),
      actions: [
        toggle("noCap", "Ignore stroke cap"),
        toggle("noPenalty", "No water penalty"),
        toggle("maxPower", "Always full power"),
        { label: "Skip to next level", onClick: () => this.scene.cheatSkip() },
        { label: "Sink current ball", onClick: () => this.scene.cheatSink() },
        { label: "Reset strokes", onClick: () => this.scene.cheatReset() },
      ],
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
      "Putt the ball into the cup within the level's target strokes. Water costs a penalty stroke and resets the ball; sand slows the roll; wind nudges it.",
      "Each hole caps at 8 strokes. The rival target is the score to beat for bragging rights.",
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
      "Clearing a level with a lower stroke count saves a new best. Progress uses gamespace.v2.golf-mini (old progress is reset).",
    ]),
  );
}

export const golfMiniGame: GameDefinition = {
  meta: {
    id: "golf-mini",
    name: "Golf Mini",
    category: "sports",
    catLabel: "Sports",
    description:
      "Top-down mini golf: aim, charge, avoid water and sand. 100 handcrafted holes, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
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
