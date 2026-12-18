import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { targetLabel, type ChatLevel } from "./logic";
import { SalahSambungScene } from "./scene";

class SalahSambungGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SalahSambungScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new SalahSambungScene(shell);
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
      title: "Cara Bermain",
      wide: true,
      body: helpBody(this.scene.level),
      actions: [{ label: "Mengerti", variant: "primary" }],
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

function section(title: string, items: string[]): HTMLElement {
  return h(
    "div",
    {},
    h("h3", { text: title }),
    h("ul", {}, items.map((item) => h("li", { text: item }))),
  );
}

function helpBody(level: ChatLevel): HTMLElement {
  return h(
    "div",
    {},
    section("Aturan", [
      "Setiap level adalah satu percakapan chat dengan target ending tertentu.",
      "Pilih salah satu balasan di bagian bawah layar. Pilihanmu bercabang.",
      "Capai ending SELAMAT atau NETRAL sesuai target level untuk membuka level berikutnya.",
      "Ending buruk berarti level gagal: ulangi dan pilih jalur lain.",
      "Level 1-100 adalah kasus terkurasi. Level 101+ masuk mode endless.",
    ]),
    section("Level Saat Ini", [
      `Level ${level.id} - ${level.name}`,
      level.note,
      `Target ending: ${targetLabel(level)}`,
      level.hint ? `Petunjuk: ${level.hint}` : "",
    ].filter(Boolean)),
    section("Kontrol", [
      "Desktop: 1 / 2 pilih balasan, Spasi melewati animasi mengetik, R ulangi level, N lanjut setelah menang, P jeda, Esc menutup dialog.",
      "Mobile: ketuk balasan di layar atau pakai tombol 1 / 2 di pad sentuh.",
      "Help, Pause dan Restart ada di bar atas. Progres tersimpan otomatis.",
    ]),
  );
}

export const salahSambungGame: GameDefinition = {
  meta: {
    id: "salah-sambung",
    name: "Salah Sambung",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Game horor interaktif berbentuk percakapan chat. Hati-hati dengan siapa kamu berbicara, karena beberapa nomor tidak pernah benar-benar 'salah sambung'. 100 kasus terkurasi, lalu endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "best", label: "BEST", initial: "1" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "choice1", label: "1" },
        { id: "choice2", label: "2" },
      ],
    },
  },
  create({ shell }) {
    return new SalahSambungGame(shell);
  },
};
