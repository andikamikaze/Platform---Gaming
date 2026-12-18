import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { BattleshipState } from "./logic";
import type { OnlineBattleAction } from "./online";
import { BattleOnline } from "./online-controller";
import { BattleshipScene } from "./scene";

class BattleshipGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BattleshipScene;
  private readonly online: BattleOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new BattleshipScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new BattleOnline(room as RoomContext<BattleshipState, OnlineBattleAction>, this.scene.session)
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
    if (scene.session.onlineMode) {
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
    this.shell.showCheats(() => ({
      note: "Cheat runs are marked assisted and do not save campaign progress or the best score.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("reveal", "Reveal fleet", scene.revealEnabled, () => scene.toggleRevealCheat()),
          cheatToggle("mines", "Reveal mines", scene.minesEnabled, () => scene.toggleMinesCheat()),
          cheatToggle("freeze", "Freeze AI", scene.freezeEnabled, () => scene.toggleFreezeCheat()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("cash", "+ $500", () => scene.addCashCheat()),
          cheatAction("snipe", "Guaranteed hit", () => scene.snipeCheat()),
          cheatAction("stun", "Disable enemy", () => scene.stunCheat()),
          cheatAction("win", "Sink all - win", () => {
            this.shell.hideDialog("cheats");
            scene.winCheat();
          }, { variant: "primary" }),
        ]),
      ],
    }));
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

  return h(
    "div",
    {},
    section("Goal", [
      "Deploy your fleet, hunt the enemy fleet and sink all five ships before yours go down.",
      "Hits earn credits; sinking a ship pays a bonus and reveals it.",
      "A miss passes the turn; a hit lets you fire again.",
    ]),
    section("Desktop", [
      "Select a ship, then click your grid to deploy it. Ships need a 1-cell gap.",
      "R rotates - 1-5 selects a ship - Auto asks for confirmation before deploying.",
      "Arrow keys or WASD move the cursor; Enter or click fires.",
      "Right-click cancels targeting or rotates the selected ship.",
      "H help - C cheats - P pause - Shift+R restart - I hint.",
    ]),
    section("Mobile", [
      "Tap a ship, then tap your grid to deploy. Tap enemy waters to fire.",
      "The pad moves the cursor and has Place/Fire, Rotate and Hint.",
      "Fleet and shop buttons sit above and below the two grids.",
    ]),
    section("Weapons", [
      "Mine: lay it on your own waters; it skips the enemy's next turn. Mines can be laid during deployment too.",
      "Radar scans a 3x3 area and always passes the turn.",
      "Airstrike hits a plus shape and passes the turn when it misses.",
      "Torpedo runs along a full row or column until it hits a ship; R flips the axis.",
      "Aircraft bombs a 3x2 area; submarine guarantees a hit plus a 3x3 sonar sweep.",
      "Nuclear sinks every ship in a 3x3 blast; EMP disables the enemy's next turn; Repair patches your worst-hit ship.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy levels; 101+ is a deterministic endless generator.",
      "Some levels cap the number of shots you may fire - watch the GOAL chip.",
      "Progress and best score are saved automatically in gamespace.v2.battleship.",
      "2P mode is pass-and-play: each player deploys in secret behind the pass-device shield, then turns alternate.",
    ]),
  );
}

export const battleshipGame: GameDefinition = {
  meta: {
    id: "battleship",
    name: "Battleship",
    category: "board",
    catLabel: "Board",
    pixelArt: true,
    description:
      "Place your fleet, hunt the enemy, spend credits on mines and special weapons and sink all five ships first. 100 handcrafted levels, endless 101+.",
    modes: ["soloBot", "local", "room"],
    layouts: ["hotseat", "single"],
    maxPlayers: 2,
    hiddenInfo: true,
    hud: [
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "goal", label: "GOAL", initial: "Sink 5" },
      { key: "money", label: "CREDITS", initial: "$60" },
      { key: "shots", label: "SHOTS", initial: "0" },
      { key: "hits", label: "HITS", initial: "0" },
      { key: "sunk", label: "ENEMY", initial: "0/5" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "act", label: "Fire", variant: "primary" },
        { id: "rotate", label: "Rotate" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new BattleshipGame(shell, room);
  },
};
