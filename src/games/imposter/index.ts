import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { OnlineImposterAction, OnlineImposterState } from "./online";
import { ImposterOnline } from "./online-controller";
import { ImposterScene } from "./scene";

class ImposterGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ImposterScene;
  private readonly online: ImposterOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new ImposterScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new ImposterOnline(
          room as RoomContext<OnlineImposterState, OnlineImposterAction>,
          this.scene.session,
        )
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
    const scene = this.scene;
    this.shell.showCheats(() => ({
      note: "Cheat runs are marked assisted and do not unlock campaign progress.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("word", "Reveal secret word", scene.revealWordEnabled, () =>
            scene.applyCheat("word"),
          ),
          cheatToggle("imposters", "Reveal imposters", scene.revealImpostersEnabled, () =>
            scene.applyCheat("imposters"),
          ),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("crew", "Crew win now", () => {
            this.shell.hideDialog("cheats");
            scene.applyCheat("crew");
          }),
          cheatAction("imp", "Imposters win now", () => {
            this.shell.hideDialog("cheats");
            scene.applyCheat("imp");
          }),
        ]),
      ],
    }));
  }

  destroy(): void {
    this.online?.destroy();
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Most players are Crew and share one secret word. The Imposter only knows the category.",
      "Crew win by voting out every imposter and surviving their last guess. Imposters win if an innocent is voted out, or if a caught imposter guesses the word.",
    ]),
    section("One match", [
      "Everyone gives a clue of three words or fewer. Crew clues should prove you know the word without saying it; imposters bluff.",
      "Read the clues, discuss at the table, then vote. You cannot vote for yourself.",
      "A tied vote goes to a runoff. If the runoff ties again, imposters win.",
      "If an imposter is voted out they get one last guess at the secret word.",
    ]),
    section("Campaign", [
      "100 handcrafted matches, then endless tables from level 101+.",
      "Each level adds bots, sharper bots, shorter discussion or a second imposter. Some levels make you the imposter.",
      "A fair win unlocks the next level. Progress is saved in gamespace.v2.imposter.",
    ]),
    section("Desktop", [
      "Arrow keys move between buttons; Enter or Space activates the selected one.",
      "H help \u00b7 C cheats \u00b7 P/Esc pause \u00b7 R restart.",
    ]),
    section("Mobile", [
      "Tap buttons, seats and the stage directly.",
      "The touch pad moves the selection and has Select and Next actions.",
    ]),
  );
}

export const imposterGame: GameDefinition = {
  meta: {
    id: "imposter",
    name: "Imposter",
    category: "casual",
    catLabel: "Casual",
    description:
      "Blend in, give clues and vote out the liar. 100 campaign matches vs AI bots, then endless tables.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: true,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "CLEARED", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "left", label: "ALIVE", initial: "4" },
      { key: "role", label: "ROLE", initial: "Crew" },
      { key: "round", label: "ROUND", initial: "1" },
      { key: "category", label: "CATEGORY", initial: "-" },
      { key: "phase", label: "PHASE", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "act", label: "Select", variant: "primary" },
        { id: "advance", label: "Next", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new ImposterGame(shell, room);
  },
};
