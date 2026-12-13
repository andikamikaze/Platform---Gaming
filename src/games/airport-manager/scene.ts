import Phaser from "phaser";
import { h } from "../../app/dom";
import { createAudioContext } from "../../core/audio/unlock";
import type { GameShell } from "../../shell/GameShell";
import {
  canAssignGate,
  canClearLanding,
  gateBusy,
  layoutById,
  mulberry32,
  runwayBusy,
  type AirportLayout,
  type CheatKey,
  type Plane,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { AirportSession, type ShiftResult } from "./session";

const VIEW_W = 880;
const VIEW_H = 520;
const ISO = { s: 0.66, ox: 321, oy: 29 };

const BACKGROUND = 0x0b1120;
const INK = 0x0f172a;

const RUNWAY_DARK = 0x334155;
const RUNWAY_EDGE = 0x1e293b;
const MARKING = 0xf8fafc;
const TAXI_DARK = 0x64748b;
const TAXI_LIGHT = 0xe2e8f0;
const SELECT = 0x6366f1;
const FREE = 0x22c55e;
const BUSY = 0xef4444;

interface Point {
  x: number;
  y: number;
}

interface PlaneNode {
  container: Phaser.GameObjects.Container;
  squash: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Container;
  ring: Phaser.GameObjects.Graphics;
  shadow: Phaser.GameObjects.Ellipse;
  callsign: Phaser.GameObjects.Text;
  heading: number | null;
}

export interface AirportSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Tiny WebAudio blips, ported from the legacy `sfx` object. */
class TonePlayer {
  enabled = true;
  private context: AudioContext | null = null;

  private tone(freq: number, duration: number, type: OscillatorType = "sine", gain = 0.05, slide = 0): void {
    if (!this.enabled) return;
    try {
      this.context ??= createAudioContext();
      if (!this.context) return;
      if (this.context.state === "suspended") void this.context.resume();
      const osc = this.context.createOscillator();
      const vol = this.context.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      if (slide) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), this.context.currentTime + duration);
      }
      const now = this.context.currentTime;
      vol.gain.setValueAtTime(gain, now);
      vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(vol).connect(this.context.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      /* audio unavailable */
    }
  }

  touch(): void {
    this.tone(90, 0.14, "sine", 0.07, -40);
  }

  takeoff(): void {
    this.tone(180, 0.5, "sawtooth", 0.03, 260);
  }

  delay(): void {
    this.tone(160, 0.2, "sawtooth", 0.05);
    this.tone(120, 0.25, "sawtooth", 0.05);
  }

  score(): void {
    this.tone(880, 0.09, "sine", 0.04);
    this.tone(1320, 0.12, "sine", 0.03);
  }

  alert(): void {
    this.tone(660, 0.12, "square", 0.04);
    this.tone(660, 0.12, "square", 0.04);
  }

  click(): void {
    this.tone(700, 0.04, "square", 0.02);
  }

  destroy(): void {
    try {
      void this.context?.close();
    } catch {
      /* already closed */
    }
    this.context = null;
  }
}

