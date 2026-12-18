import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { COIN5_INDEX, JACKPOT_INDEX, type CheatKey } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { WHEEL_ADAPTER, WHEEL_RACE, type WheelQuestion } from "./online";
import { LuckyWheelScene } from "./scene";

class LuckyWheelGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: LuckyWheelScene | null;
  private readonly race: RaceQuizGame<WheelQuestion, number> | null;
  private readonly raceScene: RaceQuizScene<WheelQuestion, number> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, WHEEL_RACE, WHEEL_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new LuckyWheelScene(shell, {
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
    this.shell.showCheats(() => {
      const player = scene.session.player;
      const idle = scene.session.phase === "idle";
      const cheat = (label: string, key: CheatKey, active = false) =>
        cheatAction(
          key,
          active ? `${label} (ON)` : label,
          () => {
            const outcome = scene.applyCheat(key);
            if (outcome === "ended") this.shell.hideDialog("cheats");
          },
          { disabled: !idle },
        );

      return {
        note: idle
          ? "Practice tools. Cheat clears still unlock levels, like the legacy game."
          : "Wait for the wheel to stop before using cheats.",
        sections: [
          cheatSection("actions", "Actions", [
            cheat("+100 coins", "coins"),
            cheat("+5 spins", "spins"),
            cheat("Grant missing prize", "grant"),
            cheat("Next spin: Jackpot", "jackpot", player.forced === JACKPOT_INDEX),
            cheat("Next spin: Coin x5", "coin5", player.forced === COIN5_INDEX),
            cheatAction("done", "Done", () => this.shell.hideDialog("cheats"), {
              variant: "primary",
            }),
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
        hint: "Level jumps are disabled in online rooms.",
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
      "Spin the prize wheel to reach the level target. Every spin costs coins and one spin.",
      "Targets can be a coin balance, collecting prize types, collecting all six, or hitting the Jackpot.",
      "Prizes pay coins. Mystery pays a fixed 15 coins in campaign levels. Your balance never drops below 0.",
    ]),
    section("Campaign", [
      `Levels 1-${CAMPAIGN_LEVELS} are the handcrafted scenarios from the original game.`,
      `Level ${CAMPAIGN_LEVELS + 1}+ uses the legacy endless generator with a rising difficulty curve.`,
      "Clearing a level unlocks the next one. Progress and best balance are saved in this browser (gamespace.v2.lucky-wheel).",
    ]),
    section("Desktop", [
      "Click the wheel or the SPIN hub to spin.",
      "Space / Enter spin \u00b7 K hint \u00b7 R restart \u00b7 N next \u00b7 B previous.",
      "H help \u00b7 C cheats \u00b7 P / Esc pause.",
    ]),
    section("Mobile", [
      "Tap the wheel or SPIN to spin; Prev, Next and Hint are on the pad.",
      "Pause, Help and Cheats live in the top bar.",
    ]),
    section("Wheel", [
      "Eight wedges: Star, Candy, Gem and Ticket pay 8; Coin x2 pays 20; Coin x5 pays 50; Jackpot pays 100; Mystery varies outside campaign scripts.",
      "Collect each prize type once - repeats still pay coins but do not count again.",
    ]),
  );
}

export const luckyWheelGame: GameDefinition = {
  meta: {
    id: "lucky-wheel",
    name: "Lucky Wheel",
    category: "casino",
    catLabel: "Casino",
    pixelArt: true,
    description:
      "Spin the prize wheel, collect all 6 prizes or hit the Jackpot. 100 handcrafted levels, endless 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "coins", label: "COINS", initial: "100" },
      { key: "spins", label: "SPINS", initial: "10" },
      { key: "prizes", label: "PRIZES", initial: "0/6" },
      { key: "target", label: "TARGET", initial: "?" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "spin", label: "Spin", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "prev", label: "Prev", variant: "ghost" },
        { id: "next", label: "Next", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new LuckyWheelGame(shell, room);
  },
};
