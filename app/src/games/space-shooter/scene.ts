/*
 * Phaser view for Space Shooter. Rules and the simulation live in
 * logic.ts/session.ts; this file draws the arena, ships, drones, bullets,
 * bombs, the flagship and effects, and turns keyboard, pointer and touch-pad
 * input into seat inputs.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARENA_H,
  ARENA_W,
  type CheatFlags,
  type InputState,
  type MatchMode,
  NO_INPUT,
  SHIP_Y,
  clamp,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { SpaceSession, type SpaceResult } from "./session";

const HUD_INTERVAL_MS = 120;

const COL = {
  bgTop: 0x070b18,
  bgBottom: 0x03050c,
  border: 0x1e293b,
  player: [0x818cf8, 0x34d399] as const,
  playerStroke: [0xe0e7ff, 0xd1fae5] as const,
  enemy: 0xfb7185,
  enemyStroke: 0xffffff,
  bullet: 0xfde68a,
  bomb: 0xf87171,
  bombStroke: 0xfecaca,
  boss: 0xa78bfa,
  bossStroke: 0xede9fe,
  hp: 0xf87171,
  hpBack: 0xffffff,
  white: 0xffffff,
  danger: 0xef4444,
  green: 0x10b981,
  amber: 0xf59e0b,
} as const;

const SHIP_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0, -16], [9, -4], [18, -4], [18, 8], [10, 8], [7, 14], [-7, 14], [-10, 8], [-18, 8], [-18, -4], [-9, -4],
];

const ENEMY_POINTS: ReadonlyArray<readonly [number, number]> = [
  [-14, 0], [-8, -7], [8, -7], [14, 0], [8, 7], [-8, 7],
];

const BOSS_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0, -26], [16, -22], [40, -8], [40, 10], [20, 10], [12, 22], [-12, 22], [-20, 10], [-40, 10], [-40, -8], [-16, -22],
];

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

interface Star {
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

function mulberrySeeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SpaceShooterScene extends Phaser.Scene {
  readonly session: SpaceSession;

  private readonly shell: GameShell;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private stars: Star[] = [];
  private poofs: Poof[] = [];
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private started = false;

  private readonly keys = new Set<string>();
  private pointerX: number | null = null;
  private pointerFire = false;

  private lastEnemies = new Map<number, { x: number; y: number }>();
  private lastBoss: { x: number; y: number } | null = null;
  private prevAlive: boolean[] = [];

  constructor(shell: GameShell) {
    super("space-shooter");
    this.shell = shell;
    this.session = new SpaceSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.bgTop);
    this.bgG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    const textStyle = {
      fontFamily: "system-ui, sans-serif",
      fontStyle: "bold",
      color: "#e0e7ff",
    } as const;
    this.bannerText = this.add.text(0, 0, "", { ...textStyle, fontSize: "32px" }).setOrigin(0.5).setAlpha(0);
    this.bannerSub = this.add.text(0, 0, "", { ...textStyle, fontSize: "13px", color: "#a5b4fc" }).setOrigin(0.5).setAlpha(0);
    this.hintText = this.add.text(0, 0, "", { ...textStyle, fontSize: "10px", color: "#94a3b8" }).setOrigin(0, 1);

    const rng = mulberrySeeded(0x5eed);
    this.stars = Array.from({ length: 110 }, () => ({
      x: rng() * ARENA_W,
      y: rng() * ARENA_H,
      r: 0.5 + rng() * 1.4,
      a: 0.06 + rng() * 0.28,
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
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (this.started && !frozen) this.session.advance(dt, this.buildInputs());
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
      this.pointerFire = false;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.session.restart();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.session.next();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
    if (!this.session.load(index)) return;
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  hint(): void {
    if (this.shell.isPaused()) return;
    this.session.toggleHint();
    this.updateHud();
  }

  toggleCheat(key: keyof CheatFlags): void {
    this.session.toggleCheat(key);
  }

  cheatHeal(): void {
    this.session.cheatHeal();
  }

  cheatSkip(): void {
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.cheatSkip();
  }

  get cheats(): CheatFlags {
    return this.session.state.cheats;
  }

  get levelIndex(): number {
    return this.session.levelIndex;
  }

  get unlocked(): number {
    return this.session.unlocked;
  }

  get best(): number {
    return this.session.bestScore;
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
    this.pointerFire = true;
    this.pointerX = this.toArenaX(pointer.x);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    this.pointerX = this.toArenaX(pointer.x);
  }

  private handlePointerUp(): void {
    this.pointerFire = false;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    this.keys.add(code);
    if (event.repeat) return;
    switch (code) {
      case "Space":
        event.preventDefault();
        if (!this.started) this.startMode("solo");
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyI":
        event.preventDefault();
        this.hint();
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
    this.keys.delete(event.code);
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (!this.started && this.shell.isControlDown(0, "fire")) this.startMode("solo");
  }

  private buildInputs(): InputState[] {
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.shell.isControlDown(0, "left");
    const right = this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.shell.isControlDown(0, "right");
    const fire = this.keys.has("Space") || this.pointerFire || this.shell.isControlDown(0, "fire");
    const tx = !left && !right ? this.pointerX : null;
    return [{ left, right, fire, tx }, NO_INPUT];
  }

  private toArenaX(px: number): number {
    const { s, ox } = this.projection;
    return clamp((px - ox) / s, 0, ARENA_W);
  }

  /* -------------------------------- panels -------------------------------- */

  private openStartDialog(): void {
    this.started = false;
    this.shell.showDialog("start", {
      title: "Space Shooter",
      body: h(
        "div",
        {},
        h("p", { text: "Clear enemy sectors or destroy the flagship. One sector per level, endless after 100." }),
        h(
          "ul",
          {},
          h("li", { text: "Move: A/D or arrows, drag on the arena, or the touch pad." }),
          h("li", { text: "Fire: Space, hold click, or the FIRE pad." }),
          h("li", { text: "H help - C cheats - I hint - R restart - P pause." }),
        ),
      ),
      actions: [
        { label: "Solo campaign", variant: "primary", onClick: () => this.startMode("solo") },
        { label: "VS Bot", onClick: () => this.startMode("duel") },
      ],
    });
  }

  private startMode(mode: MatchMode): void {
    this.started = true;
    this.shell.hideDialog("start");
    this.shell.hideDialog("result");
    this.session.start(mode);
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
      title: "How to play - Space Shooter",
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

  private showCheatsDialog(): void {
    const cheats = this.session.state.cheats;
    const button = (label: string, run: () => void): HTMLElement => {
      const node = h("button", { class: "shell-button", type: "button" }, label);
      node.addEventListener("click", run);
      return node;
    };
    const toggle = (key: keyof CheatFlags, label: string): HTMLElement =>
      button(`${label}: ${cheats[key] ? "ON" : "OFF"}`, () => {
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
          text: "Local only. Using cheats marks the run: no campaign unlock or best score for this sector.",
        }),
        h(
          "div",
          { class: "shell-cheats" },
          toggle("god", "God mode"),
          toggle("rapid", "Rapid fire"),
          toggle("triple", "Triple shot"),
          toggle("slow", "Slow motion"),
          button("Full heal", () => this.session.cheatHeal()),
          button("Skip sector", () => this.cheatSkip()),
          button("Hint", () => {
            this.shell.hideDialog("cheats");
            this.hint();
          }),
        ),
        h(
          "div",
          { class: "shell-cheats" },
          button("Previous level", () => {
            this.shell.hideDialog("cheats");
            this.loadLevel(this.session.levelIndex - 1);
          }),
          button("Next level", () => {
            this.shell.hideDialog("cheats");
            this.loadLevel(this.session.levelIndex + 1);
          }),
          button("Pick level...", () => {
            this.shell.hideDialog("cheats");
            this.showLevelsDialog();
          }),
        ),
      ),
    });
  }

  private showLevelsDialog(): void {
    const input = h("input", {
      type: "number",
      min: 1,
      max: 9999,
      value: String(this.session.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Campaign sectors",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} handcrafted sectors, then a deterministic endless generator from 101+. Unlocked: ${this.session.unlocked}. Best score: ${this.session.bestScore}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex + 1) }, "Next"),
          input,
          h("button", { class: "shell-button", type: "button", onclick: () => load(Number(input.value)) }, "Load level"),
        ),
      ),
    });
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Goal", [
        "Wave sectors: clear every drone. Flagship sectors: destroy the flagship.",
        "One sector per level. Level 100 is Flagship Omega; 101+ is endless.",
        "A cleared sector unlocks the next one. Progress saves in gamespace.v2.space-shooter.",
      ]),
      section("Controls - desktop", [
        "A/D or arrow keys move, Space fires, hold the mouse button to fire at the pointer.",
        "H help, C cheats, I hint, R restart, P or Esc pause.",
      ]),
      section("Controls - touch", [
        "Drag on the arena to steer and hold to fire.",
        "Pad: left/right + FIRE; the hint button toggles tactical tips.",
      ]),
      section("Rules", [
        "Drones have 1 HP and drift in a sine wave. A collision costs 25 HP, a leaked drone 10 HP.",
        "The flagship strafes and drops aimed bombs (18 HP). Its hull takes 30+ hits.",
        "You get 1.6 s of invulnerability after a collision. Scoring: drone 15, flagship hit 5, kill 300.",
        "VS Bot: two ships, a coin flip gives the first strike, and a destroyed ship loses.",
        "Every sector passes the legacy fairness guard: spawn rate, on-screen count, fall speed and drift.",
      ]),
    );
  }

  private showResult(result: SpaceResult): void {
    this.updateHud();
    const title =
      result.mode === "solo"
        ? result.win
          ? "Sector clear!"
          : "Ship destroyed"
        : result.draw
          ? "Draw"
          : result.win
            ? "You win!"
            : "Bot wins";
    const lines: string[] = [
      `Level ${result.level}${result.endless ? " (endless)" : `/${CAMPAIGN_LEVELS}`} - ${result.name}`,
      result.reason,
      `Score ${result.score} - best ${result.best}`,
    ];
    if (result.newBest) lines.push("New best score!");
    if (result.cheated) lines.push("Cheats were on: this run did not unlock anything.");
    if (result.campaignComplete) lines.push("Campaign complete! Endless sectors are next.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.win) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else if (result.draw) {
      actions.push({ label: "Rematch", variant: "primary", onClick: () => this.restartLevel() });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Change mode", onClick: () => this.openStartDialog() });

    this.shell.showDialog("result", {
      title,
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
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
    for (const star of this.stars) {
      const twinkle = 0.75 + 0.25 * Math.sin(this.clockMs * 0.0015 + star.x);
      g.fillStyle(COL.white, star.a * twinkle);
      g.fillCircle(this.px(star.x), this.py(star.y), star.r * Math.max(0.6, s));
    }

    g.lineStyle(1, COL.border, 1);
    g.strokeRect(this.projection.ox, this.projection.oy, ARENA_W * s, ARENA_H * s);
    g.lineStyle(1, 0x312e81, 0.6);
    g.lineBetween(this.px(0), this.py(SHIP_Y + 22), this.px(ARENA_W), this.py(SHIP_Y + 22));
  }

  private drawEntities(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const st = this.session.state;
    const s = this.projection.s;
    const blink = Math.floor(this.clockMs * 0.012) % 2 === 0;

    /* drones */
    const seen = new Map<number, { x: number; y: number }>();
    for (const enemy of st.enemies) {
      seen.set(enemy.id, { x: enemy.x, y: enemy.y });
      const ex = this.px(enemy.x);
      const ey = this.py(enemy.y);
      this.path(g, ENEMY_POINTS, ex, ey, s);
      g.fillStyle(COL.enemy, 1);
      g.fillPath();
      g.lineStyle(1, COL.enemyStroke, 0.35);
      g.strokePath();
      g.fillStyle(0x0b1020, 1);
      g.fillCircle(ex - 4 * s, ey, Math.max(1, 1.8 * s));
      g.fillCircle(ex + 4 * s, ey, Math.max(1, 1.8 * s));
    }
    for (const [id, pos] of this.lastEnemies) {
      if (!seen.has(id)) this.poof(pos.x, pos.y, 0xfda4af, 4);
    }
    this.lastEnemies = seen;

    /* flagship */
    if (st.boss) {
      const boss = st.boss;
      const bx = this.px(boss.x);
      const by = this.py(boss.y);
      this.path(g, BOSS_POINTS, bx, by, s);
      g.fillStyle(COL.boss, 1);
      g.fillPath();
      g.lineStyle(2 * s, COL.bossStroke, 0.9);
      g.strokePath();
      g.fillStyle(0x0b1020, 1);
      g.fillCircle(bx - 12 * s, by - 4 * s, Math.max(1.2, 4 * s));
      g.fillCircle(bx + 12 * s, by - 4 * s, Math.max(1.2, 4 * s));

      /* hull bar above the flagship */
      const barW = 160 * s;
      const barX = this.px(ARENA_W / 2) - barW / 2;
      const barY = this.py(44);
      g.fillStyle(COL.hpBack, 0.12);
      g.fillRoundedRect(barX, barY, barW, 10 * s, 5 * s);
      const frac = clamp(boss.hp / Math.max(1, boss.hpMax), 0, 1);
      g.fillStyle(COL.hp, 1);
      g.fillRoundedRect(barX + 2 * s, barY + 2 * s, Math.max(0, (barW - 4 * s) * frac), 6 * s, 3 * s);
      this.lastBoss = { x: boss.x, y: boss.y };
    } else if (this.lastBoss) {
      this.poof(this.lastBoss.x, this.lastBoss.y, 0xc4b5fd, 8);
      this.poof(this.lastBoss.x, this.lastBoss.y, 0xfef08a, 5);
      this.lastBoss = null;
    }

    /* player bullets */
    for (const bullet of st.bullets) {
      g.fillStyle(COL.bullet, 1);
      g.fillRoundedRect(this.px(bullet.x) - 1.6 * s, this.py(bullet.y), Math.max(1.5, 3.2 * s), Math.max(4, 11 * s), 1.6 * s);
    }

    /* boss bombs */
    for (const bomb of st.bombs) {
      g.fillStyle(COL.bomb, 1);
      g.fillCircle(this.px(bomb.x), this.py(bomb.y), Math.max(2, 5 * s));
      g.lineStyle(1.5 * s, COL.bombStroke, 1);
      g.strokeCircle(this.px(bomb.x), this.py(bomb.y), Math.max(2, 5 * s));
    }

    /* ships */
    const alive = st.players.map((player) => player.alive);
    st.players.forEach((player, index) => {
      if (this.prevAlive[index] && !player.alive) this.poof(player.x, SHIP_Y, COL.danger, 7);
      this.prevAlive[index] = player.alive;
      const x = this.px(player.x);
      const y = this.py(SHIP_Y);
      const alpha = !player.alive ? 0.12 : player.invuln > 0 && blink ? 0.3 : 1;
      this.path(g, SHIP_POINTS, x, y, s);
      g.fillStyle(COL.player[index] ?? COL.player[0], alpha);
      g.fillPath();
      g.lineStyle(1.5 * s, COL.playerStroke[index] ?? COL.playerStroke[0], alpha);
      g.strokePath();
      g.fillStyle(0x0b1020, 0.55 * alpha);
      g.fillCircle(x, y - 3 * s, Math.max(1, 3.2 * s));
      if (player.invuln > 0 && blink) {
        g.lineStyle(1.5 * s, COL.white, 0.35);
        g.strokeCircle(x, y, 22 * s);
      }
    });
    this.prevAlive = alive;
  }

  private drawPoofs(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    for (const poof of this.poofs) {
      const k = poof.t / poof.max;
      g.lineStyle(2.5 * s, poof.col, Math.max(0, 1 - k));
      g.strokeCircle(this.px(poof.x), this.py(poof.y), (poof.r0 + 15 * k) * s);
    }
  }

  private drawTexts(): void {
    const st = this.session.state;
    const banner = this.bannerText;
    const sub = this.bannerSub;
    const hint = this.hintText;
    if (!banner || !sub || !hint) return;

    const { width } = this.scale;
    const s = this.projection.s;
    let bannerText = "";
    let subText = "";
    if (!this.started) {
      bannerText = "SPACE SHOOTER";
      subText = "Tap or press FIRE to start - move with A/D";
    } else if (st.phase === "intro") {
      bannerText = this.session.endless ? `ENDLESS ${this.session.levelIndex}` : `SECTOR ${this.session.levelIndex}`;
      subText =
        st.mode === "duel" && st.firstMover >= 0 && st.firstT > 0
          ? `${st.players[st.firstMover]?.name ?? "P1"} moves first`
          : st.levelType === "boss"
            ? "Flagship - destroy it"
            : "Clear all drones";
    } else if (st.phase === "over") {
      bannerText = st.winner === 0 ? "SECTOR CLEAR" : st.winner === -1 ? "DRAW" : "SHIP DOWN";
      subText = st.reason;
    }
    banner.setText(bannerText).setAlpha(bannerText ? 1 : 0).setFontSize(32 * Math.max(0.7, Math.min(1.4, s)));
    banner.setPosition(width / 2, this.py(ARENA_H * 0.42));
    sub.setText(subText).setAlpha(subText ? 1 : 0).setFontSize(13 * Math.max(0.7, Math.min(1.4, s)));
    sub.setPosition(width / 2, this.py(ARENA_H * 0.42) + 30 * Math.max(0.7, Math.min(1.4, s)));

    const hintLineText = this.started && this.session.hintOn ? this.session.hint : "";
    hint
      .setText(hintLineText)
      .setAlpha(hintLineText ? 0.9 : 0)
      .setFontSize(10 * Math.max(0.85, Math.min(1.4, s)))
      .setPosition(this.px(8), this.py(ARENA_H - 8));
    hint.setVisible(hintLineText.length > 0);
  }

  /* --------------------------------- helpers -------------------------------- */

  private path(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<readonly [number, number]>,
    cx: number,
    cy: number,
    scale: number,
  ): void {
    g.beginPath();
    points.forEach(([x, y], index) => {
      const px = cx + x * scale;
      const py = cy + y * scale;
      if (index === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    });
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
    this.lastEnemies = new Map();
    this.lastBoss = null;
    this.prevAlive = [];
    this.pointerFire = false;
    this.keys.clear();
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const st = this.session.state;
    const me = st.players[0];
    const other = st.players[1];
    this.shell.setChip("level", this.session.endless ? `E${this.session.levelIndex}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("score", other ? `${me?.score ?? 0} : ${other.score}` : String(me?.score ?? 0));
    this.shell.setChip("hp", me ? (me.alive ? String(Math.round(me.hp)) : "DOWN") : "-");
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    if (!this.started) return "Ready";
    const st = this.session.state;
    if (st.phase === "intro") return `Sector ${this.session.levelIndex}`;
    if (st.phase === "over") {
      if (st.mode === "solo") return st.winner === 0 ? "Sector clear" : "Game over";
      return st.winner === -1 ? "Draw" : st.winner === 0 ? "You win" : "Bot wins";
    }
    return st.mode === "duel" ? "Duel" : "Playing";
  }
}
