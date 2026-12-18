/*
 * Phaser view for Bridge Construction Simulator. Rules, physics and campaign
 * state live in logic.ts/session.ts; this file draws the 960x540 board with the
 * shared pixel kit and turns pointer, keyboard and pad input into session
 * actions.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  cartridge,
  ditherFill,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CANVAS_HEIGHT, CANVAS_WIDTH, MAX_LEVEL, WATER_Y, type BridgeState } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BridgeSession, formatTime, levelLabel, type BridgeResult } from "./session";

const C = cartridge("bridge-construction-sim");

/* Board roles: sky, water and banks come from the cartridge. */
const SKY = C.field;
const SKY_LIGHT = C.text;
const WATER = C.fieldDeep;
const WATER_LIGHT = C.rival;
const BANK = C.surface;
const BANK_DEEP = C.surfaceDeep;
const BEAM = C.ink;
const NODE_FREE = C.paper;
const NODE_PINNED = C.prop;
const NODE_LOAD = C.danger;
const NODE_SELECTED = C.reward;
const NODE_EDGE = C.ink;

const INFO_COLOR = hex(C.ink);
const LOAD_COLOR = hex(C.danger);
const TOAST_COLOR = hex(C.text);
const TOAST_BG = hex(C.fieldDeep);

/** Fixed physics step: one frame of the legacy requestAnimationFrame loop. */
const STEP_MS = 1000 / 60;

export interface BridgeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface View {
  scale: number;
  ox: number;
  oy: number;
}

