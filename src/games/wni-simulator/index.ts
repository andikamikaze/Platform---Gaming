import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { WniScene } from "./scene";

class WniGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: WniScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new WniScene(shell, {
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

  menu() {
    const hasLife = this.scene.session.phase !== "create";
    return {
      eyebrow: "Life Sim",
      title: "WNI Simulator",
      tagline: "Satu kehidupan warga Indonesia: dari bayi di Posyandu, sekolah dan kuliah, sampai 46 pekerjaan dewasa — diakhiri Life Report dan Life Grade.",
      badges: ["Bab 0 (0–25)", "46 Pekerjaan", "Life Grade S–E"],
      actions: [
        ...(hasLife
          ? [
              {
                id: "continue",
                label: "Lanjutkan Kehidupan",
                hint: `Usia ${this.scene.session.life.ageYears} · Bab ${this.scene.session.life.phase === "bab0" ? "0" : this.scene.session.life.phase === "adult" ? "Dewasa" : "Report"}`,
                primary: true,
                onSelect: () => {},
              },
            ]
          : []),
        { id: "start-l", label: "Mulai: Laki-laki", hint: "Kelahiran di kelurahan fiktif", primary: !hasLife, onSelect: () => this.scene.session.startLife("L") },
        { id: "start-p", label: "Mulai: Perempuan", hint: "Kelahiran di kelurahan fiktif", primary: false, onSelect: () => this.scene.session.startLife("P") },
        { id: "help", label: "Cara Bermain", keepOpen: true, onSelect: () => this.help() },
      ],
    };
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "Cara Bermain — WNI Simulator",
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
      "Jalani satu kehidupan dari bayi sampai meninggal. Bab 0 (0–25) membentuk atributmu; Bab 1–6 dewasa membuka 46 pekerjaan dan usaha.",
      "Di akhir hidup, Life Report 14 modul dan Life Grade S–E merangkum seluruh pilihanmu.",
    ]),
    section("Bab 0", [
      "Mainkan hari-hari terpilih: makan, tidur, posyandu, bermain, belajar, ujian, organisasi, lalu lompat ke milestone usia berikutnya.",
      "Sebagai bayi/balita kamu dikendalikan langsung; orang tua mendampingi aksi pengasuhan.",
    ]),
    section("Dewasa (26+)", [
      "Bab terbuka berurutan: bertahan & mandiri, kerja bergerak, kuliner, usaha/jasa, produsen, lalu warga berlisensi. Selesaikan gate tiap bab untuk membuka berikutnya.",
      "Tiap hari dewasa membayar biaya hidup (sewa + makan/transport); kekurangan menjadi utang berbunga.",
      "Bab 2: jaga kondisi kendaraan dengan Servis. Bab 3: Beli Bahan lalu Masak/Saji. Bab 4: Restok lalu Layani. Bab 5: siklus Musim Lahan tanam→panen. Bab 6: urus KK/BPJS/Pajak (SIM & KTP dari Bab 0) sebelum karier berlisensi.",
      "Pilih pekerjaan harian (Q/E mengganti bab yang terbuka). Setiap pekerjaan adalah shift multi-tahap: klik pekerjaan yang sama berulang kali sampai selesai dan dibayar.",
      "Istirahat untuk memulihkan energi (shift berjalan batal), dan Lanjut Tahun untuk menua.",
      "Kesehatan dan stres memengaruhi panjang umurmu.",
    ]),
    section("Kontrol", [
      "Panah/WASD berjalan di hub, angka memilih aksi, Spasi aksi pertama.",
      "Di HP: stik untuk berjalan, tombol Aksi/Istirahat/Tahun.",
      "P/Esc jeda, R ulang dari lahir, H bantuan. Progres tersimpan otomatis tiap hari terpilih.",
    ]),
  );
}

export const wniSimulatorGame: GameDefinition = {
  meta: {
    id: "wni-simulator",
    name: "WNI Simulator",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Satu kehidupan warga Indonesia dari kelahiran sampai meninggal: Bab 0 tumbuh kembang 0–25, lalu 46 pekerjaan dewasa dalam satu ekonomi dan satu save.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "age", label: "USIA", initial: "-" },
      { key: "phase", label: "FASE", initial: "-" },
      { key: "money", label: "UANG", initial: "Rp0" },
      { key: "energy", label: "ENERGI", initial: "80" },
      { key: "health", label: "SEHAT", initial: "80" },
      { key: "stress", label: "STRES", initial: "10" },
      { key: "best", label: "TERBAIK", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "act", label: "Aksi", variant: "primary" },
        { id: "rest", label: "Istirahat", variant: "ghost" },
        { id: "year", label: "Tahun+1", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new WniGame(shell);
  },
};
