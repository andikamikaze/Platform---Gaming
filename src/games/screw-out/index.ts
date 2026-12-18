import { h } from "../../app/dom";
import type { GameDefinition, GameInstance, GameMenuData, MainMenuHost } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { ScrewOutScene } from "./scene";

class ScrewOutGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly mainMenu?: MainMenuHost;
  private readonly scene: ScrewOutScene;

  constructor(shell: GameShell, mainMenu?: MainMenuHost) {
    this.shell = shell;
    this.mainMenu = mainMenu;
    this.scene = new ScrewOutScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onMenu: () => this.mainMenu?.show(),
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
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    this.shell.showCheats(() => {
      const session = this.scene.session;
      return {
        note: "Cheats tag the run so best scores are not saved, but they never block campaign progress.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("freeze", "Freeze timer", session.frozen, () =>
              this.scene.toggleFreezeCheat(),
            ),
            cheatToggle("auto", "Auto-play", session.autoPlay, () => this.scene.toggleAutoCheat()),
            cheatToggle("xray", "X-ray buried screws", session.xray, () =>
              this.scene.toggleXrayCheat(),
            ),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("time", "+30 seconds", () => {
              this.shell.hideDialog("cheats");
              this.scene.addTimeCheat();
            }),
            cheatAction("tray", "Empty the tray", () => {
              this.shell.hideDialog("cheats");
              this.scene.emptyTrayCheat();
            }),
            cheatAction("solve", "Auto-solve one screw", () => {
              this.shell.hideDialog("cheats");
              this.scene.solveOneCheat();
            }),
            cheatAction("pop", "Pop the top panel", () => {
              this.shell.hideDialog("cheats");
              this.scene.popTopCheat();
            }),
            cheatAction("skip", "Skip this level", () => {
              this.shell.hideDialog("cheats");
              this.scene.skipLevelCheat();
            }),
          ]),
        ],
      };
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {}

  menu(): GameMenuData {
    this.shell.hideDialog("result");
    const session = this.scene.session;
    const unlocked = session.unlocked;
    const actions: GameMenuData["actions"] = [];

    if (unlocked > 1) {
      actions.push({
        id: "continue",
        label: `Continue L${unlocked}`,
        primary: true,
        onSelect: () => this.scene.startGame("solo", unlocked),
      });
    } else {
      actions.push({
        id: "solo",
        label: "Play solo",
        primary: true,
        onSelect: () => this.scene.startGame("solo", 1),
      });
    }
    actions.push({ id: "bot", label: "Vs bot", onSelect: () => this.scene.startGame("bot", unlocked) });
    if (unlocked > 1) {
      actions.push({ id: "from-1", label: "From level 1", onSelect: () => this.scene.startGame("solo", 1) });
    }
    actions.push({ id: "help", label: "How to play", keepOpen: true, onSelect: () => this.help() });

    return {
      eyebrow: "Puzzle",
      title: "Screw Out",
      tagline:
        "Unscrew stacked panels into a 3-colour tray before the clock runs out. The third screw of a colour clears its slot.",
      badges: ["Solo", "Vs Bot"],
      stats: [
        { label: "TERBUKA", value: `L${unlocked}` },
        { label: "BEST", value: String(session.bestLevel) },
      ],
      actions,
      note: "Campaign: 100 level handcrafted, lalu endless 101+.",
    };
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Turn screws that are not covered by a higher panel.",
      "Every screw lands in the tray. The tray holds 3 colours and the 3rd screw of a colour clears its slot.",
      "Remove all screws of a panel and it pops loose. Free every panel before the clock runs out.",
      "If the tray fills with colours you cannot feed, you are stuck and the match ends.",
    ]),
    section("Tight screws", [
      "A dashed ring means the screw is tight: the first turn loosens it, the second extracts it.",
    ]),
    section("Desktop", [
      "Click a screw to turn it. Buried screws are hidden under the panels above them.",
      "Wheel or arrow keys select a screw, Enter/Space turns it, 1-9 quick-picks.",
      "N hints, R restarts, H help, C cheats, P pauses, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap screws directly, or use the pad: arrows select, Unscrew turns, the bulb hints.",
      "Help, Cheats, Pause, Restart and Exit live in the top bar.",
    ]),
    section("Modes and scoring", [
      "Solo: clear level after level until the clock or the tray stops you.",
      "Vs bot: turns alternate and both players share the tray.",
      "Points: screw +10, loosen +2, three of a kind +15, panel +25, level +20.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted boards from the original game.",
      "Level 101+ is a deterministic endless campaign.",
      "Progress and best scores are saved automatically under gamespace.v2.screw-out.",
    ]),
  );
}

export const screwOutGame: GameDefinition = {
  meta: {
    id: "screw-out",
    name: "Screw Out",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Unscrew stacked panels into a 3-colour tray before time runs out. 100 handcrafted levels, then endless 101+. Solo or vs bot.",
    modes: ["solo", "soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "time", label: "TIME", initial: "1:30" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "hints", label: "HINTS", initial: "3" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "pick", label: "Unscrew", variant: "primary" },
        { id: "hint", label: "Hint" },
      ],
    },
  },
  create({ shell, mainMenu }) {
    return new ScrewOutGame(shell, mainMenu);
  },
};
