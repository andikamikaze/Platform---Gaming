/*
 * Phaser view for Little Detective. Every rule, case and score lives in
 * logic.ts / case.ts / session.ts; this file only draws the case file as a
 * retro OS window - teal dithered desktop, silver chrome, navy title bars,
 * paper wells, chunky pixel suspect portraits and stamped clue documents -
 * and turns pointer, keyboard and touch-pad input into legacy actions.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  CAMPAIGN_LEVELS,
  type CaseFile,
  type EvidenceItem,
  type Hotspot,
  type MapClue,
  type MotiveNode,
  type Suspect,
} from "./case";
import { STAGES, STAGE_IDS, formatTime, type DeductionId, type StageId, type StageMeta } from "./logic";
import { suspectPortrait } from "./portraits";
import { DetectiveSession, type Banner, type CaseResult, type CheatKey, type StageStatus } from "./session";

const C = cartridge("little-detective");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  paperShade: MIX.silverLight,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  accent: C.accent,
  reward: C.reward,
  rival: C.rival,
  danger: C.danger,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  olive: VGA.olive,
  oliveDeep: MIX.deepOlive,
  maroon: VGA.maroon,
  maroonDeep: MIX.deepMaroon,
  warn: VGA.olive,
  warnLight: VGA.yellow,
  gray: VGA.gray,
} as const;

const HEADER_H = 46;
const DESKTOP_KEY = "little-detective-desktop";

/** Magnifier emblem stamped into the title bar. */
const TITLE_ICON: readonly string[] = [
  ".#####..",
  "#.....#.",
  "#.....#.",
  "#.....#.",
  ".#####..",
  "....##..",
  ".....##.",
  "......##",
];

/** Dither tints for floor-plan rooms whose data colour snaps to paper. */
const ROOM_TINTS: readonly number[] = [
  VGA.cyan,
  VGA.green,
  VGA.yellow,
  VGA.magenta,
  VGA.olive,
  VGA.teal,
  VGA.maroon,
  VGA.navy,
];

const STATUS_LABEL: Record<string, string> = {
  locked: "Locked",
  available: "Available",
  "in-progress": "In Progress",
  completed: "Completed",
  confirmed: "Confirmed",
  incorrect: "Incorrect",
  cleared: "Cleared",
  suspect: "Suspect",
};

interface TextOptions {
  size?: PixelTextSize;
  color?: number;
  bold?: boolean;
  wrap?: number;
  align?: "left" | "center" | "right";
  display?: boolean;
}

interface ButtonOptions {
  small?: boolean;
  height?: number;
  primary?: boolean;
  disabled?: boolean;
}

interface NoteEntry {
  text: string;
  color?: number;
  bold?: boolean;
}

