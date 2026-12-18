/*
 * Clash Royale - arena strategy migrated from Gaming/clash-royale.js.
 * The campaign keeps the legacy 100 handcrafted levels and the endless
 * generator for 101+, with progress stored under gamespace.v2.clash-royale.
 */
import { h } from "../../app/dom";
import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { ClashOnline } from "./online";
import { ClashRoyaleScene } from "./scene";

class ClashRoyaleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ClashRoyaleScene;
  private readonly online: ClashOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new ClashRoyaleScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new ClashOnline(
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
      title: "How to play \u2014 Clash Royale",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    if (this.scene.session.onlineMode) {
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
    const session = this.scene.session;
    const close = (run: () => void): void => {
      run();
      this.shell.hideDialog("cheats");
    };
    this.shell.showCheats(() => ({
      note: "Cheats are for local testing only.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("freeze", "Freeze timer", session.state.frozen, () => session.toggleFreeze()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("elixir", "Full elixir", () => close(() => session.cheatElixir())),
          cheatAction("spawn", "Spawn Knight", () => close(() => session.cheatSpawn())),
          cheatAction("tower", "Damage enemy tower", () =>
            close(() => session.cheatTowerDamage()),
          ),
          cheatAction("win", "Win level", () => close(() => session.cheatWin())),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.scene.session.destroyOnline();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Win 100 handcrafted arena campaign levels. Each level sets towers, AI deck/behavior and starting resources; level 101+ generates endless scenarios.",
      "Destroy more crowns than the enemy before the clock runs out, or destroy the King Tower.",
      "Equal crowns at time-out goes to overtime: the first tower destroyed decides. If overtime ends even, the side with the healthiest remaining tower wins; equal towers is a draw.",
    ]),
    section("Controls", [
      "Select a card in your hand (tap it or press 1-4), then click/tap the arena to deploy it.",
      "Spells can be cast anywhere. Troops and buildings deploy on your side of the river; when an enemy princess tower falls, that lane opens past the river.",
      "Arrows/WASD move the deploy cursor, Enter/Space deploys the selected card.",
      "I hint, H help, C cheats, P/Esc pause, R restart, B toggle the touch pad.",
    ]),
    section("Rules", [
      "Elixir regenerates up to 10 and pays for every card; the last minute is double elixir.",
      "Princess Towers attack nearby enemies; the King Tower activates after damage.",
      "A destroyed tower is a crown. A 2+ crown objective must be met at the end or the level is lost.",
    ]),
    section("HUD", [
      "LEVEL is the campaign level (the room code in a private duel); BEST is your best level and trophies (your seat in a room).",
      "TIME counts down; ELIXIR is yours / 10; CROWNS is yours - the enemy's; NEXT is the next card in your cycle.",
      "MODE shows 1v1, x2 (double elixir or overtime) or room; OBJECTIVE is the current win condition.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted table from the legacy game.",
      "Level 101+ is the deterministic endless generator, seeded by level number.",
      "Trophies, best level and current level are saved in gamespace.v2.clash-royale; old progress is intentionally reset.",
    ]),
    section("Touch pad", [
      "The d-pad moves the deploy cursor; Deploy plays the selected card, Card cycles the selected card slot and Hint shows a tip.",
      "On touch screens you can also tap a card and tap the arena directly.",
    ]),
  );
}

export const clashRoyaleGame: GameDefinition = {
  meta: {
    id: "clash-royale",
    name: "Clash Royale",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Deploy cards, spend elixir and destroy enemy towers in a fast 1v1 arena battle. 100 level campaign then endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "best", label: "BEST", initial: "1 \u00b7 0" },
      { key: "phase", label: "TIME", initial: "3:00" },
      { key: "elixir", label: "ELIXIR", initial: "5/10" },
      { key: "crowns", label: "CROWNS", initial: "0 - 0" },
      { key: "next", label: "NEXT", initial: "\u2014" },
      { key: "mode", label: "MODE", initial: "1v1" },
      { key: "objective", label: "OBJECTIVE", initial: "Win the battle" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "deploy", label: "Deploy", variant: "primary" },
        { id: "card", label: "Card" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new ClashRoyaleGame(shell, room);
  },
};
