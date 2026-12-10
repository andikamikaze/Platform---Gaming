import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { DECOY_POINTS, HIT_POINTS } from "./logic";
import { WhackAMoleScene } from "./scene";
import { CHEAT_KEYS, CHEAT_LABELS, type CheatKey } from "./session";

class WhackAMoleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: WhackAMoleScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new WhackAMoleScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartRun();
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
    const toggle = (key: CheatKey): DialogAction => ({
      label: `${CHEAT_LABELS[key]}: ${this.scene.cheatFlags[key] ? "ON" : "OFF"}`,
      onClick: () => {
        this.scene.toggleCheat(key);
        this.cheats();
      },
    });
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Any cheat marks the run: campaign progress and best score are not saved.",
      }),
      actions: [
        ...CHEAT_KEYS.map(toggle),
        { label: "+100 points", onClick: () => this.scene.cheatScore() },
        { label: "Instant win", onClick: () => this.scene.cheatWin() },
        { label: "Reset cheats", onClick: () => this.scene.resetCheats() },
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
    section("Targets", [
      `Mole (brown, round head) gives +${HIT_POINTS} points. It must be at least halfway out of its hole.`,
      `Decoy doll (pink, ears and button eyes) gives ${DECOY_POINTS} points. Let it sink.`,
      "Whacking an empty hole is a miss. Too many misses end the wave early.",
    ]),
    section("Run", [
      "Clear waves to build your score: 100 handcrafted levels, then endless waves from level 101.",
      "Each level has a goal: score enough mole points in that wave. Miss the goal and the run ends.",
      "Beat your best score - progress is saved under gamespace.v2.whack-a-mole.",
    ]),
    section("Controls", [
      "Holes map to 1-9 in reading order, or numpad 7 8 9 / 4 5 6 / 1 2 3.",
      "Click or tap a hole. Touch pad: d-pad selects, Whack hits, Hint shows the next mole.",
      "H help \u00b7 C cheats \u00b7 K hint \u00b7 P/Esc pause \u00b7 R restart",
    ]),
    h("p", { text: "Press H to reopen this guide." }),
  );
}

export const whackAMoleGame: GameDefinition = {
  meta: {
    id: "whack-a-mole",
    name: "Whack A Mole",
    category: "action",
    catLabel: "Action",
    description:
      "Whack the moles, spare the dolls. Clear 100 handcrafted waves, then endless levels from 101, and chase your best score.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "time", label: "TIME", initial: "0s" },
      { key: "misses", label: "MISSES", initial: "\u25cb\u25cb\u25cb\u25cb\u25cb\u25cb" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "whack", label: "Whack", variant: "primary" },
        { id: "hint", label: "Hint" },
      ],
    },
  },
  create({ shell }) {
    return new WhackAMoleGame(shell);
  },
};
