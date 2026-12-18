/*
 * Ship Simulator - open-world cargo shipping in an archipelago. The player
 * sails one working vessel between six harbours, hauling contracts, dodging
 * reefs, reading the weather and berthing carefully. Progress (money, ship
 * upgrades, active contract) is stored under gamespace.v2.ship-simulator.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { ShipSimulatorScene } from "./scene";

class ShipSimulatorGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ShipSimulatorScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new ShipSimulatorScene(shell, { onHelp: () => this.help() });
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
    this.shell.hideDialog("result");
    this.shell.showDialog("help", {
      title: "How to play - Ship Simulator",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.scene.showCheats();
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
      "Kamu kapten kapal kargo di dunia laut terbuka. Ambil kontrak di pelabuhan, antar kargonya ke pelabuhan tujuan, lalu terima bayaran.",
      "Kargo yang rusak atau terlambat memotong bayaran. Kapal tenggelam berarti kontrak gagal dan reputasi turun.",
      "Uangmu dipakai untuk bahan bakar, perbaikan, dan upgrade kapal di galangan pelabuhan.",
    ]),
    section("Kontrol", [
      "W / panah atas: naikkan telegraph. S / panah bawah: turunkan (ada STOP dan astern).",
      "A / D atau panah kiri/kanan: kemudi. Lepas tombol, kemudi kembali ke tengah.",
      "F: radio / minta izin sandar. Space: ikat tali di dermaga, atau turunkan jangkar saat berlayar.",
      "M: peta pelayaran. E: layanan pelabuhan saat sandar. H: bantuan. R: kembali ke pelabuhan terakhir.",
    ]),
    section("Menyandarkan kapal", [
      "Dekati pelabuhan sampai muncul di radio, tekan F untuk minta sandar.",
      "Ikuti kotak kuning di dermaga: masuk ke kotak dengan kecepatan di bawah 2,5 m/s dan sudut sejajar dermaga.",
      "Kotak berubah hijau saat memenuhi syarat - tekan Space untuk mengikat tali.",
      "Setelah sandar: papan kontrak, isi bahan bakar, perbaikan, dan upgrade ada di panel pelabuhan (E).",
    ]),
    section("Navigasi", [
      "Radar menunjukkan pulau terdekat, buoy navigasi, kapal lain, dan arah kontrak. Peta besar (M) menunjukkan seluruh kepulauan.",
      "Buoy hijau di kiri dan merah di kanan menandai mulut pelabuhan. Mercusuar menyala saat malam.",
      "Perhatikan kedalaman: makin dekat pantai makin dangkal - kapal bisa kandas dan lambungnya rusak.",
    ]),
    section("Cuaca & lingkungan", [
      "Angin, gelombang, dan pandangan berubah mengikuti cuaca: cerah, berawan, kabut, hujan, badai.",
      "Badai menambah gelombang dan membuat kapal sulit dikendalikan; kabut mengurangi jarak pandang.",
      "Malam hari lampu navigasi kapal dan pelampung menyala - tetap hati-hati dengan haluan.",
    ]),
    section("Simulasi kapal", [
      "Kapal punya massa: butuh waktu untuk berhenti, dan berbelok butuh kecepatan air. Kargo berat membuat kapal lebih lambat dan radius putar lebih lebar.",
      "Telegraph bertingkat (Full/Half/Slow/Dead Slow, Stop, Astern) dan respon mesin tidak instan.",
      "Tabrakan, kandas, dan mesin yang terlalu panas merusak lambung. Perbaiki di pelabuhan sebelum air masuk.",
    ]),
  );
}

export const shipSimulatorGame: GameDefinition = {
  meta: {
    id: "ship-simulator",
    name: "Ship Simulator",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Kemudikan kapal kargo di dunia laut terbuka: ambil kontrak di pelabuhan, antar kargo ke pulau lain, hadapi cuaca, arus dan karang, lalu kembangkan perusahaan pelayaranmu.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "speed", label: "SPEED", initial: "0 kn" },
      { key: "engine", label: "ENGINE", initial: "STOP" },
      { key: "fuel", label: "FUEL", initial: "100%" },
      { key: "hull", label: "HULL", initial: "100%" },
      { key: "cargo", label: "CARGO", initial: "Kosong" },
      { key: "money", label: "UANG", initial: "$25,000" },
      { key: "clock", label: "JAM", initial: "Sen 06:00" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "left", label: "\u25c0" },
        { id: "right", label: "\u25b6" },
        { id: "up", label: "\u25b2" },
        { id: "down", label: "\u25bc" },
        { id: "moor", label: "Tali" },
        { id: "radio", label: "Radio" },
        { id: "map", label: "Peta" },
      ],
    },
  },
  create({ shell }) {
    return new ShipSimulatorGame(shell);
  },
};
