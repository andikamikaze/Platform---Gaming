/*
 * Tank Battle - realtime tank duel migrated from Gaming/tank-battle.js.
 * The campaign keeps the legacy 100 handcrafted maps and the deterministic
 * endless generator for 101+, with progress stored under
 * gamespace.v2.tank-battle.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance, GameMenuData, MainMenuHost } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { TankBattleScene } from "./scene";

class TankBattleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TankBattleScene;

  constructor(shell: GameShell, mainMenu?: MainMenuHost) {
    this.shell = shell;
    this.scene = new TankBattleScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onMenu: () => mainMenu?.show(),
    });
    this.scenes = [this.scene];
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

  newGame(): void {
    this.scene.newGame();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play \u2014 Tank Battle",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const session = this.scene.session;
    this.shell.showCheats(() => ({
      note: "Solo mode only. Cheats help you clear a level, but the best score still only counts real wins.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("god", "God mode", session.cheats.god, () => session.toggleCheat("god")),
          cheatToggle("rapid", "Rapid fire", session.cheats.rapid, () => session.toggleCheat("rapid")),
          cheatToggle("onehit", "One-hit kill", session.cheats.onehit, () =>
            session.toggleCheat("onehit"),
          ),
          cheatToggle("freeze", "Freeze bot", session.cheats.freeze, () =>
            session.toggleCheat("freeze"),
          ),
          cheatToggle("hint", "Hint", session.hintOn, () => this.scene.hint()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("heal", "Repair hull", () => session.cheatAction("heal")),
          cheatAction("clear", "Clear bricks", () => session.cheatAction("clear")),
          cheatAction("previous", "Previous level", () => this.scene.previousLevel()),
          cheatAction("next", "Next level", () => this.scene.nextLevel()),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Arcade tank battle", [
      "Drive and shoot in realtime while waves of enemy tanks hunt you and your eagle base. Clear every enemy to finish the level.",
      "You have 3 lives and the base has 3 HP. If the eagle is destroyed or you run out of lives, the level is lost.",
      "Pick up power-ups dropped by enemies: star upgrades your tank, shield, repair, freeze, speed, extra life and base fortify. Flashing carriers always drop one.",
      "Enemies also drop coins \u2014 press Tab (or the Wheel pad button) to spend them on shield, speed, repair, freeze or an extra life.",
    ]),
    section("Your tank \u2014 22 tiers", [
      "Scout \u2192 Standard \u2192 \u2026 \u2192 Plasma \u2192 \u2026 \u2192 Overlord. Setiap tier punya bentuk hull & turret sendiri.",
      "Every tier changes hull HP, speed, rate of fire and the shell (spread, pierce, splash).",
      "Ammo: each trigger pull spends one round; an empty magazine reloads automatically. Higher tiers carry more rounds (5 to 100).",
      "Brick \u2014 breaches after 2 hits. Steel \u2014 indestructible. Water \u2014 blocks tanks, shells fly over. Bush \u2014 hides tanks. Ice \u2014 makes them slide.",
    ]),
    section("Desktop", [
      "WASD / arrows drive \u00b7 mouse aims \u00b7 click / Space fires (hold for auto-fire) \u00b7 Q/E fine-tune the turret.",
      "Tab power-up wheel \u00b7 I hint \u00b7 H help \u00b7 C cheats \u00b7 P/Esc pause \u00b7 R restart \u00b7 B toggle touch pad.",
    ]),
    section("Mobile", [
      "The d-pad drives, tap the arena to aim and fire, FIRE shoots, WHEEL opens the coin wheel, \u21ba / \u21bb rotate the turret, HINT shows the coach line.",
    ]),
    section("Campaign & fair play", [
      "100 handcrafted legacy levels, then the deterministic endless generator from 101+. Win a level to unlock the next.",
      "Difficulty ramps every 12 levels and every tenth level ends with a boss wave. Progress is saved in gamespace.v2.tank-battle.",
    ]),
  );
}

export const tankBattleGame: GameDefinition = {
  meta: {
    id: "tank-battle",
    name: "Tank Battle",
    category: "action",
    catLabel: "Action",
    description:
      "Arcade tank battle: defend the eagle base against waves of enemies and upgrade through 22 tank tiers with power-ups. 100 level campaign lalu endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "tank", label: "TANK", initial: "Scout" },
      { key: "hp", label: "HP", initial: "4/4" },
      { key: "ammo", label: "AMMO", initial: "5/5" },
      { key: "lives", label: "LIVES", initial: "3" },
      { key: "base", label: "BASE", initial: "2/2" },
      { key: "coin", label: "COIN", initial: "0" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "fire", label: "Fire", variant: "primary" },
        { id: "wheel", label: "Wheel", variant: "ghost" },
        { id: "ccw", label: "\u21ba" },
        { id: "cw", label: "\u21bb" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, mainMenu }) {
    return new TankBattleGame(shell, mainMenu);
  },
};
