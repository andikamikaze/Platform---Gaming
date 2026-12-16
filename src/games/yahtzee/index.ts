import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatCustom, cheatNumber, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CATS, type YahtzeeState } from "./logic";
import type { OnlineYahtzeeAction } from "./online";
import { YahtzeeOnline } from "./online-controller";
import { YahtzeeScene, type CheatView } from "./scene";

class YahtzeeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: YahtzeeScene;
  private readonly online: YahtzeeOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new YahtzeeScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new YahtzeeOnline(room as RoomContext<YahtzeeState, OnlineYahtzeeAction>, this.scene.session)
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
    if (this.scene.session.onlineMode) {
      this.shell.showCheats({
        note: "Cheats are disabled in online rooms.",
        sections: [
          cheatSection("online", "Online", [
            cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
          ]),
        ],
      });
      return;
    }
    this.shell.showCheats(() => {
      const view = this.scene.cheatView();
      return {
        note: "Offline campaign only. While cheats are used, best scores and level progress are not recorded.",
        sections: [
          cheatSection("dice", "Dice", [
            cheatNumber("loaded", "Loaded dice", view.loaded, (value) =>
              this.scene.cheat("loaded", value), { min: 0, max: 6, suffix: "0 = off" }),
            cheatCustom("editor", "Dice editor", this.diceEditor(view)),
          ]),
          cheatSection("toggles", "Toggles", [
            cheatToggle("infinite", "Unlimited rolls", view.infinite, () =>
              this.scene.cheat("infinite"),
            ),
            cheatToggle("dumb", "Bot plays badly", view.dumb, () => this.scene.cheat("dumb")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("yahtzee", "Instant Yahtzee (all 6)", () => this.scene.instantYahtzee(), {
              disabled: !view.canEdit,
            }),
            cheatAction("off", "All cheats off", () => this.scene.cheat("off")),
          ]),
          cheatSection("level", "Level", [
            cheatAction("previous", "Previous", () => this.scene.jumpLevel(-1)),
            cheatAction("next", "Next", () => this.scene.jumpLevel(1)),
          ]),
        ],
      };
    });
  }

  private diceEditor(view: CheatView): HTMLElement {
    return h(
      "div",
      {},
      ...[0, 1, 2, 3, 4].map((index) =>
        h(
          "span",
          {},
          ` D${index + 1} `,
          h(
            "button",
            {
              class: "shell-button",
              type: "button",
              disabled: !view.canEdit,
              onclick: () => {
                this.scene.editDie(index, -1);
                this.shell.refreshCheats();
              },
            },
            "\u2212",
          ),
          h("b", { text: view.dice[index] ? String(view.dice[index]) : "\u2013" }),
          h(
            "button",
            {
              class: "shell-button",
              type: "button",
              disabled: !view.canEdit,
              onclick: () => {
                this.scene.editDie(index, 1);
                this.shell.refreshCheats();
              },
            },
            "+",
          ),
        ),
      ),
    );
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
      "You and the bot take turns filling the same 13 boxes; the highest grand total wins.",
      "Each level sets a target: reach it to clear the level and unlock the next one.",
      "Levels 1-100 are handcrafted scenarios; 101+ is the deterministic endless generator.",
    ]),
    section("Your turn", [
      "Roll all five dice, tap dice to hold them (tap again to release) and roll the rest - up to 3 rolls.",
      "Tap a highlighted box to bank its points. You must fill exactly one box per turn, even if it scores 0.",
      "Joker rule: another Yahtzee with the Yahtzee box already filled must go to the matching upper box first, then any open lower box, then any open upper box.",
    ]),
    section("Scoring", CATS.map((category) => `${category.label} - ${category.rule} (${category.pts})`)),
    section("Bonuses", [
      "Upper bonus: 63+ points in Ones-Sixes earns +35 (three of each face).",
      "Yahtzee bonus: +100 for every extra Yahtzee when the Yahtzee box already shows 50.",
      "Levels can start with a bankroll bonus that counts toward your total.",
    ]),
    section("Desktop", [
      "Space rolls - 1-5 hold dice - B banks the best box - arrows choose a box, Enter scores it.",
      "H help - C cheats - I hint - P or Esc pause - R restart - N next level after a win.",
    ]),
    section("Mobile", [
      "Tap dice to hold them, tap a green box to score, and use the pad for Roll, Bank, Hint, Hold and Clear.",
      "Help, Cheats, Pause, Restart and Exit live in the top bar.",
    ]),
    section("Cheats", [
      "Loaded dice, unlimited rolls, a dice editor, instant Yahtzee and a weaker bot.",
      "Cheats are offline-only; using them disables best scores and level progress for the round.",
    ]),
  );
}

export const yahtzeeGame: GameDefinition = {
  meta: {
    id: "yahtzee",
    name: "Yahtzee",
    category: "casino",
    catLabel: "Casino",
    pixelArt: true,
    description:
      "Roll up to 3 times, hold your best dice and fill 13 boxes against the bot. +35 upper bonus, +100 Yahtzee bonus and Joker rules. 100 levels, then endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "round", label: "ROUND", initial: "1/13" },
      { key: "target", label: "TARGET", initial: "77" },
      { key: "you", label: "YOU", initial: "0" },
      { key: "bot", label: "BOT", initial: "0" },
      { key: "rolls", label: "ROLLS", initial: "3" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "roll", label: "Roll", variant: "primary" },
        { id: "bank", label: "Bank", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "hold", label: "Hold", variant: "ghost" },
        { id: "clear", label: "Clear", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new YahtzeeGame(shell, room);
  },
};
