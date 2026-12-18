import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { CheatKey } from "./session";
import { EscapeRoomScene } from "./scene";

const CHEATS: { key: CheatKey | "autofill"; label: string }[] = [
  { key: "clues", label: "Semua petunjuk" },
  { key: "order", label: "Buka urutan" },
  { key: "items", label: "Semua item" },
  { key: "unlock", label: "Buka semua wadah" },
  { key: "code", label: "Lihat kode" },
  { key: "autofill", label: "Isi keypad otomatis" },
  { key: "ap", label: "AP penuh" },
  { key: "win", label: "Menang instan" },
];

class EscapeRoomGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: EscapeRoomScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new EscapeRoomScene(shell, {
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
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    this.shell.showCheats(() => {
      const playing = this.scene.session.phase === "play";
      return {
        note: "Bantuan saat terjebak \u2014 kecuali kode, semua tetap memakai AP. Cheat menandai level: skor terbaik tidak disimpan.",
        sections: [
          cheatSection(
            "cheats",
            "Cheats",
            CHEATS.map((cheat) =>
              cheatAction(cheat.key, cheat.label, () => this.scene.cheat(cheat.key), {
                disabled: !playing,
              }),
            ),
          ),
        ],
      };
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
    section("Desktop", [
      "Klik objek atau ← → untuk memilih, Enter memeriksa.",
      "I paksa periksa · U pakai item · K keypad · N catatan.",
      "E akhiri giliran · R ulang · H bantuan · C cheat · P jeda.",
    ]),
    section("Sentuhan", [
      "Gunakan pad bawah: prev / aksi / next / item / pad / catatan / giliran / hint.",
      "Semua informasi ada di bar atas; ketuk ikon untuk Help, Cheats, Pause, Restart, Exit.",
      "Bar inventaris dan progres petunjuk ada di bawah ruangan.",
    ]),
    section("Aturan", [
      "Kumpulkan empat digit petunjuk, lalu buka pintu lewat keypad sebelum giliran habis.",
      "Petunjuk tersembunyi di jam, buku, bunga, poster dan wadah terkunci; baca di Catatan.",
      "Kunci ada di karpet/sofa/sampah. Obeng, linggis dan senter UV dari wadah.",
      "Urutan petunjuk tersimpan di lukisan atau wadah tertentu.",
      "Ruangan bertema punya teka-teki: selesaikan dulu untuk membuka petunjuknya.",
      "Setiap aksi memakai 1 AP; salah kode −2 AP. Tombol Akhiri memulihkan AP.",
    ]),
    section("Kampanye", [
      "100 ruangan terkurasi, lalu mode endless dari level 101+.",
      "Progres dan skor terbaik disimpan otomatis di gamespace.v2.escape-room.",
    ]),
  );
}

export const escapeRoomGame: GameDefinition = {
  meta: {
    id: "escape-room",
    name: "Escape Room",
    category: "adventure",
    catLabel: "Adventure",
    description:
      "Ruang terkunci dengan kode acak — kumpulkan petunjuk dan keluar sebelum giliran habis.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "room", label: "RUANGAN", initial: "-" },
      { key: "round", label: "RONDE", initial: "1/30" },
      { key: "ap", label: "AP", initial: "3" },
      { key: "best", label: "BEST", initial: "—" },
      { key: "time", label: "WAKTU", initial: "0:00" },
      { key: "status", label: "STATUS", initial: "SIAP" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "prev", label: "PREV" },
        { id: "act", label: "AKSI", variant: "primary" },
        { id: "next", label: "NEXT" },
        { id: "item", label: "ITEM" },
        { id: "pad", label: "PAD" },
        { id: "notes", label: "CAT" },
        { id: "end", label: "GILIRAN" },
        { id: "hint", label: "HINT", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new EscapeRoomGame(shell);
  },
};
