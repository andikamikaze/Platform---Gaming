import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CHEAT_KEYS, type RallyCheatKey } from "./logic";
import { RallyRacerScene } from "./scene";

const CHEAT_LABELS: Record<RallyCheatKey, string> = {
  nitro: "Unlimited nitro",
  nodmg: "No damage",
  grip: "Maximum grip",
  speed: "Turbo power (+30%)",
  slow: "Slow bots",
  assist: "Auto-steer assist",
};

class RallyRacerGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: RallyRacerScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new RallyRacerScene(shell, {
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
    const scene = this.scene;
    this.shell.showCheats(() => ({
      note: "Cheat runs are not saved: no best time, no ghost, no campaign progress.",
      sections: [
        cheatSection(
          "toggles",
          "Toggles",
          CHEAT_KEYS.map((key) =>
            cheatToggle(key, CHEAT_LABELS[key], scene.cheatEnabled(key), () => {
              scene.toggleCheat(key);
            }),
          ),
        ),
        cheatSection("actions", "Actions", [
          cheatAction("repair", "Repair car", () => {
            scene.cheatAction("repair");
            this.shell.hideDialog("cheats");
          }),
          cheatAction("nitro", "Fill nitro", () => {
            scene.cheatAction("nitro");
            this.shell.hideDialog("cheats");
          }),
          cheatAction("checkpoint", "Skip to checkpoint", () => {
            scene.cheatAction("checkpoint");
            this.shell.hideDialog("cheats");
          }),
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
    section("Goal", [
      "Finish the stage lap as fast as possible. Checkpoints must be crossed in order for the lap to count.",
      "Campaign: 100 curated stages with target times; after stage 100 the endless generator takes over.",
      "Every generated track is checked by a bot lap before you race it, so it can always be finished.",
    ]),
    section("Controls", [
      "W / Up: gas. S / Down: brake. A D / Left Right: steer.",
      "Space: handbrake (drift). Shift: nitro.",
      "Mouse / touch on the track: hold to accelerate and steer toward the pointer; right button brakes.",
      "H help · C cheats · M mode · L levels · P pause · R restart · [ / ] previous / next stage · B pad.",
    ]),
    section("Modes", [
      "Campaign: the 100 handcrafted stages plus the endless generator, with target times and rivals.",
      "Time trial: one lap against your best time and your ghost.",
      "Rally stage: mixed surfaces, damage and co-driver pace notes.",
      "Daily challenge: one deterministic stage per day, with a local daily best.",
    ]),
    section("Rules", [
      "Leaving the track slows the car; the outer fence bounces you back.",
      "Surfaces change grip and top speed: asphalt, gravel, dirt, mud and snow. Mud is the slickest ground.",
      "Stages vary in layout and scenery: circuit, sprint (long straights), winding and technical loops through fields, forests, highways, mountains, deserts or villages.",
      "Crashing damages the car and reduces power; the HUD shows damage.",
      "Nitro drains fast and refills slowly when you are not using it.",
      "Pass checkpoints in order and cross the finish line to complete the lap.",
    ]),
    section("Progress", [
      "Stage progress, best times and ghosts are saved under gamespace.v2.rally-racer; old progress is intentionally reset.",
      "Clear a campaign stage within its target time to unlock the next one.",
      "Cheat runs never unlock stages or save records.",
    ]),
  );
}

export const rallyRacerGame: GameDefinition = {
  meta: {
    id: "rally-racer",
    name: "Rally Racer",
    category: "racing",
    catLabel: "Racing",
    description:
      "Top-down rally racing with terrain, damage and pace notes. 100 campaign stages, endless 101+, time trial ghosts and a daily challenge.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "mode", label: "MODE", initial: "Stage" },
      { key: "time", label: "TIME", initial: "0:00.00" },
      { key: "best", label: "BEST", initial: "--:--.--" },
      { key: "pos", label: "POS", initial: "P1/1" },
      { key: "spd", label: "SPD", initial: "0" },
      { key: "surf", label: "SURF", initial: "Asphalt" },
      { key: "nitro", label: "N2O", initial: "100%" },
      { key: "target", label: "TARGET", initial: "--:--.--" },
      { key: "dmg", label: "DMG", initial: "0%" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "drift", label: "Drift" },
        { id: "nitro", label: "N2O" },
        { id: "mode", label: "Mode", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new RallyRacerGame(shell);
  },
};
