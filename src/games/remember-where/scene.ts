import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { PREDEFINED_LEVELS, SHAPES, shapeColor, type ShapeId } from "./logic";
import {
  RememberSession,
  type CheatKey,
  type GameEvent,
  type GameMode,
  type GameOverResult,
} from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const LINE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const TEXT = tokenValue("color-text", "dark");
const MUTED = tokenValue("color-text-muted", "dark");

const SHAPE_COLORS = new Map<ShapeId, number>(
  SHAPES.map((shape) => [shape, Phaser.Display.Color.HexStringToColor(shapeColor(shape)).color]),
);

interface CellNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  shape: Phaser.GameObjects.Graphics;
  hitArea: Phaser.Geom.Rectangle;
}

interface TrayNode {
  id: ShapeId;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  shape: Phaser.GameObjects.Graphics;
  hitArea: Phaser.Geom.Rectangle;
}

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
}

export interface RememberSceneActions {
  openHelp(): void;
  openCheats(): void;
  openMenu(): void;
}

function shapeNumber(shape: ShapeId): number {
  return SHAPE_COLORS.get(shape) ?? 0xffffff;
}

function drawShape(
  graphics: Phaser.GameObjects.Graphics,
  shape: ShapeId,
  radius: number,
  color: number,
  alpha = 1,
): void {
  graphics.clear();
  graphics.setAlpha(alpha);
  graphics.fillStyle(color, 1);
  graphics.lineStyle(Math.max(2, radius * 0.4), color, 1);
  switch (shape) {
    case "circle":
      graphics.fillCircle(0, 0, radius * 0.64);
      break;
    case "square":
      graphics.fillRoundedRect(-radius * 0.56, -radius * 0.56, radius * 1.12, radius * 1.12, radius * 0.16);
      break;
    case "triangle":
      graphics.fillTriangle(0, -radius * 0.65, radius * 0.62, radius * 0.55, -radius * 0.62, radius * 0.55);
      break;
    case "diamond":
      graphics.fillPoints(
        [
          new Phaser.Math.Vector2(0, -radius * 0.7),
          new Phaser.Math.Vector2(radius * 0.62, 0),
          new Phaser.Math.Vector2(0, radius * 0.7),
          new Phaser.Math.Vector2(-radius * 0.62, 0),
        ],
        true,
      );
      break;
    case "hexagon": {
      const points = Array.from({ length: 6 }, (_, index) => {
        const angle = (Math.PI / 3) * index - Math.PI / 2;
        return new Phaser.Math.Vector2(Math.cos(angle) * radius * 0.66, Math.sin(angle) * radius * 0.66);
      });
      graphics.fillPoints(points, true);
      break;
    }
    case "ring":
      graphics.strokeCircle(0, 0, radius * 0.52);
      break;
  }
}

/** Phaser view for remember-where; rules and campaign state live in logic/session. */
export class RememberWhereScene extends Phaser.Scene {
  readonly session: RememberSession;
  private readonly shell: GameShell;
  private readonly actions: RememberSceneActions;
  private readonly cells: CellNode[] = [];
  private readonly trayNodes = new Map<ShapeId, TrayNode>();
  private boardOrigin: BoardOrigin = { left: 0, top: 0, cell: 64 };
  private boardSize = 0;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private boardBg: Phaser.GameObjects.Rectangle | null = null;
  private trayLayer: Phaser.GameObjects.Container | null = null;
  private timerBg: Phaser.GameObjects.Rectangle | null = null;
  private timerFill: Phaser.GameObjects.Rectangle | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private selected: ShapeId | null = null;
  private cursor = 0;
  private padsVisible = false;
  private ready = false;
  private boardKey = "";

  private readonly handleVisibility = (): void => {
    if (document.hidden) this.session.setSuspended(true);
    else this.session.setSuspended(this.shell.isPaused() || this.shell.isDialogOpen());
  };

