/*
 * Phaser view for Stickman War. Rules, combat and campaign math live in
 * logic.ts/session.ts; this file draws the side-scrolling battlefield, the
 * stickman armies and effects, and turns keyboard, pointer and touch-pad input
 * into purchases and camera moves.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARMY_COL,
  BASE_X,
  CAP,
  GROUND,
  UNITS,
  type Army,
  type SimArrow,
  type SimFx,
  type SimState,
  type SimUnit,
  type UnitKey,
  clamp,
  countArmy,
  hash,
  laneY,
  rng,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { type StickmanResult, StickmanSession, hintLine } from "./session";

const HUD_INTERVAL_MS = 120;

const SKY = {
  top: 0x0b1220,
  mid: 0x0e2018,
  bottom: 0x123020,
} as const;

const COL = {
  white: 0xe7ecf3,
  muted: 0x8fa3b8,
  star: 0xcfe9ff,
  hillFar: 0x0e1d16,
  hillNear: 0x122619,
  tree: 0x0f2418,
  ground: 0x15301e,
  groundEdge: 0x2c5a3a,
  groundScratch: 0x2f5c3c,
  gold: 0xfbbf24,
  heal: 0xf9a8d4,
  ink: 0x000000,
} as const;

interface Projection {
  s: number;
  groundY: number;
  viewW: number;
}

interface Star {
  x: number;
  y: number;
  size: number;
  alpha: number;
}

interface DragState {
  x: number;
  cam: number;
  moved: boolean;
}

export interface StickmanSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class StickmanWarScene extends Phaser.Scene {
  readonly session: StickmanSession;

  private readonly shell: GameShell;
  private readonly hooks: StickmanSceneHooks;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private readonly baseLabels: Phaser.GameObjects.Text[] = [];
  private readonly coinTexts: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { s: 1, groundY: GROUND, viewW: 920 };
  private readonly stars: Star[];
  private camX = 0;
  private camT = 0;
  private padDir = 0;
  private keyDir = 0;
  private drag: DragState | null = null;
  private minimap: { x: number; y: number; w: number; h: number } | null = null;
  private bgKey = "";
  private hudAcc = 0;
  private clockMs = 0;
  private toast: { text: string; until: number } | null = null;
  private padVisible = false;
  private lastPhase: SimState["phase"] = "ready";

  constructor(shell: GameShell, hooks: StickmanSceneHooks) {
    super("stickman-war");
    this.shell = shell;
    this.hooks = hooks;
    const r = rng(7);
    this.stars = Array.from({ length: 70 }, () => ({ x: r() * 2200, y: r() * 170, size: r() * 1.2 + 0.5, alpha: r() * 0.45 + 0.15 }));
    this.session = new StickmanSession({
      onEnd: (result) => this.showResult(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(SKY.top);
    this.bgG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    const style = {
      fontFamily: "system-ui, sans-serif",
      fontStyle: "bold",
      color: "#e7ecf3",
    } as const;
    this.bannerText = this.add.text(0, 0, "", { ...style, fontSize: "16px" }).setOrigin(0.5, 0.5).setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", { ...style, fontSize: "12px", backgroundColor: "rgba(13,26,20,0.92)", padding: { x: 10, y: 4 } })
      .setOrigin(0.5, 0)
      .setAlpha(0);
    this.hintText = this.add.text(0, 0, "", { ...style, fontSize: "10px", color: "#8fa3b8" }).setAlpha(0.9);
    for (let i = 0; i < 2; i += 1) {
      this.baseLabels.push(this.add.text(0, 0, "", { ...style, fontSize: "10px" }).setOrigin(0.5, 1));
    }
    for (let i = 0; i < 6; i += 1) {
      this.coinTexts.push(this.add.text(0, 0, "", { ...style, fontSize: "12px", color: "#fbbf24" }).setOrigin(0.5, 1).setAlpha(0));
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.resetCam();
    this.bindInput();
    this.updateHud();
    this.lastPhase = this.session.phase;
    this.toastSide();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.off("wheel", this.handleWheel, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      window.removeEventListener("blur", this.handleBlur);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt);
    this.syncPhase();
    this.updateCam(dt);
    this.render();
    this.updateToast();
    this.hudAcc += delta;
    if (this.hudAcc >= HUD_INTERVAL_MS) {
      this.hudAcc = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(_paused: boolean): void {
    /* The shell overlay freezes the sim through shell.isPaused(); keeping the
       Phaser scene alive lets Space/P/Esc still toggle the pause. */
  }

  restartLevel(): void {
    if (this.session.onlineMode) {
      this.toastMsg("Room online: mulai ulang lewat room.");
      return;
    }
    this.closeDialogs();
    this.session.restart();
    this.resetView();
    this.toastSide();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetView();
    this.toastSide();
  }

  previousLevel(): void {
    this.closeDialogs();
    this.session.previous();
    this.resetView();
    this.toastSide();
  }

  loadLevel(index: number): void {
    this.closeDialogs();
    if (this.session.goTo(index)) {
      this.resetView();
      this.toastSide();
    }
  }

  toggleSpeed(): void {
    const speed = this.session.toggleSpeed();
    this.toastMsg(`Kecepatan ${speed}x`);
    this.updateHud();
  }

  toggleHint(): void {
    this.session.toggleHint();
    this.updateHud();
  }

  toggleFollow(): void {
    const follow = this.session.toggleFollow();
    this.toastMsg(follow ? "Kamera auto" : "Kamera manual");
  }

  applyCheat(key: Parameters<StickmanSession["applyCheat"]>[0]): void {
    const message = this.session.applyCheat(key);
    if (message) this.toastMsg(message);
    this.updateHud();
  }

  private resetView(): void {
    this.camX = 0;
    this.camT = 0;
    this.bgKey = "";
    this.lastPhase = this.session.phase;
    this.resetCam();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.on("wheel", this.handleWheel, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keyDir = 0;
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.drag = { x: pointer.x, cam: this.camT, moved: false };
  };

  private readonly handlePointerMove = (pointer: Phaser.Input.Pointer): void => {
    const drag = this.drag;
    if (!drag) return;
    const dx = pointer.x - drag.x;
    if (Math.abs(dx) > 4) drag.moved = true;
    if (drag.moved) {
      this.session.follow = false;
      this.camT = clamp(drag.cam - dx, 0, Math.max(0, 1800 - this.projection.viewW));
    }
  };

  private readonly handlePointerUp = (pointer: Phaser.Input.Pointer): void => {
    const drag = this.drag;
    this.drag = null;
    if (!drag || drag.moved) return;
    const mm = this.minimap;
    if (mm && pointer.x >= mm.x && pointer.x <= mm.x + mm.w && pointer.y >= mm.y - 4 && pointer.y <= mm.y + mm.h + 6) {
      this.session.follow = false;
      this.camT = clamp(((pointer.x - mm.x) / mm.w) * 1800 - this.projection.viewW / 2, 0, 1800 - this.projection.viewW);
      return;
    }
    if (this.session.phase === "ready") this.startBattle();
  };

  private readonly handleWheel = (_pointer: Phaser.Input.Pointer, _over: unknown, dx: number, dy: number): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.follow = false;
    this.camT = clamp(this.camT + (dy + dx) * 0.9, 0, Math.max(0, 1800 - this.projection.viewW));
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.shell.isDialogOpen()) return;
    const code = event.code;
    if (event.repeat) return;
    switch (code) {
      case "Digit1":
      case "Numpad1":
        event.preventDefault();
        this.tryBuy("sword");
        break;
      case "Digit2":
      case "Numpad2":
        event.preventDefault();
        this.tryBuy("archer");
        break;
      case "Digit3":
      case "Numpad3":
        event.preventDefault();
        this.tryBuy("shield");
        break;
      case "Digit4":
      case "Numpad4":
        event.preventDefault();
        this.tryBuy("medic");
        break;
      case "Enter":
        event.preventDefault();
        this.handleEnter();
        break;
      case "Space":
        event.preventDefault();
        this.shell.togglePause();
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "KeyF":
        event.preventDefault();
        this.toggleFollow();
        break;
      case "KeyI":
        event.preventDefault();
        this.toggleHint();
        break;
      case "KeyT":
        event.preventDefault();
        this.toggleSpeed();
        break;
      case "ArrowLeft":
      case "KeyA":
        event.preventDefault();
        this.keyDir = -1;
        break;
      case "ArrowRight":
      case "KeyD":
        event.preventDefault();
        this.keyDir = 1;
        break;
      default:
        break;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if ((event.code === "ArrowLeft" || event.code === "KeyA") && this.keyDir === -1) this.keyDir = 0;
    if ((event.code === "ArrowRight" || event.code === "KeyD") && this.keyDir === 1) this.keyDir = 0;
  };

  private handleEnter(): void {
    if (this.session.phase === "ready") {
      this.startBattle();
      return;
    }
    if (this.session.phase === "ended") {
      if (this.session.sim.winner === this.session.playerArmy) this.nextLevel();
      else this.restartLevel();
    }
  }

  private pollPad(): void {
    this.padDir = this.shell.isControlDown(0, "right") ? 1 : this.shell.isControlDown(0, "left") ? -1 : 0;
    const buys: Array<[UnitKey, string]> = [
      ["sword", "sword"],
      ["archer", "archer"],
      ["shield", "shield"],
      ["medic", "medic"],
    ];
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    for (const [key, control] of buys) {
      if (this.shell.consumePress(0, control)) {
        if (!frozen) this.tryBuy(key);
      }
    }
    if (this.shell.consumePress(0, "speed") && !frozen) this.toggleSpeed();
    if (this.shell.consumePress(0, "hint") && !frozen) this.toggleHint();
  }

  private startBattle(): void {
    if (this.session.phase !== "ready") return;
    this.session.start();
    const first = this.session.sim.initiative === this.session.playerArmy;
    this.toastMsg(first ? "Undian: KAMU jalan duluan! +1 Swordman gratis." : "Undian: lawan jalan duluan. Siapkan pertahanan!");
    this.lastPhase = this.session.phase;
  }

  private tryBuy(key: UnitKey): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase === "ready") this.startBattle();
    if (this.session.phase !== "play") return;
    const sim = this.session.sim;
    const my = this.session.playerArmy;
    if (countArmy(sim.units, my) >= CAP) {
      this.toastMsg(`Pasukan penuh (${CAP}).`);
      return;
    }
    if (sim.gold[my] < UNITS[key].cost) {
      this.toastMsg(`Emas kurang untuk ${UNITS[key].name}.`);
      return;
    }
    this.session.buy(key);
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

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- camera -------------------------------- */

  private resetCam(): void {
    const my = this.session.playerArmy;
    const dir = my === 0 ? 1 : -1;
    this.camT = clamp((BASE_X[my] ?? 0) + dir * 180 - this.projection.viewW / 2, 0, Math.max(0, 1800 - this.projection.viewW));
    this.camX = this.camT;
    this.session.follow = true;
  }

  private frontline(): number {
    let max0 = -1e9;
    let min1 = 1e9;
    let a0 = false;
    let a1 = false;
    for (const u of this.session.sim.units) {
      if (u.army === 0) {
        a0 = true;
        if (u.x > max0) max0 = u.x;
      } else {
        a1 = true;
        if (u.x < min1) min1 = u.x;
      }
    }
    if (a0 && a1) return (max0 + min1) / 2;
    if (a0) return max0;
    if (a1) return min1;
    const my = this.session.playerArmy;
    return (BASE_X[my] ?? 0) + (my === 0 ? 160 : -160);
  }

  private updateCam(dt: number): void {
    const viewW = this.projection.viewW;
    if (this.padDir || this.keyDir) {
      this.session.follow = false;
      this.camT += (this.padDir + this.keyDir) * 560 * dt;
    } else if (this.session.follow) {
      this.camT = this.frontline() - viewW / 2;
    }
    this.camT = clamp(this.camT, 0, Math.max(0, 1800 - viewW));
    this.camX += (this.camT - this.camX) * Math.min(1, dt * 5);
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const viewW = width < 680 ? 640 : 920;
    const s = Math.max(0.2, width / viewW);
    const groundY = Math.max(height * 0.5, height - 60 * s);
    this.projection = { s, groundY, viewW };
    this.camX = clamp(this.camX, 0, Math.max(0, 1800 - viewW));
    this.camT = clamp(this.camT, 0, Math.max(0, 1800 - viewW));
    this.bgKey = "";
  }

  /* ------------------------------- projection ------------------------------ */

  private sx(x: number): number {
    return (x - this.camX) * this.projection.s;
  }

  private sy(y: number): number {
    return this.projection.groundY - (GROUND - y) * this.projection.s;
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawEntities();
    this.drawFxLayer();
    this.drawTexts();
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    const { s, viewW } = this.projection;
    const width = this.scale.width;
    const height = this.scale.height;
    const key = `${this.camX.toFixed(1)}|${s.toFixed(3)}|${width}x${height}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    g.clear();

    g.fillGradientStyle(SKY.top, SKY.top, SKY.mid, SKY.bottom, 1);
    g.fillRect(0, 0, width, height);

    const skyH = Math.max(40, this.sy(0));
    for (const st of this.stars) {
      const sx = ((((st.x - this.camX * 0.05) % (viewW + 40)) + (viewW + 40)) % (viewW + 40)) - 20;
      const y = 4 + (st.y / 170) * Math.max(10, skyH - 12);
      g.fillStyle(COL.star, st.alpha);
      const size = Math.max(1, st.size * s);
      g.fillRect(sx * s, y, size, size);
    }

    const moonX = width - 84 * s;
    const moonY = Math.max(22, skyH * 0.18);
    g.fillStyle(0xe8f4ff, 0.08);
    g.fillCircle(moonX, moonY, 26 * s);
    g.fillStyle(0xe8f4ff, 0.13);
    g.fillCircle(moonX, moonY, 18 * s);

    this.drawHills(g, 0.18, 252, 46, COL.hillFar, 1.7);
    this.drawHills(g, 0.38, 288, 34, COL.hillNear, 4.1);
    this.drawTrees(g);

    const gy = this.sy(GROUND);
    g.fillStyle(COL.ground, 1);
    g.fillRect(0, gy, width, height - gy);
    g.lineStyle(2 * s, COL.groundEdge, 1);
    g.lineBetween(0, gy, width, gy);

    const gs = 34;
    const g0 = Math.floor(this.camX / gs) * gs;
    g.lineStyle(1.5 * s, COL.groundScratch, 1);
    for (let wx = g0; wx < this.camX + viewW + gs; wx += gs) {
      const x = (wx - this.camX) * s;
      const hh = hash(wx);
      g.lineBetween(x, this.sy(GROUND - 8 - hh * 26), x + 3 * s, this.sy(GROUND - 3 - hh * 26));
    }
  }

  private drawHills(g: Phaser.GameObjects.Graphics, par: number, baseY: number, amp: number, color: number, ph: number): void {
    const { s, viewW } = this.projection;
    g.fillStyle(color, 1);
    g.beginPath();
    g.moveTo(0, this.scale.height);
    for (let sx = 0; sx <= viewW; sx += 24) {
      const wx = sx + this.camX * par;
      const y = baseY - (Math.sin(wx * 0.004 + ph) * amp + Math.sin(wx * 0.011 + ph * 2) * amp * 0.4);
      g.lineTo(sx * s, this.sy(y));
    }
    g.lineTo(this.scale.width, this.scale.height);
    g.closePath();
    g.fillPath();
  }

  private drawTrees(g: Phaser.GameObjects.Graphics): void {
    const { s, viewW } = this.projection;
    const par = 0.6;
    const step = 120;
    const ground = this.sy(GROUND);
    g.fillStyle(COL.tree, 1);
    const start = Math.floor((this.camX * par) / step) * step;
    for (let wx = start; wx < this.camX * par + viewW + step; wx += step) {
      const hh = hash(wx);
      const sx = (wx - this.camX * par) * s;
      const th = (34 + hh * 44) * s;
      if (hh > 0.35) {
        g.fillTriangle(sx, ground - th, sx - (12 + hh * 8) * s, ground, sx + (12 + hh * 8) * s, ground);
      } else {
        g.fillRect(sx - 5 * s, ground - th * 0.6, 10 * s, th * 0.6);
        g.fillRect(sx - 8 * s, ground - th * 0.6 - 5 * s, 16 * s, 5 * s);
      }
    }
  }

  private drawEntities(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    this.drawBase(g, 0, this.clockMs);
    this.drawBase(g, 1, this.clockMs);
    const units = this.session.sim.units.slice().sort((a, b) => b.lane - a.lane || a.x - b.x);
    for (const u of units) this.drawUnit(g, u);
  }

  private drawBase(g: Phaser.GameObjects.Graphics, army: Army, now: number): void {
    const s = this.projection.s;
    const bx = this.sx(BASE_X[army] ?? 0);
    if (bx < -140 * s || bx > this.scale.width + 140 * s) return;
    const base = this.session.sim.bases[army];
    const col = hexColor(ARMY_COL[army]);
    const w = 76 * s;
    const hh = 96 * s;
    const x0 = bx - w / 2;
    const y0 = this.projection.groundY - hh;
    const groundY = this.projection.groundY;
    const dead = base.hp <= 0;

    g.fillStyle(army === 0 ? 0x10312a : 0x331416, dead ? 0.55 : 1);
    g.lineStyle(2 * s, col, dead ? 0.5 : 1);
    g.fillRoundedRect(x0, y0, w, hh, 5 * s);
    g.strokeRoundedRect(x0, y0, w, hh, 5 * s);

    g.fillStyle(COL.ink, 0.35);
    g.beginPath();
    g.moveTo(bx - 11 * s, groundY);
    g.lineTo(bx - 11 * s, groundY - 22 * s);
    g.arc(bx, groundY - 22 * s, 11 * s, Math.PI, 0);
    g.lineTo(bx + 11 * s, groundY);
    g.closePath();
    g.fillPath();

    g.fillStyle(col, 1);
    for (let i = 0; i < 3; i += 1) g.fillRect(x0 + 6 * s + i * 26 * s, y0 - 10 * s, 14 * s, 10 * s);

    const fx0 = bx + (army === 0 ? -18 : 18) * s;
    g.lineStyle(2.5 * s, col, 1);
    g.lineBetween(fx0, y0 - 10 * s, fx0, y0 - 34 * s);
    const wave = Math.sin(now * 0.004 + army * 2) * 3 * s;
    g.fillStyle(col, 1);
    g.fillTriangle(fx0, y0 - 34 * s, fx0 + (army === 0 ? 20 : -20) * s, y0 - 30 * s + wave, fx0, y0 - 24 * s);

    if (!dead && base.hp / base.max < 0.4) {
      g.lineStyle(1.5 * s, COL.ink, 0.55);
      g.lineBetween(bx - 20 * s, y0 + 14 * s, bx - 8 * s, y0 + 30 * s);
      g.lineBetween(bx - 8 * s, y0 + 30 * s, bx - 16 * s, y0 + 46 * s);
      g.lineBetween(bx + 14 * s, y0 + 20 * s, bx + 6 * s, y0 + 40 * s);
    }

    const label = this.baseLabels[army];
    if (label) {
      label
        .setText(army === this.session.playerArmy ? "KAMU" : this.session.onlineMode ? "LAWAN" : "BOT")
        .setColor(ARMY_COL[army])
        .setPosition(bx, y0 - 52 * s)
        .setVisible(true);
    }

    g.fillStyle(COL.ink, 0.55);
    g.fillRoundedRect(bx - 38 * s, y0 - 48 * s, 76 * s, 6 * s, 3 * s);
    const wpx = Math.max(0, (76 * s * base.hp) / base.max);
    if (wpx > 0) {
      g.fillStyle(col, 1);
      g.fillRoundedRect(bx - 38 * s, y0 - 48 * s, wpx, 6 * s, 3 * s);
    }
  }

  private drawUnit(g: Phaser.GameObjects.Graphics, u: SimUnit): void {
    const s = this.projection.s;
    const ox = this.sx(u.x);
    if (ox < -40 * s || ox > this.scale.width + 40 * s) return;
    const sc = (1 - u.lane * 0.05) * s;
    const oy = this.sy(laneY(u.lane));
    const X = (v: number): number => ox + v * sc;
    const Y = (v: number): number => oy + v * sc;
    const col = hexColor(ARMY_COL[u.army]);
    const acc = hexColor(UNITS[u.key].accent);
    const d = u.dir;
    const slash = Math.sin(clamp(u.swing, 0, 1) * Math.PI);
    const bob = Math.abs(Math.sin(u.walk * 2)) * 1.3;
    const leg = Math.sin(u.walk) * 5;

    g.lineStyle(2.2 * sc, col, 1);
    g.strokeCircle(X(0), Y(-31 - bob), 4.5 * sc);
    g.lineBetween(X(0), Y(-26 - bob), X(0), Y(-13));
    g.lineBetween(X(0), Y(-13), X(-4 + leg), Y(0));
    g.lineBetween(X(0), Y(-13), X(4 - leg), Y(0));

    if (u.key === "sword") {
      g.lineBetween(X(0), Y(-22), X(-d * 6), Y(-16));
      const tx = d * (13 - 4 * slash);
      const ty = -27 + 14 * slash;
      g.lineStyle(2.2 * sc, acc, 1);
      g.lineBetween(X(0), Y(-22), X(d * 5), Y(-20));
      g.lineBetween(X(d * 5), Y(-20), X(tx), Y(ty));
      if (slash > 0.35) {
        g.lineStyle(2.2 * sc, acc, (slash - 0.35) * 0.8);
        g.lineBetween(X(d * 5), Y(-20), X(tx), Y(ty - 7));
      }
    } else if (u.key === "archer") {
      const bx = d * 9;
      g.lineBetween(X(0), Y(-22), X(bx), Y(-24));
      g.lineStyle(2.2 * sc, acc, 1);
      g.beginPath();
      if (d > 0) g.arc(X(bx), Y(-24), 7 * sc, -1.15, 1.15);
      else g.arc(X(bx), Y(-24), 7 * sc, Math.PI - 1.15, Math.PI + 1.15);
      g.strokePath();
      const ex = bx + Math.cos(1.15) * 7 * d;
      const ey1 = -24 - Math.sin(1.15) * 7;
      const ey2 = -24 + Math.sin(1.15) * 7;
      const pull = d * (9 - 5 * slash);
      g.lineStyle(1.2 * sc, COL.white, 1);
      g.lineBetween(X(ex), Y(ey1), X(pull), Y(-24));
      g.lineBetween(X(pull), Y(-24), X(ex), Y(ey2));
      if (slash > 0.3) {
        g.lineStyle(1.6 * sc, COL.white, 1);
        g.lineBetween(X(pull), Y(-24), X(d * 16), Y(-24));
      }
    } else if (u.key === "shield") {
      const bash = d * 4 * slash;
      g.lineBetween(X(0), Y(-22), X(d * 7 + bash), Y(-22));
      g.lineBetween(X(0), Y(-22), X(-d * 5), Y(-17));
      const sx = d > 0 ? 7 + bash : -14 + bash;
      g.fillStyle(0x065f46, 1);
      g.lineStyle(1.8 * sc, acc, 1);
      g.fillRoundedRect(X(sx), Y(-30), 7 * sc, 16 * sc, 3 * sc);
      g.strokeRoundedRect(X(sx), Y(-30), 7 * sc, 16 * sc, 3 * sc);
    } else {
      g.lineBetween(X(0), Y(-22), X(-d * 6), Y(-17));
      g.lineBetween(X(0), Y(-22), X(d * 7), Y(-18));
      g.fillStyle(acc, 1);
      g.fillCircle(X(d * 8), Y(-16), 4 * sc);
      g.lineStyle(1.2 * sc, 0x0a1a10, 1);
      g.lineBetween(X(d * 8), Y(-18), X(d * 8), Y(-14));
      g.lineBetween(X(d * 8 - 2), Y(-16), X(d * 8 + 2), Y(-16));
      if (slash > 0.3) {
        g.lineStyle(1.5 * sc, acc, slash * 0.7);
        g.strokeCircle(X(d * 8), Y(-16), (5 + 5 * slash) * sc);
      }
    }

    if (u.hp < u.maxHp) {
      const ratio = clamp(u.hp / u.maxHp, 0, 1);
      g.fillStyle(COL.white, 0.13);
      g.fillRect(X(-8), Y(-42), 16 * sc, 2.5 * sc);
      g.fillStyle(col, 1);
      g.fillRect(X(-8), Y(-42), 16 * sc * ratio, 2.5 * sc);
    }
  }

  private drawArrow(g: Phaser.GameObjects.Graphics, a: SimArrow): void {
    const s = this.projection.s;
    const p = clamp(a.t / a.dur, 0, 1);
    const ax = this.sx(a.x0 + (a.x1 - a.x0) * p);
    const ay = this.sy(a.y0 + (a.y1 - a.y0) * p - Math.sin(p * Math.PI) * 18);
    if (ax < -20 || ax > this.scale.width + 20) return;
    const sg = a.x1 >= a.x0 ? 1 : -1;
    g.lineStyle(2 * s, 0xfde68a, 1);
    g.lineBetween(ax - 8 * sg * s, ay + 3 * s, ax, ay);
  }

  private drawFxLayer(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    for (const t of this.coinTexts) t.setAlpha(0);
    let coinSlot = 0;

    for (const arrow of this.session.sim.arrows) this.drawArrow(g, arrow);

    for (const f of this.session.sim.fx) {
      const p = clamp(f.t / f.life, 0, 1);
      const x = this.sx(f.x);
      const y = this.sy(f.y);
      const s = this.projection.s;
      if (f.kind !== "confetti" && (x < -60 * s || x > this.scale.width + 60 * s)) continue;

      if (f.kind === "corpse") {
        this.drawCorpse(g, f, p);
      } else if (f.kind === "confetti") {
        g.fillStyle(hexColor(f.color ?? "#e2e8f0"), 1 - p);
        g.fillRect(x - 2 * s, y - 3 * s + (f.rot ?? 0) * 2 * s, 4 * s, 6 * s);
      } else if (f.kind === "coin") {
        const node = this.coinTexts[coinSlot];
        coinSlot += 1;
        if (node) {
          node.setText(f.txt ?? "").setPosition(x, y - p * 26 * s).setAlpha(1 - p);
        }
      } else if (f.kind === "heal") {
        g.lineStyle(2 * s, COL.heal, 1 - p);
        g.strokeCircle(x, y - 12 * p * s, 6 * s);
        g.fillStyle(COL.heal, 1 - p);
        g.fillRect(x - 1.3 * s, y - 16 * s - 12 * p * s, 2.6 * s, 8 * s);
        g.fillRect(x - 4 * s, y - 13.5 * s - 12 * p * s, 8 * s, 2.6 * s);
      } else if (f.kind === "clash") {
        g.lineStyle(2 * s, COL.white, 1 - p);
        const r1 = (3 + 9 * p) * s;
        const r2 = r1 + 5 * s;
        for (let i = 0; i < 4; i += 1) {
          const a = (i * Math.PI) / 2 + Math.PI / 8;
          g.lineBetween(x + Math.cos(a) * r1, y + Math.sin(a) * r1, x + Math.cos(a) * r2, y + Math.sin(a) * r2);
        }
      } else if (f.kind === "basehit") {
        g.lineStyle(2.5 * s, hexColor(f.color ?? "#f87171"), (1 - p) * 0.9);
        g.strokeCircle(x, y, (5 + 18 * p) * s);
      } else {
        g.lineStyle(2 * s, COL.white, 1 - p);
        g.strokeCircle(x, y, (f.kind === "spark" ? 2 + 6 * p : 4 + 16 * p) * s);
      }
    }
    this.drawMinimap(g);
  }

  private drawCorpse(g: Phaser.GameObjects.Graphics, f: SimFx, p: number): void {
    const s = this.projection.s;
    const ox = this.sx(f.x);
    const oy = this.sy(f.y);
    const rot = (f.dir ?? 1) * p * 1.5;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const P = (px: number, py: number): [number, number] => [ox + (px * cos - py * sin) * s, oy + (px * sin + py * cos) * s];
    g.lineStyle(2.2 * s, hexColor(ARMY_COL[f.army ?? 0]), 1 - p);
    const head = P(0, -31);
    g.strokeCircle(head[0], head[1], 4.5 * s);
    const pairs: Array<[number, number, number, number]> = [
      [0, -26, 0, -13],
      [0, -13, -5, 0],
      [0, -13, 5, 0],
      [0, -22, -6, -16],
      [0, -22, 6, -16],
    ];
    for (const [x1, y1, x2, y2] of pairs) {
      const a = P(x1, y1);
      const b = P(x2, y2);
      g.lineBetween(a[0], a[1], b[0], b[1]);
    }
  }

  private drawMinimap(g: Phaser.GameObjects.Graphics): void {
    const width = this.scale.width;
    const w = Math.max(80, Math.min(260, width - 140));
    const h = 12;
    const x = (width - w) / 2;
    const y = 10;
    this.minimap = { x, y, w, h };
    g.fillStyle(0x020806, 0.6);
    g.fillRoundedRect(x, y, w, h, 6);
    g.lineStyle(1, COL.white, 0.13);
    g.strokeRoundedRect(x, y, w, h, 6);
    for (const a of [0, 1] as const) {
      g.fillStyle(hexColor(ARMY_COL[a]), 1);
      g.fillRect(x + ((BASE_X[a] ?? 0) / 1800) * w - 2, y + 3, 4, 6);
    }
    for (const u of this.session.sim.units) {
      g.fillStyle(hexColor(ARMY_COL[u.army]), 1);
      g.fillRect(x + (u.x / 1800) * w - 1, y + 4 + (u.lane - 1), 2, 2);
    }
    g.lineStyle(1, COL.white, 0.33);
    g.strokeRect(x + (this.camX / 1800) * w, y + 1, (this.projection.viewW / 1800) * w, h - 2);
  }

  private drawTexts(): void {
    const sim = this.session.sim;
    const s = this.projection.s;

    if (this.bannerText) {
      if (this.session.phase === "ready") {
        this.bannerText
          .setAlpha(1)
          .setText("SIAP \u2014 Enter / ketuk medan untuk mulai")
          .setColor("#e7ecf3")
          .setFontSize(15 * Math.max(0.8, Math.min(1.3, s)))
          .setPosition(this.scale.width / 2, this.projection.groundY - 150 * s);
      } else if (this.session.phase === "ended") {
        const won = sim.winner === this.session.playerArmy;
        this.bannerText
          .setAlpha(1)
          .setText(won ? "MENANG!" : "KALAH")
          .setColor(won ? "#34d399" : "#f87171")
          .setFontSize(30 * Math.max(0.8, Math.min(1.3, s)))
          .setPosition(this.scale.width / 2, this.projection.groundY - 150 * s);
      } else {
        this.bannerText.setAlpha(0);
      }
    }

    if (this.hintText) {
      this.hintText
        .setText(this.session.hintOn ? hintLine(sim, this.session.level) : "")
        .setFontSize(10 * Math.max(0.85, Math.min(1.4, s)))
        .setPosition(10, this.scale.height - 10)
        .setOrigin(0, 1);
    }
  }

  private updateToast(): void {
    const node = this.toastText;
    if (!node) return;
    if (!this.toast) {
      node.setAlpha(0);
      return;
    }
    const left = this.toast.until - this.clockMs;
    if (left <= 0) {
      this.toast = null;
      node.setAlpha(0);
      return;
    }
    node
      .setText(this.toast.text)
      .setAlpha(Math.min(1, left / 200))
      .setPosition(this.scale.width / 2, 30);
  }

  private toastMsg(text: string, ms = 2400): void {
    this.toast = { text, until: this.clockMs + ms };
  }

  private toastSide(): void {
    const my = this.session.playerArmy;
    const first = this.session.sim.initiative === my ? "KAMU" : this.session.onlineMode ? "LAWAN" : "BOT";
    this.toastMsg(`Sisi: ${my === 0 ? "KIRI (biru)" : "KANAN (merah)"} \u00b7 giliran pertama: ${first}.`);
  }

  private syncPhase(): void {
    const phase = this.session.phase;
    if (phase === this.lastPhase) return;
    if (phase === "play") this.toastMsg("Bertempur! Rekrut pasukan dengan 1-4.");
    this.lastPhase = phase;
    this.updateHud();
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const sim = this.session.sim;
    const my = this.session.playerArmy;
    const foe = (1 - my) as Army;
    this.shell.setChip("level", this.session.onlineMode ? "Online" : this.session.endless ? `E${this.session.levelIndex}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("gold", String(Math.floor(sim.gold[my])));
    this.shell.setChip("base", String(Math.max(0, Math.ceil(sim.bases[my].hp))));
    this.shell.setChip("enemy", String(Math.max(0, Math.ceil(sim.bases[foe].hp))));
    this.shell.setChip("army", `${countArmy(sim.units, my)}/${CAP}`);
    this.shell.setChip("first", sim.initiative === my ? "Kamu" : this.session.onlineMode ? "Lawan" : "BOT");
    this.shell.setChip("best", String(this.session.bestLevel));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const sim = this.session.sim;
    if (sim.phase === "ready") return "Siap";
    if (sim.phase === "play") return sim.speed === 2 ? "Bertempur 2x" : "Bertempur";
    return sim.winner === this.session.playerArmy ? "Menang" : "Kalah";
  }

  private showResult(result: StickmanResult): void {
    this.updateHud();
    const lines: string[] = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      result.won ? "Markas lawan rata!" : "Markasmu hancur. Coba komposisi lain!",
      `Kill ${result.kills} \u00b7 Emas didapat ${Math.floor(result.earned)} \u00b7 Waktu ${Math.round(result.time)}s`,
    ];
    if (result.cheated) lines.push("Rekor tidak dicatat (cheat aktif).");
    else if (result.best) lines.push(`Rekor baru: level ${result.level} selesai!`);
    else lines.push(`Rekor: level ${this.session.bestLevel}`);
    if (result.campaignComplete) lines.push("Campaign selesai! Mode endless 101+ terbuka.");

    const stats = h(
      "div",
      { class: "shell-stats" },
      h("div", { class: "shell-stat" }, h("b", { text: "Kill" }), h("span", { text: String(result.kills) })),
      h("div", { class: "shell-stat" }, h("b", { text: "Emas" }), h("span", { text: String(Math.floor(result.earned)) })),
      h("div", { class: "shell-stat" }, h("b", { text: "Waktu" }), h("span", { text: `${Math.round(result.time)}s` })),
    );

    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Mulai endless" : "Level berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title: result.won ? "Menang!" : "Kalah",
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line })), stats),
      actions,
    });
  }
}

function hexColor(css: string): number {
  return parseInt(css.replace("#", ""), 16) || 0xffffff;
}
