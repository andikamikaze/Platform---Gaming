/*
 * Phaser view for Space Invaders. Rules and the simulation live in
 * logic.ts/session.ts; this file draws the arena, invaders, ships, bullets,
 * bombs and effects, and turns keyboard, pointer and touch-pad input into
 * player input.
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
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  stampSprite,
} from "../../engine/pixel";
import type { GameMenuData } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARENA_H,
  ARENA_W,
  type CheatFlags,
  ENEMY_MAP,
  type InputState,
  type InvaderMode,
  NO_INPUT,
  SHIP_Y,
  cellX,
  cellY,
  clamp,
  mulberry32,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { SHIELD_H, SHIELD_HP, SHIELD_W, toInvaderInput } from "./online";
import { InvaderSession, type InvaderResult } from "./session";

const HUD_INTERVAL_MS = 120;

const C = cartridge("space-invaders");

const COL = {
  bgTop: C.fieldDeep,
  bgBottom: VGA.black,
  border: MIX.inkMuted,
  player: [C.accent, C.reward] as const,
  enemy: VGA.white,
  bullet: [VGA.cyan, VGA.yellow] as const,
  bomb: C.danger,
  shield: VGA.cyan,
  white: VGA.white,
  danger: C.danger,
  amber: C.reward,
} as const;

const SHIP_POINTS: ReadonlyArray<readonly [number, number]> = [
  [18, 1],
  [26, 11],
  [35, 11],
  [35, 21],
  [1, 21],
  [1, 11],
  [10, 11],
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

export class SpaceInvadersScene extends Phaser.Scene {
  readonly session: InvaderSession;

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

  private lastLives: [number, number] = [-1, -1];
  private lastCells: number[] = [];
  private lastFormation = -1;

  constructor(shell: GameShell, private readonly openMenu?: () => void) {
    super("space-invaders");
    this.shell = shell;
    this.session = new InvaderSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.bgTop);
    this.bgG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(VGA.white), { family: "display", bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.bannerSub = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.cyan), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.hintText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(0, 1);

    const rng = mulberry32(0x5eed);
    this.stars = Array.from({ length: 90 }, () => ({
      x: rng() * ARENA_W,
      y: rng() * ARENA_H,
      r: 0.5 + rng() * 1.3,
      a: 0.06 + rng() * 0.26,
    }));

    this.padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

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
    if (this.shell.isMainMenuOpen()) return;
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (this.started && !frozen) {
      if (this.session.online) {
        this.session.online.sendLocalInput(toInvaderInput(this.buildInput()));
        this.session.online.update();
      } else {
        this.session.advance(dt, this.buildInput());
      }
    }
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

  /** Host pressed Start in the room lobby. */
  startRoom(): void {
    this.shell.hideDialog("start");
    this.shell.hideDialog("result");
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  restartLevel(): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.session.restart();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  nextLevel(): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.session.next();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  loadLevel(index: number): void {
    if (this.session.online) return;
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
    if (this.session.online) return;
    this.session.toggleCheat(key);
  }

  cheatSkip(): void {
    if (this.session.online) return;
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.cheatSkip();
    this.resetView();
    this.updateHud();
  }

  get cheats(): CheatFlags {
    return this.session.cheats;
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
    if (this.shell.isMainMenuOpen()) return;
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
    if (this.shell.isMainMenuOpen()) return;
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
    if (this.shell.isMainMenuOpen()) return;
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (!this.started && this.shell.isControlDown(0, "fire")) this.startMode("solo");
  }

  private buildInput(): InputState {
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.shell.isControlDown(0, "left");
    const right = this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.shell.isControlDown(0, "right");
    const fire = this.keys.has("Space") || this.pointerFire || this.shell.isControlDown(0, "fire");
    if (!left && !right && fire) return { ...NO_INPUT, fire, tx: this.pointerX };
    return { left, right, fire, tx: !left && !right ? this.pointerX : null };
  }

  private toArenaX(px: number): number {
    const { s, ox } = this.projection;
    return clamp((px - ox) / s, 0, ARENA_W);
  }

  /* -------------------------------- panels -------------------------------- */

  menuData(): GameMenuData {
    return {
      eyebrow: "Arcade",
      title: "Space Invaders",
      tagline: `Shoot the invader formation, dodge the bombs and don't let them land. ${CAMPAIGN_LEVELS} level handcrafted, lalu endless 101+.`,
      badges: ["Solo", "VS Bot", "2P Local"],
      stats: [
        { label: "LEVEL", value: String(this.session.unlocked) },
        { label: "BEST", value: String(this.session.bestScore) },
      ],
      actions: [
        { id: "solo", label: "Solo campaign", primary: true, onSelect: () => this.startMode("solo") },
        { id: "bot", label: "VS Bot", onSelect: () => this.startMode("bot") },
        { id: "duel", label: "2P local", onSelect: () => this.startMode("duel") },
        { id: "help", label: "How to play", keepOpen: true, onSelect: () => this.toggleHelp() },
      ],
      note: "Jangan biarkan invader mendarat. Menang membuka level berikutnya.",
    };
  }

  private startMode(mode: InvaderMode): void {
    if (this.session.online) return;
    this.started = true;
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
      title: "How to play - Space Invaders",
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
    if (this.session.online) {
      this.shell.showCheats({
        note: "Cheats are disabled in online rooms.",
        sections: [
          cheatSection("online", "Online", [
            cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
          ]),
        ],
      });
      return;
    }
    const session = this.session;
    this.shell.showCheats(() => {
      const cheats = session.cheats;
      return {
        note: "Local only. Using cheats marks the run: no campaign unlock or best score for this run.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("god", "God mode", cheats.god, () => session.toggleCheat("god")),
            cheatToggle("rapid", "Rapid fire", cheats.rapid, () => session.toggleCheat("rapid")),
            cheatToggle("slow", "Slow motion", cheats.slow, () => session.toggleCheat("slow")),
            cheatToggle("nobombs", "No bombs", cheats.nobombs, () => session.toggleCheat("nobombs")),
            cheatToggle("x2", "Score x2", cheats.x2, () => session.toggleCheat("x2")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("life", "+1 life", () => session.cheatLife()),
            cheatAction("skip", "Skip level", () => this.cheatSkip()),
            cheatAction("reset", "Reset all", () => session.cheatReset()),
            cheatAction("hint", "Hint", () => {
              this.shell.hideDialog("cheats");
              this.hint();
            }),
          ]),
          cheatSection("levels", "Levels", [
            cheatAction("prev", "Previous level", () => {
              this.shell.hideDialog("cheats");
              this.loadLevel(session.levelIndex - 1);
            }),
            cheatAction("next", "Next level", () => {
              this.shell.hideDialog("cheats");
              this.loadLevel(session.levelIndex + 1);
            }),
            cheatAction("pick", "Pick level...", () => {
              this.shell.hideDialog("cheats");
              this.showLevelsDialog();
            }),
          ]),
        ],
      };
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
      title: "Campaign levels",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} handcrafted formations, then a deterministic endless generator from 101+. Unlocked: ${this.session.unlocked}. Best score: ${this.session.bestScore}.`,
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
        "Shoot the invader formation and dodge its bombs. Solo: 100 handcrafted campaign levels, then endless 101+ - one enemy type, no boss.",
        `Clearing a formation advances the level and unlocks the next campaign level. Progress saves in gamespace.v2.space-invaders.`,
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
        "The fleet bounces off the walls and drops one row every bounce. It speeds up as invaders are shot.",
        "If the formation reaches your ship line it breaks through: you lose a life and it resets to the top.",
        "You have 3 lives and 1.8 s of invulnerability after a hit. Enemy +10, level clear +50.",
        "VS Bot / 2P local: 18-second turns, 6 turns total, same board and level. Highest score wins; a bomb hit ends the turn.",
        "Every level passes the legacy fairness guard: the formation reaches the bottom later than the time needed to clear it.",
      ]),
    );
  }

  private showResult(result: InvaderResult): void {
    this.updateHud();
    let title: string;
    if (result.mode === "solo") title = result.win ? "Run complete!" : "Game over";
    else if (result.draw) title = "Draw";
    else if (result.mode === "bot") title = result.win ? "You win!" : "Bot wins";
    else title = result.win ? "P1 wins" : "P2 wins";

    const lines: string[] = [
      `Level ${result.level}${result.endless ? " (endless)" : `/${CAMPAIGN_LEVELS}`} - ${result.name}`,
      result.reason,
    ];
    if (result.mode === "solo") lines.push(`Score ${result.score} - best ${result.best}`);
    else lines.push(`P1 ${result.score} - P2 ${result.other}`);
    if (result.newBest) lines.push("New best score!");
    if (result.cheated) lines.push("Cheats were on: this run did not unlock anything or save a best.");
    if (result.campaignComplete) lines.push("Campaign complete! Endless formations are next.");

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
    actions.push({
      label: "Change mode",
      onClick: () => {
        this.shell.hideDialog("result");
        this.openMenu?.();
      },
    });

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
    // Only landscape overlays the pad on the arena; portrait keeps a footer.
    const padReserve = this.padVisible && height < width ? Math.min(90, height * 0.18) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const s = clamp(integerScale(Math.min(availableW / ARENA_W, availableH / ARENA_H)), 0.1, 4);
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

    // Night sky in flat bands with a dithered seam, never a gradient.
    const band = Math.min(56, Math.round(height * 0.14));
    pixelRect(g, 0, 0, width, height, COL.bgBottom);
    pixelRect(g, 0, 0, width, band, COL.bgTop);
    ditherFill(g, 0, band, width, 4, COL.bgTop, COL.bgBottom, DITHER.check50, 4);

    const s = this.projection.s;
    for (const star of this.stars) {
      const twinkle = 0.75 + 0.25 * Math.sin(this.clockMs * 0.0015 + star.x);
      g.fillStyle(COL.white, star.a * twinkle);
      const size = Math.max(1, Math.round(star.r * Math.max(0.6, s)));
      g.fillRect(Math.round(this.px(star.x)), Math.round(this.py(star.y)), size, size);
    }

    bevelRect(g, this.projection.ox - 2, this.projection.oy - 2, ARENA_W * s + 4, ARENA_H * s + 4, {
      raised: true,
      light: VGA.silver,
      dark: COL.border,
      thickness: 2,
    });
    for (let x = 14; x < ARENA_W - 14; x += 14) {
      pixelRect(g, this.px(x), this.py(ARENA_H - 16), Math.max(2, Math.round(4 * s)), 2, COL.border);
    }
  }

  private drawEntities(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const st = this.session.state;
    const s = this.projection.s;
    const blink = Math.floor(this.clockMs * 0.012) % 2 === 0;

    /* Invader fleet. */
    g.fillStyle(COL.enemy, 1);
    for (let r = 0; r < st.lvl.rows; r += 1) {
      for (let c = 0; c < st.lvl.cols; c += 1) {
        if (!st.lvl.cells[r * st.lvl.cols + c]) continue;
        this.drawInvader(g, cellX(st.lvl, c, st.ox), cellY(st.lvl, r, st.oy), s);
      }
    }
    this.diffFormation(st.lvl.cells, st.lvl.n, st.ox, st.oy);

    /* Shields (online rooms only). */
    for (const shield of this.session.shields) {
      const w = Math.max(2, Math.round(SHIELD_W * s));
      const hh = Math.max(2, Math.round(SHIELD_H * s));
      const sx = Math.round(this.px(shield.x - SHIELD_W / 2));
      const sy = Math.round(this.py(shield.y));
      bevelRect(g, sx, sy, w, hh, {
        fill: COL.shield,
        light: VGA.white,
        dark: VGA.navy,
        thickness: 1,
      });
      const hp = clamp(shield.hp / SHIELD_HP, 0, 1);
      if (hp < 0.75) {
        for (let i = 0; i < Math.ceil((1 - hp) * 4); i += 1) {
          pixelRect(
            g,
            sx + 1 + ((i * 5) % Math.max(1, w - 2)),
            sy + 1 + ((i * 3) % Math.max(1, hh - 2)),
            2,
            2,
            VGA.black,
          );
        }
      }
    }

    /* Ships. */
    const duel = st.mode !== "solo";
    for (let i = 0; i < 2; i += 1) {
      if (!duel && i === 1) continue;
      const slot = st.slots[i === 1 ? 1 : 0];
      let alpha = 1;
      if (duel && i !== st.active) alpha = 0.22;
      else if (slot.invuln > 0 && st.phase === "play") alpha = blink ? 0.25 : 1;
      if (slot.out) alpha = 0.1;
      this.drawShip(g, slot.x, COL.player[i === 1 ? 1 : 0], alpha);
      if (this.lastLives[i === 1 ? 1 : 0] > slot.lives) this.poof(slot.x, SHIP_Y, COL.danger, 5);
      this.lastLives[i === 1 ? 1 : 0] = slot.lives;
    }

    /* Bullets. */
    for (const bullet of st.bullets) {
      const bw = Math.max(2, Math.round(3 * s));
      const bh = Math.max(4, Math.round(10 * s));
      pixelRect(
        g,
        Math.round(this.px(bullet.x) - bw / 2),
        Math.round(this.py(bullet.y)),
        bw,
        bh,
        COL.bullet[bullet.owner === 1 ? 1 : 0],
      );
    }

    /* Bombs. */
    for (const bomb of st.bombs) {
      const bw = Math.max(2, Math.round(4 * s));
      const bh = Math.max(5, Math.round(10 * s));
      pixelRect(g, Math.round(this.px(bomb.x) - bw / 2), Math.round(this.py(bomb.y)), bw, bh, COL.bomb);
    }
  }

  private drawInvader(g: Phaser.GameObjects.Graphics, cx: number, cy: number, scale: number): void {
    const cell = Math.max(1, Math.round(2 * scale));
    stampSprite(g, ENEMY_MAP, { "1": COL.enemy }, this.px(cx), this.py(cy), cell);
  }

  private drawShip(g: Phaser.GameObjects.Graphics, arenaX: number, color: number, alpha: number): void {
    const points = SHIP_POINTS.map(
      ([x, y]) => [this.px(arenaX - 18 + x), this.py(SHIP_Y + y)] as const,
    );
    fillPolygon(g, points, color, alpha);
  }

  /** Spawns a poof for every invader cell that disappeared since the last frame. */
  private diffFormation(cells: number[], formation: number, ox: number, oy: number): void {
    if (this.lastFormation !== formation || this.lastCells.length !== cells.length) {
      this.lastFormation = formation;
      this.lastCells = cells.slice();
      return;
    }
    const lvl = this.session.state.lvl;
    for (let i = 0; i < cells.length; i += 1) {
      if (this.lastCells[i] && !cells[i]) {
        const r = Math.floor(i / lvl.cols);
        const c = i % lvl.cols;
        this.poof(cellX(lvl, c, ox), cellY(lvl, r, oy), COL.amber, 4);
      }
    }
    this.lastCells = cells.slice();
  }

  private drawPoofs(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    for (const poof of this.poofs) {
      const k = poof.t / poof.max;
      const radius = Math.max(1, Math.round((poof.r0 + 15 * k) * s));
      const color = k < 0.33 ? poof.col : k < 0.66 ? MIX.deepOlive : MIX.inkMuted;
      pixelEllipseOutline(g, this.px(poof.x), this.py(poof.y), radius, radius, color, 2);
    }
  }

  private drawTexts(): void {
    const st = this.session.state;
    const banner = this.bannerText;
    const sub = this.bannerSub;
    const hint = this.hintText;
    if (!banner || !sub || !hint) return;

    const { width } = this.scale;
    const visible = st.msgT > 0 && st.msg.length > 0;
    banner
      .setText(visible ? st.msg : "")
      .setAlpha(visible ? clamp(st.msgT / 0.35, 0, 1) : 0);
    banner.setPosition(width / 2, this.py(ARENA_H * 0.42));
    sub
      .setText(visible ? st.msg2 : "")
      .setAlpha(visible ? clamp(st.msgT / 0.35, 0, 1) : 0);
    sub.setPosition(width / 2, this.py(ARENA_H * 0.42) + 28);

    const hintLineText = this.started && this.session.hintOn ? this.session.hint : "";
    hint
      .setText(hintLineText)
      .setAlpha(hintLineText ? 0.9 : 0)
      .setPosition(this.px(8), this.py(ARENA_H - 8));
    hint.setVisible(hintLineText.length > 0);
  }

  /* --------------------------------- helpers -------------------------------- */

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
    this.lastCells = [];
    this.lastFormation = -1;
    this.lastLives = [-1, -1];
    this.pointerFire = false;
    this.pointerX = null;
    this.keys.clear();
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const st = this.session.state;
    const duel = st.mode !== "solo";
    const livesSlot = duel ? st.slots[st.active === 1 ? 1 : 0] : st.slots[0];
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("score", duel ? `${st.slots[0].score} : ${st.slots[1].score}` : String(st.slots[0].score));
    this.shell.setChip("lives", livesText(livesSlot.lives));
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    if (!this.started) return "Ready";
    const st = this.session.state;
    if (st.phase === "over") {
      if (st.mode === "solo") return st.winner === 0 ? "Complete" : "Game over";
      if (st.winner === 2) return "Draw";
      return `${st.slots[st.winner === 1 ? 1 : 0].name} wins`;
    }
    if (this.session.online) {
      const mine = st.active === this.session.online.seat;
      return `${mine ? "Your turn" : "Rival turn"} \u00b7 ${Math.max(0, Math.ceil(st.turnT))}s`;
    }
    if (st.mode === "solo") return `Level ${this.session.levelIndex}`;
    const who = st.mode === "bot" ? (st.active === 0 ? "Your turn" : "Bot turn") : `P${st.active + 1} turn`;
    return `${who} \u00b7 ${Math.max(0, Math.ceil(st.turnT))}s`;
  }
}

function livesText(lives: number): string {
  const n = Math.max(0, Math.floor(lives));
  return n > 0 ? "\u2665".repeat(n) : "\u2014";
}
