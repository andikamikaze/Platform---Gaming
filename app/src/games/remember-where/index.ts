import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { RememberWhereScene } from "./scene";
import type { CheatKey } from "./session";

class RememberWhereGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: RememberWhereScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new RememberWhereScene(shell, {
      openHelp: () => this.help(),
      openCheats: () => this.cheats(),
      openMenu: () => this.showMenu(),
    });
    this.scenes = [this.scene];
    this.showMenu();
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartRun();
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
    const session = this.scene.session;
    const toggle = (key: CheatKey, label: string): HTMLElement =>
      cheatButton(`${label}: ${session.cheats[key] ? "ON" : "OFF"}`, () => {
        this.scene.toggleCheat(key);
        this.cheats();
      });

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: cheatGrid(
        toggle("xray", "X-ray"),
        toggle("slow", "Slow timer"),
        toggle("god", "God mode"),
        cheatButton("+1 life", () => this.scene.addLife()),
        cheatButton("Solve this round", () => this.scene.solveRound()),
        cheatButton("Skip this round", () => this.scene.skipRound()),
        cheatButton("Hint: reveal one answer", () => this.scene.hint()),
        cheatButton("New game", () => {
          this.scene.session.resetToLobby();
          this.showMenu();
        }),
      ),
    });
  }

  destroy(): void {}

  private showMenu(): void {
    this.shell.hideDialog("result");
    this.shell.showDialog("start", {
      title: "Remember Where",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text: "Shapes appear for a moment, then hide and move to the tray. Put every shape back on the cell where it appeared.",
        }),
        h(
          "ul",
          {},
          h("li", { text: "Correct placement: +10 points." }),
          h("li", { text: "Wrong cell: -1 life. You get 3 lives per run." }),
          h("li", { text: "Clear a level quickly for a speed bonus." }),
          h("li", { text: "100 handcrafted levels, then endless 101+." }),
        ),
        h("p", { text: `Best score: ${this.scene.session.best}` }),
      ),
      actions: [
        { label: "Play solo", variant: "primary", onClick: () => this.scene.startRun("solo") },
        { label: "Vs bot", onClick: () => this.scene.startRun("bot") },
        { label: "How to play", close: false, onClick: () => this.help() },
      ],
    });
  }
}

function cheatButton(label: string, onClick: () => void): HTMLElement {
  return h("button", { class: "shell-button", type: "button", onclick: onClick }, label);
}

function cheatGrid(...children: HTMLElement[]): HTMLElement {
  const grid = h("div", {}, ...children);
  grid.style.display = "flex";
  grid.style.flexWrap = "wrap";
  grid.style.gap = "8px";
  return grid;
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
  create({ shell }) {
    return new RememberWhereGame(shell);
  },
};
