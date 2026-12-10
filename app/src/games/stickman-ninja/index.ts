/*
 * Stickman Ninja - side-scrolling stealth campaign migrated from
 * Gaming/stickman-ninja.js. The campaign keeps the legacy 100 handcrafted
 * levels and the endless generator for 101+, with progress stored under
 * gamespace.v2.stickman-ninja.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CHEAT_KEYS, CHEAT_LABELS } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { StickmanNinjaScene } from "./scene";
import { MAX_LEVEL } from "./session";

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
    const state = this.scene.cheatState();
    const session = this.scene.session;
    const def = session.level;

    const toggles = CHEAT_KEYS.map((key) =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          "data-cheat": key,
          onclick: () => {
            this.scene.applyCheat(key);
            this.cheats();
          },
        },
        `${CHEAT_LABELS[key]}: ${state[key] ? "ON" : "OFF"}`,
      ),
    );

    const actions = (["tp-scroll", "tp-gate", "win"] as const).map((action) =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.scene.applyCheat(action);
            if (action === "win") this.shell.hideDialog("cheats");
            else this.cheats();
          },
        },
        action === "tp-scroll" ? "To scroll" : action === "tp-gate" ? "To gate" : "Win",
      ),
    );

    const levelInput = h("input", {
      type: "number",
      min: 1,
      max: MAX_LEVEL,
      value: String(session.levelIndex),
      "aria-label": "Level number",
    });

    const body = h(
      "div",
      {},
      h("p", {
        class: "shell-cheat-note",
        text: "Cheat mempermudah run, tapi skor terbaik tidak disimpan selama cheat dipakai.",
      }),
      h("div", { class: "shell-cheats" }, ...toggles),
      h("div", { class: "shell-cheats" }, ...actions),
      h(
        "div",
        { class: "shell-cheats" },
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.toggleMode();
              this.cheats();
            },
          },
          `Mode: ${session.mode === "bot" ? "Race vs Bot" : "Solo"}`,
        ),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.toggleHint();
              this.cheats();
            },
          },
          `Hint: ${session.hintOn ? "ON" : "OFF"}`,
        ),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.toggleMute();
              this.cheats();
            },
          },
          `Sound: ${session.muted ? "OFF" : "ON"}`,
        ),
      ),
      h(
        "p",
        {
          class: "shell-cheat-note",
          text: `Level ${session.levelIndex}${session.levelIndex > CAMPAIGN_LEVELS ? " (Endless)" : `/${CAMPAIGN_LEVELS}`} \u00b7 target ${def.target.time}s \u00b7 alarm \u2264 ${def.target.alarms} \u00b7 koin ${def.target.coins}`,
        },
      ),
      h(
        "div",
        { class: "shell-cheats" },
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.previousLevel();
              this.cheats();
            },
          },
          "\u25c0 Level",
        ),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.nextLevel();
              this.cheats();
            },
          },
          "Level \u25b6",
        ),
        levelInput,
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => this.scene.loadLevel(Number(levelInput.value)),
          },
          "Load level",
        ),
      ),
      h("p", {
        class: "shell-cheat-note",
        text: `100 level handcrafted, lalu generator endless 101+. Rekor skor ${session.bestScore || "\u2014"} \u00b7 level terbaik ${session.bestLevel || "\u2014"}. Menang ${session.wins} - kalah ${session.losses}.`,
      }),
    );

    this.shell.showDialog("cheats", { title: "Cheats", wide: true, body });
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
      "A/D atau \u2190/\u2192 lari \u00b7 Space/W/\u2191 atau klik kiri lompat (dua kali untuk lompat ganda).",
      "S/\u2193 crouch \u2014 sembunyi di semak dan kegelapan.",
      "E / J / klik kanan takedown (prompt muncul saat bisa).",
      "1 smoke bomb \u00b7 2 lempar batu untuk mengalihkan penjaga.",
      "H bantuan \u00b7 C cheat \u00b7 P/ Esc pause \u00b7 R ulang \u00b7 I hint \u00b7 M suara \u00b7 [ ] level.",
    ]),
    section("Mobile controls", [
      "Pad sentuh di bawah papan: kiri/kanan, atas lompat, bawah crouch, plus tombol Action, Smoke, Stone dan Hint.",
      "Ketuk area game untuk lompat.",
    ]),
    section("Rules", [
      "Meter deteksi penuh = tertangkap dan kembali ke checkpoint. Tiga tangkapan menggagalkan run.",
      "Takedown berhasil dari belakang, saat penjaga sedang menyelidiki, atau saat bersembunyi di asap.",
      "Lampu berarti terang dan deteksi lebih cepat. Crouch di kegelapan membuat hampir tak terlihat.",
      "Terkadang siapa yang jalan duluan diundi di awal laga.",
    ]),
    section("Campaign", [
      "Level 1-100 adalah stage stealth handcrafted dari game lama.",
      "Level 101+ memakai generator endless deterministik yang divalidasi bisa dilewati.",
      "Progress dan rekor disimpan di gamespace.v2.stickman-ninja; progress lama sengaja di-reset.",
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
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "time", label: "TIME", initial: "0.0s" },
      { key: "scroll", label: "SCROLL", initial: "belum" },
      { key: "alarm", label: "ALARM", initial: "0/3" },
      { key: "gadgets", label: "SMOKE\u00b7STONE", initial: "2\u00b73" },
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
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new StickmanNinjaGame(shell);
  },
};
