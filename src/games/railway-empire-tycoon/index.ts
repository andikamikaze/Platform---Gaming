import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { RailwayEmpireTycoonScene } from "./scene";

class RailwayEmpireTycoonGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: RailwayEmpireTycoonScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new RailwayEmpireTycoonScene(shell, {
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
      title: "Cara Bermain - Railway Empire Tycoon",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Mengerti", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    this.shell.showCheats({
      note: "Cheat menandai level tidak sah - progres campaign tidak terbuka.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("money", "+$500", () => this.scene.cheatMoney()),
          cheatAction("win", "Selesaikan level", () => this.scene.cheatWin(), { variant: "primary" }),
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
    section("Tujuan", [
      "Hubungkan semua kota dengan rel, lalu pastikan sisa anggaran minimal sebesar target level.",
      "Campaign berisi 100 level handcrafted; setelah level 100 lanjut endless 101+ dengan generator seeded.",
    ]),
    section("Cara Main", [
      "Klik sel kosong yang bersebelahan dengan kota atau rel yang sudah ada untuk membangun rel.",
      "Setiap rel berbiaya $100. Kota menjadi persimpangan gratis - manfaatkan untuk menghemat rel.",
      "Sel air/batu (biru gelap) tidak bisa dibangun.",
      "HUD: ANGGARAN = kas saat ini, TARGET = sisa minimal, KOTA = kota terhubung, SISA = dana yang masih boleh dibelanjakan.",
      "Menang jika semua kota terhubung dan sisa anggaran >= target. Gagal jika anggaran habis atau target tidak mungkin tercapai.",
    ]),
    section("Kontrol", [
      "Klik sel di peta: kursor pindah ke sel itu dan rel langsung dibangun bila sel valid.",
      "Panah / WASD memindah kursor, Enter atau Spasi membangun rel di kursor.",
      "Bar BANGUN REL di bawah peta juga membangun di posisi kursor.",
      "Frame kursor hijau = boleh dibangun, merah = tidak bisa, abu-abu = level selesai.",
      "Pad sentuh: arah untuk memindah kursor, Bangun untuk membangun.",
      "R ulangi level, H bantuan, C cheat, P jeda, B tampilkan/sembunyikan pad.",
    ]),
    section("Campaign & Progres", [
      "Progres disimpan di namespace gamespace.v2.railway-empire-tycoon.",
      "Menang membuka level berikutnya. Level 100 membuka endless 101+.",
    ]),
    section("Tips", [
      "Rencanakan jalur utama lebih dulu; rel buntu membuang anggaran.",
      "Target tiap level dihitung dari solusi Steiner optimal, jadi selalu ada jalur yang cukup.",
      "Kota di tengah rute bisa menjadi persimpangan gratis - jangan membangun rel di sekitarnya.",
    ]),
  );
}

export const railwayEmpireTycoonGame: GameDefinition = {
  meta: {
    id: "railway-empire-tycoon",
    name: "Railway Empire Tycoon",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Bangun jaringan perkeretaapian untuk menghubungkan semua kota. Setiap rel memakan biaya. Hubungkan semua kota sebelum kehabisan anggaran! 100 level handcrafted, lalu endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "scenario", label: "SKENARIO", initial: "-" },
      { key: "budget", label: "ANGGARAN", initial: "$0" },
      { key: "target", label: "TARGET SISA", initial: "$0" },
      { key: "cities", label: "KOTA", initial: "0/0" },
      { key: "tracks", label: "REL", initial: "0" },
      { key: "remaining", label: "SISA", initial: "$0" },
      { key: "best", label: "PROGRES", initial: "Lv 1" },
    ],
    pad: {
      dpad: true,
      actions: [{ id: "build", label: "Bangun", variant: "primary" }],
    },
  },
  create({ shell }) {
    return new RailwayEmpireTycoonGame(shell);
  },
};
