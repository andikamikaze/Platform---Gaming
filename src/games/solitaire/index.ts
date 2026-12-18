import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { SolitaireScene } from "./scene";

class SolitaireGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SolitaireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new SolitaireScene(shell, {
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
    const scene = this.scene;
    const run = (action: () => void): void => {
      this.shell.hideDialog("cheats");
      action();
    };
    this.shell.showCheats(() => ({
      note: "Single-player vs bot only. Using any cheat disables best-score saving for this level.",
      sections: [
        cheatSection("cheats", "Cheats", [
          cheatAction("reveal", "Reveal all cards", () => run(() => scene.revealCheat())),
          cheatAction("passes", "Reset stock passes", () => run(() => scene.resetPassesCheat())),
          cheatAction("wild", "Wild next move", () => run(() => scene.wildCheat())),
          cheatAction("collect", "Auto-collect foundations", () => run(() => scene.collectCheat())),
          cheatAction(
            "undo",
            scene.canUndo ? "Undo last move" : "Undo last move (none)",
            () => run(() => scene.undoCheat()),
          ),
          cheatAction("hint", "Hint a move", () => run(() => scene.hint())),
        ]),
      ],
    }));
  }

  destroy(): void {}

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Move all 52 cards to the four foundations, building each suit up from Ace to King.",
      "You race the bot on an identical deal, taking turns. First to finish wins; if both get stuck, the higher foundation count wins.",
    ]),
    section("Rules", [
      "Tableau columns build down in alternating colors (e.g. red 7 on black 8). Only a King may start an empty column.",
      "Pick up a single card or a valid descending run, then drop it on a column or foundation.",
      "Foundations build up by suit from the Ace.",
      "Draw one card at a time. When the stock empties you may recycle the waste - up to 3 passes total.",
      "Levels 1-100 are the legacy campaign deals; 101+ is the endless generator with winnable deals (draw-1, within the pass limit).",
    ]),
    section("Mouse / touch", [
      "Click or tap a card or run to select it, then click a destination to drop.",
      "Double-click or double-tap (or right-click) a top card to send it to its foundation.",
      "Use the on-screen buttons for draw, auto-foundation, cancel, opponent board and hint.",
    ]),
    section("Keyboard", [
      "D / Space draw or recycle - A best card to foundation - F / Up send selected card to foundation",
      "1-7 select a column's top card, or drop there - Left / Right move the cursor - Enter / Down select or drop at the cursor",
      "H help - C cheats - P pause - R restart - N next level - V opponent board - I hint - U undo (cheat)",
    ]),
    section("Campaign", [
      "Winning a level unlocks the next one; progress and the best unlocked level are saved on this device.",
      "Cheat runs still let you finish a deal but do not save progress.",
    ]),
  );
}

export const solitaireGame: GameDefinition = {
  meta: {
    id: "solitaire",
    name: "Solitaire",
    category: "cards",
    catLabel: "Cards",
    description:
      "Klondike race: build four foundations Ace to King on a winnable deal against the bot. 100 legacy campaign deals, endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: true,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "turn", label: "TURN", initial: "You" },
      { key: "found", label: "FOUND", initial: "0/52" },
      { key: "moves", label: "MOVES", initial: "0" },
      { key: "pass", label: "PASS", initial: "1/3" },
      { key: "bot", label: "BOT", initial: "0/52" },
      { key: "best", label: "BEST", initial: "1/100" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "draw", label: "Draw", variant: "primary" },
        { id: "auto", label: "Auto", variant: "ghost" },
        { id: "cancel", label: "Cancel", variant: "ghost" },
        { id: "opp", label: "Bot", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new SolitaireGame(shell);
  },
};

export default solitaireGame;
