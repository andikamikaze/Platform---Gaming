import Phaser from "phaser";
import { h } from "../../app/dom";
import { createAudioContext } from "../../core/audio/unlock";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  type PixelTextSize,
} from "../../engine/pixel";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  CAMH,
  CAMW,
  CHEAT_ACTIONS,
  CHEAT_TOGGLES,
  DISTRICTS,
  POI_DEFS,
  RX,
  RY,
  SHOPS,
  T,
  WH,
  WW,
  clamp,
  sidePoint,
  stepPoint,
  wantedFromHeat,
} from "./logic";
import type {
  GtaEvent,
  InputState,
  MissionDef,
  NpcKind,
  SfxName,
  ShopId,
} from "./logic";
import { MiniGtaSession } from "./session";

const C = cartridge("gta");

/** Scene-local colours; the cartridge covers the game's identity. */
const ART = {
  road: VGA.gray,
  roadEdge: MIX.inkMuted,
  lane: VGA.olive,
  sidewalk: VGA.silver,
  panel: VGA.silver,
  panelLight: VGA.white,
  panelDark: MIX.inkMuted,
  ink: VGA.black,
  text: VGA.white,
  job: C.reward,
  side: VGA.lime,
  cop: VGA.blue,
  gang: MIX.brown,
  civ: VGA.silver,
  player: C.accent,
} as const;

/** District dither pairs for the ground bands (base, alt). */
const DISTRICT_GROUND: readonly (readonly [number, number])[] = [
  [MIX.inkMuted, MIX.deepGray],
  [MIX.deepNavy, MIX.inkMuted],
  [MIX.deepGreen, MIX.deepOlive],
];

/** Building fills keep each district readable while staying on the VGA set. */
const BUILDING_PALETTES: readonly (readonly number[])[] = [
  [MIX.brown, MIX.deepOlive, VGA.olive],
  [VGA.navy, MIX.deepNavy, VGA.teal],
  [MIX.deepMaroon, MIX.brown, MIX.deepGreen],
];

/** Discrete lighten/darken step; never a gradient. */
function shade(color: number, step: number): number {
  const r = Math.max(0, Math.min(255, ((color >> 16) & 0xff) + step));
  const g = Math.max(0, Math.min(255, ((color >> 8) & 0xff) + step));
  const b = Math.max(0, Math.min(255, (color & 0xff) + step));
  return (r << 16) | (g << 8) | b;
}

function emptyGrid(width: number, height: number): string[][] {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => "."));
}

const carRowCache = new Map<string, string[]>();

/** Half-resolution top-down car grid, stamped at 2x for the real car size. */
function carRows(w: number, h: number): string[] {
  const key = `${w}x${h}`;
  const cached = carRowCache.get(key);
  if (cached) return cached;
  const gw = Math.max(6, Math.round(w / 2));
  const gh = Math.max(4, Math.round(h / 2));
  const grid = emptyGrid(gw, gh);
  for (let y = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1) {
      const edge = x === 0 || y === 0 || x === gw - 1 || y === gh - 1;
      let ch = edge ? "K" : "B";
      if (!edge && x >= gw * 0.3 && x <= gw * 0.62 && y >= 2 && y <= gh - 3) ch = "C";
      if (!edge && x > gw * 0.62 && x <= gw * 0.72 && y >= 2 && y <= gh - 3) ch = "W";
      if ((y <= 1 || y >= gh - 2) && ((x >= gw * 0.18 && x <= gw * 0.3) || (x >= gw * 0.66 && x <= gw * 0.78))) {
        ch = "K";
      }
      if (x >= gw - 2 && (y === 1 || y === gh - 2)) ch = "H";
      if (x <= 1 && (y === 1 || y === gh - 2)) ch = "R";
      const row = grid[y];
      if (row) row[x] = ch;
    }
  }
  const rows = grid.map((row) => row.join(""));
  carRowCache.set(key, rows);
  return rows;
}

/** 10x12 top-down pedestrian; the palette swaps per faction. */
const PED_ROWS = [
  "...HHHH...",
  "..HHHHHH..",
  "..HEHHEH..",
  "..HHHHHH..",
  "...HHHH...",
  "..BBBBBB..",
  ".BBBBBBBB.",
  ".BBBBBBBB.",
  "..BBBBBB..",
  "..PPPPPP..",
  "..PP..PP..",
  "..PP..PP..",
] as const;

const PED_PALETTES: Record<NpcKind, Record<string, number>> = {
  civ: { H: MIX.brownLight, E: VGA.black, B: ART.civ, P: VGA.navy },
  gang: { H: MIX.brownLight, E: VGA.black, B: ART.gang, P: VGA.black },
  cop: { H: MIX.brownLight, E: VGA.black, B: ART.cop, P: VGA.navy },
};