/** Phaser view for airport-manager; all rules live in logic.ts/session.ts. */
export class AirportScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: AirportSceneHooks;
  private readonly session: AirportSession;
  private readonly sfx = new TonePlayer();

  private world!: Phaser.GameObjects.Container;
  private sky!: Phaser.GameObjects.Graphics;
  private staticGfx!: Phaser.GameObjects.Graphics;
  private dynamicGfx!: Phaser.GameObjects.Graphics;
  private labelLayer!: Phaser.GameObjects.Container;
  private planeLayer!: Phaser.GameObjects.Container;
  private fxLayer!: Phaser.GameObjects.Container;
  private caption!: Phaser.GameObjects.Text;
  private selectionInfo!: Phaser.GameObjects.Text;

  private readonly planeNodes = new Map<number, PlaneNode>();
  private airport: AirportLayout = layoutById("hub");
  private fit = 1;
  private offset: Point = { x: 0, y: 0 };

  private selectedPlane = -1;
  private selectedRunway = -1;
  private selectedGate = -1;
  private hudSignature = "";
  private selectionSignature = "";

  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: AirportSceneHooks) {
    super("airport-manager");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new AirportSession({
      onResult: (result) => this.handleResult(result),
      onHud: () => this.refreshHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.sfx.enabled = this.session.soundOn;
    this.sky = this.add.graphics();
    this.world = this.add.container(0, 0);
    this.staticGfx = this.add.graphics();
    this.labelLayer = this.add.container(0, 0);
    this.dynamicGfx = this.add.graphics();
    this.planeLayer = this.add.container(0, 0);
    this.fxLayer = this.add.container(0, 0);
    this.world.add([this.staticGfx, this.labelLayer, this.dynamicGfx, this.planeLayer, this.fxLayer]);

    this.caption = this.add
      .text(12, 8, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#e2e8f0",
        backgroundColor: "#0f172acc",
        padding: { left: 6, right: 6, top: 3, bottom: 3 },
      })
      .setDepth(10);
    this.selectionInfo = this.add
      .text(0, 8, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#e2e8f0",
        backgroundColor: "#0f172acc",
        padding: { left: 6, right: 6, top: 3, bottom: 3 },
      })
      .setOrigin(1, 0)
      .setDepth(10);

    this.rebuild();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.keyboard?.removeAllListeners();
      this.sfx.destroy();
      this.planeNodes.clear();
    });
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.tick(delta);
    this.syncPlanes();
    this.syncDynamic();
    this.drainEvents();
    this.refreshHud();
    this.refreshSelection();
    this.consumePad();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  changeLevel(direction: number): void {
    this.shell.hideDialog("result");
    if (direction < 0) this.session.prev();
    else this.session.next();
    this.rebuild();
  }

  openHelp(): void {
    this.hooks.onHelp();
  }

  openCheats(): void {
    this.hooks.onCheats();
  }

  private rebuild(): void {
    this.selectedPlane = -1;
    this.selectedRunway = -1;
    this.selectedGate = -1;
    this.hudSignature = "";
    this.selectionSignature = "";
    for (const node of this.planeNodes.values()) node.container.destroy();
    this.planeNodes.clear();
    this.labelLayer.removeAll(true);
    this.airport = this.session.state.layout;
    this.drawStatic();
    this.layout();
    this.refreshHud();
    this.refreshSelection();
    this.caption.setText(
      `Shift #${String(this.session.levelIndex).padStart(3, "0")} · ${this.airport.name} · ${this.airport.theme.label}`,
    );
  }

  /* ------------------------------ geometry ------------------------------ */

  private iso(x: number, y: number): Point {
    return { x: ISO.ox + (x - y) * ISO.s, y: ISO.oy + (x + y) * ISO.s * 0.5 };
  }

  private isoUp(x: number, y: number, height: number): Point {
    const point = this.iso(x, y);
    return { x: point.x, y: point.y - height };
  }

  private screenToWorld(x: number, y: number): Point {
    const u = (x - ISO.ox) / ISO.s;
    const v = (y - ISO.oy) / (ISO.s * 0.5);
    return { x: (u + v) / 2, y: (v - u) / 2 };
  }

  private hex(color: string): number {
    const value = Number.parseInt(color.replace("#", ""), 16);
    return Number.isFinite(value) ? value : 0x94a3b8;
  }

  private polyPoints(points: ReadonlyArray<[number, number]>): Phaser.Math.Vector2[] {
    return points.map(([x, y]) => {
      const p = this.iso(x, y);
      return new Phaser.Math.Vector2(p.x, p.y);
    });
  }

  private vectors(points: ReadonlyArray<Point>): Phaser.Math.Vector2[] {
    return points.map((p) => new Phaser.Math.Vector2(p.x, p.y));
  }

  private fillPoly(g: Phaser.GameObjects.Graphics, points: ReadonlyArray<[number, number]>, color: number, alpha = 1): void {
    g.fillStyle(color, alpha);
    g.fillPoints(this.polyPoints(points), true);
  }

  private strokePoly(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<[number, number]>,
    color: number,
    width = 1,
    alpha = 1,
  ): void {
    g.lineStyle(width, color, alpha);
    g.strokePoints(this.polyPoints(points), true);
  }

  private isoLine(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number,
    width = 1,
    alpha = 1,
  ): void {
    const a = this.iso(x0, y0);
    const b = this.iso(x1, y1);
    g.lineStyle(width, color, alpha);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }

  private isoBox(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    height: number,
    top: number,
    left: number,
    right: number,
    base = 0,
  ): void {
    const bottom = (x: number, y: number): Point => {
      const p = this.iso(x, y);
      return { x: p.x, y: p.y - base };
    };
    const upper = (x: number, y: number): Point => {
      const p = this.iso(x, y);
      return { x: p.x, y: p.y - base - height };
    };
    g.fillStyle(left, 1);
    g.fillPoints(this.vectors([bottom(x0, y1), bottom(x1, y1), upper(x1, y1), upper(x0, y1)]), true);
    g.fillStyle(right, 1);
    g.fillPoints(this.vectors([bottom(x1, y0), bottom(x1, y1), upper(x1, y1), upper(x1, y0)]), true);
    g.fillStyle(top, 1);
    g.fillPoints(this.vectors([upper(x0, y0), upper(x1, y0), upper(x1, y1), upper(x0, y1)]), true);
  }

  private layout(): void {
    const { width, height } = this.scale;
    this.fit = Math.min(width / VIEW_W, height / VIEW_H);
    this.offset = { x: (width - VIEW_W * this.fit) / 2, y: (height - VIEW_H * this.fit) / 2 };
    this.world.setPosition(this.offset.x, this.offset.y).setScale(this.fit);
    this.drawSky();
    this.selectionInfo.setPosition(width - 12, 8);
    this.positionToast();
  }

  private drawSky(): void {
    const theme = this.airport.theme;
    this.sky.clear();
    this.sky.fillGradientStyle(
      this.hex(theme.sky[0]),
      this.hex(theme.sky[0]),
      this.hex(theme.sky[1]),
      this.hex(theme.sky[1]),
      1,
    );
    this.sky.fillRect(0, 0, this.scale.width, this.scale.height);
  }

  /* ------------------------------ scenery ------------------------------ */

  private blocked(x: number, y: number): boolean {
    const layout = this.airport;
    const terminal = layout.terminal;
    if (x > terminal.x0 - 18 && x < terminal.x1 + 18 && y > terminal.y0 - 18 && y < terminal.y1 + 26) return true;
    for (const runway of layout.runways) {
      if (x > runway.x0 - 22 && x < runway.x1 + 22 && Math.abs(y - runway.y) < 30) return true;
    }
    for (const gate of layout.gates) {
      if (Math.hypot(x - gate.x, y - gate.y) < 34) return true;
    }
    for (const extra of layout.extras) {
      if (x > extra.x0 - 12 && x < extra.x1 + 12 && y > extra.y0 - 12 && y < extra.y1 + 18) return true;
    }
    const dx = (x - layout.hold.cx) / (layout.hold.r1.x + 16);
    const dy = (y - layout.hold.cy) / (layout.hold.r1.y + 16);
    if (dx * dx + dy * dy < 1) return true;
    if (layout.water && y > (layout.water[0]?.[1] ?? 999) - 10) return true;
    if (layout.road !== undefined && Math.abs(y - layout.road) < 20) return true;
    return Math.hypot(x - layout.tower.x, y - layout.tower.y) < 46;
  }

  private drawTree(g: Phaser.GameObjects.Graphics, x: number, y: number, k: number): void {
    const p = this.iso(x, y);
    g.fillStyle(0x2f6b3c, 0.45);
    g.fillEllipse(p.x, p.y + 1, 20 * k, 9 * k);
    g.fillStyle(0x8b5e3c, 1);
    g.fillRect(p.x - 1.6 * k, p.y - 9 * k, 3.2 * k, 9 * k);
    g.fillStyle(0x2f7d4f, 1);
    g.fillCircle(p.x, p.y - 13 * k, 9.5 * k);
    g.fillStyle(0x4aaa6c, 1);
    g.fillCircle(p.x - 2.6 * k, p.y - 15.5 * k, 6 * k);
    g.fillStyle(0x256b43, 1);
    g.fillCircle(p.x + 2.5 * k, p.y - 12 * k, 5 * k);
  }

  private drawStatic(): void {
    const g = this.staticGfx;
    const layout = this.airport;
    const theme = layout.theme;
    g.clear();

    const ground: Array<[number, number]> = [
      [0, 0],
      [880, 0],
      [880, 520],
      [0, 520],
    ];
    const side = ground.map(([x, y]): Point => {
      const p = this.iso(x, y);
      return { x: p.x, y: p.y + 16 };
    });
    g.fillStyle(0x2f5f3a, 1);
    g.fillPoints(this.vectors(side), true);
    this.fillPoly(g, ground, this.hex(theme.grass));
    this.strokePoly(g, ground, 0x4f8a55, 2);

    if (layout.water) {
      this.fillPoly(g, layout.water, 0x0ea5e9);
      this.strokePoly(g, layout.water, 0x0369a1, 1.4);
      const first = layout.water[0];
      if (first) {
        for (let i = 0; i < 6; i += 1) {
          const y = first[1] + 8 + i * 8;
          this.isoLine(g, 20, y, 860, y, 0xe0f2fe, 1.4, 0.5);
        }
      }
    }

    if (layout.road !== undefined) {
      this.isoLine(g, 0, layout.road, 880, layout.road, 0x475569, 16);
      for (let x = 0; x < 880; x += 24) {
        this.isoLine(g, x, layout.road, x + 11, layout.road, 0xfde047, 1.4);
      }
    }

    const treeRng = mulberry32(layout.seed);
    for (let gx = 36; gx <= 844; gx += 54) {
      for (let gy = 34; gy <= 486; gy += 50) {
        const x = gx + (treeRng() - 0.5) * 22;
        const y = gy + (treeRng() - 0.5) * 20;
        if (!this.blocked(x, y)) this.drawTree(g, x, y, 0.72 + treeRng() * 0.42);
      }
    }

    this.drawHoldingRings(g);

    const terminal = layout.terminal;
    this.isoBox(g, terminal.x0, terminal.y0, terminal.x1, terminal.y1, terminal.h, 0x7dd3fc, 0x38bdf8, 0x0284c7);
    for (let i = 1; i < 10; i += 1) {
      const a = this.iso(terminal.x0 + (i * (terminal.x1 - terminal.x0)) / 10, terminal.y1);
      g.lineStyle(1.4, 0x0c4a6e, 0.5);
      g.lineBetween(a.x, a.y, a.x, a.y - terminal.h);
    }
    for (let i = 0; i < 3; i += 1) {
      const x = terminal.x0 + 30 + (i * (terminal.x1 - terminal.x0 - 130)) / 2;
      this.fillPoly(
        g,
        [
          [x, terminal.y0 + 4],
          [x + 70, terminal.y0 + 4],
          [x + 70, terminal.y0 + 16],
          [x, terminal.y0 + 16],
        ],
        0xe0f2fe,
        0.85,
      );
    }
    this.isoBox(g, terminal.x0 + 30, terminal.y0 - 12, terminal.x0 + 100, terminal.y0 - 2, 34, 0xbae6fd, 0x7dd3fc, 0x38bdf8);

    for (const extra of layout.extras) {
      this.isoBox(g, extra.x0, extra.y0, extra.x1, extra.y1, extra.h, this.hex(extra.c[0]), this.hex(extra.c[1]), this.hex(extra.c[2]));
    }
    if (layout.hangar) this.isoBox(g, 60, 150, 200, 210, 30, 0xe2e8f0, 0x94a3b8, 0x64748b);
    if (layout.fuel) {
      for (let i = 0; i < 3; i += 1) {
        const p = this.iso(700 + i * 40, 180);
        g.fillStyle(0xfbbf24, 1);
        g.fillCircle(p.x, p.y - 10, 12);
        g.lineStyle(1.4, 0xd97706, 1);
        g.strokeCircle(p.x, p.y - 10, 12);
      }
    }
    if (layout.radar) {
      const p = this.iso(820, 150);
      g.fillStyle(0xe2e8f0, 1);
      g.fillCircle(p.x, p.y - 14, 12);
      g.lineStyle(1.4, 0x94a3b8, 1);
      g.strokeCircle(p.x, p.y - 14, 12);
    }
    for (const [px, py] of layout.parked ?? []) {
      const p = this.iso(px, py);
      g.lineStyle(4, 0x94a3b8, 0.7);
      g.lineBetween(p.x - 10, p.y, p.x + 9, p.y);
      g.lineBetween(p.x, p.y, p.x - 5, p.y - 7);
      g.lineBetween(p.x, p.y, p.x - 5, p.y + 7);
    }

    for (const gate of layout.gates) {
      this.isoLine(g, gate.x, gate.y + 16, gate.x, layout.taxiY, TAXI_DARK, 14, 0.9);
      for (let y = gate.y + 24; y < layout.taxiY; y += 18) {
        this.isoLine(g, gate.x, y, gate.x, Math.min(y + 10, layout.taxiY), TAXI_LIGHT, 1.8, 0.95);
      }
      for (let y = gate.y + 24; y < layout.taxiY; y += 26) {
        const p = this.iso(gate.x, y);
        g.fillStyle(0x22c55e, theme.night ? 0.9 : 0.35);
        g.fillCircle(p.x, p.y, 1.6);
      }
      this.isoLine(g, gate.x, terminal.y1, gate.x, gate.y - 16, 0x94a3b8, 5);
    }

    for (const runway of layout.runways) {
      const quad: Array<[number, number]> = [
        [runway.x0, runway.y - 14],
        [runway.x1, runway.y - 14],
        [runway.x1, runway.y + 14],
        [runway.x0, runway.y + 14],
      ];
      this.fillPoly(g, quad, RUNWAY_DARK);
      this.strokePoly(g, quad, RUNWAY_EDGE, 1.2);
      for (let x = runway.x0 + 30; x < runway.x1 - 36; x += 54) {
        this.isoLine(g, x, runway.y, Math.min(x + 26, runway.x1 - 20), runway.y, MARKING, 2.6, 0.9);
      }
      for (const x of [runway.x0 + 10, runway.x1 - 14]) {
        for (const dy of [-9, 0, 9]) this.isoLine(g, x, runway.y + dy, x + 5, runway.y + dy, MARKING, 2, 0.55);
      }
      this.isoLine(g, runway.x0, runway.y - 12, runway.x1, runway.y - 12, 0x94a3b8, 1, 0.7);
      this.isoLine(g, runway.x0, runway.y + 12, runway.x1, runway.y + 12, 0x94a3b8, 1, 0.7);
    }

    for (const gate of layout.gates) {
      this.isoBox(g, gate.x - 22, gate.y - 16, gate.x + 22, gate.y + 16, 12, 0xffffff, 0xcbd5e1, 0x94a3b8);
      const cap = [
        this.isoUp(gate.x - 16, gate.y - 10, 12),
        this.isoUp(gate.x + 16, gate.y - 10, 12),
        this.isoUp(gate.x + 16, gate.y + 10, 12),
        this.isoUp(gate.x - 16, gate.y + 10, 12),
      ];
      g.lineStyle(1, 0x94a3b8, 1);
      g.strokePoints(this.vectors(cap), true);
    }

    const tower = layout.tower;
    this.isoBox(g, tower.x, tower.y, tower.x + tower.w, tower.y + tower.w, tower.h, 0x94a3b8, 0x64748b, 0x475569);
    this.isoBox(g, tower.x - 8, tower.y - 8, tower.x + tower.w + 8, tower.y + tower.w + 8, 16, 0xe2e8f0, 0x94a3b8, 0x64748b, tower.h);

    for (const runway of layout.runways) {
      const p = this.iso(runway.x0 - 46, runway.y - 6);
      this.addLabel(p.x, p.y, `R${runway.id + 1}`);
    }
    for (const gate of layout.gates) {
      const p = this.iso(gate.x, gate.y);
      this.addLabel(p.x, p.y - 30, `G${gate.id + 1}`, 0.5);
    }
    const holdAt = this.iso(layout.hold.cx, layout.hold.cy);
    this.addLabel(holdAt.x, holdAt.y, "HOLD", 0.5, 0.4);
  }

  private drawHoldingRings(g: Phaser.GameObjects.Graphics): void {
    const hold = this.airport.hold;
    for (const [ring, color, on, off] of [
      [hold.r1, 0x8fb9a0, 7, 10],
      [hold.r0, 0xa7c9b4, 6, 9],
    ] as const) {
      const points: Point[] = [];
      for (let i = 0; i <= 96; i += 1) {
        const angle = (i / 96) * Math.PI * 2;
        points.push(this.iso(hold.cx + ring.x * Math.cos(angle), hold.cy + ring.y * Math.sin(angle)));
      }
      g.lineStyle(1.6, color, 0.85);
      for (let i = 0; i < 96; i += 1) {
        if (i % (on + off) >= on) continue;
        const a = points[i];
        const b = points[i + 1];
        if (a && b) g.lineBetween(a.x, a.y, b.x, b.y);
      }
    }
  }

  private addLabel(x: number, y: number, text: string, originX = 0, alpha = 1): void {
    const label = this.add
      .text(x, y, text, { fontFamily: "monospace", fontSize: "10px", color: "#334155", fontStyle: "bold" })
      .setOrigin(originX, 0.5)
      .setAlpha(alpha);
    label.setShadow(0, 0, "#f8fafc", 3, true, true);
    this.labelLayer.add(label);
  }

  /* ------------------------------ dynamic layer ------------------------------ */

  private syncDynamic(): void {
    const g = this.dynamicGfx;
    const state = this.session.state;
    const layout = state.layout;
    const theme = layout.theme;
    const t = state.time / 1000;
    g.clear();

    for (const runway of layout.runways) {
      const p = this.iso(runway.x0 - 8, runway.y - 20);
      g.fillStyle(runwayBusy(state, runway.id) ? BUSY : FREE, 1);
      g.fillCircle(p.x, p.y, 3.4);
      if (theme.night || theme.rain) {
        for (let x = runway.x0; x <= runway.x1; x += 40) {
          for (const dy of [-13, 13]) {
            const q = this.iso(x, runway.y + dy);
            g.fillStyle(0xfde047, 0.5 + 0.5 * Math.sin(t * 3 + x * 0.05));
            g.fillCircle(q.x, q.y, 1.6);
          }
        }
      }
    }

    for (const gate of layout.gates) {
      const p = this.iso(gate.x, gate.y);
      g.fillStyle(gateBusy(state, gate.id) ? BUSY : FREE, 1);
      g.fillCircle(p.x, p.y - 12, 3);
    }

    const selected = state.planes.find((plane) => plane.id === this.selectedPlane);
    if (selected && selected.phase === "holding") {
      for (const runway of layout.runways) {
        const quad: Array<[number, number]> = [
          [runway.x0, runway.y - 14],
          [runway.x1, runway.y - 14],
          [runway.x1, runway.y + 14],
          [runway.x0, runway.y + 14],
        ];
        if (this.selectedRunway === runway.id) this.strokePoly(g, quad, SELECT, 3.5, 1);
        else if (canClearLanding(state, selected.id, runway.id)) this.strokePoly(g, quad, FREE, 2.5, 0.55);
      }
      for (const gate of layout.gates) {
        if (this.selectedGate === gate.id) {
          this.strokeRectWorld(g, gate.x - 26, gate.y - 20, gate.x + 26, gate.y + 20, SELECT, 3);
        } else if (canAssignGate(state, selected.id, gate.id)) {
          this.strokeRectWorld(g, gate.x - 26, gate.y - 20, gate.x + 26, gate.y + 20, FREE, 2, 0.5);
        }
      }
    }

    // Cars along the service road.
    if (layout.road !== undefined) {
      const colors = [0xef4444, 0xf8fafc, 0x3b82f6];
      for (let i = 0; i < 3; i += 1) {
        const dir = i % 2 ? 1 : -1;
        const x = (((i * 260 + t * 60 * dir) % 880) + 880) % 880;
        const p = this.iso(x, layout.road + (dir > 0 ? 4 : -4));
        g.fillStyle(colors[i] ?? 0xffffff, 1);
        g.fillRoundedRect(p.x - 6, p.y - 3, 12, 6, 2);
      }
    }

    // Radar sweep + tower beacon.
    if (layout.radar) {
      const p = this.iso(820, 150);
      const angle = ((t * 90) % 360) * (Math.PI / 180);
      g.lineStyle(2, 0x0ea5e9, 1);
      g.lineBetween(p.x, p.y - 14, p.x + Math.cos(angle) * 12, p.y - 14 + Math.sin(angle) * 12);
    }
    const tower = layout.tower;
    const cab = this.iso(tower.x + tower.w / 2, tower.y + tower.w / 2);
    g.fillStyle(0xef4444, 0.45 + 0.55 * Math.abs(Math.sin(t * 2)));
    g.fillCircle(cab.x, cab.y - tower.h - 20, 3);

    // Windsock.
    const sock = this.iso(tower.x + 60, tower.y - 20);
    const sockAngle = Phaser.Math.DegToRad(layout.wind - 90 + Math.sin(t * 2) * 6);
    g.lineStyle(2, 0x64748b, 1);
    g.lineBetween(sock.x, sock.y, sock.x, sock.y - 22);
    const tip = { x: sock.x + Math.cos(sockAngle) * 16, y: sock.y - 19 + Math.sin(sockAngle) * 4 };
    g.fillStyle(0xf97316, 1);
    g.fillTriangle(sock.x, sock.y - 22, tip.x, tip.y - 2, tip.x, tip.y + 2);

    // Service trucks between terminal and gate while unloading.
    const terminal = layout.terminal;
    const cx = (terminal.x0 + terminal.x1) / 2;
    const cy = terminal.y1;
    for (const plane of state.planes) {
      if (plane.phase !== "unload" && plane.phase !== "ready") continue;
      const gate = layout.gates[plane.gate];
      if (!gate) continue;
      const k = Math.min(1, plane.unloadT / 1200);
      const at = this.iso(cx + (gate.x - cx) * k, cy + (gate.y + 14 - cy) * k);
      g.fillStyle(0xf59e0b, 1);
      g.fillRect(at.x - 7, at.y - 4, 14, 8);
      g.fillStyle(0xb45309, 1);
      g.fillRect(at.x - 7, at.y - 4, 14, 2);
    }

    // Clouds.
    for (let i = 0; i < 3; i += 1) {
      const x = ((i * 300 + t * 18) % 1000) - 60;
      const y = 40 + i * 30;
      g.fillStyle(0xffffff, 0.7);
      g.fillEllipse(x, y, 68, 24);
      g.fillEllipse(x + 40, y + 8, 44, 18);
    }

    if (theme.night) {
      g.fillStyle(0x0b1220, 0.22);
      g.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    if (theme.rain) {
      g.lineStyle(1, 0xe2e8f0, 0.5);
      for (let i = 0; i < 40; i += 1) {
        const x = (i * 53) % 880;
        const y = ((i * 37 + t * 160) % 540) - 10;
        g.lineBetween(x, y, x - 4, y + 12);
      }
    }
  }

  private strokeRectWorld(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number,
    width = 1,
    alpha = 1,
  ): void {
    this.strokePoly(
      g,
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ],
      color,
      width,
      alpha,
    );
  }

  /* ------------------------------ planes ------------------------------ */

  private createPlaneNode(plane: Plane): PlaneNode {
    const shadow = this.add.ellipse(1, 5, 36, 16, INK, 0.2);
    const ring = this.add.graphics();
    ring.setScale(1, 0.58);
    const squash = this.add.container(0, 0);
    const body = this.add.container(0, 0);
    const shape = this.add.graphics();
    this.drawPlaneShape(shape, plane.livery);
    body.add(shape);
    squash.add(body);
    const callsign = this.add
      .text(0, -32, "", { fontFamily: "monospace", fontSize: "10px", color: "#0f172a", fontStyle: "bold" })
      .setOrigin(0.5);
    callsign.setShadow(0, 0, "#f8fafc", 3, true, true);
    const container = this.add.container(0, 0, [shadow, ring, squash, callsign]);
    this.planeLayer.add(container);
    return { container, squash, body, ring, shadow, callsign, heading: null };
  }

  private drawPlaneShape(g: Phaser.GameObjects.Graphics, livery: string): void {
    const fill = (points: ReadonlyArray<Point>): void => {
      g.fillPoints(this.vectors(points), true);
    };
    g.fillStyle(0x475569, 0.85);
    fill([
      { x: 5, y: -2 },
      { x: -1, y: -15 },
      { x: -6, y: -15 },
      { x: -3, y: -2 },
    ]);
    fill([
      { x: 5, y: 2 },
      { x: -1, y: 15 },
      { x: -6, y: 15 },
      { x: -3, y: 2 },
    ]);
    g.fillStyle(0xdbe3ec, 1);
    fill([
      { x: 5, y: -2.5 },
      { x: -1, y: -17 },
      { x: -6, y: -17 },
      { x: -3, y: -2.5 },
    ]);
    fill([
      { x: 5, y: 2.5 },
      { x: -1, y: 17 },
      { x: -6, y: 17 },
      { x: -3, y: 2.5 },
    ]);
    g.fillStyle(this.hex(livery), 1);
    fill([
      { x: -11, y: -1.5 },
      { x: -14, y: -8 },
      { x: -17, y: -8 },
      { x: -15, y: -1.5 },
    ]);
    fill([
      { x: -11, y: 1.5 },
      { x: -14, y: 8 },
      { x: -17, y: 8 },
      { x: -15, y: 1.5 },
    ]);
    g.fillStyle(0xf1f5f9, 1);
    g.fillEllipse(0, 0, 38, 7);
    g.lineStyle(1.2, this.hex(livery), 0.85);
    g.lineBetween(-14, -1.4, 14, -1.4);
    g.fillStyle(INK, 0.8);
    g.fillEllipse(13, 0, 5, 3);
    g.fillStyle(0xef4444, 1);
    g.fillCircle(-2, -16, 1.3);
    g.fillStyle(0x22c55e, 1);
    g.fillCircle(-2, 16, 1.3);
  }

  private syncPlanes(): void {
    const state = this.session.state;
    const seen = new Set<number>();
    for (const plane of state.planes) {
      seen.add(plane.id);
      let node = this.planeNodes.get(plane.id);
      if (!node) {
        node = this.createPlaneNode(plane);
        this.planeNodes.set(plane.id, node);
      }
      const at = this.iso(plane.x, plane.y);
      const lift = (plane.alt || 0) * 46;
      node.container.setPosition(at.x, at.y - lift);
      node.shadow.setScale(1 - (plane.alt || 0) * 0.25);
      node.shadow.setAlpha(0.22 * (1 - (plane.alt || 0) * 0.5));
      node.body.setRotation(Phaser.Math.DegToRad(this.smoothHeading(node, this.screenHeading(plane))));
      const scale = plane.size * (1 + (plane.alt || 0) * 0.12);
      node.squash.setScale(scale, scale * 0.62);
      const icon = plane.kind === "emergency" ? "\u271a " : plane.kind === "cargo" ? "\u25a3 " : "";
      node.callsign.setText(`${icon}${plane.callsign}`);
      node.callsign.setColor(plane.kind === "emergency" ? "#dc2626" : "#0f172a");

      node.ring.clear();
      const selected = plane.id === this.selectedPlane;
      if (plane.phase === "holding") {
        const fraction = Math.max(0, Math.min(1, plane.patience / plane.patienceMax));
        const color = selected
          ? SELECT
          : plane.patience < 12000
            ? BUSY
            : plane.kind === "emergency"
              ? 0xf97316
              : 0xf59e0b;
        node.ring.lineStyle(selected ? 3 : 2.5, color, 1);
        node.ring.beginPath();
        node.ring.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + fraction * Math.PI * 2);
        node.ring.strokePath();
      } else if (selected) {
        node.ring.lineStyle(3, SELECT, 1);
        node.ring.strokeCircle(0, 0, 24);
      }
    }
    for (const [id, node] of [...this.planeNodes.entries()]) {
      if (!seen.has(id)) {
        node.container.destroy();
        this.planeNodes.delete(id);
      }
    }
  }

  private rawHeading(plane: Plane): number {
    const layout = this.session.state.layout;
    if (plane.phase === "approach") {
      const runway = layout.runways[plane.runway];
      return runway ? (Math.atan2(runway.y - plane.y, runway.x0 - 10 - plane.x) * 180) / Math.PI : 0;
    }
    if (plane.phase === "roll") return 0;
    if (plane.phase === "climb") return -22;
    if (plane.phase === "taxi" || plane.phase === "takeoff") {
      const waypoint = plane.taxi?.[0];
      return waypoint ? (Math.atan2(waypoint.y - plane.y, waypoint.x - plane.x) * 180) / Math.PI : 0;
    }
    if (plane.phase === "unload" || plane.phase === "ready") return -90;
    if (plane.phase === "divert") return -34;
    return (plane.ang * 180) / Math.PI + 90;
  }

  private screenHeading(plane: Plane): number {
    const radians = Phaser.Math.DegToRad(this.rawHeading(plane));
    const a = this.iso(plane.x, plane.y);
    const b = this.iso(plane.x + Math.cos(radians) * 14, plane.y + Math.sin(radians) * 14);
    return Phaser.Math.RadToDeg(Math.atan2(b.y - a.y, b.x - a.x));
  }

  private smoothHeading(node: PlaneNode, target: number): number {
    if (node.heading === null) {
      node.heading = target;
      return target;
    }
    const previous = ((node.heading % 360) + 360) % 360;
    const delta = ((((target - previous + 540) % 360) + 360) % 360) - 180;
    node.heading += delta;
    return node.heading;
  }

  /* ------------------------------ effects ------------------------------ */

  private drainEvents(): void {
    const state = this.session.state;
    const events = state.events.splice(0, state.events.length);
    for (const event of events) {
      const at = this.iso(event.x, event.y);
      if (event.t === "touch") {
        this.sfx.touch();
        this.puff(at.x, at.y);
      } else if (event.t === "takeoff") {
        this.sfx.takeoff();
      } else if (event.t === "delay") {
        this.sfx.delay();
        this.popText(at.x, at.y - 20, "#dc2626", event.txt ?? "DELAY");
      } else if (event.t === "score") {
        this.sfx.score();
        this.popText(at.x, at.y - 20, "#16a34a", event.txt ?? "+1");
      } else if (event.t === "alert") {
        this.sfx.alert();
        this.popText(at.x, at.y - 20, "#dc2626", event.txt ?? "EMERGENCY");
      }
    }
  }

  private puff(x: number, y: number): void {
    for (let i = 0; i < 2; i += 1) {
      const circle = this.add.circle(x + (i ? 8 : -8), y, 6, 0xe2e8f0, 0.7);
      this.fxLayer.add(circle);
      this.tweens.add({
        targets: circle,
        alpha: 0,
        scale: 2.4,
        duration: 600,
        ease: "Quad.easeOut",
        onComplete: () => circle.destroy(),
      });
    }
  }

  private popText(x: number, y: number, color: string, text: string): void {
    const label = this.add
      .text(x, y, text, { fontFamily: "monospace", fontSize: "12px", color, fontStyle: "bold" })
      .setOrigin(0.5);
    label.setShadow(0, 0, "#f8fafc", 3, true, true);
    this.fxLayer.add(label);
    this.tweens.add({
      targets: label,
      y: y - 26,
      alpha: 0,
      duration: 1000,
      ease: "Quad.easeOut",
      onComplete: () => label.destroy(),
    });
  }

  /* ------------------------------ input ------------------------------ */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown", this.onKeyDown, this);
    keyboard?.addCapture("UP,DOWN,LEFT,RIGHT,TAB,SPACE,ENTER");
  }

  private guardInput(): boolean {
    return (
      this.shell.isPaused() ||
      this.shell.isDialogOpen() ||
      this.session.state.result !== null
    );
  }

  private selectable(plane: Plane): boolean {
    return plane.phase === "holding" || plane.phase === "unload" || plane.phase === "ready";
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.guardInput()) return;
    const sx = (pointer.x - this.offset.x) / this.fit;
    const sy = (pointer.y - this.offset.y) / this.fit;
    const world = this.screenToWorld(sx, sy);
    const state = this.session.state;

    let bestPlane: Plane | null = null;
    let bestDistance = 30;
    for (const plane of state.planes) {
      if (!this.selectable(plane)) continue;
      const at = this.iso(plane.x, plane.y);
      const distance = Math.hypot(at.x - sx, at.y - sy);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestPlane = plane;
      }
    }
    if (bestPlane) {
      this.selectPlane(bestPlane.id);
      return;
    }
    const runway = state.layout.runways.find(
      (entry) => world.x >= entry.x0 - 20 && world.x <= entry.x1 + 20 && Math.abs(world.y - entry.y) <= 26,
    );
    if (runway) {
      this.pickRunway(runway.id);
      return;
    }
    const gate = state.layout.gates.find((entry) => Math.hypot(world.x - entry.x, world.y - entry.y) < 40);
    if (gate) {
      this.pickGate(gate.id);
      return;
    }
    this.resetSelection();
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
      if (event.code === "KeyR") this.restartLevel();
      else if (event.code === "KeyN" || event.code === "Enter" || event.code === "Space") this.nextLevel();
      else return;
      event.preventDefault();
      return;
    }

    switch (event.code) {
      case "Tab":
        this.cyclePlane(event.shiftKey ? -1 : 1);
        break;
      case "ArrowRight":
        this.cyclePlane(1);
        break;
      case "ArrowLeft":
        this.cyclePlane(-1);
        break;
      case "ArrowUp":
        this.cycleRunway(-1);
        break;
      case "ArrowDown":
        this.cycleRunway(1);
        break;
      case "Digit1":
      case "Digit2":
      case "Digit3":
        this.pickRunway(Number(event.code.slice(-1)) - 1);
        break;
      case "KeyQ":
        this.pickGate(0);
        break;
      case "KeyW":
        this.pickGate(1);
        break;
      case "KeyE":
        this.pickGate(2);
        break;
      case "KeyT":
        this.pickGate(3);
        break;
      case "KeyY":
        this.pickGate(4);
        break;
      case "KeyU":
        this.pickGate(5);
        break;
      case "Enter":
      case "Space":
        this.departSelected();
        break;
      case "KeyM":
        this.toggleSound();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      case "KeyN":
        if (this.session.state.result) this.nextLevel();
        break;
      case "KeyH":
        this.openHelp();
        break;
      case "KeyC":
        this.openCheats();
        break;
      case "Escape":
        this.resetSelection();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
  }

  private consumePad(): void {
    const controls: Array<[string, () => void]> = [
      ["left", () => this.cyclePlane(-1)],
      ["right", () => this.cyclePlane(1)],
      ["up", () => this.cycleRunway(-1)],
      ["down", () => this.cycleRunway(1)],
      ["gate", () => this.cycleGate()],
      ["depart", () => this.departSelected()],
      ["hint", () => this.showHint()],
      ["sound", () => this.toggleSound()],
    ];
    for (const [control, action] of controls) {
      if (this.shell.consumePress(0, control)) action();
    }
  }

  /* ------------------------------ actions ------------------------------ */

  private resetSelection(): void {
    this.selectedPlane = -1;
    this.selectedRunway = -1;
    this.selectedGate = -1;
    this.refreshSelection();
  }

  private selectPlane(id: number): void {
    this.selectedPlane = id;
    this.selectedRunway = -1;
    this.selectedGate = -1;
    this.sfx.click();
    this.refreshSelection();
  }

  private cyclePlane(direction: number): void {
    if (this.guardInput()) return;
    const list = this.session.state.planes
      .filter((plane) => this.selectable(plane))
      .sort((a, b) => a.id - b.id);
    if (list.length === 0) return;
    const index = list.findIndex((plane) => plane.id === this.selectedPlane);
    const next = index === -1 ? (direction > 0 ? 0 : list.length - 1) : (index + direction + list.length) % list.length;
    const plane = list[next];
    if (plane) this.selectPlane(plane.id);
  }

  private selected(): Plane | null {
    return this.session.state.planes.find((plane) => plane.id === this.selectedPlane) ?? null;
  }

  private cycleRunway(direction: number): void {
    if (this.guardInput()) return;
    let plane = this.selected();
    if (!plane || plane.phase !== "holding") {
      this.cyclePlane(1);
      plane = this.selected();
      if (!plane || plane.phase !== "holding") return;
    }
    const free = this.session.state.layout.runways.filter((runway) => canClearLanding(this.session.state, plane.id, runway.id));
    if (free.length === 0) {
      this.toast("No free runway for this plane");
      return;
    }
    const index = free.findIndex((runway) => runway.id === this.selectedRunway);
    const next = index === -1 ? (direction > 0 ? 0 : free.length - 1) : (index + direction + free.length) % free.length;
    const runway = free[next];
    if (!runway) return;
    this.selectedRunway = runway.id;
    this.tryCommit();
    this.refreshSelection();
  }

  private cycleGate(): void {
    if (this.guardInput()) return;
    let plane = this.selected();
    if (!plane || plane.phase !== "holding") {
      this.cyclePlane(1);
      plane = this.selected();
      if (!plane || plane.phase !== "holding") return;
    }
    const free = this.session.state.layout.gates.filter((gate) => canAssignGate(this.session.state, plane.id, gate.id));
    if (free.length === 0) {
      this.toast("No free gate for this plane");
      return;
    }
    const index = free.findIndex((gate) => gate.id === this.selectedGate);
    const next = index === -1 ? 0 : (index + 1) % free.length;
    const gate = free[next];
    if (!gate) return;
    this.selectedGate = gate.id;
    this.tryCommit();
    this.refreshSelection();
  }

  private pickRunway(id: number): void {
    if (this.guardInput()) return;
    const plane = this.selected();
    if (!plane || plane.phase !== "holding") return;
    if (!canClearLanding(this.session.state, plane.id, id)) return;
    this.selectedRunway = id;
    this.tryCommit();
    this.refreshSelection();
  }

  private pickGate(id: number): void {
    if (this.guardInput()) return;
    const plane = this.selected();
    if (!plane || plane.phase !== "holding") return;
    if (!canAssignGate(this.session.state, plane.id, id)) return;
    this.selectedGate = id;
    this.tryCommit();
    this.refreshSelection();
  }

  private tryCommit(): void {
    const plane = this.selected();
    if (!plane || plane.phase !== "holding") return;
    if (this.selectedRunway < 0 || this.selectedGate < 0) return;
    if (this.session.clear(plane.id, this.selectedRunway, this.selectedGate)) {
      this.resetSelection();
    }
  }

  private departSelected(): void {
    if (this.guardInput()) return;
    const plane = this.selected();
    if (!plane || (plane.phase !== "unload" && plane.phase !== "ready")) return;
    this.session.depart(plane.id);
    this.resetSelection();
  }

  private toggleSound(): void {
    const on = this.session.toggleSound();
    this.sfx.enabled = on;
    if (on) this.sfx.click();
    this.toast(on ? "Sound on" : "Sound off");
  }

  /* ------------------------------ cheats / dialogs ------------------------------ */

  runCheat(key: CheatKey): void {
    this.session.applyCheat(key);
    this.refreshHud();
  }

  showHint(): void {
    if (this.guardInput()) return;
    const pick = this.session.hint();
    if (!pick) {
      this.toast("No holding plane with a free runway and gate");
      return;
    }
    this.selectedPlane = pick.planeId;
    this.selectedRunway = pick.runway;
    this.selectedGate = pick.gate;
    const plane = this.selected();
    this.toast(
      `Hint: ${plane?.callsign ?? "plane"} to R${pick.runway + 1} / G${pick.gate + 1}`,
    );
    this.refreshSelection();
  }

  private handleResult(result: ShiftResult): void {
    this.refreshHud();
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      // A restart or level change replaces the state; drop the stale dialog.
      if (this.session.state !== finished) return;
      const won = result.outcome === "won";
      const titles: Record<string, string> = {
        delays: "Too many delays",
        time: "Shift over",
        target: "Target missed",
        collision: "Runway collision",
      };
      const body =
        (won ? `Shift cleared. ` : `${titles[result.reason] ?? "Shift failed"}. `) +
        `Score ${result.score} · Best ${result.best ?? "-"} · ${this.session.state.layout.name}.` +
        (result.cheated ? " Assisted run." : "") +
        (won && result.level === CAMPAIGN_LEVELS ? " Campaign complete - endless shifts unlocked!" : "");
      this.shell.showDialog("result", {
        title: won ? (result.cheated ? "Shift complete (assisted)" : "Shift complete!") : "Shift failed",
        body,
        actions: won
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              { label: "Next shift", variant: "primary", onClick: () => this.nextLevel() },
            ]
          : [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  openCheatDialog(): void {
    const state = this.session.state;
    const toggle = (on: boolean, text: string): string => `${on ? "\u2713 " : ""}${text}`;
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Assisted runs still unlock the next shift but never record a best score.",
      }),
      actions: [
        { label: toggle(state.cheats.freeze, "Frozen patience"), onClick: () => this.runCheat("freeze") },
        { label: toggle(state.cheats.fast, "Fast unload"), onClick: () => this.runCheat("fast") },
        { label: toggle(state.cheats.slow, "Slow motion"), onClick: () => this.runCheat("slow") },
        { label: "Reset delays", onClick: () => this.runCheat("reset") },
        { label: "Auto-clear best", onClick: () => this.runCheat("auto") },
        { label: "Hint", onClick: () => this.showHint() },
        { label: "Instant win", onClick: () => this.runCheat("win") },
        { label: "Previous level", onClick: () => this.changeLevel(-1) },
        { label: "Next level", onClick: () => this.changeLevel(1) },
      ],
    });
  }

  /* ------------------------------ HUD / text ------------------------------ */

  private refreshHud(): void {
    const state = this.session.state;
    const best = this.session.best;
    const signature = [this.session.levelIndex, state.score, state.handled, state.delays, best].join("|");
    if (signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip(
      "level",
      this.session.endless ? `E${this.session.levelIndex - CAMPAIGN_LEVELS}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", String(state.score));
    this.shell.setChip("best", best === null ? "-" : String(best));
    this.shell.setChip("handled", `${state.handled}/${state.total}`);
    this.shell.setChip("delays", `${state.delays}/${state.maxDelays}`);
  }

  private refreshSelection(): void {
    const plane = this.selected();
    const text = plane
      ? plane.phase === "holding"
        ? `${plane.callsign} · R${this.selectedRunway >= 0 ? this.selectedRunway + 1 : "-"} · G${this.selectedGate >= 0 ? this.selectedGate + 1 : "-"}`
        : `${plane.callsign} · ${plane.phase === "ready" ? "ready" : "unloading"}`
      : "Tap a plane";
    if (text === this.selectionSignature) return;
    this.selectionSignature = text;
    this.selectionInfo.setText(text);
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
        .setDepth(30);
    }
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2400, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private positionToast(): void {
    this.toastText?.setPosition(this.scale.width / 2, this.scale.height - 24);
  }
}
