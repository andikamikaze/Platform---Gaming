import { h } from "../../app/dom";
import type { GameDefinition, GameInstance, GameMenuData, MainMenuHost } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { RememberWhereScene } from "./scene";

class RememberWhereGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly mainMenu?: MainMenuHost;
  private readonly scene: RememberWhereScene;

  constructor(shell: GameShell, mainMenu?: MainMenuHost) {
    this.shell = shell;
    this.mainMenu = mainMenu;
    this.scene = new RememberWhereScene(shell, {
      openHelp: () => this.help(),
      openCheats: () => this.cheats(),
      openMenu: () => this.mainMenu?.show(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartRun();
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
    this.shell.showCheats(() => {
      const session = this.scene.session;
      return {
        sections: [
          cheatSection("cheats", "Cheats", [
            cheatToggle("xray", "X-ray", session.cheats.xray, () => this.scene.toggleCheat("xray")),
            cheatToggle("slow", "Slow timer", session.cheats.slow, () =>
              this.scene.toggleCheat("slow"),
            ),
            cheatToggle("god", "God mode", session.cheats.god, () => this.scene.toggleCheat("god")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("life", "+1 life", () => this.scene.addLife()),
            cheatAction("solve", "Solve this round", () => this.scene.solveRound()),
            cheatAction("skip", "Skip this round", () => this.scene.skipRound()),
            cheatAction("hint", "Hint: reveal one answer", () => this.scene.hint()),
            cheatAction("new", "New game", () => {
              this.scene.session.resetToLobby();
              this.mainMenu?.show();
            }),
          ]),
        ],
      };
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {}

  menu(): GameMenuData {
    this.shell.hideDialog("result");
    return {
      eyebrow: "Puzzle",
      title: "Remember Where",
      tagline:
        "Shapes appear for a moment, then hide and move to the tray. Put every shape back on the cell where it appeared.",
      badges: ["Solo", "Vs Bot"],
      stats: [
        { label: "BEST", value: String(this.scene.session.best) },
        { label: "NYAWA", value: "3" },
      ],
      actions: [
        {
          id: "solo",
          label: "Play solo",
          hint: "100 level handcrafted + endless 101+",
          primary: true,
          onSelect: () => this.scene.startRun("solo"),
        },
        { id: "bot", label: "Vs bot", onSelect: () => this.scene.startRun("bot") },
        { id: "help", label: "How to play", keepOpen: true, onSelect: () => this.help() },
      ],
      note: "Penempatan benar +10 poin · salah -1 nyawa · 3 nyawa per run.",
    };
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h(
      "div",
      {},
      h("h3", { text: title }),
      h("ul", {}, items.map((item) => h("li", { text: item }))),
    );

  return h(
    "div",
    {},
    section("Goal", [
      "Memorize which shape sits on which cell while the timer bar shrinks.",
      "When the shapes hide they move to the tray; put each one back on its original cell.",
    ]),
    section("Placing", [
      "Drag a shape from the tray onto a cell, or tap a shape then tap a cell.",
      "Correct: the cell turns green and you score +10.",
      "Wrong: the cell shakes, you lose a life, and the shape stays in the tray.",
    ]),
    section("Lives & score", [
      "You start with 3 lives for the whole run; a wrong cell costs one.",
      "Clearing a level awards a speed bonus: 10 points per shape minus 2 per second.",
      "Best score is saved locally for this game.",
    ]),
    section("Modes", [
      "Solo: clear as many levels as you can before the lives run out.",
      "Vs bot: turns alternate after every attempt and the first player is random.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted (3x3 to 5x5, 2 to 6 shapes).",
      "Level 101+ is an endless generated campaign (5x5, then 6x6).",
    ]),
    section("Cheats", [
      "X-ray shows the answers, slow timer triples the memorize time, god mode ignores life loss.",
      "Extra actions: +1 life, solve round, skip round, reveal one hint.",
    ]),
    section("Keyboard", [
      "Arrows / WASD move the cursor, 1-9 pick a tray shape, Enter or Space places it.",
      "H help, C cheats, P pause, R restart, V toggle the touch pad.",
    ]),
    section("Touch", [
      "Tap a tray shape, then a cell - or drag it straight onto the board.",
      "The pad provides directions plus Cycle, Place and Cancel.",
    ]),
  );
}

export const rememberWhereGame: GameDefinition = {
  meta: {
    id: "remember-where",
    name: "Remember Where",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Memorize shape positions, then drag every shape back to its cell. 100 handcrafted levels, endless 101+. Solo or vs bot.",
    modes: ["solo", "soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "found", label: "FOUND", initial: "0/0" },
      { key: "lives", label: "LIVES", initial: "\u2665\u2665\u2665" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "cycle", label: "Cycle" },
        { id: "drop", label: "Place", variant: "primary" },
        { id: "cancel", label: "Cancel" },
      ],
    },
  },
  create({ shell, mainMenu }) {
    return new RememberWhereGame(shell, mainMenu);
  },
};
