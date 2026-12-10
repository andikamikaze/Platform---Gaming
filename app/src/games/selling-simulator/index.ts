import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { SellingSimulatorScene } from "./scene";

class SellingSimulatorGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SellingSimulatorScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new SellingSimulatorScene(shell, {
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
    const toggle = (id: "perfect" | "patient" | "noChange", label: string): HTMLElement =>
      cheatButton(`${label}: ${scene.isCheatOn(id) ? "ON" : "OFF"}`, () => {
        scene.cheat(id);
        this.cheats();
      });
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        { class: "shell-cheats" },
        toggle("perfect", "Perfect timing"),
        toggle("patient", "Patient customers"),
        toggle("noChange", "Skip change minigame"),
        cheatButton("Fill the plate", () => scene.cheat("fill")),
        cheatButton("+Rp100.000", () => scene.cheat("points")),
        cheatButton("Restock everything", () => scene.cheat("restock")),
      ),
      actions: [{ label: "Close" }],
    });
  }

  destroy(): void {}
}

function cheatButton(label: string, onClick: () => void): HTMLElement {
  return h("button", { class: "shell-button", type: "button", onclick: onClick }, label);
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Run the village warung: hit the day's profit and customer targets before closing time.",
      "Every campaign level is one day with its own weather, opening hours and KPI targets.",
      "Levels 1-100 are the handcrafted days from the original game; 101+ is the endless generator.",
    ]),
    section("Serving", [
      "Tap the etalase (display) to put food on the plate, then Masak.",
      "Stop the marker in the middle for the best timing score.",
      "Fried dishes open a wok bar: lift between 65-90% (72-85% is perfect).",
      "Bungkus wraps a rice plate into a pack; packs sell from the Dompet app.",
      "Undo / Clear put the food back into the display.",
    ]),
    section("Money & tycoon", [
      "Cash customers need change: pick the exact bills for a tip. QRIS (upgrade) sometimes skips it.",
      "The HP app holds shopping, prices, upgrades, missions, wallet, ledger, debts, contacts and more.",
      "Complete 5 missions to level up the warung; hire employees for auto-serving.",
      "Promo, borongan customers, thieves, blackouts, rain and scripted events shake up the day.",
    ]),
    section("Village (Desa)", [
      "Kolam: fish, sell the catch and upgrade the rod. Sawah/Lapangan: side jobs.",
      "Sekolah: daily quiz. Day 28: festival. Sunday: market discounts.",
      "Bank: loan and kasbon. Masjid: pray and give charity. Rumah: rest or sleep.",
    ]),
    section("Controls", [
      "Space/Enter: cook, stop or lift · B: wrap · Backspace: undo · X: clear · 1-9: pick menu.",
      "H help · C cheats · P/Esc pause · R restart · N next level after a day ends.",
      "Touch: tap any button; the pad has Masak, Undo, Bungkus, Clear and Hint.",
    ]),
  );
}

export const sellingSimulatorGame: GameDefinition = {
  meta: {
    id: "selling-simulator",
    name: "Selling Simulator",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Jalankan warung kampung: stok bahan, goreng tepat waktu, layani pelanggan, upgrade warung, dan kejar omzet harian. 100 hari handcrafted, lalu endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "money", label: "MONEY", initial: "Rp300.000" },
      { key: "rep", label: "REP", initial: "50 ★★" },
      { key: "clock", label: "CLOCK", initial: "06:00" },
      { key: "target", label: "TARGET", initial: "Rp120.000" },
      { key: "best", label: "BEST", initial: "Rp0" },
      { key: "weather", label: "WEATHER", initial: "Cerah" },
      { key: "status", label: "STATUS", initial: "Menunggu" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "main", label: "Masak", variant: "primary" },
        { id: "undo", label: "Undo" },
        { id: "wrap", label: "Bungkus" },
        { id: "clear", label: "Clear" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new SellingSimulatorGame(shell);
  },
};
