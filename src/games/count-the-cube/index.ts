import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CountCubeScene } from "./scene";

class CountTheCubeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CountCubeScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CountCubeScene(shell, {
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
      note: "Cheats never block progress in this solo counting game.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("total", "Show total", scene.revealOn, () => scene.toggleRevealCheat()),
          cheatToggle("xray", "X-ray wireframe", scene.xrayOn, () => scene.toggleXrayCheat()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("autofill", "Auto-fill answer", () => {
            this.shell.hideDialog("cheats");
            scene.autofillAnswer();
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
    section("Desktop", [
      "Type the number of cubes, then press Enter or click Check.",
      "Q/E or the left/right arrows rotate the stack; drag or scroll the stack too.",
      "Backspace deletes a digit; Enter submits or advances to the next level.",
      "H help · C cheats · P/Esc pause · R restart.",
    ]),
    section("Mobile", [
      "Tap the number pad, then OK. Rotate with the Rotate button or drag the stack.",
      "The pad also has Check, Hint and Next buttons.",
    ]),
    section("Rules", [
      "Count every cube in the stack, including hidden ones.",
      "A correct answer scores a point; a wrong one costs a life.",
      "After each answer the wireframe view reveals the exact column counts.",
      "Clear 100 handcrafted levels, then continue into endless seeded challenges from level 101+.",
      "If you run out of lives the run ends; restart begins from level 1 (best level is kept).",
    ]),
    section("Cheats", ["Show the total, switch to the X-ray wireframe, or auto-fill the answer."]),
  );
}

export const countTheCubeGame: GameDefinition = {
  meta: {
    id: "count-the-cube",
    name: "Count the Cube",
    category: "educational",
    catLabel: "Educational",
    description:
      "Count every cube in the 3D stack - rotate to check your math. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    pixelArt: true,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "lives", label: "LIVES", initial: "3" },
      { key: "best", label: "BEST", initial: "L1 · 0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "rotate", label: "Rotate", variant: "ghost" },
        { id: "check", label: "Check", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "next", label: "Next", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new CountTheCubeGame(shell);
  },
};
