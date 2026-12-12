/*
 * Clash Smash - slingshot dash arena action migrated from Gaming/clash-smash.js.
 * The campaign keeps the legacy 100 handcrafted levels and the endless
 * generator for 101+, with progress stored under gamespace.v2.clash-smash.
 */
import { h } from "../../app/dom";
import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { ClashSmashOnline } from "./online";
import { ClashSmashScene } from "./scene";

class ClashSmashGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ClashSmashScene;
  private readonly room: RoomContext | null;
  private online: ClashSmashOnline | null = null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.room = room ?? null;
    this.scene = new ClashSmashScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  startRoom(): void {
    if (this.room && !this.online) {
      this.online = new ClashSmashOnline(
        this.scene.session,
        createRoomMesh(this.room, { db: getFirebaseServices().database }),
        this.room.seat <= 1 ? (this.room.seat as 0 | 1) : 0,
        this.room.isHost,
        this.room.code,
      );
      this.scene.setOnline(this.online);
    }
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
      title: "How to play \u2014 Clash Smash",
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
    const session = this.scene.session;
    const grid = h("div", { class: "shell-cheats" });
    const action = (label: string, run: () => void, keepOpen = true): void => {
      const button = h("button", { class: "shell-button", type: "button" }, label);
      button.addEventListener("click", () => {
        run();
        if (keepOpen) this.cheats();
        else this.shell.hideDialog("cheats");
      });
      grid.append(button);
    };

    action(`God mode: ${session.run.god ? "ON" : "OFF"}`, () => this.scene.session.toggleGod());
    action("Full HP", () => this.scene.session.cheatHeal());
    action("Kill all enemies", () => this.scene.session.cheatKillAll());
    action("Skip stage", () => this.scene.skipStage(), false);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheats disable star, coin and best-score rewards for this run.",
        }),
        grid,
      ),
    });
  }

  destroy(): void {
    this.online?.destroy();
    this.online = null;
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Clear enemy waves and reach the gate, or defeat the boss.",
      "Earn up to 3 stars: clear, finish with 50%+ HP, and beat the time target.",
      "100 handcrafted levels, then a deterministic endless generator from 101+.",
    ]),
    section("Controls", [
      "Drag anywhere to aim (slingshot); release to dash-smash.",
      "Hit 3+ enemies in one dash for a combo bonus.",
      "Dashing gives a brief invulnerability window.",
      "Online room: both seats share one hero, and either player can dash; the host runs the arena.",
      "Keyboard: H help, C cheats, P/Esc pause, R restart, I hint, B touch pad.",
    ]),
    section("Arena", [
      "Bushes give cover and hide you; dashing out of a bush gives bonus damage.",
      "Hedge walls block movement; destructible blocks break after hits.",
      "Bees are fast and hover, minions chase, and the spider boss has three phases with web shots and bee spawns.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted table from the legacy game.",
      "Level 101+ is the seeded endless generator (same arena for the same level number).",
      "Stars, best score, coins and current level are saved in gamespace.v2.clash-smash; old progress is intentionally reset.",
    ]),
    section("Touch pad", [
      "Drag anywhere on the arena to aim and release to dash.",
      "The pad buttons provide Hint and Restart; the shell header has Pause, Help and Cheats.",
    ]),
  );
}

export const clashSmashGame: GameDefinition = {
  meta: {
    id: "clash-smash",
    name: "Clash Smash",
    category: "action",
    catLabel: "Action",
    description:
      "Drag to aim, release to dash-smash through arenas. Clear waves, beat the boss, and earn stars. 100 level campaign then endless 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "hp", label: "HP", initial: "100%" },
      { key: "combo", label: "COMBO", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "restart", label: "Restart", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new ClashSmashGame(shell, room);
  },
};
