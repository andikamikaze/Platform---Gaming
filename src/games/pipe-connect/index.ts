import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { PipeConnectScene } from "./scene";

class PipeConnectGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PipeConnectScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PipeConnectScene(shell, {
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
    const scene = this.scene;
    this.shell.showCheats(() => ({
      note: "Cheats flag the run: a cheated win still unlocks the next level but never records a best.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("hint", "Solution hint", scene.hintActive, () => {
            scene.toggleHint();
          }),
          cheatToggle("freeze", "Freeze bot", scene.botFrozen, () => {
            scene.runCheat("freeze");
          }),
          cheatToggle("unlimited", "Unlimited moves", scene.unlimitedMoves, () => {
            scene.runCheat("unlimited");
          }),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("turns", "+15 moves", () => {
            this.shell.hideDialog("cheats");
            scene.runCheat("turns");
          }),
          cheatAction("fix", "Fix one pipe", () => {
            this.shell.hideDialog("cheats");
            scene.runCheat("fix");
          }),
          cheatAction(
            "win",
            "Instant win",
            () => {
              this.shell.hideDialog("cheats");
              scene.runCheat("win");
            },
            { variant: "primary" },
          ),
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
      "Rotate pipes so water flows from the blue START valve to the green FINISH meter.",
      "Pipes carrying water turn blue. START, FINISH and the yellow waste blocks are locked.",
      "You and the bot take turns rotating one pipe each; the shared move budget is 60.",
      "Whoever's rotation connects the water to FINISH wins. If the budget runs out first, everyone loses.",
    ]),
    section("Desktop", [
      "Left click rotates a pipe clockwise; right click rotates it counter-clockwise.",
      "Arrow keys or WASD move the cursor, Space/Enter/E rotate, Q rotates backwards.",
      "V toggles the solution hint, R restarts the level.",
      "H opens help, C opens cheats, P pauses, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a pipe to rotate it clockwise.",
      "The pad provides the D-pad plus clockwise and counter-clockwise rotate buttons.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Pipe types", [
      "Straight, elbow, T-junction, cross and capped pipes can all be rotated.",
      "Waste blocks never rotate and water cannot pass through them.",
      "The bot plays fast but not perfectly: it can steal a connection you set up.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign.",
      "Level 101+ continues with endless generated boards that are always solvable.",
      "Progress and best move counts are saved automatically in gamespace.v2.pipe-connect.",
    ]),
  );
}

export const pipeConnectGame: GameDefinition = {
  meta: {
    id: "pipe-connect",
    name: "Pipe Connect",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Rotate pipes to carry water from START to FINISH before the shared move budget runs out. 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "status", label: "STATUS", initial: "READY" },
      { key: "turns", label: "TURNS", initial: "60" },
      { key: "moves", label: "MOVES", initial: "0" },
      { key: "flow", label: "FLOW", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "rotate", label: "Rotate", variant: "primary" },
        { id: "rotate-ccw", label: "Rotate \u21ba", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new PipeConnectGame(shell);
  },
};
