import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { RaceQuizGame } from "../../core/rooms/race-quiz";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { RaceQuizScene, mountRace } from "../../shell/RaceQuizScene";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { ShapeSorterLevel } from "./levels";
import { SHAPE_ADAPTER, SHAPE_RACE } from "./online";
import { ShapeSorterScene } from "./scene";

class ShapeSorterGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ShapeSorterScene | null;
  private readonly race: RaceQuizGame<ShapeSorterLevel, number> | null;
  private readonly raceScene: RaceQuizScene<ShapeSorterLevel, number> | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    if (room) {
      this.scene = null;
      const mounted = mountRace(shell, room, SHAPE_RACE, SHAPE_ADAPTER);
      this.race = mounted.race;
      this.raceScene = mounted.scene;
      this.scenes = [mounted.scene];
    } else {
      this.race = null;
      this.raceScene = null;
      this.scene = new ShapeSorterScene(shell, {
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
    else this.scene?.restartMatch();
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
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: h("p", { class: "shell-cheat-note", text: "Cheats are disabled in online rooms." }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const scene = this.scene;
    if (!scene) return;
    const toggle = (label: string, key: "reveal" | "auto" | "shield" | "dizzy"): DialogAction => ({
      label: `${label}: ${scene.isCheatOn(key) ? "ON" : "OFF"}`,
      onClick: () => {
        scene.toggleCheat(key);
        this.cheats();
      },
    });

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheat runs are marked assisted and do not count toward the best win streak.",
      }),
      actions: [
        toggle("Reveal answer", "reveal"),
        toggle("Auto-play my turn", "auto"),
        toggle("Heart shield", "shield"),
        toggle("Clumsy bot", "dizzy"),
        { label: "+1 heart", onClick: () => scene.addHeartCheat() },
        { label: "Skip puzzle", onClick: () => scene.skipCheat() },
        { label: "Turn all off", onClick: () => scene.clearCheats() },
      ],
    });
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
      "A puzzle appears at the top. Send it to the right bin before your rival does!",
      "You and the rival take turns. A correct bin gives +1 point; a wrong bin costs 1 heart.",
      "First to 8 points wins the match. Run out of hearts and you lose.",
    ]),
    section("Puzzle types", [
      "Shapes: tap the bin with the same shape.",
      "Colors: tap the bin with the same color.",
      "Words: look at the shape, then tap its name.",
      "Counting: count the shapes, then tap that number.",
      "Patterns: what comes next? Tap the missing shape.",
      "Odd one out: three are the same - tap the different one.",
    ]),
    section("Desktop", [
      "Keys 1-4 pick a bin.",
      "H help, C cheats, P pause, R restart, Enter rematch, Esc close dialogs.",
    ]),
    section("Mobile", [
      "Tap a bin on the board, or use the 1-4 buttons on the touch pad.",
      "Cheats and Pause live in the top bar.",
    ]),
    section("Campaign", [
      "100 handcrafted levels in order, then endless generated levels from 101.",
      "Progress, best level and best win streak are saved automatically in gamespace.v2.shape-sorter.",
    ]),
  );
}

export const shapeSorterGame: GameDefinition = {
  meta: {
    id: "shape-sorter",
    name: "Shape Sorter",
    category: "kids",
    catLabel: "Kids",
    description:
      "Race a rival: solve each shape puzzle and tap the matching bin. First to 8 points wins - wrong picks cost hearts! 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "YOU", initial: "0/8" },
      { key: "rival", label: "RIVAL", initial: "0/8 \u2665\u2665\u2665" },
      { key: "hearts", label: "HEARTS", initial: "\u2665\u2665\u2665" },
      { key: "turn", label: "TURN", initial: "YOU" },
      { key: "kind", label: "TYPE", initial: "SHAPES" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "bin1", label: "1", variant: "primary" },
        { id: "bin2", label: "2" },
        { id: "bin3", label: "3" },
        { id: "bin4", label: "4" },
      ],
    },
  },
  create({ shell, room }) {
    return new ShapeSorterGame(shell, room);
  },
};
