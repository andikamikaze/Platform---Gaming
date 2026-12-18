/*
 * Plants vs. Zombies - Phaser board view and input. All rules live in `logic.ts`,
 * campaign data in `levels.ts` and progress in `session.ts`. The shared
 * GameShell owns the HUD chips, the touch pad, pause and the help/cheats/menu/
 * result dialogs; this scene draws the 9-column garden, the plants, zombies,
 * projectiles, the card deck and the placement cursor, and translates pointer,
 * keyboard and pad input into game actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { createAudioContext } from "../../core/audio/unlock";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hardShadow,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  COLS,
  DT,
  PLANTS,
  ZOMBIES,
  mulberry32,
  plantBot,
  timeLeft,
  zombieBot,
  type ActionError,
  type PlantKind,
  type PlantUnit,
  type Side,
  type ZombieKind,
  type ZombieUnit,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { PlantsVsZombiesSession, type PvzResult } from "./session";

const C = cartridge("plants-vs-zombies");

/* OS 9x chrome plus the garden's VGA colour roles. */
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const PAPER = VGA.white;
const TITLE = VGA.navy;
const LAWN = VGA.green;
const LAWN_DEEP = MIX.deepGreen;
const LAWN_LIGHT = VGA.lime;
const SOIL = MIX.brown;
const SOIL_DEEP = MIX.deepOlive;
const SUN = C.reward;
const SUN_DEEP = VGA.olive;
const BREACH = C.danger;
const BREACH_DEEP = VGA.maroon;
const SPAWN = VGA.purple;
const SPAWN_LIGHT = VGA.magenta;
const SLOW = VGA.cyan;
const HP_PLANT = VGA.lime;
const HP_ZOMBIE = VGA.magenta;

/** Bottom strip kept clear for the shared touch pad. */
const PAD_RESERVE = 140;

/* ------------------------------ pixel sprites ------------------------------ */

/**
 * Chunky plants authored as character grids: bud on top, leaves and stem
 * below. K outline, B body, L light, D shade, S stem, G leaf.
 */
const PLANT_SPRITES: Record<PlantKind, readonly string[]> = {
  seed: [
    "....KKKK.....",
    "...KBBBBK....",
    "..KBLLLLBK...",
    "..KBLLLLBK...",
    "..KBBBBBBK...",
    "...KBBBBK....",
    "....KSSK.....",
    "...KGSSGK....",
    "..KGGSSGGK...",
    "...GKSSKG....",
    "....KSSK.....",
    "....KSSK.....",
    "...KKSSKK....",
    "..KKKKKKKK...",
  ],
  bloom: [
    "....KKKK.....",
    "..KKYYYYKK...",
    ".KYYLLLLYYK..",
    ".KYLLLLLLYK..",
    "KYYLLLLLLYYK.",
    "KYYLLLLLLYYK.",
    ".KYLLLLLLYK..",
    ".KYYLLLLYYK..",
    "..KKYOOYKK...",
    "....KSSK.....",
    "...KGSSGK....",
    "....KSSK.....",
    "....KSSK.....",
    "..KKKKKKKK...",
  ],
  bark: [
    ".KKKKKKKKKKK.",
    ".KBBBBBBBBBBK",
    ".KBLBBBBBBBBK",
    ".KBBBBBLBBBBK",
    ".KBBBBBBBBBBK",
    ".KBLLBBBBBBBK",
    ".KBBBBBBLLBBK",
    ".KBBBBBBBBBBK",
    ".KBBBBBBBBBDK",
    ".KDDDDDDDDDDK",
    ".KKKKKKKKKKK.",
  ],
  frost: [
    "......K......",
    ".....KWK.....",
    "....KWBBK....",
    "....KBBBK....",
    "..KKWBBBKK...",
    ".KWBBBBBBBK..",
    ".KBBBBBBBBDK.",
    "..KBBBBBDBK..",
    "...KBBBDK....",
    "....KBBK.....",
    "....KSSK.....",
    "...KGSSGK....",
    "..KKKKKKKK...",
  ],
  bomb: [
    "......K......",
    ".....KYK.....",
    ".....K.K.....",
    "...KKKKKKK...",
    "..KBBBBBBBK..",
    ".KBBLLBBBBBK.",
    ".KBBBBBBBBBK.",
    ".KBBBBBBBBMK.",
    ".KBBBBBBBMMK.",
    "..KBBBBBMMK..",
    "...KKKKKKK...",
  ],
};

/** Bug-like zombie critters: shell, legs and antennae. */
const ZOMBIE_SPRITES: Record<ZombieKind, readonly string[]> = {
  walker: [
    "..K......K...",
    "...K....K....",
    "..KKKKKKKK...",
    ".KBBBBBBBBK..",
    "KBBLLBBBBBBK.",
    "KBBBBBBBBDBK.",
    "KBBBBBBBBDBK.",
    ".KBBBBBBDBK..",
    "..KKKKKKKK...",
    ".K..K..K..K..",
    "K...K..K...K.",
  ],
  runner: [
    ".....K.......",
    "...KKKK......",
    "..KBBBBK.....",
    ".KBLLLLBK....",
    "KBBBBBBBBK...",
    "KBBBBBBBDBK..",
    ".KBBBBBBDBK..",
    "..KKKKKKKK...",
    "...K.K.K.....",
    "..K..K..K....",
    ".K..K....K...",
  ],
  tank: [
    "...KKKKKKK...",
    "..KSSSSSSSK..",
    "..KSLLLLLSK..",
    "...KKKKKKK...",
    "..KKBBBBBKK..",
    ".KBBBBBBBBK..",
    "KBBBBBBBBBDBK",
    "KBBBBBBBBBDBK",
    ".KBBBBBBBDBK.",
    "..KKKKKKKKK..",
    ".K.K.K.K.K.K.",
  ],
  leaper: [
    "..K.......K..",
    "...K.....K...",
    "..KKKKKKKKK..",
    ".KBBBBBBBBBK.",
    "KBBLLBBBBBBBK",
    "KBBBBBBBBBDBK",
    ".KBBBBBBBDBK.",
    "..KKKKKKKKK..",
    "...K..K..K...",
    "..K...K...K..",
    ".K....K....K.",
  ],
};

