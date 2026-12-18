import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { SlingPuckScene } from "./scene";

class SlingPuckGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SlingPuckScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new SlingPuckScene(shell, {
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
    this.shell.showCheats(() => ({
      note: "Offline games only. Cheat wins still unlock levels, but do not count toward the best time.",
      sections: [
        cheatSection("assists", "Assists", [
          cheatToggle("slow", "Slow motion", scene.slowEnabled, () => scene.toggleSlow()),
          cheatToggle("freeze", "Freeze AI", scene.freezeEnabled, () => scene.toggleFreeze()),
          cheatToggle("aim", "Perfect aim", scene.perfectAimEnabled, () => scene.togglePerfectAim()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("sling", "Sling one puck", () => {
            this.shell.hideDialog("cheats");
            scene.cheatSling();
          }),
          cheatAction("clear", "Clear your side", () => {
            this.shell.hideDialog("cheats");
            scene.cheatClear();
          }),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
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
      "Empty your half (bottom) by slinging every puck through the centre gap. The first side that is completely empty wins.",
      "Opponent pucks that land in your half can be slung back, so keep the gate in mind.",
    ]),
    section("Touch & mouse", [
      "Press a puck on your side, pull back, then release. The shot flies opposite the pull; the farther you pull, the stronger the shot.",
      "A short tap selects the puck for pad/keyboard aiming. The mouse wheel changes power while aiming. Right click cancels a pull.",
    ]),
    section("Keyboard", [
      "Left/Right or A/D rotate the aim; Up/Down or W/S change power.",
      "Q/E switch puck, Space/Enter fires. H help, C cheats, I hint, P pause, R restart, L new level, B pad, Esc closes dialogs.",
    ]),
    section("Touch pad", [
      "Appears automatically on touch devices (or press B / the pad button). Hold a key to repeat.",
      "The d-pad rotates (left/right) and changes power (up/down); Prev/Next switch pucks, Fire shoots and Hint shows a suggested aim.",
    ]),
    section("Levels & turns", [
      "Levels 1-100 are handcrafted campaign setups (gap, bumpers, puck layout, AI). Level 101+ is the endless deterministic generator.",
      "Higher levels narrow the gap and add bumpers, and the AI gets sharper. A coin toss decides who starts; the other side is locked for 1.5 seconds.",
    ]),
  );
}

export const slingPuckGame: GameDefinition = {
  meta: {
    id: "sling-puck",
    name: "Sling Puck",
    category: "board",
    catLabel: "Board",
    pixelArt: true,
    description:
      "Sling every puck through the centre gate before the AI clears its side. 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "you", label: "YOU", initial: "5" },
      { key: "foe", label: "AI", initial: "5" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "shots", label: "SHOTS", initial: "0" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "best", label: "BEST", initial: "\u2013" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "prev", label: "Prev", variant: "ghost" },
        { id: "next", label: "Next", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "fire", label: "Fire", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new SlingPuckGame(shell);
  },
};