export interface LittleDetectiveSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class LittleDetectiveScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: LittleDetectiveSceneHooks;
  private readonly session: DetectiveSession;

  private content: Phaser.GameObjects.Container | null = null;
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private bodyG: Phaser.GameObjects.Graphics | null = null;
  private headerG: Phaser.GameObjects.Graphics | null = null;
  private headerHit: Phaser.GameObjects.Rectangle | null = null;
  private scrollG: Phaser.GameObjects.Graphics | null = null;
  private headerTitle: Phaser.GameObjects.Text | null = null;
  private headerSub: Phaser.GameObjects.Text | null = null;

  private cursorY = 0;
  private contentLeft = 12;
  private contentWidth = 600;
  private contentHeight = 0;
  private scrollY = 0;
  private tickAccum = 0;
  private activeSuspect: string | null = null;
  private whereDetail: string | null = null;
  private evidenceTab: "stage" | "pairs" = "stage";
  private lastViewKey = "";
  private lastBannerKey = "";

  constructor(shell: GameShell, hooks: LittleDetectiveSceneHooks) {
    super("little-detective");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new DetectiveSession({
      onChange: () => this.render(),
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.input.mouse?.disableContextMenu();

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-2);
    this.bodyG = this.add.graphics().setDepth(-1);
    this.headerG = this.add.graphics().setDepth(5);
    this.headerHit = this.add
      .rectangle(0, 0, this.scale.width, HEADER_H, VGA.black, 0.001)
      .setOrigin(0)
      .setDepth(5)
      .setInteractive();
    this.headerTitle = this.add
      .text(26, 6, "", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setDepth(6);
    this.headerSub = this.add
      .text(26, 28, "", pixelTextStyle(12, hex(COL.paperShade)))
      .setDepth(6);

    this.content = this.add.container(0, HEADER_H);
    this.scrollG = this.add.graphics().setDepth(4);

    this.bindInput();
    this.render();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["up", "down", "left", "right", "hint", "back", "confirm"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.activeSuspect = null;
    this.whereDetail = null;
    this.session.restart();
    this.render();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.activeSuspect = null;
    this.whereDetail = null;
    this.session.newGame();
    this.render();
  }

  nextLevel(): void {
    this.activeSuspect = null;
    this.whereDetail = null;
    this.session.dispatch({ t: "next" });
  }

  retryLevel(): void {
    this.activeSuspect = null;
    this.whereDetail = null;
    this.session.dispatch({ t: "retry" });
  }

  /** Loads an arbitrary case for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.activeSuspect = null;
    this.whereDetail = null;
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.render();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: "Jumps are practice runs: no progress or bests are saved.",
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  /* -------------------------------- cheats ------------------------------- */

  get cheatFlags() {
    return this.session.state.cheats;
  }

  get phase(): string {
    return this.session.state.phase;
  }

  get activeStageId(): StageId | null {
    return this.session.state.activeStage;
  }

  toggleCheat(key: CheatKey): void {
    this.session.dispatch({ t: "cheat", key });
  }

  cheatCollect(): void {
    this.session.dispatch({ t: "cheat-collect" });
  }

  cheatAutofill(): void {
    this.session.dispatch({ t: "cheat-autofill" });
    if (this.session.state.activeStage === "where") this.whereDetail = this.session.caseFile.map.answerRoom;
    this.render();
  }

  cheatSolve(): void {
    this.session.dispatch({ t: "cheat-solve" });
  }

  giveHint(): void {
    this.session.dispatch({ t: "hint", text: this.hintText() });
  }

  private hintText(): string {
    const state = this.session.state;
    const caseFile = this.session.caseFile;
    if (state.phase === "brief") return "Open the Detective Board to start the case.";
    if (state.phase === "result") return state.result?.ok ? "Take the next case." : "Try the case again.";
    if (state.view === "hub") {
      const next = STAGES.find((stage) => {
        const status = state.stages[stage.id].status;
        return status === "available" || status === "incorrect" || status === "in-progress";
      });
      return next ? `Next lead: ${next.label} - ${next.title}.` : "All stages are done; confirm your deductions.";
    }
    switch (state.activeStage) {
      case "where": {
        if (!state.positionsOk) {
          return "Each suspect's statement names a room zone and a mark. Place all four, then check positions.";
        }
        if (state.mapPickedClues.length < 2) {
          return `Two of the five clues actually name the ${caseFile.map.rooms.find((room) => room.id === caseFile.map.answerRoom)?.zone ?? "scene"}. Pick those.`;
        }
        return "Now open the matching room on the map and mark it as the crime location.";
      }
      case "what":
        return "Tap the pulsing objects. The broken clock opens WHEN early and the hidden note opens WHY.";
      case "when":
        return "Order the events from earliest to latest; the times on the cards are the clue.";
      case "who":
        return "Ask every question, then clear the three whose alibis the camera confirms.";
      case "how":
        return "Exactly one suspect/method cell is Y; every other cell is N. The trace rule names the suspect.";
      case "why":
        return "Connect trace to person, person to motive, and the personal item to motive.";
      case "final":
        return "Every deduction must be confirmed and linked to evidence before the accusation.";
      default:
        return "Open a stage from the Detective Board.";
    }
  }

  /* ------------------------------ input ---------------------------------- */

  private bindInput(): void {
    this.input.on("wheel", this.onWheel, this);
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown", this.onKey, this);
    keyboard?.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.off("wheel", this.onWheel, this);
      this.input.keyboard?.off("keydown", this.onKey, this);
    });
  }

  private handleResize(): void {
    this.render();
  }

  private onWheel(
    _pointer: Phaser.Input.Pointer,
    _objects: Phaser.GameObjects.GameObject[],
    _dx: number,
    dy: number,
  ): void {
    this.scrollBy(dy * 0.6);
  }

  private onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (this.shell.isDialogOpen()) return;
    const key = event.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;

    if (lower === "h" || key === "?") {
      event.preventDefault();
      this.hooks.onHelp();
      return;
    }
    if (lower === "c") {
      event.preventDefault();
      this.hooks.onCheats();
      return;
    }
    if (lower === "r") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (key === "Backspace") {
      event.preventDefault();
      this.goBack();
      return;
    }
    if (key === "ArrowUp") {
      event.preventDefault();
      this.scrollBy(-90);
      return;
    }
    if (key === "ArrowDown") {
      event.preventDefault();
      this.scrollBy(90);
      return;
    }
    if (key >= "1" && key <= "7") {
      event.preventDefault();
      this.openStageByNumber(Number(key));
      return;
    }
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      this.contextConfirm();
    }
  }

  update(_time: number, delta: number): void {
    if (!this.shell.isPaused() && !this.shell.isDialogOpen()) {
      this.tickAccum += delta;
      while (this.tickAccum >= 1000) {
        this.tickAccum -= 1000;
        this.session.tick();
      }
    } else {
      this.tickAccum = 0;
    }

    if (this.shell.consumePress(0, "up")) {
      if (!this.shell.isDialogOpen()) this.scrollBy(-90);
    }
    if (this.shell.consumePress(0, "down")) {
      if (!this.shell.isDialogOpen()) this.scrollBy(90);
    }
    if (this.shell.consumePress(0, "hint")) {
      if (!this.shell.isDialogOpen()) this.giveHint();
    }
    if (this.shell.consumePress(0, "back")) {
      if (!this.shell.isDialogOpen()) this.goBack();
    }
    if (this.shell.consumePress(0, "confirm")) {
      if (!this.shell.isDialogOpen()) this.contextConfirm();
    }
    // The pad may hold a direction; repeat while held for smooth scrolling.
    if (!this.shell.isDialogOpen()) {
      if (this.shell.isControlDown(0, "up")) this.scrollBy(-4);
      if (this.shell.isControlDown(0, "down")) this.scrollBy(4);
    }
  }

  private goBack(): void {
    const state = this.session.state;
    if (state.phase !== "play") return;
    if (state.view !== "hub") this.session.dispatch({ t: "back" });
  }

  private contextConfirm(): void {
    const state = this.session.state;
    if (state.phase === "brief") {
      this.session.dispatch({ t: "begin" });
      return;
    }
    if (state.phase === "result") {
      if (state.result?.ok) this.nextLevel();
      else this.retryLevel();
      return;
    }
    if (state.view !== "stage") return;
    switch (state.activeStage) {
      case "how":
        this.session.dispatch({ t: "grid-check" });
        break;
      case "why":
        this.session.dispatch({ t: "motive-check" });
        break;
      case "when":
        if (state.timelineOrder.length === 4) this.session.dispatch({ t: "timeline-submit" });
        break;
      case "final":
        if (state.finalPick) this.session.dispatch({ t: "final-close", sid: state.finalPick });
        break;
      default:
        break;
    }
  }

  private openStageByNumber(number: number): void {
    const stage = STAGES[number - 1];
    if (!stage) return;
    const status = this.session.state.stages[stage.id].status;
    if (status === "locked") return;
    this.session.dispatch({ t: "stage-open", id: stage.id });
  }

  /* ----------------------------- scrolling ------------------------------- */

  private viewportHeight(): number {
    return Math.max(120, this.scale.height - HEADER_H - 6);
  }

  private scrollBy(delta: number): void {
    this.scrollY = Math.max(0, Math.min(this.scrollY + delta, Math.max(0, this.contentHeight - this.viewportHeight())));
    this.content?.setPosition(0, HEADER_H - this.scrollY);
    this.drawScrollbar();
  }

  private clampScroll(): void {
    this.scrollY = Math.max(0, Math.min(this.scrollY, Math.max(0, this.contentHeight - this.viewportHeight())));
  }

  /** Right-hand scrollbar: a sunken track with a raised thumb, no drag. */
  private drawScrollbar(): void {
    const g = this.scrollG;
    if (!g) return;
    g.clear();
    const width = this.scale.width;
    const height = this.scale.height;
    const view = this.viewportHeight();
    const total = this.contentHeight;
    if (total <= view + 1) return;

    const trackX = width - 14;
    const trackY = HEADER_H + 12;
    const trackH = Math.max(20, height - HEADER_H - 24);
    wellRect(g, trackX, trackY, 6, trackH, COL.frame, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    const thumbH = Math.max(24, Math.floor(trackH * (view / total)));
    const maxScroll = total - view;
    const t = maxScroll > 0 ? this.scrollY / maxScroll : 0;
    const thumbY = trackY + Math.round((trackH - thumbH) * t);
    bevelRect(g, trackX, thumbY, 6, thumbH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    pixelRect(g, trackX + 2, thumbY + 3, 2, Math.max(2, thumbH - 6), COL.gray);
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    const content = this.content;
    if (!content) return;
    content.removeAll(true);
    this.cursorY = 10;
    this.contentLeft = 12;
    this.contentWidth = Math.max(200, this.scale.width - 26);

    this.desktop?.setPosition(0, 0).setSize(this.scale.width, this.scale.height);
    this.drawBody();

    const state = this.session.state;
    const caseFile = this.session.caseFile;
    const viewKey = `${state.phase}|${state.view}|${state.activeStage ?? ""}|${state.levelNum}`;
    if (viewKey !== this.lastViewKey) {
      this.lastViewKey = viewKey;
      this.scrollY = 0;
    }
    const bannerKey = state.banner ? `${state.banner.tag}|${state.banner.text}` : "";
    if (bannerKey !== this.lastBannerKey) {
      this.lastBannerKey = bannerKey;
      if (bannerKey) this.scrollY = 0;
    }

    this.layoutHeader(caseFile);
    this.renderHudStrip();

    if (state.banner) this.renderBanner(state.banner);
    if (state.phase === "brief") {
      this.renderBrief(caseFile);
    } else if (state.phase === "play") {
      if (state.view === "evidence") this.renderEvidence(caseFile);
      else if (state.view === "stage" && state.activeStage) this.renderStage(state.activeStage, caseFile);
      else this.renderHub(caseFile);
    } else {
      this.renderResult(caseFile);
      this.renderHub(caseFile);
    }

    this.contentHeight = this.cursorY + 16;
    this.clampScroll();
    content.setPosition(0, HEADER_H - this.scrollY);
    this.updateHud();
    this.drawScrollbar();
  }

  private drawHeader(): void {
    const g = this.headerG;
    if (!g) return;
    const width = this.scale.width;
    g.clear();
    pixelRect(g, 0, 0, width, 24, COL.title);
    pixelRect(g, 0, 24, width, 2, COL.titleDeep);
    pixelRect(g, 0, 26, width, 1, COL.frameLight);
    pixelRect(g, 0, 27, width, HEADER_H - 27, COL.frame);
    pixelRect(g, 0, HEADER_H - 2, width, 1, COL.frameDark);
    pixelRect(g, 0, HEADER_H - 1, width, 1, COL.frameLight);
    stampSprite(g, TITLE_ICON, { "#": COL.titleInk }, 14, 12, 2);

    this.headerHit?.setSize(width, HEADER_H);
    const input = this.headerHit?.input;
    if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(width, HEADER_H);
  }

  private drawBody(): void {
    const g = this.bodyG;
    if (!g) return;
    const width = this.scale.width;
    const height = this.scale.height;
    g.clear();
    bevelRect(g, 0, HEADER_H, width, height - HEADER_H + 8, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    wellRect(g, 6, HEADER_H + 6, width - 12, height - HEADER_H + 2, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private layoutHeader(caseFile: CaseFile): void {
    this.drawHeader();
    const width = this.scale.width;
    const title = width < 480 ? caseFile.map.caseNo : `${caseFile.map.caseNo} · ${caseFile.title}`;
    this.headerTitle?.setText(title.toUpperCase());
    const state = this.session.state;
    const stage = state.activeStage ? STAGES.find((entry) => entry.id === state.activeStage) : undefined;
    const place = state.view === "evidence" ? "Evidence Board" : stage ? `${stage.n} ${stage.label}` : "Detective Board";
    const status = this.statusText();
    const sub =
      width < 340
        ? status
        : width < 480
          ? `${place} · ${status}`
          : `Level ${state.levelNum}${state.levelNum > CAMPAIGN_LEVELS ? " (endless)" : `/${CAMPAIGN_LEVELS}`} · ${place} · ${status}`;
    this.headerSub?.setText(sub.toUpperCase());
  }

  /** Four VT323 counter wells: level, confirmed stages, evidence and clock. */
  private renderHudStrip(): void {
    const state = this.session.state;
    const confirmed = STAGE_IDS.filter((id) => state.stages[id].status === "confirmed").length;
    const cells: Array<[string, string]> = [
      ["LEVEL", state.levelNum > CAMPAIGN_LEVELS ? `E${state.levelNum}` : String(state.levelNum)],
      ["STAGES", `${confirmed}/6`],
      ["EVID", `${state.found.length}/8`],
      ["TIME", formatTime(state.timeLeft)],
    ];
    const gap = 4;
    const wellW = Math.floor((this.contentWidth - gap * 3) / 4);
    const wellH = 48;
    const x0 = this.contentLeft;
    const y = this.cursorY;
    const g = this.add.graphics();
    for (let index = 0; index < cells.length; index += 1) {
      const x = x0 + index * (wellW + gap);
      wellRect(g, x, y, wellW, wellH, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      pixelRect(g, x + 2, y + 2, wellW - 4, 1, COL.paperShade);
    }
    this.content?.add(g);
    cells.forEach(([label, value], index) => {
      const x = x0 + index * (wellW + gap);
      this.addText(label, { size: 12, bold: true, color: COL.muted }, x + 6, y + 2);
      this.addText(value, { size: 24, display: true, color: COL.ink }, x + 6, y + 17);
    });
    this.cursorY = y + wellH + 8;
  }

  private updateHud(): void {
    const state = this.session.state;
    const confirmed = STAGE_IDS.filter((id) => state.stages[id].status === "confirmed").length;
    this.shell.setChip("level", state.levelNum > CAMPAIGN_LEVELS ? `Endless ${state.levelNum}` : String(state.levelNum));
    this.shell.setChip("progress", `${confirmed}/6`);
    this.shell.setChip("evidence", `${state.found.length}/8`);
    this.shell.setChip("score", String(state.score));
    this.shell.setChip("best", this.session.bestScore > 0 ? String(this.session.bestScore) : "—");
    this.shell.setChip("time", `${formatTime(state.timeLeft)}${state.cheats.freeze ? " *" : ""}`);
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const state = this.session.state;
    if (state.phase === "brief") return "Briefing";
    if (state.phase === "result") return state.result?.ok ? "Case solved" : "Case failed";
    if (state.phase === "final") return "Match over";
    if (state.view === "evidence") return "Evidence Board";
    if (state.view === "stage" && state.activeStage) {
      return STATUS_LABEL[state.stages[state.activeStage].status] ?? "Investigating";
    }
    return "Investigating";
  }

  private statusColor(status: string): number {
    switch (status) {
      case "confirmed":
        return COL.ok;
      case "completed":
        return COL.warn;
      case "incorrect":
        return COL.danger;
      case "in-progress":
        return COL.accent;
      case "available":
        return COL.title;
      case "suspect":
        return COL.maroon;
      case "cleared":
        return COL.ok;
      default:
        return COL.gray;
    }
  }

  /* --------------------------- layout helpers ---------------------------- */

  private addText(
    text: string,
    options: TextOptions = {},
    x = this.contentLeft,
    y = this.cursorY,
  ): Phaser.GameObjects.Text {
    const style = pixelTextStyle(options.size ?? 12, hex(options.color ?? COL.ink), {
      family: options.display ? "display" : "ui",
      bold: options.bold,
    });
    if (options.wrap) style.wordWrap = { width: Math.max(20, Math.round(options.wrap)) };
    style.align = options.align ?? "left";
    const node = this.add.text(Math.round(x), Math.round(y), text, style);
    this.content?.add(node);
    return node;
  }

  private heading(text: string): void {
    this.cursorY += 7;
    const x = this.contentLeft;
    const y = this.cursorY;
    const width = this.contentWidth;
    const label = this.add.text(x + 12, y + 5, text.toUpperCase(), {
      ...pixelTextStyle(12, hex(COL.titleInk), { bold: true }),
      wordWrap: { width: width - 24 },
    });
    const barH = Math.max(22, label.height + 10);
    const g = this.add.graphics();
    bevelRect(g, x, y, width, barH, {
      fill: COL.title,
      light: VGA.blue,
      dark: COL.titleDeep,
      thickness: 2,
    });
    pixelRect(g, x + 4, y + 4, 4, barH - 8, COL.accent);
    pixelRect(g, x + 4, y + barH - 6, width - 8, 1, COL.titleDeep);
    this.content?.add(g);
    this.content?.add(label);
    this.cursorY = y + barH + 5;
  }

  private subhead(text: string): void {
    this.cursorY += 3;
    const node = this.addText(text.toUpperCase(), { size: 12, bold: true, color: COL.title }, this.contentLeft + 2);
    const g = this.add.graphics();
    pixelRect(g, this.contentLeft, node.y + node.height + 2, this.contentWidth, 1, COL.frameDark);
    pixelRect(g, this.contentLeft, node.y + node.height + 3, this.contentWidth, 1, COL.frameLight);
    this.content?.add(g);
    this.cursorY = node.y + node.height + 7;
  }

  private body(text: string, color: number = COL.ink): void {
    const node = this.addText(text, { size: 12, color, wrap: this.contentWidth - 8 }, this.contentLeft + 4);
    this.cursorY = node.y + node.height + 4;
  }

  private note(text: string, color: number = COL.muted): void {
    const node = this.addText(text, { size: 12, color, wrap: this.contentWidth - 8 }, this.contentLeft + 4);
    this.cursorY = node.y + node.height + 3;
  }

  private gap(amount = 6): void {
    this.cursorY += amount;
  }

  private divider(): void {
    const g = this.add.graphics();
    pixelRect(g, this.contentLeft, this.cursorY, this.contentWidth, 1, COL.frameDark);
    pixelRect(g, this.contentLeft, this.cursorY + 1, this.contentWidth, 1, COL.frameLight);
    this.content?.add(g);
    this.cursorY += 8;
  }

  private buttonAt(
    x: number,
    y: number,
    width: number,
    label: string,
    onClick: () => void,
    options: ButtonOptions = {},
  ): number {
    const disabled = options.disabled ?? false;
    const primary = options.primary ?? false;
    const text = this.add.text(0, 0, label, {
      ...pixelTextStyle(options.small ? 12 : 14, hex(disabled ? COL.gray : primary ? COL.titleInk : COL.ink), {
        bold: true,
      }),
      wordWrap: { width: Math.max(32, Math.round(width) - 16) },
    });
    const height = Math.max(options.height ?? (options.small ? 28 : 32), text.height + 12);
    const g = this.add.graphics();
    const draw = (hover: boolean): void => {
      g.clear();
      const face = primary ? (hover ? VGA.blue : COL.title) : hover ? COL.paperShade : COL.frame;
      const light = primary ? VGA.blue : COL.frameLight;
      const dark = primary ? COL.titleDeep : COL.frameDark;
      bevelRect(g, x, y, width, height, { fill: face, light, dark, thickness: 2 });
      if (!primary) pixelRect(g, x + 3, y + 3, width - 6, 1, COL.frameLight);
    };
    draw(false);
    text.setPosition(x + 8, y + Math.round((height - text.height) / 2));
    if (disabled) text.setShadow(1, 1, "#ffffff", 0, false, true);
    this.content?.add(g);
    this.content?.add(text);
    if (!disabled) {
      const hit = this.add
        .rectangle(x + width / 2, y + height / 2, width, height, VGA.black, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", onClick);
      hit.on("pointerover", () => draw(true));
      hit.on("pointerout", () => draw(false));
      this.content?.add(hit);
    }
    return height;
  }

  private button(label: string, onClick: () => void, options: ButtonOptions = {}): void {
    const height = this.buttonAt(this.contentLeft, this.cursorY, this.contentWidth, label, onClick, options);
    this.cursorY += height + 5;
  }

  private buttonRow(
    items: { label: string; onClick: () => void; disabled?: boolean; primary?: boolean }[],
  ): void {
    if (items.length === 0) return;
    const gap = 4;
    const width = Math.floor((this.contentWidth - gap * (items.length - 1)) / items.length);
    const y = this.cursorY;
    let tallest = 0;
    items.forEach((item, index) => {
      const height = this.buttonAt(this.contentLeft + index * (width + gap), y, width, item.label, item.onClick, {
        small: true,
        disabled: item.disabled,
        primary: item.primary,
      });
      tallest = Math.max(tallest, height);
    });
    this.cursorY = y + tallest + 5;
  }

  /* ------------------------------ shared bits ---------------------------- */

  private renderBanner(banner: Banner): void {
    const frame =
      banner.tag === "INCORRECT" ? COL.maroon : banner.tag === "SOLVED" || banner.tag === "CONFIRMED" ? COL.olive : COL.title;
    const x = this.contentLeft;
    const y = this.cursorY;
    const width = this.contentWidth;
    const text = this.add.text(x + 8, y + 22, banner.text, {
      ...pixelTextStyle(12, hex(COL.ink)),
      wordWrap: { width: width - 16 },
    });
    const height = text.height + 34;
    const g = this.add.graphics();
    hardShadow(g, x, y, width, height, 2);
    bevelRect(g, x, y, width, height, {
      fill: COL.paper,
      light: COL.frameLight,
      dark: frame,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, width - 4, 16, frame);
    ditherFill(g, x + 2, y + 18, width - 4, height - 20, COL.paper, COL.paperShade, DITHER.check25, 8);
    this.content?.add(g);
    this.content?.add(text);
    this.addText(banner.tag, { size: 12, bold: true, color: COL.titleInk }, x + 6, y + 3);
    this.cursorY = y + height + 3;
    this.button("Got it", () => this.session.dispatch({ t: "banner-x" }), { small: true, height: 26 });
    this.divider();
  }

  private renderBrief(caseFile: CaseFile): void {
    this.heading(`Level ${this.session.state.levelNum}: ${caseFile.title}`);
    this.portraitStrip(caseFile.suspects);
    this.body(caseFile.brief);
    this.body(`7 stages · 4 suspects · ${formatTime(caseFile.timeLimit)} on the clock.`, COL.muted);
    this.body(`Case file: ${caseFile.map.caseNo} · ${caseFile.map.stamp}`, COL.maroon);
    this.gap();
    this.button("Open Detective Board", () => this.session.dispatch({ t: "begin" }), { primary: true });
    this.button("How to play", () => this.hooks.onHelp(), { small: true });
  }

  private renderResult(caseFile: CaseFile): void {
    const result = this.session.state.result;
    if (!result) return;
    const culprit = caseFile.suspects.find((suspect) => suspect.id === caseFile.culpritId);
    this.heading(result.ok ? "Case solved" : "Case failed");
    if (result.ok) {
      this.body(`The culprit was ${culprit?.name ?? "unknown"} (${culprit?.trait ?? "?"}).`, COL.ink);
      this.body(`+${result.pts ?? 0} points (100 case + ${result.timeB ?? 0} time + 50 final).`, COL.muted);
    } else {
      this.body(result.reason ?? "The trail went cold.", COL.ink);
    }
    this.body(`Score: ${this.session.state.score} · Best: ${this.session.bestScore}`);
    if (this.session.state.cheated) this.note("Cheats were used this match.");
    this.gap();
    this.buttonRow([
      { label: "Replay", onClick: () => this.restartLevel() },
      {
        label: result.ok ? "Next level" : "Try again",
        primary: true,
        onClick: () => (result.ok ? this.nextLevel() : this.retryLevel()),
      },
    ]);
    this.divider();
  }

  private handleResult(result: CaseResult): void {
    this.time.delayedCall(260, () => {
      const state = this.session.state;
      if (this.shell.isDialogOpen("result")) this.shell.hideDialog("result");
      if (state.phase !== "result" || state.result !== result) return;
      const caseFile = this.session.caseFile;
      const culprit = caseFile.suspects.find((suspect) => suspect.id === caseFile.culpritId);
      this.shell.showDialog("result", {
        title: result.ok ? `Case closed: ${caseFile.title}` : `Case failed: ${caseFile.title}`,
        wide: true,
        body: result.ok
          ? `The culprit was ${culprit?.name ?? "unknown"} (${culprit?.trait ?? "?"}). +${result.pts ?? 0} points, score ${state.score}.`
          : `${result.reason ?? "The trail went cold."} Score ${state.score}.`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: result.ok ? "Next level" : "Try again",
            variant: "primary",
            onClick: () => (result.ok ? this.nextLevel() : this.retryLevel()),
          },
        ],
      });
    });
  }

  /* --------------------------- shared pixel widgets ---------------------- */

  /** Row of sunken portrait wells used on the briefing screen. */
  private portraitStrip(suspects: readonly Suspect[]): void {
    if (suspects.length === 0) return;
    const gap = 6;
    const well = Math.max(24, Math.min(44, Math.floor((this.contentWidth - gap * (suspects.length - 1)) / suspects.length)));
    const y = this.cursorY;
    const totalW = well * suspects.length + gap * (suspects.length - 1);
    const x0 = this.contentLeft + Math.floor((this.contentWidth - totalW) / 2);
    const g = this.add.graphics();
    suspects.forEach((suspect, index) => {
      const x = x0 + index * (well + gap);
      wellRect(g, x, y, well, well, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      const scale = Math.max(1, Math.floor((well - 8) / 16));
      const portrait = suspectPortrait(suspect.look, suspect.hue);
      stampSprite(g, portrait.rows, portrait.palette, x + Math.floor(well / 2), y + Math.floor(well / 2), scale);
    });
    this.content?.add(g);
    this.cursorY = y + well + 8;
  }

  /** Sunken ruled notebook well: binder holes, margin rule and typed lines. */
  private notebook(entries: NoteEntry[]): void {
    if (entries.length === 0) return;
    const x = this.contentLeft;
    const y = this.cursorY;
    const width = this.contentWidth;
    const pad = 8;
    const nodes = entries.map((entry) =>
      this.add.text(x + 18, 0, entry.text, {
        ...pixelTextStyle(12, hex(entry.color ?? COL.ink), { bold: entry.bold }),
        wordWrap: { width: width - 28 },
      }),
    );
    let lineY = y + pad;
    for (const node of nodes) {
      node.setPosition(x + 18, lineY);
      lineY += node.height + 4;
    }
    const height = lineY - y + pad - 4;
    const g = this.add.graphics();
    wellRect(g, x, y, width, height, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    for (const node of nodes) {
      pixelRect(g, x + 2, Math.round(node.y + node.height + 2), width - 4, 1, COL.paperShade);
    }
    pixelRect(g, x + 12, y + 2, 1, height - 4, COL.maroon);
    const holes = Math.max(1, Math.min(3, Math.floor((height - 8) / 14)));
    const spacing = (height - 16) / holes;
    for (let index = 0; index < holes; index += 1) {
      pixelEllipseOutline(g, x + 6, Math.round(y + 8 + spacing * (index + 0.5)), 2, 2, COL.frameDark, 1);
    }
    this.content?.add(g);
    for (const node of nodes) this.content?.add(node);
    this.cursorY = y + height + 6;
  }

  /* --------------------------------- hub --------------------------------- */

  private renderHub(caseFile: CaseFile): void {
    const state = this.session.state;
    const done = STAGE_IDS.filter((id) => state.stages[id].status === "confirmed").length;
    this.heading(caseFile.title);
    this.body(caseFile.brief);
    this.body(`${done} / 6 deductions confirmed · ${state.score} points · ${formatTime(state.timeLeft)} left`, COL.title);

    this.heading("Detective Board");
    for (const stage of STAGES) {
      const progress = state.stages[stage.id];
      const current = progress.status === "available" || progress.status === "in-progress" || progress.status === "incorrect";
      this.stageRow(stage, progress.status, current, () =>
        this.session.dispatch({ t: "stage-open", id: stage.id }),
      );
    }

    this.heading("Suspect Dossiers");
    const twoUp = this.contentWidth >= 360;
    const cardW = twoUp ? Math.floor((this.contentWidth - 6) / 2) : this.contentWidth;
    for (let index = 0; index < caseFile.suspects.length; index += twoUp ? 2 : 1) {
      const rowY = this.cursorY;
      let rowH = 0;
      for (let slot = 0; slot < (twoUp ? 2 : 1); slot += 1) {
        const suspect = caseFile.suspects[index + slot];
        if (!suspect) continue;
        const mark = state.whoMarks[suspect.id];
        const reveal = state.cheats.reveal && suspect.id === caseFile.culpritId;
        const label = reveal ? "Culprit" : mark === "cleared" ? "Cleared" : mark === "suspect" ? "Suspect" : "Unverified";
        const color = reveal ? VGA.yellow : mark === "cleared" ? COL.okLight : mark === "suspect" ? VGA.red : COL.paperShade;
        const h = this.dossierCard(this.contentLeft + slot * (cardW + 6), rowY, cardW, suspect, label, color, reveal);
        rowH = Math.max(rowH, h);
      }
      this.cursorY = rowY + rowH + 6;
    }

    this.heading("Case File");
    this.notebook(
      STAGE_IDS.map((id) => {
        const links = Object.keys(state.links).filter((eid) => (state.links[eid] ?? []).includes(id)).length;
        const meta = STAGES.find((stage) => stage.id === id);
        const status = state.stages[id].status;
        return {
          text: `${meta?.label ?? id}: ${STATUS_LABEL[status] ?? status} · ${links ? `${links} evidence link${links === 1 ? "" : "s"}` : "no evidence linked"}`,
          color: status === "confirmed" ? COL.ok : COL.ink,
        };
      }),
    );

    this.button("Open Evidence Board", () => this.session.dispatch({ t: "open-view", view: "evidence" }), {
      primary: true,
    });

    const next = STAGES.find((stage) => {
      const status = state.stages[stage.id].status;
      return status === "available" || status === "incorrect";
    });
    if (next) {
      this.note(`Next: ${next.label} - ${next.title}`, COL.title);
    }

    this.heading("Case Notes");
    this.body(`Clue found: ${caseFile.cctv}`);
    if (state.log.length) {
      this.notebook(state.log.slice(-4).map((line) => ({ text: line, color: COL.muted })));
    } else {
      this.note("No notes yet.");
    }
  }

  private stageRow(stage: StageMeta, status: StageStatus, current: boolean, onClick: () => void): void {
    const x = this.contentLeft;
    const y = this.cursorY;
    const width = this.contentWidth;
    const locked = status === "locked";
    const title = this.add.text(x + 40, y + 5, `${stage.label} - ${stage.title}`, {
      ...pixelTextStyle(12, hex(locked ? COL.gray : COL.ink), { bold: true }),
      wordWrap: { width: width - 84 },
    });
    const statusText = this.add.text(x + 40, title.y + title.height + 1, STATUS_LABEL[status] ?? status, {
      ...pixelTextStyle(12, hex(this.statusColor(status))),
      wordWrap: { width: width - 84 },
    });
    const height = Math.max(38, title.height + statusText.height + 12);
    const badgeH = Math.min(24, height - 12);
    const badgeY = y + Math.floor((height - badgeH) / 2);
    const g = this.add.graphics();
    bevelRect(g, x, y, width, height, {
      fill: current ? COL.paper : COL.paperShade,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    if (current) {
      pixelRect(g, x + 2, y + 2, width - 4, 1, COL.title);
      pixelRect(g, x + 2, y + height - 3, width - 4, 1, COL.title);
      pixelRect(g, x + 2, y + 2, 1, height - 4, COL.title);
      pixelRect(g, x + width - 3, y + 2, 1, height - 4, COL.title);
    }
    pixelRect(g, x + 6, badgeY, 26, badgeH, locked ? COL.gray : COL.title);
    pixelRect(g, x + 6, badgeY, 26, 1, locked ? COL.frameLight : VGA.blue);
    pixelRect(g, x + width - 18, y + 9, 8, 8, this.statusColor(status));
    this.content?.add(g);
    this.addText(stage.n, { size: 12, bold: true, color: COL.titleInk }, x + 12, badgeY + Math.floor((badgeH - 14) / 2));
    this.content?.add(title);
    this.content?.add(statusText);
    if (!locked) {
      const hit = this.add
        .rectangle(x + width / 2, y + height / 2, width, height, VGA.black, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", onClick);
      this.content?.add(hit);
    }
    this.cursorY = y + height + 4;
  }

  private dossierCard(
    x: number,
    y: number,
    width: number,
    suspect: Suspect,
    label: string,
    labelColor: number,
    reveal: boolean,
  ): number {
    const height = 64;
    const g = this.add.graphics();
    bevelRect(g, x, y, width, height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, width - 4, 16, reveal ? COL.maroon : COL.title);
    pixelRect(g, x + 2, y + 17, width - 4, 1, COL.titleDeep);
    wellRect(g, x + 4, y + 22, width - 8, height - 28, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    const portrait = suspectPortrait(suspect.look, suspect.hue);
    stampSprite(g, portrait.rows, portrait.palette, x + 22, y + 40, 2);
    this.content?.add(g);
    this.addText(suspect.name.toUpperCase(), { size: 12, bold: true, color: COL.titleInk }, x + 6, y + 3);
    const tag = this.addText(label.toUpperCase(), { size: 12, bold: true, color: labelColor }, x + width - 6, y + 3);
    tag.setOrigin(1, 0);
    this.addText(`${suspect.trait}`, { size: 12, bold: true, color: COL.ink, wrap: width - 52 }, x + 44, y + 25);
    this.addText(suspect.role, { size: 12, color: COL.muted, wrap: width - 52 }, x + 44, y + 41);
    return height;
  }

  /* -------------------------------- stages ------------------------------- */

  private renderStage(id: StageId, caseFile: CaseFile): void {
    const meta = STAGES.find((stage) => stage.id === id);
    const progress = this.session.state.stages[id];
    if (!meta) return;
    this.heading(`${meta.n} ${meta.label} - ${meta.title}`);
    this.body(meta.desc);
    this.body(`Status: ${STATUS_LABEL[progress.status] ?? progress.status} · Output: ${meta.out}`, COL.muted);
    this.buttonRow([
      { label: "< Detective Board", onClick: () => this.session.dispatch({ t: "back" }) },
      { label: "Evidence Board", onClick: () => this.session.dispatch({ t: "open-view", view: "evidence" }) },
    ]);

    switch (id) {
      case "where":
        this.renderWhere(caseFile);
        break;
      case "what":
        this.renderWhat(caseFile);
        break;
      case "when":
        this.renderWhen(caseFile);
        break;
      case "who":
        this.renderWho(caseFile);
        break;
      case "how":
        this.renderHow(caseFile);
        break;
      case "why":
        this.renderWhy(caseFile);
        break;
      case "final":
        this.renderFinal(caseFile);
        break;
      default:
        break;
    }

    if (progress.status === "completed") {
      this.gap();
      this.button(
        "Confirm with evidence",
        () => this.session.dispatch({ t: "confirm-stage", id: id as DeductionId }),
        { primary: true },
      );
    }
    if (progress.status === "confirmed") {
      this.note("Confirmed - you can review or continue.");
    }
  }

  /* -------------------------------- WHERE -------------------------------- */

  private renderWhere(caseFile: CaseFile): void {
    const state = this.session.state;
    const progress = state.stages.where;
    const locked = progress.status === "completed" || progress.status === "confirmed";

    this.heading("Deduction Table");
    this.body(`${state.mapPickedClues.length} / 2 clues selected. Pick the two clues that pin one room.`);
    for (const clue of caseFile.map.clues) {
      const picked = state.mapPickedClues.includes(clue.id);
      const answer = state.cheats.whereHints && caseFile.map.supportClueIds.includes(clue.id);
      this.clueSlab(clue, picked, answer, locked, () =>
        this.session.dispatch({ t: "clue-toggle", cid: clue.id }),
      );
    }

    this.heading("Place Suspects");
    const placed = caseFile.suspects.filter((suspect) => state.suspectPlacements[suspect.id]).length;
    this.body(`${placed} / 4 placed. Tap a suspect, then a room on the map.`);
    for (const statement of caseFile.map.statements) {
      const roomId = state.suspectPlacements[statement.sid];
      const room = roomId ? caseFile.map.rooms.find((entry) => entry.id === roomId) : undefined;
      const active = this.activeSuspect === statement.sid;
      const hue = caseFile.suspects.find((entry) => entry.id === statement.sid)?.hue ?? "#808080";
      this.suspectStatement(statement, room?.name, active, locked, hue);
    }
    this.button("Check positions", () => this.session.dispatch({ t: "check-positions" }), {
      disabled: locked || placed < 4,
      small: true,
    });
    if (state.positionsChecked) {
      this.note(
        state.positionsOk
          ? "All positions match. Now choose the two strongest clues."
          : "Some positions do not match the alibis. Move the pins and check again.",
        state.positionsOk ? COL.ok : COL.maroon,
      );
    }

    this.heading("Floor Plan");
    this.renderMap(caseFile);

    if (this.whereDetail) this.renderRoomDetail(caseFile, this.whereDetail);
  }

  private clueSlab(clue: MapClue, picked: boolean, answer: boolean, disabled: boolean, onClick: () => void): void {
    const x = this.contentLeft;
    const y = this.cursorY;
    const width = this.contentWidth;
    const pad = 5;
    const slabX = x + pad;
    const slabY = y + pad;
    const slabW = width - pad * 2;
    const textX = slabX + 26;
    const textW = slabW - 32;
    const title = this.add.text(textX, slabY + 5, clue.label, {
      ...pixelTextStyle(12, hex(COL.title), { bold: true }),
      wordWrap: { width: textW },
    });
    const body = this.add.text(textX, title.y + title.height + 2, clue.text, {
      ...pixelTextStyle(12, hex(COL.ink)),
      wordWrap: { width: textW },
    });
    const meta = this.add.text(textX, body.y + body.height + 2, `→ ${clue.pointsTo} (${clue.why})`, {
      ...pixelTextStyle(12, hex(COL.muted)),
      wordWrap: { width: textW },
    });
    const tagText = picked ? "PICKED" : answer ? "USE THIS" : "";
    const tagColor = picked ? COL.olive : COL.maroon;
    const tag = tagText
      ? this.add
          .text(slabX + slabW - 6, meta.y + meta.height + 3, tagText, {
            ...pixelTextStyle(12, hex(COL.paper), { bold: true }),
            backgroundColor: hex(tagColor),
            padding: { left: 4, right: 4, top: 2, bottom: 2 },
          })
          .setOrigin(1, 0)
      : null;
    const slabH = (tag ? tag.y + tag.height : meta.y + meta.height) + 6 - slabY;
    const height = slabH + pad * 2;
    const g = this.add.graphics();
    wellRect(g, x, y, width, height, COL.frame, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    bevelRect(g, slabX, slabY, slabW, slabH, {
      fill: COL.paper,
      light: COL.frameLight,
      dark: answer ? COL.maroon : picked ? COL.olive : COL.frameDark,
      thickness: 2,
    });
    ditherFill(g, slabX + 2, slabY + slabH - 5, slabW - 4, 3, COL.paper, COL.paperShade, DITHER.check25, 2);
    const box = 14;
    bevelRect(g, slabX + 5, slabY + 6, box, box, {
      raised: false,
      fill: picked ? COL.olive : COL.paper,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    if (picked) {
      pixelLine(g, slabX + 8, slabY + 13, slabX + 11, slabY + 16, COL.paper, 2);
      pixelLine(g, slabX + 11, slabY + 16, slabX + 16, slabY + 9, COL.paper, 2);
    }
    this.content?.add(g);
    this.content?.add([title, body, meta]);
    if (tag) this.content?.add(tag);
    if (!disabled) {
      const hit = this.add
        .rectangle(x + width / 2, y + height / 2, width, height, VGA.black, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", onClick);
      this.content?.add(hit);
    }
    this.cursorY = y + height + 4;
  }

  private suspectStatement(
    statement: CaseFile["map"]["statements"][number],
    roomName: string | undefined,
    active: boolean,
    disabled: boolean,
    hue: string,
  ): void {
    const x = this.contentLeft;
    const y = this.cursorY;
    const width = this.contentWidth;
    const textX = x + 46;
    const textW = width - 54;
    const hint = this.add.text(textX, y + 25, statement.hint, {
      ...pixelTextStyle(12, hex(COL.muted)),
      wordWrap: { width: textW },
    });
    const quote = this.add.text(textX, hint.y + hint.height + 2, statement.quote, {
      ...pixelTextStyle(12, hex(COL.ink)),
      wordWrap: { width: textW },
    });
    const place = this.add.text(
      x + 8,
      Math.max(quote.y + quote.height + 4, y + 60),
      roomName ? `PINNED AT ${roomName.toUpperCase()}` : "NOT PLACED",
      pixelTextStyle(12, hex(roomName ? COL.ok : COL.muted), { bold: true }),
    );
    const height = place.y + place.height + 6 - y;
    const g = this.add.graphics();
    bevelRect(g, x, y, width, height, {
      fill: COL.paper,
      light: COL.frameLight,
      dark: active ? COL.olive : COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, width - 4, 16, active ? COL.olive : COL.title);
    pixelRect(g, x + 2, y + 17, width - 4, 1, COL.titleDeep);
    if (active) {
      pixelRect(g, x + 2, y + 2, 4, height - 4, COL.warnLight);
      pixelRect(g, x + 8, y + 21, 1, height - 27, COL.olive);
    }
    wellRect(g, x + 6, y + 22, 34, 34, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    const portrait = suspectPortrait(statement.look, hue);
    stampSprite(g, portrait.rows, portrait.palette, x + 23, y + 39, 2);
    this.content?.add(g);
    this.content?.add([hint, quote, place]);
    const name = this.addText(statement.name.toUpperCase(), { size: 12, bold: true, color: COL.titleInk }, x + 6, y + 3);
    const role = this.addText(statement.role.toUpperCase(), { size: 12, color: COL.paperShade }, x + width - 6, y + 3);
    role.setOrigin(1, 0);
    if (active) this.addText("ACTIVE", { size: 12, bold: true, color: COL.warnLight }, x + 6 + name.width + 8, y + 3);
    if (!disabled) {
      const hit = this.add
        .rectangle(x + width / 2, y + height / 2, width, height, VGA.black, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => {
        this.activeSuspect = this.activeSuspect === statement.sid ? null : statement.sid;
        this.whereDetail = null;
        this.render();
      });
      this.content?.add(hit);
    }
    this.cursorY = y + height + 4;
  }

  private renderMap(caseFile: CaseFile): void {
    const state = this.session.state;
    const cellW = Math.max(24, Math.floor(this.contentWidth / 8));
    const cellH = Math.max(18, Math.min(30, Math.floor(cellW * 0.55)));
    const mapW = cellW * 8;
    const mapH = cellH * 7;
    const left = this.contentLeft + Math.floor((this.contentWidth - mapW) / 2);
    this.cursorY += 6;
    const top = this.cursorY;

    const g = this.add.graphics();
    bevelRect(g, left - 4, top - 4, mapW + 8, mapH + 8, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    wellRect(g, left - 2, top - 2, mapW + 4, mapH + 4, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    for (let index = 1; index < 8; index += 1) {
      pixelRect(g, left + index * cellW, top, 1, mapH, COL.paperShade);
    }
    for (let index = 1; index < 7; index += 1) {
      pixelRect(g, left, top + index * cellH, mapW, 1, COL.paperShade);
    }

    caseFile.map.rooms.forEach((room, index) => {
      const x = left + (room.col - 1) * cellW;
      const y = top + (room.row - 1) * cellH;
      const w = room.cw * cellW - 2;
      const h = room.ch * cellH - 2;
      const snapped = snapToPalette(room.fill);
      const tint = snapped === VGA.white || snapped === MIX.silverLight ? ROOM_TINTS[index % ROOM_TINTS.length] ?? VGA.cyan : snapped;
      ditherFill(g, x + 2, y + 2, w - 2, h - 2, COL.paper, tint, DITHER.check25, 8);
      bevelRect(g, x, y, w, h, {
        raised: false,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });

      const answerSpot = caseFile.map.suspectSpots.find((spot) => spot.roomId === room.id);
      const placedSuspect = caseFile.suspects.find((suspect) => state.suspectPlacements[suspect.id] === room.id);
      if (answerSpot && (state.positionsOk || state.cheats.whereHints)) {
        pixelRect(g, x + w - 12, y + 4, 8, 8, COL.ok);
        pixelRect(g, x + w - 12, y + 4, 8, 1, COL.okLight);
      } else if (placedSuspect) {
        pixelRect(g, x + w - 12, y + 4, 8, 8, COL.title);
        pixelRect(g, x + w - 12, y + 4, 8, 1, VGA.blue);
      }
    });
    this.content?.add(g);

    for (const room of caseFile.map.rooms) {
      const x = left + (room.col - 1) * cellW;
      const y = top + (room.row - 1) * cellH;
      const w = room.cw * cellW - 2;
      const h = room.ch * cellH - 2;
      const label = this.addText(
        room.name,
        { size: 12, bold: true, color: COL.ink, align: "center", wrap: Math.max(16, w - 6) },
        x + Math.floor(w / 2),
        y + Math.floor(h / 2) - 7,
      );
      label.setOrigin(0.5, 0);

      const hit = this.add
        .rectangle(x + w / 2, y + h / 2, w, h, VGA.black, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => {
        if (this.activeSuspect) {
          this.session.dispatch({ t: "place-suspect", sid: this.activeSuspect, room: room.id });
          this.activeSuspect = null;
          this.whereDetail = null;
          this.render();
        } else {
          this.whereDetail = this.whereDetail === room.id ? null : room.id;
          this.render();
        }
      });
      this.content?.add(hit);
    }

    this.cursorY = top + mapH + 12;
    this.note("Tap a room for details; with a suspect active, tap a room to place them.");
    if (state.positionsOk) {
      this.note("Suspect positions confirmed on the map.", COL.ok);
    }
  }

  private renderRoomDetail(caseFile: CaseFile, roomId: string): void {
    const room = caseFile.map.rooms.find((entry) => entry.id === roomId);
    if (!room) return;
    const state = this.session.state;
    const progress = state.stages.where;
    const locked = progress.status === "completed" || progress.status === "confirmed";
    const placed = caseFile.suspects.filter((suspect) => state.suspectPlacements[suspect.id]).length;
    const picked = state.mapPickedClues.length;
    const disabled = locked || picked < 2 || !state.positionsOk || placed < 4;

    this.heading(`Map Detail - ${room.name}`);
    this.body(`${room.zone} · mark: ${room.mark}`, COL.ink);
    this.body(room.detail);
    this.body(`Items: ${room.items.join(", ")}`);
    this.note(
      locked
        ? "Location already marked."
        : placed < 4
          ? "Place all four suspects first."
          : !state.positionsOk
            ? "Verify the suspect positions first."
            : picked < 2
              ? "Select 2 clues in the deduction table to enable this action."
              : "Two clues and four positions are ready. Confirm this room or choose another.",
    );
    this.buttonRow([
      {
        label: "Close detail",
        onClick: () => {
          this.whereDetail = null;
          this.render();
        },
      },
      {
        label: locked ? "Location already marked" : "Mark as crime location",
        primary: true,
        disabled,
        onClick: () => {
          this.whereDetail = null;
          this.session.dispatch({ t: "map-pick", room: room.id });
        },
      },
    ]);
  }

  /* -------------------------------- WHAT --------------------------------- */

  private renderWhat(caseFile: CaseFile): void {
    const state = this.session.state;
    const progress = state.stages.what;

    this.heading("Objects to Find");
    for (const id of caseFile.targetIds) {
      const hotspot = caseFile.hotspots.find((entry) => entry.id === id);
      const got = state.found.some((entry) => entry.id === id);
      const x = this.contentLeft;
      const y = this.cursorY;
      const width = this.contentWidth;
      const g = this.add.graphics();
      bevelRect(g, x, y, width, 22, {
        fill: got ? COL.paper : COL.paperShade,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
      bevelRect(g, x + 4, y + 5, 12, 12, {
        raised: false,
        fill: got ? COL.ok : COL.paper,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
      if (got) {
        pixelLine(g, x + 6, y + 11, x + 9, y + 14, COL.paper, 1);
        pixelLine(g, x + 9, y + 14, x + 14, y + 7, COL.paper, 1);
      }
      this.content?.add(g);
      this.addText(hotspot?.label ?? id, { size: 12, bold: got, color: got ? COL.ok : COL.muted }, x + 22, y + 4);
      this.cursorY = y + 26;
    }

    this.heading("Crime Scene");
    this.cursorY += 6;
    const width = this.contentWidth;
    const scale = width / 800;
    const top = this.cursorY;
    const left = this.contentLeft;
    const sceneHeight = this.drawSceneBase(left, top, width, scale);
    for (const hotspot of caseFile.hotspots) {
      this.drawHotspot(hotspot, left, top, scale);
    }
    this.cursorY = top + sceneHeight + 10;

    const found = caseFile.hotspots.filter((hotspot) => state.found.some((entry) => entry.id === hotspot.id));
    this.heading("Collected Evidence");
    if (found.length === 0) this.note("Nothing collected yet. Tap the pulsing objects in the scene.");
    for (const hotspot of found) {
      this.evidenceSlab({
        id: hotspot.id,
        label: hotspot.clue.title,
        text: hotspot.clue.text,
        stage: "what",
        key: hotspot.clue.key,
      });
    }

    this.heading("Scene File");
    for (const entry of caseFile.map.evidence) {
      this.listLine(entry.label, entry.text, COL.ink);
    }
    if (state.hints.when || state.hints.why) {
      const leads = [state.hints.when ? "the broken clock points to WHEN" : "", state.hints.why ? "a hidden note points to WHY" : ""]
        .filter(Boolean)
        .join(" and ");
      this.body(`New lead: ${leads}.`, COL.title);
    }
    if (progress.status === "completed") this.note("All mystery objects recovered.", COL.ok);
  }

  private drawSceneBase(left: number, top: number, width: number, scale: number): number {
    const height = Math.max(80, Math.round(440 * scale));
    const wallH = Math.floor(height * 0.68);
    const g = this.add.graphics();
    hardShadow(g, left - 2, top - 2, width + 8, height + 8, 2);
    bevelRect(g, left - 4, top - 4, width + 8, height + 8, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    wellRect(g, left, top, width, height, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    ditherFill(g, left + 1, top + 1, width - 2, wallH - 1, snapToPalette(0x5b6884), MIX.inkMuted, DITHER.check50, 8);
    ditherFill(g, left + 1, top + wallH, width - 2, height - wallH - 1, MIX.brown, MIX.deepOlive, DITHER.check50, 8);
    pixelRect(g, left + 1, top + wallH - 2, width - 2, 3, MIX.deepOlive);
    pixelRect(g, left + 1, top + wallH + 1, width - 2, 1, MIX.brownLight);

    // Framed picture on the wall.
    const picW = Math.max(20, Math.round(width * 0.12));
    const picH = Math.max(14, Math.round(wallH * 0.26));
    const picX = left + Math.round(width * 0.1);
    const picY = top + Math.round(wallH * 0.18);
    bevelRect(g, picX, picY, picW, picH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    ditherFill(g, picX + 2, picY + 2, picW - 4, picH - 4, VGA.cyan, MIX.deepTeal, DITHER.check50, 2);

    // Ellipse rug in the front half of the room.
    const rugCx = Math.round(left + width * 0.55);
    const rugCy = Math.round(top + height * 0.86);
    const rugRx = Math.max(10, Math.round(width * 0.26));
    const rugRy = Math.max(4, Math.round(height * 0.1));
    ditherEllipse(g, rugCx, rugCy, rugRx, rugRy, VGA.maroon, { cellX: 4, cellY: 2 });
    pixelEllipseOutline(g, rugCx, rugCy, rugRx, rugRy, VGA.red, 2);

    this.content?.add(g);
    return height;
  }

  private drawHotspot(hotspot: Hotspot, left: number, top: number, scale: number): void {
    const state = this.session.state;
    const found = state.found.some((entry) => entry.id === hotspot.id);
    const keyHint = state.cheats.keys && hotspot.clue.key && !found;
    const x = Math.round(left + hotspot.x * scale);
    const y = Math.round(top + hotspot.y * scale);
    const width = Math.max(8, Math.round(hotspot.w * scale));
    const height = Math.max(8, Math.round(hotspot.h * scale));
    const g = this.add.graphics();
    wellRect(g, x, y, width, height, found ? MIX.deepGreen : COL.paper, {
      light: COL.frameLight,
      dark: found ? COL.ok : keyHint ? COL.warn : COL.frameDark,
      thickness: 1,
    });
    if (found) {
      ditherFill(g, x + 2, y + 2, width - 4, height - 4, MIX.deepGreen, COL.ok, DITHER.check50, 2);
    } else if (keyHint) {
      ditherFill(g, x + 2, y + 2, width - 4, height - 4, COL.paper, COL.warnLight, DITHER.check25, 2);
    } else {
      ditherFill(g, x + 2, y + 2, width - 4, height - 4, COL.paper, COL.paperShade, DITHER.check25, 4);
    }
    if (found) {
      pixelLine(g, x + 4, y + 6, x + 7, y + 10, COL.okLight, 2);
      pixelLine(g, x + 7, y + 10, x + 13, y + 3, COL.okLight, 2);
    }
    this.content?.add(g);
    const label = this.addText(
      hotspot.label.toUpperCase(),
      { size: 12, bold: true, color: found ? COL.okLight : COL.ink, wrap: Math.max(16, width - 6) },
      x + 3,
      y + (found ? 12 : 2),
    );
    if (found) label.setShadow(1, 1, hex(MIX.deepGreen), 0, false, true);
    if (!found) {
      const hit = this.add
        .rectangle(x + width / 2, y + height / 2, width, height, VGA.black, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.session.dispatch({ t: "hidden-search", hid: hotspot.id }));
      this.content?.add(hit);
    }
  }

  /* -------------------------------- WHEN --------------------------------- */

  private renderWhen(caseFile: CaseFile): void {
    const state = this.session.state;
    this.heading("Timeline Slots");
    const gap = 5;
    const slotWidth = Math.floor((this.contentWidth - gap * 3) / 4);
    const y = this.cursorY;
    for (let index = 0; index < 4; index += 1) {
      const eventId = state.timelineOrder[index];
      const event = eventId ? caseFile.timeline.find((entry) => entry.id === eventId) : undefined;
      this.timelineSlot(this.contentLeft + index * (slotWidth + gap), y, slotWidth, index, event?.time, Boolean(event));
    }
    this.cursorY = y + 52;
    this.body("Tap events in chronological order.");

    for (const eventId of caseFile.timelineDisplay) {
      const event = caseFile.timeline.find((entry) => entry.id === eventId);
      if (!event) continue;
      const used = state.timelineOrder.includes(eventId);
      this.button(`${event.time} - ${event.text}`, () => this.session.dispatch({ t: "timeline-pick", eid: eventId }), {
        disabled: used,
        small: true,
      });
    }
    this.buttonRow([
      { label: "Reset order", onClick: () => this.session.dispatch({ t: "timeline-reset" }) },
      {
        label: "Submit timeline",
        primary: true,
        disabled: state.timelineOrder.length !== 4,
        onClick: () => this.session.dispatch({ t: "timeline-submit" }),
      },
    ]);
  }

  private timelineSlot(x: number, y: number, width: number, index: number, time: string | undefined, filled: boolean): void {
    const height = 48;
    const g = this.add.graphics();
    bevelRect(g, x, y, width, height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, width - 4, 14, COL.title);
    pixelRect(g, x + 2, y + 15, width - 4, 1, COL.titleDeep);
    wellRect(g, x + 2, y + 18, width - 4, height - 22, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    this.content?.add(g);
    this.addText(String(index + 1), { size: 12, bold: true, color: COL.titleInk }, x + 5, y + 2);
    if (filled) {
      const value = this.addText(time ?? "?", { size: 16, display: true, color: COL.ink }, x + Math.floor(width / 2), y + 24);
      value.setOrigin(0.5, 0);
    } else {
      const value = this.addText("?", { size: 24, display: true, color: COL.gray }, x + Math.floor(width / 2), y + 20);
      value.setOrigin(0.5, 0);
    }
  }

  /* -------------------------------- WHO ---------------------------------- */

  private renderWho(caseFile: CaseFile): void {
    const state = this.session.state;
    for (const suspect of caseFile.suspects) {
      const mark = state.whoMarks[suspect.id];
      const reveal = state.cheats.reveal && suspect.id === caseFile.culpritId;
      const asked = state.whoAsked[suspect.id] ?? [];
      const label = reveal ? "Culprit" : mark ? (STATUS_LABEL[mark] ?? mark) : "Unasked";
      const labelColor = reveal ? VGA.yellow : mark === "cleared" ? COL.okLight : mark === "suspect" ? VGA.red : COL.paperShade;
      this.suspectWindow(suspect, label, labelColor, reveal);

      const row = caseFile.interrogation.find((entry) => entry.sid === suspect.id);
      if (asked.length && row) {
        this.notebook(
          asked.map((question) => ({
            text: `${question === "alibi" ? "Alibi" : question === "whereabouts" ? "Evening" : "Item"}: ${
              question === "alibi" ? row.alibi : question === "whereabouts" ? row.whereabouts : row.item
            }`,
            color: COL.ink,
          })),
        );
      } else {
        this.note("No statement taken yet. Ask a question below.");
      }

      this.buttonRow([
        {
          label: "Ask alibi",
          disabled: asked.includes("alibi"),
          onClick: () => this.session.dispatch({ t: "who-ask", sid: suspect.id, q: "alibi" }),
        },
        {
          label: "Ask evening",
          disabled: asked.includes("whereabouts"),
          onClick: () => this.session.dispatch({ t: "who-ask", sid: suspect.id, q: "whereabouts" }),
        },
        {
          label: "Ask item",
          disabled: asked.includes("item"),
          onClick: () => this.session.dispatch({ t: "who-ask", sid: suspect.id, q: "item" }),
        },
      ]);
      this.buttonRow([
        {
          label: "Clear",
          disabled: mark === "cleared",
          onClick: () => this.session.dispatch({ t: "who-mark", sid: suspect.id, mark: "cleared" }),
        },
        {
          label: "Suspect",
          primary: mark === "suspect",
          disabled: mark === "suspect",
          onClick: () => this.session.dispatch({ t: "who-mark", sid: suspect.id, mark: "suspect" }),
        },
      ]);
      this.divider();
    }
  }

  private suspectWindow(suspect: Suspect, label: string, labelColor: number, reveal: boolean): void {
    const x = this.contentLeft;
    const y = this.cursorY;
    const width = this.contentWidth;
    const height = 64;
    const g = this.add.graphics();
    bevelRect(g, x, y, width, height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, width - 4, 16, reveal ? COL.maroon : COL.title);
    pixelRect(g, x + 2, y + 17, width - 4, 1, COL.titleDeep);
    wellRect(g, x + 4, y + 22, width - 8, height - 28, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    const portrait = suspectPortrait(suspect.look, suspect.hue);
    stampSprite(g, portrait.rows, portrait.palette, x + 22, y + 41, 2);
    this.content?.add(g);
    this.addText(suspect.name.toUpperCase(), { size: 12, bold: true, color: COL.titleInk }, x + 6, y + 3);
    const tag = this.addText(label.toUpperCase(), { size: 12, bold: true, color: labelColor }, x + width - 6, y + 3);
    tag.setOrigin(1, 0);
    this.addText(suspect.trait, { size: 12, bold: true, color: COL.ink, wrap: width - 52 }, x + 44, y + 25);
    this.addText(suspect.role, { size: 12, color: COL.muted, wrap: width - 52 }, x + 44, y + 41);
    this.cursorY = y + height + 4;
  }

  /* -------------------------------- HOW ---------------------------------- */

  private renderHow(caseFile: CaseFile): void {
    const state = this.session.state;
    this.heading("Elimination Grid");
    for (const rule of caseFile.grid.rules) this.note(rule, COL.ink);
    this.body("Cycle each cell ? → Y → N. Exactly one cell stays Y.");

    for (const row of caseFile.grid.rows) {
      this.subhead(row.label);
      const gap = 4;
      const width = Math.floor((this.contentWidth - gap * 2) / 3);
      const y = this.cursorY;
      let tallest = 0;
      caseFile.grid.cols.forEach((col, index) => {
        const key = `${row.id}:${col.id}`;
        const value = state.gridMarks[key] ?? "?";
        const height = this.gridCell(
          this.contentLeft + index * (width + gap),
          y,
          width,
          value,
          col.label,
          () => this.session.dispatch({ t: "grid-mark", row: row.id, col: col.id }),
        );
        tallest = Math.max(tallest, height);
      });
      this.cursorY = y + tallest + 4;
    }
    this.button("Check grid", () => this.session.dispatch({ t: "grid-check" }), { primary: true });
  }

  private gridCell(
    x: number,
    y: number,
    width: number,
    value: "Y" | "N" | "?",
    label: string,
    onClick: () => void,
  ): number {
    const height = 48;
    const yes = value === "Y";
    const no = value === "N";
    const face = yes ? COL.ok : no ? COL.maroon : COL.frame;
    const light = yes ? COL.okLight : no ? VGA.red : COL.frameLight;
    const dark = yes ? COL.okDeep : no ? COL.maroonDeep : COL.frameDark;
    const ink = yes || no ? COL.titleInk : COL.ink;
    const g = this.add.graphics();
    bevelRect(g, x, y, width, height, { fill: face, light, dark, thickness: 2 });
    wellRect(g, x + 4, y + 6, 22, height - 12, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    this.content?.add(g);
    this.addText(value, { size: 24, display: true, color: yes ? COL.ok : no ? COL.maroon : COL.muted }, x + 6, y + 8);
    this.addText(label, { size: 12, color: ink, wrap: width - 34 }, x + 30, y + 5);
    const hit = this.add
      .rectangle(x + width / 2, y + height / 2, width, height, VGA.black, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", onClick);
    this.content?.add(hit);
    return height;
  }

  /* -------------------------------- WHY ---------------------------------- */

  private renderWhy(caseFile: CaseFile): void {
    const state = this.session.state;
    this.heading("Motive Board");
    this.body("Pick two nodes to connect them. Undo a link with x.");
    for (const node of caseFile.motive.nodes) {
      this.motiveNode(node, state.motiveSel === node.id);
    }
    this.heading("Links");
    if (state.motiveLinks.length === 0) this.note("No links yet. Pick two nodes to connect them.");
    state.motiveLinks.forEach((link, index) => {
      const a = caseFile.motive.nodes.find((node) => node.id === link.a)?.label ?? link.a;
      const b = caseFile.motive.nodes.find((node) => node.id === link.b)?.label ?? link.b;
      this.buttonRow([
        { label: `${a} → ${b}`, disabled: true, onClick: () => undefined },
        { label: "x", onClick: () => this.session.dispatch({ t: "motive-unlink", idx: index }) },
      ]);
    });
    this.button("Check links", () => this.session.dispatch({ t: "motive-check" }), { primary: true });
  }

  private motiveNode(node: MotiveNode, selected: boolean): void {
    const x = this.contentLeft;
    const y = this.cursorY;
    const width = this.contentWidth;
    const height = 28;
    const rail = node.kind === "evidence" ? COL.olive : node.kind === "person" ? COL.title : COL.maroon;
    const g = this.add.graphics();
    bevelRect(g, x, y, width, height, {
      fill: selected ? COL.paper : COL.frame,
      light: COL.frameLight,
      dark: selected ? COL.title : COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, 5, height - 4, rail);
    if (selected) {
      pixelRect(g, x + 10, y + 2, width - 12, 1, COL.title);
      pixelRect(g, x + 10, y + height - 3, width - 12, 1, COL.title);
    }
    this.content?.add(g);
    this.addText(node.label, { size: 12, bold: true, color: COL.ink, wrap: width - 90 }, x + 13, y + 7);
    const kind = this.addText(node.kind.toUpperCase(), { size: 12, color: rail }, x + width - 6, y + 7);
    kind.setOrigin(1, 0);
    const hit = this.add
      .rectangle(x + width / 2, y + height / 2, width, height, VGA.black, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.session.dispatch({ t: "motive-pick", nid: node.id }));
    this.content?.add(hit);
    this.cursorY = y + height + 4;
  }

  /* -------------------------------- FINAL -------------------------------- */

  private renderFinal(caseFile: CaseFile): void {
    const state = this.session.state;
    this.heading("Case Summary");
    this.notebook(
      STAGE_IDS.map((id) => {
        const meta = STAGES.find((stage) => stage.id === id);
        const progress = state.stages[id];
        const linked = Object.keys(state.links).some((eid) => (state.links[eid] ?? []).includes(id));
        return {
          text: `${meta?.label ?? id}: ${progress.answer ?? "Not answered"} · ${STATUS_LABEL[progress.status] ?? progress.status}${linked ? " · linked" : " · no evidence"}`,
          color: linked ? COL.ink : COL.muted,
        };
      }),
    );
    this.heading("Name the culprit");
    const twoUp = this.contentWidth >= 360;
    const cardW = twoUp ? Math.floor((this.contentWidth - 6) / 2) : this.contentWidth;
    for (let index = 0; index < caseFile.suspects.length; index += twoUp ? 2 : 1) {
      const rowY = this.cursorY;
      let rowH = 0;
      for (let slot = 0; slot < (twoUp ? 2 : 1); slot += 1) {
        const suspect = caseFile.suspects[index + slot];
        if (!suspect) continue;
        const h = this.culpritCard(this.contentLeft + slot * (cardW + 6), rowY, cardW, suspect, state.finalPick === suspect.id);
        rowH = Math.max(rowH, h);
      }
      this.cursorY = rowY + rowH + 6;
    }
    this.button(
      "Close the case",
      () => {
        if (state.finalPick) this.session.dispatch({ t: "final-close", sid: state.finalPick });
      },
      { primary: true, disabled: !state.finalPick },
    );
  }

  private culpritCard(x: number, y: number, width: number, suspect: Suspect, selected: boolean): number {
    const height = 52;
    const g = this.add.graphics();
    bevelRect(g, x, y, width, height, {
      fill: selected ? COL.paper : COL.frame,
      light: COL.frameLight,
      dark: selected ? COL.title : COL.frameDark,
      thickness: 2,
    });
    wellRect(g, x + 4, y + 4, 36, height - 8, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    const portrait = suspectPortrait(suspect.look, suspect.hue);
    stampSprite(g, portrait.rows, portrait.palette, x + 22, y + Math.floor(height / 2), 2);
    if (selected) {
      pixelRect(g, x + 42, y + 2, width - 44, 1, COL.title);
      pixelRect(g, x + 42, y + height - 3, width - 44, 1, COL.title);
    }
    this.content?.add(g);
    this.addText(suspect.name, { size: 12, bold: true, color: COL.ink, wrap: width - 50 }, x + 44, y + 8);
    this.addText(suspect.trait, { size: 12, color: COL.muted, wrap: width - 50 }, x + 44, y + 24);
    this.addText(selected ? "ACCUSED" : "PICK", { size: 12, bold: true, color: selected ? COL.maroon : COL.gray }, x + 44, y + 36);
    const hit = this.add
      .rectangle(x + width / 2, y + height / 2, width, height, VGA.black, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => {
      this.session.state.finalPick = suspect.id;
      this.render();
    });
    this.content?.add(hit);
    return height;
  }

  /* ------------------------------- EVIDENCE ------------------------------ */

  private renderEvidence(caseFile: CaseFile): void {
    const state = this.session.state;
    this.heading("Evidence Board");
    this.body("Link evidence to a deduction to confirm it, or connect two clues to reveal a relationship.");
    this.buttonRow([
      {
        label: "By Stage",
        primary: this.evidenceTab === "stage",
        onClick: () => {
          this.evidenceTab = "stage";
          this.render();
        },
      },
      {
        label: "Connections",
        primary: this.evidenceTab === "pairs",
        onClick: () => {
          this.evidenceTab = "pairs";
          this.render();
        },
      },
    ]);

    const pending = STAGE_IDS.filter((id) => state.stages[id].status === "completed");
    if (pending.length) {
      this.body("Solved deductions waiting for confirmation:", COL.ok);
      this.buttonRow(
        pending.map((id) => ({
          label: `Confirm ${id.toUpperCase()}`,
          onClick: () => this.session.dispatch({ t: "confirm-stage", id }),
        })),
      );
    }

    if (this.evidenceTab === "stage") {
      for (const evidence of caseFile.evidence) {
        this.renderEvidenceCard(evidence, (stageId) =>
          this.session.dispatch({ t: "link-stage", eid: evidence.id, sid: stageId }),
        );
      }
    } else {
      this.note("Tap two evidence cards to connect them.");
      for (const evidence of caseFile.evidence) {
        const selected = state.pairSel === evidence.id;
        this.button(
          `${evidence.key ? "KEY · " : ""}${evidence.label} - ${evidence.text}`,
          () => this.session.dispatch({ t: "link-pair", eid: evidence.id }),
          { small: true, primary: selected },
        );
      }
      this.heading("Connections");
      if (state.pairLinks.length === 0) this.note("No connections yet.");
      for (const pair of state.pairLinks) {
        const a = caseFile.evidence.find((entry) => entry.id === pair.a)?.label ?? pair.a;
        const b = caseFile.evidence.find((entry) => entry.id === pair.b)?.label ?? pair.b;
        this.buttonRow([
          { label: `${a} ↔ ${b}`, disabled: true, onClick: () => undefined },
          { label: "x", onClick: () => this.session.dispatch({ t: "unlink-pair", key: pair.key }) },
        ]);
      }
    }
    this.gap();
    this.button("< Detective Board", () => this.session.dispatch({ t: "back" }));
  }

  private renderEvidenceCard(evidence: EvidenceItem, onStage: (stage: DeductionId) => void): void {
    const state = this.session.state;
    const linked = state.links[evidence.id] ?? [];
    this.evidenceSlab(evidence);
    for (const group of [STAGE_IDS.slice(0, 3), STAGE_IDS.slice(3)]) {
      this.buttonRow(
        group.map((stageId) => ({
          label: STAGES.find((stage) => stage.id === stageId)?.label ?? stageId,
          primary: linked.includes(stageId),
          onClick: () => onStage(stageId),
        })),
      );
    }
    this.divider();
  }

  /** Ivory evidence document in a sunken tray: navy (or maroon for key) tab, typed body and a folded corner. */
  private evidenceSlab(evidence: EvidenceItem): void {
    const x = this.contentLeft;
    const y = this.cursorY;
    const width = this.contentWidth;
    const pad = 5;
    const slabX = x + pad;
    const slabY = y + pad;
    const slabW = width - pad * 2;
    const title = this.add.text(slabX + 8, slabY + 22, evidence.label, {
      ...pixelTextStyle(12, hex(COL.title), { bold: true }),
      wordWrap: { width: slabW - 16 },
    });
    const body = this.add.text(slabX + 8, title.y + title.height + 2, evidence.text, {
      ...pixelTextStyle(12, hex(COL.ink)),
      wordWrap: { width: slabW - 16 },
    });
    const slabH = body.y + body.height + 8 - slabY;
    const height = slabH + pad * 2;
    const g = this.add.graphics();
    wellRect(g, x, y, width, height, COL.frame, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    bevelRect(g, slabX, slabY, slabW, slabH, {
      fill: COL.paper,
      light: COL.frameLight,
      dark: evidence.key ? COL.maroon : COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, slabX + 2, slabY + 2, slabW - 4, 16, evidence.key ? COL.maroon : COL.title);
    pixelRect(g, slabX + 2, slabY + 17, slabW - 4, 1, COL.titleDeep);
    fillPolygon(
      g,
      [
        [slabX + slabW - 14, slabY + slabH],
        [slabX + slabW, slabY + slabH - 14],
        [slabX + slabW, slabY + slabH],
      ],
      COL.paperShade,
    );
    pixelLine(g, slabX + slabW - 14, slabY + slabH - 1, slabX + slabW - 1, slabY + slabH - 14, COL.frameDark, 1);
    this.content?.add(g);
    this.addText(evidence.key ? "KEY EVIDENCE" : "EVIDENCE", { size: 12, bold: true, color: COL.titleInk }, slabX + 6, slabY + 3);
    this.content?.add(title);
    this.content?.add(body);
    this.cursorY = y + height + 3;
  }

  private listLine(label: string, text: string, color: number): void {
    const x = this.contentLeft + 4;
    const width = this.contentWidth - 8;
    const head = this.addText(`${label.toUpperCase()}:`, { size: 12, bold: true, color: COL.title }, x);
    const body = this.addText(text, { size: 12, color, wrap: width }, x, head.y + head.height);
    this.cursorY = body.y + body.height + 4;
  }
}