const PLAYER_PALETTE: Record<string, number> = {
  H: MIX.brownLight,
  E: VGA.black,
  B: ART.player,
  P: VGA.navy,
};

const STAR_ROWS = ["..X..", ".XXX.", "XXXXX", ".XXX.", ".X.X."] as const;

interface SoundSpec {
  f: number;
  d: number;
  type: OscillatorType;
  v: number;
  slide?: number;
}

const SOUNDS: Record<SfxName, SoundSpec> = {
  shot: { f: 190, d: 0.07, type: "square", v: 0.045, slide: -120 },
  shotgun: { f: 90, d: 0.14, type: "sawtooth", v: 0.07, slide: -50 },
  hit: { f: 140, d: 0.05, type: "triangle", v: 0.06, slide: -60 },
  boom: { f: 60, d: 0.45, type: "sawtooth", v: 0.11, slide: -40 },
  cash: { f: 880, d: 0.07, type: "sine", v: 0.06 },
  job: { f: 520, d: 0.09, type: "sine", v: 0.07 },
  siren: { f: 720, d: 0.3, type: "square", v: 0.04, slide: -320 },
  door: { f: 300, d: 0.06, type: "sine", v: 0.05, slide: 90 },
};

/**
 * GTA - Phaser city view and input. The rules live in `logic.ts`; the
 * shared GameShell owns the HUD chips and the help/cheats/shop/result dialogs.
 */
