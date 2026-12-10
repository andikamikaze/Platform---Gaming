import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { COIN5_INDEX, JACKPOT_INDEX, type CheatKey } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { LuckyWheelScene } from "./scene";

class LuckyWheelGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: LuckyWheelScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new LuckyWheelScene(shell, {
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
    const player = scene.session.player;
    const idle = scene.session.phase === "idle";
    const cheatButton = (label: string, key: CheatKey, active = false): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          disabled: !idle,
          onclick: () => {
            const outcome = scene.applyCheat(key);
            if (outcome === "ended") {
              this.shell.hideDialog("cheats");
              return;
            }
            if (outcome !== "blocked") this.cheats();
          },
        },
        active ? `${label} (ON)` : label,
      );

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: idle
            ? "Practice tools. Cheat clears still unlock levels, like the legacy game."
            : "Wait for the wheel to stop before using cheats.",
        }),
        cheatButton("+100 coins", "coins"),
        cheatButton("+5 spins", "spins"),
        cheatButton("Grant missing prize", "grant"),
        cheatButton("Next spin: Jackpot", "jackpot", player.forced === JACKPOT_INDEX),
        cheatButton("Next spin: Coin x5", "coin5", player.forced === COIN5_INDEX),
      ),
      actions: [{ label: "Done", variant: "primary" }],
    });
  }

  destroy(): void {}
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
    description:
      "Spin the prize wheel, collect all 6 prizes or hit the Jackpot. 100 handcrafted levels, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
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
  create({ shell }) {
    return new LuckyWheelGame(shell);
  },
};
