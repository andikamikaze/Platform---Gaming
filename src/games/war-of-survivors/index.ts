import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import {
  cheatAction,
  cheatNumber,
  cheatSection,
} from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import type { OnlineWarAction, OnlineWarState } from "./online";
import { WarOfSurvivorsScene } from "./scene";

class WarOfSurvivorsGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: WarOfSurvivorsScene;

  constructor(shell: GameShell, room?: RoomContext<OnlineWarState, OnlineWarAction>) {
    this.shell = shell;
    this.scene = new WarOfSurvivorsScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    if (room) this.scene.enableOnline(room);
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.scene.startRoom();
    this.shell.hideRoomLobby();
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
    if (this.scene.onlineMode) {
      this.shell.showCheats({
        note: "Cheats are disabled in online rooms: the host runs the rules for both seats.",
        sections: [
          cheatSection("online", "Online", [
            cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
          ]),
        ],
      });
      return;
    }
    const scene = this.scene;
    this.shell.showCheats({
      note: "Using any cheat marks the run - best scores and campaign progress are not saved.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("god", "God mode (toggle)", () => scene.cheat("god")),
          cheatAction("supply", "Max supplies", () => scene.cheat("supply")),
          cheatAction("heal", "Full heal team", () => scene.cheat("heal")),
          cheatAction("feed", "Feed team", () => scene.cheat("feed")),
          cheatAction("rest", "Rested team", () => scene.cheat("rest")),
          cheatAction("boards", "Max boards", () => scene.cheat("boards")),
          cheatAction("win", "Skip to ceasefire", () => {
            scene.cheat("win");
            this.shell.hideDialog("cheats");
          }),
        ]),
        cheatSection("level", "Level", [
          cheatNumber(
            "level",
            "Load level",
            1,
            (value) => {
              scene.cheat("level", value);
              this.shell.hideDialog("cheats");
            },
            { min: 1, max: 9999 },
          ),
        ]),
      ],
    });
  }

  destroy(): void {
    this.scene.destroyOnline();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Campaign mode: clear 100 handcrafted scenarios, then continue into endless generated scenarios from level 101+.",
      "Survive until the ceasefire at dawn after the last day. Each day is one turn: give every survivor one action, then press End Day.",
      "Everything resolves at once - scavenging, the night raid, and dawn (everyone automatically eats 1 food if hungry).",
    ]),
    section("Actions", [
      "Rest: fatigue -55. Exhausted survivors (80+) work at half effect and lose 8 hp each dawn.",
      "Scavenge: pick a zone - Ruins (safe, wood), Market (food), Clinic (meds, risky). Injuries cost hp and half the loot.",
      "Guard: adds 26 defense tonight (Boris 40). Raids are forecast - match their strength.",
      "Board Up: spends 4 wood for +12 permanent defense (max 3 boards). Breaches tear one board off.",
      "Heal: spends 1 med, +35 hp to self.",
    ]),
    section("Bunker", [
      "Dig opens a room under the house, or repairs a room hit by a cave-in. Build raises a facility in an empty dug room.",
      "Facilities: Storage (+10 capacity, softer raid losses), Bed (less dawn fatigue), Farm (+1 food each dawn), Generator (+8 defense, storm shield), Radio (weaker invasion, exact forecast).",
      "Readiness counts dug rooms, working facilities and stock (food/wood/meds). Reaching 100% before the invasion pays a bonus.",
      "Scout marks hidden caches; digging a cache room yields supplies. The invasion hits on the last day - readiness adds defense.",
    ]),
    section("Traits & losing", [
      "Marko's meals restore more hunger - Katia hauls +50% loot with -10% risk - Boris takes -30% injury and guards best.",
      "Hunger 80+ or exhaustion drains hp every dawn. At 0 hp a survivor falls. If everyone falls, the run ends.",
    ]),
    section("Tips", [
      "Watch the raid forecast and keep enough defense. Exhausted or starving survivors lose hp at dawn, so rest and keep food stocked.",
      "Boosted zones (marked with a star) give +1 to their first loot roll.",
    ]),
    section("Keys", [
      "1-5 assign Rest / Scavenge / Guard / Board / Heal to the selected survivor.",
      "G Dig - B Build - T Scout (all three use the selected bunker room).",
      "Z X V scavenge Ruins / Market / Clinic - arrows cycle survivor (left/right) and zone (up/down).",
      "Enter or Space End Day - I hint - R restart - N next level.",
      "H help - C cheats - P pause - Esc close overlays.",
    ]),
    section("Touch pad", [
      "D-pad cycles survivor and zone. Action buttons assign the same five house actions, plus Dig, Build, Scout, End Day and Hint.",
      "Scav uses the zone you picked last; the zone buttons set it.",
    ]),
    section("Campaign", [
      "Progress and the best score are stored in the gamespace.v2.war-of-survivors namespace.",
      "A win unlocks the next scenario. Cheat-assisted runs never save progress.",
    ]),
    section("Online co-op", [
      "Room mode seats two players in the same shelter: both can give any survivor an action, and each presses End Day when the plan is ready.",
      "The day resolves once both seats are ready. The host runs the rules; the room code picks the scenario, so both players see the same run.",
      "Cheats are disabled online. A win moves the rematch to the next scenario, a loss retries the same one.",
    ]),
  );
}

export const warOfSurvivorsGame: GameDefinition = {
  meta: {
    id: "war-of-survivors",
    name: "War of Survivors",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Give each survivor one simple action per day, then end the day. 100 handcrafted campaign scenarios, then endless raids from 101+.",
    modes: ["solo", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "supplies", label: "SUPPLIES", initial: "F 10 - W 12 - M 3" },
      { key: "def", label: "DEF", initial: "0 (0/3)" },
      { key: "alive", label: "ALIVE", initial: "3/3" },
      { key: "ready", label: "READY", initial: "0%" },
      { key: "siege", label: "SIEGE", initial: "D6 06:00" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "target", label: "TARGET", initial: "Survive" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "area", label: "AREA", initial: "Grey District" },
      { key: "cheat", label: "CHEAT", initial: "off" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "rest", label: "Rest" },
        { id: "scavenge", label: "Scav" },
        { id: "guard", label: "Guard" },
        { id: "board", label: "Board" },
        { id: "heal", label: "Heal" },
        { id: "dig", label: "Dig" },
        { id: "build", label: "Build" },
        { id: "scout", label: "Scout" },
        { id: "end", label: "End", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new WarOfSurvivorsGame(
      shell,
      room as RoomContext<OnlineWarState, OnlineWarAction> | undefined,
    );
  },
};
