import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { ScrewOutScene } from "./scene";

class ScrewOutGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ScrewOutScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new ScrewOutScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onMenu: () => this.showMenu(),
    });
    this.scenes = [this.scene];
    this.showMenu();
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
    const refresh = (): void => this.cheats();
    const session = this.scene.session;
    this.shell.showDialog("cheats", {
      title: "Cheat workshop",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheats tag the run so best scores are not saved, but they never block campaign progress.",
      }),
      actions: [
        {
          label: `Freeze timer: ${session.frozen ? "On" : "Off"}`,
          close: false,
          onClick: () => {
            this.scene.toggleFreezeCheat();
            refresh();
          },
        },
        {
          label: `Auto-play: ${session.autoPlay ? "On" : "Off"}`,
          close: false,
          onClick: () => {
            this.scene.toggleAutoCheat();
            refresh();
          },
        },
        {
          label: `X-ray buried screws: ${session.xray ? "On" : "Off"}`,
          close: false,
          onClick: () => {
            this.scene.toggleXrayCheat();
            refresh();
          },
        },
        { label: "+30 seconds", onClick: () => this.scene.addTimeCheat() },
        { label: "Empty the tray", onClick: () => this.scene.emptyTrayCheat() },
        { label: "Auto-solve one screw", onClick: () => this.scene.solveOneCheat() },
        { label: "Pop the top panel", onClick: () => this.scene.popTopCheat() },
        { label: "Skip this level", onClick: () => this.scene.skipLevelCheat() },
      ],
    });
  }

  destroy(): void {}

  private showMenu(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    const session = this.scene.session;
    const unlocked = session.unlocked;
    const actions: DialogAction[] = [];

    if (unlocked > 1) {
      actions.push({
        label: `Continue L${unlocked}`,
        variant: "primary",
        onClick: () => this.scene.startGame("solo", unlocked),
      });
    } else {
      actions.push({ label: "Play solo", variant: "primary", onClick: () => this.scene.startGame("solo", 1) });
    }
    actions.push({ label: "Vs bot", onClick: () => this.scene.startGame("bot", unlocked) });
    if (unlocked > 1) {
      actions.push({ label: "From level 1", onClick: () => this.scene.startGame("solo", 1) });
    }
    actions.push({ label: "How to play", close: false, onClick: () => this.help() });

    this.shell.showDialog("start", {
      title: "Screw Out",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text: "Unscrew stacked panels into a 3-colour tray before the clock runs out. The third screw of a colour clears its slot.",
        }),
        h("p", {
          text: `Campaign: unlocked level ${unlocked} \u00b7 best cleared ${session.bestLevel}.`,
        }),
      ),
      actions,
    });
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
  create({ shell }) {
    return new ScrewOutGame(shell);
  },
};
