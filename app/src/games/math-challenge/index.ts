import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { LIVES, TARGET, TIME_LIMIT } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MathChallengeScene } from "./scene";

class MathChallengeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MathChallengeScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MathChallengeScene(shell, {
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
    const cheat = (label: string, action: () => void): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("cheats");
            action();
          },
        },
        label,
      );

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Practice helpers. Assisted runs still unlock levels, but do not count for the best score.",
        }),
        h(
          "div",
          { class: "shell-overlay-actions" },
          cheat("Hint / reveal answer", () => this.scene.hint()),
          cheat("+10 seconds on this question", () => this.scene.addTimeCheat()),
          cheat("Auto-answer this question", () => this.scene.solveCheat()),
        ),
      ),
    });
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
    section("Tujuan", [
      `Selesaikan ${TARGET} soal aritmetika dalam satu level untuk naik ke level berikutnya.`,
      `Setiap level adalah paket 10 soal terkurasi dengan ${LIVES} nyawa dan ${TIME_LIMIT} detik per soal.`,
    ]),
    section("Aturan", [
      "Jawaban benar menambah skor 10 poin plus bonus kecepatan sesuai sisa waktu.",
      "Jawaban salah atau kehabisan waktu mengurangi satu nyawa.",
      "Nyawa habis = level gagal. Selesaikan 10 soal = level tuntas dan level berikutnya terbuka.",
    ]),
    section("Level", [
      `Level 1-${CAMPAIGN_LEVELS} adalah campaign handcrafted dari penjumlahan dasar sampai operasi campuran besar.`,
      `Level ${CAMPAIGN_LEVELS + 1}+ masuk mode endless: soal di-generate deterministik dari nomor level.`,
      "Progres campaign dan skor terbaik tersimpan otomatis di perangkat ini.",
    ]),
    section("Kontrol", [
      "Desktop: klik jawaban atau tekan 1-4.",
      "H bantuan, C cheat, P / Esc pause, R ulang, Spasi / Enter lanjut setelah jawaban.",
      "Mobile: ketuk salah satu dari empat jawaban; pad bawah punya Hint dan Lanjut.",
    ]),
    section("Cheat", [
      "Hint, tambah waktu, dan auto-jawab tersedia untuk latihan.",
      "Waktu berhenti saat panel bantuan/cheat/pause terbuka - aman membaca di tengah soal.",
    ]),
  );
}

export const mathChallengeGame: GameDefinition = {
  meta: {
    id: "math-challenge",
    name: "Math Challenge",
    category: "educational",
    catLabel: "Educational",
    description: "Beat the clock: solve 10 arithmetic questions with 3 lives. 100 handcrafted levels, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "question", label: "QUESTION", initial: `1/${TARGET}` },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "lives", label: "LIVES", initial: String(LIVES) },
      { key: "time", label: "TIME", initial: `${TIME_LIMIT}s` },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "Jawab sekarang" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "next", label: "Lanjut", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new MathChallengeGame(shell);
  },
};
