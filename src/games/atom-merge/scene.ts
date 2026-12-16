/*
 * Phaser view for atom-merge: the OS 9x merge lab. A silver application window
 * holds a sunken black well with grid seams and an overflow ceiling, chunky
 * beveled atom orbs in VGA element colours, a dashed drop guide, stepped merge
 * rings and shards. All rules live in logic.ts/session.ts; this file only
 * draws them and wires input.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import {
  ARENA,
  DESIGN_HEIGHT,
  DESIGN_WIDTH,
  type Atom,
  clampAim,
  elementAt,
  labelSize,
} from "./logic";
import { AtomMergeSession, type AtomMergeResult } from "./session";
import { CAMPAIGN_LEVELS } from "./levels";

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const C = cartridge("atom-merge");
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = C.ink;
const PAPER = C.paper;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WELL_FILL = VGA.black;
const GRID = MIX.deepGray;
const GRID_MAJOR = MIX.inkMuted;
const HAZARD = VGA.red;
const HAZARD_DEEP = VGA.maroon;
const AIM = C.accent;
const HINT = C.reward;

/* Design-space geometry: the window frame and the well it contains. */
const WIN = { x: 4, y: 4, w: 512, h: 412 } as const;
const PLAY = { x: 8, y: 8, w: 504, h: 404 } as const;
const SCORE_PLATE = { x: 14, y: 8, w: 140, h: 20 } as const;
const NEXT_PLATE = { x: 366, y: 8, w: 140, h: 20 } as const;
const TITLE_TAG = { x: 190, y: 8, w: 140, h: 16 } as const;
const GRID_STEP = 50;
const DESKTOP_KEY = "atom-merge-desk";

export interface AtomMergeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface AtomNode {
  container: Phaser.GameObjects.Container;
  el: number;
}

interface OrbSkin {
  base: number;
  light: number;
  dark: number;
  ink: number;
}

const DEFAULT_SKIN: OrbSkin = {
  base: VGA.silver,
  light: VGA.white,
  dark: MIX.inkMuted,
  ink: VGA.black,
};

/** VGA element faces: face, highlight, shade and a readable symbol ink. */
const ORB_SKINS: readonly OrbSkin[] = [
  { base: VGA.red, light: VGA.yellow, dark: VGA.maroon, ink: VGA.white },
  { base: VGA.yellow, light: VGA.white, dark: VGA.olive, ink: VGA.black },
  { base: VGA.lime, light: VGA.white, dark: VGA.green, ink: VGA.black },
  { base: VGA.cyan, light: VGA.white, dark: VGA.teal, ink: VGA.black },
  { base: VGA.blue, light: VGA.cyan, dark: VGA.navy, ink: VGA.white },
  { base: VGA.magenta, light: VGA.white, dark: VGA.purple, ink: VGA.white },
];

const LABEL_STEPS: readonly PixelTextSize[] = [12, 14, 16, 24, 32];

/** 7x7 atom mark for the navy title tag. */
const ATOM_ICON = [
  "C.....C",
  ".C...C.",
  "..C.C..",
  "...Y...",
  "..C.C..",
  ".C...C.",
  "C.....C",
] as const;

function orbSkin(el: number): OrbSkin {
  return ORB_SKINS[el] ?? DEFAULT_SKIN;
}

/** Snap the legacy label size onto the tested pixel-font steps. */
function atomLabelSize(el: number): PixelTextSize {
  const want = labelSize(elementAt(el));
  let best = LABEL_STEPS[0] ?? 12;
  for (const step of LABEL_STEPS) {
    if (Math.abs(step - want) <= Math.abs(best - want)) best = step;
  }
  return best;
}

/** Stepped ease: retro motion lands on discrete frames, not curves. */
function steppedEase(t: number): number {
  return Math.floor(t * 4) / 4;
}

/**
 * Chunky beveled orb: dark rim, element face, light top-left rim, shaded
 * bottom-right rim and a 2px specular dot. Drawn around (0, 0).
 */
