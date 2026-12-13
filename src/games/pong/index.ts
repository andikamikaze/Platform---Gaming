import { h } from "../../app/dom";
import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { ABILITIES, ABILITY_TYPES } from "./logic";
import { PongOnline } from "./online";
import { PongScene } from "./scene";
import { CHEAT_LIST } from "./session";

class PongGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PongScene;
  private readonly online: PongOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new PongScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new PongOnline(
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
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: h("p", { class: "shell-cheat-note", text: "Cheats are disabled in online rooms." }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const grid = h("div", { class: "shell-cheats" });
    for (const [key, label] of CHEAT_LIST) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${label}: ${this.scene.cheatEnabled(key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(key);
        button.textContent = `${label}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }
    const point = h("button", { class: "shell-button", type: "button" }, "+1 point");
    point.addEventListener("click", () => this.scene.cheatPoint());
    const win = h("button", { class: "shell-button", type: "button" }, "Win now");
    win.addEventListener("click", () => this.scene.cheatWin());
    grid.append(point, win);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Offline practice only - using any cheat tags the match and skips campaign unlocks.",
        }),
        grid,
      ),
    });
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
      "First to the level target (3-9 points). Miss the ball and your opponent scores.",
      "Win a level to unlock the next one. After level 100 the endless generator continues at 101+.",
    ]),
    section("Controls", [
      "W/S or arrow keys move the paddle, or hover / drag the mouse over the court.",
      "Space pause \u00b7 R restart \u00b7 H help \u00b7 C cheats \u00b7 I hint \u00b7 [ ] previous / next level \u00b7 B touch pad.",
      "Mobile: drag on the court, or hold the up/down buttons below it.",
    ]),
    section("Angles & abilities", [
      "Hit with the paddle edge for sharp returns, the center for flat shots.",
      "Steer the ball into a floating pickup: the last player who touched the ball gains the power for a few seconds.",
      "A coin toss decides who serves first; after each point, the scorer serves.",
    ]),
    section("Levels", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "A straight center corridor is always open, so every arena is fair.",
      "Progress and best level are saved under gamespace.v2.pong.",
    ]),
    h(
      "p",
      { class: "shell-cheat-note" },
      "Pickups: " +
        ABILITY_TYPES.map((type) => `${ABILITIES[type].label} (${ABILITIES[type].dur}s)`).join(
          " \u00b7 ",
        ),
    ),
  );
}

export const pongGame: GameDefinition = {
  meta: {
    id: "pong",
    name: "Pong",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Minimalist Pong duel: angle your shots, grab ability pickups and clear 100 court variants, then endless 101+. First to the level target.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "YOU", initial: "0" },
      { key: "foe", label: "AI", initial: "0" },
      { key: "serve", label: "SERVE", initial: "YOU" },
      { key: "fx", label: "FX", initial: "\u2013" },
      { key: "best", label: "BEST", initial: "1" },
      { key: "status", label: "STATUS", initial: "Serve" },
    ],
    pad: {
      dpad: true,
      actions: [{ id: "hint", label: "Hint", variant: "ghost" }],
    },
  },
  create({ shell, room }) {
    return new PongGame(shell, room);
  },
};
