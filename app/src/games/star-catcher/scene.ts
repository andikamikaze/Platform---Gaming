/*
 * Phaser view for Star Catcher. Rules and the simulation live in
 * logic.ts/session.ts; this file draws the arena, rocket, stars and the four
 * asteroid kinds, and turns keyboard, pointer and touch-pad input into a
 * single seat input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARENA_H,
  ARENA_W,
  type Asteroid,
  type CheatFlags,
  HEALTH,
  type Ship,
  type ShipInput,
  clamp,
  createSeededRandom,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { StarCatcherSession, type StarResult } from "./session";

const HUD_INTERVAL_MS = 120;

const COL = {
  bgTop: 0x121735,
  bgBottom: 0x0d1126,
  border: 0x312e81,
  white: 0xffffff,
  star: 0xfde047,
  starStroke: 0xf59e0b,
  shipHull: [0xeef2ff, 0xfff7ed] as const,
  shipLine: [0x6366f1, 0xf97316] as const,
  shipGlass: [0x6366f1, 0xf97316] as const,
  thrust: 0xfb923c,
  rock: [0x57534e, 0xa8a29e, 0x78716c] as const,
  ice: [0xbae6fd, 0x7dd3fc, 0xe0f2fe] as const,
  iron: [0x475569, 0x94a3b8, 0x334155] as const,
  cometHead: 0xfdba74,
  cometLine: 0xf97316,
  cometTail: 0xfb923c,
  cometInner: 0xfde68a,
  danger: 0xef4444,
} as const;

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

interface Dot {
  x: number;
  y: number;
  r: number;
  a: number;
}

interface Poof {
  x: number;
  y: number;
  t: number;
  max: number;
  col: number;
  r0: number;
}

interface MapPoint {
  x: number;
  y: number;
}

export class StarCatcherScene extends Phaser.Scene {
  readonly session: StarCatcherSession;

  private readonly shell: GameShell;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private shipTags: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private dots: Dot[] = [];
  private poofs: Poof[] = [];
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private started = false;

  private readonly keys = new Set<string>();
  private pointerAim: { x: number; y: number } | null = null;

  private lastStars = new Map<number, MapPoint>();
  private lastAsts = new Map<number, MapPoint & { kind: string }>();
  private lastHp: number[] = [];

  constructor(shell: GameShell) {
    super("star-catcher");
    this.shell = shell;
    this.session = new StarCatcherSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.bgBottom);
    this.bgG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    const textStyle = {
      fontFamily: "system-ui, sans-serif",
      fontStyle: "bold",
      color: "#e0e7ff",
    } as const;
    this.bannerText = this.add.text(0, 0, "", { ...textStyle, fontSize: "48px" }).setOrigin(0.5).setAlpha(0);
    this.bannerSub = this.add
      .text(0, 0, "", { ...textStyle, fontSize: "13px", color: "#a5b4fc" })
      .setOrigin(0.5)
      .setAlpha(0);
    this.shipTags = [0, 1].map(() =>
      this.add.text(0, 0, "", { ...textStyle, fontSize: "10px", color: "#c7d2fe" }).setOrigin(0.5).setAlpha(0),
    );

    const rnd = createSeededRandom(42);
    this.dots = Array.from({ length: 46 }, () => ({
      x: rnd() * ARENA_W,
      y: rnd() * ARENA_H,
      r: 0.7 + rnd() * 1.6,
      a: 0.25 + rnd() * 0.5,
    }));

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.openStartDialog();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (this.started && !frozen) this.session.advance(dt, this.buildInput());
    this.stepPoofs(dt);
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.keys.clear();
      this.pointerAim = null;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.restart();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.next();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    if (!this.session.load(index)) return;
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Star Catcher",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.showCheatsDialog();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.started) {
      this.startMode("solo");
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerAim = this.toArena(pointer.x, pointer.y);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!pointer.isDown || !this.started || this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerAim = this.toArena(pointer.x, pointer.y);
  }

  private handlePointerUp(): void {
    this.pointerAim = null;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    this.keys.add(event.code);
    if (event.repeat) return;
    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        if (!this.shell.isDialogOpen("help")) this.toggleCheats();
        break;
      case "KeyR":
        event.preventDefault();
        if (!this.shell.isDialogOpen()) this.restartLevel();
        break;
      case "Space":
        if (!this.started && !this.shell.isDialogOpen()) {
          event.preventDefault();
          this.startMode("solo");
        }
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private buildInput(): ShipInput {
    const pad = (control: string): boolean => this.shell.isControlDown(0, control);
    return {
      up: this.keys.has("ArrowUp") || this.keys.has("KeyW") || pad("up"),
      down: this.keys.has("ArrowDown") || this.keys.has("KeyS") || pad("down"),
      left: this.keys.has("ArrowLeft") || this.keys.has("KeyA") || pad("left"),
      right: this.keys.has("ArrowRight") || this.keys.has("KeyD") || pad("right"),
      aim: this.pointerAim,
    };
  }

  private thrusting(): boolean {
    if (this.pointerAim) return true;
    if (
      this.keys.has("ArrowUp") ||
      this.keys.has("ArrowDown") ||
      this.keys.has("ArrowLeft") ||
      this.keys.has("ArrowRight") ||
      this.keys.has("KeyW") ||
      this.keys.has("KeyA") ||
      this.keys.has("KeyS") ||
      this.keys.has("KeyD")
    ) {
      return true;
    }
    return ["up", "down", "left", "right"].some((dir) => this.shell.isControlDown(0, dir));
  }

  private toArena(px: number, py: number): { x: number; y: number } {
    const { s, ox, oy } = this.projection;
    return { x: clamp((px - ox) / s, 0, ARENA_W), y: clamp((py - oy) / s, 0, ARENA_H) };
  }

  /* -------------------------------- panels -------------------------------- */

  private openStartDialog(): void {
    this.started = false;
    const next = this.session.unlocked;
    this.shell.showDialog("start", {
      title: "Star Catcher",
      body: h(
        "div",
        {},
        h("p", {
          text: "Steer the rocket, catch twinkling stars and dodge asteroids. Every mission is checked against the legacy safety envelope.",
        }),
        h("p", {
          class: "shell-cheat-note",
          text: `Level ${next} unlocked - progress saves in gamespace.v2.star-catcher.`,
        }),
        h(
          "ul",
          {},
          h("li", { text: "Steer: WASD / arrows, press & drag to aim, or the touch D-pad." }),
          h("li", { text: "H help - C cheats - R restart - P pause." }),
          h("li", { text: "Solo clears unlock the next mission; Race vs bot is a shared star field duel." }),
        ),
      ),
      actions: [
        { label: `Solo - Level ${next}`, variant: "primary", onClick: () => this.startMode("solo") },
        { label: "Race vs bot", onClick: () => this.startMode("duel") },
        { label: "How to play", close: false, onClick: () => this.toggleHelp() },
      ],
    });
  }

  private startMode(mode: "solo" | "duel"): void {
    this.started = true;
    this.shell.hideDialog("start");
    this.shell.hideDialog("result");
    this.session.start(mode);
    this.resetView();
    this.updateHud();
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Goal", [
        "Steer the rocket, catch stars, dodge asteroids.",
        "Solo: reach the star target before the timer runs out. Race: first to the target wins.",
        "A hit costs 1 of your 3 hull points; 1.4 s of invulnerability follows.",
      ]),
      section("Controls - desktop", [
        "WASD / arrow keys steer; press & drag on the field to aim at the pointer.",
        "H help, C cheats, R restart, P pause, Esc close the open panel.",
      ]),
      section("Controls - touch", [
        "Hold the on-screen D-pad to steer.",
        "Press & drag on the field to steer toward your finger.",
      ]),
      section("Hazards", [
        "Rock: standard drifter, medium speed.",
        "Ice: small and fast, weaves side to side.",
        "Iron: big and slow, hard to squeeze past.",
        "Comet: very fast, flies straight. Watch the edges.",
      ]),
      section("Campaign", [
        "100 handcrafted missions within the safety envelope, then endless generated missions from 101.",
        "A clear unlocks the next mission. Progress and best score save automatically.",
        "Race vs bot: a coin toss gives the first mover a 1.2 s head start.",
      ]),
    );
  }

  private showCheatsDialog(): void {
    const st = this.session.state;
    const button = (label: string, run: () => void): HTMLElement => {
      const node = h("button", { class: "shell-button", type: "button" }, label);
      node.addEventListener("click", run);
      return node;
    };
    const toggle = (key: keyof CheatFlags, label: string): HTMLElement =>
      button(`${label}: ${st.cheats[key] ? "ON" : "OFF"}`, () => {
        this.session.toggleCheat(key);
        this.showCheatsDialog();
      });

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Local only. Using cheats disables Best-score saving for this run.",
        }),
        h(
          "div",
          { class: "shell-cheats" },
          toggle("god", "Invincible hull"),
          toggle("slow", "Slow asteroids (45%)"),
          toggle("magnet", "Star magnet"),
          toggle("freeze", "Freeze asteroids"),
          button("+10 seconds", () => {
            this.session.cheatTime();
            this.showCheatsDialog();
          }),
          button("Repair hull", () => {
            this.session.cheatHull();
            this.showCheatsDialog();
          }),
          ...(st.mode === "solo"
            ? [
                button("Skip level", () => {
                  this.shell.hideDialog("cheats");
                  this.session.cheatSkip();
                }),
              ]
            : []),
        ),
        st.cheated
          ? h("p", { class: "shell-cheat-note", text: "Cheats active - this run will not be saved to Best." })
          : null,
      ),
    });
  }

  private showResult(result: StarResult): void {
    this.updateHud();
    const actions: DialogAction[] = [];
    if (result.kind === "clear") {
      const last = result.level === CAMPAIGN_LEVELS;
      const title = last
        ? "Campaign complete!"
        : result.endless
          ? `Endless ${result.level - CAMPAIGN_LEVELS} clear`
          : `Level ${result.level} clear`;
      const lines = [
        `+${result.gained} points - ${result.left}s to spare - hull ${this.shipHp()}/${HEALTH}.`,
        `Score ${result.score} - best ${result.best}`,
      ];
      if (result.cheated) lines.push("Cheats were on: this clear was not saved to Best.");
      if (last) lines.push("All 100 handcrafted levels cleared. Level 101+ continues with endless generated missions.");
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      actions.push({
        label: last ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
      this.shell.showDialog("result", {
        title,
        wide: true,
        body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
        actions,
      });
      return;
    }

    if (result.mode === "duel") {
      const me = this.session.state.ships[0]?.stars ?? 0;
      const rival = this.session.state.ships[1]?.stars ?? 0;
      actions.push({ label: "Rematch", variant: "primary", onClick: () => this.restartLevel() });
      actions.push({ label: "Change mode", onClick: () => this.openStartDialog() });
      this.shell.showDialog("result", {
        title: result.draw ? "Draw" : result.win ? "You win!" : "Bot wins",
        wide: true,
        body: h(
          "div",
          {},
          h("p", { text: result.reason }),
          h("p", { text: `Stars ${me} - ${rival}. Score ${result.score} - best ${result.best}` }),
        ),
        actions,
      });
      return;
    }

    actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    actions.push({ label: "Change mode", onClick: () => this.openStartDialog() });
    this.shell.showDialog("result", {
      title: "Game over",
      wide: true,
      body: h(
        "div",
        {},
        h("p", { text: result.reason }),
        h("p", {
          text: `Score ${result.score} - best ${result.best}${result.cheated ? " (cheats used - not saved)" : ""}.`,
        }),
      ),
      actions,
    });
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const s = clamp(Math.min(availableW / ARENA_W, availableH / ARENA_H), 0.1, 4);
    this.projection = {
      s,
      ox: width / 2 - (ARENA_W * s) / 2,
      oy: margin + (availableH - ARENA_H * s) / 2,
    };
  }

  private px(x: number): number {
    return this.projection.ox + x * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.oy + y * this.projection.s;
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawEntities();
    this.drawPoofs();
    this.drawTexts();
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    g.clear();
    const { width, height } = this.scale;
    g.fillGradientStyle(COL.bgTop, COL.bgTop, COL.bgBottom, COL.bgBottom, 1);
    g.fillRect(0, 0, width, height);

    const s = this.projection.s;
    for (const dot of this.dots) {
      const twinkle = 0.7 + 0.3 * Math.sin(this.clockMs * 0.001 + dot.x);
      g.fillStyle(COL.white, dot.a * twinkle);
      g.fillCircle(this.px(dot.x), this.py(dot.y), Math.max(0.4, dot.r * s));
    }

    g.lineStyle(1, COL.border, 0.8);
    g.strokeRect(this.projection.ox, this.projection.oy, ARENA_W * s, ARENA_H * s);
  }

  private drawEntities(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const st = this.session.state;
    const s = this.projection.s;

    /* stars */
    const seenStars = new Map<number, MapPoint>();
    for (const star of st.stars) {
      seenStars.set(star.id, { x: star.x, y: star.y });
      const x = this.px(star.x);
      const y = this.py(star.y);
      g.fillStyle(COL.star, 0.12);
      g.fillCircle(x, y, 20 * s);
      const pulse = 0.72 + 0.28 * Math.sin(this.clockMs * 0.006 + star.id);
      this.starPath(g, x, y, 16 * s * pulse, 4.5 * s * pulse);
      g.fillStyle(COL.star, 1);
      g.fillPath();
      g.lineStyle(Math.max(1, 2 * s), COL.starStroke, 1);
      g.strokePath();
    }
    for (const [id, pos] of this.lastStars) {
      if (!seenStars.has(id)) this.poof(pos.x, pos.y, COL.star, 5);
    }
    this.lastStars = seenStars;

    /* asteroids */
    const seenAsts = new Map<number, MapPoint & { kind: string }>();
    for (const ast of st.asts) {
      seenAsts.set(ast.id, { x: ast.x, y: ast.y, kind: ast.kind });
      this.drawAsteroid(g, ast);
    }
    for (const [id, pos] of this.lastAsts) {
      if (!seenAsts.has(id)) this.poof(pos.x, pos.y, pos.kind === "comet" ? COL.cometLine : COL.rock[1], 6);
    }
    this.lastAsts = seenAsts;

    /* ships */
    st.ships.forEach((ship, index) => {
      this.drawShip(g, ship, index);
      const previous = this.lastHp[index];
      if (previous !== undefined && ship.hp < previous) this.poof(ship.x, ship.y, COL.danger, 8);
      this.lastHp[index] = ship.hp;
    });
  }

  private drawAsteroid(g: Phaser.GameObjects.Graphics, ast: Asteroid): void {
    const s = this.projection.s;
    const x = this.px(ast.x);
    const y = this.py(ast.y);

    if (ast.kind === "comet") {
      const rot = Math.atan2(ast.vy, ast.vx);
      this.path(g, [[0, ast.r * 0.75], [-ast.r * 3.6, 0], [0, -ast.r * 0.75]], x, y, s, rot);
      g.fillStyle(COL.cometTail, 0.45);
      g.fillPath();
      this.path(g, [[0, ast.r * 0.4], [-ast.r * 2.2, 0], [0, -ast.r * 0.4]], x, y, s, rot);
      g.fillStyle(COL.cometInner, 0.6);
      g.fillPath();
      g.fillStyle(COL.cometHead, 1);
      g.fillCircle(x, y, Math.max(1, ast.r * s));
      g.lineStyle(Math.max(1, 2 * s), COL.cometLine, 1);
      g.strokeCircle(x, y, Math.max(1, ast.r * s));
      return;
    }

    const fill = ast.kind === "rock" ? COL.rock : ast.kind === "ice" ? COL.ice : COL.iron;
    const rot = (ast.rot * Math.PI) / 180;
    this.path(g, ast.pts, x, y, s, rot);
    g.fillStyle(fill[0], 1);
    g.fillPath();
    g.lineStyle(Math.max(1, 2.5 * s), fill[1], 1);
    g.strokePath();

    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    for (const crater of ast.craters) {
      const cx = x + (crater.cx * cos - crater.cy * sin) * s;
      const cy = y + (crater.cx * sin + crater.cy * cos) * s;
      g.fillStyle(fill[2], 1);
      g.fillCircle(cx, cy, Math.max(1, crater.cr * s));
    }
    if (ast.kind === "ice") {
      const ax = x + (-ast.r * 0.3 * cos - -ast.r * 0.4 * sin) * s;
      const ay = y + (-ast.r * 0.3 * sin + -ast.r * 0.4 * cos) * s;
      const bx = x + (ast.r * 0.25 * cos - ast.r * 0.1 * sin) * s;
      const by = y + (ast.r * 0.25 * sin + ast.r * 0.1 * cos) * s;
      g.lineStyle(Math.max(1, 1.5 * s), COL.white, 0.7);
      g.lineBetween(ax, ay, bx, by);
    }
  }

  private drawShip(g: Phaser.GameObjects.Graphics, ship: Ship, index: number): void {
    const st = this.session.state;
    const s = this.projection.s;
    const x = this.px(ship.x);
    const y = this.py(ship.y);
    const rot = ship.ang + Math.PI / 2;
    const blink = st.gt < ship.inv ? (Math.floor(st.gt / 110) % 2 ? 0.3 : 1) : 1;
    const alpha = ship.alive ? blink : 0.25;
    const thrust =
      index === 0 && ship.alive && st.phase === "play" && st.gt >= ship.unlockAt && this.thrusting();

    if (thrust) {
      this.path(g, [[-5, 14], [5, 14], [0, 26]], x, y, s, rot);
      g.fillStyle(COL.thrust, 0.9);
      g.fillPath();
    }
    this.path(g, [[-11, 12], [11, 12], [0, -16]], x, y, s, rot);
    g.fillStyle(ship.alive ? COL.shipHull[index] ?? COL.shipHull[0] : 0xcbd5e1, alpha);
    g.fillPath();
    g.lineStyle(Math.max(1, 2.5 * s), COL.shipLine[index] ?? COL.shipLine[0], alpha);
    g.strokePath();
    this.path(g, [[-4, 6], [4, 6], [0, -8]], x, y, s, rot);
    g.fillStyle(COL.shipGlass[index] ?? COL.shipGlass[0], alpha);
    g.fillPath();

    const tag = this.shipTags[index];
    if (!tag) return;
    if (st.race) {
      const waiting = st.phase === "play" && st.gt < ship.unlockAt;
      tag
        .setText(waiting ? "WAIT" : index === 0 ? "YOU" : "BOT")
        .setPosition(x, y - 30 * s)
        .setAlpha(0.9)
        .setFontSize(Math.max(8, 10 * s));
      if (waiting) {
        g.lineStyle(Math.max(1, 1.5 * s), 0x94a3b8, 0.7);
        g.strokeCircle(x, y, 24 * s);
      }
    } else {
      tag.setAlpha(0);
    }
  }

  private drawTexts(): void {
    const st = this.session.state;
    const banner = this.bannerText;
    const sub = this.bannerSub;
    if (!banner || !sub) return;
    const { width } = this.scale;
    const s = this.projection.s;
    let text = "";
    let subText = "";
    if (!this.started) {
      text = "STAR CATCHER";
      subText = "Catch the stars - dodge the asteroids";
    } else if (st.phase === "count") {
      text = String(Math.max(1, Math.ceil(st.countT / 1000)));
      subText = st.race
        ? `Coin toss - ${st.first === 0 ? "you start first" : "bot starts first"}`
        : `Level ${st.level} - get ready`;
    }
    const k = Math.max(0.7, Math.min(1.4, s));
    banner
      .setText(text)
      .setAlpha(text ? 1 : 0)
      .setFontSize(48 * k)
      .setPosition(width / 2, this.py(ARENA_H * 0.42));
    sub
      .setText(subText)
      .setAlpha(subText ? 1 : 0)
      .setFontSize(13 * k)
      .setPosition(width / 2, this.py(ARENA_H * 0.42) + 34 * k);
  }

  private drawPoofs(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    for (const poof of this.poofs) {
      const k = poof.t / poof.max;
      g.lineStyle(Math.max(1, 2.5 * s), poof.col, Math.max(0, 1 - k));
      g.strokeCircle(this.px(poof.x), this.py(poof.y), (poof.r0 + 15 * k) * s);
    }
  }

  /* --------------------------------- helpers -------------------------------- */

  private path(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<readonly [number, number]>,
    cx: number,
    cy: number,
    scale: number,
    rot = 0,
  ): void {
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    g.beginPath();
    points.forEach(([lx, ly], index) => {
      const x = cx + (lx * cos - ly * sin) * scale;
      const y = cy + (lx * sin + ly * cos) * scale;
      if (index === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.closePath();
  }

  private starPath(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    outer: number,
    inner: number,
  ): void {
    g.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 4;
      const r = i % 2 === 0 ? outer : inner;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
  }

  private poof(x: number, y: number, col: number, r0: number): void {
    this.poofs.push({ x, y, t: 0, max: 0.32, col, r0 });
    if (this.poofs.length > 120) this.poofs.shift();
  }

  private stepPoofs(dt: number): void {
    for (let i = this.poofs.length - 1; i >= 0; i -= 1) {
      const poof = this.poofs[i];
      if (!poof) continue;
      poof.t += dt;
      if (poof.t >= poof.max) this.poofs.splice(i, 1);
    }
  }

  private resetView(): void {
    this.poofs = [];
    this.lastStars = new Map();
    this.lastAsts = new Map();
    this.lastHp = [];
    this.pointerAim = null;
    this.keys.clear();
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private shipHp(): number {
    return this.session.state.ships[0]?.hp ?? 0;
  }

  private updateHud(): void {
    const st = this.session.state;
    const me = st.ships[0];
    const rival = st.ships[1];
    this.shell.setChip("level", String(this.session.levelIndex));
    this.shell.setChip("score", String(st.score));
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip(
      "stars",
      st.race
        ? `${me?.stars ?? 0}-${rival?.stars ?? 0}/${st.cfg.target}`
        : `${me?.stars ?? 0}/${st.cfg.target}`,
    );
    this.shell.setChip("hull", `${Math.max(0, me?.hp ?? 0)}/${HEALTH}`);
    const leftMs = st.phase === "count" ? st.cfg.timeMs : Math.max(0, st.cfg.timeMs - st.gt);
    this.shell.setChip("time", `${Math.ceil(leftMs / 1000)}s`);
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    if (!this.started) return "Ready";
    const st = this.session.state;
    if (st.phase === "count") return "Get set";
    if (st.phase === "clear") return "Level clear";
    if (st.phase === "over") return "Finished";
    if (this.shell.isPaused()) return "Paused";
    if (st.race) {
      const me = st.ships[0];
      return me && st.gt < me.unlockAt ? "Wait..." : "Racing";
    }
    return "Flying";
  }
}
