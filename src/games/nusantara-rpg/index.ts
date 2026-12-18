import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { NusantaraScene } from "./scene";

class NusantaraGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: NusantaraScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new NusantaraScene(shell, {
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
      title: "Cara Bermain — Nusantara RPG",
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
      "Bicara dengan Tetua desa untuk tahu keluhan Makhluk Hutan Kabut, petik daun obat bila perlu, lalu hadapi makhluk itu di timur.",
      "Menang dengan pertempuran atau diplomasi — keduanya membuka pusaka pertama, lalu Penjaga Kuil Kabut menanti di kuil timur laut.",
    ]),
    section("Jelajah", [
      "Panah/WASD berjalan. Spasi berbicara dengan Tetua saat berada di dekatnya.",
      "Di dialog Tetua: pilih keluhan yang benar (1) untuk membuka jalur diplomasi.",
    ]),
    section("Pertempuran giliran", [
      "Urutan: Jaka (Penjaga) → Raka (Penyerang) → Dara (Pengintai) → Sinta (Penyembuh) → Wulan (Penjelajah) → makhluk.",
      "1 Serang, 2 Jurus Pusaka (butuh Fokus 30), 3 Sembuh (Sinta) atau Daun Obat, 4 Diplomasi (butuh petunjuk Tetua).",
      "Di HP: tombol Serang/Pusaka/Sembuh/Bicara mengikuti menu yang sama.",
      "P/Esc jeda, R main lagi, H bantuan.",
    ]),
    section("Catatan budaya", [
      "Cerita rakyat digambarkan menghormati, tanpa merendahkan entitas sakral mana pun.",
    ]),
  );
}

export const nusantaraRpgGame: GameDefinition = {
  meta: {
    id: "nusantara-rpg",
    name: "Nusantara RPG",
    category: "rpg",
    catLabel: "RPG",
    description:
      "RPG berbasis giliran satu pulau: jelajahi desa dan hutan, bicara dengan Tetua, lalu hadapi Makhluk Hutan Kabut dengan pasukan atau diplomasi.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "party", label: "PASUKAN", initial: "5/5" },
      { key: "mode", label: "MODE", initial: "EXPLORE" },
      { key: "herbs", label: "DAUN", initial: "1" },
      { key: "clue", label: "PETUNJUK", initial: "-" },
      { key: "best", label: "TERBAIK", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "attack", label: "Serang", variant: "primary" },
        { id: "special", label: "Pusaka", variant: "ghost" },
        { id: "heal", label: "Sembuh", variant: "ghost" },
        { id: "talk", label: "Bicara", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new NusantaraGame(shell);
  },
};
