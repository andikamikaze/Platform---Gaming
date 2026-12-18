import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { TripleScene } from "./scene";

class TripleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TripleScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new TripleScene(shell, {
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
    this.shell.showCheats({
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("time", "+30 seconds", () => this.scene.cheatTime()),
          cheatAction("strike", "Clear a strike", () => this.scene.cheatStrike()),
          cheatAction("reveal", "Reveal a set", () => this.scene.cheatReveal()),
        ]),
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {}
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
      "Tap 3 cards that form a Set.",
      "A Set needs every feature (shape, color, number, shading) to be all the same or all different across the 3 cards.",
      "Clear the level's set goal before the timer or your strikes run out.",
    ]),
    section("Controls", [
      "Tap a card to select it; tap it again to deselect.",
      "No Set \u00b7 Add 3: call it when no set is visible. Correct call: +5 points and 3 extra cards. Wrong call: a strike.",
      "Hint: highlights a set for -5 points (limited per level).",
      "N no set \u00b7 I hint \u00b7 H help \u00b7 P pause \u00b7 R restart",
    ]),
    section("Strikes", [
      "An invalid triple shakes the table and costs a strike.",
      "Lose all strikes and the level ends - retry it from the result screen.",
      "100 handcrafted campaign levels, then endless generated levels from 101+.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted levels from the original game.",
      "Level 101+ is a deterministic endless generator, verified with the legacy solver.",
      "Progress and best score are saved under gamespace.v2.triple.",
    ]),
  );
}

export const tripleGame: GameDefinition = {
  meta: {
    id: "triple",
    name: "Triple",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Spot Sets of three cards: every feature all the same or all different. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "strikes", label: "STRIKES", initial: "3/3" },
      { key: "time", label: "TIME", initial: "2:00" },
      { key: "sets", label: "SETS", initial: "0/3" },
      { key: "hints", label: "HINTS", initial: "3" },
      { key: "deck", label: "DECK", initial: "69" },
      { key: "slots", label: "SLOTS", initial: "12/21" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "noset", label: "No Set" },
        { id: "hint", label: "Hint" },
      ],
    },
  },
  create({ shell }) {
    return new TripleGame(shell);
  },
};
