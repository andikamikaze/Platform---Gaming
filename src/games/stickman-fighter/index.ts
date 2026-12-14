/*
 * Stickman Fighter - 2D side-scrolling duel migrated from
 * Gaming/stickman-fighter.js. The campaign keeps the legacy 100 handcrafted
 * levels and the endless generator for 101+, with progress stored under
 * gamespace.v2.stickman-fighter.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { HEROES, heroAt } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { StickmanFighterScene } from "./scene";
import { MAX_LEVEL } from "./session";

class StickmanFighterGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: StickmanFighterScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new StickmanFighterScene(shell, {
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
      title: "Cara Main \u2014 Stickman Fighter",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Mengerti", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const session = this.scene.session;
    this.shell.showCheats(() => {
      const cheats = session.cheats;
      return {
        note: "Cheat hanya memengaruhi kamu, bukan bot. Rekor tidak dicatat selama cheat dipakai.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("god", "Mode kebal", cheats.god, () => session.toggleCheat("god")),
            cheatToggle("onehit", "Sekali pukul K.O.", cheats.onehit, () => session.toggleCheat("onehit")),
            cheatToggle("nocd", "Jurus tanpa cooldown", cheats.nocd, () => session.toggleCheat("nocd")),
            cheatToggle("speed", "Lari super cepat", cheats.speed, () => session.toggleCheat("speed")),
            cheatToggle("botoff", "Bot diam", cheats.botoff, () => session.toggleCheat("botoff")),
            cheatToggle("hint", "Hint", session.hintOn, () => this.scene.toggleHint()),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("heal", "Pulihkan HP penuh", () => session.cheatHeal()),
            cheatAction("win", "Langsung menang ronde", () => session.cheatWinRound()),
            cheatAction("hero", `Ganti jagoan (${heroAt(session.hero).name})`, () => {
              this.scene.openHeroMenu();
              this.shell.hideDialog("cheats");
            }),
          ]),
          cheatSection("levels", "Levels", [
            cheatAction("prev", "Level sebelumnya", () => {
              this.scene.previousLevel();
              this.shell.hideDialog("cheats");
            }),
            cheatAction("next", "Level berikutnya", () => {
              this.scene.nextLevel();
              this.shell.hideDialog("cheats");
            }),
            cheatAction("pick", "Pilih level...", () => {
              this.openLevels();
              this.shell.hideDialog("cheats");
            }),
          ]),
        ],
      };
    });
  }

  destroy(): void {}

  private openLevels(): void {
    this.shell.hideDialog("result");
    const session = this.scene.session;
    const input = h("input", {
      type: "number",
      min: 1,
      max: MAX_LEVEL,
      value: String(session.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.shell.hideDialog("levels");
      this.scene.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Campaign levels",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} level handcrafted dari game lama, lalu generator endless deterministik 101+. Level terbaik: ${session.bestLevel}. Menang ${session.wins} - kalah ${session.losses}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(session.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(session.levelIndex + 1) }, "Next"),
          input,
          h("button", { class: "shell-button", type: "button", onclick: () => load(Number(input.value)) }, "Load level"),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  const heroRows = HEROES.map((hero) =>
    h("li", {}, h("b", { text: `${hero.name} \u00b7 ${hero.sp}` }), h("span", { text: ` \u2014 ${hero.spDesc}` })),
  );

  return h(
    "div",
    {},
    section("Tujuan", [
      "Duel stickman 2D: kalahkan lawan dengan combo pukulan/tendangan atau jurus spesial.",
      "Menang ronde saat HP lawan habis (K.O.) atau HP lebih tinggi saat waktu habis.",
      "Menang 2 ronde untuk juara (level awal hanya butuh 1 ronde).",
      "Undian menentukan siapa menyerang duluan; lawan terkunci 0,8 detik.",
    ]),
    section("Kontrol Desktop", [
      "A/D atau \u2190/\u2192 gerak \u00b7 W/\u2191/Space lompat.",
      "J/Z atau klik kiri (tahan) serang \u00b7 K/X/Shift atau klik kanan (tahan) tangkis.",
      "L/E jurus \u00b7 I hint \u00b7 H bantuan \u00b7 C cheat \u00b7 P/Esc jeda \u00b7 R ulang \u00b7 B pad sentuh.",
    ]),
    section("Mobile", [
      "Pad sentuh: \u25c0 \u25b6 gerak, LOMPAT, SERANG (tahan untuk combo), TAHAN (blokir), JURUS, HINT.",
      "Multi-touch didukung: tahan arah sambil menekan serang.",
    ]),
    h("div", {}, h("h3", { text: "Jagoan" }), h("ul", {}, ...heroRows)),
    section("Aturan", [
      "Blokir mengurangi damage 80% tapi kamu tidak bisa menyerang saat menahan.",
      "Pijakan hanya satu arah: tembus dari bawah, mendarat di atas.",
      "Arena dibuat ulang tiap ronde (deterministik dari seed), jalur tanah selalu terbuka.",
      "Waktu habis dengan HP sama: pemenang ronde diundi oleh RNG bertanda tangan seed.",
    ]),
    section("Campaign", [
      `100 level handcrafted dari game lama, lalu endless 101+ deterministik.`,
      "Menang membuka level berikutnya; progres dan rekor disimpan di gamespace.v2.stickman-fighter.",
      "Level awal singkat (1 ronde), level akhir lebih keras: lawan lebih tebal dan memukul lebih sakit.",
    ]),
    section("Tips", [
      "Tahan SERANG di jarak dekat untuk combo pukulan-pukulan-tendangan.",
      "Bola api bisa dilompati; Frost membekukan; Volt menerjang.",
      "Jurus siap saat bar biru penuh \u2014 cooldown terlihat di bar jurus.",
    ]),
  );
}

export const stickmanFighterGame: GameDefinition = {
  meta: {
    id: "stickman-fighter",
    name: "Stickman Fighter",
    category: "action",
    catLabel: "Action",
    description:
      "Duel stickman 2D side-scroll: gerak, lompat, tahan SERANG untuk combo, tangkis, dan lepas jurus. 100 level campaign lalu endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "timer", label: "TIMER", initial: "60" },
      { key: "round", label: "ROUND", initial: "R1" },
      { key: "wins", label: "WINS", initial: "0-0" },
      { key: "hp", label: "HP", initial: "100/100" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Siap" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "attack", label: "Attack", variant: "primary" },
        { id: "block", label: "Block" },
        { id: "special", label: "Special" },
        { id: "jump", label: "Jump" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new StickmanFighterGame(shell);
  },
};
