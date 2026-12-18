import { h } from "../../app/dom";
import type { RoomContext } from "../../core/rooms/types";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CHARACTERS } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import type { PestaOnlineAction, PestaOnlineState } from "./online";
import { PestaOnline, PestaOnlineView } from "./online-controller";
import { PestaScene } from "./scene";
import type { PestaMatchResult } from "./session";

class PestaBintangGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PestaScene;
  private readonly online: PestaOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new PestaScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onSetup: () => this.setup(),
      onResult: (result) => this.showResult(result),
    });
    this.online = room
      ? new PestaOnline(room as RoomContext<PestaOnlineState, PestaOnlineAction>)
      : null;
    if (this.online) this.scene.setController(new PestaOnlineView(this.online));
    this.scenes = [this.scene];
  }

  startRoom(): void {
    this.online?.start();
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
    if (this.scene.isOnline) {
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
    const scene = this.scene;
    this.shell.showCheats({
      note: "Offline only. Assisted runs still clear levels but do not save best scores.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("coins", "+20 coins", () => {
            this.shell.hideDialog("cheats");
            scene.cheatCoins();
          }),
          cheatAction("star", "+1 Star", () => {
            this.shell.hideDialog("cheats");
            scene.cheatStar();
          }),
          cheatAction("minigame", "Force a minigame", () => {
            this.shell.hideDialog("cheats");
            scene.cheatForceMinigame();
          }),
          cheatAction("skip", "Skip this turn", () => {
            this.shell.hideDialog("cheats");
            scene.cheatSkipTurn();
          }),
        ]),
      ],
    });
  }

  setup(): void {
    const scene = this.scene;
    if (scene.isOnline) {
      this.shell.showDialog("setup", {
        title: "Online room",
        body: h("p", {
          text: `Room ${scene.roomCode ?? ""}. Seats, turns and the board are shared by the host; the host starts the match from the room lobby.`,
        }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const level = levelConfig(scene.levelNum);
    const humans = scene.humans;
    const characters = scene.characters;

    const seatActions = Array.from({ length: scene.playerCount }, (_, seat) => {
      const character = CHARACTERS[characters[seat] ?? 0];
      return [
        {
          label: `P${seat + 1}: ${humans[seat] ? "Human" : "CPU"}`,
          close: false,
          onClick: () => {
            scene.toggleHuman(seat);
            this.setup();
          },
        },
        {
          label: `P${seat + 1}: ${character?.name ?? ""}`,
          close: false,
          onClick: () => {
            scene.cycleCharacter(seat);
            this.setup();
          },
        },
      ];
    }).flat();

    this.shell.showDialog("setup", {
      title: "Lobby",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text:
            `Level ${scene.levelNum}/${CAMPAIGN_LEVELS} \u00b7 ${level.name} \u2014 ` +
            `${level.players} players \u00b7 ${level.turns} rounds \u00b7 Star price ${level.starPrice} coins.`,
        }),
        h("p", {
          class: "shell-cheat-note",
          text: "Toggle seats between Human (hotseat) and CPU. Swap characters with the character buttons; the board pawn shows the same character as a pixel stamp. Progress is saved in gamespace.v2.pesta-bintang.",
        }),
      ),
      actions: [
        {
          label: `< Level ${Math.max(1, scene.levelNum - 1)}`,
          close: false,
          onClick: () => {
            scene.setLevel(Math.max(1, scene.levelNum - 1));
            this.setup();
          },
        },
        {
          label: `Level ${Math.min(scene.unlocked, scene.levelNum + 1)} >`,
          close: false,
          onClick: () => {
            scene.setLevel(Math.min(scene.unlocked, scene.levelNum + 1));
            this.setup();
          },
        },
        ...seatActions,
        {
          label: "Restart level",
          variant: "primary",
          onClick: () => scene.restartLevel(),
        },
      ],
    });
  }

  private showResult(result: PestaMatchResult): void {
    const passed = result.passed;
    this.shell.showDialog("result", {
      title: passed ? "Level cleared!" : "Level result",
      body: h(
        "div",
        {},
        h("p", {
          text: `Level ${result.level} \u00b7 ${result.name}: ${passed ? "target reached" : result.reason}`,
        }),
        h("p", {
          text: `You finished with ${result.stars} stars and ${result.coins} coins. Best: ${result.bestStars} stars \u00b7 ${result.bestWins} wins.`,
        }),
        result.cheated ? h("p", { class: "shell-cheat-note", text: "Cheat used \u2014 best score not saved." }) : null,
      ),
      actions: [
        {
          label: passed ? "Next level" : "Replay",
          variant: "primary",
          onClick: () => {
            if (passed) this.scene.nextLevel();
            else this.scene.restartLevel();
          },
        },
        { label: "Replay", onClick: () => this.scene.restartLevel() },
        { label: "Lobby", onClick: () => this.setup() },
      ],
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {
    this.online?.destroy();
    this.scene.destroySession();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Party board for 2-4 players: roll the dice, collect coins, buy Stars and win minigames.",
      "After the final round 3 Bonus Stars are handed out (most minigame wins, most coins earned, most events). Most Stars wins!",
      "Ties break on coins, then minigame wins, then a sudden-death minigame.",
      "Campaign: 100 handcrafted levels, then endless 101+ from a deterministic generator. Clear the targets to unlock the next level.",
    ]),
    section("Board", [
      "Each turn: use at most 1 item, then roll 1-10 and move. At the fork you pick the outer track or the shortcut.",
      "Blue +3 coins \u00b7 Red -3 \u00b7 ! random event \u00b7 gift item (max 3) \u00b7 flag start is safe. Each space carries its own pixel stamp.",
      "Land on or pass the Star spot to buy a Star for 20 coins. The Star then moves.",
      "After every round all players play a minigame: winner +10 coins, runner-up +5 (winning team +10 each).",
    ]),
    section("Items", [
      "Double Dice: roll two dice this turn.",
      "Coin Magnet: steal 5 coins from the player ahead of you in the standings.",
      "Swap Places: swap board position with a chosen player.",
    ]),
    section("Minigames", [
      "Coin Catch: press in the green zone. Button Dash: mash. Dodge the Spikes: jump just in time.",
      "Memory Match: repeat the fruit order. Tug of Rope / Relay Run / Paint Zone: team battles.",
      "Boss Chase / Fortress Defense / Bomb Pass: 1 vs 3 battles.",
    ]),
    section("Desktop", [
      "Space / Enter rolls the dice; click the board buttons for choices.",
      "Minigame keys: P1 = A, P2 = L, P3 = Left arrow, P4 = Right arrow.",
      "H help, C cheats, I hint, L lobby, R restart, P pause, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap the roll button, the dice options and every minigame button directly.",
      "The pad: Roll / Hint / Setup plus the d-pad for minigame presses.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Progress & cheats", [
      "Unlocked levels, campaign wins and your best score are saved in gamespace.v2.pesta-bintang.",
      "Cheats: +20 coins, +1 Star, force a minigame and skip a turn.",
    ]),
  );
}

export const pestaBintangGame: GameDefinition = {
  meta: {
    id: "pesta-bintang",
    name: "Party Superstar",
    category: "board",
    catLabel: "Board",
    description:
      "Party board game: roll 1-10, grab coins, buy Stars and battle through 10 minigames. 100 handmade levels, then endless.",
    modes: ["soloBot", "local", "room"],
    layouts: ["hotseat"],
    maxPlayers: 4,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "round", label: "ROUND", initial: "0/10" },
      { key: "turn", label: "TURN", initial: "\u2014" },
      { key: "stars", label: "STARS", initial: "0" },
      { key: "coins", label: "COINS", initial: "10" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "best", label: "BEST", initial: "0 stars \u00b7 0W" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "roll", label: "Roll", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "setup", label: "Setup", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new PestaBintangGame(shell, room);
  },
};
