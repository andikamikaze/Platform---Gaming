import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import { PAYTABLE, RTP, type SymbolId } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { SLOT_ADAPTER, SLOT_RACE, type SlotQuestion } from "./online";
import { SlotMachineScene } from "./scene";

class SlotMachineGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SlotMachineScene | null;
  private readonly race: RaceQuizGame<SlotQuestion, boolean> | null;
  private readonly raceScene: RaceQuizScene<SlotQuestion, boolean> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, SLOT_RACE, SLOT_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new SlotMachineScene(shell, {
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
    const symbols: readonly SymbolId[] = ["cherry", "lemon", "bell", "star", "diamond", "seven"];
    this.shell.showCheats(() => {
      const cheats = scene.cheats;
      return {
        note: "Offline only. Cheat runs still unlock levels, but do not count toward best scores.",
        sections: [
          cheatSection("reels", "Reels", [
            cheatToggle("free", "Free spins", cheats.free, () => scene.applyCheat("free")),
            cheatToggle("lucky", "Lucky reels", cheats.lucky, () => scene.applyCheat("lucky")),
          ]),
          cheatSection("credits", "Credits", [
            cheatAction("credits", "+100 credits", () => scene.applyCheat("credits")),
            cheatAction("win", "Finish level", () => {
              this.shell.hideDialog("cheats");
              scene.applyCheat("win");
            }),
            cheatAction("reroll", "Reroll level", () => scene.applyCheat("reroll")),
          ]),
          cheatSection(
            "force",
            "Force next triple",
            symbols.map((symbol) =>
              cheatAction(
                `force-${symbol}`,
                `${cheats.force === symbol ? "\u2022 " : ""}Force 3\u00d7 ${symbol}`,
                () => scene.applyCheat("force", symbol),
              ),
            ),
          ),
        ],
      };
    });
  }

  cheatLevels(): CheatLevelNav {
    if (!this.scene) {
      return {
        level: 1,
        disabled: true,
        hint: "Level select is unavailable in online rooms.",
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

function section(title: string, items: readonly string[]): HTMLElement {
  return h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
}

function helpBody(): HTMLElement {
  const payRows = [
    `Triple 7 - x${PAYTABLE.seven3}`,
    `Three diamonds - x${PAYTABLE.diamond3}`,
    `Three bells - x${PAYTABLE.bell3}`,
    `Three stars - x${PAYTABLE.star3}`,
    `Three lemons - x${PAYTABLE.lemon3}`,
    `Three cherries - x${PAYTABLE.cherry3}`,
    `Two 7s - x${PAYTABLE.seven2}`,
    `Two cherries - x${PAYTABLE.cherry2}`,
    `One cherry - x${PAYTABLE.cherry1}`,
  ];

  return h(
    "div",
    {},
    section("Goal", [
      "You duel the bot on a 3-reel slot machine. Reach the level's credit target before the bot does.",
      "Every spin costs your bet; matching symbols pay according to the table (multiplier x bet).",
    ]),
    section("Duel rules", [
      "A coin toss each round decides who acts first, then turns alternate.",
      "Seats are swapped every round, so 'first' is not always the same seat.",
      "Credits >= target wins instantly. Credits below the 5 minimum bet means bust: the other seat wins.",
      "If both seats run out of spins, the final credits are compared (a draw is possible).",
    ]),
    section(`Paytable (RTP ~${(RTP * 100).toFixed(1)}%)`, payRows),
    section("Campaign", [
      `Levels 1-${CAMPAIGN_LEVELS} are the handcrafted casino scenarios from the original game (10 tiers).`,
      `Level ${CAMPAIGN_LEVELS + 1}+ is endless: the legacy generator is made deterministic per level with a seeded RNG.`,
      "Each level fixes the bankroll, target, spin limit and table theme. Win to unlock the next level; a loss or draw retries the same one.",
      "Progress and best scores are saved in this browser (gamespace.v2.slot-machine).",
    ]),
    section("Desktop", [
      "Space / Enter spin - Up/Down or +/- bet - 1-3 chip presets - M max bet.",
      "T turbo - V theme - I hint - H help - C cheats - P pause - R restart - N next level.",
      "Click the reels or the SPIN button with the mouse; scroll is reserved for the page.",
    ]),
    section("Mobile", [
      "Tap the reel cabinet or SPIN. The pad has Spin, Bet -, Bet +, Max, Turbo and Hint.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Cheats", [
      "Free spins: spins do not cost credits. Lucky reels: heavier high-value symbols.",
      "You can also force the next triple, add credits, finish the level or reroll the scenario.",
    ]),
  );
}

export const slotMachineGame: GameDefinition = {
  meta: {
    id: "slot-machine",
    name: "Slot Machine",
    category: "casino",
    catLabel: "Casino",
    pixelArt: true,
    description:
      "Duel the bot on a 3-reel slot machine: toss the coin, size your bet and reach the credit target first. 100 handcrafted levels, endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "target", label: "TARGET", initial: "150" },
      { key: "spins", label: "SPINS", initial: "18" },
      { key: "rate", label: "PASS", initial: "82%" },
      { key: "credit", label: "CREDIT", initial: "120" },
      { key: "turn", label: "TURN", initial: "You" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "spin", label: "Spin", variant: "primary" },
        { id: "bet-down", label: "Bet -", variant: "ghost" },
        { id: "bet-up", label: "Bet +", variant: "ghost" },
        { id: "max", label: "Max", variant: "ghost" },
        { id: "turbo", label: "Turbo", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new SlotMachineGame(shell, room);
  },
};
