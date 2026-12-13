import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { KelolaKosScene } from "./scene";

class KelolaKosGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: KelolaKosScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new KelolaKosScene(shell, {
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
      title: "Cara main Kelola Kos",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Mengerti", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const scene = this.scene;
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheat menandai run ini: progres campaign tidak disimpan.",
      }),
      actions: [
        { label: "+Rp 100 jt", close: false, onClick: () => scene.cheat("money") },
        { label: "Isi semua kamar", close: false, onClick: () => scene.cheat("fill") },
        { label: "Fasilitas maks", close: false, onClick: () => scene.cheat("facilities") },
        { label: "Mood 100%", close: false, onClick: () => scene.cheat("mood") },
        { label: "Menangkan level", close: false, onClick: () => scene.cheat("win") },
      ],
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
    section("Dasar", [
      "Isi kamar → tagih sewa → kembangkan kos.",
      "Ketuk kamar ber-💰 untuk menagih. Kapasitas 3 bulan - kalau penuh, penghuni kesal dan pindah.",
      "Kamar kosong direnovasi dulu, lalu penghuni datang sendiri. Atur tarif lewat 💸 di bawah gedung.",
    ]),
    section("Kembangkan", [
      "▲ Upgrade kamar: +Rp 150 rb/bln per level (biaya ×1,85 per level).",
      "Fasilitas: +4% sewa semua kamar per tingkat. WiFi paling murah - beli duluan.",
      "Naik kelas Kos → Kos Eksklusif → Apartemen, tambah lantai sampai 24 kamar (butuh Paket Ekspansi).",
    ]),
    section("Campaign", [
      "Level 1-100 handcrafted; level 101+ endless.",
      "Target = total pendapatan kumulatif, bukan saldo uang.",
      "Capai target sebelum waktu habis untuk membuka level berikutnya.",
      "Progress campaign tersimpan di perangkat ini (gamespace.v2.kelola-kos).",
    ]),
    section("Jangka panjang", [
      "Renovasi Total (pendapatan siklus ≥ Rp 400 jt) memberi ⭐ permanen untuk bakat & perk.",
      "Waralaba menyetor royalti otomatis; Manajer +40% dan tetap menghasilkan saat offline.",
      "Juara papan mingguan dapat 💵 untuk Boost/Magnet di Toko. Klaim quest & trofi tiap main!",
    ]),
    section("Kontrol", [
      "Ketuk kamar / panel untuk beraksi. Gulir panel dengan roda mouse atau seret.",
      "Panah kiri/kanan ganti tab, panah atas/bawah gulir, angka 1-9 pilih tab.",
      "C tagih semua · + / − atur tarif · R ulangi level · H bantuan · P/Esc pause.",
      "Touch pad: dpad gulir/ganti tab, lalu Tagih, Upg, Renov dan Hint.",
    ]),
  );
}

export const kelolaKosGame: GameDefinition = {
  meta: {
    id: "kelola-kos",
    name: "Kelola Kos",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Dari satu kamar sampai gedung 4 lantai: tagih sewa, renovasi, upgrade fasilitas, dan jaga penghuni tetap senang. 100 level handcrafted + endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "target", label: "TARGET", initial: "Rp 0 / Rp 4,75 jt" },
      { key: "time", label: "TIME", initial: "1:00" },
      { key: "best", label: "BEST", initial: "Lv 1" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "collect", label: "💰 Tagih" },
        { id: "upgrade", label: "▲ Upg" },
        { id: "renovate", label: "🔨 Renov" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new KelolaKosGame(shell);
  },
};
