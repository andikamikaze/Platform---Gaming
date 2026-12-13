/*
 * Stickman Beat 'Em Up - real-time 2D side-scrolling brawler migrated from
 * Gaming/stickman-beat-em-up.js. The campaign keeps the legacy 100
 * handcrafted city blocks and the endless generator for 101+, with progress
 * stored under gamespace.v2.stickman-beat-em-up.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { MAX_LEVEL } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { StickmanBeatEmUpScene } from "./scene";

class StickmanBeatEmUpGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: StickmanBeatEmUpScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new StickmanBeatEmUpScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onLevels: () => this.openLevels(),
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
      title: "How to play \u2014 Stickman Beat 'Em Up",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const session = this.scene.session;
    const cheats = session.cheats;
    const grid = h("div", { class: "shell-cheats" });
    const action = (label: string, run: () => void, keepOpen = true): void => {
      const button = h("button", { class: "shell-button", type: "button" }, label);
      button.addEventListener("click", () => {
        run();
        if (keepOpen) this.cheats();
        else this.shell.hideDialog("cheats");
      });
      grid.append(button);
    };
    const onOff = (value: boolean): string => (value ? "ON" : "OFF");

    action(`God mode: ${onOff(cheats.god)}`, () => this.scene.toggleCheat("god"));
    action(`One-hit KO: ${onOff(cheats.onehit)}`, () => this.scene.toggleCheat("onehit"));
    action(`Infinite special: ${onOff(cheats.infSp)}`, () => this.scene.toggleCheat("infSp"));
    action(`Speed x1.5: ${onOff(cheats.fast)}`, () => this.scene.toggleCheat("fast"));
    action(`Slow foes: ${onOff(cheats.slow)}`, () => this.scene.toggleCheat("slow"));
    action("Full heal / revive", () => this.scene.cheatAction("heal"));
    action("Give sword", () => this.scene.cheatAction("weapon"));
    action("+1000 score", () => this.scene.cheatAction("score"));
    action("Clear this block", () => this.scene.cheatAction("clear"));
    action("Warp to boss", () => this.scene.cheatAction("boss"));
    action("Restart stage (keep cheats)", () => this.scene.reseedStage(), false);
    action("Choose level...", () => this.openLevels(), false);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Using cheats disables best-score saving for the run.",
        }),
        grid,
      ),
    });
  }

  destroy(): void {}

  private openLevels(): void {
    this.shell.hideDialog("cheats");
    const session = this.scene.session;
    const input = h("input", {
      type: "number",
      min: 1,
      max: MAX_LEVEL,
      value: String(session.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.shell.hideDialog("levels");
      this.scene.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Campaign levels",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} handcrafted blocks from the legacy game, then a deterministic endless generator for 101+. Unlocked: ${session.unlocked}. Best score: ${session.bestScore}. Clears: ${session.clears}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(session.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(session.levelIndex + 1) }, "Next"),
          input,
          h("button", { class: "shell-button", type: "button", onclick: () => load(Number(input.value)) }, "Load level"),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Desktop", [
      "A/D or arrow keys move; W / Space / up jumps.",
      "J / Z or left click attacks (hold to combo); K / X or right click uses the special.",
      "H help, C cheats, P/Esc pause, R restart, M sound, B toggle the touch pad.",
    ]),
    section("Mobile", [
      "On-screen pad: left/right to move, JUMP to dodge, HIT to attack, SP for the special.",
    ]),
    section("Rules", [
      "Hold ATTACK to auto-chain a 3-hit combo. You auto-face nearby foes.",
      "Land 5 hits to charge the SPECIAL - a spin blast that hits both sides.",
      "Walk over crates and apples. Weapons auto-equip (they wear out); apples heal +30.",
      'Watch the "!" - attacks are telegraphed. Jump or step away, then punish. The Kingpin charges: sidestep it and hit him while he is stunned.',
      "Clear every foe in a block to open the gate, then walk right to the next block.",
      "Campaign: 100 handcrafted blocks, then endless 101+. Clearing a stage unlocks the next; beat its par time to hit the target.",
      "Cheats disable best-score saving. A coin toss decides who strikes first each run.",
    ]),
    section("Campaign", [
      `${CAMPAIGN_LEVELS} levels are the handcrafted table from the legacy game; 101+ is the deterministic endless generator.`,
      "Progress and best scores are saved under gamespace.v2.stickman-beat-em-up (legacy progress is intentionally reset).",
    ]),
  );
}

export const stickmanBeatEmUpGame: GameDefinition = {
  meta: {
    id: "stickman-beat-em-up",
    name: "Stickman Beat Em Up",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Brawl through city blocks, chain combos, grab weapons and dethrone the Kingpin. 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "L1 \u00b7 1/1" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "hp", label: "HP", initial: "120/120" },
      { key: "combo", label: "COMBO", initial: "\u25cb\u25cb\u25cb\u25cb\u25cb" },
      { key: "weapon", label: "WPN", initial: "\u2014" },
      { key: "block", label: "BLOCK", initial: "0/1" },
      { key: "ko", label: "KO", initial: "0/0" },
      { key: "status", label: "STATUS", initial: "READY" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "jump", label: "Jump", variant: "primary" },
        { id: "attack", label: "Hit" },
        { id: "special", label: "SP" },
      ],
    },
  },
  create({ shell }) {
    return new StickmanBeatEmUpGame(shell);
  },
};
