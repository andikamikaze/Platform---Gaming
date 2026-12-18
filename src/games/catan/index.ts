import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CatanScene } from "./scene";

class CatanGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CatanScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CatanScene(shell, {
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

  menu() {
    const setup = (seats: number, targetVp: number) => () => {
      this.scene.setupGame("vsBot", seats, targetVp);
    };
    const pass = (seats: number) => () => {
      this.scene.setupGame("pass", seats, 10);
    };
    return {
      eyebrow: "Strategy",
      title: "Catan",
      tagline: "Settle a randomized island, trade brick and wood for cities, move the robber, and race to 10 victory points.",
      badges: ["VS Bot", "Pass & Play"],
      actions: [
        { id: "vsbot3", label: "VS Bot - 3 players", hint: "First to 10 VP", primary: true, onSelect: setup(3, 10) },
        { id: "vsbot4", label: "VS Bot - 4 players", hint: "First to 10 VP", onSelect: setup(4, 10) },
        { id: "quick3", label: "Quick vs Bot - 3 players", hint: "First to 8 VP", onSelect: setup(3, 8) },
        { id: "pass3", label: "Pass & Play - 3 players", hint: "Share this device", onSelect: pass(3) },
        { id: "pass4", label: "Pass & Play - 4 players", hint: "Share this device", onSelect: pass(4) },
        { id: "help", label: "How to play", keepOpen: true, onSelect: () => this.help() },
      ],
    };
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
    const scene = this.scene;
    this.shell.showCheats(() => ({
      note: "Offline only. Assisted runs are just for practice.",
      sections: [
        cheatSection("resources", "Resources", [
          cheatAction("road-kit", "Add lumber + brick", () => {
            scene.session.addResources("lumber", 1);
            scene.session.addResources("brick", 1);
            this.shell.refreshCheats();
          }),
          cheatAction("treasury", "Add ore + grain + wool", () => {
            scene.session.addResources("ore", 1);
            scene.session.addResources("grain", 1);
            scene.session.addResources("wool", 1);
            this.shell.refreshCheats();
          }),
        ]),
        cheatSection("dice", "Dice", [
          cheatToggle("seven", "Next roll is a 7 (robber)", scene.session.forceRoll === 7, () => {
            scene.session.forceRoll = scene.session.forceRoll === 7 ? null : 7;
            scene.session.cheated = true;
          }),
        ]),
      ],
    }));
  }

  destroy(): void {
    /* Scene timers are owned by the Phaser scene lifecycle. */
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "First to 10 victory points on your turn: settlements (1), cities (2), hidden VP cards (1), Longest Road (2) and Largest Army (2).",
    ]),
    section("Setup", [
      "Place 2 settlements and 2 roads in snake order (tap glowing intersections, then glowing edges). Your second settlement pays starting resources.",
    ]),
    section("Your turn", [
      "Roll 2 dice: every matching numbered hex pays its neighbours (cities double). A 7 discards half hands over 7 cards, then moves the robber and steals.",
      "Trade (bank at 4:1, harbors improve the rate, or player trades) and build: road, settlement (distance rule applies), city upgrade, or buy a development card.",
      "Play at most one development card per turn (never one bought this turn): Knight, Road Building, Year of Plenty or Monopoly.",
    ]),
    section("Controls", [
      "Tap glowing spots to place pieces. Build buttons choose what to place next; Trade opens bank and player trading. Space rolls, H help, C cheats, I hint, R restart.",
    ]),
  );
}

export const catanGame: GameDefinition = {
  meta: {
    id: "catan",
    name: "Catan",
    category: "strategy",
    catLabel: "Strategy",
    pixelArt: true,
    description:
      "Settle a randomized hex island, trade resources, move the robber and race to 10 victory points with roads, settlements, cities and dev cards.",
    modes: ["soloBot", "local"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: true,
    hud: [
      { key: "turn", label: "TURN", initial: "You" },
      { key: "vp", label: "YOUR VP", initial: "0" },
      { key: "cards", label: "CARDS", initial: "0" },
      { key: "road", label: "LONGEST RD", initial: "-" },
      { key: "army", label: "LARGEST ARMY", initial: "-" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "roll", label: "Roll", variant: "primary" },
        { id: "endturn", label: "End turn", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new CatanGame(shell);
  },
};
