import { h } from "../../app/dom";
import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance, GameMenuData, MainMenuHost } from "../../engine/types";
import { cheatAction, cheatCustom, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { CheatAction, CheatFlags, CheatKey } from "./logic";
import { ZombieOnline } from "./online";
import { ZombieSurvivalScene } from "./scene";

const CHEAT_TOGGLES: ReadonlyArray<{ key: CheatKey; label: string }> = [
  { key: "god", label: "God mode" },
  { key: "onehit", label: "One-hit kills" },
  { key: "ammo", label: "Infinite ammo" },
  { key: "slowmo", label: "Slow motion x0.5" },
  { key: "freeze", label: "Freeze zombies" },
];

const CHEAT_ACTIONS: ReadonlyArray<{ action: CheatAction; label: string }> = [
  { action: "heal", label: "Full heal" },
  { action: "score", label: "+500 score" },
  { action: "skip", label: "Clear current wave" },
  { action: "boss", label: "Spawn boss" },
  { action: "weapon", label: "Cycle weapon" },
  { action: "skill", label: "+1 random skill" },
  { action: "reroll", label: "Reroll layout" },
];

class ZombieSurvivalGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ZombieSurvivalScene;
  private readonly online: ZombieOnline | null;

  constructor(shell: GameShell, room?: RoomContext, mainMenu?: MainMenuHost) {
    this.shell = shell;
    this.scene = new ZombieSurvivalScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onMenu: () => mainMenu?.show(),
    });
    this.online = room
      ? new ZombieOnline(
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

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Zombie Survival",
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
    this.shell.showCheats(() => {
      const cheats: CheatFlags = this.scene.cheats;
      return {
        note: "Using cheats marks the run - best score and campaign progress are not saved.",
        sections: [
          cheatSection(
            "toggles",
            "Toggles",
            CHEAT_TOGGLES.map((entry) =>
              cheatToggle(entry.key, entry.label, cheats[entry.key], () =>
                this.scene.toggleCheat(entry.key),
              ),
            ),
          ),
          cheatSection(
            "actions",
            "Actions",
            CHEAT_ACTIONS.map((entry) =>
              cheatAction(entry.action, entry.label, () =>
                this.scene.runCheatAction(entry.action),
              ),
            ),
          ),
          cheatSection("level", "Level", [
            cheatCustom("jump", "Jump to level", this.levelJump()),
            cheatAction("hint", "Hint", () => {
              this.shell.hideDialog("cheats");
              this.scene.hint();
            }),
          ]),
        ],
      };
    });
  }

  private levelJump(): HTMLElement {
    const levelInput = h("input", {
      class: "cheat-input",
      type: "number",
      min: 1,
      max: 9999,
      placeholder: "Level #",
      "aria-label": "Level number",
    });
    const jump = (): void => {
      const value = Math.floor(Number(levelInput.value));
      if (!Number.isFinite(value) || value < 1) return;
      this.shell.hideDialog("cheats");
      this.scene.loadLevel(value);
    };
    return h(
      "div",
      { class: "cheat-text" },
      levelInput,
      h("button", { class: "shell-button", type: "button", onclick: jump }, "Load level"),
    );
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
      "Campaign mode: 100 handcrafted levels. Every level is a curated arena/wave scenario with a clear objective.",
      "Clear each wave, draft a skill, then continue to the next level. Level 100 is the boss milestone; 101+ is the deterministic endless generator.",
      "You only lose when the horde takes you down. Score, kills and drafted skills carry across levels in a run.",
    ]),
    section("Desktop controls", [
      "WASD / arrow keys move - the mouse aims (auto-aim when there is no pointer).",
      "Click or Space attacks (hold for auto-attack) - Shift or right-click dashes (brief invulnerability).",
      "1-3 pick a draft skill - I hint - H help - C cheats - R restart - P pause.",
    ]),
    section("Mobile controls", [
      "D-pad to move - HIT to attack (auto-aims at the nearest zombie) - DASH to dodge.",
      "The hint button toggles tactical tips.",
    ]),
    section("Combat", [
      "Zombies raise their arms and show a red ! before striking - step away or dash during the wind-up.",
      "Your hits knock zombies back and interrupt their wind-ups.",
      "The boss telegraphs a stomp ring and a charge lane, and summons minions. Keep moving.",
    ]),
    section("Roguelite draft", [
      "After each cleared wave or level pick 1 of 3 skills. Every skill stacks without limit - combine burn, frost, corpse bombs and orbit blades.",
      "The draft auto-picks after 25 seconds, so keep moving.",
    ]),
    section("Loot", [
      "Weapons: Katana, War Hammer, Spear, Pistol, Shotgun, SMG, Rail Rifle (guns use ammo; empty guns revert to the bat).",
      "Items: medkit, ammo box, gem (score), coffee (speed), shield (blocks 2 hits), nuke (clears the screen).",
    ]),
    section("Campaign", [
      "Progress and the best score are stored in the gamespace.v2.zombie-survival namespace.",
      "A cleared level unlocks the next one. Cheat-assisted runs never save progress.",
    ]),
  );
}

export const zombieSurvivalGame: GameDefinition = {
  meta: {
    id: "zombie-survival",
    name: "Zombie Survival",
    category: "action",
    catLabel: "Action",
    description:
      "Roguelite arena: dodge telegraphed attacks, draft endless skill combos, grab weapon drops and survive the 100-level campaign.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "wave", label: "WAVE", initial: "1/1" },
      { key: "hp", label: "HP", initial: "100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "kills", label: "KILLS", initial: "0/0" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "cheat", label: "CHEAT", initial: "off" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hit", label: "Hit", variant: "primary" },
        { id: "dash", label: "Dash" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room, mainMenu }) {
    return new ZombieSurvivalGame(shell, room, mainMenu);
  },
};
