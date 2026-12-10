import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { BowlingScene } from "./scene";
import type { CheatKey } from "./session";

class BowlingGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BowlingScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BowlingScene(shell, {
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
    const cheats = this.scene.cheats;
    const toggle = (key: CheatKey, label: string): { label: string; close: boolean; onClick: () => void } => ({
      label: `${label}: ${cheats[key] ? "ON" : "OFF"}`,
      close: false,
      onClick: () => {
        this.scene.toggleCheat(key);
        this.cheats();
      },
    });
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Offline only. Cheat or hint runs still unlock levels but never save a best score.",
      }),
      actions: [
        toggle("guide", "Guide line (real prediction)"),
        toggle("pocket", "Pocket lock"),
        toggle("power", "Full power"),
        toggle("strike", "Auto strike"),
        toggle("weak", "Weak bot"),
      ],
    });
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Ten frames of ten-pin bowling against the bot. Beat the level target score to clear it.",
      "Knock down as many pins as you can - a strike (all 10 on the first ball) scores 10 plus your next two rolls, a spare scores 10 plus your next roll.",
    ]),
    section("Desktop", [
      "Move the mouse over the lane to aim. Hold the mouse button (or Space) to charge power, release to bowl. The bright band on the meter is the sweet spot.",
      "Left/Right aim, A/S/D hook left / straight / right. While the ball rolls, move the mouse or press Left/Right to steer it.",
      "I hint, H help, C cheats, M sound, P pause, R restart, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Drag on the lane to aim, then hold and release the Bowl pad button to charge.",
      "After release, use the pad's left/right keys to steer the ball. Up/down cycles the hook.",
    ]),
    section("Rules", [
      "Ten frames; two rolls per frame (three in the tenth after a strike or spare).",
      "The hook bites harder on the dry back end of the lane - aim wide and let it curve into the pocket.",
      "Your best score is saved under gamespace.v2.bowling. Cheats and hints do not update it.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy challenges; 101+ is the deterministic endless generator.",
      "Every level tunes the bot's skill and the lane oil/bite. Winning unlocks the next level.",
    ]),
  );
}

export const bowlingGame: GameDefinition = {
  meta: {
    id: "bowling",
    name: "Bowling",
    category: "sports",
    catLabel: "Sports",
    description:
      "Ten-pin bowling with real impulse physics, hooks and splits. Beat the bot over 10 frames across 100 levels, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "target", label: "TARGET", initial: "40" },
      { key: "frame", label: "FRAME", initial: "1/10" },
      { key: "turn", label: "TURN", initial: "Ready" },
      { key: "you", label: "YOU", initial: "0" },
      { key: "bot", label: "BOT", initial: "0" },
      { key: "pins", label: "PINS", initial: "10" },
      { key: "best", label: "BEST", initial: "\u2013" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "bowl", label: "Bowl", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new BowlingGame(shell);
  },
};
