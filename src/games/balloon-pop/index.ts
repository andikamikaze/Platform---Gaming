import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import { BALLOON_ADAPTER, BALLOON_RACE, type BalloonQuestion } from "./online";
import { BalloonPopScene } from "./scene";

class BalloonPopGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BalloonPopScene | null;
  private readonly race: RaceQuizGame<BalloonQuestion, number> | null;
  private readonly raceScene: RaceQuizScene<BalloonQuestion, number> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, BALLOON_RACE, BALLOON_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new BalloonPopScene(shell, {
        onHelp: () => this.help(),
        onCheats: () => this.cheats(),
      });
      this.scenes = [this.scene];
    }
  }

  startRoom(): void {
    this.race?.start();
  }

  pause(paused: boolean): void {
    if (this.raceScene) this.raceScene.setPaused(paused);
    else this.scene?.setPaused(paused);
  }

  restart(): void {
    if (this.race) this.race.rematch();
    else this.scene?.restartLevel();
  }

  newGame(): void {
    if (this.race) return;
    this.scene?.newGame();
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
    if (this.race) {
      this.shell.showCheats({
        note: "Cheats are disabled in online rooms.",
        sections: [
          cheatSection("online", "Online", [
            cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
          ]),
        ],
      });
      return;
    }
    const scene = this.scene;
    if (!scene) return;
    this.shell.showCheats(() => ({
      note: "Cheat runs are not saved as campaign progress or best score.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("auto", "Auto-pop", scene.auto, () => scene.toggleAuto()),
          cheatToggle("reveal", "Highlight target", scene.reveal, () => scene.toggleReveal()),
          cheatToggle("shield", "Rocket shield", scene.shield, () => scene.toggleShield()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("score", "+5 points", () => scene.cheatScore()),
          cheatAction("life", "+1 life", () => scene.cheatLife()),
          cheatAction("time", "+10s time", () => scene.cheatTime()),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    if (!this.scene) {
      return {
        level: 1,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.race?.destroy();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Clear 100 handcrafted levels by reaching each level's target score.",
      "Pop the balloons that match the target color. Wrong colors cost a point; colored rockets cost a life unless shielded.",
      "You have three lives per level. Level 101+ is endless mode.",
    ]),
    section("Controls", [
      "Click or tap a balloon to pop it.",
      "Keys 1-7 pop the highest balloon in that lane.",
      "Touch pad: arrows pick a lane, Pop pops it, Hint highlights the next target.",
      "C cheats, P pause, R restart, H help, K hint.",
    ]),
    section("Scoring", [
      "Small balloons are worth more: S = 3, M = 2, L/XL = 1.",
      "A rocket disguised as a balloon explodes: -1 life, or safe while the rocket shield is on.",
      "Wrong color: -1 point (never below zero).",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted campaign; 101+ is a deterministic endless generator.",
      "Progress and best score are saved in gamespace.v2.balloon-pop.",
    ]),
    h("p", { text: "Press H to reopen this guide." }),
  );
}

export const balloonPopGame: GameDefinition = {
  meta: {
    id: "balloon-pop",
    name: "Balloon Pop",
    category: "kids",
    catLabel: "Kids",
    description:
      "Pop only the balloons that match the target color before time runs out. Dodge disguised rockets, keep your lives, and clear 100 handcrafted levels before the endless 101+ campaign.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "target", label: "TARGET", initial: "RED" },
      { key: "score", label: "SCORE", initial: "0/5" },
      { key: "lives", label: "LIVES", initial: "\u2665\u2665\u2665" },
      { key: "time", label: "TIME", initial: "18s" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "pop", label: "Pop", variant: "primary" },
        { id: "hint", label: "Hint" },
      ],
    },
  },
  create({ shell, room }) {
    return new BalloonPopGame(shell, room);
  },
};
