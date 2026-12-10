import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./logic";
import { PianoTilesScene } from "./scene";
import type { CheatKey } from "./session";

class PianoTilesGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PianoTilesScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PianoTilesScene(shell, {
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
    const rows: Array<{ key: CheatKey; label: string }> = [
      { key: "auto", label: "Auto-play (perfect taps)" },
      { key: "slow", label: "Slow motion (x0.6)" },
      { key: "wide", label: "Wide judge zone (x1.8)" },
      { key: "shield", label: "Anti-miss shield" },
      { key: "nerf", label: "Bot fumbles (50%)" },
      { key: "hint", label: "Highlight next tile" },
    ];
    const grid = h("div", { class: "shell-cheats" });
    for (const row of rows) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${row.label}: ${this.scene.cheatEnabled(row.key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(row.key);
        button.textContent = `${row.label}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }

    const mode = h(
      "button",
      { class: "shell-button", type: "button" },
      `Mode: ${this.scene.mode === "bot" ? "VS Bot" : "Solo"}`,
    );
    mode.addEventListener("click", () => {
      this.shell.hideDialog("cheats");
      this.scene.toggleMode();
    });
    const previous = h("button", { class: "shell-button", type: "button" }, "Previous level");
    previous.addEventListener("click", () => {
      this.shell.hideDialog("cheats");
      this.scene.goLevel(-1);
    });
    const next = h("button", { class: "shell-button", type: "button" }, "Next level");
    next.addEventListener("click", () => {
      this.shell.hideDialog("cheats");
      this.scene.goLevel(1);
    });
    const win = h("button", { class: "shell-button", type: "button" }, "Win instantly");
    win.addEventListener("click", () => {
      this.shell.hideDialog("cheats");
      this.scene.cheatWin();
    });
    grid.append(mode, previous, next, win);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheats only change your own screen. While one is on, the run is not saved as a best score or campaign progress.",
        }),
        grid,
      ),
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
    section("Goal", [
      "Tap your tiles when their centre crosses the purple note line.",
      "PERFECT (within 24px) scores 100 + combo bonus; GOOD (within 60px) scores 60 + combo bonus; anything else is a MISS.",
      "Three misses end the song. Solo clears a level with 70% accuracy or the target score; in VS Bot the highest score wins and a player who runs out of lives loses.",
    ]),
    section("Controls", [
      "Keyboard D F J K, click/tap a lane, or the D F J K buttons on the touch pad.",
      "Space pauses or resumes, P / Esc pauses, R restarts, H help, C cheats, V toggles Solo / VS Bot.",
      "[ and ] jump to the previous / next unlocked level.",
    ]),
    section("Modes", [
      "Solo: every tile is yours.",
      "VS Bot: tiles alternate between you (purple) and the bot (teal) - only tap the ones that are yours.",
    ]),
    section("Campaign", [
      `Levels 1-${CAMPAIGN_LEVELS} are the handcrafted legacy charts, in order; ${CAMPAIGN_LEVELS + 1}+ is the deterministic endless generator.`,
      "Clearing a level unlocks the next one. Best score and progress are saved under gamespace.v2.piano-tiles; old progress starts fresh.",
    ]),
    section("Cheats", [
      "Auto-play, slow motion, a wider judge zone, an anti-miss shield, a fumbling bot and a next-tile hint.",
      "Cheated runs never update your best score or campaign progress.",
    ]),
  );
}

export const pianoTilesGame: GameDefinition = {
  meta: {
    id: "piano-tiles",
    name: "Piano Tiles",
    category: "music",
    catLabel: "Music",
    description:
      "Tap piano tiles exactly on the note line. PERFECT scores big, 3 misses end the song. 100 handcrafted levels, then endless 101+.",
    modes: ["solo", "soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "level", label: "LEVEL", initial: "VS \u00b7 1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "combo", label: "COMBO", initial: "0" },
      { key: "tiles", label: "TILES", initial: "0/0" },
      { key: "bot", label: "BOT", initial: "0 \u00b7 0 miss" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "lane0", label: "D" },
        { id: "lane1", label: "F" },
        { id: "lane2", label: "J" },
        { id: "lane3", label: "K", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new PianoTilesGame(shell);
  },
};
