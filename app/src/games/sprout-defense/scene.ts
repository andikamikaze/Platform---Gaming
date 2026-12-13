/*
 * Sprout Defense - Phaser board view and input. All rules live in `logic.ts`,
 * campaign data in `levels.ts` and progress in `session.ts`. The shared
 * GameShell owns the HUD chips, the touch pad, pause and the help/cheats/menu/
 * result dialogs; this scene draws the 9-column garden, the plants, zombies,
 * projectiles, the card deck and the placement cursor, and translates pointer,
 * keyboard and pad input into game actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { createAudioContext } from "../../core/audio/unlock";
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
import { SproutDefenseSession, type SproutResult } from "./session";

const BACKGROUND = 0x0b1220;
const GRASS_A = 0x15251b;
const GRASS_B = 0x1a2c20;
const GRID_LINE = 0x2f4634;
const DANGER_STRIP = 0x16a34a;
const SPAWN_STRIP = 0x7c3aed;
const CARD_BG = 0x111827;
const CARD_LINE = 0x334155;
const TEXT_COLOR = "#e2e8f0";
const MUTED_COLOR = "#94a3b8";
const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
/** Bottom strip kept clear for the shared touch pad. */
const PAD_RESERVE = 140;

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

function colorOf(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16) || 0x94a3b8;
}

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds) % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export class SproutDefenseScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: SproutDefenseSession;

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
    super("sprout-defense");
    this.shell = shell;
    this.session = new SproutDefenseSession({
      // Never emit HUD updates from the session constructor: the scene is not
      // assigned until the field initializer above finishes.
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  /* ------------------------------- lifecycle ------------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardLayer = this.add.graphics();
    this.dynamicLayer = this.add.graphics();
    this.bannerNode = this.add
      .text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "13px",
        color: "#f8fafc",
        backgroundColor: "#0b1220cc",
        padding: { x: 10, y: 5 },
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
      title: "Sprout Defense",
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
      title: "How to play - Sprout Defense",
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
    const state = this.session.state;
    const button = (label: string, run: () => void): HTMLElement => {
      const node = h("button", { class: "shell-button", type: "button" }, label);
      node.addEventListener("click", run);
      return node;
    };
    const toggle = (label: string, on: boolean, run: () => void): HTMLElement =>
      button(`${label}: ${on ? "ON" : "OFF"}`, run);
    this.shell.showDialog("cheats", {
      title: "Cheats",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Using cheats marks the run: campaign progress and best level are not saved.",
        }),
        h(
          "div",
          { class: "shell-cheats" },
          button("+500 resources", () => this.cheatAndRefresh("sun")),
          toggle("No cooldown", state.cheat.nocd, () => this.cheatAndRefresh("nocd")),
          toggle("Freeze zombies", state.cheat.freeze, () => this.cheatAndRefresh("freeze")),
          toggle("Invincible plants", state.cheat.god, () => this.cheatAndRefresh("god")),
          button("Clear zombies", () => this.cheatAndRefresh("kill")),
          button("Instant win", () => this.cheatAndRefresh("win")),
          button(`Speed x${this.session.speed}`, () => this.cheatAndRefresh("speed")),
          button(`Sound: ${this.session.soundOn ? "ON" : "OFF"}`, () => {
            this.session.toggleSound();
            this.openCheats();
          }),
          button("Hint", () => {
            this.shell.hideDialog("cheats");
            this.showHint();
          }),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }

  private cheatAndRefresh(kind: Parameters<SproutDefenseSession["cheat"]>[0]): void {
    this.session.cheat(kind);
    this.updateHud();
    this.render();
    if (!this.session.over) this.openCheats();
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

  private showResult(result: SproutResult): void {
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
    const width = this.scale.width;
    const height = this.scale.height;
    const lanes = this.session.state.lanes;
    const usable = Math.max(240, height - PAD_RESERVE);
    const deckHeight = this.controllers.length > 1 ? 116 : 58;
    const boardArea = Math.max(120, usable - deckHeight - 16);
    const cell = Math.max(
      20,
      Math.min(84, (width - 24) / COLS, (boardArea - 12) / Math.max(1, lanes)),
    );
    const boardW = cell * COLS;
    const boardH = cell * lanes;
    this.view = {
      left: (width - boardW) / 2,
      top: Math.max(8, (boardArea - boardH) / 2),
      cell,
      boardW,
      boardH,
      deckTop: Math.max(8, (boardArea - boardH) / 2) + boardH + 10,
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
    const { left, top, cell, boardW, boardH } = this.view;
    const lanes = this.session.state.lanes;
    for (let lane = 0; lane < lanes; lane += 1) {
      for (let col = 0; col < COLS; col += 1) {
        g.fillStyle((lane + col) % 2 ? GRASS_A : GRASS_B, 1);
        g.fillRect(left + col * cell, top + lane * cell, cell, cell);
      }
    }
    g.lineStyle(1, GRID_LINE, 0.5);
    for (let col = 1; col < COLS; col += 1) {
      g.lineBetween(left + col * cell, top, left + col * cell, top + boardH);
    }
    for (let lane = 1; lane < lanes; lane += 1) {
      g.lineBetween(left, top + lane * cell, left + boardW, top + lane * cell);
    }
    g.fillStyle(DANGER_STRIP, 0.35);
    g.fillRect(left, top, 5, boardH);
    g.fillStyle(SPAWN_STRIP, 0.18);
    g.fillRect(left + boardW - 10, top, 10, boardH);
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
      const y = this.view.top + (shot.lane + 0.5) * this.view.cell - this.view.cell * 0.1;
      g.fillStyle(shot.slow ? 0x22d3ee : 0x22c55e, 1);
      g.fillCircle(this.view.left + shot.x * this.view.cell, y, Math.max(2, this.view.cell * 0.08));
    }
    for (const fx of state.fx) {
      const k = (t - fx.t) / 0.6;
      g.fillStyle(0xf97316, Math.max(0, 0.5 * (1 - k)));
      g.fillCircle(
        this.view.left + (fx.col + 0.5) * this.view.cell,
        this.view.top + (fx.lane + 0.5) * this.view.cell,
        this.view.cell * (0.5 + k * 1.3),
      );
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

  private drawPlant(g: Phaser.GameObjects.Graphics, plant: PlantUnit, t: number, alpha = 1): void {
    const def = PLANTS[plant.kind];
    const { x, y: baseY } = this.cellCenter(plant.lane, plant.col);
    const y = baseY + Math.sin(t * 3 + plant.id) * 1.5;
    const radius = this.view.cell * 0.3;
    g.fillStyle(colorOf(def.color), alpha);
    if (def.role === "shooter") {
      g.fillRect(x + 4, y - radius * 0.35, radius * 1.3, radius * 0.7);
      g.fillCircle(x - radius * 0.2, y, radius);
    } else if (def.role === "frost") {
      g.fillTriangle(x - radius, y, x, y - radius * 1.3, x + radius, y);
      g.fillTriangle(x - radius, y, x, y + radius * 1.3, x + radius, y);
    } else if (def.role === "producer") {
      const pulse = plant.pulse !== undefined && t - plant.pulse < 0.4 ? 1.2 : 1;
      for (let i = 0; i < 8; i += 1) {
        g.fillCircle(
          x + Math.cos(i * 0.785) * radius * 0.9 * pulse,
          y + Math.sin(i * 0.785) * radius * 0.9 * pulse,
          radius * 0.4,
        );
      }
      g.fillCircle(x, y, radius * 0.7 * pulse);
    } else if (def.role === "wall") {
      g.fillRoundedRect(x - radius, y - radius * 1.3, radius * 2, radius * 2.6, 8);
    } else {
      g.fillCircle(x, y + 4, radius);
      g.lineStyle(3, 0x78350f, alpha);
      g.lineBetween(x, y - radius * 0.7, x + 6, y - radius * 1.2);
    }

    if (plant.hp < def.hp) {
      this.drawBar(g, x, this.view.top + plant.lane * this.view.cell + 4, plant.hp / def.hp, 0x16a34a);
    }
  }

  private drawZombie(g: Phaser.GameObjects.Graphics, zombie: ZombieUnit, t: number): void {
    const def = ZOMBIES[zombie.kind];
    const cell = this.view.cell;
    const x = this.view.left + zombie.x * cell;
    let y = this.view.top + (zombie.lane + 0.5) * cell + cell * 0.1;
    if (zombie.jump !== undefined && t - zombie.jump < 0.35) {
      y -= Math.sin(((t - zombie.jump) / 0.35) * Math.PI) * cell * 0.4;
    }
    const bodyW = cell * (zombie.kind === "runner" ? 0.24 : zombie.kind === "tank" ? 0.36 : 0.3);
    const bodyH = cell * 0.5;
    const wobble = Math.sin(t * 6 + zombie.id) * 3;
    g.fillStyle(0x475569, 1);
    g.fillRect(x - bodyW * 0.3 + wobble, y + bodyH * 0.35, bodyW * 0.28, bodyH * 0.25);
    g.fillRect(x + bodyW * 0.05 - wobble, y + bodyH * 0.35, bodyW * 0.28, bodyH * 0.25);
    g.fillStyle(colorOf(def.color), 1);
    g.fillRoundedRect(x - bodyW / 2, y - bodyH / 2, bodyW, bodyH, 7);
    g.fillRect(x - bodyW / 2 - bodyW * 0.5, y - bodyH * 0.2, bodyW * 0.55, bodyH * 0.16);
    g.fillStyle(0xd9dec8, 1);
    g.fillCircle(x - 2, y - bodyH * 0.65, cell * 0.13);
    if (zombie.kind === "tank") {
      g.fillStyle(0xcbd5e1, 1);
      g.fillRoundedRect(x - cell * 0.16, y - bodyH * 1.05, cell * 0.3, cell * 0.14, 3);
    }
    if (zombie.slow > 0) {
      g.lineStyle(3, 0x22d3ee, 1);
      g.strokeRect(x - bodyW / 2 - 3, y - bodyH * 0.95, bodyW + 6, bodyH * 1.7);
    }
    if (zombie.hp < zombie.maxHp) {
      this.drawBar(g, x, y - bodyH * 1.15, zombie.hp / zombie.maxHp, 0x7c3aed);
    }
  }

  private drawBar(g: Phaser.GameObjects.Graphics, x: number, y: number, fraction: number, color: number): void {
    const width = Math.max(18, this.view.cell * 0.5);
    g.fillStyle(0x000000, 0.35);
    g.fillRect(x - width / 2, y, width, 4);
    g.fillStyle(color, 1);
    g.fillRect(x - width / 2, y, width * Math.max(0, Math.min(1, fraction)), 4);
  }

  private drawCursors(g: Phaser.GameObjects.Graphics, labelStart: number): number {
    let label = labelStart;
    const state = this.session.state;
    const cell = this.view.cell;
    for (const controller of this.controllers) {
      const center = this.cellCenter(controller.lane, controller.col);
      if (controller.side === "plants") {
        const kinds = state.avail.plants;
        const kind = kinds.length
          ? kinds[((controller.selected % kinds.length) + kinds.length) % kinds.length]
          : undefined;
        if (kind) {
          this.drawPlant(
            g,
            { id: 0, kind, lane: controller.lane, col: controller.col, hp: 1e9, cd: 0 },
            0,
            0.3,
          );
        }
        const busy = state.plants.some(
          (plant) => plant.lane === controller.lane && plant.col === controller.col,
        );
        g.lineStyle(3, busy ? 0xef4444 : 0x4ade80, 1);
        g.strokeRect(center.x - cell / 2 + 2, center.y - cell / 2 + 2, cell - 4, cell - 4);
      } else {
        g.fillStyle(SPAWN_STRIP, 0.12);
        g.fillRect(this.view.left, this.view.top + controller.lane * cell, this.view.boardW, cell);
        g.fillStyle(SPAWN_STRIP, 1);
        const arrowX = this.view.left + this.view.boardW - 6;
        const arrowY = this.view.top + (controller.lane + 0.5) * cell;
        g.fillTriangle(arrowX, arrowY, arrowX - 16, arrowY - 9, arrowX - 16, arrowY + 9);
        label = this.cardLabel(label, arrowX - 24, arrowY - 14, "SEND", 9, "#c4b5fd");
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
      label = this.cardLabel(
        label,
        8,
        y + 2,
        isPlants ? "PLANTS" : "ZOMBIES",
        10,
        isPlants ? "#4ade80" : "#c4b5fd",
      );
      label = this.cardLabel(
        label,
        this.view.width - 8,
        y + 1,
        String(Math.floor(state.res[controller.side])),
        12,
        "#f8fafc",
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
        g.fillStyle(CARD_BG, 0.95);
        g.fillRoundedRect(x, cardY, cardW, cardH, 8);
        g.lineStyle(selected ? 2 : 1, selected ? 0x4ade80 : CARD_LINE, 1);
        g.strokeRoundedRect(x, cardY, cardW, cardH, 8);
        g.fillStyle(colorOf(def.color), affordable ? 1 : 0.4);
        g.fillRoundedRect(x + 5, cardY + 6, 10, 10, 3);
        if (cooldown > 0) {
          g.fillStyle(0x000000, 0.45);
          g.fillRect(x, cardY + cardH - cardH * cooldown, cardW, cardH * cooldown);
        }
        label = this.cardLabel(label, x + 18, cardY + 4, def.name, 9, affordable ? TEXT_COLOR : MUTED_COLOR);
        label = this.cardLabel(label, x + 5, cardY + 20, String(def.cost), 9, "#fde047");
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
      node = this.add
        .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_COLOR })
        .setDepth(20);
      this.labels[index] = node;
    }
    node
      .setPosition(x, y)
      .setOrigin(originX, 0)
      .setText(text)
      .setFontSize(size)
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
      "Progress is stored in gamespace.v2.sprout-defense; the old save is intentionally reset.",
    ]),
  );
}
