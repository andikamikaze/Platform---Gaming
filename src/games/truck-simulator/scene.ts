/*
 * Phaser view for Truck Simulator. All rules live in world/truck/economy/
 * traffic/session; this file draws the open world in chunks, follows the rig
 * with the camera, renders the minimap/GPS/dashboard and turns input into
 * driving and place interactions. HUD, pause and dialogs come from GameShell.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { ART, box, drawBuilding, drawDock, drawLot, drawPoiMarker, drawRig, drawTrafficCar } from "./art";
import {
  FUEL_PRICE,
  TOW_FEE,
  TRUCKS,
  UPGRADES,
  formatClock,
  formatMoney,
  upgradeCost,
  type JobOffer,
} from "./economy";
import { isNight, TruckSession, type DeliveryOutcome, type MessageTone } from "./session";
import {
  PX_PER_M,
  ROAD_WIDTH,
  WORLD_H,
  WORLD_W,
  angleDiff,
  clamp,
  type Building,
  type Lot,
  type Poi,
  type Road,
} from "./world";

const S = PX_PER_M;
const WORLD_PX_W = WORLD_W * S;
const WORLD_PX_H = WORLD_H * S;
const C = cartridge("truck-simulator");
const CHUNK = 768;
const CHUNK_KEEP = 40;
const DASH_H = 58;
const HUD_INTERVAL_MS = 100;

type Graphics = Phaser.GameObjects.Graphics;
type Text = Phaser.GameObjects.Text;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface RoadView {
  g: Graphics;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface PoiView {
  g: Graphics;
  x: number;
  y: number;
}

interface Message {
  text: string;
  tone: MessageTone;
  until: number;
}

export class TruckSimulatorScene extends Phaser.Scene {
  readonly session: TruckSession;

  private readonly shell: GameShell;
  private ground: Phaser.GameObjects.TileSprite | null = null;
  private roadViews: RoadView[] = [];
  private poiViews: PoiView[] = [];
  private buildingChunks = new Map<string, Graphics>();
  private chunkOrder: string[] = [];
  private buildingsByChunk = new Map<string, Building[]>();
  private lotsByChunk = new Map<string, Lot[]>();

  private routeG!: Graphics;
  private markerG!: Graphics;
  private trafficG!: Graphics;
  private rigG!: Graphics;
  private overlayG!: Graphics;
  private rainG!: Graphics;

  private minimapBase!: Graphics;
  private minimapDyn!: Graphics;
  private gpsG!: Graphics;
  private dashG!: Graphics;
  private loadG!: Graphics;

  private dashLabels: Text[] = [];
  private dashValues: Text[] = [];
  private gpsTitle!: Text;
  private gpsInfo!: Text;
  private promptText!: Text;
  private loadText!: Text;
  private weatherText!: Text;
  private messageTexts: Text[] = [];

  private minimapRect: Rect = { x: 10, y: 10, w: 200, h: 133 };
  private gpsRect: Rect = { x: 10, y: 150, w: 196, h: 58 };
  private dashRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private minimapDirty = true;

  private readonly keys = new Set<string>();
  private padVisible = false;
  private prevPad = { interact: false, map: false };
  private messages: Message[] = [];
  private clockMs = 0;
  private hudAcc = 0;
  private promptLabel = "";

  constructor(shell: GameShell) {
    super("truck-simulator");
    this.shell = shell;
    this.session = new TruckSession({
      onHud: () => this.updateHud(),
      onMessage: (text, tone) => this.pushMessage(text, tone),
      onResult: (outcome) => this.showResult(outcome),
    });
  }

  /* ---------------------------------- setup --------------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(ART.grass);
    this.cameras.main.setBounds(0, 0, WORLD_PX_W, WORLD_PX_H);

    this.ground = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, patternTexture(this, "truck-ground", ART.grass, ART.grassLight, DITHER.check25, 8))
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(-1000);

    this.buildRoads();
    this.indexBuildings();
    this.buildPoiViews();

    this.markerG = this.add.graphics().setDepth(-20);
    this.routeG = this.add.graphics().setDepth(-30);
    this.trafficG = this.add.graphics().setDepth(10);
    this.rigG = this.add.graphics().setDepth(20);
    this.overlayG = this.add.graphics().setDepth(100);
    this.rainG = this.add.graphics().setScrollFactor(0).setDepth(200);

    this.minimapBase = this.add.graphics().setScrollFactor(0).setDepth(300);
    this.minimapDyn = this.add.graphics().setScrollFactor(0).setDepth(301);
    this.gpsG = this.add.graphics().setScrollFactor(0).setDepth(300);
    this.dashG = this.add.graphics().setScrollFactor(0).setDepth(300);
    this.loadG = this.add.graphics().setScrollFactor(0).setDepth(301);

    for (let i = 0; i < 4; i += 1) {
      this.dashLabels.push(this.uiText(12, ART.panelDark));
      this.dashValues.push(this.uiText(16, ART.gauge));
    }
    this.gpsTitle = this.uiText(12, C.accent);
    this.gpsInfo = this.uiText(12, ART.panelLight);
    this.promptText = this.uiText(14, VGA.white).setOrigin(0.5, 1).setBackgroundColor("#000000").setPadding(4, 2);
    this.loadText = this.uiText(12, VGA.white).setOrigin(0.5, 1);
    this.weatherText = this.uiText(12, ART.panelLight).setOrigin(1, 0);
    for (let i = 0; i < 3; i += 1) this.messageTexts.push(this.uiText(12, VGA.white).setBackgroundColor("#000000").setPadding(3, 1));

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.layout();
    this.cameras.main.centerOn(this.session.rig.x * S, this.session.rig.y * S);
    this.updateHud();
    this.pushMessage("M: papan kontrak · E: aksi · H: bantuan", "info");

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
      this.shell.hideDialog("jobboard");
      this.shell.hideDialog("station");
      this.shell.hideDialog("rest");
      this.shell.hideDialog("repair");
      this.shell.hideDialog("dealer");
      this.shell.hideDialog("weigh");
      this.shell.hideDialog("result");
      this.shell.hideDialog("help");
      this.shell.hideDialog("tow");
      this.shell.hideDialog("newcareer");
      this.shell.hideDialog("cheats");
      this.session.save();
    });
  }

  private uiText(size: number, color: number): Text {
    return this.add
      .text(0, 0, "", pixelTextStyle(size as 12 | 14 | 16 | 24 | 32 | 40, hex(color), { bold: true }))
      .setScrollFactor(0)
      .setDepth(302);
  }

  private layout(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    this.ground?.setSize(w, h);
    const padReserve = this.padVisible ? Math.min(130, h * 0.22) : 0;
    const dashH = h >= 300 ? DASH_H : 0;
    const dashW = Math.min(w - 16, 720);
    this.dashRect = {
      x: Math.round((w - dashW) / 2),
      y: Math.round(h - padReserve - 8 - dashH),
      w: Math.round(dashW),
      h: dashH,
    };
    const mmW = Math.round(Math.min(200, Math.max(120, w * 0.3)));
    this.minimapRect = { x: 10, y: 10, w: mmW, h: Math.round((mmW * WORLD_H) / WORLD_W) };
    const gpsW = Math.min(210, Math.max(150, w * 0.34));
    const overlap = this.minimapRect.x + this.minimapRect.w + 8 > w - gpsW - 10;
    this.gpsRect = {
      x: w - gpsW - 10,
      y: overlap ? this.minimapRect.y + this.minimapRect.h + 8 : 10,
      w: gpsW,
      h: 58,
    };
    this.minimapDirty = true;
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    this.keys.add(event.code);
    if (event.code.startsWith("Arrow")) event.preventDefault();
    if (event.repeat) return;
    switch (event.code) {
      case "KeyH":
        this.toggleHelp();
        break;
      case "KeyE":
        this.interact();
        break;
      case "KeyM":
        if (!this.shell.isDialogOpen() && !this.shell.isPaused()) this.openJobBoard(false);
        break;
      case "KeyR":
        if (!this.shell.isDialogOpen() && !this.shell.isPaused()) this.confirmTow();
        break;
      case "Space":
        event.preventDefault();
        break;
      default:
        break;
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private inputState(): {
    throttle: boolean;
    brake: boolean;
    steer: -1 | 0 | 1;
    handbrake: boolean;
  } {
    const left = this.keys.has("ArrowLeft") || this.keys.has("KeyA") || this.shell.isControlDown(0, "left");
    const right = this.keys.has("ArrowRight") || this.keys.has("KeyD") || this.shell.isControlDown(0, "right");
    const up = this.keys.has("ArrowUp") || this.keys.has("KeyW") || this.shell.isControlDown(0, "up");
    const down = this.keys.has("ArrowDown") || this.keys.has("KeyS") || this.shell.isControlDown(0, "down");
    return {
      throttle: up,
      brake: down,
      steer: ((left ? -1 : 0) + (right ? 1 : 0)) as -1 | 0 | 1,
      handbrake: this.keys.has("Space") || this.shell.isControlDown(0, "brake"),
    };
  }

  private pollPadActions(): void {
    const interact = this.shell.isControlDown(0, "interact");
    if (interact && !this.prevPad.interact) this.interact();
    this.prevPad.interact = interact;
    const map = this.shell.isControlDown(0, "map");
    if (map && !this.prevPad.map && !this.shell.isDialogOpen()) this.openJobBoard(false);
    this.prevPad.map = map;
  }

  /* --------------------------------- update --------------------------------- */

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      this.session.advance(dt, this.inputState());
      this.pollPadActions();
    }
    this.updateCamera(dt);
    this.render(dt);
    this.hudAcc += delta;
    if (this.hudAcc >= HUD_INTERVAL_MS) {
      this.hudAcc = 0;
      this.updateHud();
    }
  }

  private updateCamera(dt: number): void {
    const cam = this.cameras.main;
    const rig = this.session.rig;
    const lookAhead = Math.min(140, Math.abs(rig.speed) * S * 1.4);
    const targetX = rig.x * S + Math.cos(rig.heading) * lookAhead - cam.width / 2;
    const targetY = rig.y * S + Math.sin(rig.heading) * lookAhead - cam.height / 2;
    /* Snap after teleports instead of panning across the whole map. */
    const far = Math.hypot(targetX - cam.scrollX, targetY - cam.scrollY) > 1200;
    const k = far ? 1 : Math.min(1, dt * 5);
    cam.scrollX = clamp(cam.scrollX + (targetX - cam.scrollX) * k, 0, Math.max(0, WORLD_PX_W - cam.width));
    cam.scrollY = clamp(cam.scrollY + (targetY - cam.scrollY) * k, 0, Math.max(0, WORLD_PX_H - cam.height));
  }

  /* -------------------------------- rendering ------------------------------- */

  private render(_dt: number): void {
    const cam = this.cameras.main;
    if (this.ground) {
      this.ground.tilePositionX = cam.scrollX;
      this.ground.tilePositionY = cam.scrollY;
    }
    this.cullWorld();
    this.drawRoute();
    this.drawMarkers();
    this.drawTraffic();
    this.drawRigView();
    this.drawOverlay();
    this.renderUi();
  }

  private view(): Rect {
    const cam = this.cameras.main;
    return { x: cam.scrollX, y: cam.scrollY, w: cam.width, h: cam.height };
  }

  private buildRoads(): void {
    for (const road of this.session.world.roads) {
      const g = this.add.graphics().setDepth(-100);
      this.drawRoad(g, road);
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of road.points) {
        minX = Math.min(minX, p.x * S);
        maxX = Math.max(maxX, p.x * S);
        minY = Math.min(minY, p.y * S);
        maxY = Math.max(maxY, p.y * S);
      }
      const pad = ROAD_WIDTH[road.kind] * S;
      this.roadViews.push({ g, minX: minX - pad, maxX: maxX + pad, minY: minY - pad, maxY: maxY + pad });
    }
  }

  private strokePolyline(g: Graphics, points: readonly { x: number; y: number }[]): void {
    const first = points[0];
    if (!first) return;
    g.beginPath();
    g.moveTo(first.x * S, first.y * S);
    for (let i = 1; i < points.length; i += 1) {
      const p = points[i]!;
      g.lineTo(p.x * S, p.y * S);
    }
    g.strokePath();
  }

  private drawRoad(g: Graphics, road: Road): void {
    const width = Math.round(ROAD_WIDTH[road.kind] * S);
    const pts = road.points;
    if (road.kind === "street" || road.kind === "industrial") {
      for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i]!;
        const b = pts[i + 1]!;
        const ax = a.x * S;
        const ay = a.y * S;
        const bx = b.x * S;
        const by = b.y * S;
        if (Math.abs(by - ay) < 1) {
          g.fillStyle(ART.shoulder, 1);
          g.fillRect(Math.min(ax, bx) - 3, ay - width / 2 - 3, Math.abs(bx - ax) + 6, width + 6);
          g.fillStyle(ART.asphalt, 1);
          g.fillRect(Math.min(ax, bx), ay - width / 2, Math.abs(bx - ax), width);
          g.fillStyle(ART.paintFaded, 1);
          g.fillRect(Math.min(ax, bx) + Math.abs(bx - ax) / 2 - 5, ay - 1, 10, 2);
        } else {
          g.fillStyle(ART.shoulder, 1);
          g.fillRect(ax - width / 2 - 3, Math.min(ay, by) - 3, width + 6, Math.abs(by - ay) + 6);
          g.fillStyle(ART.asphalt, 1);
          g.fillRect(ax - width / 2, Math.min(ay, by), width, Math.abs(by - ay));
          g.fillStyle(ART.paintFaded, 1);
          g.fillRect(ax - 1, Math.min(ay, by) + Math.abs(by - ay) / 2 - 5, 2, 10);
        }
      }
      return;
    }

    /* Main roads: thick strokes with a shoulder and a centre line. */
    g.lineStyle(width + 8, ART.shoulder, 1);
    this.strokePolyline(g, pts);
    g.lineStyle(width, ART.asphalt, 1);
    this.strokePolyline(g, pts);
    g.lineStyle(2, ART.paint, 1);
    this.strokePolyline(g, pts);
  }

  private indexBuildings(): void {
    for (const b of this.session.world.buildings) {
      const key = `${Math.floor((b.x * S) / CHUNK)}:${Math.floor((b.y * S) / CHUNK)}`;
      const list = this.buildingsByChunk.get(key);
      if (list) list.push(b);
      else this.buildingsByChunk.set(key, [b]);
    }
    for (const lot of this.session.world.lots) {
      const key = `${Math.floor((lot.x * S) / CHUNK)}:${Math.floor((lot.y * S) / CHUNK)}`;
      const list = this.lotsByChunk.get(key);
      if (list) list.push(lot);
      else this.lotsByChunk.set(key, [lot]);
    }
  }

  private buildPoiViews(): void {
    for (const poi of this.session.world.pois) {
      const g = this.add.graphics().setDepth(-45);
      if (poi.dock) drawDock(g, poi.dock, false, false);
      const color =
        poi.kind === "warehouse"
          ? VGA.cyan
          : poi.kind === "industry"
            ? VGA.maroon
            : poi.kind === "fuel"
              ? VGA.yellow
              : poi.kind === "rest"
                ? VGA.lime
                : poi.kind === "depot"
                  ? VGA.white
                  : poi.kind === "dealer"
                    ? VGA.magenta
                    : poi.kind === "workshop"
                      ? VGA.silver
                      : poi.kind === "toll"
                        ? VGA.yellow
                        : VGA.gray;
      drawPoiMarker(g, poi.x, poi.y, color);
      this.poiViews.push({ g, x: poi.x * S, y: poi.y * S });
    }
  }

  private cullWorld(): void {
    const view = this.view();
    const margin = 320;
    for (const road of this.roadViews) {
      road.g.setVisible(
        road.maxX >= view.x - margin &&
          road.minX <= view.x + view.w + margin &&
          road.maxY >= view.y - margin &&
          road.minY <= view.y + view.h + margin,
      );
    }
    for (const poi of this.poiViews) {
      poi.g.setVisible(
        poi.x >= view.x - margin && poi.x <= view.x + view.w + margin && poi.y >= view.y - margin && poi.y <= view.y + view.h + margin,
      );
    }
    for (const g of this.buildingChunks.values()) g.setVisible(false);
    const cx0 = Math.floor((view.x - margin) / CHUNK);
    const cx1 = Math.floor((view.x + view.w + margin) / CHUNK);
    const cy0 = Math.floor((view.y - margin) / CHUNK);
    const cy1 = Math.floor((view.y + view.h + margin) / CHUNK);
    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) this.ensureChunk(cx, cy);
    }
  }

  private ensureChunk(cx: number, cy: number): void {
    const key = `${cx}:${cy}`;
    let g = this.buildingChunks.get(key);
    if (g) {
      const idx = this.chunkOrder.indexOf(key);
      if (idx >= 0 && idx !== this.chunkOrder.length - 1) {
        this.chunkOrder.splice(idx, 1);
        this.chunkOrder.push(key);
      }
    } else {
      g = this.add.graphics().setDepth(-50);
      for (const lot of this.lotsByChunk.get(key) ?? []) drawLot(g, lot);
      for (const b of this.buildingsByChunk.get(key) ?? []) drawBuilding(g, b);
      this.buildingChunks.set(key, g);
      this.chunkOrder.push(key);
      while (this.chunkOrder.length > CHUNK_KEEP) {
        const old = this.chunkOrder.shift();
        if (!old) break;
        this.buildingChunks.get(old)?.destroy();
        this.buildingChunks.delete(old);
      }
    }
    g.setVisible(true);
  }

  private drawRoute(): void {
    const g = this.routeG;
    g.clear();
    const route = this.session.route;
    if (!route || route.points.length < 2) return;
    const view = this.view();
    for (let i = 0; i < route.points.length - 1; i += 1) {
      const a = route.points[i]!;
      const b = route.points[i + 1]!;
      const ax = a.x * S;
      const ay = a.y * S;
      const bx = b.x * S;
      const by = b.y * S;
      if (Math.max(ax, bx) < view.x - 200 || Math.min(ax, bx) > view.x + view.w + 200) continue;
      if (Math.max(ay, by) < view.y - 200 || Math.min(ay, by) > view.y + view.h + 200) continue;
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      for (let d = 0; d < len; d += 10) {
        const t = d / Math.max(1, len);
        box(g, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, angle, 5, 0.9, C.accent);
      }
    }
  }

  private drawMarkers(): void {
    const g = this.markerG;
    g.clear();
    const target = this.session.targetPoi;
    if (!target) return;
    const blink = Math.floor(this.clockMs / 300) % 2 === 0;
    const x = target.x * S;
    const y = target.y * S;
    const color = blink ? ART.dockActive : VGA.white;
    pixelEllipseOutline(g, Math.round(x), Math.round(y), 22, 22, color, 2);
    pixelEllipseOutline(g, Math.round(x), Math.round(y), 16, 16, color, 1);
    if (target.dock) {
      const d = target.dock;
      const dx = Math.round((d.x - d.w / 2) * S);
      const dy = Math.round((d.y - d.h / 2) * S);
      const dw = Math.round(d.w * S);
      const dh = Math.round(d.h * S);
      g.lineStyle(2, color, 1);
      g.strokeRect(dx, dy, dw, dh);
    }
    /* Floating arrow above the target. */
    const bob = blink ? 0 : 3;
    g.fillStyle(color, 1);
    g.fillTriangle(x - 8, y - 34 + bob, x + 8, y - 34 + bob, x, y - 24 + bob);
  }

  private drawTraffic(): void {
    const g = this.trafficG;
    g.clear();
    const view = this.view();
    const night = isNight(this.session.clockMin);
    for (const car of this.session.traffic.cars) {
      const x = car.x * S;
      const y = car.y * S;
      if (x < view.x - 80 || x > view.x + view.w + 80 || y < view.y - 80 || y > view.y + view.h + 80) continue;
      drawTrafficCar(g, car, night);
    }
  }

  private drawRigView(): void {
    const g = this.rigG;
    g.clear();
    const session = this.session;
    drawRig(g, session.rig, session.spec, {
      cargo: session.job?.loaded ?? false,
      night: isNight(session.clockMin),
      braking: this.inputState().brake,
    });
  }

  private drawOverlay(): void {
    const g = this.overlayG;
    g.clear();
    const session = this.session;
    const view = this.view();
    const night = isNight(session.clockMin);
    const darkness = night ? 0.44 : (1 - session.weather.visibility) * 0.3;
    if (darkness > 0.02) {
      g.fillStyle(MIX.night, darkness);
      g.fillRect(view.x - 40, view.y - 40, view.w + 80, view.h + 80);
    }
    if (night) {
      const rig = session.rig;
      const len = 55;
      const spread = 0.42;
      const pts: [number, number][] = [
        [rig.x * S, rig.y * S],
        [(rig.x + Math.cos(rig.heading - spread) * len) * S, (rig.y + Math.sin(rig.heading - spread) * len) * S],
        [(rig.x + Math.cos(rig.heading + spread) * len) * S, (rig.y + Math.sin(rig.heading + spread) * len) * S],
      ];
      ditherPolygon(g, pts, VGA.yellow, { rowStep: 6, period: 8, duty: 4 });
    }

    /* Rain and fog live in screen space. */
    const r = this.rainG;
    r.clear();
    const weather = session.weather.kind;
    if (weather === "fog") {
      r.fillStyle(VGA.silver, 0.1);
      r.fillRect(0, 0, this.scale.width, this.scale.height);
    }
    if (weather === "rain" || weather === "storm") {
      const count = weather === "storm" ? 90 : 50;
      r.lineStyle(1, VGA.silver, weather === "storm" ? 0.65 : 0.45);
      for (let i = 0; i < count; i += 1) {
        const x = (i * 97 + this.clockMs * 0.25) % this.scale.width;
        const y = (i * 53 + this.clockMs * 0.55) % this.scale.height;
        r.beginPath();
        r.moveTo(x, y);
        r.lineTo(x - 2, y + 9);
        r.strokePath();
      }
    }
  }

  /* ----------------------------------- UI ----------------------------------- */

  private renderUi(): void {
    this.drawMinimap();
    this.drawGps();
    this.drawDash();
    this.drawPrompt();
    this.drawMessages();
    this.drawLoading();
  }

  private mapX(x: number): number {
    return this.minimapRect.x + (x / WORLD_W) * this.minimapRect.w;
  }

  private mapY(y: number): number {
    return this.minimapRect.y + (y / WORLD_H) * this.minimapRect.h;
  }

  private drawMinimap(): void {
    if (this.minimapDirty) {
      this.minimapDirty = false;
      this.drawMinimapBase();
    }
    const g = this.minimapDyn;
    g.clear();
    const route = this.session.route;
    if (route && route.points.length > 1) {
      g.lineStyle(1, C.accent, 0.8);
      g.beginPath();
      const first = route.points[0]!;
      g.moveTo(this.mapX(first.x), this.mapY(first.y));
      for (let i = 1; i < route.points.length; i += 1) {
        const p = route.points[i]!;
        g.lineTo(this.mapX(p.x), this.mapY(p.y));
      }
      g.strokePath();
    }
    const target = this.session.targetPoi;
    if (target && Math.floor(this.clockMs / 300) % 2 === 0) {
      g.fillStyle(VGA.white, 1);
      g.fillRect(this.mapX(target.x) - 2, this.mapY(target.y) - 2, 4, 4);
    }
    const rig = this.session.rig;
    const mx = this.mapX(rig.x);
    const my = this.mapY(rig.y);
    g.fillStyle(VGA.yellow, 1);
    g.fillTriangle(
      mx + Math.cos(rig.heading) * 5,
      my + Math.sin(rig.heading) * 5,
      mx + Math.cos(rig.heading + 2.5) * 4,
      my + Math.sin(rig.heading + 2.5) * 4,
      mx + Math.cos(rig.heading - 2.5) * 4,
      my + Math.sin(rig.heading - 2.5) * 4,
    );
  }

  private drawMinimapBase(): void {
    const g = this.minimapBase;
    g.clear();
    const { x, y, w, h } = this.minimapRect;
    hardShadow(g, x, y, w, h, 2);
    bevelRect(g, x - 3, y - 3, w + 6, h + 6, {
      fill: C.fieldDeep,
      light: ART.panel,
      dark: ART.panelDark,
      thickness: 2,
    });
    g.fillStyle(MIX.deepGreen, 1);
    g.fillRect(x, y, w, h);

    /* Cities as dusty blocks. */
    for (const city of this.session.world.cities) {
      g.fillStyle(MIX.inkMuted, 1);
      g.fillRect(
        this.mapX(city.x - city.r * 0.8),
        this.mapY(city.y - city.r * 0.7),
        (city.r * 1.6 * w) / WORLD_W,
        (city.r * 1.3 * h) / WORLD_H,
      );
    }

    /* Roads. */
    for (const road of this.session.world.roads) {
      g.lineStyle(road.kind === "toll" ? 1.5 : 1, road.kind === "toll" ? VGA.yellow : VGA.silver, road.kind === "toll" ? 0.9 : 0.55);
      g.beginPath();
      const first = road.points[0];
      if (!first) continue;
      g.moveTo(this.mapX(first.x), this.mapY(first.y));
      for (let i = 1; i < road.points.length; i += 1) {
        const p = road.points[i]!;
        g.lineTo(this.mapX(p.x), this.mapY(p.y));
      }
      g.strokePath();
    }

    /* Facilities as coloured pips. */
    for (const poi of this.session.world.pois) {
      if (poi.kind === "harbor") continue;
      const color =
        poi.kind === "warehouse"
          ? VGA.cyan
          : poi.kind === "industry"
            ? VGA.maroon
            : poi.kind === "fuel"
              ? VGA.yellow
              : poi.kind === "rest"
                ? VGA.lime
                : poi.kind === "depot"
                  ? VGA.white
                  : poi.kind === "dealer"
                    ? VGA.magenta
                    : VGA.gray;
      g.fillStyle(color, 1);
      g.fillRect(this.mapX(poi.x) - 1, this.mapY(poi.y) - 1, 2, 2);
    }
  }

  private turnHint(): -1 | 0 | 1 {
    const route = this.session.route;
    if (!route) return 0;
    const rig = this.session.rig;
    let target: { x: number; y: number } | null = null;
    let best = Infinity;
    for (const p of route.points) {
      const d = Math.hypot(p.x - rig.x, p.y - rig.y);
      if (d > 45 && d < best) {
        best = d;
        target = p;
      }
    }
    if (!target) return 0;
    const diff = angleDiff(Math.atan2(target.y - rig.y, target.x - rig.x), rig.heading);
    return diff > 0.35 ? 1 : diff < -0.35 ? -1 : 0;
  }

  /** Remaining distance along the active route, from the nearest route point. */
  private remainingRoute(): { km: number; minutes: number } {
    const route = this.session.route;
    if (!route || route.points.length < 2) return { km: 0, minutes: 0 };
    const rig = this.session.rig;
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < route.points.length; i += 1) {
      const p = route.points[i]!;
      const d = Math.hypot(p.x - rig.x, p.y - rig.y);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    let len = 0;
    for (let i = bestIdx; i < route.points.length - 1; i += 1) {
      const a = route.points[i]!;
      const b = route.points[i + 1]!;
      len += Math.hypot(b.x - a.x, b.y - a.y);
    }
    const fraction = route.length > 0 ? len / route.length : 0;
    return { km: len / 1000, minutes: Math.max(0, Math.round(route.timeSec * fraction)) };
  }

  private drawGps(): void {
    const g = this.gpsG;
    g.clear();
    const { x, y, w, h } = this.gpsRect;
    hardShadow(g, x, y, w, h, 2);
    bevelRect(g, x, y, w, h, {
      fill: C.fieldDeep,
      light: ART.panel,
      dark: ART.panelDark,
      thickness: 2,
    });
    const target = this.session.targetPoi;
    if (!target) {
      this.gpsTitle.setText(this.session.job ? "KONTRAK SELESAI" : "TANPA KONTRAK").setPosition(x + 8, y + 6);
      this.gpsInfo.setText("M: papan kontrak").setPosition(x + 8, y + 24);
      return;
    }
    const remaining = this.remainingRoute();
    this.gpsTitle.setText(`TUJUAN: ${target.name.toUpperCase().slice(0, 22)}`).setPosition(x + 8, y + 6);
    this.gpsInfo
      .setText(`${remaining.km.toFixed(1)} km · tiba ${formatClock(this.session.clockMin + remaining.minutes)}`)
      .setPosition(x + 8, y + 24);
    const hint = this.turnHint();
    const cx = x + w - 22;
    const cy = y + h - 20;
    g.fillStyle(hint === 0 ? VGA.lime : VGA.yellow, 1);
    if (hint === 0) g.fillTriangle(cx, cy - 9, cx - 6, cy + 4, cx + 6, cy + 4);
    else if (hint < 0) g.fillTriangle(cx - 9, cy, cx + 4, cy - 7, cx + 4, cy + 7);
    else g.fillTriangle(cx + 9, cy, cx - 4, cy - 7, cx - 4, cy + 7);
  }

  private drawDash(): void {
    const g = this.dashG;
    g.clear();
    const { x, y, w, h } = this.dashRect;
    const visible = h > 0;
    for (const t of this.dashLabels) t.setVisible(visible);
    for (const t of this.dashValues) t.setVisible(visible);
    this.weatherText.setVisible(visible);
    if (!visible) return;

    hardShadow(g, x, y, w, h, 2);
    bevelRect(g, x, y, w, h, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 2,
    });

    const session = this.session;
    const pad = 6;
    const gap = 6;
    const wellW = Math.floor((w - pad * 2 - gap * 3) / 4);
    const wellH = h - pad * 2;
    const labels = [`SPEED km/h · G${session.rig.gear}`, "BENSIN", "TRUK", "SOPIR"];
    const values = [
      String(Math.round(session.speedKmh)).padStart(3, "0"),
      `${Math.round(session.rig.fuelL)} L`,
      `${Math.round(session.rig.damage)}%`,
      `${Math.round(session.fatigue)}%`,
    ];
    const meters = [
      session.speedKmh / 120,
      session.rig.fuelL / session.spec.tankL,
      session.rig.damage / 100,
      session.fatigue / 100,
    ];
    const colors = [
      ART.gauge,
      session.rig.fuelL < session.spec.tankL * 0.15 ? ART.gaugeDanger : ART.gauge,
      session.rig.damage > 60 ? ART.gaugeDanger : ART.gaugeWarn,
      session.fatigue > 80 ? ART.gaugeDanger : ART.gaugeWarn,
    ];
    for (let i = 0; i < 4; i += 1) {
      const wx = x + pad + i * (wellW + gap);
      const wy = y + pad;
      wellRect(g, wx, wy, wellW, wellH, ART.well, { light: ART.panelLight, dark: ART.panelDark });
      this.dashLabels[i]?.setText(labels[i] ?? "").setPosition(wx + 6, wy + 3);
      this.dashValues[i]
        ?.setText(values[i] ?? "")
        .setColor(hex(colors[i] ?? ART.gauge))
        .setPosition(wx + 6, wy + 16);
      this.drawMeter(g, wx + 6, wy + wellH - 8, wellW - 12, 10, meters[i] ?? 0, colors[i] ?? ART.gauge);
    }

    this.weatherText
      .setText(`${session.weather.label} · ${isNight(session.clockMin) ? "Malam" : "Siang"} · H${session.day}`)
      .setPosition(x + w - 6, y - 14);
  }

  private drawMeter(g: Graphics, x: number, y: number, w: number, segments: number, k: number, color: number): void {
    const gap = 2;
    const segW = Math.max(2, Math.floor((w - (segments - 1) * gap) / segments));
    const lit = Math.round(clamp(k, 0, 1) * segments);
    for (let i = 0; i < segments; i += 1) {
      pixelRect(g, x + i * (segW + gap), y, segW, 4, i < lit ? color : ART.gaugeDim);
    }
  }

  private drawPrompt(): void {
    const prompt = this.session.prompt();
    const text = prompt ? `E  ${prompt.text}` : "";
    if (text !== this.promptLabel) {
      this.promptLabel = text;
      this.promptText.setText(text);
    }
    this.promptText.setVisible(Boolean(prompt)).setPosition(Math.round(this.scale.width / 2), this.dashRect.y - 8);
  }

  private drawMessages(): void {
    this.messages = this.messages.filter((m) => m.until > this.clockMs);
    for (let i = 0; i < this.messageTexts.length; i += 1) {
      const msg = this.messages[this.messages.length - 1 - i];
      const text = this.messageTexts[i]!;
      if (!msg) {
        text.setVisible(false);
        continue;
      }
      const remaining = msg.until - this.clockMs;
      text
        .setVisible(true)
        .setText(msg.text)
        .setAlpha(remaining < 800 ? remaining / 800 : 1)
        .setColor(hex(msg.tone === "warn" ? VGA.yellow : msg.tone === "good" ? VGA.lime : VGA.white))
        .setPosition(this.dashRect.x + 2, this.dashRect.y - 30 - i * 18);
    }
  }

  private drawLoading(): void {
    const g = this.loadG;
    g.clear();
    const stage = this.session.stage;
    const busy = stage === "loading" || stage === "unloading";
    this.loadText.setVisible(busy);
    if (!busy) return;
    const w = Math.min(320, this.scale.width - 40);
    const barW = w - 8;
    const x = Math.round((this.scale.width - w) / 2);
    const y = Math.round(this.dashRect.y - 52);
    hardShadow(g, x, y, w, 20, 2);
    bevelRect(g, x, y, w, 20, { fill: ART.panel, light: ART.panelLight, dark: ART.panelDark, thickness: 2 });
    pixelRect(g, x + 4, y + 4, barW, 12, ART.well);
    const k = clamp(this.session.loadProgress, 0, 1);
    pixelRect(g, x + 4, y + 4, Math.round(barW * k), 12, stage === "loading" ? ART.gaugeWarn : ART.gauge);
    for (let i = 0; i < barW; i += 8) pixelRect(g, x + 4 + i, y + 4, 1, 12, MIX.deepGray);
    this.loadText
      .setText(`${stage === "loading" ? "MEMUAT" : "MEMBONGKAR"} ${Math.round(k * 100)}%`)
      .setPosition(Math.round(this.scale.width / 2), y - 4);
  }

  /* -------------------------------- messages -------------------------------- */

  private pushMessage(text: string, tone: MessageTone = "info"): void {
    this.messages.push({ text, tone, until: this.clockMs + 5000 });
    if (this.messages.length > 4) this.messages.shift();
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const hud = this.session.hudTexts();
    this.shell.setChip("money", hud.money);
    this.shell.setChip("rep", hud.rep);
    this.shell.setChip("cargo", hud.cargo);
    this.shell.setChip("clock", hud.clock);
  }

  /* -------------------------------- dialogs --------------------------------- */

  private row(title: string, sub: string, action?: HTMLElement | null): HTMLElement {
    return h(
      "div",
      {
        style:
          "display:flex;justify-content:space-between;gap:12px;align-items:center;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.12)",
      },
      h("div", {}, h("div", { text: title }), h("div", { text: sub, style: "opacity:0.7;font-size:0.85em" })),
      action ?? null,
    );
  }

  private button(label: string, onClick: () => void, disabled = false): HTMLElement {
    return h("button", { class: "shell-button", type: "button", disabled, onclick: onClick }, label);
  }

  private interact(): void {
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    const prompt = this.session.interact();
    if (!prompt) return;
    switch (prompt.kind) {
      case "fuel":
        if (prompt.poi) this.openFuel(prompt.poi);
        break;
      case "rest":
        this.openRest();
        break;
      case "repair":
        this.openRepair();
        break;
      case "dealer":
        this.openDealer();
        break;
      case "weigh":
        this.openWeigh();
        break;
      case "depot":
        this.openJobBoard(true);
        break;
      default:
        this.updateHud();
        break;
    }
  }

  private openJobBoard(business: boolean): void {
    const session = this.session;
    const body = h("div", {});
    body.append(
      h("p", {
        text: `Uang ${formatMoney(session.money)} · Reputasi ${session.reputation} · Utang ${formatMoney(session.debt)}`,
      }),
    );
    if (session.job) {
      const to = session.job.toId;
      body.append(h("p", { text: `Kontrak aktif: ${session.job.cargoName} ${session.job.tons} t → ${to}. Selesaikan dulu.` }));
    } else if (session.offers.length === 0) {
      body.append(h("p", { text: "Belum ada kontrak hari ini." }));
    } else {
      for (const offer of session.offers) body.append(this.offerRow(offer));
    }
    if (business) {
      body.append(h("h3", { text: "Usaha" }));
      body.append(
        this.row(
          `Utang ${formatMoney(session.debt)}`,
          "Bayar dengan uang yang ada.",
          this.button("Bayar", () => {
            session.payDebt(session.money);
            this.openJobBoard(true);
          }),
        ),
      );
      body.append(
        h("p", {
          text: `Pengiriman ${session.progress.stats.deliveries} · gagal ${session.progress.stats.failed} · pendapatan ${formatMoney(session.progress.stats.earnings)} · jarak ${session.progress.stats.distanceKm} km`,
        }),
      );
    }
    this.shell.showDialog("jobboard", {
      title: business ? "Depo - Kontrak & Usaha" : "Papan Kontrak",
      wide: true,
      body,
      actions: [{ label: "Tutup" }],
    });
  }

  private offerRow(offer: JobOffer): HTMLElement {
    const session = this.session;
    const locked = session.job !== null;
    const lowRep = offer.repReq > session.reputation;
    return this.row(
      `${offer.cargo.name} · ${offer.tons} t`,
      `${offer.from.name} → ${offer.to.name} · ${offer.distanceKm} km · ${formatMoney(offer.pay)} · tenggat ${(offer.deadlineMin / 60).toFixed(1).replace(".", ",")} jam${offer.repReq > 0 ? ` · rep ${offer.repReq}` : ""}`,
      this.button(
        "Terima",
        () => {
          if (session.acceptOffer(offer)) {
            this.shell.hideDialog("jobboard");
            this.updateHud();
          }
        },
        locked || lowRep,
      ),
    );
  }

  private openFuel(poi: Poi): void {
    const session = this.session;
    const missing = Math.max(0, Math.round(session.spec.tankL - session.rig.fuelL));
    const actions: DialogAction[] = [];
    if (missing > 0) {
      actions.push({
        label: `Isi penuh (${missing} L)`,
        variant: "primary",
        onClick: () => {
          session.refuel(missing);
          this.updateHud();
        },
      });
      actions.push({
        label: "Isi 50 L",
        onClick: () => {
          session.refuel(50);
          this.updateHud();
        },
      });
    }
    actions.push({ label: "Tutup" });
    this.shell.showDialog("station", {
      title: poi.name,
      body: h(
        "div",
        {},
        h("p", { text: `Bensin: ${Math.round(session.rig.fuelL)} / ${session.spec.tankL} L` }),
        h("p", { text: `Harga ${formatMoney(FUEL_PRICE)}/L · Uang ${formatMoney(session.money)}` }),
      ),
      actions,
    });
  }

  private openRest(): void {
    this.shell.showDialog("rest", {
      title: "Rest Area",
      body: h(
        "div",
        {},
        h("p", { text: `Lelah: ${Math.round(this.session.fatigue)}% · Jam ${formatClock(this.session.clockMin)}` }),
        h("p", { text: "Berhenti sejenak sebelum lelah menekan setir." }),
      ),
      actions: [
        {
          label: "Istirahat 45 menit",
          variant: "primary",
          onClick: () => {
            this.session.rest(45);
            this.updateHud();
          },
        },
        {
          label: "Tidur sampai pagi",
          onClick: () => {
            this.session.rest(0, true);
            this.updateHud();
          },
        },
        { label: "Batal" },
      ],
    });
  }

  private openRepair(): void {
    const session = this.session;
    const cost = session.repairCost();
    const actions: DialogAction[] = [];
    if (session.rig.damage > 0.5) {
      actions.push({
        label: `Perbaiki (${formatMoney(cost)})`,
        variant: "primary",
        onClick: () => {
          session.repair();
          this.updateHud();
        },
      });
    }
    actions.push({ label: "Tutup" });
    this.shell.showDialog("repair", {
      title: "Bengkel",
      body: h(
        "div",
        {},
        h("p", { text: `Kerusakan truk: ${Math.round(session.rig.damage)}%` }),
        h("p", { text: `Biaya perbaikan: ${formatMoney(cost)} · Uang ${formatMoney(session.money)}` }),
      ),
      actions,
    });
  }

  private openDealer(): void {
    const session = this.session;
    const body = h("div", {});
    body.append(h("p", { text: `Uang ${formatMoney(session.money)} · Truk aktif ${session.spec.name}` }));
    body.append(h("h3", { text: "Truk" }));
    for (const model of TRUCKS) {
      const ownedIndex = session.progress.owned.findIndex((t) => t.modelId === model.id);
      const owned = ownedIndex >= 0;
      const active = owned && session.progress.activeTruck === ownedIndex;
      body.append(
        this.row(
          `${model.name} · ${model.kind === "semi" ? "Semi-trailer" : "Rigid"}`,
          `${model.blurb} ${owned ? "" : `Harga ${formatMoney(model.price)}.`}`,
          owned
            ? this.button(active ? "Dipakai" : "Pakai", () => {
                session.switchTruck(ownedIndex);
                this.openDealer();
                this.updateHud();
              }, active)
            : this.button(formatMoney(model.price), () => {
                if (session.buyTruck(model.id)) {
                  this.openDealer();
                  this.updateHud();
                }
              }),
        ),
      );
    }
    body.append(h("h3", { text: `Upgrade - ${session.spec.name}` }));
    for (const up of UPGRADES) {
      const level = session.owned.upgrades[up.id];
      const cost = upgradeCost(up.id, level);
      body.append(
        this.row(
          `${up.name} Lv${level}`,
          up.desc,
          level >= up.maxLevel
            ? h("span", { text: "MAX" })
            : this.button(formatMoney(cost), () => {
                if (session.buyUpgrade(up.id)) {
                  this.openDealer();
                  this.updateHud();
                }
              }),
        ),
      );
    }
    this.shell.showDialog("dealer", { title: "Dealer & Bengkel", wide: true, body, actions: [{ label: "Tutup" }] });
  }

  private openWeigh(): void {
    const result = this.session.weigh();
    this.shell.showDialog("weigh", {
      title: "Jembatan Timbang",
      body: h(
        "div",
        {},
        h("p", { text: `Muatan: ${result.tons} t · Batas legal: ${result.legal} t` }),
        h("p", { text: result.over ? `KELEBIHAN MUATAN - denda ${formatMoney(result.fine)}.` : "Muatan aman. Jalan terus." }),
      ),
      actions: [{ label: "Tutup" }],
    });
    this.updateHud();
  }

  private showResult(outcome: DeliveryOutcome): void {
    this.updateHud();
    this.shell.showDialog("result", {
      title: outcome.won ? "Pengiriman selesai" : "Pengiriman gagal",
      outcome: outcome.won ? "win" : "lose",
      body: h(
        "div",
        {},
        h("p", { text: `${outcome.cargoName} ${outcome.tons} t · ${outcome.fromName} → ${outcome.toName}` }),
        h("p", { text: `${outcome.distanceKm} km · ${outcome.reason}` }),
        h("p", { text: `Bayaran ${formatMoney(outcome.basePay)} · bonus parkir ${formatMoney(outcome.parkingBonus)}` }),
        h("p", { text: `Potongan rusak ${formatMoney(outcome.damagePenalty)} · terlambat ${formatMoney(outcome.latePenalty)}` }),
        h("p", { text: `Diterima: ${formatMoney(outcome.total)}` }),
      ),
      actions: [{ label: "Lanjut", variant: "primary" }],
    });
  }

  private confirmTow(): void {
    this.shell.showDialog("tow", {
      title: "Derek truk?",
      body: h("p", { text: `Truk diderek ke depo Baruna. Biaya ${formatMoney(TOW_FEE)}.` }),
      actions: [
        {
          label: "Ya, derek",
          variant: "primary",
          onClick: () => {
            this.session.cheatTow();
            this.updateHud();
          },
        },
        { label: "Batal" },
      ],
    });
  }

  private confirmNewCareer(): void {
    this.shell.showDialog("newcareer", {
      title: "Karir baru?",
      body: h("p", { text: "Progres karir sekarang akan dihapus dan diganti karir baru dari nol." }),
      actions: [
        {
          label: "Mulai karir baru",
          variant: "primary",
          onClick: () => {
            this.session.newCareer();
            this.updateHud();
          },
        },
        { label: "Batal" },
      ],
    });
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.showDialog("help", {
      title: "How to play - Truck Simulator",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
    return h(
      "div",
      {},
      section("Karir", [
        "Kamu sopir truk di jaringan tiga kota industri. Terima kontrak di papan (M), muat kargo di gudang, antar ke industri, lalu bongkar untuk dibayar.",
        "Uang dipakai untuk bensin, perbaikan, upgrade, truk baru dan cicilan utang. Reputasi membuka kontrak yang lebih mahal.",
        "Parkir rapi di dock memberi bonus. Kargo yang rusak memotong bayaran; terlambat kena potongan.",
      ]),
      section("Mengemudi", [
        "W / panah atas gas, S / panah bawah rem dan mundur, A / D atau kiri / kanan setir. Spasi rem tangan.",
        "Truk berat punya inersia: mulai belok lebih awal, lepas gas sebelum dock.",
        "Semi-trailer mundur: belok berlawanan dari arah yang kamu mau. Pelan-pelan.",
      ]),
      section("Di jalan", [
        "E untuk aksi (muat, isi bensin, istirahat, bengkel, dealer, timbang, depo).",
        "M papan kontrak · R derek ke depo · H bantuan. Jeda lewat tombol pause.",
        "Hujan mengurangi grip, malam mengurangi pandangan. Kelelahan menekan setir: istirahat di rest area.",
        "Kelebihan muatan kena denda di jembatan timbang; kecepatan berlebih kena kamera. Gerbang tol memotong biaya.",
      ]),
    );
  }

  openCheats(): void {
    const session = this.session;
    const body = h("div", {});
    body.append(
      this.row("Uang +Rp10 jt", "Saldo darurat.", this.button("Tambah", () => session.cheatMoney(10_000_000))),
      this.row("Isi bensin", "Tangki penuh.", this.button("Isi", () => session.cheatFuel())),
      this.row("Jam +6", "Maju enam jam.", this.button("Maju", () => session.cheatTime(6))),
      this.row("Derek ke depo", "Biaya tow.", this.button("Derek", () => session.cheatTow())),
      this.row("Teleport: Depo Baruna", "Kota pelabuhan.", this.button("Ke Baruna", () => session.cheatTeleport("depot-baruna"))),
      this.row("Teleport: Depo Baja", "Kota industri.", this.button("Ke Baja", () => session.cheatTeleport("depot-baja"))),
      this.row("Teleport: Depo Tani", "Lembah pertanian.", this.button("Ke Tani", () => session.cheatTeleport("depot-tani"))),
      this.row("Teleport: Gudang Baja", "Gudang kargo.", this.button("Ke Gudang", () => session.cheatTeleport("wh-baja"))),
      this.row("Teleport: Dealer Baja", "Beli truk & upgrade.", this.button("Ke Dealer", () => session.cheatTeleport("dealer-baja"))),
      this.row("Teleport: Rest Selatan", "Rest area tol.", this.button("Ke Rest", () => session.cheatTeleport("rest-south"))),
    );
    if (session.job) {
      body.append(
        this.row("Teleport: Titik Muat", session.job.fromId, this.button("Ke Muat", () => session.cheatTeleport(session.job!.fromId))),
        this.row("Teleport: Titik Bongkar", session.job.toId, this.button("Ke Bongkar", () => session.cheatTeleport(session.job!.toId))),
      );
    }
    this.shell.showDialog("cheats", { title: "Cheats", body, actions: [{ label: "Tutup" }] });
  }

  /* ------------------------------ game-menu API ----------------------------- */

  setPaused(paused: boolean): void {
    this.session.paused = paused;
    this.keys.clear();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  requestTow(): void {
    this.confirmTow();
  }

  requestNewCareer(): void {
    this.confirmNewCareer();
  }

  dispose(): void {
    this.session.save();
  }
}
