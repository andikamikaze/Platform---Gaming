import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { MAX_MISS, MAX_SKIP, QUESTIONS, TARGET, type WhoIsItState } from "./logic";
import type { OnlineWhoAction } from "./online";
import { WhoOnline } from "./online-controller";
import { WhoIsItScene } from "./scene";

class WhoIsItGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: WhoIsItScene;
  private readonly online: WhoOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new WhoIsItScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new WhoOnline(room as RoomContext<WhoIsItState, OnlineWhoAction>, this.scene.session)
      : null;
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.scene.session.startOnline();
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
      const state = this.scene;
      return {
        note: "Cheat runs are marked assisted and are not saved as a best score.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("reveal", "Reveal opponent card", state.revealCheatEnabled, () =>
              state.toggleRevealCheat(),
            ),
            cheatToggle("auto-flip", "Auto-flip your board", state.autoFlipEnabled, () =>
              state.toggleAutoFlipCheat(),
            ),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("skip", "Skip current turn", () => {
              this.shell.hideDialog("cheats");
              state.skipTurnCheat();
            }),
            cheatAction("score", "Add +1 score", () => {
              this.shell.hideDialog("cheats");
              state.awardScoreCheat();
            }),
            cheatAction("hint", "Show a hint", () => {
              this.shell.hideDialog("cheats");
              state.hintCheat();
            }),
          ]),
        ],
      };
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.online?.destroy();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  const groups: Array<{ group: string; items: string[] }> = [];
  for (const question of QUESTIONS) {
    let entry = groups.find((group) => group.group === question.group);
    if (!entry) {
      entry = { group: question.group, items: [] };
      groups.push(entry);
    }
    entry.items.push(question.text.replace(/\?$/, ""));
  }
  const groupLines = groups.map((group) => `${group.group}: ${group.items.join(" \u00b7 ")}`);

  return h(
    "div",
    {},
    section("Goal", [
      "Each player gets one secret character. Ask yes/no questions, eliminate faces, and guess the opponent's mystery character before they guess yours.",
    ]),
    section("How to play", [
      "On your turn, ask ONE yes/no question about the opponent's character. The game answers truthfully.",
      "Tap cards to flip down anyone who no longer matches. Tap again to flip them back up.",
      "Instead of asking, you may guess a character. A correct guess wins the round; a wrong guess uses your turn.",
      `3 wrong guesses in one round = you lose the round. 3 skipped turns (30s timer) = you lose the round.`,
      `First player to win ${TARGET} rounds wins the match. Questions about names are not allowed - use a Guess instead.`,
    ]),
    section("Question groups", groupLines),
    section("Desktop", [
      "Arrow keys move the card cursor; Space/Enter flips the card at the cursor.",
      "A asks the selected question, G toggles guess mode, Q/E cycle questions.",
      "H help \u00b7 C cheats \u00b7 P/Esc pause \u00b7 R restart \u00b7 M menu.",
    ]),
    section("Mobile", [
      "Tap cards, questions and buttons directly.",
      "The touch pad also has Ask, Guess and Hint.",
    ]),
    section("Campaign", [
      "Campaign mode plays the 100 handcrafted cases in order, then endless 101+.",
      "Win a case to unlock the next; lose and the same case is retried.",
      `The 3-miss rule (max ${MAX_MISS}) and the ${MAX_SKIP}-skip limit stay on in every case.`,
      "Progress and best scores are saved automatically in gamespace.v2.who-is-it.",
    ]),
  );
}

export const whoIsItGame: GameDefinition = {
  meta: {
    id: "who-is-it",
    name: "Who Is It?",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Ask yes/no questions, eliminate faces and guess the mystery character. 100 handcrafted cases, then endless 101+.",
    modes: ["soloBot", "local", "room"],
    layouts: ["hotseat", "single"],
    maxPlayers: 2,
    hiddenInfo: true,
    pixelArt: true,
    hud: [
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "level", label: "LEVEL", initial: "\u2013" },
      { key: "p1", label: "P1", initial: "0" },
      { key: "p2", label: "P2", initial: "0" },
      { key: "miss", label: "MISS", initial: `0/${MAX_MISS}` },
      { key: "skip", label: "SKIP", initial: `0/${MAX_SKIP}` },
      { key: "time", label: "TIME", initial: "\u2013" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "ask", label: "Ask", variant: "primary" },
        { id: "guess", label: "Guess" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new WhoIsItGame(shell, room);
  },
};
