import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import type { BlackjackAction } from "./logic";
import { BJ_ADAPTER, BJ_RACE, type BjQuestion } from "./online";
import { BlackjackScene } from "./scene";

class BlackjackGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BlackjackScene | null;
  private readonly race: RaceQuizGame<BjQuestion, BlackjackAction> | null;
  private readonly raceScene: RaceQuizScene<BjQuestion, BlackjackAction> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, BJ_RACE, BJ_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new BlackjackScene(shell, {
        onHelp: () => this.help(),
        onCheats: () => this.cheats(),
      });
      this.scenes = [this.scene];
    }
  }

  startRoom(): void {
    this.race?.start();
  }

  pause(paused: boolean): void {
    if (this.raceScene) this.raceScene.setPaused(paused);
    else this.scene?.setPaused(paused);
  }

  restart(): void {
    if (this.race) this.race.rematch();
    else this.scene?.restartLevel();
  }

  newGame(): void {
    if (this.race) return;
    this.scene?.newGame();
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
    if (this.race) {
      this.shell.showCheats({
        note: "Cheats are disabled in online rooms.",
        sections: [
          cheatSection("online", "Online", [
            cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
          ]),
        ],
      });
      return;
    }

    this.shell.showCheats(() => {
      const scene = this.scene;
      if (!scene) return { note: "Cheats are unavailable.", sections: [] };
      return {
        note: "Offline only. Cheat runs still unlock levels, but do not count toward best scores.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("xray", "X-ray hole card", scene.xrayEnabled, () => scene.toggleXrayCheat()),
            cheatToggle("peek", "Peek next card", scene.peekEnabled, () => scene.togglePeekCheat()),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction(
              "rig",
              scene.rigArmed ? "Blackjack queued" : "Force next deal: Blackjack",
              () => scene.armRigCheat(),
            ),
            cheatAction("money", "+$500 bankroll", () => scene.addMoneyCheat()),
          ]),
        ],
      };
    });
  }

  cheatLevels(): CheatLevelNav {
    if (!this.scene) {
      return {
        level: 1,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.race?.destroy();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Beat the dealer without going over 21. The dealer stands on all 17s.",
      "Blackjack (21 on two cards) pays 3:2, rounded down. A push returns your stake.",
      "Each hand a coin flip decides who acts first: you or the dealer.",
    ]),
    section("Campaign", [
      "Every level sets a starting bankroll, a target bankroll and a round limit, played from a seeded shoe.",
      "Reach the target before the rounds run out or your chips run out. Level 1-100 are handcrafted scenarios; 101+ is endless.",
      "Clearing a level unlocks the next. Progress and best scores are saved automatically.",
    ]),
    section("Desktop", [
      "1-4 place chips (10/25/50/100) - X clear - B rebet - Space deal.",
      "Your turn: Space hit - S stand - D double.",
      "I hint - H help - C cheats - P pause - R retry - N next level.",
    ]),
    section("Mobile", [
      "Tap a chip, then Deal. Tap Hit, Stand, Double or Hint on your turn.",
      "The pad has Deal, Hit, Stand, Double and Hint.",
    ]),
    section("Rules", [
      "A 4-deck shoe reshuffles when it drops under 60 cards.",
      "No splits and no insurance. Double only on your first two cards, when your bank covers the stake.",
      "Cheats are offline only. X-ray, peek, rig and extra bankroll mark the run as assisted.",
    ]),
  );
}

export const blackjackGame: GameDefinition = {
  meta: {
    id: "blackjack",
    name: "Blackjack",
    category: "casino",
    catLabel: "Casino",
    pixelArt: true,
    description:
      "Hit, stand or double against the dealer. Blackjack pays 3:2, 100 handcrafted campaign levels, endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "bank", label: "BANK", initial: "$200" },
      { key: "bet", label: "BET", initial: "$0" },
      { key: "target", label: "TARGET", initial: "$222" },
      { key: "round", label: "ROUND", initial: "0/12" },
      { key: "shoe", label: "SHOE", initial: "208" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "deal", label: "Deal", variant: "primary" },
        { id: "hit", label: "Hit", variant: "primary" },
        { id: "stand", label: "Stand", variant: "ghost" },
        { id: "double", label: "Double", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new BlackjackGame(shell, room);
  },
};
