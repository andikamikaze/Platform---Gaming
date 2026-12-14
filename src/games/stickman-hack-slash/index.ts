/*
 * Stickman Hack Slash - realtime side-scrolling sword race migrated from
 * Gaming/stickman-hack-slash.js. The campaign keeps the legacy 100
 * handcrafted levels and the endless generator for 101+, with progress
 * stored under gamespace.v2.stickman-hack-slash.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { StickmanHackSlashScene } from "./scene";
import { MAX_LEVEL } from "./session";

class StickmanHackSlashGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: StickmanHackSlashScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new StickmanHackSlashScene(shell, {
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
      title: "How to play \u2014 Stickman Hack Slash",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const scene = this.scene;
    const session = scene.session;
    this.shell.showCheats(() => {
      const cheats = session.cheats;
      return {
        note: "Biar santai. Seperti game lama, cheat tetap menyelesaikan level dan menyimpan progres.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("god", "Mode kebal", cheats.god, () => scene.toggleCheat("god")),
            cheatToggle("onehit", "Sekali pukul", cheats.onehit, () => scene.toggleCheat("onehit")),
            cheatToggle("speed", "Lari 1.5\u00d7", cheats.speed, () => scene.toggleCheat("speed")),
            cheatToggle("fly", "Terbang", cheats.fly, () => scene.toggleCheat("fly")),
            cheatToggle("freeze", "Bekukan musuh", cheats.freeze, () => scene.toggleCheat("freeze")),
            cheatToggle("slow", "Slow-mo", cheats.slow, () => scene.toggleCheat("slow")),
            cheatToggle("hint", "Hint", session.hintOn, () => scene.toggleHint()),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("heal", "Full HP", () => scene.cheatAction("heal")),
            cheatAction("kill", "Kill semua musuh", () => scene.cheatAction("kill")),
            cheatAction("skip", "Skip level", () => {
              scene.cheatAction("skip");
              this.shell.hideDialog("cheats");
            }),
          ]),
          cheatSection("levels", "Levels", [
            cheatAction("prev", "Level sebelumnya", () => {
              scene.previousLevel();
              this.shell.hideDialog("cheats");
            }),
            cheatAction("next", "Level berikutnya", () => {
              scene.nextLevel();
              this.shell.hideDialog("cheats");
            }),
            cheatAction("pick", "Pilih level...", () => {
              this.openLevels();
              this.shell.hideDialog("cheats");
            }),
          ]),
        ],
      };
    });
  }

  destroy(): void {}

  private openLevels(): void {
    this.shell.hideDialog("result");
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
          text: `${CAMPAIGN_LEVELS} level handcrafted dari game lama, lalu generator endless deterministik 101+. Level terbuka: ${session.unlocked}. Best score: ${session.bestScore}.`,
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
      "A/D atau panah kiri/kanan untuk bergerak.",
      "W / Space / panah atas untuk lompat; J / X / F atau klik mouse untuk menyerang.",
      "Tahan serang untuk ayunan beruntun (combo).",
      "H bantuan, C cheat, I hint, P/Esc jeda, R ulang, B tampilkan pad, [ / ] level sebelumnya/berikutnya.",
    ]),
    section("Mobile", [
      "Pad sentuh: kiri/kanan, lompat dan serang.",
      "Tap arena juga menyerang.",
    ]),
    section("Rules", [
      "Tahan serang untuk ayunan beruntun - hit beruntun menaikkan combo dan damage.",
      "Hati memulihkan 25 HP. Tiang hijau = checkpoint (tempat respawn).",
      "Jatuh ke jurang: -25 HP dan kembali ke checkpoint. HP habis: respawn 1,2 detik.",
      "Undian koin menentukan siapa jalan duluan - yang kalah undian diam 1,1 detik.",
      "Capai bendera di ujung rute sebelum BOT. Level makin tinggi makin panjang dan ramai.",
    ]),
    section("Campaign", [
      `Level 1-100 adalah level handcrafted dari game lama; 101+ memakai generator endless deterministik.`,
      "Menang membuka level berikutnya. Progres dan best score disimpan di gamespace.v2.stickman-hack-slash; progres lama sengaja di-reset.",
    ]),
    section("Cheats", [
      "Mode kebal, sekali pukul, lari 1.5x, terbang, bekukan musuh dan slow-mo.",
      "Full HP, kill semua musuh, skip level, hint dan pilih level.",
    ]),
  );
}

export const stickmanHackSlashGame: GameDefinition = {
  meta: {
    id: "stickman-hack-slash",
    name: "Stickman Hack Slash",
    category: "action",
    catLabel: "Action",
    description:
      "Balapan pedang 2D side-scrolling: tebas musuh, lompati jurang, dan capai bendera sebelum bot. 100 level campaign lalu endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "hp", label: "HP", initial: "100" },
      { key: "kills", label: "KILL", initial: "0" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "progress", label: "RACE", initial: "0%" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Siap" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "jump", label: "Lompat", variant: "primary" },
        { id: "attack", label: "Serang" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "sound", label: "Sound", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new StickmanHackSlashGame(shell);
  },
};
