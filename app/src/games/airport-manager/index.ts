import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { AirportScene } from "./scene";

class AirportManagerGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: AirportScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new AirportScene(shell, {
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
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.scene.openCheatDialog();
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
      "Land every flight before the shift ends: pick a holding plane, then a free runway and a free gate.",
      "Parked planes unload at the gate and take off on their own as soon as their runway is clear.",
      "Three delayed flights end the shift - some airports allow only two.",
      "Emergency flights (MED) have short patience but a +2 bonus; cargo (CG) unloads slowly for +1.",
    ]),
    section("Desktop", [
      "Tab or Left/Right selects a plane, 1-3 picks a runway, Q W E T Y U picks gates G1-G6.",
      "Enter departs a parked plane · M sound · H help · C cheats · P pause · R restart.",
      "On a result dialog: N or Enter starts the next shift, R retries.",
    ]),
    section("Mobile", [
      "Tap a plane, then tap a runway and a gate - the landing clears as soon as both are chosen.",
      "Tap a parked plane and press Depart. The pad cycles planes, runways and gates and can hint, depart and pause.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted shifts from the original game across 8 airport layouts.",
      "Level 101+ is the endless generated shift, verified winnable before it is served.",
      "Progress and best scores are saved in gamespace.v2.airport-manager.",
    ]),
  );
}

export const airportManagerGame: GameDefinition = {
  meta: {
    id: "airport-manager",
    name: "Airport Manager",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Clear planes to land across 8 airport layouts with day/night weather, emergencies and cargo. 100 shifts, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "-" },
      { key: "handled", label: "HANDLED", initial: "0/0" },
      { key: "delays", label: "DELAYS", initial: "0/3" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "gate", label: "Gate" },
        { id: "depart", label: "Depart", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "sound", label: "Sound", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new AirportManagerGame(shell);
  },
};
