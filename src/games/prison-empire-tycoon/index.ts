import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { PrisonEmpireScene } from "./scene";

class PrisonEmpireGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PrisonEmpireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PrisonEmpireScene(shell, {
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
      title: "Cara Bermain Prison Empire",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Mengerti", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const scene = this.scene;
    this.shell.showCheats({
      note: "Cheat menandai level ini; progres campaign tidak disimpan.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("money", "+$1.000", () => scene.cheat("money")),
          cheatAction("cells", "+3 sel", () => scene.cheat("cells")),
          cheatAction("guards", "+2 penjaga", () => scene.cheat("guards")),
          cheatAction("win", "Menang instan", () => scene.cheat("win"), { variant: "primary" }),
        ]),
      ],
    });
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
    section("Campaign", [
      "Mode campaign: 100 level handcrafted, lalu level 101+ endless (generator seeded).",
      "Setiap level punya target uang dan batas hari. Capai target sebelum hari habis untuk membuka level berikutnya.",
      "Kalah atau kehabisan hari? Ulangi level yang sama. Progres tersimpan di level yang sudah terbuka.",
    ]),
    section("Tujuan", [
      "Kelola penjara agar tetap menguntungkan dan aman sampai target uang tercapai.",
    ]),
    section("Aturan", [
      "Bangun Sel untuk menampung lebih banyak tahanan dan menambah pendapatan harian.",
      "Rekrut Penjaga untuk menjaga keamanan. Kurang penjaga berakibat denda $100 dan kepuasan turun.",
      "Perbaiki Makanan untuk menaikkan kepuasan tahanan (+15). Pendapatan bergantung pada kepuasan.",
      "Hari Berikutnya memproses pendapatan, kejadian harian, dan pengecekan target.",
      "AI Inspektur (chip AI INSPEKTUR: S = skill, A = aggression) dan modifier level memengaruhi insiden harian: inspeksi, kerusuhan, atau donasi.",
    ]),
    section("Modifier Level", [
      "incomeMul: pengali pendapatan harian.",
      "costMul: pengali biaya bangun sel, rekrut penjaga, dan perbaiki makanan.",
      "eventBias: menambah peluang insiden harian.",
    ]),
    section("Kontrol", [
      "Klik tombol aksi atau tekan 1 bangun sel, 2 rekrut penjaga, 3 makanan, 4/Enter hari berikutnya.",
      "Touch pad: empat tombol aksi. H bantuan, C cheat, P jeda, R ulangi, Esc menutup dialog.",
    ]),
    section("Progres", [
      "Progres disimpan di gamespace.v2.prison-empire-tycoon; key legacy diabaikan.",
      "Menang adil membuka level berikutnya; level 100 membuka endless 101+.",
    ]),
  );
}

export const prisonEmpireTycoonGame: GameDefinition = {
  meta: {
    id: "prison-empire-tycoon",
    name: "Prison Empire",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Bangun dan kelola penjara Anda: bangun sel, rekrut penjaga, jaga kepuasan tahanan, dan capai target uang. 100 level handcrafted, lalu endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "day", label: "HARI", initial: "1/12" },
      { key: "target", label: "TARGET", initial: "$1300" },
      { key: "best", label: "BEST", initial: "$0" },
      { key: "money", label: "UANG", initial: "$1000" },
      { key: "cells", label: "SEL", initial: "3" },
      { key: "guards", label: "PENJAGA", initial: "1" },
      { key: "security", label: "KEAMANAN", initial: "20%" },
      { key: "happiness", label: "KEPUASAN", initial: "80%" },
      { key: "ai", label: "AI INSPEKTUR", initial: "S5 A5" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "build-cell", label: "Sel" },
        { id: "hire-guard", label: "Penjaga" },
        { id: "upgrade-food", label: "Makanan" },
        { id: "next-day", label: "Hari +", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new PrisonEmpireGame(shell);
  },
};
