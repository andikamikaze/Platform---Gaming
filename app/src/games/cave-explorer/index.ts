import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CaveExplorerScene } from "./scene";
import { CHEAT_ACTIONS, CHEAT_LIST } from "./session";

class CaveExplorerGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CaveExplorerScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CaveExplorerScene(shell, {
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
    const state = this.scene.cheatState;

    const toggles = CHEAT_LIST.map(([key, label]) =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          "data-cheat": key,
          onclick: () => {
            this.scene.toggleCheat(key);
            this.cheats();
          },
        },
        `${label}: ${state[key] ? "ON" : "OFF"}`,
      ),
    );

    const actions = CHEAT_ACTIONS.map(([action, label]) =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.scene.applyCheatAction(action);
            if (action !== "heal") this.shell.hideDialog("cheats");
          },
        },
        label,
      ),
    );

    const body = h(
      "div",
      {},
      h("p", {
        text: "Cheats make the run easier but disable best-time and campaign progress for it.",
      }),
      h("div", { class: "shell-cheats" }, toggles),
      h(
        "div",
        { class: "shell-cheats" },
        actions,
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.disableCheats();
              this.cheats();
            },
          },
          "Disable all",
        ),
      ),
    );

    this.shell.showDialog("cheats", { title: "Cheats", wide: true, body });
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
      "Left/Right or A/D run; Up/W/Space or left-click jumps.",
      "Time your jumps over gaps, spikes, saws, bats and falling stalactites; checkpoints save your spot.",
      "H help, C cheats, I hint, P pause, R restart, [ / ] previous / next level, B toggle the touch pad.",
    ]),
    section("Mobile", [
      "Touch the left third of the cave to run left, the middle to run right and the right third to jump.",
      "The on-screen pad has direction keys plus Jump and Hint buttons.",
    ]),
    section("Rules", [
      "Race the bot through 100 handcrafted campaign caves. Level 101+ generates endless caves from a seed and verifies they are reachable.",
      "Collect gems for points and reach the exit before your rival. You have three hearts; traps knock you back and cost one.",
      "Both racers start together after a 3-second countdown. Clear a level to unlock the next one.",
      "Falling off the cave respawns you at the last checkpoint, or ends the run when hearts are gone.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted caves from the legacy game.",
      "Level 101+ continues with the deterministic endless generator.",
      "Progress and best times are saved under gamespace.v2.cave-explorer; old progress is intentionally reset.",
    ]),
    section("Cheats", [
      "God mode, air jump, low gravity, speed boost, gem magnet and slow motion.",
      "Heal, skip to the exit, jump to a new level, or disable everything.",
      "Assisted runs do not advance the campaign or save a best time.",
    ]),
  );
}

export const caveExplorerGame: GameDefinition = {
  meta: {
    id: "cave-explorer",
    name: "Cave Explorer",
    category: "adventure",
    catLabel: "Adventure",
    description:
      "Race through 100 handcrafted cave levels: dodge spikes, saws, bats and falling stalactites, grab gems, reach the exit first. Level 101+ generates endless caves.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "hearts", label: "HEARTS", initial: "\u2665\u2665\u2665" },
      { key: "gems", label: "GEMS", initial: "0/0" },
      { key: "time", label: "TIME", initial: "0s" },
      { key: "par", label: "PAR", initial: "35s" },
      { key: "best", label: "BEST", initial: "\u2013" },
      { key: "rival", label: "RIVAL", initial: "BOT \u2665\u2665\u2665" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "jump", label: "Jump", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new CaveExplorerGame(shell);
  },
};
