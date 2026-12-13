/*
 * Phaser view for Border Desk: the border gate desk with the applicant booth,
 * the document tray, a draggable paper table and the rule book. All rules and
 * campaign state live in logic.ts / levels.ts / session.ts.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  DOC_ORDER,
  DOC_TYPES,
  clamp,
  docFields,
  formatSigned,
  makeFace,
  presentDocs,
  refKey,
  type DocKind,
} from "./logic";
import { BorderDeskSession } from "./session";

const FONT = "Segoe UI, system-ui, -apple-system, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111a2e;
const PANEL_ALT = tokenColor("color-surface-muted", "dark") ?? 0x16213a;
const BORDER = tokenColor("color-border", "dark") ?? 0x243149;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x818cf8;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x34d399;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const WARNING = tokenColor("color-warning", "dark") ?? 0xfbbf24;

const TEXT_CSS = tokenValue("color-text", "dark") || "#e2e8f0";
const MUTED_CSS = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT_CSS = tokenValue("color-primary", "dark") || "#818cf8";
const SUCCESS_CSS = tokenValue("color-success", "dark") || "#34d399";
const DANGER_CSS = tokenValue("color-danger", "dark") || "#f87171";
const WARNING_CSS = tokenValue("color-warning", "dark") || "#fbbf24";

const PAPER = 0xf8fafc;
const PAPER_LINE = 0xcbd5e1;
const INK = "#0f172a";
const INK_MUTED = "#64748b";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface DeskLayout {
  width: number;
  height: number;
  compact: boolean;
  rules: Rect | null;
  desk: Rect;
  top: Rect;
  table: Rect;
  feedback: Rect;
  actions: Rect;
  padInset: number;
}

interface DocPlacement {
  x: number;
  y: number;
}

interface DragState {
  kind: DocKind;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  moved: boolean;
  node: Phaser.GameObjects.Container;
  width: number;
  height: number;
}

export interface BorderDeskSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class BorderDeskScene extends Phaser.Scene {
  readonly session: BorderDeskSession;

  private readonly shell: GameShell;
  private readonly hooks: BorderDeskSceneHooks;
  private root: Phaser.GameObjects.Container | null = null;
  private timerBar: Phaser.GameObjects.Rectangle | null = null;
  private timerBarBg: Phaser.GameObjects.Rectangle | null = null;

  private readonly openDocs = new Map<DocKind, DocPlacement>();
  private readonly marks = new Set<string>();
  private readonly docNodes = new Map<DocKind, Phaser.GameObjects.Container>();
  private drag: DragState | null = null;

  private tableRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private docWidth = 240;
  private rulesOpen = false;
  private focusIndex = 0;
  private lastApplicantKey = "";
  private lastTimeSec = -1;
  private padsVisible = false;
  private busy = false;

  constructor(shell: GameShell, hooks: BorderDeskSceneHooks) {
    super("border-desk");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BorderDeskSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();
    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.shell.setPadsVisible(this.padsVisible);
    this.bindInput();
    this.scale.on("resize", this.build, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.build, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
    });
    this.build();
  }

  update(_time: number, delta: number): void {
    this.readPadControls();
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      this.drawTimer();
      return;
    }
    const timedOut = this.session.tick(Math.min(delta, 250));
    if (timedOut) this.afterDecision();
    this.drawTimer();
    if (this.session.timeSec !== this.lastTimeSec) {
      this.lastTimeSec = this.session.timeSec;
      this.updateHud();
    }
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    this.updateHud();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.restart();
    this.resetDesk();
    this.build();
  }

  /* -------------------------------- cheats ------------------------------- */

  addTimeCheat(): void {
    this.session.addTime();
    this.build();
  }

  toggleFreezeCheat(): boolean {
    const on = this.session.toggleFreeze();
    this.build();
    return on;
  }

  toggleHintCheat(): boolean {
    const on = this.session.toggleHint();
    this.build();
    return on;
  }

  toggleAdviceCheat(): boolean {
    const on = this.session.toggleAdvice();
    this.build();
    return on;
  }

  toggleNoPenaltyCheat(): boolean {
    const on = this.session.toggleNoPenalty();
    this.build();
    return on;
  }

  addMoneyCheat(): void {
    this.session.addMoney();
    this.build();
  }

  autoDecideCheat(): void {
    const outcome = this.session.autoDecide();
    if (outcome) this.afterDecision();
    else this.build();
  }

  skipDayCheat(): void {
    this.session.skipDay();
    this.afterDecision();
  }

  /* ------------------------------ rendering ------------------------------ */

  private build(): void {
    if (!this.sys.isActive()) return;
    this.busy = true;
    this.root?.destroy(true);
    this.root = this.add.container(0, 0);
    this.drag = null;
    this.timerBar = null;
    this.timerBarBg = null;
    this.docNodes.clear();

    const applicantKey = `${this.session.day}:${this.session.idx}`;
    if (this.lastApplicantKey && applicantKey !== this.lastApplicantKey) {
      this.openDocs.clear();
      this.marks.clear();
      this.focusIndex = 0;
    }
    this.lastApplicantKey = applicantKey;

    if (this.session.phase === "brief") this.buildBrief();
    else if (this.session.phase === "work") this.buildWork();
    else this.buildSummary();

    this.updateHud();
    this.busy = false;
  }

  private computeLayout(): DeskLayout {
    const width = this.scale.width;
    const height = this.scale.height;
    const pad = 10;
    const padInset = this.padsVisible ? Math.min(150, height * 0.28) : 10;
    const bottom = height - padInset;
    const wide = width >= 720;
    const rulesW = wide ? clamp(width * 0.24, 200, 260) : 0;
    const deskX = pad + (wide ? rulesW + 8 : 0);
    const deskW = width - deskX - pad;
    const deskH = Math.max(180, bottom - pad * 2);
    const compact = deskH < 440;
    const topH = compact ? 54 : 70;
    const feedbackH = compact ? 28 : 34;
    const actionsH = compact ? 40 : 48;
    const gap = 4;
    const tableY = pad + topH + gap;
    const tableH = Math.max(70, deskH - topH - feedbackH - actionsH - gap * 3);
    return {
      width,
      height,
      compact,
      rules: wide ? { x: pad, y: pad, w: rulesW, h: deskH } : null,
      desk: { x: deskX, y: pad, w: deskW, h: deskH },
      top: { x: deskX, y: pad, w: deskW, h: topH },
      table: { x: deskX, y: tableY, w: deskW, h: tableH },
      feedback: { x: deskX, y: tableY + tableH + gap, w: deskW, h: feedbackH },
      actions: { x: deskX, y: tableY + tableH + gap + feedbackH + gap, w: deskW, h: actionsH },
      padInset,
    };
  }

  private buildWork(): void {
    const L = this.computeLayout();
    this.tableRect = L.table;
    if (L.rules) this.buildRulesPanel(L.rules);
    else if (this.rulesOpen) this.buildRulesOverlay(L);
    this.buildTopStrip(L.top);
    this.buildTable(L.table);
    this.buildFeedback(L.feedback);
    this.buildDecisionButtons(L.actions);
  }

  /* ------------------------------- top strip ------------------------------ */

  private buildTopStrip(rect: Rect): void {
    const app = this.session.current;
    if (!app) return;
    const faceSize = Math.max(30, rect.h - 10);
    const faceX = rect.x + 2;
    const faceY = rect.y + 4;
    this.drawFacePanel(faceX, faceY, faceSize, app.person.face, "person:face");

    const label = this.label(
      faceX + faceSize / 2,
      faceY + faceSize + 2,
      `Pelamar ${this.session.idx + 1}/${this.session.plan.apps.length}`,
      8,
      MUTED_CSS,
    ).setOrigin(0.5, 0);
    this.root?.add(label);

    const kinds = presentDocs(app.docs);
    const trayX = faceX + faceSize + 8;
    const avail = rect.x + rect.w - trayX - 2;
    const gap = 4;
    const cardW = clamp((avail - gap * (kinds.length - 1)) / Math.max(1, kinds.length), 56, 116);
    kinds.forEach((kind, index) => {
      const x = trayX + index * (cardW + gap);
      if (x + cardW > rect.x + rect.w) return;
      const open = this.openDocs.has(kind);
      const focused = index === this.focusIndex % Math.max(1, kinds.length);
      this.buildTrayCard(kind, x, rect.y + 4, cardW, rect.h - 8, open, focused);
    });
  }

  private buildTrayCard(
    kind: DocKind,
    x: number,
    y: number,
    w: number,
    h: number,
    open: boolean,
    focused: boolean,
  ): void {
    const g = this.add.graphics();
    g.fillStyle(open ? ACCENT : PANEL, open ? 0.28 : 1);
    g.fillRoundedRect(x, y, w, h, 8);
    g.lineStyle(1, focused ? ACCENT : BORDER, 1);
    g.strokeRoundedRect(x, y, w, h, 8);
    this.root?.add(g);

    const title = this.label(x + 7, y + 6, DOC_TYPES[kind].title, 10, TEXT_CSS, { fontStyle: "bold" });
    const state = this.label(x + 7, y + 20, open ? "di meja" : "ketuk", 8, open ? ACCENT_CSS : MUTED_CSS);
    this.root?.add(title);
    this.root?.add(state);

    const hit = this.add
      .rectangle(x, y, w, h, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.toggleDoc(kind));
    this.root?.add(hit);
  }

  /* --------------------------------- rules -------------------------------- */

  private buildRulesPanel(rect: Rect): void {
    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 10);
    g.lineStyle(1, BORDER, 1);
    g.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 10);
    this.root?.add(g);

    const header = this.label(rect.x + 12, rect.y + 10, "BUKU ATURAN", 9, MUTED_CSS);
    header.setLetterSpacing(1);
    this.root?.add(header);
    const date = this.label(rect.x + 12, rect.y + 26, this.session.plan.today, 13, TEXT_CSS, { fontStyle: "bold" });
    this.root?.add(date);
    const sub = this.label(rect.x + 12, rect.y + 44, "Tanggal hari ini", 8, MUTED_CSS);
    this.root?.add(sub);

    this.layoutRules(rect.x + 12, rect.y + 64, rect.w - 24, rect.h - 74);
  }

  private buildRulesOverlay(L: DeskLayout): void {
    const rect: Rect = {
      x: L.desk.x,
      y: L.top.y + L.top.h + 4,
      w: L.desk.w,
      h: L.desk.y + L.desk.h - (L.top.y + L.top.h + 4),
    };
    const g = this.add.graphics();
    g.fillStyle(PANEL, 0.98);
    g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 10);
    g.lineStyle(1, ACCENT, 0.8);
    g.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 10);
    this.root?.add(g);

    const title = this.label(rect.x + 12, rect.y + 10, `BUKU ATURAN · ${this.session.plan.today}`, 10, ACCENT_CSS);
    this.root?.add(title);
    this.layoutRules(rect.x + 12, rect.y + 30, rect.w - 24, rect.h - 44);
    this.buildSmallButton(rect.x + rect.w - 64, rect.y + 6, 56, 22, "Tutup", () => {
      this.rulesOpen = false;
      this.build();
    });
  }

  private layoutRules(x: number, y: number, w: number, h: number): void {
    const rules = this.session.plan.rules;
    if (rules.length === 0) return;
    for (let size = 12; size >= 8; size -= 1) {
      const texts = rules.map((rule) =>
        this.add.text(0, 0, rule.text, {
          fontFamily: FONT,
          fontSize: `${size}px`,
          color: TEXT_CSS,
          wordWrap: { width: Math.max(60, w - 12) },
        }),
      );
      const total = texts.reduce((sum, text) => sum + text.height + 6, 0);
      if (total <= h || size === 8) {
        let cursor = y;
        texts.forEach((text) => {
          if (cursor < y + h - 4) {
            text.setPosition(x + 10, cursor);
            this.root?.add(text);
            cursor += text.height + 6;
          } else {
            text.destroy();
          }
        });
        return;
      }
      for (const text of texts) text.destroy();
    }
  }

  /* --------------------------------- table -------------------------------- */

  private buildTable(rect: Rect): void {
    const g = this.add.graphics();
    g.fillStyle(PANEL_ALT, 0.6);
    g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 10);
    g.lineStyle(1, BORDER, 1);
    g.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 10);
    this.root?.add(g);

    if (this.session.phase === "work") {
      const barW = rect.w - 20;
      this.timerBarBg = this.add.rectangle(rect.x + 10, rect.y + 8, barW, 4, BORDER).setOrigin(0, 0.5);
      this.timerBar = this.add.rectangle(rect.x + 10, rect.y + 8, barW, 4, ACCENT).setOrigin(0, 0.5);
      this.root?.add(this.timerBarBg);
      this.root?.add(this.timerBar);
      this.drawTimer();
    }

    const app = this.session.current;
    if (!app) return;
    const kinds = [...this.openDocs.keys()];
    if (kinds.length === 0) {
      const hint = this.label(
        rect.x + rect.w / 2,
        rect.y + rect.h / 2,
        "Ketuk dokumen di atas untuk membukanya",
        11,
        MUTED_CSS,
      ).setOrigin(0.5);
      this.root?.add(hint);
    } else {
      this.docWidth = Math.min(rect.w - 16, Math.max(200, rect.w * 0.62));
      kinds.forEach((kind, index) => {
        const place = this.openDocs.get(kind);
        if (!place) return;
        const x = clamp(place.x, 0, Math.max(0, rect.w - this.docWidth));
        const y = clamp(place.y, 0, Math.max(0, rect.h - 96));
        place.x = x;
        place.y = y;
        const node = this.buildDoc(kind, rect.x + x, rect.y + y, this.docWidth, index);
        this.docNodes.set(kind, node);
      });
    }

    if (this.session.advice && this.session.phase === "work") {
      const advice = this.add.graphics();
      advice.fillStyle(WARNING, 0.22);
      advice.fillRect(rect.x + 1, rect.y + rect.h - 22, rect.w - 2, 21);
      this.root?.add(advice);
      const label = this.label(rect.x + 8, rect.y + rect.h - 19, this.adviceText(), 9, WARNING_CSS, {
        wordWrap: { width: rect.w - 16 },
      });
      this.root?.add(label);
    }
  }

  private buildDoc(kind: DocKind, x: number, y: number, width: number, depth: number): Phaser.GameObjects.Container {
    const app = this.session.current;
    const meta = DOC_TYPES[kind];
    const doc = app?.docs[kind];
    const compact = this.scale.height < 560;
    const headerH = compact ? 20 : 24;
    const padding = 7;
    const rowH = compact ? 14 : 17;
    const photoSize = compact ? 38 : 46;
    const fields = doc ? docFields(kind, doc) : [];
    const bodyH = Math.max(meta.photo ? photoSize : 0, fields.length * rowH);
    const height = headerH + bodyH + padding * 2 + 2;

    const container = this.add.container(x, y).setDepth(depth);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25);
    g.fillRoundedRect(2, 3, width, height, 8);
    g.fillStyle(PAPER, 1);
    g.fillRoundedRect(0, 0, width, height, 8);
    g.lineStyle(1, PAPER_LINE, 1);
    g.strokeRoundedRect(0, 0, width, height, 8);

    const accent = kind === "passport" ? 0x475569 : kind === "workcard" ? 0xa16207 : ACCENT;
    g.fillStyle(accent, 1);
    g.fillRoundedRect(0, 0, 4, headerH, { tl: 8, tr: 0, bl: 0, br: 0 });
    g.lineStyle(1, PAPER_LINE, 1);
    g.lineBetween(0, headerH, width, headerH);
    container.add(g);

    const title = this.add.text(10, compact ? 4 : 5, meta.title, {
      fontFamily: FONT,
      fontSize: compact ? "10px" : "11px",
      fontStyle: "bold",
      color: INK,
    });
    const issuer = this.add
      .text(width - 8, compact ? 6 : 7, meta.issuer, {
        fontFamily: FONT,
        fontSize: "8px",
        color: INK_MUTED,
      })
      .setOrigin(1, 0);
    container.add(title);
    container.add(issuer);

    const close = this.add
      .text(width - 8, compact ? 3 : 4, "\u00d7", { fontFamily: FONT, fontSize: "13px", color: INK_MUTED })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true });
    close.on("pointerdown", () => this.closeDoc(kind));
    container.add(close);

    const bodyY = headerH + padding;
    let fieldX = 10;
    if (meta.photo) {
      const seed = doc && "face" in doc && typeof doc.face === "number" ? doc.face : (app?.person.face ?? 1);
      this.drawFace(g, 10, bodyY, photoSize, seed, 4);
      const key = `${kind}:face`;
      if (this.marks.has(key)) {
        g.lineStyle(2, WARNING, 0.95);
        g.strokeRoundedRect(9, bodyY - 1, photoSize + 2, photoSize + 2, 4);
      }
      if (this.hintRefs().has(key)) {
        g.lineStyle(2, DANGER, 1);
        g.strokeRoundedRect(8, bodyY - 2, photoSize + 4, photoSize + 4, 4);
      }
      const photoHit = this.add
        .rectangle(10, bodyY, photoSize, photoSize, 0xffffff, 0.001)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      photoHit.on("pointerdown", () => this.toggleMark(key));
      container.add(photoHit);
      fieldX += photoSize + 8;
    }

    const fieldW = width - fieldX - 8;
    const refs = this.hintRefs();
    fields.forEach((field, index) => {
      const rowY = bodyY + index * rowH;
      const key = `${kind}:${field.key}`;
      if (this.marks.has(key)) {
        g.fillStyle(WARNING, 0.24);
        g.fillRoundedRect(fieldX - 2, rowY - 1, fieldW + 2, rowH - 1, 3);
      }
      if (refs.has(key)) {
        g.lineStyle(1.5, DANGER, 1);
        g.strokeRoundedRect(fieldX - 2, rowY - 1, fieldW + 2, rowH - 1, 3);
      }
      const label = this.add.text(fieldX, rowY + 1, field.label, {
        fontFamily: FONT,
        fontSize: compact ? "8px" : "9px",
        color: INK_MUTED,
      });
      const value = this.add
        .text(fieldX + fieldW, rowY + 1, field.value, {
          fontFamily: FONT,
          fontSize: compact ? "8px" : "9px",
          fontStyle: "bold",
          color: INK,
        })
        .setOrigin(1, 0);
      container.add(label);
      container.add(value);
      const hit = this.add
        .rectangle(fieldX, rowY, fieldW, rowH - 1, 0xffffff, 0.001)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.toggleMark(key));
      container.add(hit);
    });

    const headerHit = this.add
      .rectangle(0, 0, width - 18, headerH, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    headerHit.on("pointerdown", () => this.beginDrag(kind, container, width, height));
    container.add(headerHit);

    const maxHeight = this.tableRect.h - 8;
    if (maxHeight > 40 && height > maxHeight) {
      container.setScale(Math.max(0.55, maxHeight / height));
    }

    this.root?.add(container);
    return container;
  }

  /* -------------------------------- feedback ------------------------------- */

  private buildFeedback(rect: Rect): void {
    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 8);
    g.lineStyle(1, BORDER, 0.8);
    g.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 8);
    this.root?.add(g);

    const feedback = this.session.feedback;
    const text = feedback?.text ?? "Periksa dokumen, cocokkan dengan aturan, lalu putuskan.";
    const color = feedback ? (feedback.ok ? SUCCESS_CSS : DANGER_CSS) : MUTED_CSS;
    const label = this.label(rect.x + 10, rect.y + 6, text, rect.h < 32 ? 9 : 10, color, {
      wordWrap: { width: rect.w - 90 },
    });
    this.root?.add(label);

    if (!this.computeLayout().rules) {
      this.buildSmallButton(rect.x + rect.w - 72, rect.y + 5, 64, rect.h - 10, "Aturan", () => {
        this.rulesOpen = !this.rulesOpen;
        this.build();
      });
    }
  }

  private adviceText(): string {
    const app = this.session.current;
    if (!app) return "";
    return app.truth.bad
      ? `Saran: TOLAK - ${app.truth.reasons.join(", ")}`
      : "Saran: SETUJUI - semua aturan terpenuhi";
  }

  private buildDecisionButtons(rect: Rect): void {
    const gap = 8;
    const w = (rect.w - gap) / 2;
    this.buildActionButton(rect.x, rect.y, w, rect.h, "Tolak  (D)", DANGER, () => this.decide("deny"));
    this.buildActionButton(rect.x + w + gap, rect.y, w, rect.h, "Setujui  (A)", SUCCESS, () =>
      this.decide("approve"),
    );
  }

  /* -------------------------------- buttons -------------------------------- */

  private buildActionButton(x: number, y: number, w: number, h: number, text: string, color: number, onClick: () => void): void {
    const g = this.add.graphics();
    g.fillStyle(color, 0.9);
    g.fillRoundedRect(x, y, w, h, 8);
    this.root?.add(g);
    const label = this.label(x + w / 2, y + h / 2, text, h < 44 ? 11 : 13, "#ffffff", { fontStyle: "bold" }).setOrigin(0.5);
    this.root?.add(label);
    const hit = this.add
      .rectangle(x, y, w, h, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", onClick);
    this.root?.add(hit);
  }

  private buildSmallButton(x: number, y: number, w: number, h: number, text: string, onClick: () => void): void {
    const g = this.add.graphics();
    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(x, y, w, h, 6);
    g.lineStyle(1, BORDER, 1);
    g.strokeRoundedRect(x, y, w, h, 6);
    this.root?.add(g);
    const label = this.label(x + w / 2, y + h / 2, text, Math.min(10, h - 8), TEXT_CSS).setOrigin(0.5);
    this.root?.add(label);
    const hit = this.add
      .rectangle(x, y, w, h, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", onClick);
    this.root?.add(hit);
  }

  /* ------------------------------- brief/summary ---------------------------- */

  private buildBrief(): void {
    const L = this.computeLayout();
    const plan = this.session.plan;
    const day = this.session.day;
    const cardW = Math.min(560, L.width - 24);
    const x = (L.width - cardW) / 2;
    const y = 16;
    const maxH = L.height - (this.padsVisible ? L.padInset : 12) - 24;

    const container = this.add.container(0, 0);
    const inner: Phaser.GameObjects.GameObject[] = [];
    const g = this.add.graphics();
    g.fillStyle(PAPER, 1);
    g.fillRoundedRect(0, 0, cardW, 420, 12);
    g.lineStyle(1, PAPER_LINE, 1);
    g.strokeRoundedRect(0, 0, cardW, 420, 12);
    inner.push(g);

    let cursor = 18;
    inner.push(this.add.text(18, cursor, `Hari ${day}`, { fontFamily: FONT, fontSize: "22px", fontStyle: "bold", color: INK }));
    cursor += 32;
    inner.push(this.add.text(18, cursor, plan.today, { fontFamily: FONT, fontSize: "12px", color: INK_MUTED }));
    cursor += 24;
    inner.push(
      this.add.text(18, cursor, "Aturan hari ini", { fontFamily: FONT, fontSize: "13px", fontStyle: "bold", color: INK }),
    );
    cursor += 20;

    const ruleFont = L.compact ? 9 : 11;
    plan.rules.forEach((rule, index) => {
      const text = this.add.text(24, cursor, `• ${rule.text}`, {
        fontFamily: FONT,
        fontSize: `${ruleFont}px`,
        color: INK,
        wordWrap: { width: cardW - 48 },
      });
      inner.push(text);
      cursor += text.height + 3;
      if (index === plan.rules.length - 1) cursor += 6;
    });

    cursor += 4;
    const stats: [string, string][] = [
      ["Pelamar", String(plan.apps.length)],
      ["Waktu per pelamar", `${plan.timeLimit} detik`],
      ["Upah per keputusan benar", String(plan.pay)],
      ["Denda per kesalahan", "5"],
      ["Biaya hidup hari ini", String(plan.expenses)],
    ];
    for (const [key, value] of stats) {
      inner.push(this.add.text(18, cursor, key, { fontFamily: FONT, fontSize: "10px", color: INK_MUTED }));
      inner.push(
        this.add
          .text(cardW - 18, cursor, value, { fontFamily: FONT, fontSize: "10px", fontStyle: "bold", color: INK })
          .setOrigin(1, 0),
      );
      cursor += 16;
    }

    cursor += 10;
    const buttonW = cardW - 36;
    const bg = this.add.graphics();
    bg.fillStyle(ACCENT, 1);
    bg.fillRoundedRect(18, cursor, buttonW, 40, 8);
    inner.push(bg);
    inner.push(
      this.add
        .text(18 + buttonW / 2, cursor + 20, "Mulai shift  (Spasi)", {
          fontFamily: FONT,
          fontSize: "13px",
          fontStyle: "bold",
          color: "#ffffff",
        })
        .setOrigin(0.5),
    );
    const hit = this.add
      .rectangle(18, cursor, buttonW, 40, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.beginDay());
    inner.push(hit);

    cursor += 54;
    g.clear();
    g.fillStyle(PAPER, 1);
    g.fillRoundedRect(0, 0, cardW, cursor, 12);
    g.lineStyle(1, PAPER_LINE, 1);
    g.strokeRoundedRect(0, 0, cardW, cursor, 12);

    container.add(inner);
    container.setPosition(x, y);
    container.setScale(Math.min(1, maxH / cursor));
    this.root?.add(container);
  }

  private buildSummary(): void {
    const L = this.computeLayout();
    const over = this.session.phase === "over";
    const report = this.session.report;
    const cardW = Math.min(520, L.width - 24);
    const maxH = L.height - (this.padsVisible ? L.padInset : 12) - 24;
    const container = this.add.container(0, 0);
    const inner: Phaser.GameObjects.GameObject[] = [];
    const g = this.add.graphics();
    inner.push(g);

    let cursor = 18;
    inner.push(
      this.add.text(18, cursor, over ? "Kredit habis" : `Hari ${this.session.day} selesai`, {
        fontFamily: FONT,
        fontSize: "20px",
        fontStyle: "bold",
        color: INK,
      }),
    );
    cursor += 32;
    inner.push(
      this.add.text(18, cursor, over ? "Permainan berakhir. Mulai shift baru dari hari 1." : "Laporan shift", {
        fontFamily: FONT,
        fontSize: "11px",
        color: INK_MUTED,
      }),
    );
    cursor += 24;

    const rows: [string, string][] = [
      ["Keputusan benar", String(this.session.correct)],
      ["Kesalahan", String(this.session.mistakes)],
    ];
    if (report) {
      rows.push(
        ["Upah", formatSigned(report.wage)],
        ["Denda", formatSigned(-report.penalty)],
        ["Bonus tanpa salah", formatSigned(report.bonus)],
        ["Biaya hidup", formatSigned(-report.expenses)],
        ["Saldo", `${this.session.money} (${formatSigned(report.net)})`],
      );
    }
    rows.push(["Skor", String(this.session.score)]);
    rows.push(["Skor terbaik", String(this.session.best)]);

    for (const [key, value] of rows) {
      inner.push(this.add.text(18, cursor, key, { fontFamily: FONT, fontSize: "11px", color: INK_MUTED }));
      inner.push(
        this.add
          .text(cardW - 18, cursor, value, { fontFamily: FONT, fontSize: "11px", fontStyle: "bold", color: INK })
          .setOrigin(1, 0),
      );
      cursor += 18;
    }
    if (this.session.cheated) {
      inner.push(
        this.add.text(18, cursor, "Cheat aktif: skor terbaik tidak disimpan.", {
          fontFamily: FONT,
          fontSize: "9px",
          color: "#b45309",
        }),
      );
      cursor += 18;
    }

    cursor += 8;
    const buttonW = cardW - 36;
    const bg = this.add.graphics();
    bg.fillStyle(ACCENT, 1);
    bg.fillRoundedRect(18, cursor, buttonW, 40, 8);
    inner.push(bg);
    inner.push(
      this.add
        .text(18 + buttonW / 2, cursor + 20, over ? "Shift baru" : "Hari berikutnya  (Spasi)", {
          fontFamily: FONT,
          fontSize: "13px",
          fontStyle: "bold",
          color: "#ffffff",
        })
        .setOrigin(0.5),
    );
    const hit = this.add
      .rectangle(18, cursor, buttonW, 40, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.summaryPrimary());
    inner.push(hit);
    cursor += 54;

    g.fillStyle(PAPER, 1);
    g.fillRoundedRect(0, 0, cardW, cursor, 12);
    g.lineStyle(1, PAPER_LINE, 1);
    g.strokeRoundedRect(0, 0, cardW, cursor, 12);

    container.add(inner);
    container.setPosition((L.width - cardW) / 2, 16);
    container.setScale(Math.min(1, maxH / cursor));
    this.root?.add(container);
  }

  /* ---------------------------------- faces --------------------------------- */

  private drawFacePanel(x: number, y: number, size: number, seed: number, key: string): void {
    const g = this.add.graphics();
    this.drawFace(g, x, y, size, seed, 6);
    if (this.marks.has(key)) {
      g.lineStyle(2.5, WARNING, 0.95);
      g.strokeRoundedRect(x - 1, y - 1, size + 2, size + 2, 6);
    }
    if (this.hintRefs().has(key)) {
      g.lineStyle(2.5, DANGER, 1);
      g.strokeRoundedRect(x - 2, y - 2, size + 4, size + 4, 6);
    }
    this.root?.add(g);
    const hit = this.add
      .rectangle(x, y, size, size, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.toggleMark(key));
    this.root?.add(hit);
  }

  private drawFace(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, seed: number, radius: number): void {
    const face = makeFace(seed);
    const cx = x + size / 2;
    const skin = Phaser.Display.Color.HexStringToColor(face.skin).color;
    const hair = Phaser.Display.Color.HexStringToColor(face.hair).color;
    const eye = Phaser.Display.Color.HexStringToColor(face.eye).color;

    g.fillStyle(0xdbe4ea, 1);
    g.fillRoundedRect(x, y, size, size, radius);
    g.fillStyle(skin, 1);
    g.fillEllipse(cx, y + size * 0.52, size * 0.56, size * 0.64);

    g.fillStyle(hair, 1);
    if (face.hairStyle === 0) {
      g.fillEllipse(cx, y + size * 0.28, size * 0.6, size * 0.32);
    } else if (face.hairStyle === 1) {
      g.fillEllipse(cx, y + size * 0.3, size * 0.64, size * 0.38);
      g.fillRect(cx - size * 0.32, y + size * 0.3, size * 0.08, size * 0.2);
      g.fillRect(cx + size * 0.24, y + size * 0.3, size * 0.08, size * 0.2);
    } else if (face.hairStyle === 2) {
      g.lineStyle(Math.max(1, size * 0.04), hair, 1);
      g.beginPath();
      g.arc(cx, y + size * 0.34, size * 0.26, Math.PI * 1.1, Math.PI * 1.9, false);
      g.strokePath();
    } else {
      g.fillEllipse(cx, y + size * 0.34, size * 0.64, size * 0.46);
      g.fillStyle(skin, 1);
      g.fillEllipse(cx, y + size * 0.56, size * 0.5, size * 0.46);
    }

    g.fillStyle(eye, 1);
    g.fillCircle(cx - size * 0.1, y + size * 0.5, Math.max(1, size * 0.035));
    g.fillCircle(cx + size * 0.1, y + size * 0.5, Math.max(1, size * 0.035));

    g.lineStyle(Math.max(1, size * 0.02), 0x8a5a3a, 1);
    g.beginPath();
    g.moveTo(cx, y + size * 0.52);
    g.lineTo(cx - size * 0.03, y + size * 0.62);
    g.lineTo(cx + size * 0.03, y + size * 0.62);
    g.strokePath();

    g.lineStyle(Math.max(1, size * 0.022), 0x7a3b2a, 1);
    g.beginPath();
    if (face.mouth === 0) {
      g.arc(cx, y + size * 0.72, size * 0.1, Math.PI * 0.15, Math.PI * 0.85, false);
    } else if (face.mouth === 1) {
      g.moveTo(cx - size * 0.1, y + size * 0.74);
      g.lineTo(cx + size * 0.1, y + size * 0.74);
    } else {
      g.arc(cx, y + size * 0.8, size * 0.08, Math.PI * 1.15, Math.PI * 1.85, false);
    }
    g.strokePath();

    g.lineStyle(1, PAPER_LINE, 0.9);
    g.strokeRoundedRect(x, y, size, size, radius);
  }

  /* --------------------------------- helpers -------------------------------- */

  private label(
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    style: Phaser.Types.GameObjects.Text.TextStyle = {},
  ): Phaser.GameObjects.Text {
    return this.add.text(x, y, value, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      ...style,
    });
  }

  private hintRefs(): Set<string> {
    const app = this.session.current;
    if (!this.session.hint || !app) return new Set();
    return new Set(app.truth.refs.map(refKey));
  }

  private drawTimer(): void {
    if (!this.timerBar || !this.timerBarBg) return;
    const total = this.session.totalMs || 1;
    const ratio = clamp(this.session.remainingMs / total, 0, 1);
    this.timerBar.setScale(ratio, 1);
    this.timerBar.setFillStyle(ratio < 0.25 ? DANGER : ratio < 0.5 ? WARNING : ACCENT);
  }

  private updateHud(): void {
    const s = this.session;
    const shell = this.shell;
    shell.setChip("day", String(s.day));
    shell.setChip("money", String(s.money));
    shell.setChip("score", String(s.score));
    shell.setChip("best", s.best > 0 ? String(s.best) : "—");
    shell.setChip("time", s.phase === "work" ? `${s.timeSec}s` : "—");
    shell.setChip(
      "apps",
      s.phase === "work" ? `${s.idx + 1}/${s.plan.apps.length}` : `${s.idx}/${s.plan.apps.length}`,
    );
    shell.setChip("status", this.statusLabel());
  }

  private statusLabel(): string {
    if (this.shell.isPaused()) return "JEDA";
    if (this.session.phase === "over") return "SELESAI";
    if (this.session.phase === "dayEnd") return "REHAT";
    if (this.session.phase === "brief") return "SIAP";
    const flags: string[] = [];
    if (this.session.cheated) flags.push("CHEAT");
    if (this.session.freeze) flags.push("BEKU");
    return flags.length > 0 ? `KERJA·${flags.join("·")}` : "KERJA";
  }

  /* --------------------------------- actions -------------------------------- */

  private beginDay(): void {
    this.shell.hideDialog("result");
    this.session.beginDay();
    this.resetDesk();
    this.build();
  }

  private decide(kind: "approve" | "deny"): void {
    if (this.busy || this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const outcome = this.session.decide(kind);
    if (!outcome) return;
    this.afterDecision();
  }

  private afterDecision(): void {
    this.build();
    if (this.session.phase === "dayEnd") this.showDayEndDialog();
    else if (this.session.phase === "over") this.showGameOverDialog();
  }

  private summaryPrimary(): void {
    if (this.session.phase === "dayEnd") this.goNextDay();
    else if (this.session.phase === "over") this.newShift();
  }

  private goNextDay(): void {
    this.shell.hideDialog("result");
    this.session.nextDay();
    this.resetDesk();
    this.build();
  }

  private newShift(): void {
    this.shell.hideDialog("result");
    this.session.newShift();
    this.resetDesk();
    this.build();
  }

  private resetDesk(): void {
    this.openDocs.clear();
    this.marks.clear();
    this.focusIndex = 0;
    this.lastApplicantKey = "";
  }

  private toggleDoc(kind: DocKind): void {
    if (this.session.phase !== "work") return;
    if (this.openDocs.has(kind)) {
      this.openDocs.delete(kind);
    } else {
      const count = this.openDocs.size;
      const table = this.tableRect;
      this.openDocs.set(kind, {
        x: clamp(8 + count * 26, 0, Math.max(0, table.w - this.docWidth)),
        y: clamp(14 + count * 24, 0, Math.max(0, table.h - 96)),
      });
    }
    this.build();
  }

  private closeDoc(kind: DocKind): void {
    this.openDocs.delete(kind);
    this.build();
  }

  private toggleMark(key: string): void {
    if (this.marks.has(key)) this.marks.delete(key);
    else this.marks.add(key);
    this.build();
  }

  private beginDrag(kind: DocKind, node: Phaser.GameObjects.Container, width: number, height: number): void {
    this.bringToFront(kind);
    const pointer = this.input.activePointer;
    const place = this.openDocs.get(kind);
    if (!place) return;
    this.drag = {
      kind,
      startX: pointer.x,
      startY: pointer.y,
      offsetX: pointer.x - (this.tableRect.x + place.x),
      offsetY: pointer.y - (this.tableRect.y + place.y),
      moved: false,
      node,
      width,
      height,
    };
  }

  private bringToFront(kind: DocKind): void {
    const place = this.openDocs.get(kind);
    if (!place) return;
    this.openDocs.delete(kind);
    this.openDocs.set(kind, place);
    const node = this.docNodes.get(kind);
    if (node) this.root?.bringToTop(node);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag) return;
    const dx = pointer.x - drag.startX;
    const dy = pointer.y - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    const place = this.openDocs.get(drag.kind);
    if (!place) return;
    const table = this.tableRect;
    place.x = clamp(pointer.x - drag.offsetX - table.x, 0, Math.max(0, table.w - drag.width));
    place.y = clamp(pointer.y - drag.offsetY - table.y, 0, Math.max(0, table.h - drag.height));
    drag.node.setPosition(table.x + place.x, table.y + place.y);
  }

  private onPointerUp(): void {
    this.drag = null;
  }

  /* ------------------------------ result dialogs ----------------------------- */

  private showDayEndDialog(): void {
    const report = this.session.report;
    if (!report) return;
    const parts = [
      `Keputusan benar ${this.session.correct}, kesalahan ${this.session.mistakes}.`,
      `Upah ${formatSigned(report.wage)}, denda ${formatSigned(-report.penalty)}, bonus ${formatSigned(report.bonus)}, biaya hidup ${formatSigned(-report.expenses)}.`,
      `Kredit sekarang ${this.session.money}. Skor ${this.session.score}.`,
    ];
    if (this.session.cheated) parts.push("Cheat aktif: skor terbaik tidak disimpan.");
    const actions: DialogAction[] = [
      { label: "Hari berikutnya", variant: "primary", onClick: () => this.goNextDay() },
    ];
    this.shell.showDialog("result", { title: `Hari ${this.session.day} selesai`, body: parts.join(" "), actions });
  }

  private showGameOverDialog(): void {
    const actions: DialogAction[] = [
      { label: "Shift baru", variant: "primary", onClick: () => this.newShift() },
    ];
    this.shell.showDialog("result", {
      title: "Kredit habis",
      body: `Bertahan ${this.session.day - 1} hari. Skor ${this.session.score}, terbaik ${this.session.best}.`,
      actions,
    });
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.on("keydown", this.handleKey, this);
      keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
    }
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;

    if (key === "h" || key === "?") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (key === "c") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (key === "r") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (key === "b") {
      event.preventDefault();
      this.rulesOpen = !this.rulesOpen;
      this.build();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (event.code === "Space" || event.code === "Enter") {
      if (this.session.phase === "brief") {
        event.preventDefault();
        this.beginDay();
        return;
      }
      if (this.session.phase === "dayEnd" || this.session.phase === "over") {
        event.preventDefault();
        this.summaryPrimary();
        return;
      }
    }
    if (this.session.phase !== "work") return;

    if (key === "a") this.decide("approve");
    else if (key === "d") this.decide("deny");
    else if (key === "1" || key === "2" || key === "3") {
      const kind = DOC_ORDER[Number(key) - 1];
      if (kind) this.toggleDoc(kind);
    } else if (event.code === "ArrowLeft") {
      this.cycleDocs(-1);
      event.preventDefault();
    } else if (event.code === "ArrowRight") {
      this.cycleDocs(1);
      event.preventDefault();
    }
  }

  private cycleDocs(direction: number): void {
    const app = this.session.current;
    if (!app) return;
    const kinds = presentDocs(app.docs);
    if (kinds.length === 0) return;
    this.focusIndex = (this.focusIndex + direction + kinds.length) % kinds.length;
    this.build();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  private readPadControls(): void {
    const shell = this.shell;
    const pressed = {
      approve: shell.consumePress(0, "approve"),
      deny: shell.consumePress(0, "deny"),
      passport: shell.consumePress(0, "passport"),
      permit: shell.consumePress(0, "permit"),
      workcard: shell.consumePress(0, "workcard"),
      rules: shell.consumePress(0, "rules"),
      hint: shell.consumePress(0, "hint"),
      up: shell.consumePress(0, "up"),
      down: shell.consumePress(0, "down"),
      left: shell.consumePress(0, "left"),
      right: shell.consumePress(0, "right"),
    };
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "work") {
      if (pressed.approve) this.summaryPrimary();
      return;
    }

    if (pressed.approve) this.decide("approve");
    if (pressed.deny) this.decide("deny");
    if (pressed.passport) this.toggleDoc("passport");
    if (pressed.permit) this.toggleDoc("permit");
    if (pressed.workcard) this.toggleDoc("workcard");
    if (pressed.rules) {
      this.rulesOpen = !this.rulesOpen;
      this.build();
    }
    if (pressed.hint) {
      this.session.toggleHint();
      this.build();
    }
    if (pressed.left) this.cycleDocs(-1);
    if (pressed.right) this.cycleDocs(1);
    if (pressed.up || pressed.down) {
      const app = this.session.current;
      if (!app) return;
      const kinds = presentDocs(app.docs);
      const kind = kinds[this.focusIndex % Math.max(1, kinds.length)];
      if (!kind) return;
      if (pressed.up) this.toggleDoc(kind);
      else if (this.openDocs.has(kind)) this.closeDoc(kind);
    }
  }
}
