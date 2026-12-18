import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { UnoState } from "./logic";
import type { UnoOnlineAction } from "./online";
import { UnoOnline } from "./online-controller";
import { UnoScene } from "./scene";

class UnoGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: UnoScene;
  private readonly online: UnoOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new UnoScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new UnoOnline(room as RoomContext<UnoState, UnoOnlineAction>, this.scene.session)
      : null;
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.scene.session.startOnlineRound();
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
    if (scene.session.onlineMode) {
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
      const disabled = scene.twoPlayer;
      return {
        note: disabled
          ? "Cheats are disabled in 2-player pass & play."
          : "Sandbox mode - using any cheat marks this round, and your best level will not increase.",
        sections: disabled
          ? [
              cheatSection("disabled", "Cheats", [
                cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
              ]),
            ]
          : [
              cheatSection("toggles", "Toggles", [
                cheatToggle("reveal", "Reveal bot hands", scene.revealEnabled, () =>
                  scene.toggleRevealCheat(),
                ),
                cheatToggle("freeplay", "Free play", scene.freePlayEnabled, () =>
                  scene.toggleFreePlayCheat(),
                ),
              ]),
              cheatSection("actions", "Actions", [
                cheatAction("wild", "Add a Wild", () => {
                  scene.addWildCheat();
                  this.shell.hideDialog("cheats");
                }),
                cheatAction("burn", "Burn 3 cards", () => {
                  scene.burnCheat();
                  this.shell.hideDialog("cheats");
                }),
                cheatAction("tax", "Tax the bots", () => {
                  scene.taxCheat();
                  this.shell.hideDialog("cheats");
                }),
                cheatAction("win", "Instant win", () => {
                  scene.winCheat();
                  this.shell.hideDialog("cheats");
                }, {
                  variant: "primary",
                }),
              ]),
            ],
      };
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.online?.destroy();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Your turn", [
      "Match the table's color or number/symbol. Wilds always fit - then pick the next color.",
      "Stuck? Tap the deck or the Draw pad key. If the drawn card fits it is played automatically; otherwise your turn passes.",
    ]),
    section("Action cards", [
      "Skip - next player loses a turn.",
      "Reverse - flips direction (with 2 players it acts as a Skip).",
      "+2 - next player draws 2 and is skipped.",
      "Wild - you choose the color.",
      "Wild +4 - choose a color; next player draws 4 and is skipped.",
    ]),
    section("Rules", [
      "Be the first to empty your hand. UNO is called automatically at one card - no penalty, no timers.",
      "Campaign: 100 handcrafted levels, then endless from level 101+. Every deal is seeded and validated so you start with a playable opening. Win to advance; lose and the same scenario is retried with the same deal.",
    ]),
    section("Controls", [
      "Left/Right select - Enter play - D draw - 1-4 pick a wild color (Esc or a tap outside cancels).",
      "H help - C cheats - P pause - R restart.",
      "Mobile: tap cards or use the pad below the board (Prev, Play, Next, Draw, Hint, Mode).",
    ]),
    section("Modes", [
      "Campaign is you against 1-3 bots; the table size and bot skill follow the level.",
      "Mode on the pad switches to 2-player pass & play: the pass-device shield hides hands between turns.",
      "Cheats, hints and progress live in the shared HUD and dialogs.",
    ]),
  );
}

export const unoGame: GameDefinition = {
  meta: {
    id: "uno",
    name: "Uno",
    category: "cards",
    catLabel: "Cards",
    description:
      "Match colors and numbers, play action cards and empty your hand first. 100 handcrafted campaign levels, endless 101+, cheats, hint and 2-player pass & play.",
    modes: ["soloBot", "local", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: true,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "skill", label: "SKILL", initial: "Smart bots" },
      { key: "hand", label: "HAND", initial: "7" },
      { key: "deck", label: "DECK", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "play", label: "Play", variant: "primary" },
        { id: "draw", label: "Draw" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "mode", label: "Mode", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new UnoGame(shell, room);
  },
};
