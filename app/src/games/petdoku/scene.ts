import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  BOARD_SIZE,
  PETS,
  PET_COUNT,
  cellCol,
  cellIndex,
  cellRow,
  coordName,
  safeMoves,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { PetdokuSession, formatTime, type WinResult } from "./session";

const FACE_FONT = "'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x22262e;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x6366f1;
const ACCENT_SOFT = 0x312e81;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const HINT = tokenColor("color-warning", "dark") ?? 0xf59e0b;
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#f87171";

/** Emoji stand-ins for the legacy SVG pet faces. */
const FACES: readonly string[] = ["🐶", "🐻", "🐱", "🐰", "🦊", "🐼"];

interface CellNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  face: Phaser.GameObjects.Text;
  given: Phaser.GameObjects.Rectangle;
}

interface TrayNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  face: Phaser.GameObjects.Text;
  name: Phaser.GameObjects.Text;
  key: Phaser.GameObjects.Text;
}

export interface PetdokuSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for petdoku; all rules live in logic.ts/session.ts. */
export class PetdokuScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PetdokuSceneHooks;
  private readonly session: PetdokuSession;
  private readonly cellNodes: CellNode[] = [];
  private readonly trayNodes: TrayNode[] = [];
  private readonly colLabels: Phaser.GameObjects.Text[] = [];
  private readonly rowLabels: Phaser.GameObjects.Text[] = [];
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private trayLayer: Phaser.GameObjects.Container | null = null;
  private labelLayer: Phaser.GameObjects.Container | null = null;
  private msgText: Phaser.GameObjects.Text | null = null;
  private cursor = 14;
  private selectedPet = -1;
  private msgTimer: Phaser.Time.TimerEvent | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private xrayKey = "";
  private readonly xraySet = new Set<number>();
  private boardLeft = 0;
  private boardTop = 0;

  constructor(shell: GameShell, hooks: PetdokuSceneHooks) {
    super("petdoku");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PetdokuSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();
    this.labelLayer = this.add.container(0, 0);
    this.boardLayer = this.add.container(0, 0);
    this.trayLayer = this.add.container(0, 0);
    this.msgText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "13px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 0);

    this.buildBoard();
    this.buildTray();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.msgTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });

    this.updateHud();
    this.announceLevel();
  }

  update(): void {
    this.session.tick();
    const directions: Array<[string, number, number]> = [
      ["up", -1, 0],
      ["down", 1, 0],
      ["left", 0, -1],
      ["right", 0, 1],
    ];
    for (const [control, dr, dc] of directions) {
      if (this.shell.consumePress(0, control)) this.moveCursor(dr, dc);
    }
    if (this.shell.consumePress(0, "place")) this.activateCell(this.cursor);
    if (this.shell.consumePress(0, "erase")) this.eraseAtCursor();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["up", "down", "left", "right", "place", "erase"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.selectedPet = -1;
    this.cursor = 14;
    this.session.restart();
    this.afterRebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.selectedPet = -1;
    this.cursor = 14;
    this.session.next();
    this.afterRebuild();
  }

  /* -------------------------------- cheats ------------------------------- */

  hintCheat(): void {
    if (!this.guardInput() || this.session.over) {
      this.showMsg("Hint is only available while playing", true);
      return;
    }
    const move = this.session.hint(this.selectedPet);
    if (!move) {
      this.showMsg("No safe move from here - undo or restart", true);
      return;
    }
    this.selectedPet = move.pet;
    this.cursor = move.cell;
    this.render();
    this.flashHint(move.cell);
    this.showMsg(`Hint: ${PETS[move.pet]?.name ?? "pet"} at ${coordName(move.cell)}`);
  }

  safeCheat(): void {
    if (!this.guardInput() || this.session.over) {
      this.showMsg("Safe place is only available while playing", true);
      return;
    }
    const move = this.session.safePlace(this.selectedPet);
    if (!move) {
      this.showMsg("No safe move from here - undo or restart", true);
      return;
    }
    if (this.session.board.includes(move.pet)) this.selectedPet = -1;
    this.render();
    this.showMsg(`Placed ${PETS[move.pet]?.name ?? "pet"} at ${coordName(move.cell)}`);
  }

  xrayCheat(): void {
    const on = this.session.toggleXray();
    this.render();
    this.showMsg(on ? "X-ray on - safe cells for the selected pet are highlighted" : "X-ray off");
  }

  undoCheat(): void {
    if (!this.session.undo()) {
      this.showMsg("Nothing to undo", true);
      return;
    }
    this.selectedPet = -1;
    this.render();
    this.showMsg("Last pet removed - run marked assisted");
  }

  solveCheat(): void {
    if (!this.guardInput()) return;
    if (!this.session.solve()) {
      this.showMsg("No solution from this board", true);
      return;
    }
    this.render();
  }

  /* ------------------------------ rendering ------------------------------ */

  private buildBoard(): void {
    for (let cell = 0; cell < BOARD_SIZE * BOARD_SIZE; cell += 1) {
      const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
      const face = this.add.text(0, 0, "", { fontFamily: FACE_FONT, fontSize: "28px" }).setOrigin(0.5);
      const given = this.add.rectangle(0, 0, 5, 5, 0xa8a29e).setOrigin(0.5).setVisible(false);
      const container = this.add.container(0, 0, [bg, face, given]);
      bg.setInteractive({ useHandCursor: true });
      bg.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handleCellPointer(cell, pointer));
      bg.on("pointerover", () => this.setCursor(cell));
      this.boardLayer?.add(container);
      this.cellNodes.push({ container, bg, face, given });
    }
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const label = this.add
        .text(0, 0, "ABCDEF"[col] ?? "", { fontFamily: UI_FONT, fontSize: "10px", color: TEXT_MUTED })
        .setOrigin(0.5);
      this.labelLayer?.add(label);
      this.colLabels.push(label);
    }
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      const label = this.add
        .text(0, 0, String(row + 1), { fontFamily: UI_FONT, fontSize: "10px", color: TEXT_MUTED })
        .setOrigin(0.5);
      this.labelLayer?.add(label);
      this.rowLabels.push(label);
    }
  }

  private buildTray(): void {
    for (let pet = 0; pet < PET_COUNT; pet += 1) {
      const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
      const face = this.add.text(0, 0, FACES[pet] ?? "", { fontFamily: FACE_FONT, fontSize: "24px" }).setOrigin(0.5);
      const name = this.add
        .text(0, 0, PETS[pet]?.name ?? "", { fontFamily: UI_FONT, fontSize: "10px", color: TEXT_MUTED })
        .setOrigin(0.5);
      const key = this.add
        .text(0, 0, String(pet + 1), { fontFamily: UI_FONT, fontSize: "8px", color: TEXT_MUTED })
        .setOrigin(0, 0);
      const container = this.add.container(0, 0, [bg, face, name, key]);
      bg.setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.selectPet(pet));
      this.trayLayer?.add(container);
      this.trayNodes.push({ container, bg, face, name, key });
    }
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const padBand = Math.min(150, Math.max(84, height * 0.16));
    const usableHeight = Math.max(220, height - padBand - 16);
    const margin = 16;
    const labelGap = 18;
    const gap = Math.max(4, Math.min(9, Math.round(width * 0.01)));
    const cell = Math.max(
      24,
      Math.min(
        (width - margin * 2 - labelGap - gap * (BOARD_SIZE - 1)) / BOARD_SIZE,
        (usableHeight * 0.64 - gap * (BOARD_SIZE - 1)) / BOARD_SIZE,
        74,
      ),
    );
    const gridSize = cell * BOARD_SIZE + gap * (BOARD_SIZE - 1);
    const trayHeight = Math.max(46, Math.min(64, cell * 0.92));
    const totalHeight = 16 + gridSize + 14 + trayHeight + 26;
    const startY = Math.max(8, (usableHeight - totalHeight) / 2);
    this.boardLeft = width / 2 - gridSize / 2;
    this.boardTop = startY + 16;

    for (let cellIndexValue = 0; cellIndexValue < this.cellNodes.length; cellIndexValue += 1) {
      const node = this.cellNodes[cellIndexValue];
      if (!node) continue;
      const row = cellRow(cellIndexValue);
      const col = cellCol(cellIndexValue);
      node.container.setPosition(
        this.boardLeft + col * (cell + gap) + cell / 2,
        this.boardTop + row * (cell + gap) + cell / 2,
      );
      node.bg.setSize(cell, cell);
      node.face.setFontSize(Math.max(16, Math.round(cell * 0.54)));
      node.given.setSize(Math.max(3, cell * 0.1), Math.max(3, cell * 0.1));
      node.given.setPosition(-cell / 2 + 6, cell / 2 - 6);
    }
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      this.colLabels[col]?.setPosition(this.boardLeft + col * (cell + gap) + cell / 2, startY + 8);
    }
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      this.rowLabels[row]?.setPosition(this.boardLeft - labelGap / 2 + 2, this.boardTop + row * (cell + gap) + cell / 2);
    }

    const trayTop = this.boardTop + gridSize + 14;
    const trayGap = 6;
    const tileWidth = (gridSize - trayGap * (PET_COUNT - 1)) / PET_COUNT;
    for (let pet = 0; pet < this.trayNodes.length; pet += 1) {
      const node = this.trayNodes[pet];
      if (!node) continue;
      node.container.setPosition(
        this.boardLeft + pet * (tileWidth + trayGap) + tileWidth / 2,
        trayTop + trayHeight / 2,
      );
      node.bg.setSize(tileWidth, trayHeight);
      node.face.setPosition(0, -trayHeight * 0.16);
      node.face.setFontSize(Math.max(14, Math.round(Math.min(tileWidth * 0.5, trayHeight * 0.38))));
      node.name.setPosition(0, trayHeight * 0.27);
      node.name.setFontSize(Math.max(8, Math.min(10, Math.round(tileWidth * 0.18))));
      node.key.setPosition(-tileWidth / 2 + 4, -trayHeight / 2 + 3);
    }
    this.msgText?.setPosition(width / 2, trayTop + trayHeight + 8);
    this.msgText?.setWordWrapWidth(Math.max(200, Math.min(width - 32, 560)));

    this.render();
  }

  private render(): void {
    this.renderBoard();
    this.renderTray();
    this.updateHud();
  }

  private renderBoard(): void {
    if (this.selectedPet >= 0 && this.session.board.includes(this.selectedPet)) this.selectedPet = -1;
    this.recomputeXray();

    for (let cell = 0; cell < this.cellNodes.length; cell += 1) {
      const node = this.cellNodes[cell];
      if (!node) continue;
      const pet = this.session.board[cell] ?? -1;
      const given = this.session.isGiven(cell);

      node.face.setText(pet >= 0 ? (FACES[pet] ?? "") : "");
      node.given.setVisible(given);

      let fill = SURFACE;
      if (given) fill = SURFACE_MUTED;
      if (this.xraySet.has(cell)) fill = ACCENT_SOFT;
      node.bg.setFillStyle(fill);

      let stroke = EDGE;
      let strokeWidth = 1;
      if (given) stroke = 0x57534e;
      if (this.cursor === cell) {
        stroke = ACCENT;
        strokeWidth = 2;
      }
      if (this.session.hintCell === cell) {
        stroke = HINT;
        strokeWidth = 3;
      }
      if (this.session.lastCell === cell) {
        stroke = SUCCESS;
        strokeWidth = 2;
      }
      node.bg.setStrokeStyle(strokeWidth, stroke);
    }
  }

  private renderTray(): void {
    for (let pet = 0; pet < this.trayNodes.length; pet += 1) {
      const node = this.trayNodes[pet];
      if (!node) continue;
      const used = this.session.board.includes(pet);
      const selected = this.selectedPet === pet;
      node.bg.setFillStyle(selected ? ACCENT_SOFT : SURFACE);
      node.bg.setStrokeStyle(selected ? 2 : 1, selected ? ACCENT : used ? 0x3a4150 : EDGE);
      node.bg.setAlpha(used && !selected ? 0.45 : 1);
      node.face.setAlpha(used ? 0.35 : 1);
      node.name.setAlpha(used ? 0.35 : 1);
    }
  }

  private recomputeXray(): void {
    const key = `${this.session.board.join(",")}|${this.selectedPet}|${this.session.xray ? 1 : 0}|${this.session.over ? 1 : 0}`;
    if (key === this.xrayKey) return;
    this.xrayKey = key;
    this.xraySet.clear();
    if (!this.session.xray || this.session.over || this.selectedPet < 0) return;
    if (this.session.board.includes(this.selectedPet)) return;
    for (const move of safeMoves(this.session.board)) {
      if (move.pet === this.selectedPet) this.xraySet.add(move.cell);
    }
  }

  private updateHud(): void {
    const level = this.session.levelIndex;
    this.shell.setChip("level", level > CAMPAIGN_LEVELS ? `${level}+` : String(level));
    this.shell.setChip("placed", `${this.session.placed}/6`);
    this.shell.setChip("time", formatTime(this.session.timeSec));
    this.shell.setChip("best", this.session.bestTimeSec > 0 ? formatTime(this.session.bestTimeSec) : "—");
    this.shell.setChip("assist", this.session.cheated ? "assisted" : "clean");
  }

  private announceLevel(): void {
    const level = this.session.levelIndex;
    const remaining = PET_COUNT - this.session.placed;
    const pets = `${remaining} pet${remaining === 1 ? "" : "s"}`;
    if (level > CAMPAIGN_LEVELS) this.showMsg(`Endless ${level} - place ${pets}.`);
    else this.showMsg(`Level ${level}/${CAMPAIGN_LEVELS} - place ${pets}.`);
  }

  private showMsg(text: string, error = false): void {
    if (!this.msgText) return;
    this.msgTimer?.remove(false);
    this.msgTimer = null;
    this.msgText.setText(text);
    this.msgText.setColor(error ? TEXT_DANGER : TEXT_MUTED);
    if (!text) return;
    this.msgTimer = this.time.delayedCall(3200, () => {
      this.msgTimer = null;
      this.msgText?.setText("");
    });
  }

  private flash(cell: number): void {
    const node = this.cellNodes[cell];
    if (!node) return;
    this.tweens.killTweensOf(node.bg);
    node.bg.setAlpha(1);
    this.tweens.add({
      targets: node.bg,
      alpha: 0.35,
      duration: 110,
      yoyo: true,
      repeat: 2,
      onComplete: () => node.bg.setAlpha(1),
    });
  }

  private flashHint(cell: number): void {
    const node = this.cellNodes[cell];
    if (!node) return;
    this.hintTween?.stop();
    node.bg.setAlpha(1);
    this.hintTween = this.tweens.add({
      targets: node.bg,
      alpha: 0.35,
      duration: 260,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        node.bg.setAlpha(1);
        this.hintTween = null;
      },
    });
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(380, () => {
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const campaignDone = result.level === CAMPAIGN_LEVELS;
      const title = result.cheated
        ? "Solved with a cheat"
        : campaignDone
          ? "Campaign complete!"
          : result.level > CAMPAIGN_LEVELS
            ? `Endless ${result.level} complete`
            : "Level complete";
      const parts = [`Level ${result.level}`, formatTime(result.timeSec)];
      if (result.cheated) parts.push("assisted run - no record saved");
      else if (result.best) parts.push("new best time");
      this.shell.showDialog("result", {
        title,
        body: `${parts.join(" · ")}.`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: campaignDone ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    const key = event.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;
    if (target instanceof HTMLElement && target.closest("button") && (key === "Enter" || key === " ")) return;
    const hit = (code: string, letter: string): boolean => event.code === code || lower === letter;

    if (hit("KeyH", "h") || key === "?") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (hit("KeyC", "c")) {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (hit("KeyR", "r") && this.guardInput()) {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (key === "Escape") {
      this.selectedPet = -1;
      this.render();
      return;
    }
    if (!this.guardInput()) return;

    if (key === "Enter" || key === " ") {
      event.preventDefault();
      if (this.session.over) this.nextLevel();
      else this.activateCell(this.cursor);
      return;
    }
    if (key >= "1" && key <= "6") {
      event.preventDefault();
      this.selectPet(Number(key) - 1);
      return;
    }
    if (key === "ArrowUp" || lower === "w") {
      event.preventDefault();
      this.moveCursor(-1, 0);
      return;
    }
    if (key === "ArrowDown" || lower === "s") {
      event.preventDefault();
      this.moveCursor(1, 0);
      return;
    }
    if (key === "ArrowLeft" || lower === "a") {
      event.preventDefault();
      this.moveCursor(0, -1);
      return;
    }
    if (key === "ArrowRight" || lower === "d") {
      event.preventDefault();
      this.moveCursor(0, 1);
      return;
    }
    if (key === "Backspace" || key === "Delete") {
      event.preventDefault();
      this.eraseAtCursor();
    }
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

  private setCursor(cell: number): void {
    if (this.cursor === cell) return;
    this.cursor = cell;
    this.renderBoard();
  }

  private moveCursor(dr: number, dc: number): void {
    if (!this.guardInput()) return;
    const row = (cellRow(this.cursor) + dr + BOARD_SIZE) % BOARD_SIZE;
    const col = (cellCol(this.cursor) + dc + BOARD_SIZE) % BOARD_SIZE;
    this.cursor = cellIndex(row, col);
    this.renderBoard();
  }

  private selectPet(pet: number): void {
    if (!this.guardInput() || this.session.over) return;
    if (this.session.board.includes(pet)) {
      this.showMsg(`${PETS[pet]?.name ?? "That pet"} is already placed`);
      return;
    }
    this.selectedPet = this.selectedPet === pet ? -1 : pet;
    this.render();
  }

  private handleCellPointer(cell: number, pointer: Phaser.Input.Pointer): void {
    if (pointer.rightButtonDown()) {
      this.removeAt(cell);
      return;
    }
    this.activateCell(cell);
  }

  private activateCell(cell: number): void {
    if (!this.guardInput() || this.session.over) return;
    this.cursor = cell;

    if ((this.session.board[cell] ?? -1) >= 0) {
      this.removeAt(cell);
      return;
    }
    if (this.selectedPet < 0) {
      this.showMsg("Pick a pet from the tray first");
      this.render();
      return;
    }
    const check = this.session.place(cell, this.selectedPet);
    if (!check.ok) {
      this.flash(cell);
      this.showMsg(check.reason, true);
      this.render();
      return;
    }
    if (this.session.board.includes(this.selectedPet)) this.selectedPet = -1;
    this.render();
    if (this.session.deadEnd && !this.session.over) {
      this.showMsg("No valid moves left - remove a pet or restart.", true);
    }
  }

  private removeAt(cell: number): void {
    if (!this.guardInput()) return;
    if (this.session.isGiven(cell)) {
      this.showMsg("This pet is fixed for this level");
      return;
    }
    if ((this.session.board[cell] ?? -1) < 0) {
      this.showMsg("Nothing to remove here");
      return;
    }
    if (this.session.remove(cell)) {
      this.selectedPet = -1;
      this.render();
      this.showMsg("Pet removed");
    }
  }

  private eraseAtCursor(): void {
    if (!this.guardInput()) return;
    if ((this.session.board[this.cursor] ?? -1) >= 0) {
      this.removeAt(this.cursor);
      return;
    }
    const last = this.session.moves[this.session.moves.length - 1];
    if (last) this.removeAt(last.cell);
    else this.showMsg("Nothing to remove");
  }

  private afterRebuild(): void {
    this.xrayKey = "";
    this.render();
    this.announceLevel();
  }
}
