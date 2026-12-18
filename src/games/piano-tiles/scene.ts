/*
 * Phaser view for Piano Tiles: a silver OS 9x window over a dithered teal
 * desktop, four ivory key lanes with beveled black slabs falling toward a
 * glowing note line, HUD wells for score/combo/tiles and stepped hit flashes.
 * Rules and the chart live in logic.ts/session.ts; this file only renders and
 * forwards input.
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
  fillPolygon,
  hex,
  integerScale,
  patternTexture,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  CAMPAIGN_LEVELS,
  LANE_KEYS,
  LANES,
  STRIKES,
  TILE_H,
  ZONE_BOT,
  ZONE_CENTER,
  ZONE_TOP,
  clamp,
} from "./logic";
import { type CheatKey, type PianoTilesResult, PianoTilesSession } from "./session";

const C = cartridge("piano-tiles");

const VIEW_W = 320;
const VIEW_H = 480;
const LANE_W = VIEW_W / LANES;

/* OS 9x roles: teal desktop, silver chrome, navy title, ivory piano keys. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  paper: VGA.white,
  ivory: VGA.white,
  ivoryShade: MIX.silverLight,
  ink: VGA.black,
  muted: MIX.inkMuted,
  gray: VGA.gray,
  accent: C.accent,
  rival: C.rival,
  danger: C.danger,
  reward: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
} as const;

const DESKTOP_KEY = "piano-tiles-desktop";

const TITLE_H = 16;
const HUD_Y = 22;
const HUD_H = 32;
const WELL_TOP = 58;
const WELL_LEFT = 2;
const WELL_W = VIEW_W - 4;

/** HUD wells: score, combo, tiles. */
const HUD_WELLS = [
  { x: 4, w: 136 },
  { x: 144, w: 76 },
  { x: 224, w: 92 },
] as const;

/** Horizontal margin of a falling slab inside its lane. */
const TILE_SIDE = 8;
/** Vertical inset of the slab face inside the judged TILE_H span. */
const TILE_INSET = 4;
const FLASH_MS = 260;

/** 12x10 title icon: a tiny ivory keyboard on a navy tile. */
const TITLE_ICON = [
  "NNNNNNNNNNNN",
  "NWWWWWWWWWWN",
  "NWBWWBWWWBWN",
  "NWBWWBWWWBWN",
  "NWBWWBWWWBWN",
  "NWWWWWWWWWWN",
  "NWWWWWWWWWWN",
  "NWWWWWWWWWWN",
  "NWWWWWWWWWWN",
  "NNNNNNNNNNNN",
] as const;

interface LaneFlash {
  lane: number;
  kind: "perfect" | "good" | "wrong";
  /** Remaining milliseconds; the drawing steps through discrete frames. */
  ms: number;
}

