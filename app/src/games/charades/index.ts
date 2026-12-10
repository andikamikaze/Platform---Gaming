/*
 * Charades game definition: wires the legacy campaign, party round and cheats
 * into the shared GameShell (HUD chips, dialogs, pause, touch pad) and the
 * Phaser scene.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance, GameServices, GameMeta } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { DEFAULT_PARTY_TIME, PARTY_TIMES } from "./logic";
import { CharadesScene } from "./scene";

const meta: GameMeta = {
  id: "charades",
  name: "Charades",
  category: "casual",
  catLabel: "Casual",
  description:
    "Guess the word from riddle clues across 100 campaign levels, then endless rounds from 101+. Party mode with acting, a timer and swipe is included.",
  modes: ["solo"],
  layouts: ["single"],
  maxPlayers: 1,
  hiddenInfo: false,
  hud: [
    { key: "level", label: "LEVEL", initial: "1/100" },
    { key: "time", label: "TIME", initial: "90s" },
    { key: "score", label: "SCORE", initial: "0" },
    { key: "target", label: "TARGET", initial: "3" },
    { key: "best", label: "BEST", initial: "0" },
    { key: "passes", label: "PASSES", initial: "0/3" },
    { key: "hints", label: "HINTS", initial: "0" },
  ],
  pad: {
    dpad: false,
    actions: [
      { id: "hint", label: "Hint" },
      { id: "pass", label: "Pass" },
      { id: "party", label: "Party", variant: "ghost" },
    ],
  },
};

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Campaign", [
      "100 handcrafted levels, then endless generated levels from 101+.",
      "The bot gives riddle clues. Type the answer or tap one of the four options.",
      "Reach the target number of correct words before the passes run out. Time running out counts as a pass.",
      "Wrong answers cost 5 seconds. Hint reveals another clue when the level allows it.",
      "Clearing a level fairly unlocks the next one. Cheats mark the session as assisted and do not unlock progress.",
    ]),
    section("Party round", [
      "Pass one phone around: the word is shown, everyone acts it out, and the holder guesses out loud.",
      "Tap Correct or Pass, or swipe right / left. Rounds last 30, 60 or 90 seconds.",
      "Party rounds never change campaign progress.",
    ]),
    section("Controls", [
      "Desktop: type + Enter, or 1-4 to pick an option.",
      "Shift+H help, Shift+C cheats, Shift+R restart while typing. P pauses, Esc closes dialogs.",
      "Mobile: tap an option or the pad (Hint, Pass, Party). In party mode tap Correct / Pass or swipe.",
    ]),
  );
}

class CharadesGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CharadesScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CharadesScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onParty: () => this.party(),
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
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    const action = (label: string, run: () => void, variant?: "primary"): DialogAction => ({
      label,
      variant,
      onClick: run,
    });

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheat runs are marked assisted and do not unlock campaign progress.",
      }),
      actions: [
        action("Reveal another clue", () => this.scene.applyCheat("clue")),
        action("Add 15 seconds", () => this.scene.applyCheat("time")),
        action("Skip this word", () => this.scene.applyCheat("skip")),
        action("Solve this word", () => this.scene.applyCheat("solve"), "primary"),
      ],
    });
  }

  party(): void {
    const start = (seconds: number): void => {
      this.shell.hideDialog("party");
      this.scene.startParty(seconds);
    };
    this.shell.showDialog("party", {
      title: "Party round",
      body: h(
        "div",
        {},
        h("p", {
          text: "One phone, one group. The word is shown, everyone acts it out, and the holder guesses out loud. Tap Correct or Pass, or swipe right / left.",
        }),
        h("p", { text: "Pick a round length:" }),
      ),
      actions: PARTY_TIMES.map((seconds) => ({
        label: `${seconds}s`,
        variant: seconds === DEFAULT_PARTY_TIME ? ("primary" as const) : undefined,
        onClick: () => start(seconds),
      })),
    });
  }

  destroy(): void {}
}

export const charadesGame: GameDefinition = {
  meta,
  create({ shell }: GameServices) {
    const game = new CharadesGame(shell);
    // The legacy game opens its guide on boot; keep that behaviour.
    game.help();
    return game;
  },
};
