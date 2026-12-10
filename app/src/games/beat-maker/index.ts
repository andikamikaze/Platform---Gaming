import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { BeatMakerScene } from "./scene";

class BeatMakerGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BeatMakerScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BeatMakerScene(shell, {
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
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheats only change the pads on screen - press Check to score the pattern.",
      }),
      actions: [
        { label: "Hint: missing pad", onClick: () => this.scene.hint() },
        { label: "Fill next pad", onClick: () => this.scene.cheatFillNext() },
        { label: "Complete pattern", onClick: () => this.scene.cheatFillAll() },
        {
          label: this.scene.isSlow() ? "Slow playback: ON" : "Slow playback: OFF",
          onClick: () => this.scene.cheatToggleSlow(),
        },
        { label: "Tempo -10", onClick: () => this.scene.cheatTempo(-10) },
        { label: "Tempo +10", onClick: () => this.scene.cheatTempo(10) },
        { label: "Previous level", onClick: () => this.scene.prevLevel() },
        { label: "Next level", variant: "primary", onClick: () => this.scene.nextLevel() },
        { label: "Toggle free play", onClick: () => this.scene.toggleMode() },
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
      "Recreate the target beat shown on the 8x16 drum grid, then press Check to score it.",
      "Outlined pads belong to the target; solid pads are yours. Extra pads cost half a hit each.",
      "Reach the level target score to clear it and unlock the next level.",
    ]),
    section("Desktop", [
      "Click a pad to switch it on or off. 1-8 pick a track; arrows move; Space or Enter toggles the cursor pad.",
      "L starts or stops the loop, K shows a hint, - and = change tempo.",
      "N and B jump to the next or previous unlocked level; F toggles free play.",
      "H opens help, C opens cheats, R restarts, P or Esc pauses.",
    ]),
    section("Mobile", [
      "Use the D-pad to move the cursor and Tap to toggle a pad; Play loops the beat.",
      "Check scores the pattern, Hint highlights one missing pad.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted patterns from the original game.",
      "Level 101+ continues with deterministic generated patterns that get denser and faster.",
      "Progress and the best score per level are saved under gamespace.v2.beat-maker.",
    ]),
    section("Free play", [
      "Toggle free play to build any beat without a target and loop it at your own tempo.",
      "Hits, tempo and the playhead are shown in the HUD.",
    ]),
  );
}

export const beatMakerGame: GameDefinition = {
  meta: {
    id: "beat-maker",
    name: "Beat Maker",
    category: "music",
    catLabel: "Music",
    description:
      "Build beats on a 16-step drum grid and recreate target patterns across 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "target", label: "TARGET", initial: "60%" },
      { key: "score", label: "SCORE", initial: "0%" },
      { key: "best", label: "BEST", initial: "0%" },
      { key: "hits", label: "HITS", initial: "0" },
      { key: "tempo", label: "TEMPO", initial: "84" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "tap", label: "Tap", variant: "primary" },
        { id: "play", label: "Play" },
        { id: "check", label: "Check" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new BeatMakerGame(shell);
  },
};
