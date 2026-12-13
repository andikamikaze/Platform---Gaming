/*
 * Phaser view for Little Detective. Every rule, case and score lives in
 * logic.ts / case.ts / session.ts; this file only draws the board and turns
 * pointer, keyboard and touch-pad input into legacy actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, type CaseFile, type EvidenceItem, type Hotspot } from "./case";
import { STAGES, STAGE_IDS, formatTime, type DeductionId, type StageId } from "./logic";
import { DetectiveSession, type Banner, type CaseResult, type CheatKey } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const HEADER_H = 46;

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x22262e;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x6366f1;
const ACCENT_HOVER = tokenColor("color-primary-hover", "dark") ?? 0x818cf8;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf59e0b;
const TEXT = tokenValue("color-text", "dark") || "#e2e8f0";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const TEXT_ACCENT = tokenValue("color-primary", "dark") || "#818cf8";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#f87171";
const TEXT_WARNING = tokenValue("color-warning", "dark") || "#f59e0b";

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
  size?: number;
  color?: string;
  bold?: boolean;
  wrap?: number;
  align?: "left" | "center" | "right";
}

interface ButtonOptions {
  small?: boolean;
  height?: number;
  primary?: boolean;
  disabled?: boolean;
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
  private headerBg: Phaser.GameObjects.Rectangle | null = null;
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();

    this.headerBg = this.add
      .rectangle(0, 0, 10, HEADER_H, BACKGROUND)
      .setOrigin(0)
      .setDepth(5)
      .setInteractive();
    this.headerTitle = this.add
      .text(12, 6, "", { fontFamily: UI_FONT, fontSize: "14px", color: TEXT, fontStyle: "bold" })
      .setDepth(6);
    this.headerSub = this.add
      .text(12, 25, "", { fontFamily: UI_FONT, fontSize: "10px", color: TEXT_MUTED })
      .setDepth(6);

    this.content = this.add.container(0, HEADER_H);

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
  }

  private clampScroll(): void {
    this.scrollY = Math.max(0, Math.min(this.scrollY, Math.max(0, this.contentHeight - this.viewportHeight())));
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    const content = this.content;
    if (!content) return;
    content.removeAll(true);
    this.cursorY = 0;
    this.contentWidth = Math.max(280, this.scale.width - 24);
    this.contentLeft = 12;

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
  }

  private layoutHeader(caseFile: CaseFile): void {
    const width = this.scale.width;
    this.headerBg?.setSize(width, HEADER_H);
    this.headerTitle?.setText(`${caseFile.map.caseNo} · ${caseFile.title}`);
    const state = this.session.state;
    const stage = state.activeStage ? STAGES.find((entry) => entry.id === state.activeStage) : undefined;
    const place = state.view === "evidence" ? "Evidence Board" : stage ? `${stage.n} ${stage.label}` : "Detective Board";
    this.headerSub?.setText(
      `Level ${state.levelNum}${state.levelNum > CAMPAIGN_LEVELS ? " (endless)" : `/${CAMPAIGN_LEVELS}`} · ${place} · ${this.statusText()}`,
    );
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

  /* --------------------------- layout helpers ---------------------------- */

  private addText(text: string, options: TextOptions = {}, x = this.contentLeft, y = this.cursorY): Phaser.GameObjects.Text {
    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: UI_FONT,
      fontSize: `${options.size ?? 12}px`,
      color: options.color ?? TEXT,
      fontStyle: options.bold ? "bold" : "normal",
      align: options.align ?? "left",
    };
    if (options.wrap) style.wordWrap = { width: options.wrap };
    const node = this.add.text(x, y, text, style);
    this.content?.add(node);
    return node;
  }

  private heading(text: string): void {
    this.cursorY += 6;
    const node = this.addText(text, { size: 15, bold: true });
    this.cursorY = node.y + node.height + 4;
  }

  private body(text: string, color = TEXT_MUTED): void {
    const node = this.addText(text, { size: 11.5, color, wrap: this.contentWidth });
    this.cursorY = node.y + node.height + 4;
  }

  private note(text: string, color = TEXT_MUTED): void {
    const node = this.addText(text, { size: 10, color, wrap: this.contentWidth });
    this.cursorY = node.y + node.height + 3;
  }

  private gap(amount = 6): void {
    this.cursorY += amount;
  }

  private divider(): void {
    const line = this.add.rectangle(this.contentLeft, this.cursorY, this.contentWidth, 1, EDGE).setOrigin(0);
    this.content?.add(line);
    this.cursorY += 7;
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
      fontFamily: UI_FONT,
      fontSize: `${options.small ? 10 : 12}px`,
      color: disabled ? TEXT_MUTED : primary ? "#ffffff" : TEXT,
      wordWrap: { width: Math.max(40, width - 14) },
    });
    const height = Math.max(options.height ?? 28, text.height + 12);
    const bg = this.add
      .rectangle(x, y, width, height, primary ? ACCENT : SURFACE)
      .setOrigin(0)
      .setStrokeStyle(1, primary ? ACCENT : EDGE);
    if (!disabled) {
      bg.setInteractive({ useHandCursor: true });
      bg.on("pointerdown", onClick);
      bg.on("pointerover", () => bg.setFillStyle(primary ? ACCENT_HOVER : SURFACE_MUTED));
      bg.on("pointerout", () => bg.setFillStyle(primary ? ACCENT : SURFACE));
    }
    text.setPosition(x + 7, y + (height - text.height) / 2);
    this.content?.add(bg);
    this.content?.add(text);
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
    const gap = 5;
    const width = (this.contentWidth - gap * (items.length - 1)) / items.length;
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
    const color = banner.tag === "INCORRECT" ? TEXT_DANGER : banner.tag === "SOLVED" || banner.tag === "CONFIRMED" ? TEXT_SUCCESS : TEXT_ACCENT;
    this.addText(`[${banner.tag}] ${banner.text}`, { size: 11, color, wrap: this.contentWidth });
    this.cursorY += 2;
    this.button("Got it", () => this.session.dispatch({ t: "banner-x" }), { small: true, height: 24 });
    this.divider();
  }

  private renderBrief(caseFile: CaseFile): void {
    this.heading(`Level ${this.session.state.levelNum}: ${caseFile.title}`);
    this.body(caseFile.brief, TEXT);
    this.body(`7 stages · 4 suspects · ${formatTime(caseFile.timeLimit)} on the clock.`);
    this.body(`Case file: ${caseFile.map.caseNo} · ${caseFile.map.stamp}`);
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
      this.body(`The culprit was ${culprit?.name ?? "unknown"} (${culprit?.trait ?? "?"}).`, TEXT);
      this.body(`+${result.pts ?? 0} points (100 case + ${result.timeB ?? 0} time + 50 final).`);
    } else {
      this.body(result.reason ?? "The trail went cold.", TEXT);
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

  /* --------------------------------- hub --------------------------------- */

  private renderHub(caseFile: CaseFile): void {
    const state = this.session.state;
    const done = STAGE_IDS.filter((id) => state.stages[id].status === "confirmed").length;
    this.heading(caseFile.title);
    this.body(caseFile.brief);
    this.body(`${done} / 6 deductions confirmed · ${state.score} points · ${formatTime(state.timeLeft)} left`, TEXT_ACCENT);

    this.heading("Detective Board");
    for (const stage of STAGES) {
      const progress = state.stages[stage.id];
      const current = progress.status === "available" || progress.status === "in-progress" || progress.status === "incorrect";
      this.button(
        `${stage.n} ${stage.label} - ${stage.title} [${STATUS_LABEL[progress.status] ?? progress.status}]`,
        () => this.session.dispatch({ t: "stage-open", id: stage.id }),
        {
          disabled: progress.status === "locked",
          primary: current,
        },
      );
    }

    this.heading("Suspect Dossiers");
    for (const suspect of caseFile.suspects) {
      const mark = state.whoMarks[suspect.id];
      const reveal = state.cheats.reveal && suspect.id === caseFile.culpritId;
      const label = reveal ? "Culprit" : mark === "cleared" ? "Cleared" : mark === "suspect" ? "Suspect" : "Unverified";
      this.body(`${suspect.name} - ${suspect.trait} · ${suspect.role} [${label}]`, reveal ? TEXT_DANGER : TEXT);
    }

    this.heading("Case File");
    for (const id of STAGE_IDS) {
      const links = Object.keys(state.links).filter((eid) => (state.links[eid] ?? []).includes(id)).length;
      const meta = STAGES.find((stage) => stage.id === id);
      const status = state.stages[id].status;
      this.body(
        `${meta?.label ?? id}: ${STATUS_LABEL[status] ?? status} · ${links ? `${links} evidence link${links === 1 ? "" : "s"}` : "no evidence linked"}`,
        status === "confirmed" ? TEXT_SUCCESS : TEXT_MUTED,
      );
    }
    this.button("Open Evidence Board", () => this.session.dispatch({ t: "open-view", view: "evidence" }), {
      primary: true,
    });

    const next = STAGES.find((stage) => {
      const status = state.stages[stage.id].status;
      return status === "available" || status === "incorrect";
    });
    if (next) {
      this.note(`Next: ${next.label} - ${next.title}`, TEXT_ACCENT);
    }

    this.heading("Case Notes");
    this.body(`Clue found: ${caseFile.cctv}`, TEXT);
    if (state.log.length) {
      for (const line of state.log.slice(-4)) this.note(line);
    }
  }

  /* -------------------------------- stages ------------------------------- */

  private renderStage(id: StageId, caseFile: CaseFile): void {
    const meta = STAGES.find((stage) => stage.id === id);
    const progress = this.session.state.stages[id];
    if (!meta) return;
    this.heading(`${meta.n} ${meta.label} - ${meta.title}`);
    this.body(meta.desc);
    this.body(`Status: ${STATUS_LABEL[progress.status] ?? progress.status} · Output: ${meta.out}`);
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
      this.button(
        `${picked ? "[x]" : "[ ]"} ${clue.label} - ${clue.text} → ${clue.pointsTo} (${clue.why})${answer ? "  ★ USE THIS" : ""}`,
        () => this.session.dispatch({ t: "clue-toggle", cid: clue.id }),
        { disabled: locked, small: true },
      );
    }

    this.heading("Place Suspects");
    const placed = caseFile.suspects.filter((suspect) => state.suspectPlacements[suspect.id]).length;
    this.body(`${placed} / 4 placed. Tap a suspect, then a room on the map.`);
    for (const statement of caseFile.map.statements) {
      const roomId = state.suspectPlacements[statement.sid];
      const room = roomId ? caseFile.map.rooms.find((entry) => entry.id === roomId) : undefined;
      const active = this.activeSuspect === statement.sid;
      this.button(
        `${active ? "▶ " : ""}${statement.name} (${statement.role}) - ${room ? `At ${room.name}` : "not placed"}\n${statement.hint}\n${statement.quote}`,
        () => {
          this.activeSuspect = this.activeSuspect === statement.sid ? null : statement.sid;
          this.whereDetail = null;
          this.render();
        },
        { small: true, primary: active, disabled: locked },
      );
    }
    this.button(
      "Check positions",
      () => this.session.dispatch({ t: "check-positions" }),
      { disabled: locked || placed < 4, small: true },
    );
    if (state.positionsChecked) {
      this.note(
        state.positionsOk
          ? "All positions match. Now choose the two strongest clues."
          : "Some positions do not match the alibis. Move the pins and check again.",
        state.positionsOk ? TEXT_SUCCESS : TEXT_DANGER,
      );
    }

    this.heading("Floor Plan");
    this.renderMap(caseFile);

    if (this.whereDetail) this.renderRoomDetail(caseFile, this.whereDetail);
  }

  private renderMap(caseFile: CaseFile): void {
    const width = this.contentWidth;
    const cellW = width / 8;
    const cellH = Math.max(18, Math.min(30, cellW * 0.55));
    const mapHeight = cellH * 7;
    const top = this.cursorY;
    const left = this.contentLeft;
    const state = this.session.state;

    const frame = this.add.rectangle(left, top, width, mapHeight, 0xfbf6ea).setOrigin(0).setStrokeStyle(2, 0x4a3a2a);
    this.content?.add(frame);

    for (const room of caseFile.map.rooms) {
      const x = left + (room.col - 1) * cellW;
      const y = top + (room.row - 1) * cellH;
      const w = room.cw * cellW - 2;
      const h = room.ch * cellH - 2;
      const fill = Number.parseInt(room.fill.replace("#", ""), 16) || 0xeee4d2;
      const rect = this.add.rectangle(x + 1, y + 1, w, h, fill).setOrigin(0).setStrokeStyle(1, 0x6b5a45);
      rect.setInteractive({ useHandCursor: true });
      rect.on("pointerdown", () => {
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
      this.content?.add(rect);
      const label = this.add
        .text(x + w / 2, y + h / 2, room.name, {
          fontFamily: UI_FONT,
          fontSize: `${Math.max(6, Math.min(9, cellW * 0.11))}px`,
          color: "#2b1a12",
          fontStyle: "bold",
          align: "center",
          wordWrap: { width: Math.max(20, w - 4) },
        })
        .setOrigin(0.5);
      this.content?.add(label);

      const answerSpot = caseFile.map.suspectSpots.find((spot) => spot.roomId === room.id);
      const placedSuspect = caseFile.suspects.find((suspect) => state.suspectPlacements[suspect.id] === room.id);
      if (answerSpot && (state.positionsOk || state.cheats.whereHints)) {
        const dot = this.add.circle(x + w - 10, y + 10, 6, SUCCESS).setStrokeStyle(1, 0xffffff);
        this.content?.add(dot);
      } else if (placedSuspect) {
        const dot = this.add.circle(x + w - 10, y + 10, 6, ACCENT).setStrokeStyle(1, 0xffffff);
        this.content?.add(dot);
      }
    }

    this.cursorY = top + mapHeight + 6;
    this.note("Tap a room for details; with a suspect active, tap a room to place them.");
    if (state.positionsOk) {
      this.note("Suspect positions confirmed on the map.", TEXT_SUCCESS);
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
    this.body(`${room.zone} · mark: ${room.mark}`, TEXT);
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
      { label: "Close detail", onClick: () => { this.whereDetail = null; this.render(); } },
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
      this.body(`${got ? "[x]" : "[ ]"} ${hotspot?.label ?? id}`, got ? TEXT_SUCCESS : TEXT_MUTED);
    }

    this.heading("Crime Scene");
    const width = this.contentWidth;
    const scale = width / 800;
    const sceneHeight = 440 * scale;
    const top = this.cursorY;
    const left = this.contentLeft;
    const wall = this.add.rectangle(left, top, width, sceneHeight * 0.68, 0x5b6884).setOrigin(0);
    const floor = this.add.rectangle(left, top + sceneHeight * 0.68, width, sceneHeight * 0.32, 0x8a6b4d).setOrigin(0);
    const rug = this.add.ellipse(left + width * 0.55, top + sceneHeight * 0.86, width * 0.5, sceneHeight * 0.18, 0xa8435a);
    this.content?.add([wall, floor, rug]);

    for (const hotspot of caseFile.hotspots) {
      this.drawHotspot(hotspot, left, top, scale);
    }
    this.cursorY = top + sceneHeight + 8;

    const found = caseFile.hotspots.filter((hotspot) => state.found.some((entry) => entry.id === hotspot.id));
    this.heading("Collected Evidence");
    if (found.length === 0) this.note("Nothing collected yet. Tap the pulsing objects in the scene.");
    for (const hotspot of found) {
      this.body(`${hotspot.clue.title}${hotspot.clue.key ? " (KEY)" : ""}`, hotspot.clue.key ? TEXT_WARNING : TEXT);
      this.note(hotspot.clue.text);
    }

    this.heading("Scene File");
    for (const entry of caseFile.map.evidence) {
      this.body(`${entry.label}: ${entry.text}`);
    }
    if (state.hints.when || state.hints.why) {
      const leads = [state.hints.when ? "the broken clock points to WHEN" : "", state.hints.why ? "a hidden note points to WHY" : ""]
        .filter(Boolean)
        .join(" and ");
      this.body(`New lead: ${leads}.`, TEXT_ACCENT);
    }
    if (progress.status === "completed") this.note("All mystery objects recovered.", TEXT_SUCCESS);
  }

  private drawHotspot(hotspot: Hotspot, left: number, top: number, scale: number): void {
    const state = this.session.state;
    const found = state.found.some((entry) => entry.id === hotspot.id);
    const keyHint = state.cheats.keys && hotspot.clue.key && !found;
    const x = left + hotspot.x * scale;
    const y = top + hotspot.y * scale;
    const width = hotspot.w * scale;
    const height = hotspot.h * scale;
    const rect = this.add
      .rectangle(x, y, width, height, found ? SUCCESS : keyHint ? 0x7a5a10 : 0xffffff)
      .setOrigin(0)
      .setAlpha(found ? 0.22 : keyHint ? 0.3 : 0.06)
      .setStrokeStyle(keyHint ? 2 : 1, found ? SUCCESS : keyHint ? WARNING : 0xffffff);
    if (!found) {
      rect.setInteractive({ useHandCursor: true });
      rect.on("pointerdown", () => this.session.dispatch({ t: "hidden-search", hid: hotspot.id }));
    }
    this.content?.add(rect);
    const label = this.add
      .text(x + 3, y + 2, found ? "✓" : hotspot.label, {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(6, Math.min(9, 9 * scale * 8))}px`,
        color: found ? "#d1fae5" : "#f8fafc",
        fontStyle: "bold",
      })
      .setAlpha(found ? 1 : 0.85);
    this.content?.add(label);
  }

  /* -------------------------------- WHEN --------------------------------- */

  private renderWhen(caseFile: CaseFile): void {
    const state = this.session.state;
    this.heading("Timeline Slots");
    const gap = 5;
    const slotWidth = (this.contentWidth - gap * 3) / 4;
    const y = this.cursorY;
    for (let i = 0; i < 4; i += 1) {
      const eventId = state.timelineOrder[i];
      const event = eventId ? caseFile.timeline.find((entry) => entry.id === eventId) : undefined;
      const bg = this.add
        .rectangle(this.contentLeft + i * (slotWidth + gap), y, slotWidth, 30, SURFACE_MUTED)
        .setOrigin(0)
        .setStrokeStyle(1, EDGE);
      this.content?.add(bg);
      const text = this.add
        .text(this.contentLeft + i * (slotWidth + gap) + slotWidth / 2, y + 15, event?.time ?? "?", {
          fontFamily: UI_FONT,
          fontSize: "10px",
          color: event ? TEXT : TEXT_MUTED,
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      this.content?.add(text);
    }
    this.cursorY = y + 36;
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

  /* -------------------------------- WHO ---------------------------------- */

  private renderWho(caseFile: CaseFile): void {
    const state = this.session.state;
    for (const suspect of caseFile.suspects) {
      const mark = state.whoMarks[suspect.id];
      const reveal = state.cheats.reveal && suspect.id === caseFile.culpritId;
      const asked = state.whoAsked[suspect.id] ?? [];
      this.heading(`${suspect.name} - ${suspect.trait}`);
      this.body(`${suspect.role} · ${reveal ? "Culprit" : mark ? STATUS_LABEL[mark] : "Unasked"}`, reveal ? TEXT_DANGER : TEXT_MUTED);

      const row = caseFile.interrogation.find((entry) => entry.sid === suspect.id);
      if (asked.length && row) {
        for (const question of asked) {
          const answer = question === "alibi" ? row.alibi : question === "whereabouts" ? row.whereabouts : row.item;
          this.note(`${question === "alibi" ? "Alibi" : question === "whereabouts" ? "Evening" : "Item"}: ${answer}`);
        }
      } else {
        this.note("No statement taken yet. Ask a question below.");
      }

      this.buttonRow([
        { label: "Ask alibi", disabled: asked.includes("alibi"), onClick: () => this.session.dispatch({ t: "who-ask", sid: suspect.id, q: "alibi" }) },
        { label: "Ask evening", disabled: asked.includes("whereabouts"), onClick: () => this.session.dispatch({ t: "who-ask", sid: suspect.id, q: "whereabouts" }) },
        { label: "Ask item", disabled: asked.includes("item"), onClick: () => this.session.dispatch({ t: "who-ask", sid: suspect.id, q: "item" }) },
      ]);
      this.buttonRow([
        { label: "Clear", disabled: mark === "cleared", onClick: () => this.session.dispatch({ t: "who-mark", sid: suspect.id, mark: "cleared" }) },
        { label: "Suspect", primary: mark === "suspect", disabled: mark === "suspect", onClick: () => this.session.dispatch({ t: "who-mark", sid: suspect.id, mark: "suspect" }) },
      ]);
      this.divider();
    }
  }

  /* -------------------------------- HOW ---------------------------------- */

  private renderHow(caseFile: CaseFile): void {
    const state = this.session.state;
    this.heading("Elimination Grid");
    for (const rule of caseFile.grid.rules) this.note(rule, TEXT);
    this.body("Cycle each cell ? → Y → N. Exactly one cell stays Y.");

    for (const row of caseFile.grid.rows) {
      this.heading(row.label);
      for (const col of caseFile.grid.cols) {
        const key = `${row.id}:${col.id}`;
        const value = state.gridMarks[key] ?? "?";
        this.button(`${value}  ${col.label}`, () => this.session.dispatch({ t: "grid-mark", row: row.id, col: col.id }), {
          small: true,
          height: 24,
        });
      }
    }
    this.button("Check grid", () => this.session.dispatch({ t: "grid-check" }), { primary: true });
  }

  /* -------------------------------- WHY ---------------------------------- */

  private renderWhy(caseFile: CaseFile): void {
    const state = this.session.state;
    this.heading("Motive Board");
    this.body("Pick two nodes to connect them. Undo a link with x.");
    for (const node of caseFile.motive.nodes) {
      const selected = state.motiveSel === node.id;
      this.button(`${node.kind.toUpperCase()} · ${node.label}`, () => this.session.dispatch({ t: "motive-pick", nid: node.id }), {
        small: true,
        primary: selected,
      });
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

  /* -------------------------------- FINAL -------------------------------- */

  private renderFinal(caseFile: CaseFile): void {
    const state = this.session.state;
    this.heading("Case Summary");
    for (const id of STAGE_IDS) {
      const meta = STAGES.find((stage) => stage.id === id);
      const progress = state.stages[id];
      const linked = Object.keys(state.links).some((eid) => (state.links[eid] ?? []).includes(id));
      this.body(`${meta?.label ?? id}: ${progress.answer ?? "Not answered"} · ${STATUS_LABEL[progress.status] ?? progress.status}${linked ? " · linked" : " · no evidence"}`, linked ? TEXT : TEXT_MUTED);
    }
    this.heading("Name the culprit");
    this.buttonRow(
      caseFile.suspects.map((suspect) => ({
        label: `${suspect.name}\n${suspect.trait}`,
        primary: state.finalPick === suspect.id,
        onClick: () => {
          state.finalPick = suspect.id;
          this.render();
        },
      })),
    );
    this.button(
      "Close the case",
      () => {
        if (state.finalPick) this.session.dispatch({ t: "final-close", sid: state.finalPick });
      },
      { primary: true, disabled: !state.finalPick },
    );
  }

  /* ------------------------------- EVIDENCE ------------------------------ */

  private renderEvidence(caseFile: CaseFile): void {
    const state = this.session.state;
    this.heading("Evidence Board");
    this.body("Link evidence to a deduction to confirm it, or connect two clues to reveal a relationship.");
    this.buttonRow([
      { label: "By Stage", primary: this.evidenceTab === "stage", onClick: () => { this.evidenceTab = "stage"; this.render(); } },
      { label: "Connections", primary: this.evidenceTab === "pairs", onClick: () => { this.evidenceTab = "pairs"; this.render(); } },
    ]);

    const pending = STAGE_IDS.filter((id) => state.stages[id].status === "completed");
    if (pending.length) {
      this.body("Solved deductions waiting for confirmation:", TEXT_SUCCESS);
      this.buttonRow(
        pending.map((id) => ({
          label: `Confirm ${id.toUpperCase()}`,
          onClick: () => this.session.dispatch({ t: "confirm-stage", id }),
        })),
      );
    }

    if (this.evidenceTab === "stage") {
      for (const evidence of caseFile.evidence) {
        this.renderEvidenceCard(evidence, (stageId) => this.session.dispatch({ t: "link-stage", eid: evidence.id, sid: stageId }));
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
    this.heading(`${evidence.key ? "KEY · " : ""}${evidence.label}`);
    this.note(evidence.text);
    this.buttonRow(
      STAGE_IDS.map((stageId) => ({
        label: STAGES.find((stage) => stage.id === stageId)?.label ?? stageId,
        primary: linked.includes(stageId),
        onClick: () => onStage(stageId),
      })),
    );
    this.divider();
  }
}
