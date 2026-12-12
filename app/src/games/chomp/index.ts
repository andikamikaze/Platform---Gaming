import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import type { OnlineChompAction, OnlineChompState } from "./online";
import { ChompScene } from "./scene";

class ChompGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ChompScene;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new ChompScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    if (room) {
      this.scene.session.enableOnline(room as RoomContext<OnlineChompState, OnlineChompAction>);
    }
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.scene.session.startOnline();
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
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Practice tools. Assisted rounds do not advance the campaign or record a best level.",
      }),
      actions: [
        { label: "Hint: show best bite", onClick: () => scene.hintCheat() },
        { label: "Undo last bite", onClick: () => scene.undoCheat() },
        { label: "Force AI move", onClick: () => scene.autoCheat() },
        {
          label: `Mode: ${scene.modeLabel}`,
          close: false,
          onClick: () => {
            scene.toggleMode();
            this.cheats();
          },
        },
        {
          label: `AI strength: ${scene.difficultyLabel}`,
          close: false,
          onClick: () => {
            scene.toggleDifficulty();
            this.cheats();
          },
        },
        { label: "Previous level", onClick: () => scene.prevLevel() },
        { label: "Next level", onClick: () => scene.nextLevel() },
      ],
    });
  }

  destroy(): void {
    this.scene.session.destroyOnline();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Rules", [
      "Bite a chocolate square: it and every square above and to the right disappear.",
      "The bottom-left square is poison. Whoever eats it loses.",
      "Players alternate turns. If only poison is left, the player to move must eat it.",
      "Chomp the chocolate down to force the poison on your opponent.",
    ]),
    section("Desktop", [
      "Hover a square to preview the bite, then click it to chomp.",
      "Arrow keys move the cursor; Enter or Space previews, then confirms.",
      "H help \u00b7 C cheats \u00b7 I hint \u00b7 R restart \u00b7 P pause \u00b7 Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a square once to preview the bite area, then tap it again to confirm.",
      "The pad: D-pad moves the cursor, Bite previews/confirms, Hint marks the best move.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Modes", [
      "Vs Bot: you move first; the bot answers with Easy (random) or Hard (perfect) play.",
      "2 Players: hot-seat on one device, P1 first, then P2.",
      "Switch mode and AI strength from the cheats dialog.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is a deterministic endless generator.",
      "Clear a level to unlock the next one; best level and score are saved in gamespace.v2.chomp.",
    ]),
  );
}

export const chompGame: GameDefinition = {
  meta: {
    id: "chomp",
    name: "Chomp",
    category: "board",
    catLabel: "Board",
    description:
      "Bite the chocolate grid but never eat the poison square. 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot", "local", "room"],
    layouts: ["hotseat", "single"],
    maxPlayers: 2,
    hiddenInfo: false,
    hud: [
      { key: "turn", label: "TURN", initial: "P1" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0W \u00b7 0L" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "mode", label: "MODE", initial: "Vs Bot \u00b7 Hard" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "bite", label: "Bite", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new ChompGame(shell, room);
  },
};
