import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { MobControlScene } from "./scene";
import { CHEAT_KEYS, CHEAT_LABELS, type CheatAction, type CheatKey } from "./session";

class MobControlGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MobControlScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MobControlScene(shell, {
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
    const grid = h("div", { class: "shell-cheats" });
    for (const key of CHEAT_KEYS) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${CHEAT_LABELS[key]}: ${this.scene.cheatEnabled(key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(key);
        button.textContent = `${CHEAT_LABELS[key]}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }
    const actions: Array<{ action: CheatAction; label: string }> = [
      { action: "heal", label: "Heal my base" },
      { action: "winmap", label: "Destroy enemy" },
      { action: "reroll", label: "Reroll map" },
    ];
    for (const entry of actions) {
      grid.append(
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              if (entry.action === "winmap") this.shell.hideDialog("cheats");
              this.scene.applyCheatAction(entry.action);
            },
          },
          entry.label,
        ),
      );
    }

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Assisted runs do not save best scores or unlock campaign levels.",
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
  create({ shell }) {
    return new MobControlGame(shell);
  },
};

export type { CheatKey };
