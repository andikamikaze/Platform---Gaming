import { h } from "../../app/dom";
import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatMenuOptions } from "../../shell/CheatMenu";
import type { GameActionSection, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { AlienSiegeOnline } from "./online";
import {
  AlienSiegeScene,
  buildingOptions,
  powerOptions,
  researchOptions,
  unitOptions,
} from "./scene";

class AlienSiegeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: AlienSiegeScene;
  private readonly online: AlienSiegeOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new AlienSiegeScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onMenu: (kind) => this.shell.openActions(kind),
      onLevels: () => this.openLevels(),
    });
    this.shell.setActionProvider(() => this.actionSections());
    this.online = room
      ? new AlienSiegeOnline(
          this.scene.session,
          createRoomMesh(room, { db: getFirebaseServices().database }),
          room.seat === 1 ? 1 : 0,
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

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Alien Siege",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    this.shell.showCheats(() => this.cheatMenuOptions());
  }

  private cheatMenuOptions(): CheatMenuOptions {
    const S = this.scene.state;
    const cheats = S?.cheats ?? {};
    const toggle = (id: string, label: string, value: boolean, run: () => void) => ({
      kind: "toggle" as const,
      id,
      label,
      value,
      onChange: run,
    });
    const action = (
      id: string,
      label: string,
      run: () => void,
      variant?: "primary" | "danger",
    ) => ({ kind: "action" as const, id, label, variant, onSelect: run });

    return {
      note: "Using cheats marks the run: best scores, stars and campaign progress are not saved.",
      sections: [
        {
          id: "resources",
          label: "Resources",
          controls: [
            action("res", "+5000 resources", () => this.scene.cheat("res")),
            toggle("inf", "Infinite resources", Boolean(cheats.inf), () => this.scene.cheat("inf")),
            action("tech", "Max research", () => this.scene.cheat("tech")),
          ],
        },
        {
          id: "army",
          label: "Army",
          controls: [
            action("army", "Call army", () => this.scene.cheat("army")),
            action("heal", "Restore all", () => this.scene.cheat("heal")),
            action("wipe", "Kill all aliens", () => this.scene.cheat("wipe"), "danger"),
            action("wave", "Next wave now", () => this.scene.cheat("wave")),
          ],
        },
        {
          id: "world",
          label: "World",
          controls: [
            toggle("inst", "Instant build & production", Boolean(cheats.inst), () => this.scene.cheat("inst")),
            toggle("god", "God mode", Boolean(cheats.god), () => this.scene.cheat("god")),
            toggle("reveal", "Radar active", Boolean(cheats.reveal), () => this.scene.cheat("reveal")),
          ],
        },
        {
          id: "system",
          label: "System",
          controls: [
            toggle("sound", "Sound", this.scene.soundOn, () => this.scene.toggleSound()),
            action("speed", `Speed x${this.scene.session.speed}`, () => this.scene.cheat("speed")),
            action("hint", "Hint", () => this.scene.showHint()),
            action(
              "win",
              "Win now",
              () => {
                this.scene.cheat("win");
                this.shell.hideDialog("cheats");
              },
              "primary",
            ),
          ],
        },
        {
          id: "campaign",
          label: "Campaign",
          controls: [
            action("prev", "Previous level", () => {
              this.shell.hideDialog("cheats");
              this.scene.prevLevel();
            }),
            action("next", "Next level", () => {
              this.shell.hideDialog("cheats");
              this.scene.nextLevel();
            }),
            action("pick", "Pick level...", () => {
              this.shell.hideDialog("cheats");
              this.openLevels();
            }),
          ],
        },
      ],
    };
  }

  destroy(): void {
    this.online?.destroy();
  }

  /* ------------------------------ actions drawer ---------------------------- */

  private actionSections(): GameActionSection[] {
    const S = this.scene.state;
    const section = (
      id: string,
      label: string,
      items: Array<{ id: string; label: string; hint?: string; disabled?: boolean; run: () => void }>,
    ): GameActionSection => ({
      id,
      label,
      actions: items.map((item) => ({
        id: item.id,
        label: item.label,
        hint: item.hint,
        disabled: item.disabled,
        onSelect: item.run,
      })),
    });

    const sections: GameActionSection[] = [
      section(
        "build",
        "Build",
        buildingOptions("build").map((option) => ({
          id: option.id,
          label: option.name,
          hint: option.cost,
          run: () => this.scene.beginPlacement(option.id),
        })),
      ),
      section(
        "defense",
        "Defense",
        buildingOptions("defense").map((option) => ({
          id: option.id,
          label: option.name,
          hint: option.cost,
          run: () => this.scene.beginPlacement(option.id),
        })),
      ),
      section(
        "units",
        "Units",
        unitOptions(S).map((option) => ({
          id: option.id,
          label: option.name,
          hint: option.why || option.cost,
          disabled: Boolean(option.why),
          run: () => this.scene.queueUnit(option.id),
        })),
      ),
      section(
        "research",
        "Research",
        researchOptions(S).map((option) => ({
          id: option.id,
          label: option.name,
          hint: option.why || "Ready",
          disabled: Boolean(option.why),
          run: () => this.scene.startResearch(option.id),
        })),
      ),
      section(
        "powers",
        "Powers",
        powerOptions(S).map((option) => ({
          id: option.id,
          label: option.name,
          hint: option.why || option.cost,
          disabled: Boolean(option.why),
          run: () => this.scene.activatePower(option.id),
        })),
      ),
      section(
        "commands",
        "Commands",
        this.scene.commandItems().map((option) => ({
          id: option.action,
          label: option.label,
          disabled: !option.enabled,
          run: () => this.scene.runCommand(option.action),
        })),
      ),
    ];
    return sections.filter((entry) => entry.actions.length > 0);
  }

  private openLevels(): void {
    this.shell.hideDialog("result");
    const input = h("input", {
      type: "number",
      min: 1,
      max: 9999,
      value: String(this.scene.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.shell.hideDialog("levels");
      this.scene.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Campaign levels",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} handcrafted levels, then a deterministic endless generator from 101+. Unlocked: ${this.scene.session.unlocked}. Best score: ${this.scene.session.bestScore}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.scene.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.scene.levelIndex + 1) }, "Next"),
          input,
          h("button", { class: "shell-button", type: "button", onclick: () => load(Number(input.value)) }, "Load level"),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Insect aliens attack your base by land, sea and air. HQ destroyed = defeat.",
      "Missions: survive all waves, destroy the hive, kill the Queen or boss, capture locations, or protect the naval/air base.",
      "Every level is generated from a validated seed: land routes, coast and resource nodes are always reachable.",
    ]),
    section("Economy", [
      "Six resources: Energy (Power Generator), Metal, Credits, Fuel (Resource Factory), Bio (alien drops), Data (Research Lab).",
      "Laser and Tesla turrets spend Energy when firing. Buildings such as factories, airbase and lab drain Energy per second.",
      "Vehicles, ships, aircraft and robots burn Fuel while moving; at zero Fuel they slow to 40%.",
    ]),
    section("Build & defend", [
      "Start with one HQ per base; the Build menu adds Power Generator, Resource Factory, Barracks, Vehicle Factory, Airbase, Naval Shipyard, Radar and Lab.",
      "Defense menu: MG, Laser, Missile, Tesla, Anti-Air, Anti-Tank, Naval Defense, Coastal Cannon, Bunker, Wall.",
      "Shipyard and naval turrets need nearby water. Place buildings within 11 tiles of your base.",
    ]),
    section("Units", [
      "Ground: infantry, heavy, sniper, medic, engineer, tank, APC, artillery, robots.",
      "Sea: patrol boat, frigate, destroyer, submarine, carrier. Air: fighter, bomber, helicopter, gunship, drones.",
      "Select units, then right-click (or tap twice) to move/attack. APC, transport helicopter and bunker carry infantry.",
    ]),
    section("Research & powers", [
      "Research Lab unlocks nine 3-level trees: infantry, vehicles, naval, air, robots, weapons, armor, AI, alien biology.",
      "Radar Station enables Commander Powers: Airstrike, Orbital Laser, Stasis Field, Supply Drop and Repair Wave.",
      "AI Technology enables auto-defend, auto-repair, auto-rebuild and focus fire toggles.",
    ]),
    section("Controls - desktop", [
      "Left click select (double click = all of a type), left drag = box select, right click = move/attack/board.",
      "WASD / arrows pan, mouse wheel zoom, Space+drag or middle drag pans.",
      "Q attack-move, X stop, H hold, E ability, Z unload, F center HQ, V patrol.",
      "B build, T defense, U units, R research, G powers, I hint, Ctrl+A select army, Ctrl+1-9 group, 1-9 recall.",
      "Top bar: Help and Cheats. P or Esc pauses; H is hold position, not help.",
    ]),
    section("Controls - touch", [
      "Tap = select, double-tap = move/attack, drag = box select.",
      "Pad: D-pad pans the camera; Build, Units, Army, A-Move, Stop, Power, Hint.",
    ]),
    section("Campaign", [
      "100 handcrafted levels from the legacy game, then deterministic endless levels 101+.",
      "A win unlocks the next level. Progress and best score are stored in gamespace.v2.alien-siege.",
      "Stars: win, lose at most 15 units/buildings, and no cheats.",
      "2-player room: both seats command one shared base (co-op); cheats are disabled in a room.",
    ]),
  );
}

export const alienSiegeGame: GameDefinition = {
  meta: {
    id: "alien-siege",
    name: "Alien Siege",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "RTS + tower defense against insect aliens: build a base, train land/sea/air units, research tech and hold 100 campaign levels plus endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "wave", label: "WAVE", initial: "0" },
      { key: "mission", label: "MISSION", initial: "Defend" },
      { key: "resources", label: "RES", initial: "E 80 M 400 C 650" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "menu", label: "Build" },
        { id: "units", label: "Units" },
        { id: "army", label: "Army" },
        { id: "attack", label: "A-Move" },
        { id: "stop", label: "Stop" },
        { id: "power", label: "Power" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new AlienSiegeGame(shell, room);
  },
};
