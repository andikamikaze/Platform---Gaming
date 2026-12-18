import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatCustom, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import type { GameShell } from "../../shell/GameShell";
import {
  ROULETTE_ADAPTER,
  ROULETTE_RACE,
  type RouletteColor,
  type RouletteQuestion,
} from "./online";
import { RouletteScene } from "./scene";

class RouletteGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: RouletteScene | null;
  private readonly race: RaceQuizGame<RouletteQuestion, RouletteColor> | null;
  private readonly raceScene: RaceQuizScene<RouletteQuestion, RouletteColor> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, ROULETTE_RACE, ROULETTE_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new RouletteScene(shell, {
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
    const scene = this.scene;
    if (!scene) return;
    this.shell.showCheats(() => ({
      note: "Offline only. Cheat runs are marked and do not save campaign progress.",
      sections: [
        cheatSection("cheats", "Cheats", [
          cheatAction("cash", "+100 chips", () => {
            this.shell.hideDialog("cheats");
            scene.cheat("cash");
          }),
          cheatAction("near", "Bankroll near target", () => {
            this.shell.hideDialog("cheats");
            scene.cheat("near");
          }),
          cheatAction("rig", "Rig next spin", () => {
            this.shell.hideDialog("cheats");
            scene.cheat("rig");
          }),
          cheatToggle("peek", "Peek next number", scene.peekEnabled, () => scene.togglePeek()),
          ...(scene.peekEnabled
            ? [
                cheatCustom(
                  "peek-value",
                  "Next number",
                  h("p", { text: scene.nextNumberText() }),
                ),
              ]
            : []),
          cheatAction("turn", "Force my turn", () => {
            this.shell.hideDialog("cheats");
            scene.cheat("turn");
          }),
          cheatAction("win", "Instant win", () => {
            this.shell.hideDialog("cheats");
            scene.cheat("win");
          }),
        ]),
      ],
    }));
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

function section(title: string, items: string[]): HTMLElement {
  return h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
}

function helpBody(): HTMLElement {
  return h(
    "div",
    {},
    section("Goal", [
      "The campaign has 100 handcrafted levels, each with a starting bankroll, a target, a spin limit, a minimum bet and a chip set. Reach the target before your spins run out.",
      "Your opponent goes broke (bankroll below the minimum bet) and you win. If both players run out of spins, the higher bankroll wins. After level 100 the endless generator (101+) keeps going.",
    ]),
    section("Bets & payouts", [
      "Red / Black / Even / Odd / 1-18 / 19-36 pay 1:1 (your stake x2 comes back).",
      "A single number (0-36) returns 35x your stake.",
      "Zero beats every outside bet.",
    ]),
    section("Turns", [
      "A coin flip decides who goes first and your P1/P2 seat is drawn each match. Players alternate: place chips, then spin the wheel.",
    ]),
    section("Desktop", [
      "Mouse: click a chip, then click the table. Right-click a spot pulls its last chip. Scroll over the chips to change chip.",
      "1-5 chip, Q/W/E/O/L/I outside bets, arrows + Enter for numbers, Space spin, U undo, K clear, F hint, H help, C cheats, P pause, R restart, Esc close.",
    ]),
    section("Mobile", [
      "Tap a chip, tap the table, then Spin. The pad has a D-pad plus Bet, Spin, Undo and Hint.",
    ]),
    section("Fair levels", [
      "Every level, including endless 101+, is generated with target at most 3x the bankroll and enough spins for the even-money requirement plus reserve.",
    ]),
  );
}

export const rouletteGame: GameDefinition = {
  meta: {
    id: "roulette",
    name: "Roulette",
    category: "casino",
    catLabel: "Casino",
    description:
      "Duel the bot at European roulette. 100 handcrafted bankroll levels, endless 101+, cheats and hints.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "bank", label: "BANK", initial: "200" },
      { key: "bet", label: "BET", initial: "0" },
      { key: "target", label: "TARGET", initial: "300" },
      { key: "spins", label: "SPINS", initial: "0/14" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "bet", label: "Bet", variant: "primary" },
        { id: "spin", label: "Spin", variant: "primary" },
        { id: "undo", label: "Undo", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new RouletteGame(shell, room);
  },
};
