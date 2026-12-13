import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import type { GameShell } from "../../shell/GameShell";
import type { CheatKey, Face } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { COIN_ADAPTER, COIN_RACE, type CoinQuestion } from "./online";
import { CoinFlipScene } from "./scene";

class CoinFlipGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CoinFlipScene | null;
  private readonly race: RaceQuizGame<CoinQuestion, Face> | null;
  private readonly raceScene: RaceQuizScene<CoinQuestion, Face> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, COIN_RACE, COIN_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new CoinFlipScene(shell, {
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
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: h("p", { class: "shell-cheat-note", text: "Cheats are disabled in online rooms." }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const scene = this.scene;
    if (!scene) return;
    const match = scene.session.match;
    const mine = match.seats[0];
    const rival = match.seats[1];

    const toggle = (key: CheatKey, label: string, on: boolean): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            scene.applyCheat(key);
            this.cheats();
          },
        },
        `${label}: ${on ? "ON" : "OFF"}`,
      );

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Practice tools. Cheat wins still unlock the next level, like the legacy game.",
        }),
        toggle("peek", "Peek next flip", mine.peek),
        toggle("rig", "Rig next flip", mine.rig),
        toggle("lucky", "Lucky coin", mine.lucky),
        toggle("jinx", "Jinx the bot", rival.jinx),
        h(
          "div",
          { class: "shell-overlay-actions" },
          h(
            "button",
            {
              class: "shell-button",
              type: "button",
              onclick: () => {
                scene.applyCheat("flips");
                this.cheats();
              },
            },
            "+4 flips",
          ),
          h(
            "button",
            {
              class: "shell-button",
              type: "button",
              onclick: () => {
                this.shell.hideDialog("cheats");
                scene.hint();
              },
            },
            "Hint",
          ),
          h(
            "button",
            {
              class: "shell-button",
              type: "button",
              onclick: () => {
                this.shell.hideDialog("cheats");
                scene.applyCheat("win");
              },
            },
            "Instant win",
          ),
        ),
      ),
      actions: [{ label: "Done", variant: "primary" }],
    });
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
    section("Rules", [
      "Each level sets a target number of correct calls and a flip budget for you and the bot.",
      "You and the bot alternate flips. A correct call scores a point, a miss does not.",
      "Reach the target before your flips run out to clear the level.",
      "If both seats run out of flips, the higher score wins; equal scores draw.",
      "The coin stream is seeded per level, so retrying a level replays the same sequence.",
    ]),
    section("Desktop", [
      "1 selects heads, 2 / T selects tails, Space / Enter flips.",
      "K hints, H help, C cheats, P / Esc pause, R restart.",
    ]),
    section("Mobile", [
      "Tap HEADS or TAILS, then FLIP.",
      "The pad has Heads, Tails, Flip and Hint; Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Campaign", [
      `Levels 1-${CAMPAIGN_LEVELS} are the handcrafted scenarios from the original game.`,
      `Level ${CAMPAIGN_LEVELS + 1}+ uses the legacy endless generator with a rising difficulty curve.`,
      "Win a level to unlock the next one. Progress and the best streak are saved in this browser (gamespace.v2.coin-flip).",
    ]),
  );
}

export const coinFlipGame: GameDefinition = {
  meta: {
    id: "coin-flip",
    name: "Coin Flip",
    category: "casino",
    catLabel: "Casino",
    description: "Call heads or tails and clear 100 curated coin-flip scenarios. Endless scenarios from level 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "you", label: "YOU", initial: "0/8" },
      { key: "rival", label: "BOT", initial: "0/8" },
      { key: "left", label: "LEFT", initial: "12" },
      { key: "streak", label: "STREAK", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "heads", label: "Heads" },
        { id: "tails", label: "Tails" },
        { id: "flip", label: "Flip", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new CoinFlipGame(shell, room);
  },
};