export class BridgeConstructionScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BridgeSceneHooks;
  private readonly session: BridgeSession;

  private board: Phaser.GameObjects.Graphics | null = null;
  private infoText: Phaser.GameObjects.Text | null = null;
  private loadText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  private readonly view: View = { scale: 1, ox: 0, oy: 0 };
  private accumulator = 0;

  constructor(shell: GameShell, hooks: BridgeSceneHooks) {
    super("bridge-construction-sim");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BridgeSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(hex(MIX.night));
    this.board = this.add.graphics();
    this.infoText = this.add.text(0, 0, "", pixelTextStyle(12, INFO_COLOR, { bold: true }));
    this.loadText = this.add
      .text(0, 0, "", pixelTextStyle(12, LOAD_COLOR, { bold: true }))
      .setOrigin(0.5, 1);
    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, TOAST_COLOR),
        backgroundColor: TOAST_BG,
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5, 1)
      .setDepth(20)
      .setVisible(false);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });

    this.render();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    this.session.tick();
    const test = this.shell.consumePress(0, "test");
    const reset = this.shell.consumePress(0, "reset");
    const clear = this.shell.consumePress(0, "clear");

    if (this.isFrozen()) {
      this.accumulator = 0;
      this.render();
      return;
    }

    if (test) this.testBridge();
    if (reset) this.restartLevel();
    if (clear) this.clearBeams();

    if (this.session.state.phase === "testing") {
      this.accumulator = Math.min(this.accumulator + delta, STEP_MS * 8);
      let steps = 0;
      while (this.accumulator >= STEP_MS && steps < 5 && this.session.state.phase === "testing") {
        this.session.step();
        this.accumulator -= STEP_MS;
        steps += 1;
      }
    } else {
      this.accumulator = 0;
    }

    this.render();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.afterLoad();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.afterLoad();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.afterLoad();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.afterLoad();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      max: MAX_LEVEL,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheatBudget(): void {
    this.shell.hideDialog("result");
    this.session.cheatBudget(500);
    this.toast("+$500 budget");
    this.render();
  }

  cheatAutoBuild(): void {
    this.shell.hideDialog("result");
    this.session.cheatAutoBuild();
    this.toast("Reference truss built");
    this.render();
    this.updateHud();
  }

  cheatSkip(): void {
    this.shell.hideDialog("result");
    this.session.cheatSkip();
    this.afterLoad();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private afterLoad(): void {
    this.accumulator = 0;
    this.render();
    this.updateHud();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private bindInput(): void {
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handlePointer(pointer));
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-T", () => this.testBridge());
    keyboard?.on("keydown-ENTER", () => this.testBridge());
    keyboard?.on("keydown-R", () => this.restartLevel());
    keyboard?.on("keydown-X", () => this.clearBeams());
    keyboard?.on("keydown-N", () => {
      if (this.session.state.phase === "won") this.nextLevel();
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  /* ---------------------------------- input ---------------------------------- */

  private handlePointer(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const world = this.toWorld(pointer.x, pointer.y);
    if (world.x < 0 || world.y < 0 || world.x > CANVAS_WIDTH || world.y > CANVAS_HEIGHT) return;
    const result = this.session.click(world.x, world.y);
    if (result.added) this.toast(`Beam built (-$${this.session.state.beamCost})`);
    this.render();
    this.updateHud();
  }

  private toWorld(screenX: number, screenY: number): { x: number; y: number } {
    return {
      x: (screenX - this.view.ox) / this.view.scale,
      y: (screenY - this.view.oy) / this.view.scale,
    };
  }

  private testBridge(): void {
    if (this.isFrozen()) return;
    if (!this.session.test()) return;
    this.accumulator = 0;
    this.toast("Testing the bridge...");
    this.render();
    this.updateHud();
  }

  private clearBeams(): void {
    if (this.shell.isPaused()) return;
    this.shell.hideDialog("result");
    this.session.clear();
    this.accumulator = 0;
    this.toast("All beams removed");
    this.render();
    this.updateHud();
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const scale = Math.min((width - 12) / CANVAS_WIDTH, (height - 12) / CANVAS_HEIGHT);
    this.view.scale = Math.max(0.1, scale);
    this.view.ox = (width - CANVAS_WIDTH * this.view.scale) / 2;
    this.view.oy = (height - CANVAS_HEIGHT * this.view.scale) / 2;
    this.toastText?.setPosition(width / 2, height - 8);
    this.render();
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    const graphics = this.board;
    if (!graphics) return;
    const state = this.session.state;
    const { scale, ox, oy } = this.view;
    const scaled = (value: number): number => value * scale;
    const boardW = scaled(CANVAS_WIDTH);
    const boardH = scaled(CANVAS_HEIGHT);

    graphics.clear();

    // Sky: cyan desktop with a sparse cloud dither, then water and shores.
    pixelRect(graphics, ox, oy, boardW, boardH, SKY);
    ditherFill(graphics, ox, oy, boardW, scaled(200), SKY, SKY_LIGHT, DITHER.check25, 4);
    pixelRect(graphics, ox, oy + scaled(WATER_Y), boardW, boardH - scaled(WATER_Y), WATER);
    for (let x = 6; x < boardW - 6; x += 24) {
      pixelRect(graphics, ox + x, oy + scaled(WATER_Y) + 6, 10, 2, WATER_LIGHT);
      pixelRect(graphics, ox + x + 6, oy + scaled(WATER_Y) + 14, 6, 2, WATER_LIGHT);
    }
    pixelRect(graphics, ox, oy + scaled(200), scaled(state.leftX), boardH - scaled(200), BANK);
    pixelRect(
      graphics,
      ox + scaled(state.rightX),
      oy + scaled(200),
      boardW - scaled(state.rightX),
      boardH - scaled(200),
      BANK,
    );
    ditherFill(graphics, ox, oy + scaled(200), scaled(state.leftX), scaled(24), BANK, BANK_DEEP, DITHER.check50, 4);
    ditherFill(
      graphics,
      ox + scaled(state.rightX),
      oy + scaled(200),
      boardW - scaled(state.rightX),
      scaled(24),
      BANK,
      BANK_DEEP,
      DITHER.check50,
      4,
    );

    // Beams: square Bresenham runs so the truss stays on the pixel grid.
    const beamSize = Math.max(2, Math.round(scaled(4)));
    for (const beam of state.beams) {
      const a = state.nodes[beam.n1];
      const b = state.nodes[beam.n2];
      if (!a || !b) continue;
      pixelLine(
        graphics,
        ox + scaled(a.x),
        oy + scaled(a.y),
        ox + scaled(b.x),
        oy + scaled(b.y),
        BEAM,
        beamSize,
      );
    }

    // Nodes: hard-shadowed pixel discs, selected nodes ringed in the reward colour.
    for (let index = 0; index < state.nodes.length; index += 1) {
      const node = state.nodes[index];
      if (!node) continue;
      const selected = state.selectedNode === index;
      const radius = Math.max(3, Math.round(scaled(selected ? 8 : 5)));
      const x = ox + scaled(node.x);
      const y = oy + scaled(node.y);
      pixelEllipse(graphics, x + 2, y + 2, radius, radius, MIX.deepGray);
      pixelEllipse(
        graphics,
        x,
        y,
        radius,
        radius,
        node.pinned ? NODE_PINNED : node.isLoad ? NODE_LOAD : NODE_FREE,
      );
      pixelEllipseOutline(
        graphics,
        x,
        y,
        radius,
        radius,
        selected ? NODE_SELECTED : NODE_EDGE,
        selected ? Math.max(2, Math.round(scaled(3))) : 1,
      );
    }

    // Info well: keeps the legacy readout readable over the dithered sky.
    const panelWidth = Math.min(boardW - 8, 470);
    wellRect(graphics, ox + 4, oy + 4, panelWidth, 22, C.paper, { light: C.text, dark: C.prop });

    // Load indicator.
    const load = state.nodes.find((node) => node.isLoad);
    this.loadText
      ?.setPosition(ox + scaled(load?.x ?? CANVAS_WIDTH / 2), oy + scaled((load?.y ?? 150) - 14))
      .setText(`LOAD ${state.maxLoad.toFixed(1)}x`);

    // Legacy info panel: budget, phase, beams, load.
    const phase =
      state.phase === "testing" ? `TESTING ${state.simFrame}/${state.target}` : state.phase.toUpperCase();
    this.infoText
      ?.setPosition(ox + 8, oy + 6)
      .setText(
        `BUDGET $${state.budget}   PHASE ${phase}   BEAMS ${state.beams.length}   LOAD ${state.maxLoad.toFixed(1)}x`,
      );
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state: BridgeState = session.state;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("target", `${state.target}f`);
    this.shell.setChip("score", `$${state.budget}`);
    this.shell.setChip("best", `$${session.best}`);
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("beams", String(state.beams.length));
  }

  private handleResult(result: BridgeResult): void {
    this.updateHud();
    this.time.delayedCall(450, () => {
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (result.won) {
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
      }
      const note = result.cheated ? " Cheat run - progress was not saved." : result.best ? " New best!" : "";
      this.shell.showDialog("result", {
        title: result.won ? "Bridge held!" : "Bridge collapsed!",
        body: result.won
          ? `Level ${result.level} · ${this.session.level.name} · $${result.budget} left ` +
            `(${result.beams} beams) in ${formatTime(result.timeSec)}.${note}`
          : `The load fell past the deck. Reinforce the frame or split the span into shorter beams, then try again.${note}`,
        actions,
      });
    });
  }

  private toast(message: string): void {
    if (!this.toastText) return;
    this.toastTimer?.remove(false);
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.toastTimer = this.time.delayedCall(1500, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }
}
