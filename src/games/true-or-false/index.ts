import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceAction, RaceState } from "../../core/rooms/race-room";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { LIVES, TOTAL, type TfQuestion } from "./logic";
import { CAMPAIGN_LEVELS, QUESTION_BANK } from "./levels";
import { TrueOrFalseScene } from "./scene";

class TrueOrFalseGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TrueOrFalseScene;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new TrueOrFalseScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    if (room) {
      this.scene.session.enableOnline(
        room as RoomContext<RaceState<TfQuestion, boolean>, RaceAction<boolean>>,
      );
    }
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.scene.session.startOnline();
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

  cheats(): void {
    if (this.scene.session.onlineMode) {
      this.shell.showCheats({
        note: "Cheats are disabled in online rooms.",
        sections: [
          cheatSection("online", "Online", [
            cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
          ]),
        ],
      });
      return;
    }
    this.shell.showCheats(() => {
      const cheats = this.scene.cheats;
      const playing = this.scene.phase !== "over";
      return {
        note: "Rekor level tidak dicatat selama cheat dipakai.",
        sections: [
          cheatSection("toggles", "Cheats", [
            cheatToggle("reveal", "Bocorkan jawaban", cheats.reveal, () =>
              this.scene.toggleCheat("reveal"),
            ),
            cheatToggle("freeze", "Bekukan waktu", cheats.freeze, () =>
              this.scene.toggleCheat("freeze"),
            ),
            cheatToggle("lives", "Nyawa tak terbatas", cheats.lives, () =>
              this.scene.toggleCheat("lives"),
            ),
            cheatToggle("auto", "Auto-jawab benar", cheats.auto, () =>
              this.scene.toggleCheat("auto"),
            ),
          ]),
          cheatSection("actions", "Aksi", [
            cheatAction(
              "skip",
              "Lewati soal ini (tanpa poin)",
              () => {
                this.shell.hideDialog("cheats");
                this.scene.skipQuestion();
              },
              { disabled: !playing },
            ),
            cheatAction(
              "hint",
              "Hint jawaban",
              () => {
                this.shell.hideDialog("cheats");
                this.scene.hint();
              },
              { disabled: !playing },
            ),
          ]),
        ],
      };
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.scene.session.destroyOnline();
  }
}

function section(title: string, items: string[]): HTMLElement {
  return h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
}

function helpBody(): HTMLElement {
  return h(
    "div",
    {},
    section("Tujuan", [
      `Jawab BENAR (fakta) atau SALAH (mitos) untuk tiap pernyataan.`,
      `Selesaikan ${TOTAL} soal dalam satu level untuk naik ke level berikutnya.`,
    ]),
    section("Aturan", [
      `Kamu punya ${LIVES} nyawa. Jawaban salah atau kehabisan waktu mengurangi satu nyawa.`,
      "Nyawa habis = permainan berakhir. Jawaban benar menambah skor.",
      "Waktu per soal: 10 detik di level awal, turun sampai 6 detik di level tinggi.",
      "Setiap jawaban dilengkapi penjelasan singkat - menang sambil belajar.",
    ]),
    section("Level", [
      `Level 1-${CAMPAIGN_LEVELS} adalah campaign terkurasi: tiap level berisi ${TOTAL} soal (5 fakta + 5 mitos) dengan tema dan kesulitan naik.`,
      `Level ${CAMPAIGN_LEVELS + 1}+ masuk mode endless: soal di-generate deterministik dari bank ${QUESTION_BANK.length} soal.`,
      "Selesaikan level untuk membuka level berikutnya. Progres campaign tersimpan otomatis.",
    ]),
    section("Kontrol", [
      "Desktop: klik tombol, atau T / panah kiri = benar, F / panah kanan = salah, Spasi / Enter = lanjut.",
      "H bantuan, C cheat, P jeda, R ulang, Esc tutup panel.",
      "Mobile: gunakan tombol BENAR / SALAH / Lanjut / Hint di pad bawah papan.",
    ]),
    section("Cheat", [
      "Cheat tersedia untuk latihan. Saat cheat dipakai, level tidak dicatat sebagai rekor.",
      "Waktu ikut berhenti saat panel mana pun dibuka - aman membaca bantuan di tengah soal.",
    ]),
  );
}

export const trueOrFalseGame: GameDefinition = {
  meta: {
    id: "true-or-false",
    name: "True or False",
    category: "trivia",
    catLabel: "Trivia",
    description: "Fakta atau mitos? 100 level campaign terkurasi, lalu endless dari level 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    pixelArt: true,
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "question", label: "QUESTION", initial: `1/${TOTAL}` },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "lives", label: "LIVES", initial: String(LIVES) },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "Jawab sekarang" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "true", label: "BENAR", variant: "primary" },
        { id: "false", label: "SALAH", variant: "ghost" },
        { id: "next", label: "Lanjut", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new TrueOrFalseGame(shell, room);
  },
};
