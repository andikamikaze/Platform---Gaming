import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { LaneRushScene } from "./scene";
import { CHEAT_LIST, type CheatAction, type CheatKey } from "./session";

class LaneRushGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: LaneRushScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new LaneRushScene(shell, {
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
    const grid = h("div", { class: "shell-cheats" });
    for (const [key, label] of CHEAT_LIST) {
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${label}: ${this.scene.cheatEnabled(key) ? "ON" : "OFF"}`,
      );
      button.addEventListener("click", () => {
        const on = this.scene.toggleCheat(key as CheatKey);
        button.textContent = `${label}: ${on ? "ON" : "OFF"}`;
      });
      grid.append(button);
    }
    for (const [action, label] of [
      ["repair", "Repair car"],
      ["jump", "+250 m"],
      ["win", "Finish now"],
    ] as ReadonlyArray<readonly [CheatAction, string]>) {
      const button = h("button", { class: "shell-button", type: "button" }, label);
      button.addEventListener("click", () => this.scene.cheatAction(action));
      grid.append(button);
    }

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheats still let you finish the race, but the run is not saved as a best time and does not unlock levels.",
        }),
        grid,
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
      "Drive up the four-lane road, overtake traffic and reach the finish distance with your car still running.",
      "Every traffic row always leaves at least one lane free, but the safe lane shifts as you go.",
      "Hitting a car knocks you sideways and costs HP - it is not an instant crash. At 0 HP the car is wrecked.",
      "Two-way levels add oncoming traffic in the left lanes: keep to the right half of the road.",
    ]),
    section("Controls", [
      "Left / Right or A / D change lane. Up / W accelerates, Down / S brakes.",
      "Tap or click a lane on the road to steer there. The touch pad mirrors the same controls.",
      "Space starts/continues, H help, C cheats, I hint, L garage, P pause, R restart, [ / ] previous / next level.",
    ]),
    section("Levels", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Win a level to unlock the next one. The garage lets you pick the level, the vehicle and Solo or vs Bot.",
      "Best times and progress are saved under gamespace.v2.lane-rush; old progress is intentionally reset.",
    ]),
    section("Hint & cheats", [
      "Hint highlights the guaranteed-safe lane on the rows ahead.",
      "Cheats: invincible, ghost traffic, slow traffic, autopilot, plus repair, jump forward and instant finish.",
      "Cheat runs do not save best times or campaign progress.",
    ]),
  );
}

export const laneRushGame: GameDefinition = {
  meta: {
    id: "lane-rush",
    name: "Lane Rush",
    category: "racing",
    catLabel: "Racing",
    description:
      "Sprint up a four-lane highway, weave through traffic and survive to the finish. 100 handcrafted levels, endless 101+, solo or against a bot.",
    modes: ["solo", "soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "time", label: "TIME", initial: "0.0" },
      { key: "target", label: "TARGET", initial: "–" },
      { key: "best", label: "BEST", initial: "–" },
      { key: "mode", label: "MODE", initial: "Solo" },
      { key: "dist", label: "DIST", initial: "0m" },
      { key: "hp", label: "HP", initial: "100%" },
      { key: "first", label: "FIRST", initial: "–" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "garage", label: "Garage", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new LaneRushGame(shell);
  },
};