function drawOrb(g: Phaser.GameObjects.Graphics, radius: number, skin: OrbSkin): void {
  const r = Math.max(4, Math.round(radius));
  pixelEllipse(g, 0, 0, r, r, skin.dark);
  pixelEllipse(g, 0, 0, r - 1, r - 1, skin.base);
  const inner = r - 1;
  for (let dy = -inner; dy <= inner; dy += 1) {
    const span = Math.floor(inner * Math.sqrt(Math.max(0, 1 - (dy * dy) / (inner * inner))));
    if (dy <= 0) {
      const w = Math.min(dy > -inner / 2 ? 3 : 2, span * 2 + 1);
      pixelRect(g, -span, dy, w, 1, skin.light);
    }
    if (dy >= 0) {
      const w = Math.min(dy < inner / 2 ? 3 : 2, span * 2 + 1);
      pixelRect(g, span - w + 1, dy, w, 1, skin.dark);
    }
  }
  if (r >= 8) {
    const dot = Math.max(2, Math.floor(r / 5));
    pixelRect(g, -Math.floor(r / 2) - 1, -Math.floor(r / 2) - 1, dot, dot, VGA.white);
  }
}

function drawPaperPlate(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  bevelRect(g, x, y, width, height, {
    fill: CHROME,
    light: CHROME_LIGHT,
    dark: CHROME_DARK,
    thickness: 2,
  });
  wellRect(g, x + 2, y + 2, width - 4, height - 4, PAPER, { thickness: 1 });
}

