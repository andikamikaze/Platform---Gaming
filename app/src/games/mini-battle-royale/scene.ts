/*
 * Phaser view for Mini Battle Royale. All rules, bots, zone, loot and match
 * flow live in logic.ts/session.ts; this file paints the city map, entities,
 * effects and HUD, and turns keyboard, pointer and touch-pad input into
 * player actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BARRIERS,
  BUSHES,
  CARS,
  EMOTES,
  FOUNTAIN,
  HEROES,
  POIS,
  PR,
  RECTS,
  TAU,
  TREES,
  WEAPONS,
  WORLD,
  type HeroId,
  type FxEvent,
  type Loot,
  type MatchState,
  type Player,
  clamp,
  dist,
  fmtTime,
  lerp,
  mulberry32,
} from "./logic";
import { levelLabel } from "./levels";
import { type MbrResult, MiniBattleRoyaleSession, heroStats } from "./session";

const MAP_KEY = "mini-battle-royale-map";
const LOOT_POOL = 160;
const FLOAT_POOL = 24;

const HERO_EMOJI_FONT = "'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  c: string;
  r: number;
}

interface FloatText {
  x: number;
  y: number;
  t: number;
  life: number;
  c: string;
  text: string;
}

export interface MbrSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function hexColor(css: string): number {
  return Number.parseInt(css.replace("#", ""), 16) || 0xffffff;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* Ported from the legacy paintMap(): the 5-POI neon city. */
