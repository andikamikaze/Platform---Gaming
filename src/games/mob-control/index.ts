import { h } from "../../app/dom";
import type { GameDefinition, GameInstance, GameMenuData, MainMenuHost } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { MobControlScene } from "./scene";
import { CHEAT_KEYS, CHEAT_LABELS, type CheatKey } from "./session";

class MobControlGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MobControlScene;

  constructor(shell: GameShell, mainMenu?: MainMenuHost) {
    this.shell = shell;
    this.scene = new MobControlScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onMenu: () => mainMenu?.show(),
    });
    this.scenes = [this.scene];
  }

  menu(): GameMenuData {
    return this.scene.menuData();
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
      note: "Assisted runs do not save best scores or unlock campaign levels.",
      sections: [
        cheatSection(
          "toggles",
          "Toggles",
          CHEAT_KEYS.map((key) =>
            cheatToggle(key, CHEAT_LABELS[key], scene.cheatEnabled(key), () => scene.toggleCheat(key)),
          ),
        ),
        cheatSection("actions", "Actions", [
          cheatAction("heal", "Heal my base", () => scene.applyCheatAction("heal")),
          cheatAction("winmap", "Destroy enemy", () => {
            this.shell.hideDialog("cheats");
            scene.applyCheatAction("winmap");
          }),
          cheatAction("reroll", "Reroll map", () => scene.applyCheatAction("reroll")),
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
      "Flatten the enemy base before it flattens yours. Both bases start with the same HP; every mob that reaches a base deals 1 damage (champions deal 6).",
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Win a level to unlock the next. Progress and best score are saved under gamespace.v2.mob-control.",
    ]),
    section("Gates", [
      "Gates slide and spawn troops: ×2 / ×3 clone every mob that touches them, +5 / +10 birth extra troops.",
      "−3 eats mobs; it fades while its budget recharges.",
      "Aim through positive gates to grow your army before it reaches the enemy base.",
    ]),
    section("Controls", [
      "Mouse aims, drag the board on touch. A/D or ←/→ slide the cannon, Q/E fine-tune the angle.",
      "Hold click, Space or the FIRE pad to shoot. X or the CHAMP pad deploys a 3-HP tank (3 per level, 12s cooldown).",
      "G or the HINT pad highlights the best gate. H help, C cheats, P pause, R restart, [ / ] previous / next level.",
      "Sudden death drains both bases after the level timer, so a passive match cannot stall forever.",
    ]),
  );
}

export const mobControlGame: GameDefinition = {
  meta: {
    id: "mob-control",
    name: "Mob Control",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Slide your cannon, stream mobs through moving multiplier gates and smash the enemy base first. 100 handcrafted levels, endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "army", label: "ARMY", initial: "0" },
      { key: "champ", label: "CHAMP", initial: "\u00d73" },
      { key: "side", label: "SIDE", initial: "YOU \u00b7 BLUE" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "left", label: "\u25c0" },
        { id: "right", label: "\u25b6" },
        { id: "fire", label: "FIRE", variant: "primary" },
        { id: "champ", label: "CHAMP" },
        { id: "hint", label: "HINT", variant: "ghost" },
      ],
    },
  },
  create({ shell, mainMenu }) {
    return new MobControlGame(shell, mainMenu);
  },
};

export type { CheatKey };