export class MiniGtaScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: MiniGtaSession;

  private cityLayer!: Phaser.GameObjects.Graphics;
  private actorLayer!: Phaser.GameObjects.Graphics;
  private minimap!: Phaser.GameObjects.Graphics;
  private toastBox!: Phaser.GameObjects.Graphics;
  private toastText!: Phaser.GameObjects.Text;
  private markerLabel!: Phaser.GameObjects.Text;
  private staticLabels: Phaser.GameObjects.Text[] = [];
  private groundSprites: Phaser.GameObjects.TileSprite[] = [];

  private readonly held = new Set<string>();
  private padUnsubscribe: (() => void) | null = null;
  private paused = false;
  private active = true;
  private hudClock = 0;
  private toastUntil = 0;
  private audio: AudioContext | null = null;
  private muted = false;
  private minimapRect = { x: 12, y: 12, w: 200, h: 140 };
  private uiCamera: Phaser.Cameras.Scene2D.Camera | null = null;

  constructor(shell: GameShell) {
    super("gta");
    this.shell = shell;
    this.session = new MiniGtaSession();
  }

  private get state(): MiniGtaSession["state"] {
    return this.session.state;
  }

  create(): void {
    this.active = true;
    this.staticLabels = [];
    this.groundSprites = [];
    this.cameras.main.setBackgroundColor(MIX.night);
    this.cameras.main.setBounds(0, 0, WW, WH);

    this.cityLayer = this.add.graphics().setDepth(0);
    this.actorLayer = this.add.graphics().setDepth(10);
    this.minimap = this.add.graphics().setDepth(50).setScrollFactor(0);
    this.markerLabel = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(ART.job), { bold: true }))
      .setOrigin(0.5)
      .setDepth(20)
      .setShadow(1, 1, "#000000", 0, true, true);
    this.toastBox = this.add.graphics().setDepth(59).setScrollFactor(0);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.black), { bold: true }))
      .setOrigin(0.5)
      .setDepth(60)
      .setScrollFactor(0)
      .setVisible(false);

    this.drawCity();
    this.mountUiCamera();
    this.handleResize();

    this.input.keyboard?.on("keydown", this.handleKeyDown);
    this.input.keyboard?.on("keyup", this.handleKeyUp);
    this.scale.on("resize", this.handleResize);

    this.padUnsubscribe = this.shell.onPad((event) => {
      if (!event.pressed || event.seat !== 0 || this.isFrozen()) return;
      switch (event.control) {
        case "use":
          this.handleUse();
          break;
        case "swap":
          this.session.swapWeapon();
          this.updateHud();
          break;
        case "med":
          this.session.useMedkit();
          this.updateHud();
          break;
        case "hint":
          this.showHint();
          break;
        default:
          break;
      }
    });

    this.events.once("shutdown", this.shutdown);
    this.events.once("destroy", this.shutdown);

    this.updateHud();
    if (!this.session.helpSeen) {
      this.session.markHelpSeen();
      this.openHelp();
    }
  }

  update(_time: number, delta: number): void {
    if (!this.active) return;
    const dt = Math.min(0.05, delta / 1000);
    if (this.isFrozen()) {
      this.handleEvents(this.session.drainEvents());
    } else {
      this.handleEvents(this.session.advance(dt, this.readInput()));
    }
    this.renderFrame();
    this.hudClock += dt;
    if (this.hudClock >= 0.15) {
      this.hudClock = 0;
      this.updateHud();
    }
    this.tickToast(dt);
  }

  /* ------------------------------------------------------------------ */
  /* GameInstance API                                                    */
  /* ------------------------------------------------------------------ */

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.held.clear();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("brief");
    this.shell.hideDialog("shop");
    this.held.clear();
    this.session.restart();
    this.updateHud();
  }

  openHelp(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - GTA",
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  openCheats(): void {
    this.shell.hideDialog("help");
    this.shell.showCheats(() => ({
      note: "Sandbox toggles. Best times are still recorded per level.",
      sections: [
        cheatSection("toggles", "Toggles", [
          ...CHEAT_TOGGLES.map(([key, label]) =>
            cheatToggle(key, label, this.state.cheats[key], () => {
              this.session.toggleCheat(key);
            }),
          ),
          cheatToggle("sound", "Sound", !this.muted, (value) => {
            this.muted = !value;
          }),
        ]),
        cheatSection("actions", "Actions", [
          ...CHEAT_ACTIONS.map(([key, label]) =>
            cheatAction(key, label, () => {
              this.session.runCheatAction(key);
              this.updateHud();
            }),
          ),
          cheatAction("save", "Quick save", () => {
            this.showToast(this.session.save() ? "Progress saved." : "Save failed.");
          }),
          cheatAction("load", "Quick load", () => {
            const ok = this.session.load();
            this.showToast(ok ? "Progress loaded." : "No save yet.");
            this.updateHud();
          }),
          cheatAction("hint", "Hint", () => this.showHint()),
        ]),
      ],
    }));
  }

  dispose(): void {
    this.shutdown();
  }

  /* ------------------------------------------------------------------ */
  /* Input                                                               */
  /* ------------------------------------------------------------------ */

  private isFrozen(): boolean {
    return this.paused || this.shell.isPaused() || this.shell.isDialogOpen() || this.state.down;
  }

  private readInput(): InputState {
    const held = this.held;
    const isDown = (code: string): boolean => held.has(code);
    return {
      up: isDown("KeyW") || isDown("ArrowUp") || this.shell.isControlDown(0, "up"),
      down: isDown("KeyS") || isDown("ArrowDown") || this.shell.isControlDown(0, "down"),
      left: isDown("KeyA") || isDown("ArrowLeft") || this.shell.isControlDown(0, "left"),
      right: isDown("KeyD") || isDown("ArrowRight") || this.shell.isControlDown(0, "right"),
      fire: isDown("Space") || this.shell.isControlDown(0, "fire"),
    };
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.active) return;
    this.held.add(event.code);
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;

    if (event.code === "KeyH") {
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      this.toggleCheats();
      return;
    }
    if (this.isFrozen()) return;

    switch (event.code) {
      case "KeyE":
        this.handleUse();
        break;
      case "KeyQ":
        this.session.swapWeapon();
        this.updateHud();
        break;
      case "KeyM":
        this.session.useMedkit();
        this.updateHud();
        break;
      case "KeyI":
        this.showHint();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      default:
        break;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.held.delete(event.code);
  };

  private handleUse(): void {
    const shop = this.session.doUse();
    if (shop) this.openShop(shop);
    this.updateHud();
  }

  private showHint(): void {
    this.showToast(this.session.hint());
    this.updateHud();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
    else this.openHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
    else this.openCheats();
  }

  /* ------------------------------------------------------------------ */
  /* Events & dialogs                                                    */
  /* ------------------------------------------------------------------ */

  private handleEvents(events: GtaEvent[]): void {
    const campaignComplete = events.some((event) => event.type === "campaign-complete");
    for (const event of events) {
      switch (event.type) {
        case "sfx":
          this.playSound(event.name);
          break;
        case "toast":
          this.showToast(event.text);
          break;
        case "at-bar":
          this.openBrief();
          break;
        case "mission-complete":
          this.openMissionComplete(event, campaignComplete);
          break;
        case "mission-failed":
          this.openMissionFailed(event.reason);
          break;
        case "dead":
          this.openDead();
          break;
        case "busted":
          this.showToast(`Busted! Fine $${event.fine}.`);
          break;
        case "campaign-complete":
          break;
        default:
          break;
      }
    }
  }

  private openBrief(): void {
    const mission: MissionDef = this.session.offerMission();
    const level = this.session.levelIndex;
    const body = h(
      "div",
      {},
      h("p", { text: mission.brief }),
      h("p", {
        text:
          `Reward $${mission.reward}` +
          (mission.time ? ` \u00b7 Time limit ${mission.time}s` : "") +
          (mission.failBust ? " \u00b7 Getting busted fails this job." : ""),
      }),
    );
    this.shell.showDialog("brief", {
      title: `Level ${level}: ${mission.name}`,
      body,
      actions: [
        {
          label: "Accept job",
          variant: "primary",
          onClick: () => this.session.acceptMission(mission),
        },
        {
          label: "Later",
          onClick: () => this.session.declineMission(),
        },
      ],
    });
  }

  private openShop(shop: ShopId): void {
    const def = SHOPS[shop];
    const list = h("div", { class: "shell-cheats" });
    for (const item of def.items) {
      const owned = (item.id === "shotgun" || item.id === "smg") && this.state.weapons.includes(item.id);
      const disabled = owned || this.state.money < item.price;
      const button = h(
        "button",
        { class: "shell-button", type: "button", disabled },
        h("span", { text: item.label + (owned ? " (owned)" : "") }),
        h("span", { text: `$${item.price}` }),
      );
      button.addEventListener("click", () => {
        const result = this.session.buy(shop, item.id);
        this.showToast(result.message);
        this.updateHud();
        this.openShop(shop);
      });
      list.append(button);
    }
    list.append(
      h(
        "button",
        { class: "shell-button", type: "button", onclick: () => this.shell.hideDialog("shop") },
        "Leave shop",
      ),
    );
    this.shell.showDialog("shop", {
      title: def.title,
      body: h(
        "div",
        {},
        h("p", { text: `Cash $${Math.floor(this.state.money)}` }),
        list,
      ),
    });
  }

  private clearDialogsBeforeResult(): void {
    for (const name of ["cheats", "help", "brief", "shop"]) this.shell.hideDialog(name);
  }

  private openMissionComplete(
    event: Extract<GtaEvent, { type: "mission-complete" }>,
    campaignComplete: boolean,
  ): void {
    this.clearDialogsBeforeResult();
    const best = this.session.bestSeconds;
    this.shell.showDialog("result", {
      title: campaignComplete ? "Campaign complete" : "Job complete",
      body: h(
        "div",
        {},
        h("p", { text: `Level ${event.level} cleared: ${event.name}.` }),
        h("p", {
          text:
            `Reward $${event.reward} \u00b7 Time ${event.seconds}s` +
            (best !== null ? ` \u00b7 Best ${best}s` : ""),
        }),
        h("p", {
          text: campaignComplete
            ? `All 100 levels are done and endless jobs 101+ are unlocked. Cash $${Math.floor(this.state.money)}, kills ${this.state.kills}, total earned $${Math.floor(this.state.earned)}. The city keeps going.`
            : `Meet Vinnie at the bar for level ${event.level + 1}.`,
        }),
      ),
      actions: [{ label: "Continue", variant: "primary" }],
    });
  }

  private openMissionFailed(reason: string): void {
    this.clearDialogsBeforeResult();
    this.shell.showDialog("result", {
      title: "Mission failed",
      body: h("p", { text: `${reason} Meet Vinnie at the bar to try again.` }),
      actions: [
        { label: "Retry job", variant: "primary", onClick: () => this.restartLevel() },
        { label: "Keep going" },
      ],
    });
  }

  private openDead(): void {
    this.clearDialogsBeforeResult();
    this.shell.showDialog("result", {
      title: "Wasted",
      body: h("p", {
        text: "You bled out on the asphalt. Respawn keeps your progress for a 10% cut of the cash.",
      }),
      actions: [
        {
          label: "Respawn",
          variant: "primary",
          onClick: () => {
            this.session.respawn();
            this.updateHud();
          },
        },
        { label: "Restart level", onClick: () => this.restartLevel() },
      ],
    });
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h(
        "div",
        {},
        h("h3", { text: title }),
        h("ul", {}, items.map((item) => h("li", { text: item }))),
      );
    return h(
      "div",
      {},
      section("Controls", [
        "WASD / arrows move or drive \u00b7 Space attacks or fires (on foot).",
        "E enters or exits cars and uses shop doors \u00b7 Q swaps weapon \u00b7 M uses a medkit.",
      ]),
      section("The city", [
        "Yellow marker: Vinnie's next campaign job. Green markers: side work - street race, taxi, delivery.",
        "100 campaign levels, then endless generated jobs from 101+. Progress unlocks the next level.",
        "Colored doors: weapon, vehicle and general shops. Cash pickups are green.",
        "Break away from the cops to cool your stars. Getting busted on a marked job fails it.",
      ]),
      section("Touch pad", [
        "D-pad moves \u00b7 FIRE attacks \u00b7 USE, SWAP, MED and HINT match the keyboard actions.",
      ]),
      section("Shortcuts", ["H help \u00b7 C cheats \u00b7 P pause \u00b7 R restart \u00b7 I hint."]),
    );
  }

  /* ------------------------------------------------------------------ */
  /* HUD & toast                                                        */
  /* ------------------------------------------------------------------ */

  private updateHud(): void {
    const snapshot = this.session.hud();
    this.shell.setChip("level", snapshot.level);
    this.shell.setChip("cash", snapshot.cash);
    this.shell.setChip("hp", snapshot.hp);
    this.shell.setChip("armor", snapshot.armor);
    this.shell.setChip("med", snapshot.med);
    this.shell.setChip("wanted", snapshot.wanted);
    this.shell.setChip("weapon", snapshot.weapon);
    this.shell.setChip("time", snapshot.time);
    this.shell.setChip("objective", snapshot.objective);
    this.shell.setChip("best", snapshot.best);
  }

  private showToast(text: string): void {
    if (!this.toastText) return;
    this.toastText.setText(text).setAlpha(1).setVisible(true);
    this.positionToast();
    this.toastUntil = this.time.now + 2300;
  }

  private tickToast(dt: number): void {
    if (!this.toastText || !this.toastText.visible) return;
    if (this.time.now < this.toastUntil) return;
    const alpha = this.toastText.alpha - dt * 2;
    if (alpha <= 0) {
      this.toastText.setVisible(false).setAlpha(0);
      this.toastBox.clear();
    } else {
      this.toastText.setAlpha(alpha);
    }
  }

  private positionToast(): void {
    const text = this.toastText;
    const box = this.toastBox;
    if (!text || !box) return;
    const width = Math.max(150, Math.round(text.width) + 24);
    const height = 24;
    const x = Math.round(this.scale.width / 2 - width / 2);
    const y = Math.round(this.scale.height - 132);
    text.setPosition(Math.round(this.scale.width / 2), y + height / 2);
    box.clear();
    if (!text.visible) return;
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
    });
  }

  /* ------------------------------------------------------------------ */
  /* Audio                                                               */
  /* ------------------------------------------------------------------ */

  private playSound(name: SfxName): void {
    if (this.muted) return;
    const spec = SOUNDS[name];
    try {
      this.audio ??= createAudioContext();
      if (!this.audio) return;
      if (this.audio.state === "suspended") void this.audio.resume();
      const now = this.audio.currentTime;
      const osc = this.audio.createOscillator();
      const gain = this.audio.createGain();
      osc.type = spec.type;
      osc.frequency.value = spec.f;
      if (spec.slide) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, spec.f + spec.slide), now + spec.d);
      }
      gain.gain.value = spec.v;
      gain.gain.exponentialRampToValueAtTime(0.001, now + spec.d);
      osc.connect(gain);
      gain.connect(this.audio.destination);
      osc.start(now);
      osc.stop(now + spec.d);
    } catch {
      /* audio unavailable */
    }
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  private addLabel(x: number, y: number, text: string, color = hex(VGA.white), size: PixelTextSize = 12): void {
    const label = this.add
      .text(x, y, text, pixelTextStyle(size, color, { bold: true }))
      .setOrigin(0.5, 1)
      .setDepth(2)
      .setShadow(1, 1, "#000000", 0, true, true);
    this.staticLabels.push(label);
  }

  private drawCity(): void {
    const g = this.cityLayer;
    g.clear();

    const bands: [number, number][] = [
      [0, 11 * T],
      [11 * T, 25 * T],
      [25 * T, WH],
    ];

    // Dithered district floors, snapped to the 16px detail grid inside blocks.
    bands.forEach(([y0, y1], index) => {
      const pair = DISTRICT_GROUND[index] ?? [MIX.inkMuted, MIX.deepGray];
      const field = this.add
        .tileSprite(
          0,
          y0,
          WW,
          y1 - y0,
          patternTexture(this, `gta-ground-${index}`, pair[0], pair[1], DITHER.check25, 2),
        )
        .setOrigin(0, 0)
        .setDepth(-2);
      this.groundSprites.push(field);
    });

    // Roads: gray asphalt, silver sidewalks and dashed centre lines.
    g.fillStyle(ART.road, 1);
    for (const c of RX) g.fillRect(c * T, 0, T, WH);
    for (const r of RY) g.fillRect(0, r * T, WW, T);

    g.fillStyle(ART.sidewalk, 1);
    for (const c of RX) {
      g.fillRect(c * T, 0, 3, WH);
      g.fillRect(c * T + T - 3, 0, 3, WH);
    }
    for (const r of RY) {
      g.fillRect(0, r * T, WW, 3);
      g.fillRect(0, r * T + T - 3, WW, 3);
    }

    g.fillStyle(ART.lane, 1);
    for (const c of RX) {
      const x = c * T + T / 2 - 1;
      for (let y = 8; y < WH; y += 28) g.fillRect(x, y, 2, 12);
    }
    for (const r of RY) {
      const y = r * T + T / 2 - 1;
      for (let x = 8; x < WW; x += 28) g.fillRect(x, y, 12, 2);
    }

    // Blocks: beveled buildings with a 16px window grid, or dithered parks.
    for (const b of this.state.city.buildings) {
      if (b.park) {
        const field = this.add
          .tileSprite(
            b.x + 2,
            b.y + 2,
            b.w - 4,
            b.h - 4,
            patternTexture(this, "gta-park", MIX.deepGreen, VGA.green, DITHER.check25, 2),
          )
          .setOrigin(0, 0)
          .setDepth(-1);
        this.groundSprites.push(field);
        for (let ty = b.y + 26; ty < b.y + b.h - 16; ty += 34) {
          for (let tx = b.x + 26; tx < b.x + b.w - 16; tx += 34) {
            const off = ((tx + ty) / 2) % 2 === 0 ? 6 : -5;
            pixelEllipse(g, tx + off, ty, 9, 8, MIX.deepGreen);
            pixelEllipse(g, tx + off - 2, ty - 3, 6, 5, VGA.green);
            g.fillStyle(MIX.brown, 1);
            g.fillRect(tx + off - 1, ty + 5, 3, 6);
          }
        }
        continue;
      }

      const district = b.y < 11 * T ? 0 : b.y < 25 * T ? 1 : 2;
      const palette = BUILDING_PALETTES[district] ?? BUILDING_PALETTES[0] ?? [VGA.gray];
      const fill = b.poi
        ? snapToPalette(b.c)
        : (palette[Math.abs((b.x / T) * 7 + (b.y / T) * 13) % palette.length] ?? VGA.gray);

      bevelRect(g, b.x + 2, b.y + 2, b.w - 4, b.h - 4, {
        fill,
        light: shade(fill, 56),
        dark: shade(fill, -56),
        thickness: 3,
      });
      const inset = 10;
      pixelRect(g, b.x + inset, b.y + inset, b.w - inset * 2, b.h - inset * 2, shade(fill, -24));

      const unlit = shade(fill, -56);
      for (let wy = b.y + inset + 8; wy < b.y + b.h - inset - 6; wy += 16) {
        for (let wx = b.x + inset + 8; wx < b.x + b.w - inset - 6; wx += 16) {
          const lit = ((wx * 13 + wy * 7) & 15) === 0;
          g.fillStyle(lit ? VGA.yellow : unlit, 1);
          g.fillRect(wx, wy, 4, 4);
        }
      }

      if (b.label) this.addLabel(b.x + b.w / 2, b.y + b.h - 8, b.label, hex(VGA.white), 12);
    }

    // Shop doors get a beveled plaque and a letter tag.
    const tags: Record<string, string> = { ammo: "A", wheels: "V", mart: "M" };
    for (const key of Object.keys(tags)) {
      const poi = this.state.city.pois[key];
      const tag = tags[key];
      if (!poi || !tag) continue;
      const fill = shade(snapToPalette(poi.c), 16);
      bevelRect(g, poi.dx - 8, poi.dy - 10, 16, 12, {
        fill,
        light: shade(fill, 48),
        dark: shade(fill, -40),
        thickness: 2,
      });
      pixelRect(g, poi.dx - 3, poi.dy - 6, 6, 6, VGA.black);
      this.addLabel(poi.dx, poi.dy + 8, tag, hex(VGA.white), 12);
    }

    // City wall.
    bevelRect(g, 0, 0, WW, WH, { light: VGA.silver, dark: MIX.inkMuted, thickness: 4 });

    bands.forEach(([y0], index) => {
      const style = DISTRICTS[index];
      if (!style) return;
      this.addLabel(56, y0 + 26, style.name.toUpperCase(), hex(VGA.silver), 12);
    });
  }

  private renderFrame(): void {
    const g = this.actorLayer;
    const st = this.state;
    g.clear();
    this.markerLabel.setVisible(false);

    for (const p of st.pickups) {
      if (!p.on) continue;
      const bob = Math.round(Math.sin(st.time * 4 + p.x) * 1);
      pixelEllipse(g, p.x, p.y + bob, 7, 7, VGA.green);
      pixelEllipseOutline(g, p.x, p.y + bob, 7, 7, MIX.deepGreen, 2);
      pixelRect(g, p.x - 1, p.y + bob - 3, 2, 7, VGA.lime);
      pixelRect(g, p.x - 3, p.y + bob - 1, 6, 2, VGA.lime);
    }

    for (const v of st.vehs) {
      if (v.dead) continue;
      const body = snapToPalette(v.spec.col);
      g.save();
      g.translateCanvas(Math.round(v.x), Math.round(v.y));
      g.rotateCanvas(v.ang);
      stampSprite(
        g,
        carRows(v.spec.w, v.spec.h),
        {
          K: VGA.black,
          B: body,
          C: shade(body, -44),
          W: MIX.silverLight,
          H: VGA.yellow,
          R: VGA.red,
        },
        0,
        0,
        2,
      );
      g.restore();
      if (v.hp < v.spec.hp) {
        const y = Math.round(v.y - v.spec.h / 2 - 10);
        pixelRect(g, v.x - 16, y, 32, 5, VGA.black);
        pixelRect(g, v.x - 15, y + 1, 30, 3, MIX.deepGray);
        pixelRect(g, v.x - 15, y + 1, Math.max(0, (30 * v.hp) / v.spec.hp), 3, VGA.red);
      }
    }

    for (const n of st.npcs) {
      stampSprite(g, PED_ROWS, PED_PALETTES[n.kind], n.x, n.y);
    }

    if (!st.car) {
      stampSprite(g, PED_ROWS, PLAYER_PALETTE, st.px, st.py);
      pixelLine(g, st.px, st.py, st.px + st.dirX * 14, st.py + st.dirY * 14, ART.player, 2);
    }

    for (const b of st.bullets) {
      pixelRect(g, b.x - 1, b.y - 1, 3, 3, b.who === "p" ? VGA.yellow : VGA.magenta);
    }

    for (const f of st.fxs) {
      const progress = f.t / f.dur;
      const radius = Math.max(2, Math.round(f.r * (0.3 + 0.7 * progress)));
      pixelEllipseOutline(g, f.x, f.y, radius, radius, snapToPalette(f.c), 2);
    }

    this.renderMarkers(g);
    this.drawMinimap();
    this.followCamera();
  }

  private markerPoint(): { x: number; y: number } | null {
    const st = this.state;
    if (st.mission) {
      const step = st.mission.d.steps[st.mission.si];
      if (!step) return null;
      const point = stepPoint(st, step);
      if (point) return point;
      if (step.k === "kill") {
        const ware = st.city.pois["ware"];
        return ware ? { x: ware.dx, y: ware.dy } : null;
      }
      return null;
    }
    if (st.side) {
      const point = sidePoint(st);
      return point ? { x: point.x, y: point.y } : null;
    }
    const bar = st.city.pois["bar"];
    return bar ? { x: bar.dx, y: bar.dy } : null;
  }

  private renderMarkers(g: Phaser.GameObjects.Graphics): void {
    const st = this.state;
    const point = this.markerPoint();
    if (!point) return;
    const color = st.mission ? ART.job : st.side ? ART.side : ART.job;
    const pulse = 4 + Math.round((Math.sin(st.time * 5) + 1) * 1.5);
    pixelEllipseOutline(g, point.x, point.y, 17, 17, color, 3);
    pixelEllipse(g, point.x, point.y, pulse, pulse, color);
    if (st.time < st.hintUntil) {
      const radius = 26 + Math.round(Math.sin(st.time * 6) * 4);
      pixelEllipseOutline(g, point.x, point.y, radius, radius, color, 1);
    }
    const label = st.mission
      ? (st.mission.d.steps[st.mission.si]?.t ?? "JOB")
      : st.side
        ? (sidePoint(st)?.label ?? "SIDE")
        : "JOB";
    this.markerLabel
      .setVisible(true)
      .setPosition(Math.round(point.x), Math.round(point.y) - 26)
      .setColor(hex(color))
      .setText(label.length > 40 ? `${label.slice(0, 38)}\u2026` : label);
  }

  private drawMinimap(): void {
    const g = this.minimap;
    const { x, y, w, h } = this.minimapRect;
    const scale = w / WW;
    const st = this.state;
    g.clear();

    hardShadow(g, x - 4, y - 4, w + 8, h + 8, 2);
    bevelRect(g, x - 4, y - 4, w + 8, h + 8, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 2,
    });
    pixelRect(g, x, y, w, h, VGA.black);

    const bands: [number, number][] = [
      [0, 11 * T],
      [11 * T, 25 * T],
      [25 * T, WH],
    ];
    bands.forEach(([y0, y1], index) => {
      const pair = DISTRICT_GROUND[index] ?? [MIX.inkMuted, MIX.deepGray];
      g.fillStyle(pair[0], 1);
      g.fillRect(x, y + Math.round(y0 * scale), w, Math.round((y1 - y0) * scale));
    });

    g.fillStyle(MIX.deepGray, 1);
    const roadW = Math.max(1, Math.round(T * scale));
    for (const c of RX) g.fillRect(x + Math.round(c * T * scale), y, roadW, h);
    for (const r of RY) g.fillRect(x, y + Math.round(r * T * scale), w, roadW);

    for (const key of Object.keys(POI_DEFS)) {
      const poi = st.city.pois[key];
      if (!poi) continue;
      g.fillStyle(snapToPalette(poi.c), 1);
      g.fillRect(x + Math.round(poi.x * T * scale) - 2, y + Math.round(poi.y * T * scale) - 2, 5, 5);
    }

    for (const n of st.npcs) {
      if (n.kind !== "cop") continue;
      g.fillStyle(VGA.red, 1);
      g.fillRect(x + Math.round(n.x * scale) - 1, y + Math.round(n.y * scale) - 1, 2, 2);
    }

    const marker = this.markerPoint();
    if (marker) {
      g.fillStyle(ART.job, 1);
      g.fillRect(x + Math.round(marker.x * scale) - 2, y + Math.round(marker.y * scale) - 2, 5, 5);
    }

    const blink = Math.floor(st.time * 6) % 2 === 0;
    g.fillStyle(blink ? VGA.white : ART.player, 1);
    g.fillRect(x + Math.round(st.px * scale) - 2, y + Math.round(st.py * scale) - 2, 4, 4);

    // Wanted stars: the same five-step read as the HUD chip, drawn in pixels.
    const wanted = wantedFromHeat(st.heat);
    g.fillStyle(VGA.black, 1);
    g.fillRect(x + w - 64, y + h - 16, 62, 14);
    for (let index = 0; index < 5; index += 1) {
      stampSprite(
        g,
        STAR_ROWS,
        { X: index < wanted ? VGA.yellow : MIX.deepGray },
        x + w - 57 + index * 12,
        y + h - 8,
        2,
      );
    }

    // Sunken rim last so the map content sits inside the well.
    bevelRect(g, x, y, w, h, {
      raised: false,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
  }

  private followCamera(): void {
    const cam = this.cameras.main;
    const zoom = cam.zoom;
    const halfW = cam.width / (2 * zoom);
    const halfH = cam.height / (2 * zoom);
    const maxX = Math.max(0, WW - cam.width / zoom);
    const maxY = Math.max(0, WH - cam.height / zoom);
    const tx = clamp(this.state.px - halfW, 0, maxX);
    const ty = clamp(this.state.py - halfH, 0, maxY);
    cam.scrollX = Math.round(cam.scrollX + (tx - cam.scrollX) * 0.2);
    cam.scrollY = Math.round(cam.scrollY + (ty - cam.scrollY) * 0.2);
  }

  /* ------------------------------------------------------------------ */
  /* Layout & cleanup                                                    */
  /* ------------------------------------------------------------------ */

  private readonly handleResize = (): void => {
    const cam = this.cameras.main;
    const raw = Math.min(this.scale.width / CAMW, this.scale.height / CAMH);
    // Whole zoom steps above 1x keep every city pixel square.
    cam.setZoom(clamp(raw >= 1 ? Math.floor(raw) : raw, 0.5, 2));
    this.uiCamera?.setSize(this.scale.width, this.scale.height);
    const w = Math.min(210, Math.max(120, this.scale.width * 0.28));
    this.minimapRect = { x: this.scale.width - w - 12, y: 12, w, h: w * (WH / WW) };
    this.positionToast();
  };

  /**
   * The world camera zooms, and Phaser applies that zoom to scrollFactor(0)
   * objects too. The minimap and toast therefore render through a second,
   * unzoomed camera while the world objects ignore it.
   */
  private mountUiCamera(): void {
    const world: Phaser.GameObjects.GameObject[] = [
      ...this.groundSprites,
      this.cityLayer,
      this.actorLayer,
      this.markerLabel,
      ...this.staticLabels,
    ];
    const ui: Phaser.GameObjects.GameObject[] = [this.minimap, this.toastBox, this.toastText];
    this.uiCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.uiCamera.setScroll(0, 0);
    this.cameras.main.ignore(ui);
    this.uiCamera.ignore(world);
  }

  private readonly shutdown = (): void => {
    if (!this.active) return;
    this.active = false;
    this.held.clear();
    this.padUnsubscribe?.();
    this.padUnsubscribe = null;
    this.input.keyboard?.removeAllListeners();
    this.scale.off("resize", this.handleResize);
    for (const label of this.staticLabels) label.destroy();
    this.staticLabels = [];
    this.groundSprites = [];
    void this.audio?.close();
    this.audio = null;
  };
}