function paintMap(ctx: CanvasRenderingContext2D): void {
  const rnd = mulberry32(1234);
  ctx.fillStyle = "#20263a";
  ctx.fillRect(0, 0, WORLD, WORLD);
  ctx.fillStyle = "#2a3149";
  const blocks: readonly (readonly [number, number, number, number])[] = [
    [0, 0, 270, 270], [360, 0, 480, 270], [930, 0, 270, 270],
    [0, 360, 270, 480], [360, 360, 480, 480], [930, 360, 270, 480],
    [0, 930, 270, 270], [360, 930, 480, 270], [930, 930, 270, 270],
  ];
  for (const [x, y, w, h] of blocks) ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#3a4258";
  ctx.fillRect(270, 0, 90, WORLD);
  ctx.fillRect(840, 0, 90, WORLD);
  ctx.fillRect(0, 270, WORLD, 90);
  ctx.fillRect(0, 840, WORLD, 90);
  ctx.strokeStyle = "rgba(226,232,240,.3)";
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 16]);
  for (const x of [315, 885]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD);
    ctx.stroke();
  }
  for (const y of [315, 885]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Parking lot.
  ctx.fillStyle = "#33405e";
  ctx.fillRect(945, 60, 240, 220);
  ctx.strokeStyle = "rgba(255,255,255,.28)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i += 1) {
    ctx.strokeRect(952 + i * 62, 82, 50, 76);
    ctx.strokeRect(952 + i * 62, 182, 50, 76);
  }

  // Garden.
  ctx.fillStyle = "#2c6e49";
  roundRectPath(ctx, 40, 940, 240, 240, 18);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.05)";
  for (let i = 0; i < 40; i += 1) ctx.fillRect(50 + rnd() * 220, 950 + rnd() * 220, 3, 3);

  // Central plaza.
  ctx.fillStyle = "#414d6b";
  roundRectPath(ctx, 380, 380, 440, 440, 22);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.06)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i += 1) {
    ctx.beginPath();
    ctx.moveTo(380 + i * 55, 380);
    ctx.lineTo(380 + i * 55, 820);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(380, 380 + i * 55);
    ctx.lineTo(820, 380 + i * 55);
    ctx.stroke();
  }

  // Rooftop district.
  ctx.fillStyle = "#4b5878";
  roundRectPath(ctx, 946, 946, 228, 228, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(34,211,238,.5)";
  ctx.lineWidth = 3;
  roundRectPath(ctx, 946, 946, 228, 228, 14);
  ctx.stroke();

  for (const b of RECTS) {
    ctx.fillStyle = "rgba(0,0,0,.3)";
    roundRectPath(ctx, b.x + 6, b.y + 8, b.w, b.h, 8);
    ctx.fill();
    ctx.fillStyle = b.c;
    roundRectPath(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.strokeStyle = b.neon ? "#22d3ee" : "rgba(0,0,0,.4)";
    ctx.lineWidth = b.neon ? 3 : 2;
    roundRectPath(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.12)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(b.x + 8, b.y + (b.h / 4) * i);
      ctx.lineTo(b.x + b.w - 8, b.y + (b.h / 4) * i);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.fillRect(b.x + b.w - 34, b.y + 10, 22, 22);
    if (b.neon) {
      ctx.strokeStyle = "rgba(34,211,238,.35)";
      for (let i = 1; i < 5; i += 1) {
        ctx.beginPath();
        ctx.moveTo(b.x + (b.w / 5) * i, b.y + 4);
        ctx.lineTo(b.x + (b.w / 5) * i, b.y + b.h - 4);
        ctx.stroke();
      }
    }
  }

  for (const b of CARS) {
    ctx.fillStyle = "rgba(0,0,0,.3)";
    roundRectPath(ctx, b.x + 3, b.y + 4, b.w, b.h, 8);
    ctx.fill();
    ctx.fillStyle = b.c;
    roundRectPath(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.fillStyle = "rgba(15,23,42,.75)";
    if (b.w > b.h) ctx.fillRect(b.x + b.w * 0.55, b.y + 4, b.w * 0.22, b.h - 8);
    else ctx.fillRect(b.x + 4, b.y + b.h * 0.55, b.w - 8, b.h * 0.22);
  }

  for (const b of BARRIERS) {
    ctx.fillStyle = b.c;
    roundRectPath(ctx, b.x, b.y, b.w, b.h, 4);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,.35)";
    for (let i = 0; i < Math.max(b.w, b.h); i += 16) {
      if (b.w > b.h) ctx.fillRect(b.x + i, b.y, 8, b.h);
      else ctx.fillRect(b.x, b.y + i, b.w, 8);
    }
  }

  ctx.fillStyle = "#1d4ed8";
  ctx.beginPath();
  ctx.arc(FOUNTAIN.x, FOUNTAIN.y, FOUNTAIN.r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#60a5fa";
  ctx.beginPath();
  ctx.arc(FOUNTAIN.x, FOUNTAIN.y, FOUNTAIN.r - 10, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#bfdbfe";
  ctx.beginPath();
  ctx.arc(FOUNTAIN.x, FOUNTAIN.y, 8, 0, TAU);
  ctx.fill();

  for (const b of BUSHES) {
    ctx.fillStyle = "rgba(74,222,128,.55)";
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(34,120,60,.6)";
    ctx.beginPath();
    ctx.arc(b.x - 6, b.y + 4, b.r * 0.6, 0, TAU);
    ctx.fill();
  }

  for (const t of TREES) {
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.beginPath();
    ctx.arc(t.x + 5, t.y + 6, 26, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#1f7a3d";
    ctx.beginPath();
    ctx.arc(t.x, t.y, 27, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#2f9e52";
    ctx.beginPath();
    ctx.arc(t.x - 5, t.y - 5, 19, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#7c4a21";
    ctx.beginPath();
    ctx.arc(t.x, t.y, 6, 0, TAU);
    ctx.fill();
  }

  ctx.fillStyle = "rgba(255,255,255,.4)";
  ctx.font = "900 17px system-ui,sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const poi of POIS) ctx.fillText(poi.name, poi.x, poi.y);

  ctx.strokeStyle = "rgba(34,211,238,.25)";
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, WORLD - 6, WORLD - 6);
}

function lootGlyph(item: Pick<Loot, "type" | "wpn">): string {
  if (item.type === "coin") return "🪙";
  if (item.type === "hp") return "🧪";
  if (item.type === "en") return "🔋";
  if (item.type === "key") return "🗝️";
  if (item.type === "crate") return "📦";
  if (item.type === "orb") return "🔮";
  if (item.type === "wpn" && item.wpn) return WEAPONS[item.wpn].kind === "melee" ? "🗡️" : "🔫";
  return "❔";
}

export class MiniBattleRoyaleScene extends Phaser.Scene {
  readonly session: MiniBattleRoyaleSession;

  private readonly shell: GameShell;
  private readonly hooks: MbrSceneHooks;

  private miniImage: Phaser.GameObjects.Image | null = null;
  private miniG: Phaser.GameObjects.Graphics | null = null;
  private zoneG: Phaser.GameObjects.Graphics | null = null;
  private effectG: Phaser.GameObjects.Graphics | null = null;
  private playerG: Phaser.GameObjects.Graphics | null = null;
  private bulletG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private readonly nameTexts: Phaser.GameObjects.Text[] = [];
  private readonly emojiTexts: Phaser.GameObjects.Text[] = [];
  private readonly lootTexts: Phaser.GameObjects.Text[] = [];
  private readonly floatTexts: Phaser.GameObjects.Text[] = [];
  private readonly bannerTexts: Phaser.GameObjects.Text[] = [];
  private readonly feedTexts: Phaser.GameObjects.Text[] = [];
  private countText: Phaser.GameObjects.Text | null = null;
  private zoneHint: Phaser.GameObjects.Text | null = null;

  private readonly keys = new Set<string>();
  private pointerFire = false;
  private pointerAim: number | null = null;

  private camX = 600;
  private camY = 600;
  private spectateTarget = -1;
  private hudClock = 0;
  private fxRnd: () => number = mulberry32(1234);
  private readonly particles: Particle[] = [];
  private readonly floats: FloatText[] = [];

  constructor(shell: GameShell, hooks: MbrSceneHooks) {
    super("mini-battle-royale");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MiniBattleRoyaleSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0b1020);
    this.cameras.main.setBounds(0, 0, WORLD, WORLD);
    this.ensureMapTexture();
    this.add.image(0, 0, MAP_KEY).setOrigin(0).setDepth(0);

    this.effectG = this.add.graphics().setDepth(1);
    for (let i = 0; i < LOOT_POOL; i += 1) {
      this.lootTexts.push(
        this.add
          .text(0, 0, "", { fontFamily: HERO_EMOJI_FONT, fontSize: "14px" })
          .setOrigin(0.5)
          .setDepth(2)
          .setVisible(false),
      );
    }
    this.playerG = this.add.graphics().setDepth(3);
    for (let i = 0; i < 12; i += 1) {
      this.nameTexts.push(
        this.add
          .text(0, 0, "", { fontFamily: "system-ui,sans-serif", fontStyle: "bold", fontSize: "10px", color: "#e2e8f0" })
          .setOrigin(0.5, 1)
          .setDepth(4),
      );
      this.emojiTexts.push(
        this.add
          .text(0, 0, "", { fontFamily: HERO_EMOJI_FONT, fontSize: "16px" })
          .setOrigin(0.5)
          .setDepth(4),
      );
    }
    this.bulletG = this.add.graphics().setDepth(5);
    this.fxG = this.add.graphics().setDepth(6);
    this.zoneG = this.add.graphics().setDepth(7);
    this.zoneHint = this.add
      .text(0, 0, "KE ZONA!", { fontFamily: "system-ui,sans-serif", fontStyle: "bold", fontSize: "11px", color: "#fda4af" })
      .setOrigin(0.5)
      .setDepth(8)
      .setVisible(false);
    for (let i = 0; i < 3; i += 1) {
      this.bannerTexts.push(
        this.add
          .text(0, 0, "", {
            fontFamily: "system-ui,sans-serif",
            fontStyle: "bold",
            fontSize: "12px",
            color: "#e2e8f0",
            backgroundColor: "rgba(15,23,42,0.72)",
            padding: { x: 8, y: 4 },
          })
          .setOrigin(0.5)
          .setDepth(9)
          .setVisible(false),
      );
    }
    this.countText = this.add
      .text(0, 0, "", { fontFamily: "system-ui,sans-serif", fontStyle: "bold", fontSize: "64px", color: "#f8fafc" })
      .setOrigin(0.5)
      .setDepth(10);
    for (let i = 0; i < 4; i += 1) {
      this.feedTexts.push(
        this.add
          .text(0, 0, "", { fontFamily: "monospace", fontSize: "10px", color: "#cbd5e1" })
          .setOrigin(1, 0)
          .setDepth(9),
      );
    }
    for (let i = 0; i < FLOAT_POOL; i += 1) {
      this.floatTexts.push(
        this.add
          .text(0, 0, "", { fontFamily: "system-ui,sans-serif", fontStyle: "bold", fontSize: "13px", color: "#fff" })
          .setOrigin(0.5, 1)
          .setDepth(11)
          .setAlpha(0),
      );
    }

    this.miniImage = this.add.image(0, 0, MAP_KEY).setOrigin(0).setDepth(19).setAlpha(0.85);
    this.miniG = this.add.graphics().setDepth(20);

    this.layout();
    this.bindInput();
    this.resetView();
    this.updateHud();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
    });
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    this.session.update(dt, this.readInput());
    this.consumeEvents();
    this.updateCamera(dt);
    this.render(dt);
    this.hudClock += dt;
    if (this.hudClock > 0.15) {
      this.hudClock = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public actions ---------------------------- */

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
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
  }

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheat(kind: "hp" | "coins" | "exp" | "crate"): void {
    this.session.applyCheat(kind);
  }

  selectHero(id: HeroId): boolean {
    const ok = this.session.setHero(id);
    if (ok) this.resetView();
    return ok;
  }

  cycleHero(): HeroId {
    const hero = this.session.cycleHero();
    this.resetView();
    return hero;
  }

  unlockHero(id: HeroId, pay: "coins" | "frags"): boolean {
    const ok = this.session.unlockHero(id, pay);
    if (ok) this.session.setHero(id);
    return ok;
  }

  surrender(): void {
    this.session.surrender();
  }

  openInfo(): void {
    const S = this.session.match;
    const me = S?.players[0];
    const stats = heroStats(S);
    const level = this.session.level;
    const zoneRows: HTMLElement[] = [];
    const schedule: readonly (readonly [string, string, string])[] = [
      ["1", "0:00-1:00", "100%"],
      ["2", "1:00-2:00", "70%"],
      ["3", "2:00-3:00", "45%"],
      ["4", "3:00-4:00", "25%"],
      ["5", "4:00-5:00", "10%"],
    ];
    for (const [phase, window, size] of schedule) {
      zoneRows.push(h("div", {}, h("b", { text: `Fase ${phase}` }), ` ${window} · ukuran ${size}`));
    }
    const actions: DialogAction[] = [];
    if (me?.alive && !S?.over) actions.push({ label: "Surrender", onClick: () => this.surrender() });
    actions.push({ label: "Close", variant: "primary" });

    this.shell.showDialog("info", {
      title: "Match info",
      wide: true,
      body: h(
        "div",
        {},
        h("h3", { text: "🎯 Misi Campaign" }),
        h("p", {
          text:
            `${levelLabel(this.session.levelIndex)} · ${level.name} — peringkat ≤ #${level.place}, ` +
            `eliminasi ≥ ${level.kills}, bertahan ≥ ${fmtTime(level.survive)}.`,
        }),
        h("h3", { text: "📋 Jadwal Zona" }),
        ...zoneRows,
        stats
          ? h(
              "div",
              {},
              h("h3", { text: "🦸 Statistik Kamu" }),
              h("p", {
                text:
                  `${stats.hero} (${stats.role}) · LV.${stats.level} · HP ${stats.hp} · EXP ${stats.exp}`,
              }),
              h("p", {
                text:
                  `Senjata: ${stats.weapon} · bonus damage +${stats.damageBonus}% · ` +
                  `CDR ${stats.cooldownReduction}% · potion ${stats.potions}`,
              }),
            )
          : null,
        h("h3", { text: "🕹️ Kontrol" }),
        h("p", {
          text:
            "WASD/panah gerak · Spasi serang (auto-aim) · J/K skill · L ultimate · Shift dodge · " +
            "1/2 potion · E emote · I info · P jeda · R ulangi · H bantuan · C cheat.",
        }),
      ),
      actions,
    });
  }

  /* -------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.shell.setPadsVisible(
      typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches,
    );
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.repeat) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    const code = event.code;
    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (this.shell.isDialogOpen()) {
      if ((code === "Enter" || code === "KeyR") && this.session.phase === "over") {
        const result = this.session.lastResult;
        if (result) {
          event.preventDefault();
          if (code === "Enter" && result.unlockedNext) this.nextLevel();
          else this.restartLevel();
        }
      }
      return;
    }
    switch (code) {
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        return;
      case "KeyI":
        this.openInfo();
        return;
      case "KeyE":
        this.session.emote();
        return;
      case "KeyJ":
        this.session.action("s1");
        return;
      case "KeyK":
        this.session.action("s2");
        return;
      case "KeyL":
        this.session.action("ult");
        return;
      case "ShiftLeft":
      case "ShiftRight":
        this.session.action("dodge");
        return;
      case "Digit1":
        this.session.action("ph");
        return;
      case "Digit2":
        this.session.action("pe");
        return;
      default:
        break;
    }
    this.keys.add(code);
    if (code === "Space" || code.startsWith("Arrow")) event.preventDefault();
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerFire = true;
    this.updatePointerAim(pointer);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.pointerFire) this.updatePointerAim(pointer);
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!pointer) return;
    this.pointerFire = false;
    this.pointerAim = null;
  }

  private updatePointerAim(pointer: Phaser.Input.Pointer): void {
    const me = this.session.match?.players[0];
    if (!me) return;
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.pointerAim = Math.atan2(world.y - me.y, world.x - me.x);
  }

  private pollPad(): void {
    const actions: readonly (readonly [string, "s1" | "s2" | "ult" | "dodge" | "ph" | "pe"])[] = [
      ["s1", "s1"], ["s2", "s2"], ["ult", "ult"], ["dodge", "dodge"], ["hp", "ph"], ["en", "pe"],
    ];
    for (const [control, kind] of actions) {
      if (this.shell.consumePress(0, control)) this.session.action(kind);
    }
    if (this.shell.consumePress(0, "info")) this.openInfo();
  }

  private readInput(): { moveX: number; moveY: number; fire: boolean; aim: number | null } {
    let x = 0;
    let y = 0;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.shell.isControlDown(0, "left")) x -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.shell.isControlDown(0, "right")) x += 1;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.shell.isControlDown(0, "up")) y -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.shell.isControlDown(0, "down")) y += 1;
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    const fire = this.keys.has("Space") || this.shell.isControlDown(0, "attack") || this.pointerFire;
    return { moveX: x, moveY: y, fire, aim: this.pointerFire ? this.pointerAim : null };
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) this.shell.hideDialog("help");
    this.hooks.onCheats();
  }

  /* -------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const zoom = clamp(height / 520, 0.55, 2.4);
    this.cameras.main.setZoom(zoom);
    const ui = 1 / zoom;
    for (const text of this.bannerTexts) text.setFontSize(Math.round(12 * ui));
    for (const text of this.feedTexts) text.setFontSize(Math.round(10 * ui));
    this.countText?.setFontSize(Math.round(64 * ui));
    this.zoneHint?.setFontSize(Math.round(11 * ui));
    this.cameras.main.setSize(width, height);
  }

  private ensureMapTexture(): void {
    if (this.textures.exists(MAP_KEY)) return;
    const texture = this.textures.createCanvas(MAP_KEY, WORLD, WORLD);
    if (!texture) return;
    paintMap(texture.getContext());
    texture.refresh();
  }

  private resetView(): void {
    this.floats.length = 0;
    this.particles.length = 0;
    this.spectateTarget = -1;
    this.pointerFire = false;
    this.pointerAim = null;
    const me = this.session.match?.players[0];
    if (me) {
      this.camX = me.x;
      this.camY = me.y;
    }
    for (const text of this.floatTexts) text.setAlpha(0);
    for (const text of this.bannerTexts) text.setVisible(false);
    this.hudClock = 1;
    this.updateHud();
  }

  /* -------------------------------- camera --------------------------------- */

  private cameraTarget(S: MatchState): Player | null {
    const me = S.players[0] ?? null;
    if (me && me.alive) return me;
    const current = S.players[this.spectateTarget];
    if (current && current.alive) return current;
    const next = S.players.find((p) => p.alive) ?? me;
    this.spectateTarget = next?.id ?? -1;
    return next;
  }

  private updateCamera(dt: number): void {
    const S = this.session.match;
    if (!S) return;
    const target = this.cameraTarget(S);
    if (!target) return;
    const k = Math.min(1, 8 * dt);
    this.camX = lerp(this.camX, target.x, k);
    this.camY = lerp(this.camY, target.y, k);
    this.cameras.main.centerOn(this.camX, this.camY);
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(dt: number): void {
    const S = this.session.match;
    if (!S) return;
    this.renderLoot(S);
    this.renderPlayers(S);
    this.renderBullets(S);
    this.renderEffects(S);
    this.renderZone(S);
    this.renderBanners(S);
    this.renderFeed(S);
    this.renderCountdown(S);
    this.renderParticles(dt);
    this.renderFloats(dt);
    this.renderMini(S);
  }

  private renderLoot(S: MatchState): void {
    for (let i = 0; i < this.lootTexts.length; i += 1) {
      const text = this.lootTexts[i];
      if (!text) continue;
      const item = S.loot[i];
      if (!item) {
        text.setVisible(false);
        continue;
      }
      const bob = Math.sin(S.t * 3 + item.bob) * 2.5;
      text.setVisible(true).setPosition(item.x, item.y + bob).setText(lootGlyph(item));
    }
  }

  private renderPlayers(S: MatchState): void {
    const g = this.playerG;
    if (!g) return;
    g.clear();
    let lead = -1;
    let leadScore = -1;
    for (const p of S.players) {
      if (!p.alive) continue;
      const score = p.kills * 100 + p.dmg;
      if (score > leadScore) {
        leadScore = score;
        lead = p.id;
      }
    }
    for (let i = 0; i < S.players.length; i += 1) {
      const p = S.players[i];
      const nameText = this.nameTexts[i];
      const emojiText = this.emojiTexts[i];
      if (!p) continue;
      if (!p.alive) {
        nameText?.setVisible(false);
        emojiText?.setVisible(false);
        continue;
      }
      const hero = HEROES[p.hero];
      const alpha = p.stealth ? (p.id === 0 ? 0.6 : 0.3) : 1;
      g.fillStyle(0x000000, 0.3);
      g.fillEllipse(p.x, p.y + PR * 0.8, PR * 1.8, PR * 0.9);
      if (p.spawnT > 0) {
        g.lineStyle(2, 0x7dd3fc, 0.8);
        g.strokeCircle(p.x, p.y, PR + 8);
        g.fillStyle(0x7dd3fc, 0.12);
        g.fillCircle(p.x, p.y, PR + 8);
      }
      if (p.ultT > 0) {
        g.lineStyle(3, hexColor(hero.color), 0.9);
        g.strokeCircle(p.x, p.y, PR + 5);
      }
      g.fillStyle(0x0f172a, alpha);
      g.fillCircle(p.x, p.y, PR);
      g.lineStyle(3, p.id === 0 ? 0x22d3ee : hexColor(hero.color), alpha);
      g.strokeCircle(p.x, p.y, PR);
      const weapon = WEAPONS[p.wpn];
      if (weapon.kind === "gun") {
        g.lineStyle(4, 0xcbd5e1, alpha);
        g.lineBetween(
          p.x + Math.cos(p.dir) * 6,
          p.y + Math.sin(p.dir) * 6,
          p.x + Math.cos(p.dir) * (PR + 7),
          p.y + Math.sin(p.dir) * (PR + 7),
        );
      }
      if (p.sh > 0) {
        g.lineStyle(3, 0x60a5fa, 1);
        g.beginPath();
        g.arc(p.x, p.y, PR + 3, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, p.sh / p.mhp));
        g.strokePath();
      }

      const barW = 46;
      const bx = p.x - barW / 2;
      const by = p.y - PR - 12;
      g.fillStyle(0x000000, 0.55);
      g.fillRect(bx - 1, by - 1, barW + 2, 7);
      g.fillStyle(lead === p.id ? 0xfacc15 : p.id === 0 ? 0x22d3ee : 0xef4444, 1);
      g.fillRect(bx, by, barW * clamp(p.hp / p.mhp, 0, 1), 5);
      if (p.sh > 0) {
        g.fillStyle(0x60a5fa, 0.9);
        g.fillRect(bx, by, barW * Math.min(1, p.sh / p.mhp), 2);
      }

      const label = p.emote >= 0 && p.emoteT > 0 ? `${p.name} ${EMOTES[p.emote] ?? ""}` : p.name;
      nameText
        ?.setVisible(true)
        .setPosition(p.x, by - 8)
        .setText(label)
        .setColor(p.id === 0 ? "#a5f3fc" : "#e2e8f0")
        .setAlpha(alpha);
      emojiText?.setVisible(true).setPosition(p.x, p.y).setText(hero.emoji).setAlpha(alpha);
    }
  }

  private renderBullets(S: MatchState): void {
    const g = this.bulletG;
    if (!g) return;
    g.clear();
    for (const b of S.bullets) {
      g.lineStyle(3, b.own === 0 ? 0x7dd3fc : 0xfda4af, 1);
      g.lineBetween(b.x - Math.cos(b.a) * 10, b.y - Math.sin(b.a) * 10, b.x, b.y);
    }
  }

  private renderEffects(S: MatchState): void {
    const g = this.effectG;
    if (!g) return;
    g.clear();
    for (const e of S.effects) {
      if (e.type === "slow") {
        g.fillStyle(0x22d3ee, 0.14);
        g.fillCircle(e.x, e.y, e.r);
        g.lineStyle(2, 0x22d3ee, 0.7);
        g.strokeCircle(e.x, e.y, e.r);
      } else if (e.type === "smoke") {
        g.fillStyle(0x94a3b8, 0.4);
        g.fillCircle(e.x, e.y, e.r * 0.7);
      } else {
        g.fillStyle(0xa855f7, 0.16);
        g.fillCircle(e.x, e.y, e.r);
        g.lineStyle(2, 0xc084fc, 0.8);
        g.strokeCircle(e.x, e.y, e.r * 0.75);
      }
    }
  }

  private renderZone(S: MatchState): void {
    const g = this.zoneG;
    if (!g) return;
    g.clear();
    const z = S.zone;
    const me = S.players[0];
    const view = this.cameras.main.worldView;

    // Outside-zone tint: an annulus from the zone radius to beyond the view.
    const corners: readonly (readonly [number, number])[] = [
      [view.x, view.y],
      [view.right, view.y],
      [view.x, view.bottom],
      [view.right, view.bottom],
    ];
    let outer = z.r;
    for (const [cx, cy] of corners) outer = Math.max(outer, dist(z.cx, z.cy, cx, cy));
    outer += 80;
    const segments = 72;
    g.fillStyle(0xf43f5e, 0.13);
    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * TAU;
      const a1 = ((i + 1) / segments) * TAU;
      const ix0 = z.cx + Math.cos(a0) * z.r;
      const iy0 = z.cy + Math.sin(a0) * z.r;
      const ix1 = z.cx + Math.cos(a1) * z.r;
      const iy1 = z.cy + Math.sin(a1) * z.r;
      const ox0 = z.cx + Math.cos(a0) * outer;
      const oy0 = z.cy + Math.sin(a0) * outer;
      const ox1 = z.cx + Math.cos(a1) * outer;
      const oy1 = z.cy + Math.sin(a1) * outer;
      g.fillTriangle(ix0, iy0, ox0, oy0, ox1, oy1);
      g.fillTriangle(ix0, iy0, ox1, oy1, ix1, iy1);
    }

    g.lineStyle(2.5, 0x22d3ee, 0.9);
    g.strokeCircle(z.cx, z.cy, z.r);
    // Animated dash ring.
    g.lineStyle(2, 0x22d3ee, 0.55);
    const dashes = 36;
    for (let i = 0; i < dashes; i += 2) {
      const a0 = (i / dashes) * TAU + S.t * 0.4;
      const a1 = a0 + (TAU / dashes) * 0.7;
      g.beginPath();
      g.arc(z.cx, z.cy, z.r, a0, a1);
      g.strokePath();
    }
    // Tick marks.
    g.lineStyle(2, 0x22d3ee, 0.5);
    for (let i = 0; i < 36; i += 1) {
      const a = (i / 36) * TAU;
      g.lineBetween(
        z.cx + Math.cos(a) * (z.r - 6),
        z.cy + Math.sin(a) * (z.r - 6),
        z.cx + Math.cos(a) * (z.r + 6),
        z.cy + Math.sin(a) * (z.r + 6),
      );
    }
    if (z.next) {
      g.lineStyle(1.5, 0xffffff, 0.4);
      g.strokeCircle(z.next.cx, z.next.cy, z.next.r);
    }

    if (me && me.alive && dist(me.x, me.y, z.cx, z.cy) > z.r) {
      const a = Math.atan2(z.cy - me.y, z.cx - me.x);
      const ax = me.x + Math.cos(a) * 60;
      const ay = me.y + Math.sin(a) * 60;
      g.fillStyle(0xf43f5e, 0.9);
      g.fillTriangle(
        ax + Math.cos(a) * 12,
        ay + Math.sin(a) * 12,
        ax + Math.cos(a + 2.3) * 9,
        ay + Math.sin(a + 2.3) * 9,
        ax + Math.cos(a - 2.3) * 9,
        ay + Math.sin(a - 2.3) * 9,
      );
      this.zoneHint?.setVisible(true).setPosition(ax, ay - 16);
    } else {
      this.zoneHint?.setVisible(false);
    }
  }

  private renderMini(S: MatchState): void {
    const image = this.miniImage;
    const g = this.miniG;
    const cam = this.cameras.main;
    if (!image || !g) return;
    const zoom = cam.zoom;
    const topLeft = cam.getWorldPoint(8, 8);
    const size = 108 / zoom;
    const scale = size / WORLD;
    image.setPosition(topLeft.x, topLeft.y).setDisplaySize(size, size);
    g.clear();
    g.fillStyle(0x0b1020, 0.55);
    g.fillRect(topLeft.x - 2 / zoom, topLeft.y - 2 / zoom, size + 4 / zoom, size + 4 / zoom);
    g.lineStyle(1.5 / zoom, 0x22d3ee, 0.5);
    g.strokeRect(topLeft.x, topLeft.y, size, size);

    const z = S.zone;
    g.lineStyle(1.5 / zoom, 0x22d3ee, 0.9);
    g.strokeCircle(topLeft.x + z.cx * scale, topLeft.y + z.cy * scale, z.r * scale);
    if (z.next) {
      g.lineStyle(1 / zoom, 0xffffff, 0.5);
      g.strokeCircle(topLeft.x + z.next.cx * scale, topLeft.y + z.next.cy * scale, z.next.r * scale);
    }
    for (const p of S.players) {
      if (!p.alive) continue;
      g.fillStyle(p.id === 0 ? 0x22d3ee : 0xef4444, 0.9);
      g.fillCircle(topLeft.x + p.x * scale, topLeft.y + p.y * scale, 2.2 / zoom);
    }
    g.fillStyle(0xfbbf24, 0.9);
    for (const item of S.loot) {
      if (item.type === "crate") {
        g.fillRect(topLeft.x + item.x * scale - 1.5 / zoom, topLeft.y + item.y * scale - 1.5 / zoom, 3 / zoom, 3 / zoom);
      }
    }
  }

  private renderBanners(S: MatchState): void {
    const cam = this.cameras.main;
    const anchor = cam.getWorldPoint(this.scale.width / 2, 76);
    const list = S.banners.slice(-3);
    for (let i = 0; i < this.bannerTexts.length; i += 1) {
      const text = this.bannerTexts[i];
      if (!text) continue;
      const banner = list[i];
      if (!banner) {
        text.setVisible(false);
        continue;
      }
      text
        .setVisible(true)
        .setText(banner.txt)
        .setColor(banner.cls === "gold" ? "#fde68a" : banner.cls === "red" ? "#fda4af" : "#e2e8f0")
        .setAlpha(Math.min(1, banner.t))
        .setPosition(anchor.x, anchor.y + i * 22);
    }
  }

  private renderCountdown(S: MatchState): void {
    const text = this.countText;
    if (!text) return;
    const cam = this.cameras.main;
    const center = cam.getWorldPoint(this.scale.width / 2, this.scale.height / 2);
    const label = S.cd > 0 ? String(Math.ceil(S.cd)) : !S.over && S.t < 0.8 ? "GO!" : "";
    text.setText(label).setPosition(center.x, center.y);
  }

  private renderFeed(S: MatchState): void {
    const cam = this.cameras.main;
    const anchor = cam.getWorldPoint(this.scale.width - 12, 12);
    const entries = S.feed.slice(-4);
    for (let i = 0; i < this.feedTexts.length; i += 1) {
      const text = this.feedTexts[i];
      if (!text) continue;
      const entry = entries[i];
      if (!entry) {
        text.setVisible(false);
        continue;
      }
      text
        .setVisible(true)
        .setPosition(anchor.x, anchor.y + (i * 14) / cam.zoom)
        .setText(`${entry.a} ⚔ ${entry.b}`);
    }
  }

  private renderParticles(dt: number): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      if (!p) continue;
      p.t -= dt;
      if (p.t <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      g.fillStyle(hexColor(p.c), clamp(p.t / p.life, 0, 1));
      g.fillCircle(p.x, p.y, p.r);
    }
  }

  private renderFloats(dt: number): void {
    for (let i = this.floats.length - 1; i >= 0; i -= 1) {
      const f = this.floats[i];
      if (!f) continue;
      f.t -= dt;
      if (f.t <= 0) {
        this.floats.splice(i, 1);
        continue;
      }
    }
    for (let i = 0; i < this.floatTexts.length; i += 1) {
      const text = this.floatTexts[i];
      const f = this.floats[i];
      if (!text) continue;
      if (!f) {
        text.setAlpha(0);
        continue;
      }
      const a = clamp(f.t / f.life, 0, 1);
      text
        .setAlpha(a)
        .setPosition(f.x, f.y - (f.life - f.t) * 45)
        .setText(f.text)
        .setColor(f.c);
    }
  }

  /* --------------------------------- events -------------------------------- */

  private consumeEvents(): void {
    for (const event of this.session.takeEvents()) this.handleEvent(event);
  }

  private handleEvent(event: FxEvent): void {
    if (event.k === "hit") {
      if (!event.dot) {
        this.spawnFloater(
          event.x,
          event.y - 26,
          `-${Math.round(event.d)}${event.crit ? "!" : ""}`,
          event.victim === 0 ? "#f87171" : event.crit ? "#ff4d5a" : "#ffffff",
        );
        this.puff(event.x, event.y, event.victim === 0 ? "#f87171" : "#fca5a5", 3, 70, 2);
        if (event.victim === 0) this.cameras.main.shake(120, 0.006);
      }
    } else if (event.k === "block") {
      this.spawnFloater(event.x, event.y - 24, event.text, "#7dd3fc");
    } else if (event.k === "die") {
      this.puff(event.x, event.y, "#f87171", 14, 160, 4);
      this.puff(event.x, event.y, "#fde68a", 8, 120, 3);
    } else if (event.k === "lvl") {
      this.spawnFloater(event.x, event.y - 30, `LEVEL ${event.level}!`, "#c084fc");
      this.puff(event.x, event.y, "#c084fc", 10, 120, 3);
    } else if (event.k === "pick") {
      this.puff(event.x, event.y, "#a5f3fc", 4, 70, 2);
    } else if (event.k === "crate") {
      this.puff(event.x, event.y, "#fbbf24", 12, 140, 3);
    } else if (event.k === "pot") {
      this.spawnFloater(event.x, event.y - 26, event.kind === "ph" ? "+HP…" : "CD -50%", event.kind === "ph" ? "#4ade80" : "#7dd3fc");
    } else if (event.k === "skill") {
      this.puff(event.x, event.y, "#a5f3fc", 6, 110, 3);
    } else if (event.k === "ult") {
      this.puff(event.x, event.y, "#fbbf24", 12, 150, 4);
    } else if (event.k === "shot") {
      this.puff(event.x, event.y, "#fde68a", 1, 40, 2);
    } else if (event.k === "slash") {
      for (let i = 0; i <= 6; i += 1) {
        const a = event.a - event.arc / 2 + (event.arc * i) / 6;
        this.particles.push({
          x: event.x + Math.cos(a) * event.r * 0.8,
          y: event.y + Math.sin(a) * event.r * 0.8,
          vx: Math.cos(a) * 40,
          vy: Math.sin(a) * 40,
          t: 0.2,
          life: 0.2,
          c: "#fde68a",
          r: 2,
        });
      }
    } else if (event.k === "note") {
      this.spawnFloater(event.x, event.y - 26, event.text, "#fde68a");
    }
  }

  private puff(x: number, y: number, c: string, n: number, spd: number, r: number): void {
    for (let i = 0; i < n; i += 1) {
      const a = this.fxRnd() * TAU;
      const s = (0.3 + this.fxRnd() * 0.7) * spd;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        t: 0.35 + this.fxRnd() * 0.3,
        life: 0.65,
        c,
        r,
      });
    }
    if (this.particles.length > 200) this.particles.splice(0, this.particles.length - 200);
  }

  private spawnFloater(x: number, y: number, text: string, color: string): void {
    this.floats.push({ x, y, t: 0.95, life: 0.95, c: color, text });
    if (this.floats.length > FLOAT_POOL) this.floats.shift();
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const S = this.session.match;
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("best", String(this.session.best));
    if (!S) return;
    const me = S.players[0];
    this.shell.setChip("kills", String(me?.kills ?? 0));
    this.shell.setChip("alive", String(S.alive));
    const z = S.zone;
    this.shell.setChip("zone", `${fmtTime(S.t)} · Z${z.phase}${z.warn ? ` ⚠${z.warn}s` : ""}`);
    if (!me) return;
    this.shell.setChip("hp", `${Math.max(0, Math.ceil(me.hp))}/${me.mhp}`);
    this.shell.setChip("coins", String(me.coins));
    const hero = HEROES[me.hero];
    const ult = me.ultT > 0 ? `${Math.ceil(me.ultT)}s` : me.ult >= 100 ? "READY" : `${Math.floor(me.ult)}%`;
    const cd = (value: number): string => (value > 0 ? String(Math.ceil(value)) : "✓");
    this.shell.setChip(
      "skills",
      `${hero.s1.ico}${cd(me.cd.s1)} ${hero.s2.ico}${cd(me.cd.s2)} ⚡${ult}`,
    );
  }

  private showResult(result: MbrResult): void {
    const actions: DialogAction[] = [];
    if (result.unlockedNext) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
    } else {
      actions.push({ label: result.pass ? "Replay" : "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    const title = result.won ? "🏆 Victory!" : `Rank #${result.place}`;
    const lines: HTMLElement[] = [
      h("p", {
        text:
          `${result.name} · ${result.kills} elim · ${result.damage} damage · ` +
          `bertahan ${fmtTime(result.survive)} · skor ${result.score}`,
      }),
      h("p", { text: `🪙 +${result.coins} koin · ✨ +${result.xp} XP` }),
    ];
    if (result.cheated) {
      lines.push(h("p", { text: "Cheat run: progress, rewards and best score were not saved." }));
    } else if (result.best) {
      lines.push(h("p", { text: "New best score!" }));
    }
    if (result.campaignComplete) {
      lines.push(h("p", { text: "Campaign complete! Endless levels 101+ are next." }));
    }
    const checkRows = result.checks.map((check) =>
      h("div", {}, h("b", { text: `${check.ok ? "✅" : "❌"} ${check.label}` }), ` ${check.value} / target ${check.target}`),
    );
    lines.push(h("div", {}, ...checkRows));

    this.shell.showDialog("result", {
      title,
      wide: true,
      body: h("div", {}, ...lines),
      actions,
    });
  }
}
