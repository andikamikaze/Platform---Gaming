import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CityOnline } from "./online";
import { CityTakeOverScene } from "./scene";

class CityTakeOverGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CityTakeOverScene;
  private readonly online: CityOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new CityTakeOverScene(shell);
    this.online = room
      ? new CityOnline(createRoomMesh(room, { db: getFirebaseServices().database }), {
          seat: room.seat <= 1 ? (room.seat as 0 | 1) : 0,
          isHost: room.isHost,
          code: room.code,
          levelIndex: this.scene.campaignLevel,
          onState: (state) => this.scene.applyOnlineState(state),
        })
      : null;
    if (this.online) this.scene.setOnline(this.online);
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
    this.scene.dispose();
  }
}

/**
 * City Take Over - 1v1 real-time conquest duel.
 * SoloBot runs the 100-level campaign; Room is a host-authoritative online
 * duel over the WebRTC mesh (the Firestore room stays the lobby).
 */
export const cityTakeOverGame: GameDefinition = {
  meta: {
    id: "city-take-over",
    name: "City Take Over",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Duel 1v1 against the bot or a friend in a private room: grow your cities, upgrade them, and wipe the rival off the map.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "map", label: "MAP", initial: "Boot Camp" },
      { key: "you", label: "YOU", initial: "1c \u00b7 25u" },
      { key: "rival", label: "RIVAL", initial: "1c \u00b7 10u" },
      { key: "time", label: "TIME", initial: "0s" },
      { key: "first", label: "FIRST", initial: "-" },
      { key: "best", label: "BEST", initial: "\u2013" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "cycle", label: "Next" },
        { id: "recruit", label: "+12" },
        { id: "upgrade", label: "Upgrade" },
        { id: "send", label: "Send", variant: "primary" },
        { id: "pct", label: "50/100" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new CityTakeOverGame(shell, room);
  },
};
