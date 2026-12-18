/*
 * Phaser view for Tetris. All rules live in logic.ts/session.ts; this file
 * draws the boards, next queue, ghost, hint and countdown inside a retro OS
 * window, and turns keyboard, pointer and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import {
  type ActivePiece,
  type CellType,
  COLS,
  PIECES,
  ROWS,
  boundsOf,
  dropY,
  rotated,
} from "./logic";
import {
  type CheatAction,
  type CheatKey,
  type HintPlan,
  type PlayerState,
  type TetrisResult,
  TetrisSession,
} from "./session";

const C = cartridge("tetris");

/* Desktop teal, silver application chrome, black wells: the OS 9x frame. */
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = C.ink;
const PAPER = C.paper;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WELL = VGA.black;
const GRID = MIX.deepGray;
const GRID_MAJOR = MIX.inkMuted;
const HINT = C.reward;

/** VGA block faces: base colour plus a bevel highlight and shade. */
interface BlockSkin {
  base: number;
  light: number;
  dark: number;
}

const BLOCKS: Record<CellType, BlockSkin> = {
  I: { base: VGA.cyan, light: VGA.white, dark: VGA.blue },
  O: { base: VGA.yellow, light: VGA.white, dark: VGA.olive },
  T: { base: VGA.purple, light: VGA.magenta, dark: MIX.deepPurple },
  S: { base: VGA.lime, light: VGA.white, dark: VGA.green },
  Z: { base: VGA.red, light: VGA.yellow, dark: VGA.maroon },
  J: { base: VGA.blue, light: VGA.cyan, dark: VGA.navy },
  L: { base: MIX.brown, light: VGA.yellow, dark: MIX.deepMaroon },
  G: { base: VGA.gray, light: VGA.silver, dark: MIX.inkMuted },
};

const HUD_LABELS = ["SCORE", "LINES", "LEVEL"] as const;

const FRAME = 6;
const TITLE_H = 16;
const NEXT_H = 26;
const HUD_H = 34;
const STATUS_H = 20;
const GAP = 12;
const NEXT_GAP = 4;

interface BoardView {
  board: Phaser.GameObjects.Graphics;
  next: Phaser.GameObjects.Graphics;
  hud: Phaser.GameObjects.Graphics;
  title: Phaser.GameObjects.Text;
  dead: Phaser.GameObjects.Text;
  labels: Phaser.GameObjects.Text[];
  values: Phaser.GameObjects.Text[];
  left: number;
  top: number;
  cell: number;
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  nextY: number;
  nextWell: number;
  nextCount: number;
  hudY: number;
  hudCols: number;
}

