import Phaser from "phaser";
import { h } from "../../app/dom";
import { createAudioContext } from "../../core/audio/unlock";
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
} from "./logic";
import type {
  CheatAction,
  CheatToggle,
  GtaEvent,
  InputState,
  MissionDef,
  SfxName,
  ShopId,
} from "./logic";
import { MiniGtaSession } from "./session";

const TEXT_COLOR = "#e2e8f0";
const WANTED_COLOR = "#facc15";

function hexColor(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16) || 0x94a3b8;
}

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
 * Mini GTA - Phaser city view and input. The rules live in `logic.ts`; the
 * shared GameShell owns the HUD chips and the help/cheats/shop/result dialogs.
 */
export class MiniGtaScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: MiniGtaSession;

  private cityLayer!: Phaser.GameObjects.Graphics;
  private actorLayer!: Phaser.GameObjects.Graphics;
  private minimap!: Phaser.GameObjects.Graphics;
  private toastText!: Phaser.GameObjects.Text;
  private markerLabel!: Phaser.GameObjects.Text;
  private staticLabels: Phaser.GameObjects.Text[] = [];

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
    super("mini-gta");
    this.shell = shell;
    this.session = new MiniGtaSession();
  }

  private get state(): MiniGtaSession["state"] {
    return this.session.state;
  }

  create(): void {
    this.active = true;
    this.staticLabels = [];
    this.cameras.main.setBackgroundColor("#0b1120");
    this.cameras.main.setBounds(0, 0, WW, WH);

    this.cityLayer = this.add.graphics().setDepth(0);
    this.actorLayer = this.add.graphics().setDepth(10);
    this.minimap = this.add.graphics().setDepth(50).setScrollFactor(0);
    this.markerLabel = this.add
      .text(0, 0, "", {
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
        fontSize: "12px",
        color: TEXT_COLOR,
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setDepth(20);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
        fontSize: "13px",
        color: TEXT_COLOR,
        fontStyle: "bold",
        backgroundColor: "#151d38",
        padding: { x: 10, y: 6 },
      })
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
      title: "How to play - Mini GTA",
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  openCheats(): void {
    this.shell.hideDialog("help");
    const grid = h("div", { class: "shell-cheats" });
    const action = (label: string, run: () => void, keepOpen = true): void => {
      const button = h("button", { class: "shell-button", type: "button" }, label);
      button.addEventListener("click", () => {
        run();
        if (keepOpen) this.openCheats();
      });
      grid.append(button);
    };
    const onOff = (value: boolean): string => (value ? "ON" : "OFF");

    for (const [key, label] of CHEAT_TOGGLES) {
      action(`${label}: ${onOff(this.state.cheats[key])}`, () => {
        this.session.toggleCheat(key as CheatToggle);
      });
    }
    for (const [key, label] of CHEAT_ACTIONS) {
      action(label, () => {
        this.session.runCheatAction(key as CheatAction);
        this.updateHud();
      });
    }
    action(`Sound: ${onOff(!this.muted)}`, () => {
      this.muted = !this.muted;
    });
    action("Quick save", () => {
      this.showToast(this.session.save() ? "Progress saved." : "Save failed.");
    });
    action("Quick load", () => {
      const ok = this.session.load();
      this.showToast(ok ? "Progress loaded." : "No save yet.");
      this.updateHud();
    });
    action("Hint", () => this.showHint());

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Sandbox toggles. Best times are still recorded per level.",
        }),
        grid,
      ),
    });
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
    if (alpha <= 0) this.toastText.setVisible(false).setAlpha(0);
    else this.toastText.setAlpha(alpha);
  }

  private positionToast(): void {
    if (!this.toastText) return;
    this.toastText.setPosition(this.scale.width / 2, this.scale.height - 118);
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

  private addLabel(x: number, y: number, text: string, color = "#ffffffdd", size = 11): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
        fontSize: `${size}px`,
        color,
        fontStyle: "bold",
      })
      .setOrigin(0.5, 1)
      .setDepth(2);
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
    bands.forEach(([y0, y1], index) => {
      const style = DISTRICTS[index] ?? DISTRICTS[0];
      g.fillStyle(hexColor(style?.g ?? "#4a4a41"), 1);
      g.fillRect(0, y0, WW, y1 - y0);
    });

    g.fillStyle(0x34353b, 1);
    for (const c of RX) g.fillRect(c * T, 0, T, WH);
    for (const r of RY) g.fillRect(0, r * T, WW, T);

    g.lineStyle(2, 0xd8b13c, 0.35);
    for (const c of RX) {
      const x = c * T + T / 2;
      for (let y = 0; y < WH; y += 30) g.lineBetween(x, y, x, y + 16);
    }
    for (const r of RY) {
      const y = r * T + T / 2;
      for (let x = 0; x < WW; x += 30) g.lineBetween(x, y, x + 16, y);
    }

    for (const b of this.state.city.buildings) {
      if (b.park) {
        g.fillStyle(hexColor(b.c), 1);
        g.fillRoundedRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4, 8);
        g.fillStyle(0x1f4429, 1);
        g.fillCircle(b.x + b.w * 0.3, b.y + b.h * 0.4, 12);
        g.fillCircle(b.x + b.w * 0.7, b.y + b.h * 0.65, 15);
      } else {
        g.fillStyle(hexColor(b.c), 1);
        g.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
        g.lineStyle(2, 0x000000, 0.4);
        g.strokeRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
        if (b.bo) {
          g.fillStyle(hexColor(b.bo), 0.4);
          g.fillRect(b.x + 9, b.y + 9, b.w - 18, b.h - 18);
        }
      }
      if (b.label) this.addLabel(b.x + b.w / 2, b.y + b.h - 6, b.label);
    }

    const tags: Record<string, string> = { ammo: "A", wheels: "V", mart: "M" };
    for (const key of Object.keys(tags)) {
      const poi = this.state.city.pois[key];
      const tag = tags[key];
      if (!poi || !tag) continue;
      g.fillStyle(hexColor(poi.c), 1);
      g.fillRoundedRect(poi.dx - 7, poi.dy - 7, 14, 14, 3);
      g.lineStyle(2, 0xffffff, 0.8);
      g.strokeRoundedRect(poi.dx - 7, poi.dy - 7, 14, 14, 3);
      this.addLabel(poi.dx, poi.dy + 5, tag, "#ffffff", 11);
    }

    g.lineStyle(4, 0xffffff, 0.13);
    g.strokeRect(2, 2, WW - 4, WH - 4);
  }

  private renderFrame(): void {
    const g = this.actorLayer;
    const st = this.state;
    g.clear();
    this.markerLabel.setVisible(false);

    for (const p of st.pickups) {
      if (!p.on) continue;
      g.fillStyle(0x22c55e, 1);
      g.fillCircle(p.x, p.y, 8);
      g.lineStyle(2, 0x14532d, 1);
      g.strokeCircle(p.x, p.y, 8);
    }

    for (const v of st.vehs) {
      if (v.dead) continue;
      g.save();
      g.translateCanvas(v.x, v.y);
      g.rotateCanvas(v.ang);
      g.fillStyle(hexColor(v.spec.col), 1);
      g.fillRoundedRect(-v.spec.w / 2, -v.spec.h / 2, v.spec.w, v.spec.h, 4);
      g.lineStyle(2, 0x000000, 0.55);
      g.strokeRoundedRect(-v.spec.w / 2, -v.spec.h / 2, v.spec.w, v.spec.h, 4);
      g.fillStyle(0x000000, 0.26);
      g.fillRect(-v.spec.w / 2 + 5, -v.spec.h / 2 + 3, v.spec.w - 10, v.spec.h - 6);
      g.restore();
      if (v.hp < v.spec.hp) {
        const y = v.y - v.spec.h / 2 - 10;
        g.fillStyle(0x334155, 1);
        g.fillRect(v.x - 16, y, 32, 4);
        g.fillStyle(0xf87171, 1);
        g.fillRect(v.x - 16, y, Math.max(0, (32 * v.hp) / v.spec.hp), 4);
      }
    }

    for (const n of st.npcs) {
      const color = n.kind === "cop" ? "#3b82f6" : n.kind === "gang" ? "#ea580c" : (n.col ?? "#e2e8f0");
      g.fillStyle(hexColor(color), 1);
      g.fillCircle(n.x, n.y, n.kind === "civ" ? 7 : 8);
      g.lineStyle(2, 0x0b1020, 1);
      g.strokeCircle(n.x, n.y, n.kind === "civ" ? 7 : 8);
    }

    if (!st.car) {
      g.fillStyle(0xf8fafc, 1);
      g.fillCircle(st.px, st.py, 9);
      g.lineStyle(2.5, 0x0f172a, 1);
      g.strokeCircle(st.px, st.py, 9);
      g.lineStyle(3.5, 0x0f172a, 1);
      g.lineBetween(st.px, st.py, st.px + st.dirX * 15, st.py + st.dirY * 15);
    }

    for (const b of st.bullets) {
      g.fillStyle(b.who === "p" ? 0xfde047 : 0xfb923c, 1);
      g.fillRect(b.x - 2, b.y - 2, 4, 4);
    }

    for (const f of st.fxs) {
      const progress = f.t / f.dur;
      g.lineStyle(3, hexColor(f.c), Math.max(0, 1 - progress));
      g.strokeCircle(f.x, f.y, f.r * (0.3 + 0.7 * progress));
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
    const color = st.mission ? WANTED_COLOR : st.side ? "#4ade80" : WANTED_COLOR;
    const pulse = 5 + Math.sin(st.time * 5) * 2.5;
    g.lineStyle(3, hexColor(color), 0.9);
    g.strokeCircle(point.x, point.y, 17);
    g.fillStyle(hexColor(color), 1);
    g.fillCircle(point.x, point.y, pulse);
    if (st.time < st.hintUntil) {
      g.lineStyle(2, hexColor(color), 0.5 + Math.sin(st.time * 8) * 0.3);
      g.strokeCircle(point.x, point.y, 26 + Math.sin(st.time * 6) * 4);
    }
    const label = st.mission
      ? (st.mission.d.steps[st.mission.si]?.t ?? "JOB")
      : st.side
        ? (sidePoint(st)?.label ?? "SIDE")
        : "JOB";
    this.markerLabel
      .setVisible(true)
      .setPosition(point.x, point.y - 26)
      .setColor(color)
      .setText(label.length > 40 ? `${label.slice(0, 38)}\u2026` : label);
  }

  private drawMinimap(): void {
    const g = this.minimap;
    const { x, y, w, h } = this.minimapRect;
    const scale = w / WW;
    const st = this.state;
    g.clear();
    g.fillStyle(0x0b1020, 0.86);
    g.fillRoundedRect(x - 4, y - 4, w + 8, h + 8, 8);
    g.lineStyle(1, 0xffffff, 0.2);
    g.strokeRoundedRect(x - 4, y - 4, w + 8, h + 8, 8);

    const bands: [number, number][] = [
      [0, 11 * T],
      [11 * T, 25 * T],
      [25 * T, WH],
    ];
    bands.forEach(([y0, y1], index) => {
      const style = DISTRICTS[index] ?? DISTRICTS[0];
      g.fillStyle(hexColor(style?.g ?? "#4a4a41"), 0.55);
      g.fillRect(x, y + y0 * scale, w, (y1 - y0) * scale);
    });
    g.lineStyle(1, 0x3d4a63, 1);
    for (const c of RX) g.lineBetween(x + c * T * scale, y, x + c * T * scale, y + h);
    for (const r of RY) g.lineBetween(x, y + r * T * scale, x + w, y + r * T * scale);

    for (const key of Object.keys(POI_DEFS)) {
      const poi = st.city.pois[key];
      if (!poi) continue;
      g.fillStyle(hexColor(poi.c), 1);
      g.fillRect(x + poi.x * T * scale - 2, y + poi.y * T * scale - 2, 5, 5);
    }

    for (const n of st.npcs) {
      if (n.kind !== "cop") continue;
      g.fillStyle(0xef4444, 1);
      g.fillCircle(x + n.x * scale, y + n.y * scale, 2);
    }
    const marker = this.markerPoint();
    if (marker) {
      g.fillStyle(0xfacc15, 1);
      g.fillCircle(x + marker.x * scale, y + marker.y * scale, 4);
    }
    g.fillStyle(0xffffff, 1);
    g.fillCircle(x + st.px * scale, y + st.py * scale, 3.5);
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
    cam.scrollX += (tx - cam.scrollX) * 0.2;
    cam.scrollY += (ty - cam.scrollY) * 0.2;
  }

  /* ------------------------------------------------------------------ */
  /* Layout & cleanup                                                    */
  /* ------------------------------------------------------------------ */

  private readonly handleResize = (): void => {
    const cam = this.cameras.main;
    const zoom = clamp(Math.min(this.scale.width / CAMW, this.scale.height / CAMH), 0.5, 1.8);
    cam.setZoom(zoom);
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
      this.cityLayer,
      this.actorLayer,
      this.markerLabel,
      ...this.staticLabels,
    ];
    const ui: Phaser.GameObjects.GameObject[] = [this.minimap, this.toastText];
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
    void this.audio?.close();
    this.audio = null;
  };
}
