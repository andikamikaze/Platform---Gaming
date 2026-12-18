import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CluedoScene } from "./scene";

class CluedoGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CluedoScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CluedoScene(shell, {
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

  newGame(): void {
    this.scene.newGame();
  }

  menu() {
    const setup = (kind: "vsBot" | "pass", seats: number) => () => {
      this.scene.setupGame(kind, seats);
    };
    return {
      eyebrow: "Board",
      title: "Cluedo",
      tagline: "A murder in the mansion! Move with the dice, suggest suspects and weapons, refute rivals' guesses, and name the killer, weapon and room in the case file.",
      badges: ["VS Bot", "Pass & Play"],
      actions: [
        { id: "vsbot3", label: "VS Bot - 3 players", hint: "You (Scarlett) vs 2 bots", primary: true, onSelect: setup("vsBot", 3) },
        { id: "vsbot4", label: "VS Bot - 4 players", hint: "You vs 3 bots", onSelect: setup("vsBot", 4) },
        { id: "pass3", label: "Pass & Play - 3 players", hint: "Share this device", onSelect: setup("pass", 3) },
        { id: "pass4", label: "Pass & Play - 4 players", hint: "Share this device", onSelect: setup("pass", 4) },
        { id: "help", label: "How to play", keepOpen: true, onSelect: () => this.help() },
      ],
    };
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
      note: "Offline only. Peeking ruins the mystery - practice only.",
      sections: [
        cheatSection("case", "Case file", [
          cheatAction("peek", "Peek at the case file", () => {
            this.shell.hideDialog("cheats");
            scene.cheatPeek();
          }),
        ]),
      ],
    }));
  }

  destroy(): void {
    /* Scene timers are owned by the Phaser scene lifecycle. */
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Be first to correctly accuse: name the suspect, weapon and room hidden in the case file.",
    ]),
    section("Your turn", [
      "Roll two dice and tap a highlighted square (rooms end your move; your notebook tracks everything).",
      "Corner rooms have secret passages. If another suggestion pulled you into a room, you may stay and suggest without rolling.",
      "Inside a room, suggest a suspect and a weapon - the room is automatic, and those tokens are pulled into your room.",
    ]),
    section("Refutation", [
      "Clockwise, each rival who holds a named card must secretly show you one. If nobody can, those three cards may be in the case file.",
      "If you are asked to refute, choose which matching card to show. Your hand is marked in your notebook automatically.",
    ]),
    section("Accusation", [
      "You may accuse once per game, at any time on your turn. Wrong accusation eliminates you (you still show cards when asked).",
      "Use the notebook (N) to mark seen cards and narrow the case file before you accuse.",
    ]),
    section("Controls", [
      "Tap ROLL then a highlighted square. Buttons drive suggestions and refutation picks. Space is the context action, N notebook, H help, C cheats, I hint, R restart.",
    ]),
  );
}

export const cluedoGame: GameDefinition = {
  meta: {
    id: "cluedo",
    name: "Cluedo",
    category: "board",
    catLabel: "Board",
    pixelArt: true,
    description:
      "A murder in the mansion! Roll and move room to room, suggest suspects and weapons, watch who refutes you, and accuse the killer, weapon and room.",
    modes: ["soloBot", "local"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: true,
    hud: [
      { key: "turn", label: "TURN", initial: "Scarlett" },
      { key: "room", label: "ROOM", initial: "Hallway" },
      { key: "dice", label: "DICE", initial: "-" },
      { key: "hand", label: "HAND", initial: "0" },
      { key: "seen", label: "SEEN", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "roll", label: "Roll / Go", variant: "primary" },
        { id: "accuse", label: "Accuse", variant: "ghost" },
        { id: "notebook", label: "Notebook", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new CluedoGame(shell);
  },
};
