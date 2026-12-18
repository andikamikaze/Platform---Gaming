/*
 * Stickman Shooter - 2D side-scrolling shoot duel migrated from
 * Gaming/stickman-shooter.js. The campaign keeps the legacy 100 handcrafted
 * levels and the endless generator for 101+, with progress stored under
 * gamespace.v2.stickman-shooter.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance, GameMenuData, MainMenuHost } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { StickmanShooterScene } from "./scene";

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

  newGame(): void {
    this.scene.newGame();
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
        ]),
        cheatSection("display", "Tampilan", [
          cheatToggle("reduce-fx", "Kurangi efek getar", this.scene.reduceEffects, () => this.scene.toggleReducedFx()),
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
    section("Tujuan", [
      "Habiskan HP lawan dan menangkan ronde sesuai target level (1-3 ronde).",
      "Kampanye 100 level handcrafted; setelah itu endless 101+ dengan arena generator.",
      "Waktu ronde terbatas: jika habis, HP terbanyak menang; seri berarti ronde diulang.",
    ]),
    section("Kontrol Desktop", [
      "A/D atau panah kiri/kanan: gerak \u00b7 W/panah atas: lompat.",
      "S/panah bawah (tahan): crouch \u00b7 X: prone (tekan lagi untuk berdiri).",
      "G: granat \u00b7 Shift: dash \u00b7 Spasi/J atau klik kiri di arena: tembak.",
      "Bidik otomatis ke lawan; gerakkan mouse di arena untuk bidik manual sesaat.",
      "H bantuan \u00b7 C cheat \u00b7 P/Esc jeda \u00b7 R ulang \u00b7 B tampilkan pad sentuh \u00b7 M suara \u00b7 K kurangi efek getar.",
    ]),
    section("Kontrol Mobile", [
      "Pad sentuh: stik arah (bawah = crouch), LOMPAT, TEMBAK, PRONE, GRENADE, dan DASH.",
      "Tahan arah sambil menembak didukung (multi-touch).",
    ]),
    section("Aturan", [
      "Peti menahan peluru dan bisa hancur. Lompati peti tinggi lalu tembak dari udara.",
      "Senjata: pistol, rifle, shotgun. Amunisi habis \u2192 reload otomatis.",
      "Peti hancur kadang menjatuhkan senjata atau item: medkit (+25 HP), shield 3 detik, rapid fire 5 detik.",
      "Tembakan ke kepala = headshot, damage 2\u00d7.",
      "Granat: 2 per ronde, ledakan radius besar \u2014 kena diri sendiri juga.",
      "Dash: dorongan cepat dengan cooldown singkat, cocok untuk menghindar.",
      "Tiap level kelipatan 10 adalah BOSS: HP bot 180 dan lebih agresif.",
      "Crouch/prone mengecilkan hitbox dan memperlambat gerak: prone paling rendah tapi paling lambat.",
      "Lompat selalu berdiri dulu; stance hanya berlaku saat menyentuh tanah.",
      "Giliran awal: tiap ronde diundi siapa yang boleh bergerak duluan selama 1,3 detik.",
      "Modifier level: botFirst (bot jalan duluan), toughCrates (peti lebih tebal), noInitiative (tanpa giliran awal), doubleDamage, fastBot, noPickups.",
      "Kampanye: menang membuka level berikutnya; progres dan rekor per level tersimpan otomatis.",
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
        { id: "prone", label: "Prone" },
        { id: "grenade", label: "Grenade" },
        { id: "dash", label: "Dash" },
      ],
    },
  },
  create({ shell, mainMenu }) {
    return new StickmanShooterGame(shell, mainMenu);
  },
};
