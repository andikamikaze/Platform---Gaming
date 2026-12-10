import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { BorderDeskScene } from "./scene";

class BorderDeskGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BorderDeskScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BorderDeskScene(shell, {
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
    const session = this.scene.session;
    const inWork = session.phase === "work";
    const toggle = (label: string, on: boolean, action: () => void): HTMLElement =>
      cheatButton(`${label}: ${on ? "ON" : "OFF"}`, () => {
        this.shell.hideDialog("cheats");
        action();
      });
    const once = (label: string, action: () => void): HTMLElement =>
      cheatButton(label, () => {
        this.shell.hideDialog("cheats");
        action();
      });

    const buttons: HTMLElement[] = [
      once("Tambah 15 detik", () => this.scene.addTimeCheat()),
      toggle("Bekukan timer", session.freeze, () => this.scene.toggleFreezeCheat()),
      toggle("Sorot petunjuk", session.hint, () => this.scene.toggleHintCheat()),
      toggle("Tampilkan saran", session.advice, () => this.scene.toggleAdviceCheat()),
      once("Putuskan otomatis", () => this.scene.autoDecideCheat()),
      once("+100 kredit", () => this.scene.addMoneyCheat()),
      toggle("Tanpa denda", session.noPenalty, () => this.scene.toggleNoPenaltyCheat()),
      once("Lewati hari", () => this.scene.skipDayCheat()),
    ];

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          text: inWork
            ? "Cheat aktif menandai shift: skor terbaik tidak disimpan."
            : "Cheat bisa dipakai saat sedang bekerja.",
        }),
        cheatGrid(...buttons),
      ),
    });
  }

  destroy(): void {}
}

function cheatButton(label: string, onClick: () => void): HTMLElement {
  return h("button", { class: "shell-button", type: "button", onclick: onClick }, label);
}

function cheatGrid(...children: HTMLElement[]): HTMLElement {
  const grid = h("div", {}, ...children);
  grid.style.display = "flex";
  grid.style.flexWrap = "wrap";
  grid.style.gap = "8px";
  return grid;
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Tujuan", [
      "Kamu penjaga gerbang negara Brevia. Putuskan siapa boleh masuk berdasarkan buku aturan hari ini.",
    ]),
    section("Cara memeriksa", [
      "Ketuk dokumen di rak untuk membukanya di meja; ketuk lagi untuk menutupnya.",
      "Ketuk kolom dokumen atau foto untuk menandainya saat membandingkan.",
      "Setujui hanya bila semua aturan terpenuhi. Jika ada satu saja pelanggaran, Tolak.",
      "Perhatikan tanggal hari ini, wajah pemohon, dan dokumen yang tidak ada.",
    ]),
    section("Shift harian", [
      "Tiap keputusan benar menambah upah, tiap kesalahan didenda, dan biaya hidup dipotong di akhir hari.",
      "Kredit di bawah 0 berarti permainan berakhir.",
      "Aturan bertambah dan waktu makin ketat setiap hari.",
    ]),
    section("Pintasan", [
      "A setujui · D tolak",
      "1-3 buka/tutup dokumen",
      "B buku aturan · H panduan ini",
      "Spasi lanjut · P jeda · R ulang",
    ]),
    section("Sentuh", [
      "Pad bawah: dokumen, aturan, hint, setujui/tolak.",
      "Panah kiri/kanan memilih dokumen; atas membuka, bawah menutup.",
    ]),
    section("Kampanye", [
      "100 shift terkurasi, lalu mode endless dari hari 101+.",
      "Progres dan skor terbaik disimpan otomatis di gamespace.v2.border-desk.",
    ]),
  );
}

export const borderDeskGame: GameDefinition = {
  meta: {
    id: "border-desk",
    name: "Border Desk",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Periksa dokumen di gerbang perbatasan. Mainkan shift harian: periksa pelamar, bayar biaya hidup, dan bertahan hari demi hari.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "status", label: "STATUS", initial: "SIAP" },
      { key: "day", label: "HARI", initial: "1" },
      { key: "money", label: "KREDIT", initial: "50" },
      { key: "score", label: "SKOR", initial: "0" },
      { key: "time", label: "WAKTU", initial: "—" },
      { key: "apps", label: "PELAMAR", initial: "0/0" },
      { key: "best", label: "TERBAIK", initial: "—" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "approve", label: "Setujui", variant: "primary" },
        { id: "deny", label: "Tolak" },
        { id: "passport", label: "Paspor", variant: "ghost" },
        { id: "permit", label: "Izin", variant: "ghost" },
        { id: "workcard", label: "Kartu", variant: "ghost" },
        { id: "rules", label: "Aturan", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new BorderDeskGame(shell);
  },
};