/** Darker VGA partner for a snapped colour; used as the sprite shade. */
const SHADES: Readonly<Record<number, number>> = {
  [VGA.white]: VGA.silver,
  [VGA.silver]: VGA.gray,
  [VGA.gray]: MIX.inkMuted,
  [VGA.black]: MIX.deepGray,
  [VGA.red]: VGA.maroon,
  [VGA.maroon]: MIX.deepMaroon,
  [VGA.yellow]: VGA.olive,
  [VGA.olive]: MIX.deepOlive,
  [VGA.lime]: VGA.green,
  [VGA.green]: MIX.deepGreen,
  [VGA.cyan]: VGA.teal,
  [VGA.teal]: MIX.deepTeal,
  [VGA.blue]: VGA.navy,
  [VGA.navy]: MIX.deepNavy,
  [VGA.magenta]: VGA.purple,
  [VGA.purple]: MIX.deepPurple,
  [MIX.brown]: MIX.deepMaroon,
  [MIX.brownLight]: MIX.brown,
};

function shadeOf(color: number): number {
  return SHADES[color] ?? MIX.inkMuted;
}

/** Shortens a label so 12px deck text stays inside its card. */
function fitLabel(text: string, width: number): string {
  const max = Math.max(1, Math.floor(width / 7));
  return text.length > max ? `${text.slice(0, Math.max(1, max - 1))}.` : text;
}

type Direction = "up" | "down" | "left" | "right";

interface Controller {
  side: Side;
  lane: number;
  col: number;
  selected: number;
  keys: "both" | "wasd" | "arrows";
}

interface ViewBox {
  left: number;
  top: number;
  cell: number;
  boardW: number;
  boardH: number;
  deckTop: number;
  width: number;
  height: number;
}

