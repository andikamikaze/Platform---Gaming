/*
 * Cats Wars - turn-based cat artillery migrated from
 * Gaming/cats-wars.js. The campaign keeps the legacy 100 handcrafted battle
 * scenarios and the deterministic endless generator for 101+, with progress
 * stored under gamespace.v2.cats-wars.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { CatsWarsScene } from "./scene";
import { MAX_LEVEL, type BooleanCheatKey } from "./session";

class CatsWarsGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CatsWarsScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CatsWarsScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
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
      title: "How to play \u2014 Cats Wars",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const session = this.scene.session;
    this.shell.showCheats(() => {
      const cheats = session.state.cheats;
      const toggle = (key: BooleanCheatKey, label: string) =>
        cheatToggle(key, label, cheats[key], () => {
          session.toggleCheat(key);
          this.scene.refreshHud();
        });
      const action = (id: string, label: string, run: () => void) =>
        cheatAction(id, label, () => {
          run();
          this.scene.refreshHud();
        });
      return {
        note: "Solo mode only. Cheats still clear the level like the legacy game; progress is saved in gamespace.v2.cats-wars.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("god", "God mode", cheats.god >= 0, () => {
              session.toggleGod();
              this.scene.refreshHud();
            }),
            toggle("inf", "Infinite ammo"),
            toggle("freeze", "Freeze time"),
            toggle("noWind", "No wind"),
            toggle("max", "Max power"),
            toggle("big", "Big explosions"),
            toggle("tp", "Teleport click"),
            toggle("nuke", "Nuke mode"),
          ]),
          cheatSection("actions", "Actions", [
            action("heal", "Heal team", () => session.cheatAction("heal")),
            action("ammo", "Refill ammo", () => session.cheatAction("ammo")),
            action("crates", "Drop crates", () => session.cheatAction("crates")),
            action("skip", "Skip turn", () => session.cheatAction("skip")),
            action("kill", "Defeat all enemies", () => session.cheatAction("kill")),
          ]),
          cheatSection("levels", "Levels", [
            action("prev", "Previous level", () => this.scene.previousLevel()),
            action("next", "Next level", () => this.scene.nextLevel()),
            action("pick", "Pick level...", () => this.openLevels()),
          ]),
        ],
      };
    });
  }

  destroy(): void {}

  private openLevels(): void {
    this.shell.hideDialog("cheats");
    const session = this.scene.session;
    const input = h("input", {
      type: "number",
      min: 1,
      max: MAX_LEVEL,
      value: String(session.levelIndex),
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
          text: `Levels 1-${CAMPAIGN_LEVELS} are handcrafted, 101+ is the endless generator. Best level: ${session.bestLevel}. Wins ${session.wins} - losses ${session.losses}. Current: ${levelLabel(session.levelIndex)}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(session.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(session.levelIndex + 1) }, "Next"),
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
      "Wipe out every enemy cat. Falling into the water kills.",
      "Levels 1-100 are handcrafted battle scenarios; 101+ is the endless generator.",
      "Each level has a turn target: finish the enemy before your player turns run out.",
    ]),
    section("Controls", [
      "Left/Right or A/D: walk (air weapons: move the strike marker).",
      "Up/Down or W/S: raise / lower the aim angle.",
      "Enter: jump. Space: hold to charge power, release to fire.",
      "1-9/0 or Q/E: pick a weapon. Tab: full weapon menu.",
      "Mouse/touch: move to aim, press and release to fire; air weapons target the clicked column.",
      "H help \u00b7 C cheats \u00b7 R restart \u00b7 P/Esc pause \u00b7 B toggle the touch pad.",
    ]),
    section("Arsenal", [
      "12 weapon lines, 60+ weapons: rockets, grenades, firearms, melee, walkers, air strikes, mobility, ultimates.",
      "Infinite-ammo weapons show \u221e. Crates dropped on the field give HP, ammo or rare weapons.",
      "Watch the wind: it bends rockets and napalm, and shifts thrown bombs.",
    ]),
    section("Campaign", [
      "Winning a level unlocks the next one. Progress and best level are saved automatically.",
      "The player team is orange, the enemy team is teal. Enemy HP and loadout scale with the level.",
    ]),
  );
}

export const catsWarsGame: GameDefinition = {
  meta: {
    id: "cats-wars",
    name: "Cats Wars",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Turn-based cat artillery with destructible terrain, wind and 60+ weapons across 100 handcrafted battle scenarios, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "hp", label: "HP", initial: "100 / 100" },
      { key: "alive", label: "CATS", initial: "0 / 0" },
      { key: "time", label: "TIME", initial: "30" },
      { key: "wind", label: "WIND", initial: "0" },
      { key: "weapon", label: "WEAPON", initial: "Bazoka" },
      { key: "mission", label: "MISSION", initial: "Lembah Pertama" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "jump", label: "Jump" },
        { id: "fire", label: "Fire", variant: "primary" },
        { id: "weapons", label: "Weapons" },
      ],
    },
  },
  create({ shell }) {
    return new CatsWarsGame(shell);
  },
};