export interface PianoTilesSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class PianoTilesScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PianoTilesSceneHooks;
  readonly session: PianoTilesSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private world: Phaser.GameObjects.Container | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private tilesG: Phaser.GameObjects.Graphics | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private scoreValue: Phaser.GameObjects.Text | null = null;
  private comboValue: Phaser.GameObjects.Text | null = null;
  private tilesValue: Phaser.GameObjects.Text | null = null;
  private judgeText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private readonly laneZones: Phaser.GameObjects.Rectangle[] = [];
  private judgeTween: Phaser.Tweens.Tween | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private flash: LaneFlash | null = null;
  private lastStatus = "";

  private readonly handleVisibility = (): void => {
    if (document.hidden && !this.session.over && !this.shell.isPaused()) {
      this.shell.setPaused(true);
    }
  };

  constructor(shell: GameShell, hooks: PianoTilesSceneHooks) {
    super("piano-tiles");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PianoTilesSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
    this.boardG = this.add.graphics();
    this.tilesG = this.add.graphics();

    const title = this.add
      .text(
        22,
        2 + Math.floor(TITLE_H / 2),
        "PIANO.EXE",
        pixelTextStyle(12, hex(COL.titleInk), { bold: true }),
      )
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(VIEW_W - 6, 2 + Math.floor(TITLE_H / 2), "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    this.add
      .text(HUD_WELLS[0].x + 4, HUD_Y + 2, "SCORE", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0);
    this.add
      .text(HUD_WELLS[1].x + 4, HUD_Y + 2, "COMBO", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0);
    this.add
      .text(HUD_WELLS[2].x + 4, HUD_Y + 2, "TILES", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0);
    this.scoreValue = this.add
      .text(HUD_WELLS[0].x + 4, HUD_Y + 13, "0", pixelTextStyle(14, hex(COL.ink), { family: "display" }))
      .setOrigin(0, 0);
    this.comboValue = this.add
      .text(HUD_WELLS[1].x + 4, HUD_Y + 13, "0", pixelTextStyle(14, hex(COL.ink), { family: "display" }))
      .setOrigin(0, 0);
    this.tilesValue = this.add
      .text(HUD_WELLS[2].x + 4, HUD_Y + 13, "0/0", pixelTextStyle(14, hex(COL.ink), { family: "display" }))
      .setOrigin(0, 0);

    const laneLetters = LANE_KEYS.map((key, lane) =>
      this.add
        .text(
          lane * LANE_W + LANE_W / 2,
          VIEW_H - 13,
          key,
          pixelTextStyle(12, hex(COL.muted), { bold: true }),
        )
        .setOrigin(0.5),
    );

    this.judgeText = this.add
      .text(VIEW_W / 2, 252, "", {
        ...pixelTextStyle(24, hex(VGA.yellow), { family: "display" }),
        backgroundColor: hex(COL.title),
        padding: { left: 8, right: 8, top: 2, bottom: 2 },
      })
      .setOrigin(0.5)
      .setAlpha(0);
    this.toastText = this.add
      .text(VIEW_W / 2, 150, "", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(COL.title),
        padding: { left: 8, right: 8, top: 4, bottom: 4 },
        align: "center",
        wordWrap: { width: VIEW_W - 48 },
      })
      .setOrigin(0.5)
      .setAlpha(0);

    this.world = this.add.container(0, 0, [
      this.boardG,
      ...laneLetters,
      this.tilesG,
      this.judgeText,
      this.toastText,
      title,
      this.titleMeta,
      this.scoreValue,
      this.comboValue,
      this.tilesValue,
    ]);

    for (let lane = 0; lane < LANES; lane += 1) {
      const zone = this.add
        .rectangle(lane * LANE_W + LANE_W / 2, VIEW_H / 2, LANE_W, VIEW_H, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.pressLane(lane));
      this.laneZones.push(zone);
      this.world.add(zone);
    }

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    document.addEventListener("visibilitychange", this.handleVisibility);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      document.removeEventListener("visibilitychange", this.handleVisibility);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.cancelResult();
      this.judgeTween?.remove();
      this.toastTween?.remove();
    });

    this.updateHud();
    this.renderDynamic();
    this.toast(`Level ${this.session.levelIndex}`);
  }

  update(_time: number, delta: number): void {
    const frozen = this.isFrozen();
    this.session.setFrozen(frozen);
    this.pollPad(frozen);
    if (!frozen) this.session.tick(Math.min(Math.max(0, delta), 50) / 1000);
    this.stepFlash(Math.max(0, delta));
    this.renderDynamic();

    const status = this.session.over
      ? "Finished"
      : frozen
        ? "Paused"
        : this.session.simT > 0
          ? "Playing"
          : "Ready";
    if (status !== this.lastStatus) {
      this.lastStatus = status;
      this.updateHud();
    }
  }

  /* ------------------------------ public actions ----------------------------- */

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    this.updateHud();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.restart();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelResult();
    this.session.newGame();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    if (!this.session.next()) {
      this.session.restart();
    }
    this.resetView();
  }

  goLevel(delta: number): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    if (!this.session.goTo(this.session.levelIndex + delta)) return;
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, ${CAMPAIGN_LEVELS + 1}+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  toggleMode(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.toggleMode();
    this.resetView();
  }

  get mode(): "solo" | "bot" {
    return this.session.mode;
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  cheatWin(): void {
    this.session.forceWin();
  }

  private resetView(): void {
    this.lastStatus = "";
    this.flash = null;
    this.renderDynamic();
    this.updateHud();
    this.toast(`Level ${this.session.levelIndex}`);
  }

  /* --------------------------------- input ---------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }

    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (this.shell.isPaused()) return;
    if (event.code === "BracketLeft") {
      event.preventDefault();
      this.goLevel(-1);
      return;
    }
    if (event.code === "BracketRight") {
      event.preventDefault();
      this.goLevel(1);
      return;
    }
    if (event.code === "KeyV") {
      event.preventDefault();
      this.toggleMode();
      return;
    }
    if (this.isFrozen()) return;

    const lane = LANE_KEYS.findIndex((key) => event.code === `Key${key}`);
    if (lane >= 0) {
      event.preventDefault();
      this.pressLane(lane);
      return;
    }
    if (event.code === "Space" || event.code === "Enter") {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.tagName === "BUTTON") return;
      event.preventDefault();
      if (this.session.over) {
        if (this.session.result?.cleared) this.nextLevel();
        else this.restartLevel();
      } else {
        this.shell.togglePause();
      }
    }
  }

  private pressLane(lane: number): void {
    if (this.isFrozen()) return;
    const outcome = this.session.tap(lane, 0);
    if (outcome === "perfect") {
      this.flash = { lane, kind: "perfect", ms: FLASH_MS };
      this.flashJudge("PERFECT", VGA.yellow);
    } else if (outcome === "good") {
      this.flash = { lane, kind: "good", ms: FLASH_MS };
      this.flashJudge("GOOD", VGA.lime);
    } else if (outcome === "wrong") {
      this.flash = { lane, kind: "wrong", ms: FLASH_MS };
      this.flashJudge("MISS", VGA.red);
    }
  }

  private pollPad(frozen: boolean): void {
    for (let lane = 0; lane < LANES; lane += 1) {
      const pressed = this.shell.consumePress(0, `lane${lane}`);
      if (pressed && !frozen) this.pressLane(lane);
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 12;
    const topReserve = 10;
    // The touch pad is an overlay on the bottom of the stage.
    const bottomReserve = 92;
    const availableW = Math.max(160, width - margin * 2);
    const availableH = Math.max(200, height - topReserve - bottomReserve);
    const raw = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.2, 2.4);
    // Pixel art scales by whole steps so every source pixel stays square.
    const scale = integerScale(raw);
    const originX = Math.round((width - VIEW_W * scale) / 2);
    const originY = Math.round(topReserve + Math.max(0, (availableH - VIEW_H * scale) / 2));
    this.desktop?.setPosition(0, 0).setSize(width, height);
    this.world?.setPosition(originX, originY);
    this.world?.setScale(scale);
    this.renderStatic();
    this.renderDynamic();
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderStatic(): void {
    const g = this.boardG;
    if (!g) return;
    g.clear();

    // Maximised application window: silver chrome with a double bevel.
    bevelRect(g, 0, 0, VIEW_W, VIEW_H, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, 2, 2, VIEW_W - 4, VIEW_H - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    // Navy title bar with a stamped keyboard and a groove underneath.
    pixelRect(g, 2, 2, VIEW_W - 4, TITLE_H, COL.title);
    pixelRect(g, 2, 2 + TITLE_H - 1, VIEW_W - 4, 1, COL.titleDeep);
    pixelRect(g, 2, 2 + TITLE_H, VIEW_W - 4, 1, COL.frameDark);
    pixelRect(g, 2, 2 + TITLE_H + 1, VIEW_W - 4, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      { W: VGA.white, B: VGA.black, N: COL.title },
      12,
      2 + Math.floor(TITLE_H / 2),
      1,
    );

    // HUD wells for score, combo and tiles.
    for (const well of HUD_WELLS) {
      wellRect(g, well.x, HUD_Y, well.w, HUD_H, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // Key well: a sunken ivory keyboard with black seams.
    wellRect(g, WELL_LEFT, WELL_TOP, WELL_W, VIEW_H - WELL_TOP - 2, COL.ivory, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    const innerX = WELL_LEFT + 2;
    const innerY = WELL_TOP + 2;
    const innerW = WELL_W - 4;
    const innerH = VIEW_H - 2 - innerY;

    // The judge zone is a subtle dither, never a gradient.
    ditherFill(
      g,
      innerX,
      ZONE_TOP,
      innerW,
      ZONE_BOT - ZONE_TOP,
      COL.ivory,
      COL.ivoryShade,
      DITHER.check25,
      4,
    );
    for (let x = innerX; x < innerX + innerW; x += 8) {
      pixelRect(g, x, ZONE_TOP, 4, 1, COL.gray);
    }

    // Lane seams: dark groove with an ivory highlight.
    for (let lane = 1; lane < LANES; lane += 1) {
      const x = lane * LANE_W;
      pixelRect(g, x - 1, innerY, 1, innerH, COL.muted);
      pixelRect(g, x, innerY, 1, innerH, COL.gray);
      pixelRect(g, x + 1, innerY, 1, innerH, COL.frameLight);
    }

    // Shaded foot of the keys.
    ditherFill(g, innerX, VIEW_H - 14, innerW, 12, COL.ivory, COL.ivoryShade, DITHER.check50, 4);
  }

  private renderDynamic(): void {
    const g = this.tilesG;
    if (!g) return;
    g.clear();
    const session = this.session;

    /* Tiles-well progress: segmented bar under the counter. */
    const ratio = session.chart.length > 0 ? session.resolved / session.chart.length : 0;
    const barX = HUD_WELLS[2].x + 4;
    const barY = HUD_Y + 28;
    const barW = HUD_WELLS[2].w - 8;
    pixelRect(g, barX, barY, barW, 3, MIX.silverLight);
    const segments = Math.floor(barW / 4);
    const filled = Math.round(ratio * segments);
    for (let i = 0; i < filled; i += 1) {
      pixelRect(g, barX + i * 4, barY, 3, 3, ratio >= 1 ? COL.ok : COL.title);
    }

    this.drawNoteLine(g);

    /* Falling tiles, clipped to the key well. */
    const hint = session.cheats.hint ? session.hintTile() : null;
    for (const tile of session.tiles) {
      if (tile.done === "gone" || tile.y > VIEW_H + 10) continue;
      const x = tile.lane * LANE_W + TILE_SIDE;
      const w = LANE_W - TILE_SIDE * 2;
      const top = Math.max(tile.y + TILE_INSET, WELL_TOP + 2);
      const bottom = Math.min(tile.y + TILE_H - TILE_INSET, VIEW_H - 2);
      if (bottom <= top) continue;
      if (tile.done === "hit") {
        this.drawHitTile(g, x, top, w, bottom - top);
      } else {
        this.drawTile(g, x, top, w, bottom - top, tile.owner === 0, tile.y + TILE_INSET >= WELL_TOP + 2);
      }
      if (hint && hint.i === tile.i) this.drawBrackets(g, x, top, w, bottom - top, COL.reward);
    }

    this.drawLaneFlash(g);
    this.drawStrikes(g);
  }

  /** Glowing pixel bar across the hit line, with a stepped two-frame pulse. */
  private drawNoteLine(g: Phaser.GameObjects.Graphics): void {
    const y = ZONE_CENTER;
    const on = Math.floor(this.session.simT * 8) % 2 === 0;
    const halo = on ? DITHER.check50 : DITHER.check25;
    ditherFill(g, 4, y - 14, VIEW_W - 8, 14, VGA.white, VGA.yellow, halo, 4);
    ditherFill(g, 4, y + 8, VIEW_W - 8, 14, VGA.white, VGA.yellow, halo, 4);
    pixelRect(g, 4, y - 4, VIEW_W - 8, 12, VGA.olive);
    pixelRect(g, 4, y - 4, VIEW_W - 8, 2, VGA.yellow);
    pixelRect(g, 4, y + 6, VIEW_W - 8, 2, VGA.yellow);
    pixelRect(g, 4, y, VIEW_W - 8, 4, on ? VGA.white : VGA.yellow);
    const leftCap: Array<[number, number]> = [
      [4, y - 8],
      [14, y + 2],
      [4, y + 12],
    ];
    const rightCap: Array<[number, number]> = [
      [VIEW_W - 4, y - 8],
      [VIEW_W - 14, y + 2],
      [VIEW_W - 4, y + 12],
    ];
    fillPolygon(g, leftCap, COL.title);
    fillPolygon(g, rightCap, COL.title);
  }

  /** One beveled black slab with an ivory key edge (bot slabs are navy). */
  private drawTile(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    mine: boolean,
    showEdge: boolean,
  ): void {
    const base = mine ? VGA.black : VGA.navy;
    const light = mine ? MIX.inkMuted : VGA.blue;
    const dark = mine ? MIX.deepGray : MIX.deepNavy;
    const edge = mine ? VGA.white : VGA.cyan;
    const edgeShade = mine ? MIX.silverLight : VGA.blue;

    pixelRect(g, x, y, w, h, base);
    pixelRect(g, x, y, 1, h, light);
    pixelRect(g, x + w - 1, y, 1, h, dark);
    pixelRect(g, x, y + h - 1, w, 1, dark);
    if (showEdge && h > 8) {
      pixelRect(g, x, y, w, 5, edge);
      pixelRect(g, x, y + 5, w, 1, edgeShade);
    }
    if (h > 20) pixelRect(g, x + 3, y + 9, w - 6, 1, dark);
  }

  /** A resolved slab: stepped white/yellow flash instead of a fading ghost. */
  private drawHitTile(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    pixelRect(g, x, y, w, h, VGA.white);
    ditherFill(g, x, y, w, h, VGA.white, VGA.yellow, DITHER.check50, 3);
    pixelRect(g, x, y, w, 2, VGA.yellow);
    pixelRect(g, x, y + h - 2, w, 2, VGA.olive);
  }

  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const t = 3;
    const len = 12;
    const o = 3;
    const x0 = x - o;
    const y0 = y - o;
    const x1 = x + w + o;
    const y1 = y + h + o;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  /** Stepped white/yellow (or maroon/red) flash on the tapped lane. */
  private drawLaneFlash(g: Phaser.GameObjects.Graphics): void {
    const flash = this.flash;
    if (!flash || flash.ms <= 0) return;
    const x = flash.lane * LANE_W + 2;
    const w = LANE_W - 4;
    const y = ZONE_CENTER - 22;
    const h = 44;
    const good = flash.kind !== "wrong";
    const base = good ? VGA.white : VGA.maroon;
    const alt = good ? VGA.yellow : VGA.red;
    if (flash.ms > 170) {
      pixelRect(g, x, y, w, h, base);
      pixelRect(g, x, y, w, 4, alt);
      pixelRect(g, x, y + h - 4, w, 4, alt);
    } else if (flash.ms > 90) {
      ditherFill(g, x, y, w, h, base, alt, DITHER.check50, 4);
    } else {
      ditherFill(g, x, y, w, h, base, alt, DITHER.check25, 4);
    }
  }

  private drawStrikes(g: Phaser.GameObjects.Graphics): void {
    const session = this.session;
    const me = session.players[0];
    for (let i = 0; i < STRIKES; i += 1) {
      this.drawStrike(g, 8 + i * 15, WELL_TOP + 7, i < me.strikes);
    }
    if (session.mode !== "bot") return;
    const bot = session.players[1];
    for (let i = 0; i < STRIKES; i += 1) {
      this.drawStrike(g, VIEW_W - 20 - i * 15, WELL_TOP + 7, i < bot.strikes);
    }
  }

  /** One life lamp: a sunken empty socket or a raised red square with an X. */
  private drawStrike(g: Phaser.GameObjects.Graphics, x: number, y: number, struck: boolean): void {
    if (struck) {
      pixelRect(g, x, y, 12, 12, VGA.red);
      pixelRect(g, x, y, 12, 1, VGA.white);
      pixelRect(g, x, y, 1, 12, VGA.white);
      pixelRect(g, x, y + 11, 12, 1, MIX.deepMaroon);
      pixelRect(g, x + 11, y, 1, 12, MIX.deepMaroon);
      pixelLine(g, x + 3, y + 3, x + 8, y + 8, VGA.white, 2);
      pixelLine(g, x + 8, y + 3, x + 3, y + 8, VGA.white, 2);
      return;
    }
    pixelRect(g, x, y, 12, 12, MIX.deepGray);
    pixelRect(g, x, y, 12, 1, VGA.black);
    pixelRect(g, x, y, 1, 12, VGA.black);
    pixelRect(g, x, y + 11, 12, 1, VGA.gray);
    pixelRect(g, x + 11, y, 1, 12, VGA.gray);
    pixelRect(g, x + 4, y + 4, 4, 4, VGA.gray);
  }

  /* -------------------------------- effects ---------------------------------- */

  private stepFlash(delta: number): void {
    if (!this.flash) return;
    this.flash.ms = Math.max(0, this.flash.ms - delta);
  }

  private flashJudge(text: string, color: number): void {
    const node = this.judgeText;
    if (!node) return;
    this.judgeTween?.remove();
    node.setText(text).setColor(hex(color)).setAlpha(1).setY(252).setScale(1);
    this.judgeTween = this.tweens.add({
      targets: node,
      alpha: 0,
      y: 240,
      duration: 480,
      ease: steppedEase,
    });
  }

  private toast(message: string): void {
    const node = this.toastText;
    if (!node) return;
    this.toastTween?.remove();
    node.setText(message).setAlpha(1);
    this.toastTween = this.tweens.add({
      targets: node,
      alpha: 0,
      delay: 900,
      duration: 300,
      ease: steppedEase,
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const me = session.players[0];
    const opponent = session.players[1];
    const status = session.over
      ? "Finished"
      : this.shell.isPaused() || this.shell.isDialogOpen()
        ? "Paused"
        : session.simT > 0
          ? "Playing"
          : "Ready";
    const levelLabel =
      session.levelIndex > CAMPAIGN_LEVELS
        ? `Endless ${session.levelIndex}`
        : `${session.levelIndex}/${CAMPAIGN_LEVELS}`;
    this.shell.setChip("status", status);
    this.shell.setChip("level", `${session.mode === "bot" ? "VS" : "Solo"} \u00b7 ${levelLabel}`);
    this.shell.setChip("score", String(me.score));
    this.shell.setChip("combo", String(me.combo));
    this.shell.setChip("tiles", `${session.resolved}/${session.chart.length}`);
    this.shell.setChip(
      "bot",
      session.mode === "bot" ? `${opponent.score} \u00b7 ${opponent.strikes} miss` : "-",
    );
    this.shell.setChip("best", String(session.bestScore));

    this.titleMeta?.setText(`${session.mode === "bot" ? "VS" : "SOLO"} \u00b7 ${levelLabel}`);
    this.scoreValue?.setText(String(me.score));
    this.comboValue
      ?.setText(String(me.combo))
      .setColor(hex(me.combo >= 20 ? VGA.maroon : me.combo >= 10 ? VGA.olive : COL.ink));
    this.tilesValue?.setText(`${session.resolved}/${session.chart.length}`);
  }

  private handleResult(result: PianoTilesResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      this.showResult(result);
    });
  }

  private showResult(result: PianoTilesResult): void {
    const win = result.winner === 0;
    const title =
      result.reason === "cheat"
        ? "Won with cheat"
        : result.mode === "solo"
          ? win
            ? `Level ${result.level} clear!`
            : `Level ${result.level} failed`
          : result.winner === -1
            ? "Draw"
            : win
              ? "You win!"
              : "Bot wins";

    const lines: string[] = [];
    if (result.reason === "strikes") {
      lines.push(`3 misses ended the song. Target ${result.targetScore}.`);
    } else if (result.reason === "cheat") {
      lines.push("Instant win cheat.");
    } else if (result.mode === "solo") {
      const accuracy = Math.round((result.players[0].hits / Math.max(1, result.song)) * 100);
      lines.push(`Score ${result.players[0].score}/${result.targetScore} - accuracy ${accuracy}%.`);
    } else {
      const [you, bot] = result.players;
      lines.push(`You ${you.score} - Bot ${bot.score}. Target ${result.targetScore}.`);
    }
    lines.push(
      `Perfect ${result.players[0].perfect}, good ${result.players[0].good}, miss ${result.players[0].misses} - best combo ${result.players[0].maxCombo}.`,
    );
    if (result.mode === "bot") {
      lines.push(
        `Bot: perfect ${result.players[1].perfect}, good ${result.players[1].good}, miss ${result.players[1].misses}.`,
      );
    }
    if (result.cheated) lines.push("Cheat run: best score and campaign progress were not saved.");
    else if (result.newBest) lines.push("New best score!");
    lines.push(
      `Best ${this.session.bestScore} - unlocked ${Math.min(this.session.unlocked, CAMPAIGN_LEVELS + 9999)}.`,
    );

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.cleared) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({
        label: "Try again",
        variant: "primary",
        onClick: () => this.restartLevel(),
      });
    }

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}

function steppedEase(t: number): number {
  return Math.floor(t * 5) / 5;
}
