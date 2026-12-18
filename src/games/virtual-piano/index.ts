import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { OnlinePianoAction, OnlinePianoState } from "./online";
import { VirtualPianoOnline } from "./online-controller";
import { VirtualPianoScene } from "./scene";

class VirtualPianoGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: VirtualPianoScene;
  private readonly online: VirtualPianoOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new VirtualPianoScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new VirtualPianoOnline(room as RoomContext<OnlinePianoState, OnlinePianoAction>)
      : null;
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.online?.start();
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  newGame(): void {
    if (this.online) return;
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
    this.shell.showCheats(() => ({
      note: "Cheats only change your screen; the campaign still saves the level you clear.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("noWrong", "Ignore wrong notes", this.scene.cheatEnabled("noWrong"), () =>
            this.scene.toggleCheat("noWrong"),
          ),
          cheatToggle("slow", "Half tempo", this.scene.cheatEnabled("slow"), () =>
            this.scene.toggleCheat("slow"),
          ),
          cheatToggle("labels", "Always show labels", this.scene.cheatEnabled("labels"), () =>
            this.scene.toggleCheat("labels"),
          ),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("cycle-labels", "Cycle key labels (notes / keys / off)", () =>
            this.scene.cycleLabels(),
          ),
          cheatAction("skip", "Skip / clear level", () => this.scene.skipLevelCheat()),
          cheatAction("reset", "Reset campaign progress", () =>
            this.scene.resetProgressCheat(),
          ),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    if (this.online) {
      return {
        level: 1,
        disabled: true,
        hint: "Level jumps are unavailable in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.online?.destroy();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Modes", [
      "Challenge is the campaign: repeat each melody in order, stay under the miss limit and clear the level.",
      "Free play turns every key into a ribbon of light with no target.",
      "Listen plays a melody with falling lights; Learn waits for you to find each glowing key.",
      "Press M or the Mode pad button to cycle modes.",
    ]),
    section("Challenge", [
      "Levels 1-100 are the handcrafted melodies from the original game; 101+ is a deterministic endless generator.",
      "A correct note advances the melody. A wrong note costs a miss; too many misses fail the level.",
      "Clear a level to unlock the next one and raise your best score. Progress is saved under gamespace.v2.virtual-piano.",
      "Hint highlights the next key; the upcoming notes are shown as coloured dots above the keyboard.",
    ]),
    section("Controls", [
      "Tap or click the piano keys - several fingers at once work.",
      "Computer keyboard: the Z.. / row from C3 and the Q.. ] row from C4. In Challenge the legacy A W S E D F T G Y H U J K O L P letters also play notes.",
      "H help, C cheats, P or Esc pause, R restart, M mode, Space play/pause, Left/Right song, Up/Down octave.",
      "H, C, P and R are reserved by the shell, so play those notes by tapping their keys.",
    ]),
    section("Mobile pad", [
      "Hint - highlight the next note.",
      "Mode - cycle Challenge / Free / Listen / Learn.",
      "Song - next melody in Listen and Learn.",
      "Oct- / Oct+ - transpose the computer keyboard in Free, Listen and Learn.",
      "Sustain - hold the light trails longer.",
      "Play - pause or resume a Listen / Learn melody.",
    ]),
    section("Cheats", [
      "Ignore wrong notes, half tempo and always-on labels are toggles.",
      "Cycle key labels shows note names, computer keys, or nothing.",
      "Skip / clear level finishes the current challenge level; Reset campaign progress starts again at level 1.",
    ]),
  );
}

export const virtualPianoGame: GameDefinition = {
  meta: {
    id: "virtual-piano",
    name: "Virtual Piano",
    category: "music",
    catLabel: "Music",
    description:
      "Play a glowing three-octave piano and repeat melodies across 100 handcrafted challenge levels, then endless 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "mode", label: "MODE", initial: "CHALLENGE" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "note", label: "NOTE", initial: "\u2013" },
      { key: "progress", label: "PRG", initial: "0/4" },
      { key: "miss", label: "MISS", initial: "0/1" },
      { key: "accuracy", label: "ACC", initial: "0%" },
      { key: "best", label: "BEST", initial: "0%" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hint", label: "Hint" },
        { id: "mode", label: "Mode" },
        { id: "song", label: "Song" },
        { id: "octDown", label: "Oct-" },
        { id: "octUp", label: "Oct+" },
        { id: "sustain", label: "Sustain", variant: "ghost" },
        { id: "play", label: "Play", variant: "primary" },
      ],
    },
  },
  create({ shell, room }) {
    return new VirtualPianoGame(shell, room);
  },
};
