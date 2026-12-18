import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { Seat } from "./logic";
import { TowerGuardOnline } from "./online";
import { TowerGuardScene } from "./scene";

/**
 * Tower Guard - tower-defense duel against the bot offline, or a two-seat
 * online room defense. 100 handcrafted campaign levels, endless maps at 101+.
 */
class TowerGuardGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TowerGuardScene;
  private readonly online: TowerGuardOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new TowerGuardScene(shell);
    this.online = room
      ? new TowerGuardOnline(
          this.scene.session,
          createRoomMesh(room, { db: getFirebaseServices().database }),
          room.seat <= 1 ? (room.seat as Seat) : 0,
          room.isHost,
          room.code,
        )
      : null;
    if (this.online) this.scene.session.setOnline(this.online);
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.online?.start();
    this.shell.hideRoomLobby();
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
    this.scene.openHelp();
  }

  cheats(): void {
    this.scene.openCheats();
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.online?.destroy();
  }
}

export const towerGuardGame: GameDefinition = {
  meta: {
    id: "tower-guard",
    name: "Tower Guard",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Build Arrow, Frost and Cannon towers on a winding map, share lives with the rival bot and hold 8 waves. 100 campaign levels plus endless 101+, or defend online with a friend.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "lives", label: "LIVES", initial: "12" },
      { key: "wave", label: "WAVE", initial: "0/8" },
      { key: "gold", label: "GOLD", initial: "70" },
      { key: "score", label: "SCORE", initial: "0 - 0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "map", label: "MAP", initial: "Switchback" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "build", label: "BUILD", variant: "primary" },
        { id: "ready", label: "READY" },
        { id: "tool", label: "TOOL" },
        { id: "hint", label: "HINT", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new TowerGuardGame(shell, room);
  },
};
