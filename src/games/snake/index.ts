import { h } from "../../app/dom";
import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance, GameMenuAction } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { SnakeOnline } from "./online";
import { SnakeScene } from "./scene";
import { CHEAT_DESCRIPTIONS, CHEAT_KEYS, CHEAT_LABELS } from "./session";

class SnakeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SnakeScene;
  private readonly online: SnakeOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new SnakeScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new SnakeOnline(
          this.scene.session,
          createRoomMesh(room, { db: getFirebaseServices().database }),
          room.seat <= 1 ? (room.seat as 0 | 1) : 0,
          room.isHost,
          room.code,
        )
      : null;
    if (this.online) this.scene.session.setOnline(this.online);
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.online?.start();
    this.shell.hideRoomLobby();
  }

  /** Extra main-menu entry: jump into the endless generator at level 101. */
  menuActions(): GameMenuAction[] {
    return [
      {
        id: "endless",
        label: "Mode Endless",
        hint: "Mulai dari level 101 \u00b7 generator endless",
        onSelect: () => this.scene.startEndless(),
      },
    ];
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
    if (this.online) {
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
    this.shell.showCheats(() => ({
      note: `Cheats make the run easier but disable best-score saving and level unlocks. ${CHEAT_KEYS.map(
        (key) => `${CHEAT_LABELS[key]}: ${CHEAT_DESCRIPTIONS[key]}`,
      ).join(" ")}`,
      sections: [
        cheatSection(
          "cheats",
          "Cheats",
          CHEAT_KEYS.map((key) =>
            cheatToggle(key, CHEAT_LABELS[key], this.scene.cheatEnabled(key), () =>
              this.scene.toggleCheat(key),
            ),
          ),
        ),
        cheatSection("actions", "Actions", [
          cheatAction("disable", "Disable all", () => this.scene.disableCheats()),
        ]),
      ],
    }));
  }

  destroy(): void {
    this.online?.destroy();
  }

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
      "Solo: eat the level's food target to win. Duel (VS Bot): first to the target length, or the last snake alive.",
      "Food is worth 10 points (20 with the double modifier) and grows you by one cell.",
      "Walls, arena blocks and any snake body - including your own - are deadly.",
    ]),
    section("Controls", [
      "WASD or arrow keys steer. Swipe the board, tap a cell to steer toward it, or use the on-screen D-pad.",
      "You cannot reverse 180 degrees. Up to two turns are buffered, so quick combos work.",
      "I hint, M toggles Solo / VS Bot, R restart, N next level after a win, [ / ] previous / next level.",
      "H help, C cheats, P or Esc pause. Space starts, pauses or restarts.",
    ]),
    section("Rules", [
      "Campaign arenas use eight layout families (Open Field, Pillars, Crossroads, The Ring, Lanes, Rubble, Labyrinth, Portal Field) at three sizes.",
      "Every arena is flood-fill verified: all open cells stay connected, so food is always reachable.",
      "Portal Field has no walls and wraps at the edges; the wrap modifier adds wrapping to other arenas.",
      "The snake speeds up gently as it eats. Steady levels keep a constant pace; rush levels accelerate sooner.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Endless Mode in the main menu jumps straight to level 101 without touching campaign progress.",
      "Win a level to unlock the next one. Progress and best score are saved under gamespace.v2.snake.",
      "A duel uses the same arena: you play the green snake, the bot plays amber.",
    ]),
    section("Cheats", [
      "Ghost mode, slow motion, freeze rival, food magnet, auto-pilot and double score.",
      "Cheat runs do not save best scores or unlock levels.",
    ]),
  );
}

export const snakeGame: GameDefinition = {
  meta: {
    id: "snake",
    name: "Snake",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Eat, grow and outlast your rival across 100 handcrafted campaign arenas, then endless 101+. Solo, VS Bot or an online duel.",
    modes: ["solo", "soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "length", label: "LENGTH", initial: "3" },
      { key: "goal", label: "GOAL", initial: "6 food" },
      { key: "mode", label: "MODE", initial: "Solo" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "duel", label: "Duel", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new SnakeGame(shell, room);
  },
};
