/*
 * Phaser view for Ship Simulator's open world. Rules and physics live in
 * logic.ts/session.ts; this file draws the archipelago, the ship, the
 * instruments and the port dialogs, and turns keyboard, pointer and touch-pad
 * input into telegraph orders and rudder commands.
 *
 * Two cameras: the main camera follows the ship through the world at a fixed
 * zoom, while a second, unzoomed camera renders the 960x540 instrument layer
 * (telegraph, radar, contract panel, map). Every static prop within reach is
 * culled because Phaser does not cull game objects itself.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  MIX,
  VGA,
  bevelRect,
  ditherEllipse,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import { cheatAction, cheatSection } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ORDER_LABELS,
  ORDER_SHORT,
  WEATHER_LABELS,
  cargoSpec,
  checkBerth,
  clockLabel,
  compassDegrees,
  compassLabel,
  darkness,
  isNight,
  radarRange,
  shipKnots,
  shipSpeed,
  type DeliveryResult,
} from "./logic";
import { ShipSimulatorSession, type MessageTone, type PortSnapshot } from "./session";
import {
  WORLD_H,
  WORLD_W,
  type Island,
  type Port,
  type Rock,
  type Vec,
  clamp,
  portById,
} from "./world";

const VIEW_W = 960;
const VIEW_H = 540;
const WORLD_ZOOM = 2.5;
const HUD_INTERVAL_MS = 120;

const SEA = VGA.teal;
const SEA_DEEP = MIX.deepTeal;
const SEA_NIGHT = MIX.deepNavy;
const WAVE = VGA.cyan;
const FOAM = VGA.white;
const SAND = MIX.brownLight;
const LAND = VGA.green;
const LAND_HILL = MIX.deepGreen;
const LAND_DARK = MIX.deepOlive;
const CONCRETE = VGA.gray;
const CONCRETE_LIGHT = VGA.silver;
const PANEL = MIX.night;

interface ScreenPoint {
  x: number;
  y: number;
}

interface WakeParticle {
  x: number;
  y: number;
  heading: number;
  side: number;
  age: number;
  max: number;
}

interface LogLine {
  text: string;
  tone: MessageTone;
  age: number;
}

export interface ShipSceneHooks {
  onHelp: () => void;
}

export class ShipSimulatorScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ShipSceneHooks;
  private readonly session: ShipSimulatorSession;

  private terrainG!: Phaser.GameObjects.Graphics;
  private waterG!: Phaser.GameObjects.Graphics;
  private propG!: Phaser.GameObjects.Graphics;
  private guideG!: Phaser.GameObjects.Graphics;
  private shipG!: Phaser.GameObjects.Graphics;
  private uiG!: Phaser.GameObjects.Graphics;
  private nightShade!: Phaser.GameObjects.Rectangle;
  private weatherShade!: Phaser.GameObjects.Rectangle;
  private uiCamera: Phaser.Cameras.Scene2D.Camera | null = null;

  private worldObjects: Phaser.GameObjects.GameObject[] = [];
  private uiObjects: Phaser.GameObjects.GameObject[] = [];

  private telegraphText!: Phaser.GameObjects.Text;
  private speedText!: Phaser.GameObjects.Text;
  private headingText!: Phaser.GameObjects.Text;
  private rudderText!: Phaser.GameObjects.Text;
  private fuelText!: Phaser.GameObjects.Text;
  private hullText!: Phaser.GameObjects.Text;
  private cargoText!: Phaser.GameObjects.Text;
  private moneyText!: Phaser.GameObjects.Text;
  private clockText!: Phaser.GameObjects.Text;
  private weatherText!: Phaser.GameObjects.Text;
  private contractTitle!: Phaser.GameObjects.Text;
  private contractBody!: Phaser.GameObjects.Text;
  private messageText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private mapTitle!: Phaser.GameObjects.Text;
  private mapHint!: Phaser.GameObjects.Text;
  private mapLabels: Phaser.GameObjects.Text[] = [];

  private keys = { left: false, right: false };
  private pointerDir = 0;
  private mapOpen = false;
  private padVisible = false;
  private layoutScale = 1;
  private waveTime = 0;
  private hudAccum = 0;
  private log: LogLine[] = [];
  private wake: WakeParticle[] = [];
  private wakeAcc = 0;

  constructor(shell: GameShell, hooks: ShipSceneHooks) {
    super("ship-simulator");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ShipSimulatorSession({
      onHud: () => this.updateHud(),
      onMessage: (text, tone) => this.pushMessage(text, tone ?? "info"),
      onDocked: (portId) => {
        if (portId) this.openPortPanel("main");
        else this.shell.hideDialog("port");
      },
      onDelivery: (result) => this.showDeliveryResult(result),
      onSunk: () => this.showSunk(),
    });
  }

  /* ------------------------------ lifecycle ------------------------------ */

  create(): void {
    this.cameras.main.setBackgroundColor(SEA_NIGHT);
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);

    this.terrainG = this.trackWorld(this.add.graphics());
    this.waterG = this.trackWorld(this.add.graphics());
    this.nightShade = this.trackWorld(
      this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, MIX.night).setAlpha(0).setVisible(false),
    );
    this.propG = this.trackWorld(this.add.graphics());
    this.guideG = this.trackWorld(this.add.graphics());
    this.shipG = this.trackWorld(this.add.graphics());
    this.weatherShade = this.trackWorld(
      this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, VGA.white).setAlpha(0).setVisible(false),
    );
    this.uiG = this.trackUi(this.add.graphics());

    this.createTexts();
    this.drawTerrain();

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.mountUiCamera();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);

    this.pushMessage("Selamat datang, Kapten. Berlayar ke pelabuhan terdekat, tekan F untuk radio.", "info");
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.worldObjects = [];
      this.uiObjects = [];
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.1, delta / 1000);
    this.waveTime += dt;
    this.pollPad();
    this.session.setRudder(
      this.keys.left || this.pointerDir < 0 || this.shell.isControlDown(0, "left"),
      this.keys.right || this.pointerDir > 0 || this.shell.isControlDown(0, "right"),
    );
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen() || this.mapOpen;
    if (!frozen) this.session.advance(dt);
    this.stepEffects(dt);
    this.render();
    this.hudAccum += delta;
    if (this.hudAccum >= HUD_INTERVAL_MS) {
      this.hudAccum = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.keys.left = false;
      this.keys.right = false;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restartToPort();
    this.updateHud();
  }

  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.updateHud();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("result") || this.shell.isDialogOpen("port")) return;
    this.hooks.onHelp();
  }

  showCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    this.shell.showCheats(() => ({
      note: "Solo only. Cheat tidak mengubah progres tersimpan.",
      sections: [
        cheatSection("company", "Perusahaan", [
          cheatAction("money", "Uang +10.000", () => {
            this.session.cheatMoney(10000);
            this.updateHud();
          }),
          cheatAction("fuel", "Isi bahan bakar", () => {
            this.session.cheatFuel();
            this.updateHud();
          }),
          cheatAction("repair", "Perbaiki lambung", () => {
            this.session.cheatRepair();
            this.updateHud();
          }),
          cheatAction("dock", "Sandar instan di pelabuhan terdekat", () => {
            this.shell.hideDialog("cheats");
            this.session.cheatDock();
            this.updateHud();
          }),
          cheatAction("dockDest", "Sandar di tujuan kontrak", () => {
            const dest = this.session.contract?.toPort;
            if (!dest) {
              this.session.message("Tidak ada kontrak aktif.", "warn");
              return;
            }
            this.shell.hideDialog("cheats");
            this.session.cheatDock(dest);
            this.updateHud();
          }),
        ]),
      ],
    }));
  }

  /* ------------------------------ input ------------------------------ */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const { originX } = this.metrics();
    const local = (pointer.x - originX) / this.layoutScale;
    if (local < 0 || local > VIEW_W) return;
    this.pointerDir = local < VIEW_W / 2 ? -1 : 1;
  }

  private handlePointerUp(): void {
    this.pointerDir = 0;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    const code = keyCode(event);

    // The shell owns Escape and the pause menu: never fight it for keys.
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (code === "KeyH" && !event.repeat) {
        event.preventDefault();
        this.toggleHelp();
      }
      return;
    }
    // Space/Enter belong to a focused toolbar button, not to the game.
    if ((code === "Space" || code === "Enter") && target instanceof HTMLElement && target.closest("button")) return;

    switch (code) {
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = true;
        event.preventDefault();
        return;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = true;
        event.preventDefault();
        return;
      default:
        break;
    }
    if (event.repeat) return;
    switch (code) {
      case "ArrowUp":
      case "KeyW":
        event.preventDefault();
        this.session.telegraph(1);
        break;
      case "ArrowDown":
      case "KeyS":
        event.preventDefault();
        this.session.telegraph(-1);
        break;
      case "Space":
        event.preventDefault();
        this.session.tryMoor();
        break;
      case "KeyF":
        event.preventDefault();
        this.session.requestDocking();
        break;
      case "KeyM":
        event.preventDefault();
        this.toggleMap();
        break;
      case "KeyE":
        event.preventDefault();
        if (this.session.dockedPort) this.openPortPanel("main");
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    const code = keyCode(event);
    if (code === "ArrowLeft" || code === "KeyA") this.keys.left = false;
    if (code === "ArrowRight" || code === "KeyD") this.keys.right = false;
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "up")) this.session.telegraph(1);
    if (this.shell.consumePress(0, "down")) this.session.telegraph(-1);
    if (this.shell.consumePress(0, "moor")) this.session.tryMoor();
    if (this.shell.consumePress(0, "radio")) this.session.requestDocking();
    if (this.shell.consumePress(0, "map")) this.toggleMap();
  }

  private toggleMap(): void {
    this.mapOpen = !this.mapOpen;
    for (const label of this.mapLabels) label.setVisible(this.mapOpen);
    this.mapTitle.setVisible(this.mapOpen);
    this.mapHint.setVisible(this.mapOpen);
    this.setInstrumentTextVisible(!this.mapOpen);
  }

  private setInstrumentTextVisible(visible: boolean): void {
    for (const text of [
      this.telegraphText,
      this.speedText,
      this.headingText,
      this.rudderText,
      this.fuelText,
      this.hullText,
      this.cargoText,
      this.moneyText,
      this.clockText,
      this.weatherText,
      this.contractTitle,
      this.contractBody,
      this.hintText,
      this.messageText,
    ]) {
      text.setVisible(visible);
    }
  }

  /* ------------------------------ layout ------------------------------ */

  private metrics(): { originX: number; originY: number; scale: number } {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(130, height * 0.22) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const scale = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.1, 4);
    return {
      originX: (width - VIEW_W * scale) / 2,
      originY: margin + Math.max(0, (availableH - VIEW_H * scale) / 2),
      scale,
    };
  }

  private layout(): void {
    if (!this.uiCamera) return;
    const { originX, originY, scale } = this.metrics();
    this.layoutScale = scale;
    const main = this.cameras.main;
    main.setViewport(originX, originY, VIEW_W * scale, VIEW_H * scale);
    main.setZoom(scale * WORLD_ZOOM);
    this.uiCamera.setViewport(originX, originY, VIEW_W * scale, VIEW_H * scale);
    this.uiCamera.setZoom(scale);
  }

  /* ------------------------------ camera ------------------------------ */

  private followCamera(): void {
    const cam = this.cameras.main;
    const ship = this.session.ship;
    const lead = 40;
    const focusX = ship.x + Math.cos(ship.heading) * lead;
    const focusY = ship.y + Math.sin(ship.heading) * lead;
    // The camera zooms around its centre, so keeping an object centred means
    // scrolling to `position - half the viewport`, independent of zoom.
    const targetX = clamp(focusX - cam.width / 2, 0, Math.max(0, WORLD_W - cam.width / cam.zoom));
    const targetY = clamp(focusY - cam.height / 2, 0, Math.max(0, WORLD_H - cam.height / cam.zoom));
    cam.scrollX += (targetX - cam.scrollX) * 0.14;
    cam.scrollY += (targetY - cam.scrollY) * 0.14;
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    this.followCamera();
    this.drawWaves();
    this.drawProps();
    this.drawGuide();
    this.drawPlayerShip();
    this.drawNight();
    this.drawWeather();
    this.drawUi();
    this.refreshTexts();
  }

  private trackWorld<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.worldObjects.push(obj);
    return obj;
  }

  private trackUi<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.uiObjects.push(obj);
    return obj;
  }

  private mountUiCamera(): void {
    this.uiCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.uiCamera.setOrigin(0, 0);
    this.uiCamera.setScroll(0, 0);
    this.cameras.main.ignore(this.uiObjects);
    this.uiCamera.ignore(this.worldObjects);
  }

  /* ------------------------------ text ------------------------------ */

  private createTexts(): void {
    const text = (
      x: number,
      y: number,
      size: 12 | 14 | 16 | 24 | 32 | 40,
      color: number,
      options: { family?: "ui" | "display"; wrap?: number; origin?: number } = {},
    ): Phaser.GameObjects.Text => {
      const style = pixelTextStyle(size, hex(color), { family: options.family ?? "ui" });
      if (options.wrap) style.wordWrap = { width: options.wrap };
      const obj = this.trackUi(this.add.text(x, y, "", style).setOrigin(options.origin ?? 0, 0));
      return obj;
    };

    this.telegraphText = text(22, 18, 16, VGA.yellow, { family: "display" });
    this.speedText = text(232, 14, 24, VGA.white, { family: "display" });
    this.headingText = text(232, 44, 14, VGA.cyan);
    this.rudderText = text(232, 62, 12, VGA.silver);
    this.fuelText = text(20, 472, 12, VGA.white);
    this.hullText = text(20, 496, 12, VGA.white);
    this.cargoText = text(20, 456, 12, VGA.yellow);
    this.moneyText = text(VIEW_W - 160, 182, 16, VGA.lime, { family: "display" });
    this.clockText = text(VIEW_W - 160, 204, 12, VGA.white);
    this.weatherText = text(VIEW_W - 160, 220, 12, VGA.cyan);
    this.contractTitle = text(VIEW_W - 250, 398, 14, VGA.yellow, { family: "display" });
    this.contractBody = text(VIEW_W - 250, 424, 12, VGA.black, { wrap: 228 });
    this.messageText = text(250, 414, 12, VGA.white, { wrap: 430 });
    this.hintText = text(250, 388, 12, VGA.cyan, { wrap: 430 });
    this.mapTitle = text(40, 26, 24, VGA.cyan, { family: "display" });
    this.mapTitle.setText("PETA PELAYARAN");
    this.mapHint = text(VIEW_W - 240, 30, 12, VGA.silver);
    this.mapHint.setText("M: tutup peta");
    this.mapTitle.setVisible(false);
    this.mapHint.setVisible(false);

    this.mapLabels = this.session.world.ports.map((port) => {
      const label = text(0, 0, 12, VGA.white);
      label.setText(port.name.replace("Pelabuhan ", ""));
      label.setVisible(false);
      return label;
    });
  }

  /* ------------------------------ static world ------------------------------ */

  private drawTerrain(): void {
    const g = this.terrainG;
    g.clear();
    pixelRect(g, 0, 0, WORLD_W, WORLD_H, SEA);
    for (const island of this.session.world.islands) this.drawIsland(g, island);
    for (const port of this.session.world.ports) this.drawPort(g, port);
    for (const rock of this.session.world.rocks) this.drawRock(g, rock);
  }

  /** Landmass: shallow halo, beach, two green steps and a few trees. */
  private drawIsland(g: Phaser.GameObjects.Graphics, island: Island): void {
    const polygon = island.polygon;
    for (let i = 0; i < polygon.length; i += 1) {
      const a = polygon[i]!;
      const b = polygon[(i + 1) % polygon.length]!;
      pixelLine(g, a.x, a.y, b.x, b.y, VGA.cyan, 16);
    }
    for (let i = 0; i < polygon.length; i += 1) {
      const a = polygon[i]!;
      const b = polygon[(i + 1) % polygon.length]!;
      pixelLine(g, a.x, a.y, b.x, b.y, VGA.teal, 8);
    }
    const points = polygonPoints(polygon);
    fillPolygon(g, points, SAND);
    const inner = shrinkPolygon(polygon, 0.94);
    fillPolygon(g, polygonPoints(inner), LAND);
    const hills = shrinkPolygon(polygon, 0.72);
    ditherPolygon(g, polygonPoints(hills), LAND_HILL, { rowStep: 4, period: 8, duty: 4 });
    const peak = shrinkPolygon(polygon, 0.42);
    ditherPolygon(g, polygonPoints(peak), LAND_DARK, { rowStep: 4, period: 8, duty: 5 });

    const rand = mulberry32From(island.cx * 13 + island.cy);
    const trees = Math.round(island.r / 34);
    for (let i = 0; i < trees; i += 1) {
      const angle = rand() * Math.PI * 2;
      const radius = Math.sqrt(rand()) * island.r * 0.62;
      const x = Math.round(island.cx + Math.cos(angle) * radius);
      const y = Math.round(island.cy + Math.sin(angle) * radius * 0.82);
      pixelRect(g, x, y - 4, 2, 5, MIX.brown);
      pixelRect(g, x - 3, y - 8, 8, 5, LAND_HILL);
      pixelRect(g, x - 1, y - 10, 4, 3, VGA.green);
    }
  }

  private drawPort(g: Phaser.GameObjects.Graphics, port: Port): void {
    const pier = port.pier;
    const cos = Math.cos(pier.angle);
    const sin = Math.sin(pier.angle);
    const corners: ScreenPoint[] = [
      { x: -pier.length / 2, y: -pier.width / 2 },
      { x: pier.length / 2, y: -pier.width / 2 },
      { x: pier.length / 2, y: pier.width / 2 },
      { x: -pier.length / 2, y: pier.width / 2 },
    ].map((p) => ({ x: pier.x + p.x * cos - p.y * sin, y: pier.y + p.x * sin + p.y * cos }));

    // Dredged basin hint: a pair of paler rings, no heavy dither.
    pixelEllipseOutline(g, port.basin.x, port.basin.y, 168, 148, MIX.deepTeal, 2);
    pixelEllipseOutline(g, port.basin.x, port.basin.y, 120, 104, MIX.deepTeal, 1);

    const pts = corners.map((p) => [Math.round(p.x), Math.round(p.y)] as [number, number]);
    fillPolygon(g, pts, CONCRETE);
    for (let i = 0; i < corners.length; i += 1) {
      const a = corners[i]!;
      const b = corners[(i + 1) % corners.length]!;
      pixelLine(g, a.x, a.y, b.x, b.y, MIX.inkMuted, 2);
    }
    pixelLine(g, corners[0]!.x, corners[0]!.y, corners[1]!.x, corners[1]!.y, CONCRETE_LIGHT, 2);

    // Warehouses and a pair of cranes along the pier.
    const along = (t: number): ScreenPoint => ({ x: pier.x + cos * t * pier.length, y: pier.y + sin * t * pier.length });
    for (const t of [-0.25, 0.05, 0.32]) {
      const p = along(t);
      polyRect(g, p.x, p.y, pier.angle, 18, 14, VGA.maroon);
      polyRect(g, p.x, p.y, pier.angle, 14, 10, VGA.silver);
    }
    for (const t of [-0.05, 0.4]) {
      const p = along(t);
      const side = 8;
      const legX = p.x - sin * side;
      const legY = p.y + cos * side;
      pixelLine(g, p.x, p.y, legX, legY, VGA.yellow, 2);
      pixelLine(g, legX, legY, legX + cos * 10, legY + sin * 10, VGA.yellow, 2);
      pixelRect(g, legX - 1, legY - 1, 3, 3, VGA.red);
    }

    // Breakwater arms.
    for (const arm of port.breakwaters) {
      pixelLine(g, arm.ax, arm.ay, arm.bx, arm.by, MIX.inkMuted, arm.r * 2);
      pixelLine(g, arm.ax, arm.ay, arm.bx, arm.by, CONCRETE, arm.r * 2 - 4);
      for (let t = 0; t <= 1; t += 0.1) {
        const x = arm.ax + (arm.bx - arm.ax) * t;
        const y = arm.ay + (arm.by - arm.ay) * t;
        pixelRect(g, x - 2, y - 2, 4, 4, VGA.silver);
      }
    }

    // Lighthouse tower at the breakwater head.
    const lh = port.lighthouse;
    pixelEllipse(g, lh.x, lh.y + 4, 8, 3, MIX.inkMuted);
    pixelRect(g, lh.x - 4, lh.y - 14, 8, 18, VGA.white);
    for (let y = -14; y < 4; y += 6) pixelRect(g, lh.x - 4, lh.y + y, 8, 3, VGA.red);
    pixelRect(g, lh.x - 5, lh.y - 20, 10, 6, VGA.black);
    pixelRect(g, lh.x - 3, lh.y - 19, 6, 4, VGA.yellow);

    // Quay-side mooring bollards.
    for (const berth of port.berths) {
      const bx = berth.x + Math.cos(berth.angle) * berth.length * 0.4;
      const by = berth.y + Math.sin(berth.angle) * berth.length * 0.4;
      pixelRect(g, bx - 1, by - 1, 3, 3, VGA.black);
    }
  }

  private drawRock(g: Phaser.GameObjects.Graphics, rock: Rock): void {
    ditherEllipse(g, rock.x, rock.y, rock.r + 12, rock.r + 8, VGA.cyan, { cellX: 2, cellY: 2 });
    pixelEllipse(g, rock.x, rock.y + 3, rock.r, rock.r * 0.8, VGA.gray);
    pixelEllipse(g, rock.x - 3, rock.y, rock.r * 0.7, rock.r * 0.55, MIX.silverLight);
    pixelEllipse(g, rock.x + 4, rock.y + 2, rock.r * 0.4, rock.r * 0.3, MIX.inkMuted);
  }

  /* ------------------------------ dynamic world ------------------------------ */

  private drawWaves(): void {
    const g = this.waterG;
    g.clear();
    const view = this.cameras.main.worldView;
    const night = isNight(this.session.clockMin);
    const storm = this.session.weather.state === "storm";
    const crest = night ? MIX.deepTeal : storm ? VGA.white : WAVE;
    const foam = night ? VGA.navy : FOAM;
    const step = storm ? 64 : 96;
    const rowStep = storm ? 44 : 64;
    const x0 = Math.floor(view.x / step) * step - step;
    const y0 = Math.floor(view.y / rowStep) * rowStep - rowStep;
    const x1 = view.right + step;
    const y1 = view.bottom + rowStep;
    let row = 0;
    for (let y = y0; y <= y1; y += rowStep) {
      row += 1;
      const drift = Math.round((this.waveTime * (storm ? 30 : 12) + row * 23) % step);
      for (let x = x0 + drift; x <= x1; x += step) {
        const slot = Math.floor((x - drift) / step) + row;
        const offset = ((slot % 3) + 3) % 3;
        const length = 22 + offset * 12;
        const yy = y + (((slot % 2) + 2) % 2) * 3;
        pixelRect(g, x, yy, length, 2, crest);
        pixelRect(g, x + 5, yy + 2, Math.max(4, length - 14), 1, SEA_DEEP);
        if (storm && slot % 4 === 0) pixelRect(g, x + 4, yy - 2, 4, 2, foam);
      }
    }
    if (storm) {
      for (let i = 0; i < 12; i += 1) {
        const x = view.x + ((i * 173 + Math.floor(this.waveTime * 60)) % Math.max(1, view.width));
        const y = view.y + ((i * 97 + Math.floor(this.waveTime * 90)) % Math.max(1, view.height));
        pixelRect(g, x, y, 6, 2, FOAM);
      }
    }
  }

  private drawProps(): void {
    const g = this.propG;
    g.clear();
    const view = this.cameras.main.worldView;
    const night = isNight(this.session.clockMin);
    const reach = 120;

    for (const buoy of this.session.world.buoys) {
      if (!inView(view, buoy.x, buoy.y, reach)) continue;
      const bob = Math.round(Math.sin(this.waveTime * 2.2 + buoy.x));
      const color = buoy.color === "red" ? VGA.red : VGA.green;
      pixelEllipse(g, buoy.x, buoy.y + 4 + bob, 7, 3, SEA_NIGHT);
      pixelRect(g, buoy.x - 3, buoy.y - 4 + bob, 7, 6, color);
      pixelRect(g, buoy.x - 3, buoy.y - 2 + bob, 7, 2, VGA.white);
      pixelRect(g, buoy.x - 1, buoy.y - 9 + bob, 3, 5, color);
      const lit = Math.floor(this.waveTime * 1.6 + buoy.x) % 3 === 0;
      if (night && lit) ditherEllipse(g, buoy.x, buoy.y - 9 + bob, 8, 8, color === VGA.red ? VGA.red : VGA.lime, { cellX: 2, cellY: 2 });
    }

    for (const port of this.session.world.ports) {
      if (!inView(view, port.lighthouse.x, port.lighthouse.y, reach + 80)) continue;
      if (night) {
        const sweep = Math.floor(this.waveTime / 3) % 2 === 0 ? -1 : 1;
        const angle = this.waveTime * 0.6 * sweep;
        const beam = 120;
        const points: Array<[number, number]> = [
          [Math.round(port.lighthouse.x), Math.round(port.lighthouse.y - 17)],
          [Math.round(port.lighthouse.x + Math.cos(angle - 0.18) * beam), Math.round(port.lighthouse.y - 17 + Math.sin(angle - 0.18) * beam)],
          [Math.round(port.lighthouse.x + Math.cos(angle + 0.18) * beam), Math.round(port.lighthouse.y - 17 + Math.sin(angle + 0.18) * beam)],
        ];
        ditherPolygon(g, points, VGA.yellow, { rowStep: 4, period: 8, duty: 4 });
        pixelRect(g, port.lighthouse.x - 2, port.lighthouse.y - 19, 4, 4, VGA.yellow);
      }
      // Harbour office lamp at the pier root.
      if (night) {
        pixelRect(g, port.shore.x - 1, port.shore.y - 1, 3, 3, VGA.yellow);
        ditherEllipse(g, port.shore.x, port.shore.y, 8, 6, VGA.yellow, { cellX: 2, cellY: 2 });
      }
    }

    for (const ship of this.session.traffic) {
      if (!inView(view, ship.x, ship.y, reach + ship.length)) continue;
      this.drawTrafficShip(g, ship.x, ship.y, ship.heading, ship.kind === "ferry" ? 54 : 16, ship.kind === "ferry" ? 14 : 7, ship.kind);
    }
  }

  private drawTrafficShip(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    heading: number,
    length: number,
    beam: number,
    kind: "ferry" | "tug",
  ): void {
    const hl = length / 2;
    const hb = beam / 2;
    const point = (along: number, side: number): [number, number] => [
      Math.round(x + Math.cos(heading) * along - Math.sin(heading) * side),
      Math.round(y + Math.sin(heading) * along + Math.cos(heading) * side),
    ];
    const hull = [point(hl, 0), point(hl * 0.5, -hb), point(-hl, -hb), point(-hl, hb), point(hl * 0.5, hb)];
    fillPolygon(g, hull, kind === "ferry" ? VGA.silver : VGA.maroon);
    fillPolygon(g, [point(hl * 0.35, -hb * 0.6), point(-hl * 0.7, -hb * 0.6), point(-hl * 0.7, hb * 0.6), point(hl * 0.35, hb * 0.6)], VGA.white);
    if (kind === "ferry") {
      fillPolygon(g, [point(-hl * 0.2, -hb * 0.5), point(-hl * 0.9, -hb * 0.5), point(-hl * 0.9, hb * 0.5), point(-hl * 0.2, hb * 0.5)], VGA.cyan);
    } else {
      fillPolygon(g, [point(-hl * 0.2, -hb * 0.5), point(-hl * 0.8, -hb * 0.5), point(-hl * 0.8, hb * 0.5), point(-hl * 0.2, hb * 0.5)], VGA.yellow);
    }
    pixelLine(g, x - Math.cos(heading) * hl, y - Math.sin(heading) * hl, x + Math.cos(heading) * hl, y + Math.sin(heading) * hl, MIX.inkMuted, 1);
  }

  private drawGuide(): void {
    const g = this.guideG;
    g.clear();
    const ship = this.session.ship;
    const berth = this.session.permissionBerth();
    if (berth) {
      const check = checkBerth(berth, ship);
      const color = check.ok ? VGA.lime : check.inBox ? VGA.yellow : VGA.cyan;
      const corners = rectCorners(berth.x, berth.y, berth.angle, berth.length + 10, berth.width + 12);
      for (let i = 0; i < corners.length; i += 1) {
        const a = corners[i]!;
        const b = corners[(i + 1) % corners.length]!;
        dashedLine(g, a.x, a.y, b.x, b.y, color, 8, 5, 2);
      }
      dashedLine(g, ship.x, ship.y, berth.x, berth.y, color, 6, 6, 1);
      pixelRect(g, berth.x - 2, berth.y - 2, 5, 5, color);
    }

    const contractPort = this.session.contractPort();
    if (contractPort) {
      const pulse = 2 + (Math.floor(this.waveTime * 2) % 3) * 2;
      pixelEllipseOutline(g, contractPort.basin.x, contractPort.basin.y, 120 + pulse, 100 + pulse, VGA.yellow, 2);
      pixelEllipseOutline(g, contractPort.basin.x, contractPort.basin.y, 80 + pulse, 66 + pulse, VGA.yellow, 1);
      const poleX = contractPort.basin.x;
      const poleY = contractPort.basin.y - 130;
      pixelLine(g, poleX, poleY, poleX, poleY + 26, VGA.silver, 2);
      pixelRect(g, poleX + 1, poleY, 14, 9, VGA.yellow);
      pixelRect(g, poleX + 4, poleY + 3, 8, 3, VGA.red);
    }
  }

  private drawPlayerShip(): void {
    const g = this.shipG;
    g.clear();
    const ship = this.session.ship;
    if (this.session.dockedPort) {
      this.drawDockedShip(g, ship.x, ship.y, ship.heading);
      return;
    }

    this.wakeAcc += 0.016;
    const speed = shipSpeed(ship);
    if (speed > 4 && this.wakeAcc > 0.07) {
      this.wakeAcc = 0;
      const stern = {
        x: ship.x - Math.cos(ship.heading) * 16,
        y: ship.y - Math.sin(ship.heading) * 16,
      };
      this.wake.push({ x: stern.x, y: stern.y, heading: ship.heading, side: 1, age: 0, max: 1.6 });
      this.wake.push({ x: stern.x, y: stern.y, heading: ship.heading, side: -1, age: 0, max: 1.6 });
    }
    for (let i = this.wake.length - 1; i >= 0; i -= 1) {
      const particle = this.wake[i]!;
      particle.age += 0.016;
      if (particle.age >= particle.max) {
        this.wake.splice(i, 1);
        continue;
      }
      const k = particle.age / particle.max;
      const spread = 4 + k * 22;
      const px = Math.round(particle.x - Math.cos(particle.heading) * k * 30 + -Math.sin(particle.heading) * spread * particle.side);
      const py = Math.round(particle.y - Math.sin(particle.heading) * k * 30 + Math.cos(particle.heading) * spread * particle.side);
      const color = k < 0.25 ? FOAM : k < 0.55 ? VGA.cyan : SEA_DEEP;
      pixelRect(g, px, py, 2, 2, color);
    }

    this.drawHull(g, ship.x, ship.y, ship.heading, 34, 9, VGA.maroon, MIX.brownLight, true);
  }

  private drawDockedShip(g: Phaser.GameObjects.Graphics, x: number, y: number, heading: number): void {
    this.drawHull(g, x, y, heading, 34, 9, VGA.maroon, MIX.brownLight, true);
    // Mooring lines to the bollards.
    for (const side of [-1, 1]) {
      const bx = x + Math.cos(heading) * 12 - Math.sin(heading) * side * 5;
      const by = y + Math.sin(heading) * 12 + Math.cos(heading) * side * 5;
      pixelLine(g, bx, by, bx - Math.sin(heading) * side * 12, by + Math.cos(heading) * side * 12, VGA.silver, 1);
    }
  }

  private drawHull(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    heading: number,
    length: number,
    beam: number,
    hullColor: number,
    deckColor: number,
    detailed: boolean,
  ): void {
    const hl = length / 2;
    const hb = beam / 2;
    const point = (along: number, side: number): [number, number] => [
      Math.round(x + Math.cos(heading) * along - Math.sin(heading) * side),
      Math.round(y + Math.sin(heading) * along + Math.cos(heading) * side),
    ];
    const hull = [point(hl, 0), point(hl * 0.58, -hb), point(-hl * 0.86, -hb), point(-hl, -hb * 0.62), point(-hl, hb * 0.62), point(-hl * 0.86, hb), point(hl * 0.58, hb)];
    fillPolygon(g, hull, hullColor);
    const deck = [
      point(hl * 0.76, 0),
      point(hl * 0.42, -hb * 0.62),
      point(-hl * 0.72, -hb * 0.62),
      point(-hl * 0.82, 0),
      point(-hl * 0.72, hb * 0.62),
      point(hl * 0.42, hb * 0.62),
    ];
    fillPolygon(g, deck, deckColor);
    if (detailed) {
      // Cargo hatches down the middle, bridge and funnel aft.
      for (const along of [hl * 0.28, hl * 0.02, -hl * 0.24]) {
        fillPolygon(g, [point(along + 4, -2.4), point(along + 4, 2.4), point(along - 4, 2.4), point(along - 4, -2.4)], MIX.deepOlive);
        pixelLine(g, point(along + 4, -2.4)[0], point(along + 4, -2.4)[1], point(along + 4, 2.4)[0], point(along + 4, 2.4)[1], VGA.olive, 1);
      }
      fillPolygon(g, [point(-hl * 0.42, -3.4), point(-hl * 0.42, 3.4), point(-hl * 0.62, 3.4), point(-hl * 0.62, -3.4)], VGA.white);
      fillPolygon(g, [point(-hl * 0.46, -2), point(-hl * 0.46, 2), point(-hl * 0.58, 2), point(-hl * 0.58, -2)], VGA.cyan);
      fillPolygon(g, [point(-hl * 0.66, -1.6), point(-hl * 0.66, 1.6), point(-hl * 0.82, 1.6), point(-hl * 0.82, -1.6)], VGA.red);
      pixelRect(g, point(hl * 0.5, 0)[0], point(hl * 0.5, 0)[1], 2, 2, VGA.yellow);
    }
    if (isNight(this.session.clockMin)) {
      const port = point(hl * 0.42, -hb);
      const starboard = point(hl * 0.42, hb);
      pixelRect(g, port[0] - 1, port[1] - 1, 3, 3, VGA.red);
      pixelRect(g, starboard[0] - 1, starboard[1] - 1, 3, 3, VGA.lime);
      const stern = point(-hl, 0);
      pixelRect(g, stern[0] - 1, stern[1] - 1, 2, 2, VGA.white);
    }
  }

  private drawNight(): void {
    const level = darkness(this.session.clockMin);
    const alpha = level * 0.55;
    if (alpha < 0.03) {
      this.nightShade.setVisible(false);
      return;
    }
    this.nightShade.setVisible(true).setAlpha(alpha);
  }

  private drawWeather(): void {
    const state = this.session.weather.state;
    const fog = state === "fog" ? 0.3 : state === "storm" ? 0.18 : state === "rain" ? 0.1 : 0;
    if (fog <= 0) {
      this.weatherShade.setVisible(false);
      return;
    }
    this.weatherShade
      .setVisible(true)
      .setAlpha(fog)
      .setFillStyle(state === "fog" ? VGA.silver : MIX.deepNavy);
  }

  /* ------------------------------ UI ------------------------------ */

  private drawUi(): void {
    const g = this.uiG;
    g.clear();
    this.drawRain(g);
    this.drawInstruments(g);
    this.drawRadar(g);
    this.drawContractPanel(g);
    if (this.mapOpen) this.drawMap(g);
  }

  private drawRain(g: Phaser.GameObjects.Graphics): void {
    const state = this.session.weather.state;
    if (state !== "rain" && state !== "storm") return;
    const count = state === "storm" ? 40 : 22;
    const t = Math.floor(this.waveTime * 260);
    for (let i = 0; i < count; i += 1) {
      const x = (i * 83 + t) % VIEW_W;
      const y = (i * 47 + t * 2) % VIEW_H;
      pixelLine(g, x, y, x - 3, y + 8, VGA.cyan, 1);
    }
  }

  private drawInstruments(g: Phaser.GameObjects.Graphics): void {
    // Telegraph, engine response and rudder, top left.
    const tx = 12;
    const ty = 12;
    hardShadow(g, tx, ty, 200, 92, 2);
    bevelRect(g, tx, ty, 200, 92, { fill: VGA.silver, light: VGA.white, dark: MIX.inkMuted, thickness: 2 });
    pixelRect(g, tx + 3, ty + 3, 194, 24, VGA.navy);
    wellRect(g, tx + 8, ty + 32, 184, 14, VGA.white, { thickness: 1, dark: VGA.gray, light: VGA.white });
    const power = Math.abs(this.session.ship.power);
    const segments = 18;
    const lit = Math.round(segments * power);
    for (let i = 0; i < segments; i += 1) {
      const color = i < lit ? (this.session.ship.power >= 0 ? VGA.green : VGA.red) : MIX.silverLight;
      pixelRect(g, tx + 10 + i * 10, ty + 34, 9, 10, color);
    }
    pixelRect(g, tx + 10 + Math.round(segments * 0.55) * 10, ty + 30, 2, 18, VGA.black);
    wellRect(g, tx + 8, ty + 56, 184, 24, VGA.white, { thickness: 1, dark: VGA.gray, light: VGA.white });
    const center = tx + 8 + 92;
    pixelRect(g, tx + 10, ty + 67, 180, 2, MIX.silverLight);
    pixelRect(g, center, ty + 58, 2, 20, VGA.black);
    const rudder = this.session.ship.rudder;
    pixelRect(g, center + Math.round(rudder * 84), ty + 62, 5, 12, rudder === 0 ? VGA.gray : VGA.red);

    // Speed and heading readout.
    hardShadow(g, 222, 12, 150, 64, 2);
    bevelRect(g, 222, 12, 150, 64, { fill: VGA.navy, light: VGA.cyan, dark: VGA.black, thickness: 2 });

    // Fuel, hull and cargo, bottom left.
    hardShadow(g, 12, 450, 224, 80, 2);
    bevelRect(g, 12, 450, 224, 80, { fill: VGA.navy, light: VGA.cyan, dark: VGA.black, thickness: 2 });
    wellRect(g, 20, 486, 200, 6, VGA.white, { thickness: 1, dark: VGA.black, light: MIX.inkMuted });
    wellRect(g, 20, 510, 200, 6, VGA.white, { thickness: 1, dark: VGA.black, light: MIX.inkMuted });
    const fuelFrac = clamp(this.session.ship.fuel / this.session.fuelCapacity, 0, 1);
    pixelRect(g, 21, 487, Math.round(198 * fuelFrac), 4, fuelFrac < 0.2 ? VGA.red : VGA.lime);
    const hullFrac = clamp(this.session.ship.hull / 100, 0, 1);
    pixelRect(g, 21, 511, Math.round(198 * hullFrac), 4, hullFrac < 0.3 ? VGA.red : VGA.cyan);

    // Company strip under the radar.
    hardShadow(g, VIEW_W - 168, 176, 156, 62, 2);
    bevelRect(g, VIEW_W - 168, 176, 156, 62, { fill: VGA.navy, light: VGA.cyan, dark: VGA.black, thickness: 2 });
  }

  private drawRadar(g: Phaser.GameObjects.Graphics): void {
    const size = 160;
    const x = VIEW_W - size - 12;
    const y = 12;
    hardShadow(g, x, y, size, size, 2);
    bevelRect(g, x, y, size, size, { fill: VGA.silver, light: VGA.white, dark: MIX.inkMuted, thickness: 2 });
    wellRect(g, x + 4, y + 4, size - 8, size - 8, PANEL, { thickness: 2, dark: VGA.black, light: MIX.inkMuted });

    const cx = x + size / 2;
    const cy = y + size / 2;
    const r = size / 2 - 12;
    pixelEllipseOutline(g, cx, cy, r, r, MIX.deepTeal, 1);
    pixelEllipseOutline(g, cx, cy, Math.round(r * 0.66), Math.round(r * 0.66), MIX.deepTeal, 1);
    pixelEllipseOutline(g, cx, cy, Math.round(r * 0.33), Math.round(r * 0.33), MIX.deepTeal, 1);
    pixelLine(g, cx - r, cy, cx + r, cy, MIX.deepTeal, 1);
    pixelLine(g, cx, cy - r, cx, cy + r, MIX.deepTeal, 1);

    const sweep = this.waveTime * 1.6;
    pixelLine(g, cx, cy, Math.round(cx + Math.cos(sweep) * r), Math.round(cy + Math.sin(sweep) * r), VGA.cyan, 2);

    const ship = this.session.ship;
    const range = radarRange(this.session.upgrades);
    const scale = r / range;
    const plot = (wx: number, wy: number): ScreenPoint | null => {
      const dx = (wx - ship.x) * scale;
      const dy = (wy - ship.y) * scale;
      if (dx * dx + dy * dy > r * r) return null;
      return { x: Math.round(cx + dx), y: Math.round(cy + dy) };
    };

    for (const island of this.session.world.islands) {
      const polygon = island.polygon;
      for (let i = 0; i < polygon.length; i += 1) {
        const a = plot(polygon[i]!.x, polygon[i]!.y);
        const b = plot(polygon[(i + 1) % polygon.length]!.x, polygon[(i + 1) % polygon.length]!.y);
        if (a && b) pixelLine(g, a.x, a.y, b.x, b.y, MIX.deepGreen, 2);
      }
    }
    for (const buoy of this.session.world.buoys) {
      const p = plot(buoy.x, buoy.y);
      if (p) pixelRect(g, p.x - 1, p.y - 1, 2, 2, buoy.color === "red" ? VGA.red : VGA.lime);
    }
    for (const port of this.session.world.ports) {
      const p = plot(port.basin.x, port.basin.y);
      if (!p) continue;
      const target = this.session.contract?.toPort === port.id;
      const blink = !target || Math.floor(this.waveTime * 3) % 2 === 0;
      if (!blink) continue;
      pixelRect(g, p.x - 2, p.y - 2, 5, 5, target ? VGA.yellow : VGA.white);
    }
    for (const traffic of this.session.traffic) {
      const p = plot(traffic.x, traffic.y);
      if (p) pixelRect(g, p.x - 1, p.y - 1, 3, 3, VGA.cyan);
    }

    // Contract arrow on the rim when the destination is out of range.
    const bearing = this.session.contractBearing();
    if (bearing !== null) {
      const edgeX = cx + Math.cos(bearing) * (r - 6);
      const edgeY = cy + Math.sin(bearing) * (r - 6);
      fillPolygon(
        g,
        [
          [Math.round(edgeX + Math.cos(bearing) * 8), Math.round(edgeY + Math.sin(bearing) * 8)],
          [Math.round(edgeX - Math.sin(bearing) * 5), Math.round(edgeY + Math.cos(bearing) * 5)],
          [Math.round(edgeX + Math.sin(bearing) * 5), Math.round(edgeY - Math.cos(bearing) * 5)],
        ],
        VGA.yellow,
      );
    }

    const tipX = cx + Math.cos(ship.heading) * 9;
    const tipY = cy + Math.sin(ship.heading) * 9;
    fillPolygon(
      g,
      [
        [Math.round(tipX), Math.round(tipY)],
        [Math.round(cx + Math.cos(ship.heading + 2.5) * 6), Math.round(cy + Math.sin(ship.heading + 2.5) * 6)],
        [Math.round(cx + Math.cos(ship.heading - 2.5) * 6), Math.round(cy + Math.sin(ship.heading - 2.5) * 6)],
      ],
      VGA.white,
    );
    pixelRect(g, cx - 1, cy - 1, 3, 3, VGA.red);
  }

  private drawContractPanel(g: Phaser.GameObjects.Graphics): void {
    const x = VIEW_W - 260;
    const y = 392;
    const w = 248;
    const hgt = 136;
    hardShadow(g, x, y, w, hgt, 2);
    bevelRect(g, x, y, w, hgt, { fill: VGA.silver, light: VGA.white, dark: MIX.inkMuted, thickness: 2 });
    pixelRect(g, x + 3, y + 3, w - 6, 22, VGA.navy);
    wellRect(g, x + 5, y + 28, w - 10, hgt - 34, VGA.white, { thickness: 1, dark: VGA.gray, light: VGA.white });
  }

  private drawMap(g: Phaser.GameObjects.Graphics): void {
    const x = 12;
    const y = 10;
    const w = VIEW_W - 24;
    const hgt = VIEW_H - 20;
    hardShadow(g, x, y, w, hgt, 3);
    bevelRect(g, x, y, w, hgt, { fill: PANEL, light: VGA.cyan, dark: VGA.black, thickness: 2 });
    pixelRect(g, x + 4, y + 4, w - 8, 30, VGA.navy);
    const mx = x + 14;
    const my = y + 44;
    const mw = w - 28;
    const mh = hgt - 58;
    wellRect(g, mx, my, mw, mh, MIX.deepNavy, { thickness: 2, dark: VGA.black, light: MIX.inkMuted });

    const scale = Math.min(mw / WORLD_W, mh / WORLD_H) * 0.92;
    const ox = mx + (mw - WORLD_W * scale) / 2;
    const oy = my + (mh - WORLD_H * scale) / 2;
    const toMap = (wx: number, wy: number): ScreenPoint => ({ x: ox + wx * scale, y: oy + wy * scale });

    for (const island of this.session.world.islands) {
      const polygon = island.polygon;
      for (let i = 0; i < polygon.length; i += 1) {
        const a = toMap(polygon[i]!.x, polygon[i]!.y);
        const b = toMap(polygon[(i + 1) % polygon.length]!.x, polygon[(i + 1) % polygon.length]!.y);
        pixelLine(g, a.x, a.y, b.x, b.y, VGA.green, 2);
      }
      const center = toMap(island.cx, island.cy);
      ditherEllipse(g, center.x, center.y, island.r * scale, island.r * scale * 0.82, MIX.deepGreen, { cellX: 3, cellY: 3 });
    }

    for (const rock of this.session.world.rocks) {
      const p = toMap(rock.x, rock.y);
      pixelRect(g, p.x - 1, p.y - 1, 3, 3, VGA.gray);
    }

    const ship = this.session.ship;
    const shipMap = toMap(ship.x, ship.y);
    const contractPort = this.session.contractPort();
    if (contractPort) {
      const target = toMap(contractPort.basin.x, contractPort.basin.y);
      dashedLine(g, shipMap.x, shipMap.y, target.x, target.y, VGA.yellow, 7, 5, 1);
      pixelEllipseOutline(g, target.x, target.y, 8, 8, VGA.yellow, 1);
    }

    for (let i = 0; i < this.session.world.ports.length; i += 1) {
      const port = this.session.world.ports[i]!;
      const p = toMap(port.basin.x, port.basin.y);
      pixelRect(g, p.x - 2, p.y - 2, 5, 5, port.id === this.session.dockedPort ? VGA.lime : VGA.white);
      const label = this.mapLabels[i];
      if (label) label.setPosition(p.x + 8, p.y - 6);
    }

    fillPolygon(
      g,
      [
        [Math.round(shipMap.x + Math.cos(ship.heading) * 7), Math.round(shipMap.y + Math.sin(ship.heading) * 7)],
        [Math.round(shipMap.x + Math.cos(ship.heading + 2.5) * 5), Math.round(shipMap.y + Math.sin(ship.heading + 2.5) * 5)],
        [Math.round(shipMap.x + Math.cos(ship.heading - 2.5) * 5), Math.round(shipMap.y + Math.sin(ship.heading - 2.5) * 5)],
      ],
      VGA.red,
    );
  }

  /* ------------------------------ text refresh ------------------------------ */

  private updateHud(): void {
    const session = this.session;
    const ship = session.ship;
    this.shell.setChip("speed", `${shipKnots(ship).toFixed(1)} kn`);
    this.shell.setChip("engine", ORDER_SHORT[ship.order] ?? "STOP");
    this.shell.setChip("fuel", `${Math.round((ship.fuel / session.fuelCapacity) * 100)}%`);
    this.shell.setChip("hull", `${Math.round(ship.hull)}%`);
    this.shell.setChip("cargo", session.contract ? `${session.contract.tons} t` : "Kosong");
    this.shell.setChip("money", `$${session.money.toLocaleString("en-US")}`);
    this.shell.setChip("clock", clockLabel(session.clockMin));
  }

  private refreshTexts(): void {
    const session = this.session;
    const ship = session.ship;
    const knots = shipKnots(ship);
    this.telegraphText.setText(ORDER_LABELS[ship.order] ?? "STOP");
    this.speedText.setText(knots.toFixed(1));
    this.headingText.setText(`${Math.round(compassDegrees(ship.heading))}\u00b0 ${compassLabel(ship.heading)}`);
    this.rudderText.setText(`KEMUDI ${Math.round(ship.rudder * 35)}\u00b0`);
    this.fuelText.setText(`BBM ${Math.round(ship.fuel)}/${session.fuelCapacity}`);
    this.hullText.setText(`LAMBUNG ${Math.round(ship.hull)}%`);
    this.cargoText.setText(session.contract ? `${cargoSpec(session.contract.cargo).short} ${session.contract.tons} t` : "KARGO KOSONG");
    this.moneyText.setText(`$${session.money.toLocaleString("en-US")}`);
    this.clockText.setText(clockLabel(session.clockMin));
    const weather = session.weather;
    this.weatherText.setText(`${WEATHER_LABELS[weather.state]} \u00b7 ${Math.round(weather.windSpeed)} kn`);

    const contract = session.contract;
    if (contract) {
      const target = session.contractPort();
      const distance = target ? Math.hypot(target.basin.x - ship.x, target.basin.y - ship.y) : 0;
      const remaining = Math.max(0, Math.round(contract.deadlineAt - session.clockMin));
      const hours = Math.floor(remaining / 60);
      const minutes = remaining % 60;
      const bearing = session.contractBearing() ?? 0;
      this.contractTitle.setText("KONTRAK AKTIF");
      this.contractBody.setText(
        `${cargoSpec(contract.cargo).name} \u00b7 ${contract.tons} t\n` +
          `Tujuan: ${target?.name.replace("Pelabuhan ", "") ?? contract.toPort}\n` +
          `${(distance / 1000).toFixed(2)} km \u00b7 arah ${compassLabel(bearing)}\n` +
          `Tenggat: ${hours}j ${String(minutes).padStart(2, "0")}m \u00b7 $${contract.reward.toLocaleString("en-US")}`,
      );
    } else {
      this.contractTitle.setText("KONTRAK");
      this.contractBody.setText("Belum ada. Sandar di pelabuhan, lalu buka papan kontrak (E).");
    }

    const near = session.nearbyPort;
    const currentPort = session.atPort;
    this.hintText.setText(
      session.dockedPort
        ? `${currentPort?.name ?? "Pelabuhan"} \u00b7 E: layanan \u00b7 Space: lepas sandar`
        : near
          ? `${near.name} dalam jangkauan radio \u00b7 F: minta sandar`
          : session.permission
            ? "Izin sandar aktif \u00b7 ikuti kotak kuning \u00b7 Space: ikat tali"
            : "W/S telegraph \u00b7 A/D kemudi \u00b7 M peta \u00b7 H bantuan",
    );
    this.messageText.setText(this.log.slice(-3).map((line) => line.text).join("\n"));
  }

  private pushMessage(text: string, tone: MessageTone): void {
    this.log.push({ text, tone, age: 0 });
    if (this.log.length > 8) this.log.shift();
  }

  private stepEffects(dt: number): void {
    for (const line of this.log) line.age += dt;
    this.log = this.log.filter((line) => line.age < 12);
  }

  /* ------------------------------ dialogs ------------------------------ */

  private closeDialogs(): void {
    this.shell.hideDialog("port");
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
  }

  private openPortPanel(view: "main" | "contracts" | "upgrades"): void {
    const snap = this.session.portSnapshot();
    if (!snap) return;
    const body = view === "contracts" ? this.contractBoardBody(snap) : view === "upgrades" ? this.upgradeBody(snap) : this.portBody(snap);
    const actions =
      view === "contracts" ? this.contractBoardActions(snap) : view === "upgrades" ? this.upgradeActions() : this.portActions(snap);
    this.shell.showDialog("port", {
      title: `${snap.port.name} \u00b7 Dermaga`,
      wide: view !== "main",
      body,
      actions,
    });
  }

  private portBody(snap: PortSnapshot): HTMLElement {
    const stats: Array<[string, string]> = [
      ["Uang", `$${snap.money.toLocaleString("en-US")}`],
      ["Bahan bakar", `${Math.round(snap.fuel)} / ${snap.fuelCapacity}`],
      ["Lambung", `${Math.round(snap.hull)}%`],
      ["Reputasi", `${"\u2605".repeat(snap.reputation)}${"\u2606".repeat(Math.max(0, 5 - snap.reputation))}`],
      [
        "Kontrak",
        snap.contract
          ? `${cargoSpec(snap.contract.cargo).name} ${snap.contract.tons} t \u2192 ${portById(this.session.world, snap.contract.toPort)?.name ?? snap.contract.toPort}`
          : "Tidak ada",
      ],
    ];
    return h(
      "div",
      {},
      h("p", { text: snap.port.tagline }),
      ...stats.map(([label, value]) => h("p", {}, h("strong", { text: `${label}: ` }), value)),
      snap.deliveryReady ? h("p", {}, h("strong", { text: "Kargo siap dibongkar di pelabuhan tujuan." })) : null,
    );
  }

  private portActions(snap: PortSnapshot): DialogAction[] {
    const actions: DialogAction[] = [];
    if (snap.deliveryReady) {
      actions.push({
        label: "Bongkar Kargo & Terima Bayaran",
        variant: "primary",
        onClick: () => this.session.deliverContract(),
      });
    }
    actions.push({ label: "Papan Kontrak", onClick: () => this.openPortPanel("contracts") });
    if (snap.port.services.fuel) {
      actions.push({
        label: `Isi Bahan Bakar${this.session.fuelCost > 0 ? ` ($${this.session.fuelCost.toLocaleString("en-US")})` : ""}`,
        onClick: () => {
          this.session.buyFuel();
          this.openPortPanel("main");
        },
      });
    }
    if (snap.port.services.repair) {
      actions.push({
        label: `Perbaikan${this.session.repairCost > 0 ? ` ($${this.session.repairCost.toLocaleString("en-US")})` : ""}`,
        onClick: () => {
          this.session.repairHull();
          this.openPortPanel("main");
        },
      });
    }
    if (snap.port.services.shipyard) {
      actions.push({ label: "Galangan / Upgrade", onClick: () => this.openPortPanel("upgrades") });
    }
    actions.push({ label: "Lepas Sandar", onClick: () => this.session.castOff() });
    return actions;
  }

  private contractBoardBody(snap: PortSnapshot): HTMLElement {
    if (snap.contract) {
      const target = portById(this.session.world, snap.contract.toPort);
      return h(
        "div",
        {},
        h("h3", { text: "Kontrak berjalan" }),
        h("p", {
          text: `${cargoSpec(snap.contract.cargo).name} \u00b7 ${snap.contract.tons} t \u2192 ${target?.name ?? snap.contract.toPort}`,
        }),
        h("p", { text: `Bayaran dasar $${snap.contract.reward.toLocaleString("en-US")} \u00b7 tenggat ${clockLabel(snap.contract.deadlineAt)}` }),
        h("p", { text: "Selesaikan kontrak ini sebelum mengambil yang baru." }),
      );
    }
    const offers = this.session.offersFor(snap.port.id);
    return h(
      "div",
      {},
      h("h3", { text: "Papan Kontrak" }),
      h(
        "ul",
        {},
        offers.map((offer) =>
          h(
            "li",
            {},
            h("strong", { text: `${cargoSpec(offer.cargo).name} \u00b7 ${offer.tons} t` }),
            ` \u2192 ${portById(this.session.world, offer.toPort)?.name ?? offer.toPort} \u00b7 ${(offer.distance / 1000).toFixed(1)} km \u00b7 `,
            h("strong", { text: `$${offer.reward.toLocaleString("en-US")}` }),
            ` \u00b7 tenggat ${(offer.deadlineMinutes / 60).toFixed(0)} jam`,
          ),
        ),
      ),
    );
  }

  private contractBoardActions(snap: PortSnapshot): DialogAction[] {
    const actions: DialogAction[] = [];
    if (!snap.contract) {
      for (const offer of this.session.offersFor(snap.port.id)) {
        actions.push({
          label: `${cargoSpec(offer.cargo).short} ${offer.tons}t \u2192 ${portById(this.session.world, offer.toPort)?.name.replace("Pelabuhan ", "") ?? offer.toPort}`,
          onClick: () => {
            this.session.acceptOffer(offer.id);
            this.openPortPanel("main");
          },
        });
      }
    } else {
      actions.push({
        label: "Batalkan Kontrak",
        onClick: () => {
          this.session.abandonContract();
          this.openPortPanel("main");
        },
      });
    }
    actions.push({ label: "Kembali", onClick: () => this.openPortPanel("main") });
    return actions;
  }

  private upgradeBody(snap: PortSnapshot): HTMLElement {
    const upgrades = this.session.upgradeSnapshots();
    return h(
      "div",
      {},
      h("h3", { text: "Galangan Kapal" }),
      h("p", { text: `Uang: $${snap.money.toLocaleString("en-US")}` }),
      h(
        "ul",
        {},
        upgrades.map((upgrade) =>
          h(
            "li",
            {},
            h("strong", { text: `${upgrade.name} Lv ${upgrade.level}/${upgrade.maxLevel}` }),
            ` - ${upgrade.desc}`,
          ),
        ),
      ),
    );
  }

  private upgradeActions(): DialogAction[] {
    const actions: DialogAction[] = this.session.upgradeSnapshots().map((upgrade) => ({
      label: `${upgrade.name} Lv ${upgrade.level + 1}${upgrade.level < upgrade.maxLevel ? ` ($${upgrade.cost.toLocaleString("en-US")})` : " MAX"}`,
      onClick: () => {
        this.session.buyUpgrade(upgrade.id);
        this.openPortPanel("upgrades");
      },
    }));
    actions.push({ label: "Kembali", onClick: () => this.openPortPanel("main") });
    return actions;
  }

  private showDeliveryResult(result: DeliveryResult): void {
    const target = portById(this.session.world, result.contract.toPort);
    const body = [
      `Kargo ${cargoSpec(result.contract.cargo).name} ${result.contract.tons} t tiba di ${target?.name ?? result.contract.toPort}.`,
      `Kondisi kargo ${Math.round(result.integrity * 100)}% \u00b7 ${result.onTime ? "tepat waktu" : `terlambat ${Math.round(result.lateMinutes)} menit`}.`,
      `Bayaran: $${result.basePay.toLocaleString("en-US")} \u00d7 kondisi ${result.conditionFactor.toFixed(2)} \u00d7 waktu ${result.lateFactor.toFixed(2)} = $${result.totalPay.toLocaleString("en-US")}.`,
    ].join(" ");
    this.shell.showDialog("result", {
      title: "KARGO TERKIRIM",
      outcome: "win",
      body,
      actions: [
        {
          label: "Kembali ke Pelabuhan",
          variant: "primary",
          onClick: () => this.openPortPanel("main"),
        },
      ],
    });
  }

  private showSunk(): void {
    this.shell.showDialog("result", {
      title: "KAPAL TENGGELAM",
      outcome: "lose",
      body: "Lambung jebol dan kapal tenggelam. Kontrak gagal dan reputasi turun.",
      actions: [
        {
          label: "Sewa Derek ($5.000)",
          variant: "primary",
          onClick: () => {
            this.session.towToPort();
          },
        },
        { label: "Kembali ke Pelabuhan Terakhir", onClick: () => this.session.restartToPort() },
      ],
    });
  }
}

