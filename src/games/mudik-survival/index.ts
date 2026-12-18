import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { MudikSurvivalScene } from "./scene";

class MudikGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MudikSurvivalScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MudikSurvivalScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.help(),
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
      title: "Cara Bermain — Mudik Survival",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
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
    section("Tujuan", [
      "Pilih kendaraan dan tujuan emosionalmu, lalu tempuh 10 leg sampai kampung halaman.",
      "Tiap leg pilih: jalan terus, jalur tikus, tol, atau istirahat. Kejadian acak mengubah sumber daya.",
    ]),
    section("Sumber daya", [
      "Bensin, makanan, uang, stamina, dan mood keluarga. Habis berarti perjalanan gagal.",
      "Skor akhir dari sisa sumber daya + bonus tujuanmu.",
    ]),
    section("Kontrol", [
      "Ketuk kartu/tombol atau tekan 1–4. P/Esc jeda, R main lagi, H bantuan.",
    ]),
    section("Progres", [
      "Selesai mudik membuka Bus; skor 300+ membuka Kereta.",
    ]),
  );
}

export const mudikSurvivalGame: GameDefinition = {
  meta: {
    id: "mudik-survival",
    name: "Mudik Survival",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Roguelike perjalanan pulang kampung: pilih kendaraan dan rute, kelola bensin, makanan, stamina, dan mood keluarga sampai tiba.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: true,
    pixelArt: true,
    hud: [
      { key: "pos", label: "LEG", initial: "-" },
      { key: "fuel", label: "BENSIN", initial: "-" },
      { key: "food", label: "MAKAN", initial: "-" },
      { key: "stamina", label: "STAMINA", initial: "-" },
      { key: "money", label: "UANG", initial: "-" },
      { key: "best", label: "TERBAIK", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "lanjut", label: "Jalan", variant: "primary" },
        { id: "pintasan", label: "Tikus", variant: "ghost" },
        { id: "tol", label: "Tol", variant: "ghost" },
        { id: "istirahat", label: "Istirahat", variant: "ghost" },
        { id: "bekal", label: "Bekal", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new MudikGame(shell);
  },
};
