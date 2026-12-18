/*
 * Phaser view for Paper.io. Rules, bots and campaign state live in
 * logic.ts/session.ts; this file draws the 34x34 arena as a sheet of graph
 * paper on a teal desk and turns keyboard, pointer and touch-pad input into
 * session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import {
  CELL_COUNT,
  type Dir,
  GRID_H,
  GRID_W,
  MODIFIERS,
  areaOf,
  idx,
  type PaperIoState,
} from "./logic";
import {
  type CheatKey,
  formatTime,
  PaperIoSession,
  PLAYER_NAMES,
  type PaperIoResult,
} from "./session";

const C = cartridge("paper-io");

/* Paper sheet on a teal desk: the cartridge only carries identity colours. */
const PAPER = VGA.white;
const PAPER_GRID = MIX.silverLight;
const PAPER_GRID_MAJOR = VGA.silver;
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const HINT = VGA.yellow;

/* Identity hues snapped onto the VGA set; shades are their dark VGA pairs. */
const PLAYER_COLORS: readonly number[] = [C.accent, C.rival, C.reward, VGA.red].map((color) =>
  snapToPalette(color),
);
const PLAYER_SHADES: readonly number[] = [VGA.teal, VGA.purple, VGA.olive, VGA.maroon];
const PLAYER_TAG_TEXT: readonly number[] = [VGA.black, VGA.black, VGA.black, VGA.white];

/** Texture pixels per arena cell: room for a border and a hatched trail. */
const CELL_PX = 4;

const ARROW_RIGHT = [
  "KK.....",
  "KFK....",
  "KFFK...",
  "KFFFFK.",
  "KFFK...",
  "KFK....",
  "KK.....",
] as const;

/** R D L U: the right-pointing head turned clockwise. */
const ARROWS: readonly (readonly string[])[] = [0, 1, 2, 3].map((turns) =>
  rotateRows(ARROW_RIGHT, turns),
);

function rotateRows(rows: readonly string[], turns: number): string[] {
  let grid: string[][] = rows.map((row) => [...row]);
  for (let t = 0; t < turns; t += 1) {
    const height = grid.length;
    const width = Math.max(0, ...grid.map((row) => row.length));
    const next: string[][] = Array.from({ length: width }, () =>
      new Array<string>(height).fill("."),
    );
    for (let y = 0; y < height; y += 1) {
      const row = grid[y] ?? [];
      for (let x = 0; x < width; x += 1) {
        const target = next[x];
        if (target) target[height - 1 - y] = row[x] ?? ".";
      }
    }
    grid = next;
  }
  return grid.map((row) => row.join(""));
}

const PAD_DIRS: readonly (readonly [string, Dir])[] = [
  ["up", 3],
  ["down", 1],
  ["left", 2],
  ["right", 0],
];

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

interface FooterMetrics {
  x: number;
  y: number;
  w: number;
  cellW: number;
}

interface BarMetrics {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PaperIoSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class PaperIoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PaperIoSceneHooks;
  private readonly session: PaperIoSession;

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private cellImage: Phaser.GameObjects.Image | null = null;
  private cellTexture: Phaser.Textures.CanvasTexture | null = null;
  private hintG: Phaser.GameObjects.Graphics | null = null;
  private headG: Phaser.GameObjects.Graphics | null = null;
  private footerG: Phaser.GameObjects.Graphics | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private readonly leaderTexts: (Phaser.GameObjects.Text | null)[] = [null, null, null, null];
  private readonly nameTexts: (Phaser.GameObjects.Text | null)[] = [null, null, null, null];
  private readonly cellSignatures: string[] = new Array<string>(CELL_COUNT).fill("");

  private metrics: BoardMetrics = { left: 0, top: 0, cell: 16 };
  private footer: FooterMetrics = { x: 0, y: 0, w: 0, cellW: 0 };
  private bar: BarMetrics = { x: 0, y: 0, w: 0, h: 0 };
  private captionY = 0;
  private toastY = 0;