  constructor(shell: GameShell, actions: RememberSceneActions) {
    super("remember-where");
    this.shell = shell;
    this.actions = actions;
    this.session = new RememberSession({
      onChange: () => this.handleChange(),
      onEvent: (event) => this.handleEvent(event),
      onToast: (message) => this.toast(message),
      onRoundStart: () => this.handleChange(),
      onGameOver: (result) => this.showGameOver(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardBg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, LINE);
    this.boardLayer = this.add.container(0, 0);
    this.trayLayer = this.add.container(0, 0);
    this.timerBg = this.add.rectangle(0, 0, 10, 8, LINE).setOrigin(0, 0.5);
    this.timerFill = this.add.rectangle(0, 0, 10, 8, ACCENT).setOrigin(0, 0.5);
    this.hintText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "12px", color: MUTED, align: "center" })
      .setOrigin(0.5);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: TEXT,
        backgroundColor: "#111a2e",
        padding: { x: 10, y: 6 },
        align: "center",
        wordWrap: { width: 320 },
      })
      .setOrigin(0.5)
      .setAlpha(0);

    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.shell.setPadsVisible(this.padsVisible);
    this.ready = true;
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    document.addEventListener("visibilitychange", this.handleVisibility);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      document.removeEventListener("visibilitychange", this.handleVisibility);
      this.input.keyboard?.removeAllListeners();
    });
    this.handleChange();
  }

  update(): void {
    this.session.setSuspended(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();
    this.readPad();
    this.drawTimer();
  }

  /* ---------- public controls used by index.ts ---------- */

  startRun(mode: GameMode): void {
    this.shell.hideDialog("result");
    this.selected = null;
    this.session.startRun(mode);
  }

  restartRun(): void {
    this.shell.hideDialog("result");
    this.selected = null;
    this.session.restart();
  }

  setPaused(paused: boolean): void {
    this.session.setSuspended(paused);
  }

  toggleCheat(key: CheatKey): boolean {
    const enabled = this.session.setCheat(key);
    this.render();
    return enabled;
  }

  addLife(): void {
    this.session.addLife();
  }

  solveRound(): boolean {
    return this.session.solveRound();
  }

  skipRound(): boolean {
    return this.session.skipRound();
  }

  hint(): void {
    const result = this.session.hint(this.selected ?? undefined);
    if (!result) {
      this.toast("Hints are available while placing shapes");
      return;
    }
    const grid = this.session.grid;
    const row = Math.floor(result.cell / grid) + 1;
    const col = (result.cell % grid) + 1;
    this.toast(`${result.shape} belongs at row ${row}, column ${col}`);
    const node = this.cells[result.cell];
    if (node) {
      this.tweens.add({
        targets: node.bg,
        alpha: 0.3,
        duration: 160,
        yoyo: true,
        repeat: 3,
        onComplete: () => node.bg.setAlpha(1),
      });
    }
  }

  /* ---------- shell / session wiring ---------- */

  private handleChange(): void {
    if (!this.ready) return;
    this.syncBoard();
    this.render();
    this.updateHud();
  }

  private syncBoard(): void {
    const round = this.session.round;
    const grid = round?.grid ?? 4;
    const key = `${round?.levelNum ?? 0}:${grid}`;
    if (key !== this.boardKey) {
      this.boardKey = key;
      this.buildCells(grid);
    }
    this.syncTray();
  }

  private buildCells(grid: number): void {
    for (const node of this.cells) node.container.destroy(true);
    this.cells.length = 0;
    const layer = this.boardLayer;
    if (!layer) return;
    for (let index = 0; index < grid * grid; index += 1) {
      const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, LINE);
      const hitArea = new Phaser.Geom.Rectangle(0, 0, 10, 10);
      bg.setInteractive(hitArea, Phaser.Geom.Rectangle.Contains).on("pointerdown", () => this.handleCell(index));
      const shape = this.add.graphics();
      const container = this.add.container(0, 0, [bg, shape]);
      layer.add(container);
      this.cells.push({ container, bg, shape, hitArea });
    }
    this.cursor = Math.floor((grid * grid) / 2);
  }

  /* Reconciles tray nodes by id: existing nodes survive selection changes and
     the pointer event that started a drag, only resolved shapes are removed. */
  private syncTray(): void {
    const layer = this.trayLayer;
    if (!layer) return;
    const ids = this.session.tray;
    if (this.selected && !ids.includes(this.selected)) this.selected = null;

    for (const [id, node] of [...this.trayNodes]) {
      if (ids.includes(id)) continue;
      node.container.destroy(true);
      this.trayNodes.delete(id);
    }

    for (const id of ids) {
      if (this.trayNodes.has(id)) continue;
      const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, LINE);
      const shape = this.add.graphics();
      const container = this.add.container(0, 0, [bg, shape]);
      const hitArea = new Phaser.Geom.Rectangle(-22, -22, 44, 44);
      container.setInteractive(hitArea, Phaser.Geom.Rectangle.Contains);
      container.on("pointerdown", () => this.selectTray(id));
      this.input.setDraggable(container);
      container.on("dragstart", () => {
        layer.bringToTop(container);
        container.setScale(1.12);
      });
      container.on("drag", (pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
        container.setPosition(dragX, dragY);
        this.pointCursor(pointer);
      });
      container.on("dragend", (pointer: Phaser.Input.Pointer) => {
        container.setScale(1);
        this.selected = id;
        const cell = this.cellAt(pointer);
        if (cell === null) {
          this.layout();
          return;
        }
        this.cursor = cell;
        /* Deferred so Phaser finishes its drag bookkeeping before nodes change. */
        this.time.delayedCall(0, () => {
          this.tryPlace(cell);
          this.layout();
        });
      });
      layer.add(container);
      this.trayNodes.set(id, { id, container, bg, shape, hitArea });
    }
  }

  private layout(): void {
    if (!this.ready) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const grid = this.session.round?.grid ?? 4;
    const padReserve = this.padsVisible ? 118 : 12;
    const topReserve = 34;
    const trayReserve = 84;
    const available = Math.max(140, height - topReserve - trayReserve - padReserve - 12);
    const board = Math.max(120, Math.min(width - 24, available, 560));
    this.boardSize = board;
    const left = (width - board) / 2;
    const top = topReserve + Math.max(0, (available - board) / 2);
    this.boardOrigin = { left, top, cell: board / grid };
    this.boardBg?.setPosition(width / 2, top + board / 2).setSize(board, board);

    const cell = board / grid;
    this.cells.forEach((node, index) => {
      const center = this.cellCenter(index);
      node.container.setPosition(center.x, center.y);
      const inset = Math.max(3, cell * 0.07);
      node.bg.setSize(cell - inset, cell - inset);
      node.hitArea.setTo(0, 0, cell - inset, cell - inset);
    });

    const timerWidth = Math.min(board, 320);
    this.timerBg?.setPosition(width / 2 - timerWidth / 2, top - 17).setSize(timerWidth, 8);
    this.timerFill?.setPosition(width / 2 - timerWidth / 2, top - 17).setSize(timerWidth, 8);
    this.layoutTray();
    this.hintText?.setPosition(width / 2, top + board + 34);
    this.toastText?.setPosition(width / 2, height - padReserve - 22);
  }

  private layoutTray(): void {
    const ids = this.session.tray;
    const count = ids.length;
    if (count === 0) return;
    const width = this.scale.width;
    const gap = 8;
    const size = Math.max(36, Math.min(52, (width - 40 - (count - 1) * gap) / count));
    const total = count * size + (count - 1) * gap;
    const startX = width / 2 - total / 2 + size / 2;
    const y = this.boardOrigin.top + this.boardSize + 36 + size / 2;
    ids.forEach((id, position) => {
      const node = this.trayNodes.get(id);
      if (!node) return;
      node.container.setPosition(startX + position * (size + gap), y);
      node.bg.setSize(size, size);
      node.hitArea.setTo(-size / 2, -size / 2, size, size);
    });
  }

  private cellCenter(index: number): { x: number; y: number } {
    const { left, top, cell } = this.boardOrigin;
    const grid = this.session.round?.grid ?? 4;
    return {
      x: left + ((index % grid) + 0.5) * cell,
      y: top + (Math.floor(index / grid) + 0.5) * cell,
    };
  }

  /* ---------- rendering ---------- */

  private render(): void {
    if (!this.ready) return;
    const round = this.session.round;
    const phase = this.session.phase;
    const canAct = this.canAct();

    for (let index = 0; index < this.cells.length; index += 1) {
      const node = this.cells[index];
      if (!node) continue;
      const target = round?.objects.find((object) => object.cell === index) ?? null;
      const placed = this.session.placed[index];
      let shape: ShapeId | null = null;
      let alpha = 1;
      if (placed) {
        shape = placed.id;
      } else if (phase === "memorize" && target) {
        shape = target.shape;
      } else if (phase === "over" && target) {
        shape = target.shape;
        alpha = 0.45;
      } else if (phase === "pick" && this.session.cheats.xray && target) {
        shape = target.shape;
        alpha = 0.32;
      }

      const isCursor = phase === "pick" && index === this.cursor;
      const stroke = isCursor
        ? ACCENT
        : placed
          ? placed.seat === 1 && this.session.mode !== "solo"
            ? DANGER
            : SUCCESS
          : LINE;
      node.bg.setFillStyle(SURFACE);
      node.bg.setStrokeStyle(isCursor ? 3 : placed ? 2 : 1, stroke);
      if (shape) {
        drawShape(node.shape, shape, this.boardOrigin.cell * 0.28, shapeNumber(shape), alpha);
      } else {
        node.shape.clear();
      }
    }

    this.trayLayer?.setVisible(phase === "pick" || phase === "clear");
    for (const [id, node] of this.trayNodes) {
      const selected = this.selected === id;
      node.bg.setStrokeStyle(selected ? 3 : 1, selected ? ACCENT : LINE);
      node.container.setAlpha(canAct ? 1 : 0.5);
      drawShape(node.shape, id, 16, shapeNumber(id));
    }

    this.hintText?.setText(this.hintLabel());
  }

  private hintLabel(): string {
    switch (this.session.phase) {
      case "lobby":
        return "Choose a mode from the menu to start";
      case "memorize":
        return "Memorize the shapes!";
      case "clear":
        return "Next level coming up\u2026";
      case "over":
        return "Out of lives";
      default:
        return "";
    }
  }

  private drawTimer(): void {
    const memorize = this.session.phase === "memorize";
    this.timerBg?.setVisible(memorize);
    this.timerFill?.setVisible(memorize);
    if (!memorize || this.session.memMs <= 0) return;
    const ratio = Math.max(0, Math.min(1, this.session.remainingMemMs() / this.session.memMs));
    if (this.timerFill) this.timerFill.scaleX = ratio;
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelCap);
    this.shell.setChip("status", this.statusLabel());
    this.shell.setChip("found", `${session.found}/${session.k}`);
    this.shell.setChip("lives", session.lives > 0 ? "\u2665".repeat(session.lives) : "0");
    this.shell.setChip(
      "score",
      session.mode === "solo"
        ? String(session.scores[0])
        : `You ${session.scores[0]} \u00b7 Bot ${session.scores[1]}`,
    );
    this.shell.setChip("best", String(session.best));
  }

  private statusLabel(): string {
    switch (this.session.phase) {
      case "memorize":
        return "Memorize";
      case "pick":
        if (this.session.mode === "bot") return this.session.turn === 0 ? "Your turn" : "Bot's turn";
        return "Place shapes";
      case "clear":
        return "Round clear";
      case "over":
        return "Game over";
      default:
        return "Ready";
    }
  }

  /* ---------- events ---------- */

  private handleEvent(event: GameEvent): void {
    if (!this.ready) return;
    if (event.kind === "ok") {
      const node = this.cells[event.cell];
      if (!node) return;
      node.bg.setScale(1);
      this.tweens.add({ targets: node.bg, scaleX: 1.08, scaleY: 1.08, duration: 130, yoyo: true });
    } else if (event.kind === "bad") {
      const node = this.cells[event.cell];
      if (!node) return;
      const baseX = node.container.x;
      this.tweens.add({
        targets: node.container,
        x: baseX + 6,
        duration: 55,
        yoyo: true,
        repeat: 3,
        onComplete: () => node.container.setX(baseX),
      });
      this.time.delayedCall(0, () => {
        node.bg.setFillStyle(DANGER, 0.3);
        this.time.delayedCall(420, () => this.render());
      });
    } else {
      this.boardBg?.setStrokeStyle(3, SUCCESS);
      this.time.delayedCall(320, () => this.boardBg?.setStrokeStyle(1, LINE));
    }
  }

  private showGameOver(result: GameOverResult): void {
    const endless = result.level > PREDEFINED_LEVELS ? `${result.level} (endless)` : `${result.level}/${PREDEFINED_LEVELS}`;
    const lines = [`Level reached: ${endless}`, `Score: ${result.score}`, `Best score: ${this.session.best}`];
    if (this.session.mode === "bot") {
      lines.push(`You ${this.session.scores[0]} \u00b7 Bot ${this.session.scores[1]}`);
    }
    if (this.session.cheated) lines.push("Cheats used \u2014 progress not saved.");
    this.shell.showDialog("result", {
      title: "Out of lives",
      body: lines.join(" \u00b7 "),
      actions: [
        { label: "Play again", variant: "primary", onClick: () => this.startRun(this.session.mode) },
        {
          label: "Change mode",
          onClick: () => {
            this.session.resetToLobby();
            this.actions.openMenu();
          },
        },
      ],
    });
  }

  private toast(message: string): void {
    if (!this.ready) return;
    const text = this.toastText;
    if (!text) return;
    this.toastTween?.stop();
    text.setText(message).setAlpha(1);
    this.toastTween = this.tweens.add({ targets: text, alpha: 0, delay: 1500, duration: 400 });
  }

  /* ---------- input ---------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, button, [contenteditable]")) return;
    if (this.shell.isPaused()) return;
    const key = event.key;
    if (key === "h" || key === "H") {
      event.preventDefault();
      this.actions.openHelp();
      return;
    }
    if (key === "c" || key === "C") {
      event.preventDefault();
      this.actions.openCheats();
      return;
    }
    if (this.shell.isDialogOpen()) return;
    if (key === "v" || key === "V") {
      event.preventDefault();
      this.togglePads();
      return;
    }
    if (key === "r" || key === "R") {
      event.preventDefault();
      this.restartRun();
      return;
    }

    if (this.session.phase === "lobby") {
      if (key === "Enter" || key === " ") {
        event.preventDefault();
        this.startRun("solo");
      }
      return;
    }
    if (this.session.phase !== "pick") return;

    const directions: Record<string, "up" | "down" | "left" | "right"> = {
      ArrowUp: "up",
      w: "up",
      W: "up",
      ArrowDown: "down",
      s: "down",
      S: "down",
      ArrowLeft: "left",
      a: "left",
      A: "left",
      ArrowRight: "right",
      d: "right",
      D: "right",
    };
    const direction = directions[key];
    if (direction) {
      event.preventDefault();
      this.moveCursor(direction);
      return;
    }
    if (key >= "1" && key <= "9") {
      event.preventDefault();
      const id = this.session.tray[Number(key) - 1];
      if (id && this.canAct()) {
        this.selected = id;
        this.render();
      }
      return;
    }
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      this.tryPlace(this.cursor);
    }
  }

  private readPad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    for (const direction of ["up", "down", "left", "right"] as const) {
      if (this.shell.consumePress(0, direction)) this.moveCursor(direction);
    }
    if (this.shell.consumePress(0, "cycle")) this.cycleSelection();
    if (this.shell.consumePress(0, "drop")) this.tryPlace(this.cursor);
    if (this.shell.consumePress(0, "cancel")) {
      this.selected = null;
      this.render();
    }
  }

  private moveCursor(direction: "up" | "down" | "left" | "right"): void {
    if (this.session.phase !== "pick") return;
    const grid = this.session.grid;
    const total = grid * grid;
    const row = Math.floor(this.cursor / grid);
    const col = this.cursor % grid;
    if (direction === "up") this.cursor = Math.max(0, this.cursor - grid);
    else if (direction === "down") this.cursor = Math.min(total - 1, this.cursor + grid);
    else if (direction === "left") this.cursor = row * grid + Math.max(0, col - 1);
    else this.cursor = row * grid + Math.min(grid - 1, col + 1);
    this.render();
  }

  private cycleSelection(): void {
    const tray = this.session.tray;
    if (!this.canAct() || tray.length === 0) return;
    const index = this.selected ? tray.indexOf(this.selected) : -1;
    this.selected = tray[(index + 1) % tray.length] ?? null;
    this.render();
  }

  private selectTray(id: ShapeId): void {
    if (!this.canAct()) return;
    this.selected = this.selected === id ? null : id;
    this.render();
  }

  private handleCell(index: number): void {
    if (this.session.phase !== "pick") return;
    this.cursor = index;
    if (!this.canAct()) {
      if (!this.session.isHumanTurn()) this.toast("Not your turn");
      return;
    }
    this.tryPlace(index);
  }

  private tryPlace(cell: number): void {
    if (!this.canAct()) return;
    if (this.session.placed[cell]) {
      this.toast("That cell is already filled");
      return;
    }
    if (!this.selected) {
      this.toast("Pick a shape from the tray first");
      return;
    }
    this.session.place(this.selected, cell);
  }

  private canAct(): boolean {
    return this.session.phase === "pick" && !this.session.isSuspended && this.session.isHumanTurn();
  }

  private pointCursor(pointer: Phaser.Input.Pointer): void {
    const cell = this.cellAt(pointer);
    if (cell !== null && cell !== this.cursor) {
      this.cursor = cell;
      this.render();
    }
  }

  private cellAt(pointer: Phaser.Input.Pointer): number | null {
    const { left, top, cell } = this.boardOrigin;
    if (cell <= 0) return null;
    const grid = this.session.round?.grid ?? 4;
    const col = Math.floor((pointer.x - left) / cell);
    const row = Math.floor((pointer.y - top) / cell);
    if (col < 0 || row < 0 || col >= grid || row >= grid) return null;
    return row * grid + col;
  }

  private togglePads(): void {
    this.padsVisible = !this.padsVisible;
    this.shell.setPadsVisible(this.padsVisible);
    this.layout();
  }
}
