import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance, GameMenuData, MainMenuHost } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { InvaderOnline } from "./online";
import { SpaceInvadersScene } from "./scene";

class SpaceInvadersGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: SpaceInvadersScene;
  private readonly online: InvaderOnline | null;

  constructor(shell: GameShell, room?: RoomContext, mainMenu?: MainMenuHost) {
    this.shell = shell;
    this.scene = new SpaceInvadersScene(shell, () => mainMenu?.show());
    this.online = room
      ? new InvaderOnline(
          this.scene.session,
          createRoomMesh(room, { db: getFirebaseServices().database }),
          room.seat <= 1 ? (room.seat as 0 | 1) : 0,
          room.isHost,
          room.code,
        )
      : null;
    if (this.online) this.scene.session.setOnline(this.online);
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.online?.start();
    this.scene.startRoom();
    this.shell.hideRoomLobby();
  }

  menu(): GameMenuData {
    return this.scene.menuData();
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
    this.scene.toggleHelp();
  }

  cheats(): void {
    this.scene.toggleCheats();
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.online?.destroy();
  }
}

export const spaceInvadersGame: GameDefinition = {
  meta: {
    id: "space-invaders",
    name: "Space Invaders",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Formation shooter: clear 100 handcrafted invader formations, then endless 101+. Solo, VS Bot, 2P local or online room.",
    modes: ["solo", "soloBot", "local", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "lives", label: "LIVES", initial: "\u2665\u2665\u2665" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "fire", label: "Fire", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room, mainMenu }) {
    return new SpaceInvadersGame(shell, room, mainMenu);
  },
};
