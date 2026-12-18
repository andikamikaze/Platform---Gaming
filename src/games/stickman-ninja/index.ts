/*
 * Stickman Ninja - side-scrolling stealth campaign migrated from
 * Gaming/stickman-ninja.js. The campaign keeps the legacy 100 handcrafted
 * levels and the endless generator for 101+, with progress stored under
 * gamespace.v4.stickman-ninja.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CHEAT_KEYS, CHEAT_LABELS } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { StickmanNinjaScene } from "./scene";

class StickmanNinjaGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: StickmanNinjaScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new StickmanNinjaScene(shell, {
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

  newGame(): void {
    this.scene.newGame();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play \u2014 Stickman Ninja",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const scene = this.scene;

    this.shell.showCheats(() => {
      const session = scene.session;
      const state = scene.cheatState();
      const def = session.level;
      const levelNote = `Level ${session.levelIndex}${session.levelIndex > CAMPAIGN_LEVELS ? " (Endless)" : `/${CAMPAIGN_LEVELS}`} \u00b7 target ${def.target.time}s \u00b7 alarm \u2264 ${def.target.alarms} \u00b7 koin ${def.target.coins}`;
      const progressNote = `100 level handcrafted, lalu generator endless 101+. Rekor skor ${session.bestScore || "\u2014"} \u00b7 level terbaik ${session.bestLevel || "\u2014"}. Menang ${session.wins} - kalah ${session.losses}.`;
      return {
        note: `Cheat mempermudah run, tapi skor terbaik tidak disimpan selama cheat dipakai. ${levelNote} ${progressNote}`,
        sections: [
          cheatSection(
            "toggles",
            "Cheats",
            CHEAT_KEYS.map((key) =>
              cheatToggle(key, CHEAT_LABELS[key], state[key], () => scene.applyCheat(key)),
            ),
          ),
          cheatSection("actions", "Actions", [
            cheatAction("tp-scroll", "To scroll", () => scene.applyCheat("tp-scroll")),
            cheatAction("tp-gate", "To gate", () => scene.applyCheat("tp-gate")),
            cheatAction("win", "Win", () => {
              scene.applyCheat("win");
              this.shell.hideDialog("cheats");
            }),
          ]),
          cheatSection("settings", "Settings", [
            cheatAction("mode", `Mode: ${session.mode === "bot" ? "Race vs Bot" : "Solo"}`, () =>
              scene.toggleMode(),
            ),
            cheatToggle("hint", "Hint", session.hintOn, () => scene.toggleHint()),
            cheatToggle("sound", "Sound", !session.muted, () => scene.toggleMute()),
          ]),
        ],
      };
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Ambil gulungan, lalu masuk gerbang torii (keduanya otomatis). Di mode balapan, sentuh pembawa gulungan untuk merebutnya.",
    ]),
    section("Desktop controls", [
      "A/D atau \u2190/\u2192 lari \u00b7 Space/W/\u2191 lompat (dua kali untuk lompat ganda).",
      "Di tangga: \u2191 memanjat naik, \u2193 turun, \u2190/\u2192 melepas tangga.",
      "Klik kiri strike: takedown senyap bila memenuhi syarat, melee bila musuh sudah waspada \u00b7 klik kanan bidik, klik kanan lagi tembak \u00b7 K panah dari keyboard.",
      "S/\u2193 crouch \u2014 sembunyi di semak, bayangan, alcove, noren, dan kegelapan.",
      "1 smoke bomb \u00b7 2 lempar batu untuk mengalihkan penjaga.",
      "H bantuan \u00b7 C cheat \u00b7 P/ Esc pause \u00b7 R ulang \u00b7 I hint \u00b7 M suara \u00b7 [ ] level.",
    ]),
    section("Mobile controls", [
      "Pad sentuh di bawah papan: kiri/kanan, atas lompat, bawah crouch, plus tombol Action, Bow, Smoke, Stone dan Hint.",
      "Action melakukan strike, Bow membidik lalu menembak panah, dan ketuk area game juga memicu strike.",
    ]),
    section("Rules", [
      "Meter deteksi penuh = tertangkap dan kembali ke checkpoint. Tiga tangkapan menggagalkan run.",
      "Takedown berhasil dari belakang, saat penjaga sedang menyelidiki, atau saat bersembunyi di asap.",
      "Lampu berarti terang dan deteksi lebih cepat. Crouch di kegelapan membuat hampir tak terlihat.",
      "Terkadang siapa yang jalan duluan diundi di awal laga.",
    ]),
    section("Musuh", [
      "Ashigaru: penjaga dasar bertopi kasa dan bertombak yari.",
      "Samurai: lebih lambat dan berpandangan pendek, tapi meter deteksi naik lebih cepat saat melihatmu.",
      "Oni: pandangan lebar dan tidak bisa di-takedown saat sedang waspada. Putus pandangannya dulu, atau pakai asap.",
      "Pengintai: cepat dengan pandangan sempit panjang. Saat berhenti mendengar (lingkaran tampak), berhenti berlari atau crouch.",
      "Kalau ketahuan, penjaga mengejar dan menyerang. Sembunyi di semak, asap, bayangan, alcove pintu, atau tirai noren untuk memutus pengejaran.",
    ]),
    section("Campaign", [
      "Level 1-100 adalah stage stealth handcrafted dari game lama.",
      "Tiap level berotasi antar arketipe: jalanan Edo, istana bertingkat, dan hutan bambu, dengan cuaca malam cerah, kabut, atau hujan.",
      "Level 101+ memakai generator endless deterministik yang divalidasi bisa dilewati.",
      "Progress dan rekor disimpan di gamespace.v4.stickman-ninja; progress lama sengaja di-reset.",
    ]),
    section("Cheats", [
      "Free takedowns, super speed, super jump, freeze guards, unlimited gadgets.",
      "Teleport ke gulungan/gerbang atau langsung menang.",
      "Run dengan cheat tidak menyimpan skor terbaik.",
    ]),
  );
}

export const stickmanNinjaGame: GameDefinition = {
  meta: {
    id: "stickman-ninja",
    name: "Stickman Ninja",
    category: "action",
    catLabel: "Action",
    description:
      "Menyelinap side-scroll: ambil gulungan, hindari penjaga, capai gerbang. 100 level stealth campaign lalu endless 101+.",
    modes: ["solo", "soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "time", label: "TIME", initial: "0.0s" },
      { key: "scroll", label: "SCROLL", initial: "belum" },
      { key: "alarm", label: "ALARM", initial: "0/3" },
      { key: "gadgets", label: "SMOKE\u00b7STONE\u00b7ARROW", initial: "2\u00b73\u00b74" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "Bersiap" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "jump", label: "Jump", variant: "primary" },
        { id: "action", label: "Action" },
        { id: "crouch", label: "Crouch" },
        { id: "smoke", label: "Smoke", variant: "ghost" },
        { id: "stone", label: "Stone", variant: "ghost" },
        { id: "bow", label: "Bow", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new StickmanNinjaGame(shell);
  },
};
