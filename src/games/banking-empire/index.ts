import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { BankingEmpireScene } from "./scene";

class BankingEmpireGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BankingEmpireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BankingEmpireScene(shell, {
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
    this.scene.openCheatDialog();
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
    section("Campaign", [
      "The campaign has 100 handcrafted levels, then endless levels from 101+.",
      "Every level has a wealth target and a day limit. Reach the target before the days run out to unlock the next level.",
      "Lost or out of days? Retry the same level. Progress is saved on the levels you have unlocked.",
    ]),
    section("Goal", [
      "Reach the wealth target (cash) before the level's day limit.",
      "Never run out of money: the bank goes bankrupt and the level fails.",
      "Finishing level 100 opens the endless campaign from 101+.",
    ]),
    section("Core mechanics", [
      "Open branch: adds customer capacity (500 per branch) and +10 customers/day of growth, but adds Rp 50.000/day operating cost per branch.",
      "Deposit rate: a higher rate attracts customers faster, but the profit margin per customer shrinks (margin = 5.000 - rate x 200).",
      "Marketing: Rp 100.000 for +10 reputation. Reputation speeds up organic customer growth.",
      "Random events: scandals drop reputation, economic bonuses add money. In the campaign each day uses a deterministic roll from the level seed.",
    ]),
    section("Rival & modifiers", [
      "Every level has a rival with skill and aggression 1-5. Skill suppresses customer growth and enlarges events; aggression suppresses revenue margin.",
      "Level modifiers can also lower revenue, raise costs or slow customer growth (see the level note on screen).",
      "The higher the level, the thinner the margin and the bigger the target relative to the reference bot.",
    ]),
    section("HUD", [
      "LEVEL is the campaign level (E1, E2... in endless) · DAY is the current day against the limit.",
      "MONEY is your cash · TARGET is the wealth needed to win · BRANCHES and CUSTOMERS track the network.",
      "REP is reputation and RATE is the deposit interest rate; both feed customer growth and margin.",
    ]),
    section("Controls", [
      "B opens a branch · - / + lowers or raises the deposit rate · M runs marketing · Space, Enter or N advances a day.",
      "R restarts · H help · C cheats · P/Esc pause.",
      "On touch screens use the pad: Branch, Rate -, Rate +, Marketing and Next day.",
    ]),
    section("Saving", [
      "Progress and best wealth are saved under gamespace.v2.banking-empire.",
      "Using cheats marks the level: progress and best wealth are not saved.",
    ]),
  );
}

export const bankingEmpireGame: GameDefinition = {
  meta: {
    id: "banking-empire",
    name: "Banking Empire",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Build your banking network: open branches, tune deposit rates and manage reputation to dominate the financial market. 100 handcrafted levels, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "day", label: "DAY", initial: "1/30" },
      { key: "money", label: "MONEY", initial: "Rp 1.000.000" },
      { key: "target", label: "TARGET", initial: "Rp 0" },
      { key: "branches", label: "BRANCHES", initial: "1" },
      { key: "customers", label: "CUSTOMERS", initial: "100" },
      { key: "rep", label: "REP", initial: "50%" },
      { key: "interest", label: "RATE", initial: "5%" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "branch", label: "Branch" },
        { id: "rate-down", label: "Rate -" },
        { id: "rate-up", label: "Rate +" },
        { id: "marketing", label: "Marketing" },
        { id: "next", label: "Next day", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new BankingEmpireGame(shell);
  },
};
