import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceAction, RaceState } from "../../core/rooms/race-room";
import { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene } from "../../shell/RaceQuizScene";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { LIVES, TARGET, TIME_LIMIT, type MathQuestion } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MATH_ADAPTER, MATH_RACE } from "./online";
import { MathChallengeScene } from "./scene";

class MathChallengeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MathChallengeScene | null;
  private readonly race: RaceQuizGame<MathQuestion, number> | null;
  private readonly raceScene: RaceQuizScene<MathQuestion, number> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      this.race = new RaceQuizGame(
        room as RoomContext<RaceState<MathQuestion, number>, RaceAction<number>>,
        MATH_RACE,
        MATH_ADAPTER,
      );
      this.raceScene = new RaceQuizScene(shell, this.race);
      this.scenes = [this.raceScene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new MathChallengeScene(shell, {
        onHelp: () => this.help(),
        onCheats: () => this.cheats(),
      });
      this.scenes = [this.scene];
    }
  }

  startRoom(): void {
    this.race?.start();
  }

  pause(paused: boolean): void {
    if (this.raceScene) this.raceScene.setPaused(paused);
    else this.scene?.setPaused(paused);
  }

  restart(): void {
    if (this.race) this.race.rematch();
    else this.scene?.restartLevel();
  }

  newGame(): void {
    if (this.race) return;
    this.scene?.newGame();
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
    if (this.race) {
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
    const scene = this.scene;
    if (!scene) return;
    const cheat = (id: string, label: string, action: () => void) =>
      cheatAction(id, label, () => {
        this.shell.hideDialog("cheats");
        action();
      });

    this.shell.showCheats({
      note: "Practice helpers. Assisted runs still unlock levels, but do not count for the best score.",
      sections: [
        cheatSection("actions", "Actions", [
          cheat("hint", "Hint / reveal answer", () => scene.hint()),
          cheat("time", "+10 seconds on this question", () => scene.addTimeCheat()),
          cheat("solve", "Auto-answer this question", () => scene.solveCheat()),
        ]),
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    if (this.race || !this.scene) {
      return {
        level: 1,
        disabled: true,
        hint: "Levels are not available in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.race?.destroy();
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
    section("Online", [
      "Di room, semua pemain mendapat soal yang sama dan menjawab sekali per ronde.",
      "Host menilai jawaban; skor tampil setelah reveal. Pemain dengan poin terbanyak menang.",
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
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    pixelArt: true,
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
  create({ shell, room }) {
    return new MathChallengeGame(shell, room);
  },
};
