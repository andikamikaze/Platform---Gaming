import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { MonopolyState } from "./logic";
import type { OnlineMonopolyAction } from "./online";
import { MonopolyOnline } from "./online-controller";
import { MonopolyScene } from "./scene";

class MonopolyGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MonopolyScene;
  private readonly online: MonopolyOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new MonopolyScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new MonopolyOnline(room as RoomContext<MonopolyState, OnlineMonopolyAction>, this.scene.session)
      : null;
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.scene.session.startOnline();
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
    const scene = this.scene;
    if (scene.session.onlineMode) {
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: h("p", { class: "shell-cheat-note", text: "Cheats are disabled in online rooms." }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const rigA = h(
      "select",
      { "aria-label": "First die" },
      ...[1, 2, 3, 4, 5, 6].map((value) => h("option", { value: String(value) }, String(value))),
    );
    const rigB = h(
      "select",
      { "aria-label": "Second die" },
      ...[1, 2, 3, 4, 5, 6].map((value) => h("option", { value: String(value) }, String(value))),
    );
    const body = h(
      "div",
      {},
      h("p", {
        class: "shell-cheat-note",
        text: "Offline only. Assisted runs still unlock levels but do not save best net worth.",
      }),
      h(
        "p",
        {},
        "Rig next roll: ",
        rigA,
        " + ",
        rigB,
        " ",
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              scene.applyCheat("rig", Number(rigA.value), Number(rigB.value));
              this.cheats();
            },
          },
          "Set",
        ),
        ` (now: ${scene.rigLabel})`,
      ),
    );
    const toggle = (label: string, action: () => void): DialogAction => ({
      label,
      close: false,
      onClick: () => {
        action();
        this.cheats();
      },
    });
    this.shell.showDialog("cheats", {
      title: "Cheat console",
      body,
      actions: [
        { label: "+ $500", onClick: () => scene.applyCheat("cash500") },
        { label: "+ $2000", onClick: () => scene.applyCheat("cash2000") },
        { label: "Own all properties", onClick: () => scene.applyCheat("ownall") },
        toggle(`Free building: ${scene.freeBuilding ? "ON" : "OFF"}`, () => scene.applyCheat("free")),
        { label: "Leave jail", onClick: () => scene.applyCheat("jail") },
        { label: "Pot + $500", onClick: () => scene.applyCheat("pot") },
        { label: "Bankrupt rivals (win)", variant: "primary", onClick: () => scene.applyCheat("win") },
        { label: "Clear toggles", onClick: () => scene.applyCheat("clear") },
      ],
    });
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
      "Bankrupt every rival by collecting rent \u2014 or finish with the highest net worth when the turn limit hits.",
      "Some levels instead ask you to reach a cash or net-worth target, own a number of properties, or bankrupt a set number of rivals.",
    ]),
    section("Your turn", [
      "Roll two dice and move tile by tile. Passing GO pays $200.",
      "Doubles = roll again. Three doubles in a row sends you straight to Jail.",
      "Land on an unowned street / railroad / utility: Buy it or Pass.",
      "Land on a rival's property: rent is paid automatically.",
    ]),
    section("Rent & building", [
      "Own every street of a colour set \u2192 base rent doubles and you can build.",
      "Build evenly across the set: up to 4 houses, then a hotel (level 5). Open your deed card to build or sell.",
      "Sell buildings or streets back to the bank at half price on your turn.",
      "Railroads: $25 / $50 / $100 / $200 by how many you own. Utilities: 4\u00d7 dice (one) or 10\u00d7 dice (both).",
    ]),
    section("Cards, taxes & jail", [
      "Chance moves you around; Community Chest is mostly money in and out.",
      "Taxes and fines fill the Free Parking pot \u2014 land there to scoop it.",
      "Jail: roll doubles, pay $50, or use a jail-free card. After 3 failed tries you must pay and move.",
    ]),
    section("Bankruptcy", [
      "Can't pay? Your buildings and streets are auto-sold at half price. Still short \u2192 bankrupt, and your assets go to the creditor.",
    ]),
    section("Controls", [
      "Space roll \u00b7 B buy \u00b7 N pass \u00b7 J pay jail / use card \u00b7 K continue card \u00b7 I hint",
      "M portfolio \u00b7 L levels \u00b7 H help \u00b7 C cheats \u00b7 P pause \u00b7 R restart \u00b7 Esc close / deselect",
      "Mouse/touch: tap any tile for its deed card; use the pad for Roll, Buy, Pass, Hint, Deed and Levels.",
    ]),
    section("Campaign", [
      "100 handcrafted levels from the legacy campaign, then endless generated cities from 101.",
      "Every board is seeded and validated: full colour sets exist, prices are affordable, rents are sane and the turn cap guarantees a winner.",
      "Progress and best net worth are saved in gamespace.v2.monopoly.",
    ]),
    section("Cheats", [
      "Offline practice only: extra cash, own everything, free building, leave jail, pot boost, rigged dice, instant rivals bankruptcy.",
    ]),
  );
}

export const monopolyGame: GameDefinition = {
  meta: {
    id: "monopoly",
    name: "Monopoly",
    category: "board",
    catLabel: "Board",
    description:
      "Buy streets, build houses and hotels, draw cards and bankrupt your rivals on 100 seeded city boards, then endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "cash", label: "CASH", initial: "$0" },
      { key: "pot", label: "POT", initial: "$0" },
      { key: "turn", label: "TURN", initial: "\u2014" },
      { key: "dice", label: "DICE", initial: "\u2014" },
      { key: "city", label: "CITY", initial: "city \u00b7 Normal" },
      { key: "objective", label: "OBJECTIVE", initial: "Bankrupt all rivals" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "roll", label: "Roll", variant: "primary" },
        { id: "buy", label: "Buy" },
        { id: "pass", label: "Pass" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "deed", label: "Deed", variant: "ghost" },
        { id: "levels", label: "Lvls", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new MonopolyGame(shell, room);
  },
};