  private pointerStart: { x: number; y: number; id: number } | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: PaperIoSceneHooks) {
    super("paper-io");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PaperIoSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
      onToast: (message) => this.showToast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);

    const { width, height } = this.scale;
    this.desk = this.add
      .tileSprite(
        0,
        0,
        width,
        height,
        patternTexture(this, "paper-io-desk", DESK, DESK_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0);
    this.boardG = this.add.graphics();
    this.cellTexture = this.ensureGridTexture();
    this.cellImage =
      this.cellTexture !== null
        ? this.add.image(0, 0, this.cellTexture.key).setOrigin(0, 0)
        : null;
    this.hintG = this.add.graphics();
    this.headG = this.add.graphics();
    this.footerG = this.add.graphics();
    this.toastBox = this.add.graphics();
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(INK), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.captionText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.white)))
      .setOrigin(0.5, 0);

    for (let id = 0; id < 4; id += 1) {
      this.leaderTexts[id] = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(INK)))
        .setOrigin(0, 0.5);
      this.nameTexts[id] = this.add
        .text(0, 0, (PLAYER_NAMES[id] ?? "?").toUpperCase(), {
          ...pixelTextStyle(12, hex(PLAYER_TAG_TEXT[id] ?? INK), { bold: id === 0 }),
          backgroundColor: hex(PLAYER_COLORS[id] ?? VGA.gray),
          padding: { left: 3, right: 3, top: 1, bottom: 1 },
        })
        .setOrigin(0.5, 1);
    }

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.toastTween?.stop();
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
    });

    this.updateCells(true);
    this.drawHeads();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pollPad();
    this.session.update(delta / 1000);
    this.updateCells();
    this.drawHeads();
  }

  /* ------------------------------ public actions ----------------------------- */

  get levelIndex(): number {
    return this.session.levelIndex;
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    if (!this.session.canNavigate(this.session.levelIndex - 1)) return;
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.hideDialogs();
    this.session.newGame();
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatState[key];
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

  cheatAction(action: "time" | "land" | "clear"): void {
    this.session.cheatAction(action);
    this.updateCells();
    this.drawHeads();
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.phase !== "playing") return;
    const cells = this.session.hint();
    if (cells.length === 0) {
      this.showToast("No safe path right now");
      return;
    }
    const graphics = this.hintG;
    if (!graphics) return;
    const { left, top, cell } = this.metrics;
    graphics.clear();
    const size = Math.max(2, Math.round(cell * 0.28));
    for (const index of cells) {
      const x = Math.round(left + ((index % GRID_W) + 0.5) * cell);
      const y = Math.round(top + (((index / GRID_W) | 0) + 0.5) * cell);
      pixelRect(graphics, x - size / 2 - 1, y - size / 2 - 1, size + 2, size + 2, INK);
      pixelRect(graphics, x - size / 2, y - size / 2, size, size, HINT);
    }
    this.hintTween?.stop();
    graphics.setAlpha(1);
    this.hintTween = this.tweens.add({
      targets: graphics,
      alpha: 0.15,
      duration: 220,
      yoyo: true,
      repeat: 3,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => {
        graphics.clear();
        graphics.setAlpha(1);
      },
    });
  }

  private resetView(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.hintG?.clear();
    this.toastTween?.stop();
    this.toastBox?.clear();
    this.toastText?.setAlpha(0);
    this.cellSignatures.fill("");
    this.updateCells(true);
    this.drawHeads();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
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
      else if ((event.code === "Enter" || event.code === "KeyR") && this.shell.isDialogOpen("result")) {
        event.preventDefault();
        const won = this.session.lastResult?.won ?? false;
        if (event.code === "Enter" && won && this.session.canNavigate(this.session.levelIndex + 1)) {
          this.nextLevel();
        } else {
          this.restartLevel();
        }
      }
      return;
    }

    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.steer(3);
        event.preventDefault();
        break;
      case "ArrowDown":
      case "KeyS":
        this.steer(1);
        event.preventDefault();
        break;
      case "ArrowLeft":
      case "KeyA":
        this.steer(2);
        event.preventDefault();
        break;
      case "ArrowRight":
      case "KeyD":
        this.steer(0);
        event.preventDefault();
        break;
      case "KeyR":
        this.restartLevel();
        event.preventDefault();
        break;
      case "KeyI":
        this.hint();
        break;
      case "KeyH":
        this.toggleHelp();
        break;
      case "KeyC":
        this.toggleCheats();
        break;
      case "BracketLeft":
        this.previousLevel();
        break;
      case "BracketRight":
        this.nextLevel();
        break;
      case "Enter":
        if (this.session.phase === "over") {
          event.preventDefault();
          if (this.session.lastResult?.won) this.nextLevel();
          else this.restartLevel();
        }
        break;
      default:
        break;
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerStart = { x: pointer.x, y: pointer.y, id: pointer.id };
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    const start = this.pointerStart;
    this.pointerStart = null;
    if (!start || start.id !== pointer.id) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    const dx = pointer.x - start.x;
    const dy = pointer.y - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 18) {
      if (Math.abs(dx) >= Math.abs(dy)) this.steer(dx > 0 ? 0 : 2);
      else this.steer(dy > 0 ? 1 : 3);
      return;
    }

    const { left, top, cell } = this.metrics;
    const x = Math.floor((pointer.x - left) / cell);
    const y = Math.floor((pointer.y - top) / cell);
    if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return;
    const player = this.session.game?.players[0];
    if (!player) return;
    const ddx = x - player.cx;
    const ddy = y - player.cy;
    if (ddx === 0 && ddy === 0) return;
    if (Math.abs(ddx) >= Math.abs(ddy)) this.steer(ddx > 0 ? 0 : 2);
    else this.steer(ddy > 0 ? 1 : 3);
  }

  private pollPad(): void {
    for (const [control, dir] of PAD_DIRS) {
      if (this.shell.consumePress(0, control)) this.steer(dir);
    }
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private steer(dir: Dir): void {
    this.session.setDirection(dir);
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) this.hideDialogs();
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) this.hideDialogs();
    this.hooks.onCheats();
  }

  private hideDialogs(): void {
    for (const name of ["help", "cheats", "result"]) this.shell.hideDialog(name);
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const reserve = 64;
    const board = Math.max(120, Math.min(width - margin * 2 - 12, height - margin * 2 - reserve));
    const cell = board / GRID_W;
    const left = Math.round((width - board) / 2);
    const top = Math.round((height - reserve - board) / 2);

    this.metrics = { left, top, cell };
    this.desk?.setPosition(0, 0).setSize(width, height);

    this.footer = {
      x: left - 6,
      y: top + board + 10,
      w: board + 12,
      cellW: (board + 12 - 20) / 4,
    };
    this.bar = { x: left - 2, y: this.footer.y + 24, w: board + 4, h: 12 };
    this.captionY = this.footer.y + 44;
    this.toastY = top + 10;

    this.drawBoardFrame(board);
    this.drawFooter();

    this.cellImage?.setPosition(left, top).setDisplaySize(board, board);
    this.captionText?.setPosition(Math.round(width / 2), this.captionY);
    this.toastText?.setPosition(Math.round(width / 2), this.toastY + 13);
    for (let id = 0; id < this.leaderTexts.length; id += 1) {
      this.leaderTexts[id]?.setPosition(
        Math.round(this.footer.x + 4 + id * (this.footer.cellW + 4) + 12),
        this.footer.y + 12,
      );
    }
    this.drawHeads();
  }

  /* -------------------------------- rendering -------------------------------- */

  private drawBoardFrame(board: number): void {
    const graphics = this.boardG;
    if (!graphics) return;
    const { left, top } = this.metrics;
    const x = left - 6;
    const y = top - 6;
    const size = board + 12;
    graphics.clear();
    hardShadow(graphics, x + 2, y + 2, size, size, 3);
    bevelRect(graphics, x, y, size, size, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 3,
    });
    wellRect(graphics, left, top, board, board, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  private drawFooter(): void {
    const graphics = this.footerG;
    if (!graphics) return;
    const { x, y, w, cellW } = this.footer;
    const { x: bx, y: by, w: bw, h: bh } = this.bar;
    graphics.clear();

    bevelRect(graphics, x, y, w, 40, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    for (let id = 0; id < 4; id += 1) {
      const wx = Math.round(x + 4 + id * (cellW + 4));
      wellRect(graphics, wx, y + 4, Math.round(cellW), 16, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
      pixelRect(graphics, wx + 3, y + 9, 6, 6, INK);
      pixelRect(graphics, wx + 4, y + 10, 4, 4, PLAYER_COLORS[id] ?? VGA.gray);
    }

    wellRect(graphics, bx, by, bw, bh, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    const target = Math.max(1, this.session.targetArea);
    const fraction = Math.max(0, Math.min(1, this.session.landShare / target));
    const segments = Math.max(1, Math.floor((bw - 4) / 4));
    const filled = Math.round(fraction * segments);
    const color = fraction >= 1 ? VGA.green : VGA.navy;
    for (let segment = 0; segment < filled; segment += 1) {
      pixelRect(graphics, bx + 2 + segment * 4, by + 2, 3, bh - 4, color);
    }
  }

  private ensureGridTexture(): Phaser.Textures.CanvasTexture | null {
    const key = "paper-io-grid";
    if (this.textures.exists(key)) {
      const existing = this.textures.get(key);
      if (existing instanceof Phaser.Textures.CanvasTexture) {
        existing.setFilter(Phaser.Textures.FilterMode.NEAREST);
        return existing;
      }
    }
    const created = this.textures.createCanvas(key, GRID_W * CELL_PX, GRID_H * CELL_PX);
    created?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    return created;
  }

  /** Visual signature of a cell: trail, owned land with edge mask, or blank. */
  private cellSignature(k: number): string {
    const g = this.session.game;
    if (!g) return "";
    for (const p of g.players) {
      if (p.alive && p.trailSet.has(k)) return `t${p.id}`;
    }
    const owner = g.grid[k] ?? -1;
    if (owner < 0) return "";
    const x = k % GRID_W;
    const y = (k / GRID_W) | 0;
    let edge = 0;
    if (this.foreignCell(g, x, y - 1, owner)) edge |= 1;
    if (this.foreignCell(g, x, y + 1, owner)) edge |= 2;
    if (this.foreignCell(g, x - 1, y, owner)) edge |= 4;
    if (this.foreignCell(g, x + 1, y, owner)) edge |= 8;
    return `o${owner}:${edge}`;
  }

  private foreignCell(g: PaperIoState, x: number, y: number, owner: number): boolean {
    if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return true;
    return (g.grid[idx(x, y)] ?? -1) !== owner;
  }

  private paintCell(ctx: CanvasRenderingContext2D, k: number, signature: string): void {
    const px = (k % GRID_W) * CELL_PX;
    const py = ((k / GRID_W) | 0) * CELL_PX;

    if (signature.startsWith("t")) {
      const id = Number(signature.slice(1));
      ctx.fillStyle = hex(PAPER);
      ctx.fillRect(px, py, CELL_PX, CELL_PX);
      ctx.fillStyle = hex(PLAYER_SHADES[id] ?? VGA.gray);
      for (let dy = 0; dy < CELL_PX; dy += 1) {
        for (let dx = 0; dx < CELL_PX; dx += 1) {
          if ((((dx >> 1) + (dy >> 1)) & 1) === 0) ctx.fillRect(px + dx, py + dy, 1, 1);
        }
      }
      return;
    }

    if (signature.startsWith("o")) {
      const [head, edges] = signature.split(":");
      const owner = Number(head?.slice(1) ?? -1);
      const edge = Number(edges ?? 0);
      ctx.fillStyle = hex(PLAYER_COLORS[owner] ?? VGA.gray);
      ctx.fillRect(px, py, CELL_PX, CELL_PX);
      ctx.fillStyle = hex(PLAYER_SHADES[owner] ?? INK);
      if (edge & 1) ctx.fillRect(px, py, CELL_PX, 1);
      if (edge & 2) ctx.fillRect(px, py + CELL_PX - 1, CELL_PX, 1);
      if (edge & 4) ctx.fillRect(px, py, 1, CELL_PX);
      if (edge & 8) ctx.fillRect(px + CELL_PX - 1, py, 1, CELL_PX);
      return;
    }

    const x = k % GRID_W;
    const y = (k / GRID_W) | 0;
    ctx.fillStyle = hex(PAPER);
    ctx.fillRect(px, py, CELL_PX, CELL_PX);
    if (x % 4 === 0) {
      ctx.fillStyle = hex(PAPER_GRID_MAJOR);
      ctx.fillRect(px, py, 1, CELL_PX);
    }
    if (y % 4 === 0) {
      ctx.fillStyle = hex(PAPER_GRID_MAJOR);
      ctx.fillRect(px, py, CELL_PX, 1);
    }
    ctx.fillStyle = hex(PAPER_GRID);
    ctx.fillRect(px, py, 1, 1);
  }

  private updateCells(force = false): void {
    const texture = this.cellTexture;
    if (!texture) return;
    const ctx = texture.getContext();
    let dirty = false;
    for (let k = 0; k < CELL_COUNT; k += 1) {
      const signature = this.cellSignature(k);
      if (!force && this.cellSignatures[k] === signature) continue;
      this.cellSignatures[k] = signature;
      this.paintCell(ctx, k, signature);
      dirty = true;
    }
    if (dirty) texture.refresh();
  }

  private drawHeads(): void {
    const g = this.session.game;
    const graphics = this.headG;
    if (!g || !graphics) return;
    const { left, top, cell } = this.metrics;
    const scale = Math.max(1, Math.floor(cell / 6));
    graphics.clear();
    for (const p of g.players) {
      const label = this.nameTexts[p.id];
      if (!p.alive || p.hidden) {
        label?.setVisible(false);
        continue;
      }
      const x = Math.round(left + p.x * cell);
      const y = Math.round(top + p.y * cell);
      stampSprite(
        graphics,
        ARROWS[p.dir] ?? ARROW_RIGHT,
        { K: INK, F: PLAYER_COLORS[p.id] ?? VGA.gray },
        x,
        y,
        scale,
      );
      label?.setVisible(true).setPosition(x, Math.round(y - cell * 0.7));
    }
  }

  private showToast(message: string): void {
    const text = this.toastText;
    const box = this.toastBox;
    if (!text || !box) return;
    this.toastTween?.stop();
    const width = Math.max(160, message.length * 8 + 28);
    const height = 26;
    const x = Math.round(this.scale.width / 2 - width / 2);
    const y = this.toastY;
    box.clear();
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
    });
    text.setText(message).setPosition(Math.round(this.scale.width / 2), y + height / 2).setAlpha(1);
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1200,
      duration: 400,
      ease: (t: number) => Math.floor(t * 3) / 3,
      onComplete: () => box.clear(),
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("time", formatTime(this.session.timeLeft));
    this.shell.setChip("land", `${this.session.landShare.toFixed(1)}%`);
    this.shell.setChip("kills", String(this.session.kills));
    this.shell.setChip("best", String(this.session.bestScore));

    const game = this.session.game;
    for (let id = 0; id < this.leaderTexts.length; id += 1) {
      const text = this.leaderTexts[id];
      if (!text) continue;
      const player = game?.players[id];
      const area = game && player ? areaOf(game, player.id) : 0;
      const share = (area / CELL_COUNT) * 100;
      const name = (PLAYER_NAMES[id] ?? "?").toUpperCase();
      text.setText(
        this.footer.cellW < 72 ? `${Math.round(share)}%` : `${name} ${share.toFixed(1)}%`,
      );
      text.setAlpha(player?.alive ? 1 : 0.45);
    }
    this.drawFooter();

    const level = this.session.level;
    const label = levelLabel(this.session.levelIndex);
    const goal = `Goal ${this.session.targetArea}%`;
    this.captionText?.setText(
      this.scale.width < 520
        ? `${label} · ${goal}`
        : `${label} · ${level.name} · ${MODIFIERS[level.mod].label} · ${goal}`,
    );
  }

  private handleResult(result: PaperIoResult): void {
    this.updateCells();
    this.drawHeads();
    this.updateHud();
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(350, () => {
      this.resultTimer = null;
      const actions: DialogAction[] = [];
      const next = result.level + 1;
      if (result.won && this.session.canNavigate(next)) {
        actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
        actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      } else {
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      }

      const lines = [result.reason];
      lines.push(
        `Level ${result.level} · land ${result.land.toFixed(1)}% · kills ${result.kills} · score ${result.score}`,
      );
      if (result.cheated) lines.push("Cheat run: best score and level unlocks were not saved.");
      else if (result.best) lines.push("New best score!");
      if (result.campaignComplete) lines.push("Campaign complete! Endless levels 101+ are next.");

      this.shell.showDialog("result", {
        title: result.title,
        body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
        actions,
      });
    });
  }
}
