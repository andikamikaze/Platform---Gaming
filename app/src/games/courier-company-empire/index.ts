import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CourierCompanyScene } from "./scene";

class CourierCompanyEmpireGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CourierCompanyScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CourierCompanyScene(shell, {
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
    const scene = this.scene;
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Using a cheat marks this run: progress and best time are not saved.",
      }),
      actions: [
        { label: "+Rp5.000", close: false, onClick: () => scene.cheat("money") },
        { label: "+30 detik", close: false, onClick: () => scene.cheat("time") },
        { label: "3 paket besar", close: false, onClick: () => scene.cheat("packages") },
        { label: "Truk gratis", close: false, onClick: () => scene.cheat("truck") },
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
    section("Tujuan", [
      "Mode campaign: 100 level skenario kurir handcrafted, lalu level 101+ endless (generator seeded).",
      "Capai target uang sebelum waktu habis. Modal awal, kondisi pasar, dan target berbeda tiap level.",
      "Menang membuka level berikutnya; progres tersimpan otomatis dan game melanjutkan dari level terbuka.",
    ]),
    section("Cara Main", [
      "Klik 'Cari Paket' untuk mendapat pesanan (biaya dasar Rp100 x modifier level).",
      "Beli kendaraan: Motor (cepat, kapasitas 1), Mobil (sangat cepat, kapasitas 3), Truk (lambat, kapasitas 6).",
      "Klik 'Kirim Semua' untuk menugaskan kendaraan yang menganggur ke paket tersedia.",
      "Kendaraan bergerak otomatis; hadiah paket dibayar saat kendaraan tiba di kota tujuan.",
      "Paket tersedia punya masa berlaku - kirim sebelum kedaluwarsa.",
    ]),
    section("Tips", [
      "Sisakan kas untuk mencari paket; jangan beli armada berlebihan saat uang tipis.",
      "Paket besar butuh kapasitas besar (truk atau mobil penuh).",
      "Saat pasar sepi, hemat biaya pencarian; saat pasar ramai, siapkan kapasitas.",
      "H: bantuan · C: cheat · I: hint · R: ulangi · P / Esc: jeda.",
    ]),
    section("Kontrol", [
      "Keyboard: Spasi / 1 cari paket · Enter / 2 kirim semua · 3/4/5 beli Motor/Mobil/Truk.",
      "Touch: pad bawah berisi Cari, Kirim, Motor, Mobil, dan Truk; tombol panel juga bisa disentuh.",
      "Campaign berjalan solo; progres disimpan di gamespace.v2.courier-company-empire.",
    ]),
  );
}

export const courierCompanyEmpireGame: GameDefinition = {
  meta: {
    id: "courier-company-empire",
    name: "Courier Company Empire",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Kelola perusahaan kurir Anda: capai target uang tiap level sebelum waktu habis. Campaign 100 level handcrafted + endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "money", label: "UANG", initial: "Rp2.000" },
      { key: "goal", label: "TARGET", initial: "Rp4.000" },
      { key: "clock", label: "WAKTU", initial: "0:45" },
      { key: "fleet", label: "ARMADA", initial: "1" },
      { key: "cargo", label: "KIRIM/SIAP", initial: "0 / 0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "spawn", label: "Cari", variant: "primary" },
        { id: "dispatch", label: "Kirim" },
        { id: "motor", label: "Motor" },
        { id: "mobil", label: "Mobil" },
        { id: "truk", label: "Truk" },
      ],
    },
  },
  create({ shell }) {
    return new CourierCompanyEmpireGame(shell);
  },
};
