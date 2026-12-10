import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CourthouseEmpireScene } from "./scene";

class CourthouseEmpireGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CourthouseEmpireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CourthouseEmpireScene(shell, {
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
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Using any cheat marks this level: campaign progress and best scores are not saved.",
      }),
      actions: [
        { label: "+$1000", close: false, onClick: () => this.scene.cheat("money") },
        { label: "+30 hari", close: false, onClick: () => this.scene.cheat("time") },
        { label: "Menang instan", close: false, onClick: () => this.scene.cheat("win") },
        { label: "Tutup" },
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
    section("Goal", [
      "Campaign: 100 handcrafted courthouse scenarios, then endless levels 101+ from a seeded generator.",
      "Reach the money target before the day limit runs out. Only cash in hand counts, so spending on buildings delays the target.",
    ]),
    section("How to play", [
      "Pick a building type on the pad (or 1-3), then click an empty board cell to build it.",
      "Every day cases arrive and your capacity processes them. Each processed case earns money.",
      "A courtroom processes 5 cases/day; a holding cell 3/day; an office adds +1 reputation each day.",
      "When the backlog grows past twice your capacity, reputation drops. Reputation is a score, not a win condition.",
      "The speed button (or S) cycles 1x / 2x / 3x. Pause (P/Esc), restart (R) and help (H) are always available.",
    ]),
    section("Buildings", [
      "Ruang Sidang ($500): +5 case capacity.",
      "Sel Tahanan ($300): +3 case capacity.",
      "Kantor ($400): +1 reputation per day.",
      "Prices and income change per level through campaign modifiers; the pad shows the current price.",
    ]),
    section("Campaign & progress", [
      "Progress is stored under gamespace.v2.courthouse-empire-tycoon; the highest unlocked level continues automatically.",
      "A fair win unlocks the next level. Level 100 opens endless 101+.",
      "Old legacy saves are intentionally ignored: the campaign starts fresh.",
    ]),
    section("Tips", [
      "Build capacity early: income only comes from processed cases.",
      "Don't overbuild past the queue; spare cash gets you to the target faster.",
      "Quiet days: save cash. Busy days: capacity is king.",
    ]),
    section("Controls", [
      "Mouse/touch: tap a pad button, then tap a board cell.",
      "Keyboard: 1/2/3 pick a building, 0 cancels, S cycles speed, R restarts.",
      "H help · C cheats · P/Esc pause.",
    ]),
  );
}

export const courthouseEmpireTycoonGame: GameDefinition = {
  meta: {
    id: "courthouse-empire-tycoon",
    name: "Courthouse Empire",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Bangun dan kelola gedung pengadilan yang efisien. Proses kasus, hasilkan uang, dan tingkatkan reputasi. 100 level handcrafted, lalu endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "money", label: "UANG", initial: "$1000" },
      { key: "target", label: "TARGET", initial: "$1200" },
      { key: "day", label: "HARI", initial: "0/30" },
      { key: "best", label: "PROGRES", initial: "Lv 1" },
      { key: "rep", label: "REPUTASI", initial: "10" },
      { key: "cases", label: "KASUS", initial: "0" },
      { key: "cap", label: "KAPASITAS", initial: "0" },
      { key: "levelname", label: "SKENARIO", initial: "Hari Pertama" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "courtroom", label: "Sidang", variant: "primary" },
        { id: "cell", label: "Sel" },
        { id: "office", label: "Kantor" },
        { id: "speed", label: "⏩", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new CourthouseEmpireGame(shell);
  },
};
