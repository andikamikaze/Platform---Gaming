import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { PemimpinScene } from "./scene";

class PemimpinNusantaraGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PemimpinScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PemimpinScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onLevel: () => this.levelSelect(),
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
      title: "Cara bermain",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Mulai bermain", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    this.shell.showCheats(() => ({
      note: "Cheat menandai pemain di log. Skor terbaik tetap dihitung seperti legacy.",
      sections: [
        cheatSection("cheats", "Cheat", [
          cheatAction("boost", "Isi +20 semua indikator", () => {
            this.scene.boostCheat();
            this.shell.hideDialog("cheats");
          }),
          cheatAction("money", "Tambah dana logistik +30", () => {
            this.scene.moneyCheat();
            this.shell.hideDialog("cheats");
          }),
          cheatAction("shield", "Perisai: abaikan efek negatif berikutnya", () => {
            this.scene.shieldCheat();
            this.shell.hideDialog("cheats");
          }),
          cheatToggle("numbers", "Tampilkan angka efek", this.scene.numbersOn, () =>
            this.scene.toggleNumbersCheat(),
          ),
          cheatToggle("hint", "Sorot opsi terbaik", this.scene.hinting, () =>
            this.scene.toggleHintCheat(),
          ),
        ]),
      ],
    }));
  }

  /** Legacy setup dialog: jump to any campaign level. */
  levelSelect(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    const current = this.scene.session.levelNum;
    const unlocked = this.scene.session.progress.unlockedLevel;
    const input = h("input", {
      type: "number",
      min: "1",
      max: "9999",
      value: String(current),
      "aria-label": "Nomor level",
      style:
        "width:90px;padding:6px 8px;border-radius:0;border:2px solid currentColor;background:Canvas;color:CanvasText;font:inherit",
    });
    const jump = (level: number): void => this.scene.jumpToLevel(Math.min(9999, Math.max(1, Math.floor(level))));
    const quick = (delta: number): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => jump((Number(input.value) || current) + delta),
        },
        delta > 0 ? `+${delta}` : String(delta),
      );
    const body = h(
      "div",
      {},
      h("p", { text: `Level campaign: 1-100 handcrafted, 101+ endless generator. Terbuka: L${unlocked}.` }),
      h(
        "div",
        { style: "display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0" },
        quick(-10),
        quick(-1),
        input,
        quick(1),
        quick(10),
      ),
      h(
        "button",
        { class: "shell-button primary", type: "button", onclick: () => jump(Number(input.value) || current) },
        "Mulai level ini",
      ),
    );
    this.shell.showDialog("level", { title: "Pilih level", body });
  }

  destroy(): void {}

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }
}

function section(title: string, items: string[]): HTMLElement {
  return h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
}

function helpBody(): HTMLElement {
  return h(
    "div",
    {},
    section("Dasar", [
      "Kamu memimpin wilayah dari Ketua RT sampai Presiden. Satu jabatan = 24-36 giliran (1 giliran = 1 bulan).",
      "3 tab: Meja Kerja (keputusan), Aspirasi & Medsos (keluhan warga), Jajaran Bawahan (delegasi & mutasi).",
      "Tiap giliran pilih 1 dari 3 kebijakan. Jaga 5 indikator: Kepercayaan, Kas, Stabilitas, Kesejahteraan, Integritas. Salah satu menyentuh 0 = gagal.",
      "Aspirasi: keluhan punya urgensi & timer 3 giliran. Diabaikan akan viral dan Kepercayaan turun. Respon cepat atau disposisi ke staf; salah staf memicu penyelewengan.",
      "Bawahan: mulai Lurah/Camat kamu mengangkat tim. Atribut: Kompetensi, Loyalitas, Integritas.",
      "Musrenbang: awal jabatan, bagi 100% anggaran ke Infrastruktur, Bansos, Keamanan, Gaji pegawai.",
      "Sidak: 2 aksi per giliran, Kas -2, Per +4, Stb -3, memadamkan viral.",
      "Khusus Presiden — tab Kenegaraan: APBN 5 domain (Ekonomi, Pendidikan, Kesehatan, Infrastruktur, Energi), subsidi, kabinet menteri, diplomasi 3 negara tetangga fiktif, dan krisis yang harus ditangani giliran demi giliran. Indikator Ekonomi hanya aktif di tier ini.",
      "Kunjungan Presiden (V atau Sidak di tier Presiden): blusukan top-down — proyek dari alokasi APBN muncul di peta, warga bereaksi, dan masalah tersembunyi bisa ditemukan langsung di lapangan.",
      "Instruksi atasan muncul tiap 6 giliran. Menolak menurunkan Dukungan Pusat.",
    ]),
    section("Karier", [
      "Janji kampanye (3) dipilih di awal dan ditagih di akhir masa jabatan.",
      "Akhir jabatan dinilai dari misi, janji, dan kondisi indikator. Memenuhi syarat = naik jabatan; gagal = jeda 1 siklus, aset karier tetap terbawa.",
      "Kampanye: 100 level terkurasi, lalu mode endless dari level 101+.",
      "Progres dan skor terbaik disimpan otomatis di gamespace.v2.pemimpin-nusantara.",
    ]),
    section("Kontrol", [
      "Desktop: klik kartu; panah kiri/atas sebelumnya, kanan/bawah berikutnya; angka 1-9 pilih langsung; Enter/Space konfirmasi. S sidak, A aspirasi, T tim, Tab ganti tab, L pilih level, H bantuan, C cheat, P atau Esc jeda, R ulang.",
      "Mobile: ketuk kartu (termasuk janji kampanye), atau pakai pad bawah: stik arah untuk memilih di Meja Kerja/Musrenbang (kiri/atas sebelumnya, kanan/bawah berikutnya), Pilih (konfirmasi), Sidak, Aspirasi, Tim, Kenegaraan, Hint (sorot opsi terbaik), Level.",
      "Tab Kenegaraan (khusus Presiden): panah memilih baris, +/- mengubah alokasi domain, Enter mengonfirmasi diplomasi/subsidi. K: Kenegaraan, V: kunjungan lapangan.",
    ]),
    section("HUD", [
      "STATUS fase berjalan atau jeda · LEVEL level aktif · JABATAN tier karier · GILIRAN bulan ke-n dari masa jabatan · SKOR skor berjalan · MISI misi yang terpenuhi · TERBAIK skor terbaik tersimpan.",
    ]),
  );
}

export const pemimpinNusantaraGame: GameDefinition = {
  meta: {
    id: "pemimpin-nusantara",
    name: "Pemimpin Nusantara",
    category: "strategy",
    catLabel: "Strategi",
    description:
      "Dari RT sampai Presiden: kelola keluhan warga, kabinet, anggaran, dan janji dalam simulasi singleplayer. 100 level terkurasi plus generator endless.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "status", label: "STATUS", initial: "SIAP" },
      { key: "level", label: "LEVEL", initial: "L1" },
      { key: "tier", label: "JABATAN", initial: "Ketua RT" },
      { key: "round", label: "GILIRAN", initial: "1/30" },
      { key: "score", label: "SKOR", initial: "0" },
      { key: "eko", label: "EKO", initial: "-" },
      { key: "mission", label: "MISI", initial: "0/2" },
      { key: "best", label: "TERBAIK", initial: "—" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "Pilih", variant: "primary" },
        { id: "sidak", label: "Sidak" },
        { id: "aspirasi", label: "Aspirasi", variant: "ghost" },
        { id: "tim", label: "Tim", variant: "ghost" },
        { id: "kenegaraan", label: "Kenegaraan", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "level", label: "Level", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new PemimpinNusantaraGame(shell);
  },
};
