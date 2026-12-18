import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { MafiaEmpireScene } from "./scene";

class MafiaEmpireGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MafiaEmpireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MafiaEmpireScene(shell, {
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
      title: "Cara Bermain",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Mengerti, Bos!", variant: "primary" }],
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
          cheatAction("time", "+30 detik", () => scene.cheat("time")),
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

function section(title: string, items: string[]): HTMLElement {
  return h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
}

function helpBody(): HTMLElement {
  return h(
    "div",
    {},
    section("Campaign", [
      "Mode campaign berisi 100 level handcrafted, lalu endless dari level 101+.",
      "Setiap level punya target uang/nilai dan batas waktu. Capai target sebelum waktu habis dan sebelum rival menguasai kota.",
      "Beberapa level memakai net worth (kas + nilai aset) sebagai target; lihat chip TARGET dan label NW di papan skor.",
      "Menang membuka level berikutnya dan menyimpan nilai terbaik. Progress tersimpan di gamespace.v2.mafia-empire.",
    ]),
    section("Tujuan", [
      "Bangun kerajaan kriminal dari nol.",
      "Pangkat naik dengan menguasai wilayah: 1 Sindikat Lokal, 3 Keluarga Mafia, 5 Kerajaan Kriminal.",
    ]),
    section("Sumber Daya", [
      "Uang: untuk merekrut, menyuap, dan upgrade.",
      "Preman: meningkatkan pendapatan pasif dan pemerasan.",
      "Pengaruh: didapat dari suap (+10) dan dipakai untuk ekspansi wilayah (-50).",
    ]),
    section("Aksi", [
      "Pemerasan: dapatkan uang cepat; selalu bisa dipakai selama level berjalan.",
      "Rekrut: tambah anggota geng (pendapatan pasif dan pemerasan ikut naik).",
      "Suap: +10 pengaruh.",
      "Upgrade: senjata memperkuat pemerasan, cuci uang memperkuat pendapatan pasif. Harga naik tiap level upgrade.",
      "Ekspansi: bayar biaya level + 50 pengaruh untuk menambah wilayah (maksimal 10).",
    ]),
    section("Rival AI", [
      "Bar rival naik seiring waktu. Makin tinggi skill/aggression, makin cepat.",
      "Setiap wilayah menambah pendapatan (sesuai modifier level) dan memperlambat rival 10% (maksimal 50%).",
      "Jika bar rival penuh sebelum target tercapai, level gagal.",
    ]),
    section("HUD", [
      "LEVEL level campaign · TARGET uang/nilai yang dibutuhkan · TIME sisa waktu.",
      "RIVAL tier dan persentase bar rival · UANG, PREMAN, PENGARUH sumber daya saat ini.",
      "PANGKAT pangkat dari jumlah wilayah · TERBAIK nilai terbaik level ini.",
    ]),
    section("Kontrol", [
      "Klik tombol aksi, atau tekan 1-6: 1 Pemerasan, 2 Rekrut, 3 Suap, 4 Senjata, 5 Cuci Uang, 6 Ekspansi (Spasi = pemerasan).",
      "I hint · H bantuan · C cheat · P/Esc jeda · R ulang · N level berikutnya setelah selesai.",
      "Mobile: tombol aksi di kanvas atau pad bawah (Pemerasan, Rekrut, Suap, Senjata, Cuci, Ekspansi, Hint).",
    ]),
  );
}

export const mafiaEmpireGame: GameDefinition = {
  meta: {
    id: "mafia-empire",
    name: "Mafia Empire",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Bangun organisasi mafia dari kelompok kecil menjadi kerajaan kriminal. Kelola uang, preman, dan pengaruh untuk mendominasi kota. 100 level handcrafted, lalu endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "target", label: "TARGET", initial: "$0" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "rival", label: "RIVAL", initial: "Rookie · 0%" },
      { key: "money", label: "UANG", initial: "$100" },
      { key: "thugs", label: "PREMAM", initial: "2" },
      { key: "influence", label: "PENGARUH", initial: "0" },
      { key: "rank", label: "PANGKAT", initial: "Geng Jalanan" },
      { key: "best", label: "TERBAIK", initial: "—" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "extort", label: "Pemerasan", variant: "primary" },
        { id: "recruit", label: "Rekrut" },
        { id: "bribe", label: "Suap" },
        { id: "weapons", label: "Senjata" },
        { id: "laundering", label: "Cuci" },
        { id: "expand", label: "Ekspansi" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new MafiaEmpireGame(shell);
  },
};
