import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import type { CheatKey } from "./logic";
import { HillClimbScene } from "./scene";
import { CHEAT_LIST } from "./session";

class HillClimbGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: HillClimbScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new HillClimbScene(shell, {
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
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const rows: Array<{ key: CheatKey; label: string }> = CHEAT_LIST.map((entry) => ({
      key: entry.key,
      label: entry.label,
    }));
    const grid = h("div", { class: "shell-cheats" });
    for (const row of rows) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${row.label}: ${this.scene.cheatEnabled(row.key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(row.key);
        button.textContent = `${row.label}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheats void the best time. They still let you finish the race.",
        }),
        grid,
        h(
          "div",
          { class: "shell-cheats" },
          h(
            "button",
            { class: "shell-button", type: "button", onclick: () => this.scene.cheatOnce("refill") },
            "Refill fuel",
          ),
          h(
            "button",
            { class: "shell-button", type: "button", onclick: () => this.scene.cheatOnce("skip") },
            "+250 m",
          ),
          h(
            "button",
            { class: "shell-button", type: "button", onclick: () => this.scene.cheatOnce("win") },
            "Win race",
          ),
        ),
      ),
    });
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
      "Reach the finish flag before the rival car. A coin toss decides who gets the 0.9s head start.",
      "Coins fill the bank for garage upgrades; fuel cans refill the tank. Running dry means DNF.",
      "Crashes only stun you for 1.5s, so keep the car level when you land.",
    ]),
    section("Desktop", [
      "D / \u2192 (or W / \u2191) accelerates; A / \u2190 (or S / \u2193) brakes and reverses.",
      "In the air: gas tips the nose down, brake lifts it up. Land parallel to the slope to avoid a crash.",
      "Click or hold the right half of the track to accelerate, the left half to brake.",
      "H help \u00b7 C cheats \u00b7 I hint \u00b7 L levels \u00b7 P pause \u00b7 R restart \u00b7 [ / ] previous / next level.",
    ]),
    section("Mobile", [
      "Use the BRAKE / GAS pedals below the track, or hold the left / right half of the track.",
      "Hint draws the projected jump and suggests gas, brake or coast.",
    ]),
    section("Rules", [
      "The terrain is generated from a seed and is identical on every attempt of a level.",
      "Steep uphill slows you down, downhill speeds you up; the engine upgrade raises your top speed.",
      "Win a level to unlock the next one. Best times are saved per level on a clean win (no cheats).",
    ]),
    section("Levels & garage", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Spend coins in the garage on Engine, Fuel tank and Suspension upgrades.",
      "Progress and best times live under gamespace.v2.hill-climb; old progress is intentionally reset.",
    ]),
  );
}

export const hillClimbGame: GameDefinition = {
  meta: {
    id: "hill-climb",
    name: "Hill Climb",
    category: "racing",
    catLabel: "Racing",
    description:
      "Race a bot across seeded 2D hills. Balance the throttle, land level and beat the rival over 100 campaign levels, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LVL", initial: "1/100" },
      { key: "target", label: "TGT", initial: "16s" },
      { key: "dist", label: "DIST", initial: "0 m" },
      { key: "gap", label: "GAP", initial: "+0 m" },
      { key: "coins", label: "COINS", initial: "0" },
      { key: "fuel", label: "FUEL", initial: "100%" },
      { key: "status", label: "STATUS", initial: "Garage" },
      { key: "best", label: "BEST", initial: "\u2013" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "brake", label: "BRAKE" },
        { id: "gas", label: "GAS", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "levels", label: "Levels", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new HillClimbGame(shell);
  },
};
