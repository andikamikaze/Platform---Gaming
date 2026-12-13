import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { DetectiveEmpireScene } from "./scene";

class DetectiveEmpireGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: DetectiveEmpireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new DetectiveEmpireScene(shell);
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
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
      "Reach the money target before the day limit runs out.",
      "Going bankrupt (money below zero) or running out of days fails the level.",
      "Every level starts a fresh agency with the level's starting money and modifier set.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted scenarios from the original game, then endless 101+ from a seeded generator.",
      "Winning unlocks the next level. Progress and best earnings are saved in gamespace.v2.detective-empire.",
      "Legacy progress keys are intentionally ignored, so the campaign starts clean.",
    ]),
    section("Recruit", [
      "Rekrut hires a detective with seeded stats: Logika, Siluman and Karisma (1-5 each).",
      "Hire cost and daily upkeep scale with the level's cost modifier. The board shows the first five detectives.",
    ]),
    section("Assign", [
      "Tap a detective card and a case card to select them, then Tugaskan.",
      "A working detective handles one case per day. A case succeeds when at least 2 of its 3 requirements are met.",
      "Case requirements are coloured green when the selected detective meets them.",
    ]),
    section("Next day", [
      "Hari Berikutnya resolves assigned cases, pays upkeep, expires old cases and brings new ones.",
      "Successful cases pay the reward and raise reputation; failed cases lower it.",
      "Keep enough cash for upkeep or the agency goes bankrupt.",
    ]),
    section("Controls", [
      "Desktop: click cards and buttons. H hire · A/Enter assign · N next day · R restart.",
      "Touch: tap cards and buttons; the pad has Rekrut, Tugaskan and Hari.",
      "P/Esc pauses, help and pause use the shared shell overlays.",
    ]),
  );
}

export const detectiveEmpireGame: GameDefinition = {
  meta: {
    id: "detective-empire",
    name: "Detective Empire",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Bangun agensi detektif impianmu! Rekrut detektif, ambil kasus, dan kelola keuangan untuk menjadi agensi terbaik di kota.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "day", label: "DAY", initial: "1/10" },
      { key: "money", label: "MONEY", initial: "$1,000" },
      { key: "target", label: "TARGET", initial: "—" },
      { key: "rep", label: "REP", initial: "10" },
      { key: "unlocked", label: "UNLOCKED", initial: "Lv 1" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hire", label: "Rekrut" },
        { id: "assign", label: "Tugaskan", variant: "primary" },
        { id: "next", label: "Hari" },
      ],
    },
  },
  create({ shell }) {
    return new DetectiveEmpireGame(shell);
  },
};
