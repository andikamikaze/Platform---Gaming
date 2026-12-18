/*
 * Clash Quest - merge-lane strategy migrated from Gaming/clash-quest.js.
 * The campaign keeps the legacy 100 handcrafted levels and the endless
 * generator for 101+, with progress stored under gamespace.v2.clash-quest.
 */
import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { TROOPS, TROOP_KEYS } from "./logic";
import type { OnlineClashAction, OnlineClashState } from "./online";
import { ClashQuestScene } from "./scene";

class ClashQuestGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ClashQuestScene;

  constructor(shell: GameShell, room?: RoomContext<OnlineClashState, OnlineClashAction>) {
    this.shell = shell;
    this.scene = new ClashQuestScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    if (room) this.scene.session.enableOnline(room);
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.scene.session.startOnline();
    this.shell.hideRoomLobby();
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
      title: "How to play \u2014 Clash Quest",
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
    const action = (label: string, cheat: "coins" | "spawn" | "refill" | "win") =>
      cheatAction(cheat, label, () => {
        this.shell.hideDialog("cheats");
        this.scene.applyCheat(cheat);
      });
    this.shell.showCheats({
      note: "Legacy cheats: they can unlock levels and grant coins.",
      sections: [
        cheatSection("actions", "Actions", [
          action("+500 Coins", "coins"),
          action("Spawn Tier-4 Troop", "spawn"),
          action("Refill Grid", "refill"),
          action("Instant Win", "win"),
        ]),
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.scene.session.destroyOnline();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  const troopRows = TROOP_KEYS.map((key) => {
    const troop = TROOPS[key];
    return h(
      "tr",
      {},
      h("td", { text: troop.name }),
      h("td", { text: troop.role }),
      h("td", { text: `${troop.hp} HP` }),
      h("td", { text: `${troop.atk} ATK` }),
      h("td", { text: troop.splash ? "Splash" : `Range ${troop.range}` }),
    );
  });

  return h(
    "div",
    {},
    section("Goal", [
      "Merge troops on the 5x4 grid, build the strongest army, then defeat every enemy before the timer ends.",
      "100 handcrafted campaign levels; level 100 unlocks endless mode from 101+.",
    ]),
    section("Deploy", [
      "Tap a troop, then tap the same troop type and tier to merge into the next tier (max T4).",
      "Tap another cell to move or swap instead.",
      "Recruit adds up to 3 random tier-1 troops to empty slots; the grid is 20 slots.",
      "Merging within 3 seconds builds combo: +20% army attack per combo, up to x5.",
    ]),
    section("Battle", [
      "Battles are automatic: every troop attacks the first living enemy, splash hits the second for 55%.",
      "Higher tiers multiply HP and ATK by 2 per tier.",
      "Stars: winning earns 1; finishing with more than half the army alive earns 2; a max combo of 3+ earns 3.",
    ]),
    section("Map", [
      "The campaign map lists 10 worlds of 10 levels. Locked outposts are dark, cleared ones show star pips and bosses are framed in gold.",
      "Clear a level to unlock the next. Clearing level 100 opens the endless levels from 101+, one after another.",
      "Endless levels are deterministic: the same level number always generates the same battle.",
    ]),
    section("Controls", [
      "Pointer / touch: tap a cell to select, merge or move, and tap the Recruit, Battle, Map and Hint buttons.",
      "Keyboard: arrows move the cursor, Enter or Space taps the cell under it, E recruit, B battle, M map, I hint, R restart.",
      "H help, C cheats, P or Esc pause.",
      "The touch pad mirrors Recruit, Battle, Map and Hint.",
    ]),
    section("HUD", [
      "LEVEL is the current level (Map on the campaign screen, (E) when endless); PHASE is DEPLOY, BATTLE, WIN, LOSE or Map.",
      "COINS is your wallet, ARMY is the power of the troops on the grid, BEST is your best score, COMBO is the merge multiplier.",
    ]),
    section("Room", [
      "In a private room both seats race the same level on one shared clock; the host runs the battle simulation.",
      "Cheats are disabled in rooms. The map button asks you to finish the room match first.",
    ]),
    section("Troops", [
      "Each troop multiplies its base stats by 2 per tier. Wizard attacks splash; Giant tanks; Archer is fast; Barbarian is balanced.",
    ]),
    h(
      "table",
      { class: "shell-stats" },
      h(
        "thead",
        {},
        h("tr", {}, ...["Troop", "Role", "HP", "ATK", "Trait"].map((title) => h("th", { text: title }))),
      ),
      h("tbody", {}, ...troopRows),
    ),
  );
}

export const clashQuestGame: GameDefinition = {
  meta: {
    id: "clash-quest",
    name: "Clash Quest",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Merge troops on a grid, build your army and conquer 100 handcrafted campaign levels, then endless battles.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "Map" },
      { key: "coins", label: "COINS", initial: "0" },
      { key: "army", label: "ARMY", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "combo", label: "COMBO", initial: "x1.0" },
      { key: "phase", label: "PHASE", initial: "Map" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "recruit", label: "Recruit" },
        { id: "battle", label: "Battle", variant: "primary" },
        { id: "map", label: "Map", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new ClashQuestGame(
      shell,
      room as RoomContext<OnlineClashState, OnlineClashAction> | undefined,
    );
  },
};
