import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { RoadCrossingScene } from "./scene";
import { CHEAT_LIST } from "./session";

class RoadCrossingGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: RoadCrossingScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new RoadCrossingScene(shell, {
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
      note: "Cheats let you finish the trek, but the run is not saved as a best row and does not unlock levels.",
      sections: [
        cheatSection(
          "toggles",
          "Toggles",
          CHEAT_LIST.map(([key, label]) =>
            cheatToggle(key, label, this.scene.cheatEnabled(key), () =>
              this.scene.toggleCheat(key),
            ),
          ),
        ),
        cheatSection("actions", "Actions", [
          cheatAction("lives", "+3 lives", () => this.scene.cheatAction("lives")),
          cheatAction("warp", "Warp +5 rows", () => this.scene.cheatAction("warp")),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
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
      "Race the bot up the road: the first runner to reach the target row wins. Losing all lives eliminates you.",
      "The camera scrolls forward non-stop and speeds up as the leader advances. Fall behind the screen and you lose a life.",
      "Checkpoints on the trek grant a short grace and +1 life (up to the level's starting lives).",
      "A coin flip decides who moves first - the other runner joins 0.7s later.",
    ]),
    section("Controls", [
      "Keyboard: WASD / arrows hop, Space hops forward. R restart, I hint, H help, C cheats, [ / ] previous / next level.",
      "P or Esc pauses (the shared shell owns the pause overlay). Enter starts the level or confirms the result.",
      "Mouse/touch: swipe the board, or tap a tile to hop one step toward it. The D-pad repeats while held.",
    ]),
    section("Hazards", [
      "Cars and trucks - cross through the gaps; highways are fast.",
      "Logs - ride them, touching water is fatal. Lily pads are safe static spots.",
      "Rapids - logs drift fast, don't ride off the edge.",
      "Trains - red lights blink before arrival. Cross only on clear tracks.",
      "Trees and rocks block your hop, go around. Ice keeps you sliding until you leave it.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy treks; 101+ is the deterministic endless generator.",
      "Clear a trek to unlock the next one. Best row and progress are saved under gamespace.v2.road-crossing.",
    ]),
    section("Fair play & cheats", [
      "Every 7th row is safe grass, and every generated world is audited: guaranteed car gaps, log coverage, train windows and a clear column path.",
      "Cheats: god mode, slow motion, freeze camera and quick hops, plus +3 lives and warp. Cheat runs do not save progress.",
    ]),
  );
}

export const roadCrossingGame: GameDefinition = {
  meta: {
    id: "road-crossing",
    name: "Road Crossing",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Race a rival across procedurally generated roads, rivers and rails. The camera never stops - keep hopping! 100 handcrafted treks, endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    pixelArt: true,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "target", label: "TARGET", initial: "40" },
      { key: "score", label: "ROW", initial: "0" },
      { key: "lives", label: "LIVES", initial: "3" },
      { key: "rival", label: "BOT", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "first", label: "FIRST", initial: "–" },
    ],
    pad: {
      dpad: true,
      actions: [{ id: "hint", label: "Hint", variant: "ghost" }],
    },
  },
  create({ shell }) {
    return new RoadCrossingGame(shell);
  },
};
