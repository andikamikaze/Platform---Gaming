import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatNumber, cheatSection, cheatText, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { OnlineSnakesAction, OnlineSnakesState } from "./online";
import { SnakesScene } from "./scene";

class SnakesAndLaddersGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SnakesScene;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new SnakesScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    if (room) {
      this.scene.session.enableOnline(room as RoomContext<OnlineSnakesState, OnlineSnakesAction>);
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
    this.shell.showCheats(() => ({
      note: "Offline only. Assisted runs do not save best rolls or unlock levels.",
      sections: [
        cheatSection("dice", "Dice", [
          cheatAction(
            "next-roll",
            `Next roll: ${scene.nextRoll === null ? "random" : scene.nextRoll}`,
            () => scene.cycleNextRoll(),
          ),
          cheatToggle("shield", "Snake shield", scene.shield, () => scene.toggleShield()),
          cheatAction("speed", `Speed: ${scene.speedLabel}`, () => scene.toggleSpeed()),
          cheatAction("skip-bot", "Skip bot turn", () => scene.skipBotTurn()),
        ]),
        cheatSection("board", "Board", [
          cheatNumber("teleport", "Teleport (1-99)", 50, (value) => scene.teleport(value), {
            min: 1,
            max: 99,
          }),
          cheatText("seed", "Load board seed", "", (value) => scene.loadSeed(value), {
            placeholder: "e.g. 1a2b3c",
          }),
        ]),
        cheatSection("finish", "Finish", [
          cheatAction("win", "Instant win", () => {
            this.shell.hideDialog("cheats");
            scene.instantWin();
          }),
        ]),
      ],
    }));
  }

  destroy(): void {
    this.scene.session.destroyOnline();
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
      "Be the first to land exactly on square 100. Overshooting bounces you back (98 + 5 lands on 97).",
      "Ladders climb you up, snakes slide you down. A jump only applies once per landing.",
    ]),
    section("Turns", [
      "A coin toss picks who starts, then turns pass around the table (up to four seats online).",
      "Roll 1-6; the token hops square by square, then takes any ladder or snake on the landing square.",
      "Hover or tap a square to inspect what it hides.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy boards; 101+ is a deterministic endless generator.",
      "Each level lists a target roll count: finishing at or under it is a clean clear.",
      "Beat a level without cheats to unlock the next one and save your best roll count.",
    ]),
    section("Desktop", [
      "Space / Enter rolls the die (or click the board / die).",
      "H help, C cheats, I hint, R restart, N retry level, P pause, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap Roll on the pad, or tap the board or die.",
      "Hint marks the best of the six faces; Speed toggles Chill/Fast. Help, Cheats and Pause live in the top bar.",
    ]),
    section("Cheats", [
      "Offline practice only: forced roll, snake shield, teleport, skip bot turn, instant win and board seeds.",
      "Assisted runs do not count for best rolls or campaign unlocks.",
    ]),
  );
}

export const snakesAndLaddersGame: GameDefinition = {
  meta: {
    id: "snakes-and-ladders",
    name: "Snakes and Ladders",
    category: "board",
    catLabel: "Board",
    pixelArt: true,
    description:
      "Race to 100 on handcrafted boards: ladders lift, snakes drop, and overshooting bounces you back. 100 levels, then endless.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "target", label: "TARGET", initial: "18" },
      { key: "turn", label: "TURN", initial: "You" },
      { key: "you", label: "YOU", initial: "1" },
      { key: "bot", label: "BOT", initial: "1" },
      { key: "rolls", label: "ROLLS", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "speed", label: "SPEED", initial: "Chill" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "roll", label: "Roll", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "speed", label: "Speed", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new SnakesAndLaddersGame(shell, room);
  },
};
