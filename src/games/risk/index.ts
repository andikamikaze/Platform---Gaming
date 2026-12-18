import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { RiskScene } from "./scene";

class RiskGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: RiskScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new RiskScene(shell, {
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
    const setup = (kind: "vsBot" | "pass", seats: number) => () => {
      this.scene.setupGame(kind, seats);
    };
    return {
      eyebrow: "Strategy",
      title: "Risk",
      tagline: "Command armies on the classic world map: reinforce, trade card sets, battle with dice and conquer every rival to rule the world.",
      badges: ["VS Bot", "Pass & Play"],
      actions: [
        { id: "vsbot3", label: "VS Bot - 3 players", hint: "You vs 2 bots", primary: true, onSelect: setup("vsBot", 3) },
        { id: "vsbot4", label: "VS Bot - 4 players", hint: "You vs 3 bots", onSelect: setup("vsBot", 4) },
        { id: "vsbot2", label: "VS Bot - 2 players", hint: "With neutral armies", onSelect: setup("vsBot", 2) },
        { id: "pass3", label: "Pass & Play - 3 players", hint: "Share this device", onSelect: setup("pass", 3) },
        { id: "pass4", label: "Pass & Play - 4 players", hint: "Share this device", onSelect: setup("pass", 4) },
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
        cheatSection("war", "War chest", [
          cheatAction("card", "Draw a territory card", () => {
            scene.session.cheatAddCard();
            this.shell.refreshCheats();
          }),
          cheatAction("armies", "Add 5 armies to your strongest territory", () => {
            scene.session.cheatAddArmies();
            this.shell.refreshCheats();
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
      "Eliminate every rival commander and conquer the world (in 2-player games, a neutral army pool holds the rest of the map).",
    ]),
    section("Your turn", [
      "Reinforce: territories/3 (minimum 3) plus continent bonuses. Tap your territories to place armies; trade card sets first if you hold 5+ cards.",
      "Attack: pick a territory with 2+ armies, tap a neighbouring enemy, choose 1-3 dice and roll (ties favour the defender). Blitz rolls until you conquer or run out.",
      "Fortify: move armies once between connected friendly territories, then end turn.",
    ]),
    section("Cards", [
      "Conquering at least one territory earns a territory card. Trade 3 matching cards (same icon, one of each, or wild) for escalating armies: 4, 6, 8, 10, 12, 15, then +5.",
      "Eliminating a rival captures all their cards - if that leaves 6+, you must trade sets immediately.",
    ]),
    section("Controls", [
      "Tap territories to place, attack and fortify. Panel buttons confirm battles, move-ins and card trades. Space advances the phase, H help, C cheats, I hint, R restart.",
    ]),
  );
}

export const riskGame: GameDefinition = {
  meta: {
    id: "risk",
    name: "Risk",
    category: "strategy",
    catLabel: "Strategy",
    pixelArt: true,
    description:
      "Command armies on the classic world map: reinforce continents, battle with dice, trade territory cards and eliminate every rival to rule the world.",
    modes: ["soloBot", "local"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: true,
    hud: [
      { key: "turn", label: "TURN", initial: "You" },
      { key: "terr", label: "TERRITORIES", initial: "0" },
      { key: "armies", label: "ARMIES", initial: "0" },
      { key: "cards", label: "CARDS", initial: "0" },
      { key: "sets", label: "SETS TRADED", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "done", label: "Done", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new RiskGame(shell);
  },
};
