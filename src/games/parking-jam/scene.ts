import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { BOARD_SIZE, EXIT_ROW, legalMoves, type Car, type SlideMove } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ParkingJamSession, type ParkingWinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const BOARD = tokenColor("color-surface", "dark") ?? 0x171b23;
const GRID = tokenColor("color-border", "dark") ?? 0x2b3340;
const WALL = tokenColor("color-text-muted", "dark") ?? 0x64748b;
const PRIMARY = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const WARNING = tokenColor("color-warning", "dark") ?? 0xfbbf24;

const CAR_HUES = [0x93c5fd, 0xf9a8d4, 0x86efac, 0xc4b5fd, 0xfdba74, 0x5eead4, 0xf0abfc, 0xfde047, 0x7dd3fc];
const MAIN_FILL = 0xfbbf24;
const MAIN_STROKE = 0xb45309;
const INK = 0x292524;

export interface ParkingJamSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardGeometry {
  left: number;
  top: number;
  cell: number;
  pad: number;
  exitWidth: number;
  width: number;
  height: number;
}

interface CarNode {
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
}

interface DragState {
  id: number;
  pointerId: number;
  startX: number;
  startY: number;
  baseX: number;
  baseY: number;
  moved: boolean;
  wasSelected: boolean;
  horiz: boolean;
  min: number;
  max: number;
  cells: number;
}

