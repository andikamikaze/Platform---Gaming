/*
 * Stickman Shooter - 2D side-scrolling shoot duel migrated from
 * Gaming/stickman-shooter.js. The campaign keeps the legacy 100 handcrafted
 * levels and the endless generator for 101+, with progress stored under
 * gamespace.v2.stickman-shooter.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance, GameMenuData, MainMenuHost } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { StickmanShooterScene } from "./scene";
import { MAX_LEVEL } from "./session";

class StickmanShooterGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: StickmanShooterScene;

  constructor(shell: GameShell, mainMenu?: MainMenuHost) {
    this.shell = shell;
    this.scene = new StickmanShooterScene(shell, {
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

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "Cara Main \u2014 Stickman Shooter",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Mengerti", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const session = this.scene.session;
    this.shell.showCheats(() => ({
      note: "Khusus latihan vs Bot. Progres kampanye tidak disimpan saat cheat aktif.",
      sections: [
        cheatSection("toggles", "Cheats", [
          cheatToggle("god", "Mode kebal", session.cheats.god, () => session.toggleCheat("god")),
          cheatToggle("rapid", "Tembak cepat", session.cheats.rapid, () => session.toggleCheat("rapid")),
          cheatToggle("oneshot", "Sekali tembak K.O.", session.cheats.oneshot, () =>
            session.toggleCheat("oneshot"),
          ),
          cheatToggle("speed", "Lari kencang", session.cheats.speed, () => session.toggleCheat("speed")),
          cheatToggle("slowbot", "Bot lamban", session.cheats.slowbot, () => session.toggleCheat("slowbot")),
          cheatToggle("aimbot", "Aimbot prediksi", session.cheats.aimbot, () => session.toggleCheat("aimbot")),
          cheatToggle("trigger", "Auto-tembak", session.cheats.trigger, () => session.toggleCheat("trigger")),
        ]),
        cheatSection("actions", "Aksi", [
          cheatAction("heal", "Pulihkan HP", () => session.cheatHeal()),
          cheatAction("win-round", "Menangkan ronde", () => session.cheatWinRound()),
          cheatAction("previous", "Level sebelumnya", () => {
            this.shell.hideDialog("cheats");
            this.scene.previousLevel();
          }),
          cheatAction("next", "Level berikutnya", () => {
            this.shell.hideDialog("cheats");
            this.scene.nextLevel();
          }),
          cheatAction("levels", "Pilih level...", () => {
            this.shell.hideDialog("cheats");
            this.openLevels();
          }),
        ]),
      ],
    }));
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
          text: `${CAMPAIGN_LEVELS} level handcrafted dari game lama, lalu generator endless deterministik 101+. Level terbaik: ${session.bestLevel}. Skor terbaik: ${session.bestScore}.`,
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
    section("Tujuan", [
      "Habiskan HP lawan dan menangkan ronde sesuai target level (1-3 ronde).",
      "Kampanye 100 level handcrafted; setelah itu endless 101+ dengan arena generator.",
      "Waktu ronde terbatas: jika habis, HP terbanyak menang; seri berarti ronde diulang.",
    ]),
    section("Kontrol Desktop", [
      "A/D atau panah kiri/kanan: gerak \u00b7 W/panah atas: lompat.",
      "Spasi/J atau klik kiri di arena: tembak.",
      "Bidik otomatis ke lawan; gerakkan mouse di arena untuk bidik manual sesaat.",
      "H bantuan \u00b7 C cheat \u00b7 P/Esc jeda \u00b7 R ulang \u00b7 B tampilkan pad sentuh.",
    ]),
    section("Kontrol Mobile", [
      "Pad sentuh: \u25c0 \u25b6 gerak, LOMPAT, dan TEMBAK.",
      "Tahan arah sambil menembak didukung (multi-touch).",
    ]),
    section("Aturan", [
      "Peti menahan peluru dan bisa hancur. Lompati peti tinggi lalu tembak dari udara.",
      "Giliran awal: tiap ronde diundi siapa yang boleh bergerak duluan selama 1,3 detik.",
      "Modifier level: botFirst (bot jalan duluan), toughCrates (peti lebih tebal), noInitiative (tanpa giliran awal).",
      "Kampanye: menang membuka level berikutnya; progres tersimpan otomatis.",
    ]),
    section("Campaign", [
      "Level 1-100 dari game lama, lalu endless 101+ deterministik.",
      "Progres dan rekor disimpan di gamespace.v2.stickman-shooter.",
      "Setiap ronde arena dipulihkan; peti yang hancur kembali utuh.",
    ]),
    section("Tips", [
      "Pakai peti sebagai tameng: peluru berhenti di peti.",
      "Jangan berdiri terlalu dekat: bot membidik dengan lead.",
      "Saat lawan di balik peti, lompat untuk mencari garis tembak.",
    ]),
  );
}

export const stickmanShooterGame: GameDefinition = {
  meta: {
    id: "stickman-shooter",
    name: "Stickman Shooter",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Duel tembak stickman 2D side-scroll: bidik otomatis, lompati peti, menang ronde melawan bot. 100 level campaign lalu endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0 : 0" },
      { key: "timer", label: "TIME", initial: "60" },
      { key: "round", label: "ROUND", initial: "R1" },
      { key: "wins", label: "WINS", initial: "0-0" },
      { key: "hp", label: "HP", initial: "100/100" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Siap" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "fire", label: "Fire", variant: "primary" },
        { id: "jump", label: "Jump" },
      ],
    },
  },
  create({ shell, mainMenu }) {
    return new StickmanShooterGame(shell, mainMenu);
  },
};