interface CardRect {
  row: number;
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds) % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export class PlantsVsZombiesScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: PlantsVsZombiesSession;

  private paused = false;
  private resultShown = false;
  private hudClock = 0;
  private toastText = "";
  private toastUntil = 0;

  private boardLayer!: Phaser.GameObjects.Graphics;
  private dynamicLayer!: Phaser.GameObjects.Graphics;
  private bannerNode!: Phaser.GameObjects.Text;
  private labels: Phaser.GameObjects.Text[] = [];
  private controllers: Controller[] = [];
  private cardRects: CardRect[] = [];
  private audio: AudioContext | null = null;

  private view: ViewBox = {
    left: 0,
    top: 0,
    cell: 64,
    boardW: COLS * 64,
    boardH: 5 * 64,
    deckTop: 0,
    width: 960,
    height: 600,
  };

  constructor(shell: GameShell) {
    super("plants-vs-zombies");
    this.shell = shell;
    this.session = new PlantsVsZombiesSession({
      // Never emit HUD updates from the session constructor: the scene is not
      // assigned until the field initializer above finishes.
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  /* ------------------------------- lifecycle ------------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);
    this.boardLayer = this.add.graphics();
    this.dynamicLayer = this.add.graphics();
    this.bannerNode = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(14, hex(INK)),
        backgroundColor: hex(VGA.yellow),
        padding: { x: 8, y: 4 },
        align: "center",
      })
      .setOrigin(0.5, 0)
      .setDepth(30)
      .setVisible(false);

    this.rebuildControllers();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());

    this.layout();
    this.drawBoard();
    this.updateHud();
    this.render();
    this.openMenu();
    if (!this.session.helpSeen) this.openHelp();
  }

  update(_time: number, delta: number): void {
    if (!this.blocked()) this.session.step(delta / 1000);
    this.handlePad();
    this.render();
    this.hudClock += delta;
    if (this.hudClock >= 200) {
      this.hudClock = 0;
      this.updateHud();
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.session.setPaused(paused);
    this.updateHud();
    this.render();
  }

  /* ---------------------------------- modes -------------------------------- */

  private startCampaign(index: number): void {
    this.session.startCampaign(index);
    this.afterStart();
  }

  private startRandom(seed: number): void {
    this.session.startRandom(seed);
    this.afterStart();
  }

  private startVersus(kind: "versusBot" | "local", humanSide: Side): void {
    this.session.startVersus(kind, humanSide);
    this.afterStart();
  }

  restartLevel(): void {
    for (const name of ["result", "help", "cheats", "menu", "levels", "random", "versus"]) {
      this.shell.hideDialog(name);
    }
    this.resultShown = false;
    this.session.restart();
    this.afterStart(false);
  }

  nextLevel(): void {
    for (const name of ["result", "help", "cheats", "menu", "levels", "random", "versus"]) {
      this.shell.hideDialog(name);
    }
    this.resultShown = false;
    this.session.next();
    this.afterStart(false);
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    for (const name of ["result", "help", "cheats", "menu", "levels", "random", "versus"]) {
      this.shell.hideDialog(name);
    }
    this.resultShown = false;
    this.session.newGame();
    this.afterStart(false);
  }

  /** Loads an arbitrary campaign level for practice; progress is never saved. */
  loadLevel(index: number): void {
    for (const name of ["result", "help", "cheats", "menu", "levels", "random", "versus"]) {
      this.shell.hideDialog(name);
    }
    this.resultShown = false;
    this.session.cheatGoTo(Math.max(1, Math.floor(index)));
    this.afterStart(false);
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: Math.max(1, session.levelIndex),
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  private afterStart(banner = true): void {
    for (const name of ["menu", "levels", "random", "versus", "result"]) this.shell.hideDialog(name);
    this.rebuildControllers();
    this.layout();
    this.drawBoard();
    this.updateHud();
    this.render();
    if (!banner) return;
    const first = this.session.state.first;
    const me = this.session.humanSides.length === 1 ? (this.session.humanSides[0] ?? null) : null;
    const text = !me
      ? `Coin flip: ${first} move first`
      : first === me
        ? "Coin flip: you move first"
        : "Coin flip: opponent moves first, you are locked 5s";
    this.toast(text, 4.5);
  }

  private rebuildControllers(): void {
    const state = this.session.state;
    const sides = this.session.humanSides.length ? this.session.humanSides : (["plants"] as Side[]);
    this.controllers = sides.map((side) => {
      const twoHumans = sides.length > 1;
      return {
        side,
        lane: Math.floor(state.lanes / 2),
        col: 2,
        selected: 0,
        keys: twoHumans ? (side === "plants" ? "wasd" : "arrows") : "both",
      };
    });
  }

  /* --------------------------------- dialogs -------------------------------- */

  openMenu(): void {
    this.shell.hideDialog("result");
    const button = (label: string, sub: string, run: () => void, disabled = false): HTMLElement => {
      const node = h(
        "button",
        { class: "shell-button", type: "button", disabled },
        h("b", { text: label }),
        " ",
        h("small", { text: sub }),
      );
      if (!disabled) node.addEventListener("click", run);
      return node;
    };
    this.shell.showDialog("menu", {
      title: "Plants vs. Zombies",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `Defend the garden from 9 columns of zombie waves. Cleared ${this.session.cleared}/${CAMPAIGN_LEVELS} - best level ${this.session.bestLevel} - ${this.session.wins}W/${this.session.losses}L.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          button("Campaign", "100 levels", () => this.openLevelList()),
          button(
            "Endless",
            this.session.unlocked > CAMPAIGN_LEVELS ? `from ${this.session.endlessUnlocked}` : "clear level 100",
            () => this.startCampaign(this.session.endlessUnlocked),
            this.session.unlocked <= CAMPAIGN_LEVELS,
          ),
          button("Random level", `seed #${this.session.randomSeed}`, () => this.openRandom()),
          button("Versus bot", "pick a side", () => this.openVersus()),
          button("2 players", "one device", () => this.startVersus("local", "plants")),
          button("Help", "rules and units", () => this.openHelp()),
          button("Sound", this.session.soundOn ? "on" : "off", () => {
            this.session.toggleSound();
            this.openMenu();
          }),
        ),
      ),
    });
  }

  private openLevelList(): void {
    this.shell.hideDialog("menu");
    const grid = h("div", {});
    grid.style.cssText =
      "display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:6px;max-height:52vh;overflow:auto";
    for (let level = 1; level <= CAMPAIGN_LEVELS; level += 1) {
      const locked = level > this.session.unlocked;
      const node = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          disabled: locked,
          title: locked ? "Clear the previous level" : levelLabel(level),
        },
        String(level),
      );
      if (!locked) {
        node.addEventListener("click", () => {
          this.shell.hideDialog("levels");
          this.startCampaign(level);
        });
      }
      grid.append(node);
    }
    const endlessLocked = this.session.unlocked <= CAMPAIGN_LEVELS;
    const endless = h(
      "button",
      { class: "shell-button", type: "button", disabled: endlessLocked },
      `Endless ${this.session.endlessUnlocked}+`,
    );
    if (!endlessLocked) {
      endless.addEventListener("click", () => {
        this.shell.hideDialog("levels");
        this.startCampaign(this.session.endlessUnlocked);
      });
    }
    this.shell.showDialog("levels", {
      title: "Campaign levels",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} handcrafted garden levels, then a verified endless generator from 101+. Unlocked: ${this.session.unlocked}.`,
        }),
        grid,
        endless,
      ),
    });
  }

  private openRandom(): void {
    this.shell.hideDialog("menu");
    const input = h("input", {
      type: "number",
      min: 1,
      value: String(this.session.randomSeed),
      "aria-label": "Seed",
    });
    this.shell.showDialog("random", {
      title: "Random level",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "The same seed always builds the same level, and every seed is verified winnable by the reference bot.",
        }),
        input,
      ),
      actions: [
        {
          label: "Play",
          variant: "primary",
          onClick: () => {
            const seed = Math.abs(Math.floor(Number(input.value) || 1234)) || 1234;
            this.startRandom(seed);
          },
        },
      ],
    });
  }

  private openVersus(): void {
    this.shell.hideDialog("menu");
    this.shell.showDialog("versus", {
      title: "Versus bot",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Pick your side. The bot plays the other one: plants build defenses, zombies spend brains to send waves.",
      }),
      actions: [
        { label: "Play plants", variant: "primary", onClick: () => this.startVersus("versusBot", "plants") },
        { label: "Play zombies", onClick: () => this.startVersus("versusBot", "zombies") },
      ],
    });
  }

  openHelp(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Plants vs. Zombies",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
    this.session.markHelpSeen();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
    else this.openHelp();
  }

  openCheats(): void {
    if (this.session.over) return;
    this.shell.hideDialog("help");
    const session = this.session;
    this.shell.showCheats(() => {
      const state = session.state;
      return {
        note: "Using cheats marks the run: campaign progress and best level are not saved.",
        sections: [
          cheatSection("cheats", "Cheats", [
            cheatAction("sun", "+500 resources", () => this.cheatAndRefresh("sun")),
            cheatToggle("nocd", "No cooldown", state.cheat.nocd, () => this.cheatAndRefresh("nocd")),
            cheatToggle("freeze", "Freeze zombies", state.cheat.freeze, () => this.cheatAndRefresh("freeze")),
            cheatToggle("god", "Invincible plants", state.cheat.god, () => this.cheatAndRefresh("god")),
            cheatAction("kill", "Clear zombies", () => this.cheatAndRefresh("kill")),
            cheatAction("win", "Instant win", () => this.cheatAndRefresh("win")),
            cheatAction("speed", `Speed x${session.speed}`, () => this.cheatAndRefresh("speed")),
            cheatToggle("sound", "Sound", session.soundOn, () => session.toggleSound()),
            cheatAction("hint", "Hint", () => {
              this.shell.hideDialog("cheats");
              this.showHint();
            }),
          ]),
        ],
      };
    });
  }

  private cheatAndRefresh(kind: Parameters<PlantsVsZombiesSession["cheat"]>[0]): void {
    this.session.cheat(kind);
    this.updateHud();
    this.render();
  }

  private showHint(): void {
    const controller = this.controllers[0];
    if (!controller || this.session.state.phase !== "play") return;
    const state = this.session.state;
    if (controller.side === "plants") {
      const action = plantBot(state);
      if (!action) {
        this.toast("No build suggestion right now", 2);
        return;
      }
      controller.lane = action.lane;
      controller.col = action.col;
      controller.selected = Math.max(0, state.avail.plants.indexOf(action.kind));
      this.toast(`Suggested: ${PLANTS[action.kind].name} in lane ${action.lane + 1}`, 2.5);
    } else {
      const action = zombieBot(state, mulberry32(state.seed + state.tick));
      if (!action) {
        this.toast("No spawn suggestion right now", 2);
        return;
      }
      controller.lane = action.lane;
      controller.selected = Math.max(0, state.avail.zombies.indexOf(action.kind));
      this.toast(`Suggested: send ${ZOMBIES[action.kind].name} to lane ${action.lane + 1}`, 2.5);
    }
    this.render();
  }

  private showResult(result: PvzResult): void {
    if (this.resultShown) return;
    this.resultShown = true;
    this.beep(result.win ? 780 : 120, 0.35, result.win ? "sine" : "sawtooth");
    const winnerText = result.winner === "plants" ? "Plants win!" : result.winner === "zombies" ? "Zombies win!" : "Match over";
    const versus = result.mode === "versusBot" || result.mode === "local";
    const title = versus
      ? winnerText
      : result.win
        ? result.endless
          ? "Endless cleared!"
          : result.mode === "random"
            ? "Random level cleared!"
            : "Level clear!"
        : "Garden overrun";
    const lines: string[] = [];
    if (result.mode === "campaign") {
      lines.push(`${result.endless ? "Endless" : "Level"} ${result.level} - ${result.name}`);
      lines.push(`Campaign progress: ${result.cleared}/${CAMPAIGN_LEVELS} cleared - unlocked ${result.unlocked}`);
    } else if (result.mode === "random") {
      lines.push(`${result.name} - ${winnerText}`);
    } else {
      lines.push(`Skirmish - ${winnerText}`);
    }
    if (result.cheated) lines.push("Cheats were used: progress was not saved.");
    const actions: DialogAction[] = [];
    if (versus) {
      actions.push({ label: "Rematch", variant: "primary", onClick: () => this.restartLevel() });
    } else {
      actions.push({ label: "Retry", onClick: () => this.restartLevel() });
      if (result.win && result.mode === "campaign") {
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Start endless (101)" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      }
      if (result.mode === "random") {
        actions.push({
          label: "New seed",
          variant: "primary",
          onClick: () => this.startRandom(this.session.randomSeed + 1),
        });
      }
    }
    actions.push({ label: "Menu", onClick: () => this.openMenu() });
    this.shell.showDialog("result", { title, body: lines.join(" "), actions });
  }

  /* ----------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    const level = state.level;
    this.shell.setChip(
      "level",
      level ? (level.kind === "random" ? "\u221e" : String(level.no + 1)) : "PvP",
    );
    this.shell.setChip("sun", String(Math.floor(state.res.plants)));
    this.shell.setChip("brains", state.mode === "pvp" ? String(Math.floor(state.res.zombies)) : "-");
    this.shell.setChip(
      "wave",
      state.mode === "pvp"
        ? formatClock(timeLeft(state))
        : `${Math.min(state.waveIndex, state.waves.length)}/${state.waves.length}`,
    );
    this.shell.setChip("best", String(session.cleared));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const state = this.session.state;
    if (state.phase === "over") {
      return state.winner === "plants" ? "Plants win" : state.winner === "zombies" ? "Zombies win" : "Over";
    }
    if (this.paused || this.shell.isPaused()) return "Paused";
    if (state.mode === "pvp") return "Duel";
    return `Wave ${Math.min(state.waveIndex, state.waves.length)}`;
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const width = Math.round(this.scale.width);
    const height = Math.round(this.scale.height);
    const lanes = this.session.state.lanes;
    const usable = Math.max(240, height - PAD_RESERVE);
    const deckHeight = this.controllers.length > 1 ? 116 : 58;
    const boardArea = Math.max(120, usable - deckHeight - 16);
    const cell = Math.max(
      20,
      Math.floor(Math.min(84, (width - 24) / COLS, (boardArea - 12) / Math.max(1, lanes))),
    );
    const boardW = cell * COLS;
    const boardH = cell * lanes;
    const top = Math.max(8, Math.round((boardArea - boardH) / 2));
    this.view = {
      left: Math.round((width - boardW) / 2),
      top,
      cell,
      boardW,
      boardH,
      deckTop: top + boardH + 10,
      width,
      height,
    };
  }

  private cellCenter(lane: number, col: number): { x: number; y: number } {
    const { left, top, cell } = this.view;
    return { x: left + (col + 0.5) * cell, y: top + (lane + 0.5) * cell };
  }

  private cellAt(x: number, y: number): { lane: number; col: number } | null {
    const { left, top, cell } = this.view;
    const lanes = this.session.state.lanes;
    const col = Math.floor((x - left) / cell);
    const lane = Math.floor((y - top) / cell);
    if (col < 0 || col >= COLS || lane < 0 || lane >= lanes) return null;
    return { lane, col };
  }

  /* --------------------------------- drawing -------------------------------- */

  private drawBoard(): void {
    const g = this.boardLayer;
    g.clear();
    const { left, top, cell, boardW, boardH, width, height } = this.view;
    const lanes = this.session.state.lanes;

    /* Desktop wallpaper: teal checker behind the garden window. */
    ditherFill(g, 0, 0, width, height, DESK, DESK_DEEP, DITHER.check50, 4);

    /* Garden window: raised silver frame around a sunken field. */
    hardShadow(g, left - 8, top - 6, boardW + 16, boardH + 12, 3, INK);
    bevelRect(g, left - 8, top - 6, boardW + 16, boardH + 12, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, left - 4, top - 2, boardW + 8, boardH + 4, LAWN_DEEP, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    /* Lawn: alternating VGA green dither bands, one per lane. */
    for (let lane = 0; lane < lanes; lane += 1) {
      const even = lane % 2 === 0;
      ditherFill(
        g,
        left,
        top + lane * cell,
        boardW,
        cell,
        even ? LAWN : LAWN_DEEP,
        even ? LAWN_DEEP : LAWN,
        DITHER.check25,
        4,
      );
    }

    /* Soil seams and stepped column ticks instead of hairlines. */
    for (let lane = 1; lane < lanes; lane += 1) {
      const y = top + lane * cell;
      pixelRect(g, left, y - 1, boardW, 2, SOIL_DEEP);
      pixelRect(g, left, y + 1, boardW, 1, SOIL);
    }
    for (let col = 1; col < COLS; col += 1) {
      const x = left + col * cell;
      for (let y = top + 4; y < top + boardH - 4; y += 8) {
        pixelRect(g, x - 1, y, 2, 3, LAWN_DEEP);
      }
    }

    /* Stepping-stone path the critters follow, one dashed trail per lane. */
    for (let lane = 0; lane < lanes; lane += 1) {
      const y = top + lane * cell + cell - 7;
      const tone = lane % 2 === 0 ? LAWN_DEEP : LAWN;
      for (let x = 10 + (lane % 2) * 12; x < boardW - 16; x += 24) {
        pixelRect(g, left + x, y, 8, 2, tone);
        pixelRect(g, left + x + 2, y - 2, 4, 2, tone);
      }
    }

    /* Breach edge (left) and spawn edge (right) as stepped tile strips. */
    for (let y = top; y < top + boardH; y += 8) {
      const phase = Math.floor((y - top) / 8) % 2 === 0;
      pixelRect(g, left, y, 6, 8, phase ? BREACH_DEEP : BREACH);
      pixelRect(g, left + boardW - 6, y, 6, 8, phase ? SPAWN : SPAWN_LIGHT);
    }

    /* Corner rivets on the frame. */
    for (const [rx, ry] of [
      [left - 7, top - 5],
      [left + boardW + 1, top - 5],
      [left - 7, top + boardH + 2],
      [left + boardW + 1, top + boardH + 2],
    ] as const) {
      pixelRect(g, rx, ry, 3, 3, CHROME_LIGHT);
      pixelRect(g, rx + 2, ry + 2, 1, 1, CHROME_DARK);
    }
  }

  private render(): void {
    const g = this.dynamicLayer;
    g.clear();
    let label = 0;
    const state = this.session.state;
    const t = state.tick * DT;

    for (const plant of state.plants) this.drawPlant(g, plant, t);
    for (const zombie of state.zombies) this.drawZombie(g, zombie, t);
    for (const shot of state.shots) {
      const y = Math.round(this.view.top + (shot.lane + 0.5) * this.view.cell - this.view.cell * 0.1);
      const x = Math.round(this.view.left + shot.x * this.view.cell);
      pixelRect(g, x - 2, y - 1, 4, 2, INK);
      pixelRect(g, x - 1, y - 1, 3, 2, shot.slow ? SLOW : LAWN_LIGHT);
      pixelRect(g, x, y - 1, 1, 1, PAPER);
    }
    for (const fx of state.fx) {
      const k = Math.max(0, Math.min(1, (t - fx.t) / 0.6));
      const cx = Math.round(this.view.left + (fx.col + 0.5) * this.view.cell);
      const cy = Math.round(this.view.top + (fx.lane + 0.5) * this.view.cell);
      const radius = Math.max(2, Math.round(this.view.cell * (0.3 + k * 1.1)));
      const color = k < 0.33 ? VGA.yellow : k < 0.66 ? VGA.red : VGA.maroon;
      pixelEllipseOutline(g, cx, cy, radius, Math.max(2, Math.round(radius * 0.72)), color, 2);
      if (k < 0.5) {
        const arm = Math.max(2, Math.round(this.view.cell * 0.22));
        pixelRect(g, cx - arm, cy, arm * 2, 2, VGA.yellow);
        pixelRect(g, cx, cy - arm, 2, arm * 2, VGA.yellow);
      }
    }

    label = this.drawCursors(g, label);
    label = this.drawDeck(g, label);

    for (let i = label; i < this.labels.length; i += 1) this.labels[i]?.setVisible(false);

    const bannerVisible = performance.now() < this.toastUntil;
    this.bannerNode.setVisible(bannerVisible);
    if (bannerVisible) {
      this.bannerNode.setText(this.toastText);
      this.bannerNode.setPosition(this.view.width / 2, 8);
    }
  }

  private drawPlant(
    g: Phaser.GameObjects.Graphics,
    plant: PlantUnit,
    t: number,
    preview = false,
  ): void {
    const def = PLANTS[plant.kind];
    const { x: centerX, y: baseY } = this.cellCenter(plant.lane, plant.col);
    const bob = Math.round(Math.sin(t * 3 + plant.id) * 1.5);
    const cx = Math.round(centerX);
    const cy = Math.round(baseY + bob);
    const scale = Math.max(1, Math.floor(this.view.cell / 16));
    const base = snapToPalette(def.color);
    const palette = preview ? { K: LAWN_LIGHT } : this.plantPalette(plant.kind, base);

    if (!preview) {
      pixelEllipse(
        g,
        cx,
        Math.round(baseY + this.view.cell * 0.3),
        Math.round(this.view.cell * 0.24),
        Math.max(1, Math.round(this.view.cell * 0.05)),
        LAWN_DEEP,
      );
    }
    stampSprite(g, PLANT_SPRITES[plant.kind], palette, cx, cy, scale);

    if (!preview && def.role === "producer" && plant.pulse !== undefined && t - plant.pulse < 0.4) {
      const r = Math.round(this.view.cell * 0.34);
      pixelRect(g, cx - r - 1, cy - 1, 3, 3, SUN);
      pixelRect(g, cx + r - 1, cy - 1, 3, 3, SUN);
      pixelRect(g, cx - 1, cy - r - 1, 3, 3, SUN);
      pixelRect(g, cx - 1, cy + r - 1, 3, 3, SUN);
    }

    if (plant.hp < def.hp) {
      this.drawBar(g, cx, this.view.top + plant.lane * this.view.cell + 4, plant.hp / def.hp, HP_PLANT);
    }
  }

  private plantPalette(kind: PlantKind, base: number): Record<string, number> {
    const palette: Record<string, number> = {
      K: INK,
      B: base,
      L: VGA.white,
      D: shadeOf(base),
      S: VGA.green,
      G: LAWN_LIGHT,
      Y: SUN,
      O: SOIL,
      M: VGA.maroon,
      W: VGA.white,
    };
    if (kind === "bark") palette.L = MIX.brownLight;
    return palette;
  }

  private drawZombie(g: Phaser.GameObjects.Graphics, zombie: ZombieUnit, t: number): void {
    const def = ZOMBIES[zombie.kind];
    const cell = this.view.cell;
    const x = Math.round(this.view.left + zombie.x * cell);
    const laneCenter = Math.round(this.view.top + (zombie.lane + 0.5) * cell);
    let y = Math.round(this.view.top + (zombie.lane + 0.5) * cell + cell * 0.1);
    if (zombie.jump !== undefined && t - zombie.jump < 0.35) {
      y -= Math.round(Math.sin(((t - zombie.jump) / 0.35) * Math.PI) * cell * 0.4);
    }
    const wobble = Math.round(Math.sin(t * 6 + zombie.id) * 2);
    const scale = Math.max(1, Math.floor(cell / 18));
    const base = snapToPalette(def.color);
    const palette = this.zombiePalette(base);

    pixelEllipse(
      g,
      x,
      laneCenter + Math.round(cell * 0.3),
      Math.round(cell * 0.2),
      Math.max(1, Math.round(cell * 0.04)),
      LAWN_DEEP,
    );
    stampSprite(g, ZOMBIE_SPRITES[zombie.kind], palette, x + wobble, y, scale);

    if (zombie.slow > 0) {
      const halfW = Math.round((13 * scale) / 2);
      const halfH = Math.round((11 * scale) / 2);
      for (const [dx, dy] of [
        [-halfW, -halfH],
        [halfW - 2, -halfH],
        [-halfW, halfH - 2],
        [halfW - 2, halfH - 2],
      ] as const) {
        pixelRect(g, x + wobble + dx, y + dy, 2, 2, SLOW);
      }
    }
    if (zombie.hp < zombie.maxHp) {
      this.drawBar(g, x, y - Math.round((11 * scale) / 2) - 6, zombie.hp / zombie.maxHp, HP_ZOMBIE);
    }
  }

  private zombiePalette(base: number): Record<string, number> {
    return {
      K: INK,
      B: base,
      D: shadeOf(base),
      L: VGA.white,
      S: VGA.silver,
      W: VGA.white,
    };
  }

  private drawBar(g: Phaser.GameObjects.Graphics, x: number, y: number, fraction: number, color: number): void {
    const width = Math.max(18, Math.round(this.view.cell * 0.5));
    const bx = Math.round(x - width / 2);
    const by = Math.round(y);
    const filled = Math.max(0, Math.min(1, fraction));
    pixelRect(g, bx - 1, by - 1, width + 2, 6, INK);
    pixelRect(g, bx, by, width, 4, MIX.deepGray);
    pixelRect(g, bx, by, Math.round(width * filled), 4, color);
  }

  /** Stepped corner brackets around the placement cursor. */
  private bracket(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const arm = Math.max(4, Math.round(Math.min(w, h) * 0.22));
    const t = 2;
    pixelRect(g, x, y, arm, t, color);
    pixelRect(g, x, y, t, arm, color);
    pixelRect(g, x + w - arm, y, arm, t, color);
    pixelRect(g, x + w - t, y, t, arm, color);
    pixelRect(g, x, y + h - t, arm, t, color);
    pixelRect(g, x, y + h - arm, t, arm, color);
    pixelRect(g, x + w - arm, y + h - t, arm, t, color);
    pixelRect(g, x + w - t, y + h - arm, t, arm, color);
  }

  private drawCursors(g: Phaser.GameObjects.Graphics, labelStart: number): number {
    let label = labelStart;
    const state = this.session.state;
    const cell = this.view.cell;
    for (const controller of this.controllers) {
      const center = this.cellCenter(controller.lane, controller.col);
      const cx = Math.round(center.x);
      const cy = Math.round(center.y);
      if (controller.side === "plants") {
        const kinds = state.avail.plants;
        const kind = kinds.length
          ? kinds[((controller.selected % kinds.length) + kinds.length) % kinds.length]
          : undefined;
        const busy = state.plants.some(
          (plant) => plant.lane === controller.lane && plant.col === controller.col,
        );
        const color = busy ? BREACH : LAWN_LIGHT;
        const half = Math.floor(cell / 2);
        ditherFill(
          g,
          cx - half + 2,
          cy - half + 2,
          cell - 4,
          cell - 4,
          controller.lane % 2 === 0 ? LAWN : LAWN_DEEP,
          color,
          DITHER.check25,
          4,
        );
        if (kind) {
          this.drawPlant(
            g,
            { id: 0, kind, lane: controller.lane, col: controller.col, hp: 1e9, cd: 0 },
            0,
            true,
          );
        }
        this.bracket(g, cx - half + 2, cy - half + 2, cell - 4, cell - 4, color);
      } else {
        const laneY = this.view.top + controller.lane * cell;
        ditherFill(
          g,
          this.view.left,
          laneY,
          this.view.boardW,
          cell,
          controller.lane % 2 === 0 ? LAWN : LAWN_DEEP,
          SPAWN_LIGHT,
          DITHER.check25,
          4,
        );
        const arrowX = this.view.left + this.view.boardW - 10;
        const arrowY = Math.round(this.view.top + (controller.lane + 0.5) * cell);
        pixelRect(g, arrowX - 4, arrowY - 8, 8, 16, PAPER);
        pixelRect(g, arrowX - 10, arrowY - 6, 8, 12, PAPER);
        pixelRect(g, arrowX - 16, arrowY - 3, 8, 6, PAPER);
        label = this.cardLabel(label, arrowX - 26, arrowY - 20, "SEND", 12, hex(VGA.white), 1);
      }
    }
    return label;
  }

  private drawDeck(g: Phaser.GameObjects.Graphics, labelStart: number): number {
    let label = labelStart;
    this.cardRects = [];
    const state = this.session.state;
    const t = state.tick * DT;
    this.controllers.forEach((controller, row) => {
      const y = this.view.deckTop + row * 58;
      const isPlants = controller.side === "plants";
      const kindColor = isPlants ? LAWN_LIGHT : SPAWN_LIGHT;

      /* Header chip, then the resource in a sunken well. */
      pixelRect(g, 8, y + 5, 6, 6, kindColor);
      pixelRect(g, 8, y + 5, 3, 3, PAPER);
      label = this.cardLabel(label, 18, y + 2, isPlants ? "PLANTS" : "ZOMBIES", 12, hex(PAPER));
      wellRect(g, this.view.width - 58, y + 1, 50, 15, PAPER, { thickness: 1 });
      label = this.cardLabel(
        label,
        this.view.width - 12,
        y + 2,
        String(Math.floor(state.res[controller.side])),
        12,
        hex(INK),
        1,
      );

      const kinds = isPlants ? state.avail.plants : state.avail.zombies;
      const cardW = Math.max(52, Math.min(96, (this.view.width - 16) / Math.max(1, kinds.length) - 4));
      kinds.forEach((kind, index) => {
        const def = isPlants ? PLANTS[kind as PlantKind] : ZOMBIES[kind as ZombieKind];
        const x = 8 + index * (cardW + 4);
        const cardY = y + 16;
        const cardH = 38;
        const readyAt = state.ready[kind] ?? 0;
        const remaining = Math.max(0, readyAt - t);
        const cooldown = def.cooldown > 0 ? Math.min(1, remaining / def.cooldown) : 0;
        const affordable = state.res[controller.side] >= def.cost;
        const selected = controller.selected === index;
        const base = snapToPalette(def.color);

        /* Card face: raised chrome, pressed when selected. */
        bevelRect(g, x, cardY, cardW, cardH, {
          fill: selected ? MIX.silverLight : CHROME,
          raised: !selected,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
        if (selected) {
          pixelRect(g, x + 2, cardY + 2, cardW - 4, 1, TITLE);
          pixelRect(g, x + 2, cardY + cardH - 3, cardW - 4, 1, TITLE);
        }

        /* Icon well with the unit's pixel sprite. */
        const iconX = x + 3;
        const iconY = cardY + 3;
        wellRect(g, iconX, iconY, 14, 14, PAPER, { thickness: 1 });
        if (isPlants) {
          stampSprite(
            g,
            PLANT_SPRITES[kind as PlantKind],
            this.plantPalette(kind as PlantKind, base),
            iconX + 7,
            iconY + 7,
            1,
          );
        } else {
          stampSprite(g, ZOMBIE_SPRITES[kind as ZombieKind], this.zombiePalette(base), iconX + 7, iconY + 7, 1);
        }

        const name = fitLabel(def.name, cardW - 21);
        label = this.cardLabel(label, x + 19, cardY + 2, name, 12, hex(affordable ? INK : MIX.inkMuted));

        /* Cost row: sun coin for plants, brain for zombies. */
        if (isPlants) {
          pixelRect(g, x + 4, cardY + 21, 5, 5, SUN_DEEP);
          pixelRect(g, x + 5, cardY + 22, 3, 3, SUN);
        } else {
          pixelRect(g, x + 4, cardY + 21, 6, 5, MIX.deepPurple);
          pixelRect(g, x + 5, cardY + 22, 4, 3, SPAWN_LIGHT);
        }
        label = this.cardLabel(
          label,
          x + 12,
          cardY + 19,
          String(def.cost),
          12,
          hex(affordable ? INK : MIX.inkMuted),
        );

        /* Cooldown: sunken meter plus a dithered veil on the icon. */
        const trackX = x + cardW - 7;
        const trackY = cardY + 21;
        const trackH = 12;
        wellRect(g, trackX, trackY, 4, trackH, MIX.deepGray, { thickness: 1 });
        if (cooldown > 0) {
          const fillH = Math.max(1, Math.round((trackH - 2) * cooldown));
          pixelRect(g, trackX + 1, trackY + 1 + (trackH - 2 - fillH), 2, fillH, CHROME_DARK);
          ditherFill(g, iconX, iconY, 14, 14, PAPER, CHROME, DITHER.check50, 2);
        }
        this.cardRects.push({ row, index, x, y: cardY, w: cardW, h: cardH });
      });
    });
    return label;
  }

  private cardLabel(
    index: number,
    x: number,
    y: number,
    text: string,
    size: number,
    color: string,
    originX = 0,
  ): number {
    let node = this.labels[index];
    if (!node) {
      node = this.add.text(0, 0, "", pixelTextStyle(12, hex(VGA.white))).setDepth(20);
      this.labels[index] = node;
    }
    const snapped = size >= 24 ? 24 : size >= 16 ? 16 : size >= 14 ? 14 : 12;
    node
      .setPosition(Math.round(x), Math.round(y))
      .setOrigin(originX, 0)
      .setText(text)
      .setFontSize(snapped)
      .setColor(color)
      .setVisible(true);
    return index + 1;
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onPointer(pointer, true));
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.onPointer(pointer, false));
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => this.onKey(event));
  }

  private onPointer(pointer: Phaser.Input.Pointer, place: boolean): void {
    if (this.blocked()) return;
    const controller = this.controllers.find((entry) => entry.side === "plants") ?? this.controllers[0];
    if (!controller) return;
    const card = this.cardRects.find(
      (rect) =>
        pointer.x >= rect.x &&
        pointer.x <= rect.x + rect.w &&
        pointer.y >= rect.y &&
        pointer.y <= rect.y + rect.h,
    );
    if (card) {
      if (place) {
        const target = this.controllers[card.row] ?? controller;
        target.selected = card.index;
        this.render();
      }
      return;
    }
    const cell = this.cellAt(pointer.x, pointer.y);
    if (!cell) return;
    controller.lane = cell.lane;
    if (controller.side === "plants") controller.col = cell.col;
    if (place) this.doAct(controller);
    else this.render();
  }

  private onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key.toLowerCase();
    if (key === "h") {
      this.toggleHelp();
      event.preventDefault();
      return;
    }
    if (key === "c") {
      if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
      else this.openCheats();
      event.preventDefault();
      return;
    }
    if (key === "r") {
      if (!this.shell.isDialogOpen()) this.restartLevel();
      event.preventDefault();
      return;
    }
    if (this.blocked()) return;
    const wasd: Record<string, Direction> = { w: "up", s: "down", a: "left", d: "right" };
    const arrows: Record<string, Direction> = {
      arrowup: "up",
      arrowdown: "down",
      arrowleft: "left",
      arrowright: "right",
    };
    let used = false;
    this.controllers.forEach((controller, index) => {
      const kmap = controller.keys;
      const direction = (kmap !== "arrows" && wasd[key]) || (kmap !== "wasd" && arrows[key]) || null;
      if (direction) {
        this.moveCursor(controller, direction);
        used = true;
      } else if ((key === " " && kmap !== "arrows") || (key === "enter" && kmap !== "wasd")) {
        this.doAct(controller);
        used = true;
      } else if (kmap !== "arrows" && /^[1-9]$/.test(key) && Number(key) <= this.deckSize(controller)) {
        controller.selected = Number(key) - 1;
        used = true;
      } else if (kmap !== "arrows" && (key === "q" || key === "e")) {
        this.cycle(controller, key === "q" ? -1 : 1);
        used = true;
      } else if (index === 0 && key === "tab") {
        this.cycle(controller, event.shiftKey ? -1 : 1);
        used = true;
      }
    });
    if (used) {
      event.preventDefault();
      this.render();
    }
  }

  private handlePad(): void {
    const controls = ["up", "down", "left", "right", "act", "next", "prev"] as const;
    if (this.blocked()) {
      for (const control of controls) this.shell.consumePress(0, control);
      return;
    }
    const controller = this.controllers[0];
    if (!controller) return;
    if (this.shell.consumePress(0, "up")) this.moveCursor(controller, "up");
    if (this.shell.consumePress(0, "down")) this.moveCursor(controller, "down");
    if (this.shell.consumePress(0, "left")) this.moveCursor(controller, "left");
    if (this.shell.consumePress(0, "right")) this.moveCursor(controller, "right");
    if (this.shell.consumePress(0, "act")) this.doAct(controller);
    if (this.shell.consumePress(0, "next")) this.cycle(controller, 1);
    if (this.shell.consumePress(0, "prev")) this.cycle(controller, -1);
  }

  private moveCursor(controller: Controller, direction: Direction): void {
    const lanes = this.session.state.lanes;
    if (direction === "up") controller.lane = (controller.lane + lanes - 1) % lanes;
    else if (direction === "down") controller.lane = (controller.lane + 1) % lanes;
    else if (controller.side === "plants") {
      controller.col =
        direction === "left" ? Math.max(0, controller.col - 1) : Math.min(COLS - 1, controller.col + 1);
    } else {
      this.cycle(controller, direction === "left" ? -1 : 1);
    }
  }

  private doAct(controller: Controller): void {
    const kind = this.selectedKind(controller);
    if (!kind) return;
    const error: ActionError | null =
      controller.side === "plants"
        ? this.session.place(kind as PlantKind, controller.lane, controller.col)
        : this.session.spawn(kind as ZombieKind, controller.lane);
    if (error) {
      this.toast(this.errorText(error), 1.4);
      this.beep(140, 0.1, "square");
    } else {
      this.beep(controller.side === "plants" ? 520 : 200, 0.07);
    }
    this.updateHud();
    this.render();
  }

  private errorText(error: ActionError): string {
    switch (error) {
      case "noRes":
        return "Not enough resources";
      case "onCd":
        return "Still cooling down";
      case "occ":
        return "Tile occupied";
      case "locked":
        return "Locked";
      case "over":
        return "Match over";
      default:
        return "Invalid action";
    }
  }

  private deckSize(controller: Controller): number {
    const avail =
      controller.side === "plants" ? this.session.state.avail.plants : this.session.state.avail.zombies;
    return avail.length;
  }

  private selectedKind(controller: Controller): PlantKind | ZombieKind | undefined {
    const avail =
      controller.side === "plants" ? this.session.state.avail.plants : this.session.state.avail.zombies;
    if (!avail.length) return undefined;
    const index = ((controller.selected % avail.length) + avail.length) % avail.length;
    return avail[index];
  }

  private cycle(controller: Controller, delta: number): void {
    const size = this.deckSize(controller);
    if (size <= 0) return;
    controller.selected = (((controller.selected + delta) % size) + size) % size;
  }

  /* --------------------------------- helpers -------------------------------- */

  private blocked(): boolean {
    return (
      this.paused ||
      this.shell.isPaused() ||
      this.shell.isDialogOpen() ||
      this.shell.isPassDeviceOpen()
    );
  }

  private toast(text: string, seconds: number): void {
    this.toastText = text;
    this.toastUntil = performance.now() + seconds * 1000;
  }

  private beep(frequency: number, duration = 0.08, type: OscillatorType = "sine"): void {
    if (!this.session.soundOn) return;
    try {
      this.audio ??= createAudioContext();
      if (!this.audio) return;
      if (this.audio.state === "suspended") void this.audio.resume();
      const osc = this.audio.createOscillator();
      const gain = this.audio.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(this.audio.destination);
      osc.start();
      gain.gain.exponentialRampToValueAtTime(0.0001, this.audio.currentTime + duration);
      osc.stop(this.audio.currentTime + duration);
    } catch {
      /* audio unavailable or blocked */
    }
  }

  private cleanup(): void {
    this.scale.off("resize", this.layout, this);
    this.input.keyboard?.removeAllListeners();
    if (this.audio) {
      void this.audio.close().catch(() => undefined);
      this.audio = null;
    }
  }
}

/* ------------------------------ module helpers ----------------------------- */

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Defend 9 columns of garden. Zombies walk from the right edge to the left edge.",
      "If a zombie reaches the left edge you lose. Clear every scripted wave to win the level.",
      "Plant shooters behind walls, use Sunbloom for income and Berry Bomb for emergencies.",
    ]),
    section("Plants", [
      "Seedling - 100 sun. Shoots zombies in its lane.",
      "Sunbloom - 50 sun. Produces 25 sun every 7 seconds.",
      "Barkwall - 50 sun. 700 HP wall that soaks bites.",
      "Frostmint - 125 sun. Ice shots slow zombies to half speed.",
      "Berry Bomb - 150 sun. Explodes in a 3x3 area after a short fuse.",
    ]),
    section("Zombies", [
      "Walker - standard, 100 HP.",
      "Runner - fast but fragile.",
      "Buckethead - slow, very durable.",
      "Leaper - jumps over the first plant it meets.",
    ]),
    section("Controls - desktop", [
      "Mouse: click a card, then click a tile to plant (zombies: click a lane to send).",
      "WASD / arrows move the cursor, Space / Enter acts, 1-5 or Q/E pick a card.",
      "H help, C cheats, P pause, R restart.",
    ]),
    section("Controls - touch", [
      "Tap a card then a tile, or use the pad: D-pad moves, ACT plants/sends, NEXT/PREV switch cards.",
    ]),
    section("Modes", [
      "Campaign: 100 handcrafted levels, then endless 101+ from the verified generator.",
      "Random level: pick a seed; the same seed always builds the same winnable level.",
      "Versus bot and 2 players: plants and zombies fight a 3 minute duel.",
      "Progress is stored in gamespace.v2.plants-vs-zombies; the old save is intentionally reset.",
    ]),
  );
}
