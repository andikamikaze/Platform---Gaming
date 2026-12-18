import { h } from "../../app/dom";
import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { TennisOnline } from "./online";
import { TennisScene } from "./scene";
import { CHEAT_LIST } from "./session";

class TennisGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TennisScene;
  private readonly online: TennisOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new TennisScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new TennisOnline(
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
    if (this.online) {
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
      note: "Cheats still clear the level, like the legacy game. Best level only counts real progress.",
      sections: [
        cheatSection(
          "toggles",
          "Toggles",
          CHEAT_LIST.map(([key, label]) =>
            cheatToggle(key, label, this.scene.cheatEnabled(key), () => this.scene.toggleCheat(key)),
          ),
        ),
        cheatSection("actions", "Actions", [
          cheatAction("point", "+1 point", () => this.scene.cheatPoint()),
          cheatAction("game", "+1 game", () => this.scene.cheatGame()),
          cheatAction("set", "Win set", () => this.scene.cheatSet()),
          cheatAction("reroll", "New opponent", () => this.scene.reroll()),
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
      "Points make a game, games make the set: 0/15/30/40 with deuce and advantage.",
      "First to the level's target games (win by 2, sudden death once both reach it) wins the set.",
      "Beat 100 handcrafted levels, then continue into endless challenges from level 101+.",
      "The coin toss decides who serves first.",
    ]),
    section("Movement", [
      "Desktop: WASD / arrows, or hold and drag the mouse on the court.",
      "Mobile: the virtual d-pad, or hold and drag a finger on the court.",
      "On your serve, press and drag to aim before you release.",
    ]),
    section("Hitting", [
      "Space / tap-release / the SWING pad button. The ball must be in reach and on your side.",
      "High contact = smash, low contact = lob. Hold Up while hitting for a lob, Down for a drop shot (pad Up/Down works too).",
      "The white marker shows where the ball is coming down.",
    ]),
    section("Serving", [
      "Hold Space / SWING / touch to charge, release in the green zone (45-85%).",
      "Left/right (or drag) places the serve. The serve marker shows FAULT above ~92% power.",
      "The target ring shows where the serve lands: a dot is in, a cross is a fault.",
      "Two faults and the point goes to the opponent.",
    ]),
    section("Levels & score", [
      "HUD: SCORE points \u00b7 GAMES games in the set \u00b7 STATE deuce / advantage / second serve \u00b7 SERVE who serves.",
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Win the set to unlock the next level. Your best level is saved in the gamespace.v2.tennis namespace.",
      "Each level sets the surface (hard, clay, grass) and the CPU's speed, reaction, error and style.",
    ]),
    section("Keys & pad", [
      "H help \u00b7 C cheats \u00b7 I hint \u00b7 P pause \u00b7 R restart \u00b7 [ ] previous / next level \u00b7 B pad.",
      "The touch pad appears automatically on touch devices; SWING serves and hits while the d-pad moves and aims.",
    ]),
    section("Private room", [
      "Two players share the match, one per side; the invite code joins the same court.",
      "Cheats stay off in online rooms; the HUD shows ONLINE instead of a level number.",
    ]),
  );
}

export const tennisGame: GameDefinition = {
  meta: {
    id: "tennis",
    name: "Tennis",
    category: "sports",
    catLabel: "Sports",
    description:
      "Top-down tennis: position, time the swing, charge serves into the green zone and win the set. 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0 \u00b7 0" },
      { key: "games", label: "GAMES", initial: "0-0" },
      { key: "state", label: "STATE", initial: "\u2013" },
      { key: "serve", label: "SERVE", initial: "YOU" },
      { key: "best", label: "BEST", initial: "1" },
      { key: "status", label: "STATUS", initial: "Your serve" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "swing", label: "Swing", variant: "primary" },
      ],
    },
  },
  create({ shell, room }) {
    return new TennisGame(shell, room);
  },
};
