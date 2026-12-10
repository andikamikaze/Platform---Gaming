import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { LostIslandScene } from "./scene";
import { CHEAT_ACTIONS, CHEAT_TOGGLES, type CheatAction, type CheatToggle } from "./session";

class LostIslandGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: LostIslandScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new LostIslandScene(shell, {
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
    const state = this.scene.cheatState;

    const toggles = CHEAT_TOGGLES.map(([key, label]) =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          "data-cheat": key,
          onclick: () => {
            this.scene.toggleCheat(key as CheatToggle);
            this.cheats();
          },
        },
        `${label}: ${state[key] ? "ON" : "OFF"}`,
      ),
    );

    const actions = CHEAT_ACTIONS.map(([action, label]) =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.scene.applyCheatAction(action as CheatAction);
            if (action !== "heal" && action !== "rich" && action !== "tools") {
              this.shell.hideDialog("cheats");
            } else {
              this.cheats();
            }
          },
        },
        label,
      ),
    );

    const body = h(
      "div",
      {},
      h("p", {
        text: "Cheats make the run easier but disable best-time and campaign progress for it.",
      }),
      h("div", { class: "shell-cheats" }, toggles),
      h("div", { class: "shell-cheats" }, actions),
    );

    this.shell.showDialog("cheats", { title: "Cheats", wide: true, body });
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
      "Gather resources, craft a bridge and the right barrier tool, cross to the helipad and fire a flare before your rival.",
      "You have 3 action points per turn and a per-level time limit. Swamps cost 1 HP each step.",
      "Search a tile with loot (the small dot) to collect it; search the helipad with a flare to escape.",
    ]),
    section("Desktop", [
      "WASD / arrow keys move one tile; clicking a far tile auto-walks there.",
      "Space or Enter searches; E ends the turn; Q uses a herb; K opens Craft; B opens the backpack.",
      "H help, C cheats, I hint, P pause, R restart, [ / ] previous / next level.",
    ]),
    section("Mobile", [
      "Tap a tile to walk, tap your survivor or Search to interact.",
      "The on-screen pad has a D-pad plus Search, End turn, Hint and Craft.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Rules", [
      "River tiles need a bridge kit; the pass needs rope, the gate needs the cave key, the cliff needs a ladder.",
      "Craft tools from the Craft panel: bridge (3 wood), rope (3 vine), ladder (2 wood + 2 vine), flare (cloth + stone + wood).",
      "Swamp steps cost 1 HP; herbs restore 1 HP. If your survivor falls, the rival wins.",
      "When the clock runs out, whoever made more progress wins (or it is a draw).",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted island quests from the legacy game.",
      "Level 101+ continues with the deterministic endless island generator.",
      "Progress and best times are saved under gamespace.v2.lost-island; old progress is intentionally reset.",
    ]),
    section("Cheats", [
      "God mode, freeze time and freeze bot toggles.",
      "Extra resources, all tools, full heal, teleport, instant win and a new island.",
      "Assisted runs do not advance the campaign or save a best time.",
    ]),
  );
}

export const lostIslandGame: GameDefinition = {
  meta: {
    id: "lost-island",
    name: "Lost Island",
    category: "adventure",
    catLabel: "Adventure",
    description:
      "Race a rival survivor across 100 handcrafted islands: gather, craft, cross the river and fire the rescue flare. Level 101+ generates endless islands.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "time", label: "TIME", initial: "5:00" },
      { key: "turn", label: "TURN", initial: "0" },
      { key: "hp", label: "HP", initial: "\u2665\u2665\u2665\u2665\u2665" },
      { key: "ap", label: "AP", initial: "0" },
      { key: "rival", label: "RIVAL", initial: "BOT \u2665\u2665\u2665\u2665\u2665" },
      { key: "best", label: "BEST", initial: "\u2013" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "search", label: "Search", variant: "primary" },
        { id: "end", label: "End turn" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "craft", label: "Craft", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new LostIslandGame(shell);
  },
};
