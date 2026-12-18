import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { SupermarketEmpireScene } from "./scene";

class SupermarketEmpireGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SupermarketEmpireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new SupermarketEmpireScene(shell, { onHelp: () => this.help() });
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
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  cheats(): void {
    this.shell.showCheats({ sections: [] });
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
      "Kelola supermarket: capai TARGET UANG sebelum batas hari habis.",
      "Level 1-100 handcrafted dari versi lama; 101+ adalah generator endless deterministik.",
      "Setiap hari menyita sewa, jadi jaga arus kas dan reputasi.",
    ]),
    section("Toko", [
      "Pelanggan datang membeli satu barang: apel, roti, susu, atau elektronik.",
      "Stok habis atau harga kemahalan membuat pelanggan marah dan reputasi turun.",
      "Reputasi tinggi dan marketing level besar mendatangkan lebih banyak pelanggan.",
      "Stok kembali dengan tombol Stok, harga diatur dengan − / +, rak dan marketing bisa di-upgrade.",
      "Elektronik marginnya besar tetapi stoknya mahal; sembako cepat laku.",
    ]),
    section("Kontrol", [
      "Klik rak atau baris di panel untuk memilih barang; 1-4 memilih langsung.",
      "Kiri/Kanan (A/D) ganti barang, Atas/Bawah (W/S) atur harga.",
      "Space/Enter menambah stok, U upgrade rak, M upgrade marketing.",
      "H bantuan, P/Esc jeda, R ulang level, N lanjut setelah menang.",
      "Layar sentuh: d-pad kiri/kanan pilih barang, atas/bawah atur harga; tombol Stok, Rak, Promo.",
    ]),
    section("Campaign", [
      "Menang membuka level berikutnya dan menyimpan rekor uang.",
      "Progres disimpan di gamespace.v2.supermarket-empire.",
    ]),
  );
}

export const supermarketEmpireGame: GameDefinition = {
  meta: {
    id: "supermarket-empire",
    name: "Supermarket Empire",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Kelola supermarket Anda: stok barang, atur harga, dan layani pelanggan untuk memaksimalkan keuntungan dan reputasi! 100 level handcrafted, lalu endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "money", label: "UANG", initial: "$400" },
      { key: "target", label: "TARGET", initial: "$470" },
      { key: "day", label: "HARI", initial: "1/5" },
      { key: "rep", label: "REP", initial: "55%" },
      { key: "stock", label: "STOK", initial: "34" },
      { key: "best", label: "BEST", initial: "$0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "restock", label: "Stok", variant: "primary" },
        { id: "shelf", label: "Rak" },
        { id: "marketing", label: "Promo" },
      ],
    },
  },
  create({ shell }) {
    return new SupermarketEmpireGame(shell);
  },
};
