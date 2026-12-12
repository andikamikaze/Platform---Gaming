import { h } from "../../app/dom";
import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { AlienSiegeOnline } from "./online";
import {
  AlienSiegeScene,
  type MenuKind,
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
      onMenu: (kind) => this.openMenu(kind),
      onLevels: () => this.openLevels(),
    });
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
    const S = this.scene.state;
    const cheats = S?.cheats ?? {};
    const button = (label: string, run: () => void): HTMLElement => {
      const node = h("button", { class: "shell-button", type: "button" }, label);
      node.addEventListener("click", run);
      return node;
    };
    const toggle = (label: string, on: boolean, run: () => void): HTMLElement =>
      button(`${label}: ${on ? "ON" : "OFF"}`, run);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Using cheats marks the run: best scores, stars and campaign progress are not saved.",
        }),
        h(
          "div",
          { class: "shell-cheats" },
          button("+5000 resources", () => {
            this.scene.cheat("res");
            this.cheats();
          }),
          toggle("Infinite resources", Boolean(cheats.inf), () => {
            this.scene.cheat("inf");
            this.cheats();
          }),
          toggle("Instant build & production", Boolean(cheats.inst), () => {
            this.scene.cheat("inst");
            this.cheats();
          }),
          toggle("God mode", Boolean(cheats.god), () => {
            this.scene.cheat("god");
            this.cheats();
          }),
          toggle("Radar active", Boolean(cheats.reveal), () => {
            this.scene.cheat("reveal");
            this.cheats();
          }),
          button("Max research", () => {
            this.scene.cheat("tech");
            this.cheats();
          }),
          button("Call army", () => this.scene.cheat("army")),
          button("Restore all", () => this.scene.cheat("heal")),
          button("Kill all aliens", () => this.scene.cheat("wipe")),
          button("Next wave now", () => this.scene.cheat("wave")),
          button(`Sound: ${this.scene.soundOn ? "ON" : "OFF"}`, () => {
            this.scene.toggleSound();
            this.cheats();
          }),
          button(`Speed x${this.scene.session.speed}`, () => {
            this.scene.cheat("speed");
            this.cheats();
          }),
          button("Hint", () => this.scene.showHint()),
          button("Win now", () => {
            this.scene.cheat("win");
            this.shell.hideDialog("cheats");
          }),
        ),
        h(
          "div",
          { class: "shell-cheats" },
          button("Previous level", () => {
            this.shell.hideDialog("cheats");
            this.scene.prevLevel();
          }),
          button("Next level", () => {
            this.shell.hideDialog("cheats");
            this.scene.nextLevel();
          }),
          button("Pick level...", () => {
            this.shell.hideDialog("cheats");
            this.openLevels();
          }),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }

  destroy(): void {
    this.online?.destroy();
  }

  /* ------------------------------- command menus --------------------------- */

  private openMenu(kind: MenuKind): void {
    const S = this.scene.state;
    const title = {
      build: "Build structures",
      defense: "Defense & turrets",
      units: "Train units",
      research: "Research",
      powers: "Commander powers",
    }[kind];
    const item = (label: string, sub: string, disabled: boolean, run: () => void): HTMLElement => {
      const node = h(
        "button",
        { class: "shell-button", type: "button", title: sub, disabled },
        h("b", { text: label }),
        " ",
        h("small", { text: sub }),
      );
      if (!disabled) node.addEventListener("click", run);
      return node;
    };

    let items: HTMLElement[] = [];
    if (kind === "build" || kind === "defense") {
      items = buildingOptions(kind).map((option) =>
        item(option.name, option.cost, false, () => {
          this.shell.hideDialog("menu");
          this.scene.beginPlacement(option.id);
        }),
      );
    } else if (kind === "units") {
      items = unitOptions(S).map((option) =>
        item(option.name, option.why || option.cost, Boolean(option.why), () => {
          this.shell.hideDialog("menu");
          this.scene.queueUnit(option.id);
        }),
      );
    } else if (kind === "research") {
      items = researchOptions(S).map((option) =>
        item(option.name, option.why || "Ready", Boolean(option.why), () => {
          this.shell.hideDialog("menu");
          this.scene.startResearch(option.id);
        }),
      );
    } else {
      items = powerOptions(S).map((option) =>
        item(option.name, option.why || option.cost, Boolean(option.why), () => {
          this.shell.hideDialog("menu");
          this.scene.activatePower(option.id);
        }),
      );
    }

    this.shell.showDialog("menu", {
      title,
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `Level ${this.scene.levelIndex} - ${this.scene.session.levelName}. Resources: ${S ? Math.floor((S.res[0]?.e ?? 0)) + "E " + Math.floor((S.res[0]?.m ?? 0)) + "M " + Math.floor((S.res[0]?.c ?? 0)) + "C" : "-"}.`,
        }),
        h("div", { class: "shell-cheats" }, items),
      ),
    });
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
      "Build menu: HQ, Power Generator, Resource Factory, Barracks, Vehicle Factory, Airbase, Naval Shipyard, Radar, Lab.",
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
      "H help is in the top bar; C cheats; P or Esc pause.",
    ]),
    section("Controls - touch", [
      "Tap = select, double-tap = move/attack, drag = box select.",
      "Pad: D-pad pans the camera; Build, Units, Army, A-Move, Stop, Power, Hint.",
    ]),
    section("Campaign", [
      "100 handcrafted levels from the legacy game, then deterministic endless levels 101+.",
      "A win unlocks the next level. Progress and best score are stored in gamespace.v2.alien-siege.",
      "Stars: win, lose at most 15 units/buildings, and no cheats.",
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