export interface TetrisSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class TetrisScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: TetrisSceneHooks;
  private readonly session: TetrisSession;

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private readonly views: BoardView[] = [];
  private hintPlan: HintPlan | null = null;

  private status = { x: 0, y: 0, w: 0, maxChars: 20 };
  private toastY = 8;
  private padVisible = false;
  private lastCount = 0;

  private readonly padHeld = new Map<string, { held: number; repeat: number }>();
  private followColumn: number | null = null;
  private lastDropAt = -Infinity;

  constructor(shell: GameShell, hooks: TetrisSceneHooks) {
    super("tetris");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TetrisSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
      onToast: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);
    this.desk = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "tetris-desk", DESK, DESK_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
    this.staticG = this.add.graphics().setDepth(0);

    for (let slot = 0; slot < 2; slot += 1) {
      const next = this.add.graphics().setDepth(2);
      const board = this.add.graphics().setDepth(3);
      const hud = this.add.graphics().setDepth(4);
      const title = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
        .setOrigin(0, 0.5)
        .setDepth(5);
      const dead = this.add
        .text(0, 0, "TOP OUT", pixelTextStyle(12, hex(VGA.white), { bold: true }))
        .setOrigin(0.5)
        .setDepth(6)
        .setVisible(false);
      const labels = HUD_LABELS.map((label) =>
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(MIX.inkMuted), { bold: true }))
          .setDepth(5)
          .setVisible(false),
      );
      const values = HUD_LABELS.map(() =>
        this.add
          .text(0, 0, "", pixelTextStyle(16, hex(INK), { family: "display" }))
          .setDepth(5)
          .setVisible(false),
      );
      this.views.push({
        board,
        next,
        hud,
        title,
        dead,
        labels,
        values,
        left: 0,
        top: 0,
        cell: 24,
        winX: 0,
        winY: 0,
        winW: 0,
        winH: 0,
        nextY: 0,
        nextWell: 20,
        nextCount: 3,
        hudY: 0,
        hudCols: 3,
      });
    }

    this.captionText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK)))
      .setOrigin(0, 0.5)
      .setDepth(5);
    this.countText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(32, hex(VGA.white), { family: "display" }),
        backgroundColor: hex(TITLE),
        padding: { left: 12, right: 12, top: 2, bottom: 2 },
      })
      .setOrigin(0.5)
      .setDepth(7)
      .setVisible(false);
    this.toastBox = this.add.graphics().setDepth(8);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0.5)
      .setDepth(9)
      .setAlpha(0);

    this.layout();
    this.bindInput();
    this.input.mouse?.disableContextMenu();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTween?.stop();
      this.input.keyboard?.removeAllListeners();
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("gameout", this.handlePointerOut, this);
      this.input.off("wheel", this.handleWheel, this);
    });

    this.render();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pollPad(delta);
    this.session.update(delta);
    this.render();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.hintPlan = null;
    this.session.restart();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.hintPlan = null;
    this.session.newGame();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.hintPlan = null;
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    if (!this.session.canNavigate(this.session.levelIndex - 1)) return;
    this.shell.hideDialog("result");
    this.hintPlan = null;
    this.session.previous();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.hintPlan = null;
    this.session.cheatGoTo(index);
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  toggleMode(): void {
    this.shell.hideDialog("result");
    this.hintPlan = null;
    const mode = this.session.toggleMode();
    this.layout();
    this.render();
    this.updateHud();
    this.toast(mode === "duel" ? "VS Bot duel" : "Solo campaign");
  }

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  disableCheats(): void {
    this.session.disableCheats();
    this.updateHud();
  }

  cheatAction(action: CheatAction): void {
    if (this.session.cheatAction(action)) this.render();
    this.updateHud();
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const plan = this.session.hintPlan();
    if (!plan) {
      this.toast("No hint available");
      return;
    }
    this.hintPlan = plan;
    this.toast(`Hint: column ${plan.x + 1}, ${plan.rot} rotation${plan.rot === 1 ? "" : "s"}`);
    this.render();
  }

  private resetView(): void {
    this.layout();
    this.render();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("gameout", this.handlePointerOut, this);
    this.input.on("wheel", this.handleWheel, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    if (this.shell.isDialogOpen()) {
      if (event.code === "KeyH") this.toggleHelp();
      else if (event.code === "KeyC") this.toggleCheats();
      return;
    }
    const session = this.session;
    switch (event.code) {
      case "KeyA":
        session.perform({ type: "move", dx: -1 });
        event.preventDefault();
        break;
      case "KeyD":
        session.perform({ type: "move", dx: 1 });
        event.preventDefault();
        break;
      case "KeyS":
        session.perform({ type: "soft" });
        event.preventDefault();
        break;
      case "KeyW":
      case "KeyK":
        session.perform({ type: "rot", dir: 1 });
        event.preventDefault();
        break;
      case "KeyJ":
        session.perform({ type: "rot", dir: -1 });
        event.preventDefault();
        break;
      case "KeyL":
      case "Space":
        event.preventDefault();
        if (session.over) this.restartLevel();
        else session.perform({ type: "hard" });
        break;
      case "KeyR":
        this.restartLevel();
        event.preventDefault();
        break;
      case "KeyH":
        this.toggleHelp();
        break;
      case "KeyC":
        this.toggleCheats();
        break;
      case "KeyI":
        this.hint();
        break;
      case "KeyM":
        this.toggleMode();
        break;
      case "BracketLeft":
        this.previousLevel();
        break;
      case "BracketRight":
        this.nextLevel();
        break;
      default:
        break;
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const slot = this.slotAt(pointer.x, pointer.y);
    if (slot !== 0) return;
    if (pointer.rightButtonDown()) {
      this.session.perform({ type: "rot", dir: 1 }, slot);
      return;
    }
    // Touch has no hover: a tap slides the piece and the pad handles drops.
    if (pointer.wasTouch) {
      this.session.slideTo(slot, this.columnAt(slot, pointer.x));
      return;
    }
    // Left click hard drops at the column the piece already follows. The
    // short guard keeps a double click from dropping the next piece too.
    const now = this.time.now;
    if (now - this.lastDropAt < 150) return;
    this.lastDropAt = now;
    this.session.perform({ type: "hard" }, slot);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) {
      this.followColumn = null;
      return;
    }
    if (pointer.wasTouch) return;
    const slot = this.slotAt(pointer.x, pointer.y);
    if (slot !== 0) {
      this.followColumn = null;
      return;
    }
    const column = this.columnAt(slot, pointer.x);
    if (column === this.followColumn) return;
    this.followColumn = column;
    this.session.slideTo(slot, column);
  }

  private handlePointerOut(): void {
    this.followColumn = null;
  }

  private handleWheel(
    pointer: Phaser.Input.Pointer,
    _objects: unknown,
    _dx: number,
    dy: number,
  ): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const slot = this.slotAt(pointer.x, pointer.y);
    if (slot !== 0) return;
    this.session.perform({ type: "rot", dir: dy > 0 ? 1 : -1 }, slot);
  }

  private slotAt(x: number, y: number): number {
    const count = this.session.twoBoards ? 2 : 1;
    for (let slot = 0; slot < count; slot += 1) {
      const view = this.views[slot];
      if (!view) continue;
      const width = COLS * view.cell;
      const height = ROWS * view.cell;
      if (x >= view.left && x <= view.left + width && y >= view.top && y <= view.top + height) {
        return slot;
      }
    }
    return -1;
  }

  private columnAt(slot: number, x: number): number {
    const view = this.views[slot];
    if (!view) return 0;
    return Math.max(0, Math.min(COLS - 1, Math.floor((x - view.left) / view.cell)));
  }

  private pollPad(delta: number): void {
    if (this.shell.consumePress(0, "left")) this.padAction("left");
    if (this.shell.consumePress(0, "right")) this.padAction("right");
    if (this.shell.consumePress(0, "down")) this.padAction("down");
    if (this.shell.consumePress(0, "up")) this.padAction("rotate");
    if (this.shell.consumePress(0, "rotate")) this.padAction("rotate");
    if (this.shell.consumePress(0, "drop")) this.padAction("drop");
    if (this.shell.consumePress(0, "hint")) this.hint();

    for (const control of ["left", "right", "down"] as const) {
      if (!this.shell.isControlDown(0, control)) {
        this.padHeld.delete(control);
        continue;
      }
      const record = this.padHeld.get(control) ?? { held: 0, repeat: 0 };
      record.held += delta;
      if (record.held >= 170) {
        record.repeat += delta;
        if (record.repeat >= 70) {
          record.repeat = 0;
          this.padAction(control);
        }
      }
      this.padHeld.set(control, record);
    }
  }

  private padAction(control: string): void {
    if (control === "left") this.session.perform({ type: "move", dx: -1 });
    else if (control === "right") this.session.perform({ type: "move", dx: 1 });
    else if (control === "down") this.session.perform({ type: "soft" });
    else if (control === "rotate") this.session.perform({ type: "rot", dir: 1 });
    else if (control === "drop") this.session.perform({ type: "hard" });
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

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const boards = this.session.twoBoards ? 2 : 1;
    const margin = 6;

    this.padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(this.padVisible);
    // Only landscape overlays the pad on the canvas; portrait keeps a footer.
    const padReserve =
      this.padVisible && height < width ? Math.min(90, Math.round(height * 0.18)) : 0;

    const overhead = 3 + TITLE_H + FRAME + NEXT_H + 4 + 4 + HUD_H + FRAME + 3;
    const availableW = Math.max(
      70,
      width - margin * 2 - GAP * (boards - 1) - FRAME * 2 * boards,
    );
    const availableH = Math.max(
      80,
      height - margin * 2 - STATUS_H - 6 - padReserve - overhead,
    );
    const cell = Math.max(
      5,
      Math.min(32, Math.floor(Math.min(availableW / boards / COLS, availableH / ROWS))),
    );
    const wellW = COLS * cell;
    const wellH = ROWS * cell;
    const winW = wellW + FRAME * 2;
    const winH = wellH + overhead;
    const totalW = winW * boards + GAP * (boards - 1);
    const startX = Math.round((width - totalW) / 2);
    const top = Math.round(
      margin + Math.max(0, (height - margin * 2 - padReserve - STATUS_H - 6 - winH) / 2),
    );
    const wellOffset = 3 + TITLE_H + FRAME + NEXT_H + 4;
    const duel = this.session.twoBoards;

    this.desk?.setPosition(0, 0).setSize(width, height);

    for (let slot = 0; slot < this.views.length; slot += 1) {
      const view = this.views[slot];
      if (!view) continue;
      const visible = slot < boards;
      view.board.setVisible(visible);
      view.next.setVisible(visible);
      view.hud.setVisible(visible);
      view.title.setVisible(visible);
      view.dead.setVisible(false);
      if (!visible) {
        for (const text of view.labels) text.setVisible(false);
        for (const text of view.values) text.setVisible(false);
        continue;
      }
      view.winX = startX + slot * (winW + GAP);
      view.winY = top;
      view.winW = winW;
      view.winH = winH;
      view.left = view.winX + FRAME;
      view.top = view.winY + wellOffset;
      view.cell = cell;
      view.nextY = view.winY + 3 + TITLE_H + 4;
      view.nextWell = Math.max(12, Math.min(22, Math.floor((wellW - 8) / 3)));
      view.nextCount = 3;
      view.hudY = view.top + wellH + 4;
      view.hudCols = wellW >= 150 ? 3 : wellW >= 90 ? 2 : 1;
      view.title.setText(duel ? (slot === 0 ? "YOU" : "BOT") : "TETRIS");
      view.title.setVisible(winW >= 76);
      view.title.setPosition(view.winX + 16, view.winY + 3 + Math.floor(TITLE_H / 2));
    }

    const statusY = Math.min(top + winH + 6, height - padReserve - STATUS_H - margin);
    this.status = {
      x: startX,
      y: statusY,
      w: totalW,
      maxChars: Math.max(10, Math.floor((totalW - 16) / 7.5)),
    };
    this.captionText?.setPosition(startX + 6, statusY + Math.floor(STATUS_H / 2));
    this.countText?.setPosition(Math.round(width / 2), top + wellOffset + Math.floor(wellH / 2));
    this.toastY = top + wellOffset + 8;

    this.drawStatic();
    this.updateCaption();
  }

  private drawStatic(): void {
    const graphics = this.staticG;
    if (!graphics) return;
    graphics.clear();
    const boards = this.session.twoBoards ? 2 : 1;

    for (let slot = 0; slot < boards; slot += 1) {
      const view = this.views[slot];
      if (!view) continue;
      const wellW = COLS * view.cell;
      const wellH = ROWS * view.cell;

      hardShadow(graphics, view.winX + 2, view.winY + 2, view.winW, view.winH, 3);
      bevelRect(graphics, view.winX, view.winY, view.winW, view.winH, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      pixelRect(graphics, view.winX + 3, view.winY + 3, view.winW - 6, TITLE_H, TITLE);
      pixelRect(
        graphics,
        view.winX + 3,
        view.winY + 3 + TITLE_H - 1,
        view.winW - 6,
        1,
        TITLE_DEEP,
      );
      stampSprite(
        graphics,
        ["XXX", ".X."],
        { X: VGA.yellow },
        view.winX + 9,
        view.winY + 3 + TITLE_H / 2,
        2,
      );

      const row = this.nextRow(view);
      for (let index = 0; index < view.nextCount; index += 1) {
        wellRect(
          graphics,
          row.x + index * (row.size + NEXT_GAP),
          row.y,
          row.size,
          row.size,
          WELL,
          { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 },
        );
      }

      wellRect(graphics, view.left - 2, view.top - 2, wellW + 4, wellH + 4, WELL, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      if (view.cell >= 7) {
        for (let x = 1; x < COLS; x += 1) {
          graphics.fillStyle(x % 4 === 0 ? GRID_MAJOR : GRID, 1);
          graphics.fillRect(view.left + x * view.cell, view.top, 1, wellH);
        }
        for (let y = 1; y < ROWS; y += 1) {
          graphics.fillStyle(y % 4 === 0 ? GRID_MAJOR : GRID, 1);
          graphics.fillRect(view.left, view.top + y * view.cell, wellW, 1);
        }
      }
    }

    const status = this.status;
    if (status.w > 0) {
      bevelRect(graphics, status.x, status.y, status.w, STATUS_H, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
      wellRect(graphics, status.x + 3, status.y + 3, status.w - 6, STATUS_H - 6, PAPER, {
        thickness: 1,
      });
    }
  }

  private nextRow(view: BoardView): { x: number; y: number; size: number; gap: number } {
    const size = view.nextWell;
    const gap = NEXT_GAP;
    const total = view.nextCount * size + (view.nextCount - 1) * gap;
    return { x: view.winX + Math.round((view.winW - total) / 2), y: view.nextY, size, gap };
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    const session = this.session;
    if (this.hintPlan && session.players[0]?.piece?.id !== this.hintPlan.pieceId) this.hintPlan = null;
    this.updateCaption();

    this.countText?.setVisible(session.phase === "count");
    if (session.phase === "count") {
      const count = session.countdown;
      if (count !== this.lastCount) {
        this.lastCount = count;
        const text = this.countText;
        if (text) {
          text.setText(String(count)).setScale(1.25);
          this.tweens.add({
            targets: text,
            scale: 1,
            duration: 200,
            ease: (t: number) => Math.floor(t * 3) / 3,
          });
        }
      }
    } else {
      this.lastCount = 0;
    }

    const boards = session.twoBoards ? 2 : 1;
    for (let slot = 0; slot < boards; slot += 1) {
      this.drawBoard(slot);
      this.drawNext(slot);
      this.drawHud(slot);
    }
  }

  private updateCaption(): void {
    const session = this.session;
    const text =
      session.mode === "duel"
        ? `VS Bot \u00b7 race to ${session.target} lines`
        : `${levelLabel(session.levelIndex)} \u00b7 ${session.level.name}`;
    const max = this.status.maxChars;
    const shown = text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
    this.captionText?.setText(shown);
  }

  private drawBoard(slot: number): void {
    const view = this.views[slot];
    const player = this.session.players[slot];
    if (!view || !player) return;
    const graphics = view.board;
    const cell = view.cell;
    graphics.clear();

    const clearing = player.clearing ? new Set(player.clearing) : null;
    const flashOn = clearing ? Math.floor(player.clearMs / 55) % 2 === 0 : false;

    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const value = player.board[y]?.[x];
        if (!value) continue;
        this.drawBlock(
          graphics,
          view.left + x * cell,
          view.top + y * cell,
          cell,
          value.t,
          Boolean(clearing?.has(y)) && flashOn,
        );
      }
    }

    view.dead.setVisible(!player.alive);
    if (!player.alive) {
      view.dead.setText(COLS * cell >= 90 ? "TOP OUT" : "OVER");
      this.drawDeadBox(graphics, view);
    }

    const piece = player.piece;
    if (!piece) return;

    this.drawGhost(graphics, view, player, piece);

    const hint = this.hintPlan;
    if (hint && slot === 0) this.drawHint(graphics, view, player, piece, hint);

    for (let y = 0; y < piece.m.length; y += 1) {
      for (let x = 0; x < (piece.m[y]?.length ?? 0); x += 1) {
        if (!piece.m[y]?.[x]) continue;
        const py = piece.y + y;
        if (py < 0) continue;
        this.drawBlock(
          graphics,
          view.left + (piece.x + x) * cell,
          view.top + py * cell,
          cell,
          piece.t,
        );
      }
    }
  }

  /** One beveled VGA block; flash alternates to white while a row clears. */
  private drawBlock(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    type: CellType,
    flash = false,
  ): void {
    const skin = BLOCKS[type];
    const s = Math.max(1, Math.round(size));
    const px = Math.round(x);
    const py = Math.round(y);
    if (flash) {
      graphics.fillStyle(VGA.white, 1);
      graphics.fillRect(px, py, s, s);
      graphics.fillStyle(VGA.silver, 1);
      graphics.fillRect(px, py + s - 1, s, 1);
      graphics.fillRect(px + s - 1, py, 1, s);
      return;
    }
    graphics.fillStyle(skin.base, 1);
    graphics.fillRect(px, py, s, s);
    const t = s >= 14 ? 2 : 1;
    graphics.fillStyle(skin.light, 1);
    graphics.fillRect(px, py, s, t);
    graphics.fillRect(px, py, t, s);
    graphics.fillStyle(skin.dark, 1);
    graphics.fillRect(px, py + s - t, s, t);
    graphics.fillRect(px + s - t, py, t, s);
  }

  private drawGhost(
    graphics: Phaser.GameObjects.Graphics,
    view: BoardView,
    player: PlayerState,
    piece: ActivePiece,
  ): void {
    const ghostY = dropY(player.board, piece.m, piece.x, piece.y);
    if (ghostY <= piece.y) return;
    const cell = view.cell;
    const skin = BLOCKS[piece.t];
    const ditherCell = Math.max(1, Math.floor(cell / 6));
    for (let y = 0; y < piece.m.length; y += 1) {
      for (let x = 0; x < (piece.m[y]?.length ?? 0); x += 1) {
        if (!piece.m[y]?.[x]) continue;
        const gy = ghostY + y;
        if (gy < 0) continue;
        ditherFill(
          graphics,
          view.left + (piece.x + x) * cell + 1,
          view.top + gy * cell + 1,
          cell - 2,
          cell - 2,
          WELL,
          skin.base,
          DITHER.check25,
          ditherCell,
        );
      }
    }
  }

  private drawHint(
    graphics: Phaser.GameObjects.Graphics,
    view: BoardView,
    player: PlayerState,
    piece: ActivePiece,
    hint: HintPlan,
  ): void {
    const matrix = rotated(piece.m, hint.rot);
    const bounds = boundsOf(matrix);
    const cell = view.cell;
    const bandX = view.left + (hint.x + bounds.minX) * cell;
    const bandW = (bounds.maxX - bounds.minX + 1) * cell;
    graphics.fillStyle(HINT, 0.18);
    for (let x = bandX + 1; x < bandX + bandW; x += 4) {
      graphics.fillRect(x, view.top, 1, ROWS * cell);
    }

    const targetY = dropY(player.board, matrix, hint.x, piece.y);
    const tick = Math.max(1, Math.floor(cell / 5));
    const arm = Math.min(cell, tick * 3);
    for (let y = 0; y < matrix.length; y += 1) {
      for (let x = 0; x < (matrix[y]?.length ?? 0); x += 1) {
        if (!matrix[y]?.[x]) continue;
        const gy = targetY + y;
        if (gy < 0) continue;
        const px = view.left + (hint.x + x) * cell;
        const py = view.top + gy * cell;
        graphics.fillStyle(HINT, 0.9);
        graphics.fillRect(px, py, arm, tick);
        graphics.fillRect(px, py, tick, arm);
        graphics.fillRect(px + cell - arm, py + cell - tick, arm, tick);
        graphics.fillRect(px + cell - tick, py + cell - arm, tick, arm);
      }
    }
  }

  private drawDeadBox(graphics: Phaser.GameObjects.Graphics, view: BoardView): void {
    const wellW = COLS * view.cell;
    const wellH = ROWS * view.cell;
    const width = Math.min(wellW - 8, 108);
    const height = 20;
    const x = Math.round(view.left + (wellW - width) / 2);
    const y = Math.round(view.top + (wellH - height) / 2);
    bevelRect(graphics, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(graphics, x + 2, y + 2, width - 4, height - 4, TITLE);
    view.dead.setPosition(x + width / 2, y + height / 2);
  }

  private drawNext(slot: number): void {
    const view = this.views[slot];
    const player = this.session.players[slot];
    if (!view || !player) return;
    const graphics = view.next;
    graphics.clear();
    const row = this.nextRow(view);
    for (let index = 0; index < view.nextCount; index += 1) {
      const type = player.queue[index];
      if (!type) continue;
      const matrix = PIECES[type].matrix;
      const bounds = boundsOf(matrix);
      const w = bounds.maxX - bounds.minX + 1;
      const hgt = bounds.maxY - bounds.minY + 1;
      const block = Math.max(2, Math.min(4, Math.floor((row.size - 4) / Math.max(w, hgt))));
      const ox = row.x + index * (row.size + row.gap) + Math.round((row.size - w * block) / 2);
      const oy = row.y + Math.round((row.size - hgt * block) / 2);
      for (let y = 0; y < matrix.length; y += 1) {
        for (let x = 0; x < (matrix[y]?.length ?? 0); x += 1) {
          if (!matrix[y]?.[x]) continue;
          this.drawBlock(
            graphics,
            ox + (x - bounds.minX) * block,
            oy + (y - bounds.minY) * block,
            block,
            type,
          );
        }
      }
    }
  }

  private drawHud(slot: number): void {
    const view = this.views[slot];
    const player = this.session.players[slot];
    if (!view || !player) return;
    const graphics = view.hud;
    graphics.clear();
    const wellW = COLS * view.cell;
    const count = view.hudCols;
    const gap = 2;
    const cellW = Math.floor((wellW - gap * (count - 1)) / count);

    for (let index = 0; index < HUD_LABELS.length; index += 1) {
      const label = view.labels[index];
      const value = view.values[index];
      if (index >= count) {
        label?.setVisible(false);
        value?.setVisible(false);
        continue;
      }
      const x = view.left + index * (cellW + gap);
      wellRect(graphics, x, view.hudY, cellW, HUD_H, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
      const wide = cellW >= 44;
      if (label) {
        label.setVisible(wide);
        label.setPosition(x + 3, view.hudY + 2);
      }
      if (value) {
        value.setVisible(true);
        value.setText(this.hudValue(slot, index, cellW));
        value.setPosition(x + 3, view.hudY + (wide ? 13 : 9));
      }
      if (index === 1) this.drawLineMeter(graphics, x + 3, view.hudY + HUD_H - 7, cellW - 6, player);
    }
  }

  private hudValue(slot: number, index: number, cellW: number): string {
    const player = this.session.players[slot];
    if (!player) return "-";
    if (index === 0) {
      const score = player.score;
      const budget = Math.max(1, Math.floor((cellW - 4) / 8));
      if (String(score).length > budget) return `${Math.floor(score / 1000)}K`;
      return String(score);
    }
    if (index === 1) {
      return this.session.mode === "duel"
        ? `${player.lines}/${this.session.target}`
        : `${player.linesLevel}/${this.session.goal}`;
    }
    return String(this.session.levelIndex);
  }

  private drawLineMeter(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    player: PlayerState,
  ): void {
    if (width <= 0) return;
    const target = this.session.mode === "duel" ? this.session.target : this.session.goal;
    const done = this.session.mode === "duel" ? player.lines : player.linesLevel;
    const fraction = target > 0 ? Math.max(0, Math.min(1, done / target)) : 0;
    pixelRect(graphics, x, y, width, 4, MIX.silverLight);
    const segments = Math.max(1, Math.floor(width / 4));
    const filled = Math.min(segments, Math.round(fraction * segments));
    const color = fraction >= 1 ? VGA.green : VGA.navy;
    for (let segment = 0; segment < filled; segment += 1) {
      pixelRect(graphics, x + segment * 4, y, 3, 4, color);
    }
    const garbage = Math.min(segments - filled, player.pendingGarbage);
    for (let segment = 0; segment < garbage; segment += 1) {
      pixelRect(graphics, x + (segments - 1 - segment) * 4, y, 3, 4, VGA.red);
    }
  }

  private toast(message: string): void {
    const text = this.toastText;
    const box = this.toastBox;
    if (!text || !box) return;
    const width = Math.max(96, message.length * 8 + 24);
    const height = 22;
    const x = Math.round(this.scale.width / 2 - width / 2);
    const y = this.toastY;
    box.clear();
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    text.setText(message).setPosition(Math.round(this.scale.width / 2), y + height / 2).setAlpha(1);
    this.toastTween?.stop();
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1400,
      duration: 400,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => box.clear(),
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const player = session.players[0];
    this.shell.setChip("level", session.mode === "duel" ? "VS" : levelLabel(session.levelIndex));
    this.shell.setChip("score", String(player?.score ?? 0));
    this.shell.setChip(
      "lines",
      session.mode === "duel" ? `${player?.lines ?? 0}/${session.target}` : `${player?.linesLevel ?? 0}/${session.goal}`,
    );
    this.shell.setChip("goal", session.mode === "duel" ? `Race to ${session.target}` : `${session.goal} lines`);
    this.shell.setChip("mode", session.mode === "duel" ? "VS Bot" : "Solo");
    this.shell.setChip("best", String(session.bestScore));
  }

  private handleResult(result: TetrisResult): void {
    this.render();
    this.updateHud();
    const actions: DialogAction[] = [];
    const lines: string[] = [];
    let title: string;

    if (result.mode === "duel") {
      title = result.won ? "You win!" : "You lose";
      lines.push(result.reason);
      lines.push(`You: ${result.scores[0]} pts \u00b7 ${result.linesPair[0]} lines`);
      lines.push(`Bot: ${result.scores[1]} pts \u00b7 ${result.linesPair[1]} lines`);
      actions.push({ label: "Rematch", variant: "primary", onClick: () => this.restartLevel() });
      actions.push({
        label: "Solo campaign",
        onClick: () => {
          this.session.setMode("solo");
          this.resetView();
        },
      });
    } else if (result.levelComplete) {
      title = `Level ${result.level} complete!`;
      lines.push(`Score ${result.score} \u00b7 ${result.linesLevel} lines cleared.`);
      lines.push(
        result.campaignComplete
          ? "Campaign complete! Endless levels 101+ are next."
          : `Next: ${levelLabel(result.level + 1)}.`,
      );
      if (result.cheated) lines.push("Cheat run: progress and best score were not saved.");
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
    } else {
      title = "Game over";
      lines.push(result.reason);
      lines.push(`Score ${result.score} \u00b7 ${result.lines} lines \u00b7 level ${result.level}.`);
      if (result.cheated) lines.push("Cheat run: best score was not saved.");
      else lines.push(result.best ? "New best score!" : `Best ${this.session.bestScore}.`);
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
