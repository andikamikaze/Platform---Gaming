import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { SCORING_COMBOS, formatNumber, type FarkleState } from "./logic";
import type { OnlineFarkleAction } from "./online";
import { FarkleOnline } from "./online-controller";
import { FarkleScene } from "./scene";

class FarkleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: FarkleScene;
  private readonly online: FarkleOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new FarkleScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new FarkleOnline(room as RoomContext<FarkleState, OnlineFarkleAction>, this.scene.session)
      : null;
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
    if (this.scene.session.onlineMode) {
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
    this.shell.showCheats({
      note: "Offline campaign only. Cheats apply to the current level.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("turn", "+500 turn pot", () => this.scene.cheat("turn500")),
          cheatAction("score", "+1,000 score", () => this.scene.cheat("score1000")),
          cheatAction("lucky", "Lucky next roll (no farkle)", () => this.scene.cheat("lucky")),
          cheatAction("straight", "Serve a straight (1-6)", () => this.scene.cheat("straight")),
          cheatAction("win", "Instant win", () => this.scene.cheat("win")),
        ]),
      ],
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
    section("Goal", [
      "Beat the rival to the level target score before the turns run out.",
      "First to the target still gives the opponent one final turn to overtake.",
      "Clear level 100 to unlock the endless scenarios from 101+.",
    ]),
    section("A turn", [
      "Roll six dice, then tap the scoring dice you want to keep.",
      "Roll again with the remaining dice, or bank the turn pot into your score.",
      "If the kept dice use all six, hot dice: all six come back for a free roll.",
      "A roll with no scoring die is a farkle: you lose the turn pot.",
      "Three farkles in a row cost the level penalty.",
    ]),
    section("Scoring", SCORING_COMBOS.map((combo) => `${combo.label} - ${formatNumber(combo.points)}`)),
    section("Desktop", [
      "Click scoring dice, then Space / Enter to roll again, or B to bank.",
      "1-6 select the matching die.",
      "H help, C cheats, I hint, P / Esc pause, R retry, N next level.",
    ]),
    section("Mobile", [
      "Tap dice to select them, then tap Roll or Bank.",
      "The pad has Roll, Bank and Hint; Help, Cheats and Pause live in the top bar.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted scenarios with their own target, starting scores, turn limit, dice seed and bot skill.",
      "Level 101+ is the deterministic endless generator.",
      "Best scores and progress are saved automatically.",
    ]),
  );
}

export const farkleGame: GameDefinition = {
  meta: {
    id: "farkle",
    name: "Farkle",
    category: "casino",
    catLabel: "Casino",
    description: "Push-your-luck dice duel. Bank combos, dodge farkles, race to the target. 100 levels, then endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "target", label: "TARGET", initial: "10,000" },
      { key: "turns", label: "TURNS", initial: "\u221e" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "rival", label: "RIVAL", initial: "0" },
      { key: "pot", label: "POT", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "roll", label: "Roll", variant: "primary" },
        { id: "bank", label: "Bank", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new FarkleGame(shell, room);
  },
};
