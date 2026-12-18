import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { RtRwScene } from "./scene";

class RtRwGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: RtRwScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new RtRwScene(shell, {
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
      title: "Cara Bermain — RT/RW Simulator",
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
      "Jawab pesan warga selama seminggu sebagai Ketua RT. Jaga kepercayaan, kerukunan, keamanan, dan kas RW.",
      "Sebagian pesan harus diselesaikan di lapangan: berjalanlah ke penanda ! di peta, baru balasannya terbuka.",
    ]),
    section("Kontrol", [
      "Panah atau WASD berjalan di peta RW. Tombol 1–3 (atau ketuk opsi) membalas pesan.",
      "Di HP: stik sentuh untuk berjalan dan tombol Balas untuk opsi pertama.",
      "P/Esc jeda, R main lagi, H bantuan.",
    ]),
    section("Progres", [
      "Skor minggu disimpan sebagai skor kerukunan terbaik di perangkat ini.",
    ]),
  );
}

export const rtRwSimulatorGame: GameDefinition = {
  meta: {
    id: "rt-rw-simulator",
    name: "RT/RW Simulator",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Jadi Ketua RT: jawab pesan grup WA warga, datangi konflik di lapangan, jaga iuran, kerukunan, dan keamanan satu RW fiktif.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "trust", label: "PERCAYA", initial: "60" },
      { key: "harmony", label: "RUKUN", initial: "60" },
      { key: "security", label: "AMAN", initial: "55" },
      { key: "cash", label: "KAS", initial: "Rp500" },
      { key: "msg", label: "PESAN", initial: "1/13" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "respond", label: "Balas", variant: "primary" },
        { id: "hint", label: "Petunjuk", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new RtRwGame(shell);
  },
};
