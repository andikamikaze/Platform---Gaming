import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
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
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: h("p", { class: "shell-cheat-note", text: "Cheats are disabled in online rooms." }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const disabled = scene.twoPlayer;
    const toggle = (label: string, on: boolean, action: () => void): DialogAction => ({
      label: `${label}: ${on ? "ON" : "OFF"}`,
      close: false,
      onClick: () => {
        action();
        this.cheats();
      },
    });

    const actions: DialogAction[] = disabled
      ? []
      : [
          toggle("Reveal bot hands", scene.revealEnabled, () => scene.toggleRevealCheat()),
          toggle("Free play", scene.freePlayEnabled, () => scene.toggleFreePlayCheat()),
          { label: "Add a Wild", onClick: () => scene.addWildCheat() },
          { label: "Burn 3 cards", onClick: () => scene.burnCheat() },
          { label: "Tax the bots", onClick: () => scene.taxCheat() },
          { label: "Instant win", variant: "primary", onClick: () => scene.winCheat() },
        ];

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: disabled
          ? "Cheats are disabled in 2-player pass & play."
          : "Sandbox mode - using any cheat marks this round, and your best level will not increase.",
      }),
      actions,
    });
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
      "Left/Right select - Enter play - D draw - 1-4 pick a wild color.",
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
