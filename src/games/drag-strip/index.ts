import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { DragStripScene } from "./scene";
import { CHEAT_LIST } from "./session";

class DragStripGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: DragStripScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new DragStripScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartMatch();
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
    const grid = h("div", { class: "shell-cheats" });
    for (const [key, label, description] of CHEAT_LIST) {
      const button = h(
        "button",
        { class: "shell-button", type: "button", title: description },
        `${label}: ${this.scene.cheatEnabled(key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(key);
        button.textContent = `${label}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheat runs still race, but they do not save best ETs or unlock levels.",
        }),
        grid,
      ),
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
      "Stage, wait for the green light, launch and shift before the rev limiter. The lower elapsed time (ET) wins the round.",
      "Reaction time counts: launching more than 0.15s after the green adds to your ET, and launching before the green is a red-light false start.",
      "Each level adds a rival, a target ET, weather grip and an obstacle penalty. The HUD shows the target and your best.",
    ]),
    section("Controls", [
      "Space / Enter, tapping the strip or the GO pad button: stage, launch, shift, continue.",
      "H help, C cheats, I hint, L levels, V vehicle, P / Esc pause, R restart, [ / ] previous / next level.",
      "The touch pad has GO, Hint and Levels.",
    ]),
    section("Shifting", [
      "Shift inside the yellow perfect band for no penalty, inside the green for a small one; a late shift or bogging the engine costs more.",
      "The hint draws your perfect/green windows and the live RPM marker; redline past 100% forces a late shift after 0.4s.",
      "Nitro, auto shift, auto launch, slow revs and the wide band are cheats.",
    ]),
    section("Levels", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Win a level to unlock the next one. Best ETs are kept per level and overall.",
      "Progress is stored under gamespace.v2.drag-strip; old progress is intentionally reset.",
    ]),
  );
}

export const dragStripGame: GameDefinition = {
  meta: {
    id: "drag-strip",
    name: "Drag Strip 3D",
    category: "racing",
    catLabel: "Racing",
    description:
      "Quarter-mile drag racing: stage, launch on the green and shift in the perfect band. 100 handcrafted campaign levels, then an endless 101+ generator.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "target", label: "TGT", initial: "10.20s" },
      { key: "best", label: "BEST", initial: "\u2013" },
      { key: "weather", label: "TRACK", initial: "Cerah" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "gear", label: "GEAR", initial: "\u2013" },
      { key: "rpm", label: "RPM", initial: "0" },
      { key: "mph", label: "MPH", initial: "0" },
      { key: "rt", label: "RT", initial: "\u2013" },
      { key: "et", label: "ET", initial: "0.00" },
      { key: "opp", label: "RIVAL", initial: "\u2013" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "go", label: "GO", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "levels", label: "Levels", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new DragStripGame(shell);
  },
};
