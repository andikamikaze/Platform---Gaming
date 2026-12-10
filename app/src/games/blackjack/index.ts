import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { BlackjackScene } from "./scene";

class BlackjackGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BlackjackScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BlackjackScene(shell, {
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
    const scene = this.scene;
    const toggle = (label: string, on: boolean, action: () => void): DialogAction => ({
      label: `${label}: ${on ? "ON" : "OFF"}`,
      close: false,
      onClick: () => {
        action();
        this.cheats();
      },
    });

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Offline only. Cheat runs still unlock levels, but do not count toward best scores.",
      }),
      actions: [
        toggle("X-ray hole card", scene.xrayEnabled, () => scene.toggleXrayCheat()),
        toggle("Peek next card", scene.peekEnabled, () => scene.togglePeekCheat()),
        {
          label: scene.rigArmed ? "Blackjack queued" : "Force next deal: Blackjack",
          onClick: () => scene.armRigCheat(),
        },
        { label: "+$500 bankroll", onClick: () => scene.addMoneyCheat() },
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
    description:
      "Hit, stand or double against the dealer. Blackjack pays 3:2, 100 handcrafted campaign levels, endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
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
  create({ shell }) {
    return new BlackjackGame(shell);
  },
};