/** Phaser view for atom-merge; all rules live in logic.ts/session.ts. */
export class AtomMergeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: AtomMergeSceneHooks;
  private readonly session: AtomMergeSession;
  private root: Phaser.GameObjects.Container | null = null;
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private atomsLayer: Phaser.GameObjects.Container | null = null;
  private dropper: Phaser.GameObjects.Container | null = null;
  private dropperOrb: Phaser.GameObjects.Graphics | null = null;
  private dropperLabel: Phaser.GameObjects.Text | null = null;
  private guide: Phaser.GameObjects.Graphics | null = null;
  private hintMark: Phaser.GameObjects.Container | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private scoreText: Phaser.GameObjects.Text | null = null;
  private levelText: Phaser.GameObjects.Text | null = null;
  private nextOrb: Phaser.GameObjects.Graphics | null = null;
  private nextSymbol: Phaser.GameObjects.Text | null = null;
  private readonly atomNodes = new Map<number, AtomNode>();
  private aimX = DESIGN_WIDTH / 2;
  private shownEl = -1;
  private shownNext = -1;
  private pointerAiming = false;
  private scaleFactor = 1;
  private offX = 0;
  private offY = 0;

  constructor(shell: GameShell, hooks: AtomMergeSceneHooks) {
    super("atom-merge");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new AtomMergeSession({
      onEnd: (result) => this.handleEnd(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESKTOP_KEY, DESK, DESK_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.root = this.add.container(0, 0);
    const arena = this.add.graphics();
    this.drawArena(arena);
    this.root.add(arena);
    this.buildHud();

    this.guide = this.add.graphics();
    this.root.add(this.guide);

    this.atomsLayer = this.add.container(0, 0);
    this.root.add(this.atomsLayer);

    this.buildDropper();
    this.buildHintMark();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.stopHint();
      this.input.keyboard?.removeAllListeners();
      this.input.removeAllListeners();
    });

    this.updateHud();
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.032);
    const blocked = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!blocked) this.session.tick(dt);
    this.pollPad(blocked);
    this.syncAtoms(time);
    this.syncDropper();
  }

  /* ------------------------------ lifecycle -------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.stopHint();
    this.session.restart();
    this.resetVisuals();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.stopHint();
    this.session.next();
    this.resetVisuals();
  }

  /* ------------------------------ cheats ----------------------------------- */

  cheatState(): { override: number | null; lowGrav: boolean; shield: boolean } {
    return { override: this.session.override, lowGrav: this.session.lowGrav, shield: this.session.shield };
  }

  setNextElement(el: number): void {
    this.session.setOverride(el);
  }

  toggleLowGravity(): void {
    this.session.toggleLowGravity();
  }

  toggleShield(): void {
    this.session.toggleShield();
  }

  clearAboveLine(): void {
    this.session.clearAboveLine();
  }

  clearArena(): void {
    this.session.clearArena();
  }

  winNow(): void {
    this.session.winNow();
  }

  showHint(): void {
    if (!this.guardInput() || !this.session.playing) return;
    const x = this.session.hintX();
    this.stopHint();
    if (x === null) {
      this.pulseDropper();
      return;
    }
    this.session.markHint();
    const mark = this.hintMark;
    if (!mark) return;
    const radius = elementAt(this.session.currentEl).radius;
    mark.setVisible(true).setAlpha(1).setPosition(clampAim(x, radius), ARENA.dropY + 30);
    this.hintTween = this.tweens.add({
      targets: mark,
      alpha: 0.3,
      duration: 260,
      yoyo: true,
      repeat: 5,
      ease: steppedEase,
    });
    this.hintTimer = this.time.delayedCall(3200, () => this.stopHint());
  }

  /* ------------------------------ rendering -------------------------------- */

  private drawArena(graphics: Phaser.GameObjects.Graphics): void {
    graphics.clear();

    // Silver application window with a hard, unblurred shadow.
    hardShadow(graphics, WIN.x, WIN.y, WIN.w, WIN.h, 3);
    bevelRect(graphics, WIN.x, WIN.y, WIN.w, WIN.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(graphics, WIN.x + 2, WIN.y + 2, WIN.w - 4, WIN.h - 4, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    // The merge board: a sunken black well whose inner bevel is the arena wall.
    wellRect(graphics, PLAY.x, PLAY.y, PLAY.w, PLAY.h, WELL_FILL, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Overflow ceiling: quarter-tone maroon dither above the danger line.
    ditherFill(
      graphics,
      ARENA.left,
      PLAY.y + 2,
      ARENA.right - ARENA.left,
      ARENA.dangerY - PLAY.y - 2,
      WELL_FILL,
      MIX.deepMaroon,
      DITHER.check25,
      4,
    );

    // Grid seams on the well floor, a heavier seam every other row/column.
    for (let i = 1; i * GRID_STEP < ARENA.width; i += 1) {
      const x = ARENA.left + i * GRID_STEP;
      if (x >= ARENA.right) break;
      pixelRect(graphics, x, PLAY.y + 2, 1, PLAY.h - 4, i % 2 === 0 ? GRID_MAJOR : GRID);
    }
    for (let i = 1; i * GRID_STEP < ARENA.height; i += 1) {
      const y = PLAY.y + 2 + i * GRID_STEP;
      if (y >= ARENA.floor) break;
      pixelRect(graphics, ARENA.left, y, ARENA.right - ARENA.left, 1, i % 2 === 0 ? GRID_MAJOR : GRID);
    }

    // Overflow line: a hazard stripe at the exact danger height.
    const lineY = ARENA.dangerY - 1;
    for (let x = ARENA.left; x < ARENA.right; x += 12) {
      pixelRect(graphics, x, lineY, Math.min(8, ARENA.right - x), 3, HAZARD);
      const rest = Math.min(4, ARENA.right - x - 8);
      if (rest > 0) pixelRect(graphics, x + 8, lineY, rest, 3, HAZARD_DEEP);
    }
    pixelRect(graphics, ARENA.left, lineY + 3, ARENA.right - ARENA.left, 1, MIX.deepMaroon);

    // Floor seam under the resting atoms.
    pixelRect(graphics, ARENA.left, ARENA.floor - 1, ARENA.right - ARENA.left, 1, GRID_MAJOR);

    // HUD plates: paper wells for score and next, navy tag for the title.
    drawPaperPlate(graphics, SCORE_PLATE.x, SCORE_PLATE.y, SCORE_PLATE.w, SCORE_PLATE.h);
    drawPaperPlate(graphics, NEXT_PLATE.x, NEXT_PLATE.y, NEXT_PLATE.w, NEXT_PLATE.h);
    pixelRect(graphics, TITLE_TAG.x, TITLE_TAG.y, TITLE_TAG.w, TITLE_TAG.h, TITLE);
    pixelRect(graphics, TITLE_TAG.x, TITLE_TAG.y + TITLE_TAG.h - 1, TITLE_TAG.w, 1, TITLE_DEEP);
    stampSprite(
      graphics,
      ATOM_ICON,
      { C: VGA.cyan, Y: VGA.yellow },
      TITLE_TAG.x + 8,
      TITLE_TAG.y + TITLE_TAG.h / 2,
      1,
    );
  }

  private buildHud(): void {
    const label = (x: number, y: number, text: string): Phaser.GameObjects.Text => {
      const node = this.add
        .text(x, y, text, pixelTextStyle(12, hex(MUTED), { bold: true }))
        .setOrigin(0, 0.5);
      this.root?.add(node);
      return node;
    };

    label(SCORE_PLATE.x + 5, SCORE_PLATE.y + SCORE_PLATE.h / 2, "SCORE");
    this.scoreText = this.add
      .text(SCORE_PLATE.x + SCORE_PLATE.w - 5, SCORE_PLATE.y + SCORE_PLATE.h / 2 - 1, "000000", pixelTextStyle(14, hex(INK), { family: "display" }))
      .setOrigin(1, 0.5);
    this.root?.add(this.scoreText);

    label(NEXT_PLATE.x + 5, NEXT_PLATE.y + NEXT_PLATE.h / 2, "NEXT");
    this.nextOrb = this.add.graphics();
    this.nextOrb.setPosition(NEXT_PLATE.x + 86, NEXT_PLATE.y + NEXT_PLATE.h / 2);
    this.root?.add(this.nextOrb);
    this.nextSymbol = this.add
      .text(NEXT_PLATE.x + 98, NEXT_PLATE.y + NEXT_PLATE.h / 2 - 1, "H", pixelTextStyle(14, hex(INK), { family: "display" }))
      .setOrigin(0, 0.5);
    this.root?.add(this.nextSymbol);

    const titleText = this.add
      .text(TITLE_TAG.x + 16, TITLE_TAG.y + TITLE_TAG.h / 2, "ATOM.EXE", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5);
    this.root?.add(titleText);
    this.levelText = this.add
      .text(TITLE_TAG.x + TITLE_TAG.w - 5, TITLE_TAG.y + TITLE_TAG.h / 2, "LV 1", pixelTextStyle(12, hex(VGA.yellow), { bold: true }))
      .setOrigin(1, 0.5);
    this.root?.add(this.levelText);

    const overflow = this.add
      .text(ARENA.right - 4, ARENA.dangerY + 6, "OVERFLOW", pixelTextStyle(12, hex(HAZARD), { bold: true }))
      .setOrigin(1, 0);
    this.root?.add(overflow);
  }

  private buildDropper(): void {
    this.dropperOrb = this.add.graphics();
    this.dropperLabel = this.add
      .text(0, 1, "H", pixelTextStyle(14, hex(VGA.black), { family: "display" }))
      .setOrigin(0.5);
    this.dropper = this.add.container(0, ARENA.dropY, [this.dropperOrb, this.dropperLabel]);
    this.root?.add(this.dropper);
  }

  private buildHintMark(): void {
    const arrow = this.add.graphics();
    pixelRect(arrow, -1, -12, 2, 8, HINT);
    fillPolygon(arrow, [[-5, -4], [5, -4], [0, 4]], HINT);
    const label = this.add
      .text(0, -28, "MERGE", pixelTextStyle(12, hex(HINT), { bold: true }))
      .setOrigin(0.5, 0);
    this.hintMark = this.add.container(0, ARENA.dropY + 30, [arrow, label]).setVisible(false);
    this.root?.add(this.hintMark);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const scale = Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
    this.scaleFactor = scale > 0 ? scale : 1;
    this.offX = (width - DESIGN_WIDTH * this.scaleFactor) / 2;
    this.offY = (height - DESIGN_HEIGHT * this.scaleFactor) / 2;
    this.desktop?.setPosition(0, 0).setSize(width, height);
    this.root?.setPosition(this.offX, this.offY).setScale(this.scaleFactor);
    this.syncDropper();
  }

  private syncAtoms(time: number): void {
    const alive = new Set<number>();
    for (const atom of this.session.atoms) {
      alive.add(atom.id);
      let node = this.atomNodes.get(atom.id);
      if (node && node.el !== atom.el) {
        node.container.destroy(true);
        this.atomNodes.delete(atom.id);
        node = undefined;
      }
      if (!node) {
        node = this.createAtomNode(atom);
        this.atomNodes.set(atom.id, node);
      }
      node.container.setPosition(Math.round(atom.x), Math.round(atom.y));
      const above = atom.aboveT > 0.05;
      node.container.setAlpha(above ? (Math.floor(time / 140) % 2 === 0 ? 0.45 : 1) : 1);
    }
    for (const [id, node] of this.atomNodes) {
      if (alive.has(id)) continue;
      node.container.destroy(true);
      this.atomNodes.delete(id);
    }
  }

  private createAtomNode(atom: Atom): AtomNode {
    const spec = elementAt(atom.el);
    const skin = orbSkin(atom.el);
    const orb = this.add.graphics();
    drawOrb(orb, spec.radius, skin);
    const label = this.add
      .text(0, 1, spec.symbol, pixelTextStyle(atomLabelSize(atom.el), hex(skin.ink), { family: "display" }))
      .setOrigin(0.5);
    const container = this.add.container(atom.x, atom.y, [orb, label]);
    container.setScale(0.4);
    this.tweens.add({ targets: container, scale: 1, duration: 240, ease: steppedEase });
    this.atomsLayer?.add(container);
    if (atom.pop) this.mergeBurst(atom);
    return { container, el: atom.el };
  }

  /** Stepped ring, square shards and a floating score for a fresh merge. */
  private mergeBurst(atom: Atom): void {
    const skin = orbSkin(atom.el);
    const radius = elementAt(atom.el).radius;
    const x = Math.round(atom.x);
    const y = Math.round(atom.y);

    const ring = this.add.graphics().setPosition(x, y);
    this.atomsLayer?.add(ring);
    const state = { t: 0 };
    this.tweens.add({
      targets: state,
      t: 1,
      duration: 340,
      ease: steppedEase,
      onUpdate: () => {
        ring.clear();
        const r = Math.round(radius + 4 + state.t * 16);
        pixelEllipseOutline(ring, 0, 0, r, r, skin.light, 2);
        if (state.t >= 0.5) {
          pixelEllipseOutline(ring, 0, 0, Math.max(2, r - 7), Math.max(2, r - 7), skin.base, 1);
        }
      },
      onComplete: () => ring.destroy(),
    });

    const colors = [skin.base, skin.light, VGA.white, skin.dark];
    for (let i = 0; i < 10; i += 1) {
      const angle = (Math.PI * 2 * i) / 10 - Math.PI / 2;
      const size = 3 + (i % 3) * 2;
      const shard = this.add
        .rectangle(x, y, size, size, colors[i % colors.length] ?? VGA.white)
        .setOrigin(0.5);
      this.atomsLayer?.add(shard);
      const distance = 22 + (i % 4) * 7;
      this.tweens.add({
        targets: shard,
        x: Math.round(x + Math.cos(angle) * distance),
        y: Math.round(y + Math.sin(angle) * distance + 8),
        alpha: 0,
        duration: 380 + (i % 3) * 90,
        ease: steppedEase,
        onComplete: () => shard.destroy(),
      });
    }

    const gain = this.add
      .text(x, y - radius - 4, `+${elementAt(atom.el).score}`, pixelTextStyle(12, hex(skin.light), { family: "display", bold: true }))
      .setOrigin(0.5);
    this.atomsLayer?.add(gain);
    this.tweens.add({
      targets: gain,
      y: y - radius - 22,
      alpha: 0,
      duration: 520,
      ease: steppedEase,
      onComplete: () => gain.destroy(),
    });
  }

  private syncDropper(): void {
    if (!this.dropper || !this.dropperOrb || !this.dropperLabel || !this.guide) return;
    const guide = this.guide;
    guide.clear();
    if (!this.session.playing || this.shell.isDialogOpen()) {
      this.dropper.setVisible(false);
      guide.setVisible(false);
      return;
    }
    const spec = elementAt(this.session.currentEl);
    const x = Math.round(clampAim(this.aimX, spec.radius));
    this.dropper.setVisible(true).setPosition(x, ARENA.dropY);
    this.dropper.setAlpha(this.session.resolving ? 0.3 : 1);
    if (this.shownEl !== this.session.currentEl) {
      this.shownEl = this.session.currentEl;
      const skin = orbSkin(this.session.currentEl);
      this.dropperOrb.clear();
      drawOrb(this.dropperOrb, spec.radius, skin);
      this.dropperLabel.setText(spec.symbol).setFontSize(atomLabelSize(this.session.currentEl)).setColor(hex(skin.ink));
    }

    // Dashed drop guide: alternating muted dashes with an accent every third.
    guide.setVisible(true).setAlpha(this.session.resolving ? 0.35 : 1);
    const top = ARENA.dropY + spec.radius + 6;
    let index = 0;
    for (let y = top; y < ARENA.floor - 8; y += 8, index += 1) {
      pixelRect(guide, x - 1, y, 2, 4, index % 3 === 0 ? AIM : MUTED);
    }
    pixelRect(guide, x - 4, ARENA.floor - 4, 9, 2, AIM);
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.endless ? `${session.levelIndex}+` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("goal", elementAt(session.goalEl).symbol);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(Math.max(session.bestScore, session.score)));
    this.shell.setChip("drop", elementAt(session.currentEl).symbol);
    this.shell.setChip("next", elementAt(session.nextEl).symbol);

    this.scoreText?.setText(String(session.score).padStart(6, "0"));
    this.levelText?.setText(`LV ${session.levelIndex}`);
    if (this.shownNext !== session.nextEl) {
      this.shownNext = session.nextEl;
      const orb = this.nextOrb;
      if (orb) {
        orb.clear();
        drawOrb(orb, 7, orbSkin(session.nextEl));
      }
      this.nextSymbol?.setText(elementAt(session.nextEl).symbol);
    }
  }

  private handleEnd(result: AtomMergeResult): void {
    this.updateHud();
    this.time.delayedCall(450, () => {
      if (this.session.playing) return;
      const goal = elementAt(this.session.goalEl).symbol;
      const title = result.won ? "Level cleared!" : "Game over";
      const body = result.won
        ? `Reached ${goal} - score ${result.score}.${result.cheated ? " Cheat run: best score not saved." : ""}`
        : `Arena overflowed before ${goal} - score ${result.score}.`;
      const actions = result.won
        ? [
            { label: "Replay", onClick: () => this.restartLevel() },
            { label: "Next level", variant: "primary" as const, onClick: () => this.nextLevel() },
          ]
        : [{ label: "Replay", variant: "primary" as const, onClick: () => this.restartLevel() }];
      this.shell.showDialog("result", { title, body, actions });
    });
  }

  private resetVisuals(): void {
    for (const node of this.atomNodes.values()) node.container.destroy(true);
    this.atomNodes.clear();
    this.aimX = DESIGN_WIDTH / 2;
    this.shownEl = -1;
    this.pointerAiming = false;
    this.updateHud();
  }

  /* ------------------------------ input ------------------------------------ */

  private bindInput(): void {
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.onPointerMove(pointer));
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer));
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => this.onPointerUp(pointer));

    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-LEFT", () => this.aimBy(-16));
    keyboard.on("keydown-RIGHT", () => this.aimBy(16));
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      event.preventDefault();
      this.drop();
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      this.drop();
    });
    keyboard.on("keydown-R", () => {
      if (!this.shell.isPaused() && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
        this.restartLevel();
      }
    });
    keyboard.on("keydown-N", () => {
      if (this.session.phase === "won") this.nextLevel();
    });
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.addCapture("LEFT,RIGHT,SPACE");
  }

  private pollPad(blocked: boolean): void {
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const drop = this.shell.consumePress(0, "drop");
    const hint = this.shell.consumePress(0, "hint");
    if (blocked) return;
    if (left) this.aimBy(-16);
    if (right) this.aimBy(16);
    if (drop) this.drop();
    if (hint) this.showHint();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.canAim()) return;
    this.aimX = clampAim(this.designX(pointer), elementAt(this.session.currentEl).radius);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.canAim()) return;
    this.pointerAiming = true;
    this.aimX = clampAim(this.designX(pointer), elementAt(this.session.currentEl).radius);
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.pointerAiming) return;
    this.pointerAiming = false;
    if (!this.canAim()) return;
    this.aimX = clampAim(this.designX(pointer), elementAt(this.session.currentEl).radius);
    this.drop();
  }

  private designX(pointer: Phaser.Input.Pointer): number {
    return (pointer.x - this.offX) / this.scaleFactor;
  }

  private canAim(): boolean {
    return (
      this.session.playing &&
      !this.session.resolving &&
      !this.shell.isPaused() &&
      !this.shell.isDialogOpen()
    );
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private aimBy(delta: number): void {
    if (!this.canAim()) return;
    this.aimX = clampAim(this.aimX + delta, elementAt(this.session.currentEl).radius);
  }

  private drop(): void {
    if (!this.canAim()) return;
    this.stopHint();
    this.session.dropAt(this.aimX);
  }

  /** True when the key event belongs to a focused shell control, not the game. */
  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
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

  /* ------------------------------ hint fx ---------------------------------- */

  private pulseDropper(): void {
    const dropper = this.dropper;
    if (!dropper) return;
    this.tweens.add({ targets: dropper, scale: 1.25, duration: 160, yoyo: true, repeat: 2, ease: steppedEase });
  }

  private stopHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintMark?.setVisible(false);
  }
}