/** Phaser view for parking-jam; all rules live in logic.ts/session.ts. */
export class ParkingJamScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ParkingJamSceneHooks;
  private readonly session: ParkingJamSession;

  private boardGraphics!: Phaser.GameObjects.Graphics;
  private slotsLayer!: Phaser.GameObjects.Container;
  private carsLayer!: Phaser.GameObjects.Container;
  private readonly carNodes = new Map<number, CarNode>();
  private origin: BoardGeometry = { left: 0, top: 0, cell: 50, pad: 10, exitWidth: 34, width: 354, height: 320 };

  private selected = -1;
  private hint: SlideMove | null = null;
  private drag: DragState | null = null;
  private padOn = true;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: ParkingJamSceneHooks) {
    super("parking-jam");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ParkingJamSession({
      onWin: (result) => this.handleWin(result),
      onStuck: () => this.handleStuck(),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardGraphics = this.add.graphics();
    this.slotsLayer = this.add.container(0, 0);
    this.carsLayer = this.add.container(0, 0);

    this.buildCars();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    const controls: Array<[string, () => void]> = [
      ["up", () => this.slideDirection(0, -1)],
      ["down", () => this.slideDirection(0, 1)],
      ["left", () => this.slideDirection(-1, 0)],
      ["right", () => this.slideDirection(1, 0)],
      ["exit", () => this.escapeAttempt()],
      ["cycle", () => this.cycleSelection(1)],
      ["undo", () => this.undoMove()],
    ];
    for (const [control, action] of controls) {
      if (this.shell.consumePress(0, control)) action();
    }
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.drag = null;
      if (!this.isRunOver()) this.syncCars();
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  /* ------------------------------ cheats ------------------------------ */

  hintCheat(): void {
    if (this.session.phase !== "playing") {
      this.toast("Hint is only available while playing");
      return;
    }
    const move = this.session.hint();
    if (!move) {
      this.toast("No hint found within the search limit");
      return;
    }
    this.hint = move;
    this.selected = move.id;
    this.updateSelection();
    this.renderSlots();
    this.toast("Hint: slide to the pulsing slot");
  }

  autoCheat(): void {
    if (this.session.phase !== "playing") {
      this.toast("Auto-slide is only available while playing");
      return;
    }
    const move = this.session.autoMove();
    if (!move) {
      this.toast("No auto move found");
      return;
    }
    this.selected = -1;
    this.hint = null;
    if (!this.isRunOver()) this.syncCars(move.id);
    this.renderSlots();
    this.updateHud();
  }

  towCheat(): void {
    if (this.selected < 0) {
      this.toast("Select a blocking car first");
      return;
    }
    const car = this.session.cars.find((candidate) => candidate.id === this.selected);
    if (!car || car.main) {
      this.toast("Select a blocking car first");
      return;
    }
    if (this.session.tow(this.selected)) {
      this.selected = -1;
      this.hint = null;
      this.rebuild();
    }
  }

  escapeCheat(): void {
    if (this.session.escape()) {
      this.updateHud();
    }
  }

  undoCheat(): void {
    this.undoMove();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    if (this.session.phase !== "won") return;
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  /** Cheat navigation: jump one level back. */
  prevLevel(): void {
    this.shell.hideDialog("result");
    this.session.prev();
    this.rebuild();
  }

  /** Cheat navigation: jump one level forward. */
  skipLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  undoMove(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("result")) this.shell.hideDialog("result");
    if (this.shell.isDialogOpen()) return;
    if (!this.session.undo()) {
      this.toast("Nothing to undo");
      return;
    }
    this.rebuild();
  }

  /* ------------------------------ rendering ------------------------------ */

  private computeGeometry(): BoardGeometry {
    const { width, height } = this.scale;
    const margin = 16;
    const cellsWide = BOARD_SIZE + 0.4 + 0.68; // pad on both sides + exit corridor
    const cellsHigh = BOARD_SIZE + 0.4;
    const cell = Math.max(22, Math.min(74, (width - margin * 2) / cellsWide, (height - margin * 2) / cellsHigh));
    const pad = cell * 0.2;
    const exitWidth = cell * 0.68;
    const boardWidth = pad * 2 + BOARD_SIZE * cell + exitWidth;
    const boardHeight = pad * 2 + BOARD_SIZE * cell;
    return {
      left: width / 2 - boardWidth / 2,
      top: height / 2 - boardHeight / 2,
      cell,
      pad,
      exitWidth,
      width: boardWidth,
      height: boardHeight,
    };
  }

  private gx(x: number): number {
    return this.origin.left + this.origin.pad + x * this.origin.cell;
  }

  private gy(y: number): number {
    return this.origin.top + this.origin.pad + y * this.origin.cell;
  }

  private drawBoard(): void {
    const geo = this.origin;
    const g = this.boardGraphics;
    g.clear();
    g.fillStyle(BOARD, 1);
    g.fillRoundedRect(geo.left, geo.top, geo.width, geo.height, 14);
    g.fillStyle(MAIN_FILL, 0.08);
    g.fillRect(this.gx(BOARD_SIZE), this.gy(EXIT_ROW), geo.exitWidth, geo.cell);

    g.lineStyle(1, GRID, 1);
    for (let index = 1; index < BOARD_SIZE; index += 1) {
      g.lineBetween(this.gx(index), this.gy(0), this.gx(index), this.gy(BOARD_SIZE));
      g.lineBetween(this.gx(0), this.gy(index), this.gx(BOARD_SIZE), this.gy(index));
    }

    const right = this.gx(BOARD_SIZE);
    const outerRight = geo.left + geo.width - geo.pad;
    const exitTop = this.gy(EXIT_ROW);
    const exitBottom = this.gy(EXIT_ROW + 1);
    g.lineStyle(Math.max(2, geo.cell * 0.06), WALL, 1);
    g.beginPath();
    g.moveTo(this.gx(0), this.gy(0));
    g.lineTo(right, this.gy(0));
    g.lineTo(right, exitTop);
    g.lineTo(outerRight, exitTop);
    g.moveTo(outerRight, exitBottom);
    g.lineTo(outerRight, this.gy(BOARD_SIZE));
    g.lineTo(this.gx(0), this.gy(BOARD_SIZE));
    g.lineTo(this.gx(0), this.gy(0));
    g.strokePath();

    const midY = exitTop + geo.cell / 2;
    const startX = right + geo.cell * 0.16;
    const tipX = startX + geo.cell * 0.4;
    g.lineStyle(Math.max(2, geo.cell * 0.06), MAIN_FILL, 1);
    g.lineBetween(startX, midY, tipX, midY);
    g.lineBetween(tipX, midY, tipX - geo.cell * 0.16, midY - geo.cell * 0.14);
    g.lineBetween(tipX, midY, tipX - geo.cell * 0.16, midY + geo.cell * 0.14);
  }

  private buildCars(): void {
    this.carsLayer.removeAll(true);
    this.carNodes.clear();
    for (const car of this.session.cars) {
      const body = this.add.graphics();
      const label = this.add
        .text(0, 0, String(car.id + 1), { fontFamily: "monospace", fontSize: "10px", color: "#292524" })
        .setOrigin(0, 0)
        .setAlpha(0.55);
      const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
      hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.beginDrag(car.id, pointer));
      const container = this.add.container(0, 0, [body, label, hit]);
      this.carsLayer.add(container);
      this.carNodes.set(car.id, { container, body, label, hit });
    }
  }

  private carSize(car: Car): { width: number; height: number } {
    const cell = this.origin.cell;
    return {
      width: (car.horiz ? car.len : 1) * cell - 6,
      height: (car.horiz ? 1 : car.len) * cell - 6,
    };
  }

  private centerOf(car: Pick<Car, "len" | "horiz">, x: number, y: number): { x: number; y: number } {
    const cell = this.origin.cell;
    return {
      x: this.gx(x) + ((car.horiz ? car.len : 1) * cell) / 2,
      y: this.gy(y) + ((car.horiz ? 1 : car.len) * cell) / 2,
    };
  }

  private drawCar(car: Car, node: CarNode): void {
    const { width, height } = this.carSize(car);
    const radius = Math.max(5, Math.min(10, this.origin.cell * 0.18));
    const selected = this.selected === car.id;
    const fill = car.main ? MAIN_FILL : (CAR_HUES[car.id % CAR_HUES.length] ?? 0x94a3b8);

    node.body.clear();
    node.body.fillStyle(fill, 1);
    node.body.fillRoundedRect(-width / 2, -height / 2, width, height, radius);
    node.body.lineStyle(selected ? 3 : 2, selected ? PRIMARY : car.main ? MAIN_STROKE : INK, selected ? 1 : 0.28);
    node.body.strokeRoundedRect(-width / 2, -height / 2, width, height, radius);

    const windowWidth = car.horiz ? width * 0.26 : Math.max(4, width - 10);
    const windowHeight = car.horiz ? Math.max(4, height - 10) : height * 0.26;
    const windowX = car.horiz ? width * 0.1 : -width / 2 + 5;
    const windowY = car.horiz ? -height / 2 + 5 : height * 0.1;
    node.body.fillStyle(0x0f172a, 0.2);
    node.body.fillRoundedRect(windowX, windowY, windowWidth, windowHeight, 3);

    node.label.setPosition(-width / 2 + 6, -height / 2 + 3);
    node.label.setFontSize(Math.max(9, Math.round(this.origin.cell * 0.2)));
    node.hit.setSize(width + 4, height + 4);
  }

  private positionCar(car: Car, node: CarNode): void {
    const center = this.centerOf(car, car.x, car.y);
    node.container.setPosition(center.x, center.y);
  }

  private syncCars(animatedId: number | null = null): void {
    for (const car of this.session.cars) {
      const node = this.carNodes.get(car.id);
      if (!node) continue;
      const center = this.centerOf(car, car.x, car.y);
      this.tweens.killTweensOf(node.container);
      if (car.id === animatedId) {
        this.tweens.add({ targets: node.container, x: center.x, y: center.y, duration: 140, ease: "Power2" });
      } else {
        node.container.setPosition(center.x, center.y).setAlpha(1);
      }
    }
  }

  private updateSelection(): void {
    for (const car of this.session.cars) {
      const node = this.carNodes.get(car.id);
      if (node) this.drawCar(car, node);
    }
  }

  private layout(): void {
    this.origin = this.computeGeometry();
    this.drawBoard();
    for (const car of this.session.cars) {
      const node = this.carNodes.get(car.id);
      if (!node) continue;
      this.drawCar(car, node);
      this.positionCar(car, node);
    }
    this.renderSlots();
    this.positionToast();
  }

  private renderSlots(): void {
    this.clearSlots();
    if (this.session.phase !== "playing") return;

    if (this.selected >= 0) {
      const car = this.session.cars.find((candidate) => candidate.id === this.selected);
      if (car) {
        const { width, height } = this.carSize(car);
        for (const move of legalMoves(this.session.cars).filter((candidate) => candidate.id === car.id)) {
          const center = this.centerOf(car, move.x, move.y);
          const slot = this.add
            .rectangle(center.x, center.y, width, height, WARNING, 0.16)
            .setStrokeStyle(2, WARNING, 0.9)
            .setInteractive({ useHandCursor: true });
          slot.on("pointerdown", () => this.trySlide(move));
          this.slotsLayer.add(slot);
        }
      }
    }

    if (this.hint) {
      const car = this.session.cars.find((candidate) => candidate.id === this.hint?.id);
      if (car) {
        const { width, height } = this.carSize(car);
        const center = this.centerOf(car, this.hint.x, this.hint.y);
        const pulse = this.add.rectangle(center.x, center.y, width, height, WARNING, 0.28).setStrokeStyle(2, WARNING, 1);
        this.slotsLayer.add(pulse);
        this.hintTween = this.tweens.add({
          targets: pulse,
          alpha: 0.3,
          duration: 520,
          yoyo: true,
          repeat: -1,
        });
      }
    }
  }

  private clearSlots(): void {
    this.hintTween?.stop();
    this.hintTween = null;
    this.slotsLayer?.removeAll(true);
  }

  private rebuild(): void {
    this.selected = -1;
    this.hint = null;
    this.drag = null;
    this.clearSlots();
    this.buildCars();
    this.layout();
    this.updateHud();
  }

  /* ------------------------------ input ------------------------------ */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown", this.onKeyDown, this);
    keyboard?.addCapture("UP,DOWN,LEFT,RIGHT,TAB,SPACE");
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  /** True once the current run ended in a win (kept separate to avoid narrowing). */
  private isRunOver(): boolean {
    return this.session.phase === "won";
  }

  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.shell.isPaused()) return;
    const resultOpen = this.shell.isDialogOpen("result");
    if (this.shell.isDialogOpen("help") && event.code === "KeyH") {
      this.shell.hideDialog("help");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("cheats") && event.code === "KeyC") {
      this.shell.hideDialog("cheats");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen() && !resultOpen) return;
    if (this.isUiTarget(event)) return;

    if (resultOpen) {
      if (event.code === "KeyR") {
        this.restartLevel();
        event.preventDefault();
      } else if (event.code === "KeyN") {
        this.nextLevel();
        event.preventDefault();
      }
      return;
    }

    const key = event.key;
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        this.slideDirection(-1, 0);
        break;
      case "ArrowRight":
      case "KeyD":
        this.slideDirection(1, 0);
        break;
      case "ArrowUp":
      case "KeyW":
        this.slideDirection(0, -1);
        break;
      case "ArrowDown":
      case "KeyS":
        this.slideDirection(0, 1);
        break;
      case "Tab":
        this.cycleSelection(event.shiftKey ? -1 : 1);
        break;
      case "Enter":
      case "Space":
        this.escapeAttempt();
        break;
      case "KeyG":
        this.hintCheat();
        break;
      case "KeyU":
        this.undoMove();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      case "KeyN":
        if (this.session.phase === "won") this.nextLevel();
        break;
      case "KeyB":
        this.togglePad();
        break;
      case "KeyH":
        this.toggleHelp();
        break;
      case "KeyC":
        this.toggleCheats();
        break;
      default:
        if (/^[1-9]$/.test(key)) this.selectCar(Number(key) - 1);
        else return;
    }
    event.preventDefault();
  }

  private beginDrag(id: number, pointer: Phaser.Input.Pointer): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const car = this.session.cars.find((candidate) => candidate.id === id);
    const node = this.carNodes.get(id);
    if (!car || !node) return;

    const wasSelected = this.selected === id;
    this.selected = id;
    this.hint = null;
    this.updateSelection();
    this.renderSlots();

    const offsets = legalMoves(this.session.cars)
      .filter((move) => move.id === id)
      .map((move) => (car.horiz ? move.x - car.x : move.y - car.y));
    this.drag = {
      id,
      pointerId: pointer.id,
      startX: pointer.x,
      startY: pointer.y,
      baseX: node.container.x,
      baseY: node.container.y,
      moved: false,
      wasSelected,
      horiz: car.horiz,
      min: Math.min(0, ...offsets),
      max: Math.max(0, ...offsets),
      cells: 0,
    };
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag || pointer.id !== drag.pointerId) return;
    const cell = this.origin.cell;
    const delta = drag.horiz ? pointer.x - drag.startX : pointer.y - drag.startY;
    if (Math.abs(delta) > 5) drag.moved = true;
    const clamped = Math.max(drag.min * cell, Math.min(drag.max * cell, delta));
    drag.cells = Math.round(clamped / cell);
    this.carNodes
      .get(drag.id)
      ?.container.setPosition(drag.baseX + (drag.horiz ? clamped : 0), drag.baseY + (drag.horiz ? 0 : clamped));
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag || pointer.id !== drag.pointerId) return;
    this.drag = null;

    const car = this.session.cars.find((candidate) => candidate.id === drag.id);
    if (drag.moved && car && drag.cells !== 0) {
      const move: SlideMove = {
        id: drag.id,
        x: car.x + (drag.horiz ? drag.cells : 0),
        y: car.y + (drag.horiz ? 0 : drag.cells),
      };
      if (this.session.slide(move)) {
        this.selected = -1;
        this.hint = null;
        if (this.session.phase !== "won") this.syncCars(drag.id);
        this.renderSlots();
        this.updateHud();
        return;
      }
    }
    if (!drag.moved && drag.wasSelected) {
      this.selected = -1;
      this.renderSlots();
    }
    this.syncCars();
  }

  private trySlide(move: SlideMove): void {
    if (!this.guardInput()) return;
    this.selected = -1;
    this.hint = null;
    if (this.session.slide(move)) {
      if (this.session.phase !== "won") this.syncCars(move.id);
      this.renderSlots();
      this.updateHud();
    }
  }

  private slideDirection(dx: number, dy: number): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    if (this.selected < 0) {
      const main = this.session.cars.find((car) => car.main);
      this.selected = main?.id ?? this.session.cars[0]?.id ?? -1;
    }
    const car = this.session.cars.find((candidate) => candidate.id === this.selected);
    if (!car) return;
    if (car.horiz ? dy !== 0 : dx !== 0) {
      this.toast("Cars only slide along their own length");
      return;
    }

    let target: SlideMove | null = null;
    let targetDistance = 0;
    for (const move of legalMoves(this.session.cars)) {
      if (move.id !== car.id) continue;
      const delta = dx !== 0 ? move.x - car.x : move.y - car.y;
      if (Math.sign(delta) !== (dx !== 0 ? dx : dy)) continue;
      const distance = Math.abs(delta);
      if (distance > targetDistance) {
        target = move;
        targetDistance = distance;
      }
    }
    if (!target) {
      this.toast("Blocked");
      return;
    }
    this.trySlide(target);
  }

  private escapeAttempt(): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const main = this.session.cars.find((car) => car.main);
    if (!main) return;
    this.selected = main.id;
    this.updateSelection();
    if (!this.session.escapeAttempt()) {
      this.toast("The exit lane is blocked");
      this.renderSlots();
      return;
    }
    if (!this.isRunOver()) this.syncCars(main.id);
    this.renderSlots();
    this.updateHud();
  }

  private cycleSelection(direction: number): void {
    if (!this.guardInput()) return;
    const ids = this.session.cars.map((car) => car.id).sort((a, b) => a - b);
    if (ids.length === 0) return;
    const index = ids.indexOf(this.selected);
    const nextIndex = index < 0 ? (direction > 0 ? 0 : ids.length - 1) : (index + direction + ids.length) % ids.length;
    const nextId = ids[nextIndex];
    if (nextId === undefined) return;
    this.selected = nextId;
    this.hint = null;
    this.updateSelection();
    this.renderSlots();
  }

  private selectCar(id: number): void {
    if (!this.guardInput()) return;
    if (!this.session.cars.some((car) => car.id === id)) return;
    this.selected = id;
    this.hint = null;
    this.updateSelection();
    this.renderSlots();
  }

  private togglePad(): void {
    this.padOn = !this.padOn;
    this.shell.setPadsVisible(this.padOn);
    this.toast(this.padOn ? "Touch pad shown" : "Touch pad hidden");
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

  /* ------------------------------ result / toast ------------------------------ */

  private handleWin(result: ParkingWinResult): void {
    this.updateHud();
    this.playEscape();
    this.time.delayedCall(420, () => {
      if (this.session.phase !== "won" || this.session.levelIndex !== result.level) return;
      let reason =
        result.moves <= result.par
          ? "At or under par - sharp shuffling."
          : `Par was ${result.par}. Try to shave it down.`;
      if (result.cheated) reason += " Assisted run.";
      if (result.level === CAMPAIGN_LEVELS) reason += " Campaign complete! Endless mode unlocked.";
      else if (result.endless) reason += " Endless level cleared.";

      const best = this.session.best;
      this.shell.showDialog("result", {
        title: result.cheated ? "Escaped (assisted)" : "Escaped!",
        body:
          `${this.session.levelLabel()} - Moves ${result.moves} - Par ${result.par > 0 ? result.par : "-"} - ` +
          `Best ${best ?? "-"}. ${reason}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: result.level === CAMPAIGN_LEVELS ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  private handleStuck(): void {
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (this.session.phase !== "stuck") return;
      this.shell.showDialog("result", {
        title: "Gridlocked",
        body: "No car can slide any more. Undo a few moves or replay this level.",
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Undo", variant: "primary", onClick: () => this.undoMove() },
        ],
      });
    });
  }

  private playEscape(): void {
    const main = this.session.cars.find((car) => car.main);
    const node = main ? this.carNodes.get(main.id) : undefined;
    if (!node) return;
    this.tweens.killTweensOf(node.container);
    this.tweens.add({
      targets: node.container,
      x: node.container.x + this.origin.exitWidth + this.origin.cell * 2,
      alpha: 0,
      duration: 420,
      ease: "Power2",
    });
  }

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText) {
      this.toastText = this.add
        .text(0, 0, "", {
          fontFamily: "monospace",
          fontSize: "12px",
          color: "#ffffff",
          backgroundColor: "#0f172a",
          padding: { left: 12, right: 12, top: 6, bottom: 6 },
        })
        .setOrigin(0.5)
        .setDepth(60);
    }
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2400, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private positionToast(): void {
    this.toastText?.setPosition(this.scale.width / 2, this.scale.height - 16);
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("par", session.par > 0 ? String(session.par) : "-");
    this.shell.setChip("best", session.best === null ? "-" : String(session.best));
    this.shell.setChip("cleared", `${session.cleared}/${CAMPAIGN_LEVELS}`);
  }
}