/* ------------------------------ module helpers ------------------------------ */

/** Falls back to event.key when a synthetic event carries no physical code. */
function keyCode(event: KeyboardEvent): string {
  if (event.code) return event.code;
  const key = event.key;
  if (key.length === 1) {
    const upper = key.toUpperCase();
    if (upper >= "A" && upper <= "Z") return `Key${upper}`;
    if (upper === " ") return "Space";
    if (upper === "?") return "Slash";
  }
  return key;
}

function inView(view: Phaser.Geom.Rectangle, x: number, y: number, reach: number): boolean {
  return x >= view.x - reach && x <= view.right + reach && y >= view.y - reach && y <= view.bottom + reach;
}

function shrinkPolygon(polygon: readonly Vec[], factor: number): Vec[] {
  let cx = 0;
  let cy = 0;
  for (const point of polygon) {
    cx += point.x;
    cy += point.y;
  }
  cx /= polygon.length;
  cy /= polygon.length;
  return polygon.map((point) => ({ x: cx + (point.x - cx) * factor, y: cy + (point.y - cy) * factor }));
}

function polygonPoints(polygon: readonly Vec[]): Array<[number, number]> {
  return polygon.map((point) => [Math.round(point.x), Math.round(point.y)] as [number, number]);
}

function polyRect(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  angle: number,
  length: number,
  width: number,
  color: number,
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const hl = length / 2;
  const hw = width / 2;
  const points: Array<[number, number]> = [
    [-hl, -hw],
    [hl, -hw],
    [hl, hw],
    [-hl, hw],
  ].map(([lx, ly]) => [Math.round(cx + lx! * cos - ly! * sin), Math.round(cy + lx! * sin + ly! * cos)]);
  fillPolygon(g, points, color);
}

function rectCorners(cx: number, cy: number, angle: number, length: number, width: number): ScreenPoint[] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [
    [-length / 2, -width / 2],
    [length / 2, -width / 2],
    [length / 2, width / 2],
    [-length / 2, width / 2],
  ].map(([lx, ly]) => ({ x: cx + lx! * cos - ly! * sin, y: cy + lx! * sin + ly! * cos }));
}

function dashedLine(
  g: Phaser.GameObjects.Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: number,
  dash: number,
  gap: number,
  width: number,
): void {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 1) return;
  const dx = (x2 - x1) / length;
  const dy = (y2 - y1) / length;
  for (let d = 0; d < length; d += dash + gap) {
    const end = Math.min(length, d + dash);
    pixelLine(g, x1 + dx * d, y1 + dy * d, x1 + dx * end, y1 + dy * end, color, width);
  }
}

function mulberry32From(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
