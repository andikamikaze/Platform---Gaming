import { icon } from "../app/components/icon";
import { h } from "../app/dom";
import { platform, type LockableOrientation } from "../core/platform";
import {
  formatSaveTime,
  listSaveSlots,
  readSave,
  restoreProgress,
  writeSave,
  type SaveSlotSummary,
} from "../core/stores/saves";
import type { GamePadActionMeta, GamePadMeta, LayoutMode, SeatIndex } from "../shared/player";
import type { GameMenuAction, GameMenuData } from "../engine/types";
import { CheatMenu, cheatLevelSection, type CheatLevelNav, type CheatMenuOptions } from "./CheatMenu";
import { HelpBook, normalizeHelpSections, type HelpSection } from "./HelpBook";
import { MainMenu } from "./MainMenu";
import { ResultMenu, type ResultStatus } from "./ResultMenu";

export interface HudChipConfig {
  key: string;
  label: string;
  value?: string;
}

export interface GameActionItem {
  id: string;
  label: string;
  /** Secondary line: cost, level, cooldown or availability reason. */
  hint?: string;
  disabled?: boolean;
  /** Leave the drawer open after the action runs. Default false. */
  keepOpen?: boolean;
  onSelect: () => void;
}

export interface GameActionSection {
  id: string;
  label: string;
  actions: GameActionItem[];
}

export type PadActionConfig = GamePadActionMeta;
export type PadConfig = GamePadMeta;

export interface PadEvent {
  seat: SeatIndex;
  control: string;
  pressed: boolean;
}

export interface PlayerConfig {
  name: string;
}

export interface RoomLobbyPlayer {
  name: string;
  seat: SeatIndex;
  role: "host" | "guest";
}

export interface RoomLobbyConfig {
  code: string;
  seat: SeatIndex;
  isHost: boolean;
  players: RoomLobbyPlayer[];
  onStart?: () => void;
  onLeave?: () => void;
}

export interface GameSaveConfig {
  gameId: string;
  /** Short description shown in a slot, e.g. "Level 4 - Wave 2". */
  label?: () => string;
  saveState?: () => unknown;
  loadState?: (state: unknown) => void;
  /** Defaults to a full page reload after restoring progress. */
  reload?: () => void;
}

export interface GameShellOptions {
  title: string;
  categoryLabel?: string;
  chips?: HudChipConfig[];
  /** Enables the pause-menu save slots. */
  save?: GameSaveConfig;
  /** Card and hidden-role games default to the pass-device shield. */
  hiddenInfo?: boolean;
  /** Default "single". */
  layout?: LayoutMode;
  /** Defaults from layout: single 1, hotseat 4, split2 2, split4 4. */
  playerCount?: number;
  players?: PlayerConfig[];
  /** Touch pad config. Omit for games that only use the canvas. */
  pad?: PadConfig | null;
  onPad?: (event: PadEvent) => void;
  onExit?: () => void;
  onPause?: (paused: boolean) => void;
  onRestart?: () => void;
  onHelp?: () => void;
  onCheats?: () => void;
  /** Preferred screen orientation; defaults to landscape only for split layouts. */
  orientation?: LockableOrientation;
  /** Private-room lobby shown above the stage until the match starts. */
  room?: RoomLobbyConfig | null;
}

export interface PassDeviceOptions {
  nextPlayer: string;
  message?: string;
  readyLabel?: string;
  onReady?: () => void;
  onCancel?: () => void;
}

export interface DialogAction {
  label: string;
  variant?: "primary";
  /** Default true: the dialog closes before onClick runs. */
  close?: boolean;
  onClick?: () => void;
}

export interface DialogOptions {
  title: string;
  body?: string | HTMLElement;
  /** Structured block kept intact by the result window (stat grid, score). */
  details?: HTMLElement;
  actions?: DialogAction[];
  wide?: boolean;
  /** Structured content for the shared `help` dialog. */
  sections?: HelpSection[];
  /** Optional explicit outcome for the shared `result` window. */
  outcome?: Exclude<ResultStatus, "info">;
}

export interface HelpDialogOptions extends Partial<DialogOptions> {
  /** Masthead line under the game title. Defaults to "HOW TO PLAY". */
  subtitle?: string;
  /** Window title bar label. Defaults to "HELP.HLP". */
  windowTitle?: string;
}

interface ActivePointer {
  seat: SeatIndex;
  control: string;
  button: HTMLButtonElement;
}

interface StickPointer {
  seat: SeatIndex;
  stick: HTMLElement;
  knob: HTMLElement;
  controls: Set<string>;
}

/** Arrow keys drive the focused stick; the game keeps its own shortcuts. */
const STICK_KEYS: Record<string, "up" | "down" | "left" | "right"> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

const DEFAULT_PLAYER_COUNTS: Record<LayoutMode, number> = {
  single: 1,
  hotseat: 4,
  split2: 2,
  split4: 4,
};

const HUD_PANEL_ID = "shell-hud-panel";
const ACTIONS_PANEL_ID = "shell-actions-panel";

function clampSeat(value: number, playerCount: number): SeatIndex {
  const max = Math.max(1, playerCount) - 1;
  return Math.max(0, Math.min(max, Math.trunc(value))) as SeatIndex;
}

/**
 * Shared "essential layout" for every game: header + HUD chips + stage +
 * overlays + per-seat touch pads. Games only render into `stage`.
 */
export class GameShell {
  readonly root: HTMLElement;
  readonly stage: HTMLElement;
  /** Phaser (or any game renderer) mounts here; the pads live beside it. */
  readonly viewport: HTMLElement;
  readonly hiddenInfo: boolean;
  readonly layout: LayoutMode;
  readonly playerCount: number;

  private readonly options: GameShellOptions;
  private readonly chipNodes = new Map<string, HTMLElement>();
  private readonly seatNodes = new Map<SeatIndex, HTMLElement>();
  private readonly padHeld = new Map<SeatIndex, Set<string>>();
  private readonly padPressed = new Map<SeatIndex, Set<string>>();
  private readonly padHandlers = new Set<(event: PadEvent) => void>();
  private readonly activePointers = new Map<number, ActivePointer>();
  private readonly stickPointers = new Map<number, StickPointer>();
  private readonly stickKeys = new Map<HTMLElement, { seat: SeatIndex; controls: Set<string> }>();
  private readonly hudRoot: HTMLElement;
  private readonly toolbarExtra: HTMLElement;
  private readonly hudToggle: HTMLButtonElement;
  private readonly hudToggleIcon: HTMLElement;
  private readonly hudPanel: HTMLElement;
  private hudOpen = false;
  private readonly actionsTab: HTMLButtonElement;
  private readonly actionsPanel: HTMLElement;
  private readonly actionsBody: HTMLElement;
  private readonly actionSectionNodes = new Map<string, { header: HTMLButtonElement; body: HTMLElement }>();
  private actionProvider: (() => GameActionSection[]) | null = null;
  private actionsOpen = false;
  private openActionSection: string | null = null;
  private readonly padLayer: HTMLElement;
  private readonly preferredOrientation: LockableOrientation;
  private readonly rotateHint: HTMLElement;
  private rotateDismissed = false;
  private portraitQuery: MediaQueryList | null = null;
  private readonly pauseOverlay: HTMLElement;
  private pauseView: "main" | "save" | "load" | "new" = "main";
  private pausePending: { view: "save" | "load"; slot: number } | null = null;
  private pauseStatus = "";
  private newGameHandler: (() => void) | null = null;
  private readonly dialogLayer: HTMLElement;
  private readonly liveRegion: HTMLElement;
  private readonly dialogStack: string[] = [];
  private readonly dialogNodes = new Map<string, HTMLElement>();
  private readonly dialogOpeners = new Map<string, HTMLElement>();
  private mainMenu: MainMenu | null = null;
  private helpBook: HelpBook | null = null;
  private cheatMenu: CheatMenu | null = null;
  private levelNavProvider: (() => CheatLevelNav | null) | null = null;
  private readonly passDeviceOverlay: HTMLElement;
  private readonly passDeviceTitle: HTMLElement;
  private readonly passDeviceMessage: HTMLElement;
  private readonly passDeviceReady: HTMLButtonElement;
  private passDeviceCallbacks: { onReady?: () => void; onCancel?: () => void } | null = null;
  private readonly roomOverlay: HTMLElement | null;
  private readonly roomPlayers: HTMLElement | null;
  private readonly roomStart: HTMLButtonElement | null;
  private roomConfig: RoomLobbyConfig | null;
  private activeSeat: SeatIndex = 0;
  private paused = false;

  private readonly handlePortraitChange = (): void => this.updateRotateHint();

  private readonly keyHandler = (event: KeyboardEvent): void => {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest("input, textarea, select, [contenteditable]")) return;
    if (this.isPassDeviceOpen()) {
      if (event.code === "Escape") {
        event.preventDefault();
        this.finishPassDevice(true);
      }
      return;
    }
    if (this.isDialogOpen()) {
      if (event.code === "Escape") {
        event.preventDefault();
        const last = this.dialogStack[this.dialogStack.length - 1];
        if (last) this.hideDialog(last);
      }
      return;
    }
    // The main menu is a start gate: keep pause/actions shortcuts from firing
    // underneath it while it is open.
    if (this.mainMenu) {
      if (event.code === "Escape") event.preventDefault();
      return;
    }
    if (event.code === "Escape" && this.actionsOpen) {
      event.preventDefault();
      this.closeActions(true);
      return;
    }
    if (event.code === "Escape" && this.hudOpen) {
      event.preventDefault();
      this.setHudOpen(false, true);
      return;
    }
    if (this.paused) {
      if (event.code === "Escape") {
        event.preventDefault();
        if (this.pausePending) {
          this.pausePending = null;
          this.renderPause();
        } else if (this.pauseView !== "main") {
          this.openPauseView("main");
        } else {
          this.setPaused(false);
        }
        return;
      }
      if (event.code === "KeyP") {
        event.preventDefault();
        this.setPaused(false);
        return;
      }
    }
    if (event.code === "Escape" || event.code === "KeyP") {
      event.preventDefault();
      this.togglePause();
    }
  };

  private readonly releasePointer = (event: PointerEvent): void => {
    const pointerId = event.pointerId ?? 0;
    const button = this.activePointers.get(pointerId);
    if (button) {
      this.activePointers.delete(pointerId);
      button.button.dataset.pressed = "false";
      this.setControl(button.seat, button.control, false);
    }
    const stick = this.stickPointers.get(pointerId);
    if (stick) {
      this.stickPointers.delete(pointerId);
      this.releaseStick(stick);
    }
  };

  private readonly releaseAllControls = (): void => {
    for (const [pointerId, entry] of [...this.activePointers.entries()]) {
      this.activePointers.delete(pointerId);
      entry.button.dataset.pressed = "false";
      this.setControl(entry.seat, entry.control, false);
    }
    for (const [pointerId, entry] of [...this.stickPointers.entries()]) {
      this.stickPointers.delete(pointerId);
      this.releaseStick(entry);
    }
    for (const entry of this.stickKeys.values()) {
      for (const control of entry.controls) this.setControl(entry.seat, control, false);
      entry.controls.clear();
    }
    // Drop pending press edges too, so a paused game cannot consume a stale tap.
    for (const pressed of this.padPressed.values()) pressed.clear();
  };

  constructor(options: GameShellOptions) {
    this.options = options;
    this.hiddenInfo = options.hiddenInfo ?? false;
    this.layout = options.layout ?? "single";
    this.preferredOrientation =
      options.orientation ?? (this.layout === "single" ? "any" : "landscape");
    this.playerCount = Math.max(
      1,
      Math.min(4, Math.trunc(options.playerCount ?? DEFAULT_PLAYER_COUNTS[this.layout])),
    );

    const titleBlock = h(
      "div",
      { class: "shell-title" },
      icon("gamepad2"),
      h("h1", { text: `GAME.EXE - ${options.title}` }),
      options.categoryLabel ? h("span", { class: "shell-category", text: options.categoryLabel }) : null,
    );

    const chips = h(
      "div",
      { class: "shell-hud-stats" },
      ...(options.chips ?? []).map((chip) => {
        const value = h("b", { text: chip.value ?? "-" });
        this.chipNodes.set(chip.key, value);
        return h(
          "span",
          { class: "shell-chip" },
          h("span", { class: "shell-chip-label", text: chip.label }),
          value,
        );
      }),
    );

    const seatStrip = h("div", {
      class: "shell-seats",
      hidden: this.playerCount < 2 || this.layout === "single",
    });
    for (let index = 0; index < this.playerCount; index += 1) {
      const seat = index as SeatIndex;
      const name = options.players?.[index]?.name;
      const node = h(
        "span",
        { class: `shell-seat${seat === 0 ? " active" : ""}`, "data-seat": String(seat) },
        h("b", { text: `P${index + 1}` }),
        name ? h("span", { class: "shell-seat-name", text: name }) : null,
      );
      this.seatNodes.set(seat, node);
      seatStrip.append(node);
    }

    const actions = h(
      "div",
      { class: "shell-actions" },      this.options.onHelp ? this.actionButton("Help", "helpCircle", () => this.options.onHelp?.()) : null,
      this.options.onCheats ? this.actionButton("Cheats", "sliders", () => this.options.onCheats?.()) : null,
      this.actionButton("Pause", "pause", () => this.togglePause()),
      this.options.onRestart
        ? this.actionButton("Restart", "rotateCcw", () => this.options.onRestart?.())
        : null,
      this.actionButton("Exit", "logOut", () => this.options.onExit?.()),
    );

    const hudToggleIcon = h("span", { class: "shell-hud-toggle-icon" }, icon("chevronDown"));
    const hudToggle = h(
      "button",
      {
        class: "shell-button shell-hud-toggle",
        type: "button",
        "aria-expanded": "false",
        "aria-controls": HUD_PANEL_ID,
        onclick: () => this.setHudOpen(!this.hudOpen),
      },
      "HUD",
      hudToggleIcon,
    );
    const hudClose = h(
      "button",
      {
        class: "shell-button shell-hud-close",
        type: "button",
        "aria-label": "Close HUD",
        onclick: () => this.setHudOpen(false, true),
      },
      icon("x"),
    );
    const hudPanel = h(
      "div",
      { class: "shell-hud-panel", id: HUD_PANEL_ID, role: "region", "aria-label": "HUD", hidden: true },
      h(
        "div",
        { class: "shell-hud-titlebar" },
        h("span", { class: "shell-hud-title", text: "HUD" }),
        hudClose,
      ),
      h("div", { class: "shell-hud-body" }, chips),
    );
    this.hudToggle = hudToggle;
    this.hudToggleIcon = hudToggleIcon;
    this.hudPanel = hudPanel;
    this.hudRoot = h("div", { class: "shell-hud" }, hudToggle, hudPanel);
    this.toolbarExtra = h("div", { class: "shell-toolbar-extra" });

    const header = h(
      "header",
      { class: "shell-header" },
      h("div", { class: "shell-titlebar" }, titleBlock),
      h("div", { class: "shell-toolbar" }, seatStrip, this.toolbarExtra, this.hudRoot, actions),
    );
    this.padLayer = h("div", { class: "shell-pads", "data-shell-pads": "" });
    if (options.pad) {
      const padSeats: SeatIndex[] =
        this.layout === "split2" || this.layout === "split4"
          ? Array.from({ length: this.playerCount }, (_, index) => index as SeatIndex)
          : [0];
      for (const seat of padSeats) {
        this.padLayer.append(this.createPad(seat, options.pad));
      }
    }

    this.viewport = h("div", { class: "shell-viewport", "data-shell-viewport": "" });
    this.rotateHint = h(
      "div",
      { class: "shell-rotate-hint", role: "status", hidden: true },
      icon("rotateCw"),
      h("span", { text: "Rotate device for a wider board" }),
      h(
        "button",
        {
          class: "shell-button shell-rotate-close",
          type: "button",
          "aria-label": "Dismiss rotation hint",
          onclick: () => this.dismissRotateHint(),
        },
        icon("x"),
      ),
    );
    this.stage = h(
      "main",
      { class: "shell-stage", "data-shell-stage": "", tabindex: "-1" },
      this.viewport,
      this.rotateHint,
      this.padLayer,
    );

    const actionsClose = h(
      "button",
      {
        class: "shell-button shell-actions-close",
        type: "button",
        "aria-label": "Close game actions",
        onclick: () => this.closeActions(true),
      },
      icon("x"),
    );
    this.actionsBody = h("div", { class: "shell-actions-body" });
    this.actionsTab = h(
      "button",
      {
        class: "shell-actions-tab",
        type: "button",
        "aria-expanded": "false",
        "aria-controls": ACTIONS_PANEL_ID,
        "aria-label": "Game actions",
        onclick: () => (this.actionsOpen ? this.closeActions() : this.openActions()),
      },
      icon("menu"),
      h("span", { class: "shell-actions-tab-label", text: "MENU" }),
    );
    this.actionsTab.hidden = true;
    this.actionsPanel = h(
      "div",
      {
        class: "shell-actions-drawer",
        id: ACTIONS_PANEL_ID,
        role: "region",
        "aria-label": "Game actions",
        hidden: true,
      },
      h(
        "div",
        { class: "shell-actions-titlebar" },
        h("span", { class: "shell-actions-title", text: "Game actions" }),
        actionsClose,
      ),
      this.actionsBody,
    );
    this.stage.append(this.actionsTab, this.actionsPanel);

    this.pauseOverlay = h("div", {
      class: "shell-overlay pause-overlay",
      "data-overlay": "pause",
      hidden: true,
    });

    this.dialogLayer = h("div", { class: "shell-dialog-layer", "data-shell-dialogs": "" });
    this.liveRegion = h("div", {
      class: "sr-only",
      role: "status",
      "aria-live": "polite",
      "aria-atomic": "true",
    });

    this.passDeviceTitle = h("h2", { text: "Next player" });
    this.passDeviceMessage = h("p", { text: "Pass the device to the next player, then tap Ready." });
    this.passDeviceReady = h(
      "button",
      {
        class: "shell-button primary",
        type: "button",
        "data-pass-ready": "",
        onclick: () => this.finishPassDevice(false),
      },
      "Ready",
    );
    this.passDeviceOverlay = h(
      "div",
      { class: "shell-overlay", "data-overlay": "pass-device", hidden: true },
      h(
        "div",
        { class: "shell-overlay-card" },
        h("p", { class: "shell-overlay-eyebrow", text: "Pass the device" }),
        this.passDeviceTitle,
        this.passDeviceMessage,
        h(
          "div",
          { class: "shell-overlay-actions" },
          this.passDeviceReady,
          h(
            "button",
            { class: "shell-button", type: "button", onclick: () => this.finishPassDevice(true) },
            "Cancel",
          ),
        ),
      ),
    );

    this.roomConfig = options.room ?? null;
    if (this.roomConfig) {
      const config = this.roomConfig;
      const players = h("div", { class: "shell-room-players" });
      const start = h(
        "button",
        {
          class: "shell-button primary",
          type: "button",
          onclick: () => {
            // The lobby always closes on start; games own the match state.
            this.hideRoomLobby();
            this.roomConfig?.onStart?.();
          },
        },
        "Start match",
      );
      const copy = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            void navigator.clipboard?.writeText(config.code);
          },
        },
        "Copy code",
      );
      const leave = h(
        "button",
        { class: "shell-button", type: "button", onclick: () => this.roomConfig?.onLeave?.() },
        "Leave room",
      );
      this.roomOverlay = h(
        "div",
        { class: "shell-overlay", "data-overlay": "room", hidden: false },
        h(
          "div",
          { class: "shell-overlay-card" },
          h("p", { class: "shell-overlay-eyebrow", text: "Private room" }),
          h("h2", {}, "Room ", h("strong", { class: "shell-room-code", text: config.code })),
          h("p", {
            text: "Share the code with your friends. The host starts the match when everyone is in.",
          }),
          players,
          h("div", { class: "shell-overlay-actions" }, start, copy, leave),
        ),
      );
      // Phaser also tracks pointer events globally; keep lobby clicks out of
      // the game so pressing Start never drops a piece underneath the button.
      for (const type of ["pointerdown", "pointerup", "pointermove", "mousedown", "mouseup", "click"] as const) {
        this.roomOverlay.addEventListener(type, (event) => event.stopPropagation());
      }
      this.roomPlayers = players;
      this.roomStart = start;
      this.updateRoomLobby(config);
    } else {
      this.roomOverlay = null;
      this.roomPlayers = null;
      this.roomStart = null;
    }

    this.root = h(
      "div",
      { class: "game-shell", "data-layout": this.layout, "data-active-seat": "0" },
      header,
      this.stage,
      this.roomOverlay,
      this.pauseOverlay,
      this.dialogLayer,
      this.liveRegion,
      this.passDeviceOverlay,
    );
    this.setHudOpen(false);

    window.addEventListener("keydown", this.keyHandler);
    window.addEventListener("pointerup", this.releasePointer);
    window.addEventListener("pointercancel", this.releasePointer);
    window.addEventListener("blur", this.releaseAllControls);

    // Split-screen layouts only make sense in landscape; single-player games
    // stay free so portrait-first games still work unless the game asks for a
    // specific orientation.
    void platform.lockOrientation(this.preferredOrientation);
    if (this.preferredOrientation === "landscape" && typeof window.matchMedia === "function") {
      this.portraitQuery = window.matchMedia("(orientation: portrait)");
      this.portraitQuery.addEventListener?.("change", this.handlePortraitChange);
      this.updateRotateHint();
    }
  }

  private updateRotateHint(): void {
    const show = !this.rotateDismissed && this.portraitQuery?.matches === true;
    this.rotateHint.hidden = !show;
  }

  private dismissRotateHint(): void {
    this.rotateDismissed = true;
    this.rotateHint.hidden = true;
  }

  private actionButton(label: string, iconName: string, handler: () => void): HTMLElement {
    return h(
      "button",
      {
        class: "shell-button shell-action",
        type: "button",
        "data-action": label.toLowerCase(),
        "aria-label": label,
        onclick: handler,
      },
      h("span", { class: "shell-action-icon" }, icon(iconName)),
      h("span", { class: "shell-action-label", text: label }),
    );
  }

  private createPad(seat: SeatIndex, config: PadConfig): HTMLElement {
    const pad = h("div", { class: "shell-pad", "data-seat": String(seat) });

    if (config.dpad !== false) {
      pad.append(this.createStick(pad));
    }

    const acts = h("div", { class: "shell-acts" });
    for (const action of config.actions ?? []) {
      acts.append(
        this.createPadButton(pad, action.id, action.label, "action", action.variant, action.icon),
      );
    }
    if (acts.childElementCount > 0) pad.append(acts);

    return pad;
  }

  /**
   * Analog-looking thumbstick. The knob follows the pointer inside the gate,
   * while the output stays digital (up/down/left/right events) so every game
   * keeps its existing control contract. Drag, tap, or focus + arrow keys.
   */
  private createStick(pad: HTMLElement): HTMLElement {
    const base = h("span", { class: "shell-stick-base", "aria-hidden": "true" }, icon("circle"));
    const knob = h("span", { class: "shell-stick-knob", "aria-hidden": "true" }, icon("circleDot"));
    const stick = h(
      "div",
      {
        class: "shell-stick",
        "data-control": "stick",
        "data-active": "false",
        role: "group",
        tabindex: "0",
        "aria-label": "Directional stick. Drag or use arrow keys.",
        "aria-keyshortcuts": "ArrowUp ArrowDown ArrowLeft ArrowRight",
      },
      base,
      knob,
    );

    const currentSeat = (): SeatIndex => this.seatForPad(pad);

    stick.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      const pointerId = event.pointerId ?? 0;
      if ([...this.stickPointers.values()].some((entry) => entry.stick === stick)) return;
      try {
        stick.setPointerCapture?.(pointerId);
      } catch {
        /* capture is a hardening detail, not a requirement */
      }
      const entry: StickPointer = { seat: currentSeat(), stick, knob, controls: new Set() };
      this.stickPointers.set(pointerId, entry);
      stick.dataset.active = "true";
      this.moveStick(entry, base, event.clientX, event.clientY);
    });

    stick.addEventListener("pointermove", (event) => {
      const entry = this.stickPointers.get(event.pointerId ?? 0);
      if (entry) this.moveStick(entry, base, event.clientX, event.clientY);
    });

    stick.addEventListener("lostpointercapture", (event) => {
      const pointerId = event.pointerId ?? 0;
      const entry = this.stickPointers.get(pointerId);
      if (!entry) return;
      this.stickPointers.delete(pointerId);
      this.releaseStick(entry);
    });

    stick.addEventListener("keydown", (event) => {
      const control = STICK_KEYS[event.code];
      if (!control) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      let entry = this.stickKeys.get(stick);
      if (!entry) {
        entry = { seat: currentSeat(), controls: new Set() };
        this.stickKeys.set(stick, entry);
      }
      if (entry.controls.has(control)) return;
      entry.controls.add(control);
      this.setControl(entry.seat, control, true);
    });

    stick.addEventListener("keyup", (event) => {
      const control = STICK_KEYS[event.code];
      if (!control) return;
      event.preventDefault();
      event.stopPropagation();
      const entry = this.stickKeys.get(stick);
      if (!entry?.controls.has(control)) return;
      entry.controls.delete(control);
      this.setControl(entry.seat, control, false);
    });

    stick.addEventListener("blur", () => {
      const entry = this.stickKeys.get(stick);
      if (!entry) return;
      for (const control of entry.controls) this.setControl(entry.seat, control, false);
      entry.controls.clear();
    });

    return stick;
  }

  private moveStick(
    entry: StickPointer,
    base: HTMLElement,
    clientX: number,
    clientY: number,
  ): void {
    const rect = base.getBoundingClientRect();
    const radius = rect.width / 2;
    if (radius <= 0) return;

    const dx = clientX - (rect.left + radius);
    const dy = clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy);
    const magnitude = Math.min(1, length / radius);
    const ux = length === 0 ? 0 : dx / length;
    const uy = length === 0 ? 0 : dy / length;
    const travel = radius * 0.55;
    entry.knob.style.transform =
      `translate(${Math.round(ux * magnitude * travel)}px, ${Math.round(uy * magnitude * travel)}px)`;

    const next = new Set<string>();
    if (magnitude > 0.3) {
      if (ux > 0.38) next.add("right");
      else if (ux < -0.38) next.add("left");
      if (uy > 0.38) next.add("down");
      else if (uy < -0.38) next.add("up");
    }

    for (const control of entry.controls) {
      if (!next.has(control)) this.setControl(entry.seat, control, false);
    }
    for (const control of next) {
      if (!entry.controls.has(control)) this.setControl(entry.seat, control, true);
    }
    entry.controls.clear();
    for (const control of next) entry.controls.add(control);
  }

  private releaseStick(entry: StickPointer): void {
    for (const control of entry.controls) this.setControl(entry.seat, control, false);
    entry.controls.clear();
    entry.knob.style.transform = "";
    entry.stick.dataset.active = "false";
  }

  private createPadButton(
    pad: HTMLElement,
    control: string,
    label: string,
    kind: "dpad" | "action",
    variant?: "primary" | "ghost",
    iconName?: string,
  ): HTMLButtonElement {
    const classes = ["shell-key", kind];
    if (variant) classes.push(variant);
    const button = h("button", {
      class: classes.join(" "),
      type: "button",
      "data-control": control,
      "data-pressed": "false",
      "aria-label": control,
    });
    if (iconName) {
      button.append(
        h("span", { class: "shell-key-icon" }, icon(iconName)),
        h("span", { class: "shell-key-label", text: label }),
      );
    } else {
      button.textContent = label;
    }

    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      const seat = this.seatForPad(pad);
      const pointerId = event.pointerId ?? 0;
      try {
        // Capture keeps the button held while the finger slides off it. It
        // throws for synthetic events with no active pointer (tests).
        button.setPointerCapture?.(pointerId);
      } catch {
        /* capture is a hardening detail, not a requirement */
      }
      this.activePointers.set(pointerId, { seat, control, button });
      button.dataset.pressed = "true";
      this.setControl(seat, control, true);
    });
    button.addEventListener("lostpointercapture", (event) => this.releasePointer(event));
    button.addEventListener("contextmenu", (event) => event.preventDefault());

    return button;
  }

  private seatForPad(pad: HTMLElement): SeatIndex {
    if (this.layout === "split2" || this.layout === "split4") {
      return clampSeat(Number(pad.dataset.seat ?? 0), this.playerCount);
    }
    return this.activeSeat;
  }

  private heldFor(seat: SeatIndex): Set<string> {
    let held = this.padHeld.get(seat);
    if (!held) {
      held = new Set();
      this.padHeld.set(seat, held);
    }
    return held;
  }

  private pressedFor(seat: SeatIndex): Set<string> {
    let pressed = this.padPressed.get(seat);
    if (!pressed) {
      pressed = new Set();
      this.padPressed.set(seat, pressed);
    }
    return pressed;
  }

  private setControl(seat: SeatIndex, control: string, pressed: boolean): void {
    const held = this.heldFor(seat);
    if (pressed === held.has(control)) return;
    if (pressed) {
      held.add(control);
      this.pressedFor(seat).add(control);
    } else {
      held.delete(control);
    }

    const event: PadEvent = { seat, control, pressed };
    this.options.onPad?.(event);
    for (const handler of this.padHandlers) handler(event);
  }

  isControlDown(seat: SeatIndex, control: string): boolean {
    return this.padHeld.get(seat)?.has(control) ?? false;
  }

  /** True once per press; the edge is cleared after this call. */
  consumePress(seat: SeatIndex, control: string): boolean {
    return this.padPressed.get(seat)?.delete(control) ?? false;
  }

  onPad(handler: (event: PadEvent) => void): () => void {
    this.padHandlers.add(handler);
    return () => this.padHandlers.delete(handler);
  }

  getActiveSeat(): SeatIndex {
    return this.activeSeat;
  }

  setActiveSeat(seat: SeatIndex): void {
    const next = clampSeat(seat, this.playerCount);
    if (next === this.activeSeat) return;
    if (this.layout === "hotseat") this.releaseAllControls();
    this.activeSeat = next;
    this.root.dataset.activeSeat = String(next);
    for (const [index, node] of this.seatNodes) {
      node.classList.toggle("active", index === next);
    }
  }

  setPadsVisible(visible: boolean): void {
    this.padLayer.hidden = !visible;
  }

  /** Opt-in: games with persistent progress install their own reset. */
  setNewGameHandler(handler: (() => void) | null): void {
    this.newGameHandler = handler;
    if (this.paused) this.renderPause();
  }

  setChip(key: string, value: string, _ratio?: number): void {
    const node = this.chipNodes.get(key);
    if (node) node.textContent = value;
  }

  /** Hides a chip that has no meaning in the current state (no empty slots). */
  setChipVisible(key: string, visible: boolean): void {
    const chip = this.chipNodes.get(key)?.closest(".shell-chip");
    if (chip instanceof HTMLElement) chip.hidden = !visible;
  }

  /** Announces a short state change to screen readers. */
  announce(message: string): void {
    this.liveRegion.textContent = message;
  }

  /** Lets a game inject live controls (its ability bar) into the toolbar. */
  setToolbarExtra(content: HTMLElement | null): void {
    this.toolbarExtra.replaceChildren(...(content ? [content] : []));
  }

  /** Opens or closes the HUD drawer; `focusToggle` returns focus on close. */
  setHudOpen(open: boolean, focusToggle = false): void {
    if (open) this.closeActions();
    if (this.hudOpen !== open) {
      this.hudOpen = open;
      this.hudPanel.hidden = !open;
      this.hudToggle.setAttribute("aria-expanded", String(open));
      this.hudToggleIcon.replaceChildren(icon(open ? "chevronUp" : "chevronDown"));
    }
    this.root.dataset.hud = open ? "open" : "closed";
    if (focusToggle && !open) this.hudToggle.focus();
  }

  isHudOpen(): boolean {
    return this.hudOpen;
  }

  /**
   * Registers the game's action source. The provider is called every time the
   * drawer opens so costs, availability and selection stay current.
   */
  setActionProvider(provider: (() => GameActionSection[]) | null): void {
    this.actionProvider = provider;
    this.actionsTab.hidden = !provider;
    if (!provider) {
      this.closeActions();
    } else if (this.actionsOpen) {
      this.renderActions();
    }
  }

  openActions(sectionId?: string): void {
    if (!this.actionProvider) return;
    if (this.hudOpen) this.setHudOpen(false);
    if (sectionId) this.openActionSection = sectionId;
    this.actionsOpen = true;
    this.actionsPanel.hidden = false;
    this.actionsTab.setAttribute("aria-expanded", "true");
    this.renderActions();
  }

  closeActions(focusTab = false): void {
    if (this.actionsOpen) {
      this.actionsOpen = false;
      this.actionsPanel.hidden = true;
      this.actionsTab.setAttribute("aria-expanded", "false");
    }
    if (focusTab) this.actionsTab.focus();
  }

  isActionsOpen(): boolean {
    return this.actionsOpen;
  }

  /** Re-renders an open drawer after the game state changes. */
  refreshActions(): void {
    if (this.actionsOpen) this.renderActions();
  }

  private renderActions(): void {
    if (!this.actionProvider) return;
    let sections: GameActionSection[] = [];
    try {
      sections = this.actionProvider();
    } catch {
      sections = [];
    }

    this.actionSectionNodes.clear();
    this.actionsBody.replaceChildren();
    if (sections.length === 0) {
      this.actionsBody.append(h("p", { class: "shell-actions-empty", text: "No actions available." }));
      return;
    }

    const open = sections.some((section) => section.id === this.openActionSection)
      ? this.openActionSection
      : sections[0]!.id;
    this.openActionSection = open;

    sections.forEach((section, index) => {
      const bodyId = `${ACTIONS_PANEL_ID}-${index}`;
      const expanded = section.id === open;
      const header = h(
        "button",
        {
          class: "shell-action-section-head",
          type: "button",
          "aria-expanded": String(expanded),
          "aria-controls": bodyId,
        },
        h("span", { class: "shell-action-section-label", text: section.label }),
        h("span", { class: "shell-action-section-count", text: String(section.actions.length) }),
        h("span", { class: "shell-action-section-icon" }, icon(expanded ? "chevronUp" : "chevronDown")),
      );
      const body = h(
        "div",
        { class: "shell-action-section-body", id: bodyId, hidden: !expanded },
        ...section.actions.map((action) => this.createActionButton(action)),
      );
      header.addEventListener("click", () => this.toggleActionSection(section.id));
      this.actionSectionNodes.set(section.id, { header, body });
      this.actionsBody.append(
        h("div", { class: "shell-action-section", "data-section": section.id }, header, body),
      );
    });
  }

  private toggleActionSection(id: string): void {
    const current = this.actionSectionNodes.get(id);
    if (!current) return;
    const closing = current.header.getAttribute("aria-expanded") === "true";
    for (const [sectionId, nodes] of this.actionSectionNodes) {
      const open = !closing && sectionId === id;
      nodes.header.setAttribute("aria-expanded", String(open));
      nodes.body.hidden = !open;
      nodes.header
        .querySelector(".shell-action-section-icon")
        ?.replaceChildren(icon(open ? "chevronUp" : "chevronDown"));
    }
    this.openActionSection = closing ? null : id;
  }

  private createActionButton(action: GameActionItem): HTMLButtonElement {
    const button = h(
      "button",
      {
        class: "shell-action-item",
        type: "button",
        disabled: Boolean(action.disabled),
        "data-action-id": action.id,
      },
      h("span", { class: "shell-action-item-label", text: action.label }),
      action.hint ? h("span", { class: "shell-action-item-hint", text: action.hint }) : null,
    );
    if (!action.disabled) {
      button.addEventListener("click", () => {
        action.onSelect();
        if (action.keepOpen) this.refreshActions();
        else this.closeActions(true);
      });
    }
    return button;
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    if (paused) {
      this.releaseAllControls();
      this.pauseView = "main";
      this.pausePending = null;
      this.pauseStatus = "";
      this.renderPause();
    }
    this.paused = paused;
    this.pauseOverlay.hidden = !paused;
    if (paused) this.focusPause();
    else this.stage.focus();
    this.options.onPause?.(paused);
  }

  togglePause(): void {
    this.setPaused(!this.paused);
  }

  private focusPause(): void {
    this.pauseOverlay.querySelector<HTMLButtonElement>(".pause-button.primary")?.focus();
  }

  private openPauseView(view: "main" | "save" | "load" | "new"): void {
    this.pauseView = view;
    this.pausePending = null;
    this.pauseStatus = "";
    this.renderPause();
    this.focusPause();
  }

  private renderPause(): void {
    const canSave = Boolean(this.options.save) && !this.options.room;
    const body =
      this.pauseView === "main"
        ? this.pauseMain(canSave)
        : this.pauseView === "new"
          ? this.pauseNewGame()
          : this.pauseSlots(this.pauseView);
    this.pauseOverlay.replaceChildren(
      h(
        "div",
        {
          class: "shell-overlay-card pause-card",
          role: "dialog",
          "aria-modal": "true",
          "aria-labelledby": "shell-pause-title",
          tabindex: "-1",
        },
        h(
          "div",
          { class: "pause-titlebar" },
          h("span", { class: "pause-title", id: "shell-pause-title", text: "PAUSED" }),
        ),
        h("div", { class: "pause-body" }, body),
      ),
    );
    const card = this.pauseOverlay.querySelector<HTMLElement>(".pause-card");
    if (card) this.trapFocus(card);
  }

  private pauseMain(canSave: boolean): HTMLElement {
    const button = (label: string, run: () => void, primary = false): HTMLButtonElement =>
      h(
        "button",
        {
          class: `shell-button pause-button${primary ? " primary" : ""}`,
          type: "button",
          onclick: run,
        },
        label,
      );

    return h(
      "div",
      { class: "pause-menu" },
      h("p", { class: "pause-note", text: "The game is paused. Your progress is kept." }),
      button("Resume", () => this.setPaused(false), true),
      h(
        "div",
        { class: "pause-group" },
        h("span", { class: "pause-group-label", text: "Session" }),
        this.options.onRestart
          ? button("Replay level", () => {
              this.setPaused(false);
              this.options.onRestart?.();
            })
          : null,
        canSave ? button("Save game", () => this.openPauseView("save")) : null,
        canSave ? button("Load game", () => this.openPauseView("load")) : null,
        this.newGameHandler && !this.options.room ? button("New game", () => this.openPauseView("new")) : null,
        button("Exit to library", () => this.options.onExit?.()),
      ),
      this.pauseStatus ? h("p", { class: "pause-status", role: "status", text: this.pauseStatus }) : null,
      !canSave
        ? h("p", {
            class: "pause-note",
            text: this.options.room
              ? "Saving is unavailable in online rooms."
              : "This game has no save adapter yet.",
          })
        : null,
    );
  }

  private pauseNewGame(): HTMLElement {
    return h(
      "div",
      { class: "pause-menu" },
      h("p", {
        class: "pause-note",
        text: "Start a new game? Stars, coins and level progress will be deleted.",
      }),
      h(
        "button",
        { class: "shell-button pause-button", type: "button", onclick: () => this.openPauseView("main") },
        "Cancel",
      ),
      h(
        "button",
        { class: "shell-button pause-button primary", type: "button", onclick: () => this.startNewGame() },
        "Start over",
      ),
    );
  }

  private startNewGame(): void {
    const handler = this.newGameHandler;
    this.pauseView = "main";
    this.setPaused(false);
    handler?.();
  }

  private pauseSlots(view: "save" | "load"): HTMLElement {
    const save = this.options.save;
    if (!save) return this.pauseMain(false);
    const slots = listSaveSlots(save.gameId);
    return h(
      "div",
      { class: "pause-slots" },
      h("h3", { class: "pause-slots-title", text: view === "save" ? "SAVE GAME" : "LOAD GAME" }),
      h("p", {
        class: "pause-note",
        text:
          view === "save"
            ? "Choose a slot. Progress and the current match (when supported) are saved."
            : "Loading replaces the current progress.",
      }),
      ...slots.map((slot) => this.pauseSlotRow(view, slot)),
      this.pauseStatus ? h("p", { class: "pause-status", role: "status", text: this.pauseStatus }) : null,
      h(
        "div",
        { class: "pause-slot-actions" },
        h(
          "button",
          { class: "shell-button", type: "button", onclick: () => this.openPauseView("main") },
          "Back",
        ),
      ),
    );
  }

  private pauseSlotRow(view: "save" | "load", slot: SaveSlotSummary): HTMLElement {
    const pending = this.pausePending?.view === view && this.pausePending.slot === slot.slot;
    if (pending) {
      return h(
        "div",
        { class: "pause-confirm" },
        h("span", { text: view === "save" ? `Overwrite slot ${slot.slot}?` : `Load slot ${slot.slot}?` }),
        h(
          "div",
          { class: "pause-confirm-actions" },
          h(
            "button",
            {
              class: "shell-button",
              type: "button",
              onclick: () => {
                this.pausePending = null;
                this.renderPause();
              },
            },
            "Cancel",
          ),
          h(
            "button",
            {
              class: "shell-button primary",
              type: "button",
              onclick: () => (view === "save" ? this.performSave(slot.slot) : this.performLoad(slot.slot)),
            },
            view === "save" ? "Overwrite" : "Load",
          ),
        ),
      );
    }

    const filled = slot.savedAt > 0;
    return h(
      "button",
      {
        class: "pause-slot",
        type: "button",
        disabled: view === "load" && !filled,
        onclick: () => {
          if (!filled) {
            this.performSave(slot.slot);
            return;
          }
          this.pausePending = { view, slot: slot.slot };
          this.renderPause();
        },
      },
      h("b", { text: `Slot ${slot.slot}` }),
      h("span", {
        class: "pause-slot-meta",
        text: filled
          ? `${formatSaveTime(slot.savedAt)} - ${slot.label || "Saved game"}${slot.hasCheckpoint ? " - checkpoint" : ""}`
          : "Empty",
      }),
    );
  }

  private performSave(slot: number): void {
    const save = this.options.save;
    if (!save) return;
    let checkpoint: unknown;
    try {
      checkpoint = save.saveState?.();
    } catch (error) {
      this.pauseStatus = `Checkpoint failed: ${error instanceof Error ? error.message : "unknown error"}`;
      this.pausePending = null;
      this.renderPause();
      return;
    }
    const result = writeSave({
      gameId: save.gameId,
      slot,
      label: save.label?.() ?? this.options.title,
      checkpoint,
    });
    this.pauseStatus = result.ok ? `Saved to slot ${slot}.` : `Save failed: ${result.error}`;
    this.pausePending = null;
    this.renderPause();
  }

  private performLoad(slot: number): void {
    const save = this.options.save;
    if (!save) return;
    const envelope = readSave(save.gameId, slot);
    if (!envelope) {
      this.pauseStatus = `Slot ${slot} is empty.`;
      this.pausePending = null;
      this.renderPause();
      return;
    }

    if (envelope.checkpoint !== undefined && save.loadState) {
      try {
        save.loadState(envelope.checkpoint);
        this.pausePending = null;
        this.setPaused(false);
        return;
      } catch (error) {
        this.pauseStatus = `Load failed: ${error instanceof Error ? error.message : "unknown error"}`;
        this.pausePending = null;
        this.renderPause();
        return;
      }
    }

    if (!restoreProgress(envelope)) {
      this.pauseStatus = "Could not restore progress (storage blocked).";
      this.pausePending = null;
      this.renderPause();
      return;
    }
    this.pausePending = null;
    (save.reload ?? (() => window.location.reload()))();
  }

  isPaused(): boolean {
    return this.paused;
  }

  /** Leaves the game through the host's exit path (same as the Exit button). */
  exit(): void {
    this.options.onExit?.();
  }

  /**
   * Turn-change helper: shows the pass-device shield for hidden-info games
   * (cards, hidden roles) and calls through immediately otherwise.
   */
  passTurn(nextPlayer: string, onReady: () => void): void {
    if (!this.hiddenInfo) {
      onReady();
      return;
    }
    this.showPassDevice({ nextPlayer, onReady });
  }

  showPassDevice(options: PassDeviceOptions): void {
    this.passDeviceTitle.textContent = options.nextPlayer;
    this.passDeviceMessage.textContent =
      options.message ?? "Pass the device to the next player, then tap Ready.";
    this.passDeviceReady.textContent = options.readyLabel ?? "Ready";
    this.passDeviceCallbacks = { onReady: options.onReady, onCancel: options.onCancel };
    this.passDeviceOverlay.hidden = false;
  }

  hidePassDevice(): void {
    this.passDeviceOverlay.hidden = true;
  }

  updateRoomLobby(config: RoomLobbyConfig): void {
    this.roomConfig = config;
    if (!this.roomPlayers || !this.roomStart) return;
    this.roomPlayers.replaceChildren(
      ...config.players.map((player) =>
        h(
          "span",
          { class: `shell-room-player${player.seat === config.seat ? " me" : ""}` },
          h("b", { text: `P${player.seat + 1}` }),
          h("span", { text: player.name }),
          player.role === "host" ? h("em", { text: "host" }) : null,
        ),
      ),
    );
    if (config.players.length === 0) {
      this.roomPlayers.append(h("span", { class: "shell-room-empty", text: "Waiting for players..." }));
    }
    this.roomStart.hidden = !config.isHost;
    this.roomStart.disabled = config.players.length < 2;
  }

  setRoomPlayers(players: RoomLobbyPlayer[]): void {
    if (!this.roomConfig) return;
    this.updateRoomLobby({ ...this.roomConfig, players });
  }

  hideRoomLobby(): void {
    if (this.roomOverlay) this.roomOverlay.hidden = true;
  }

  showRoomLobby(): void {
    if (this.roomOverlay) this.roomOverlay.hidden = false;
  }

  isRoomLobbyOpen(): boolean {
    return this.roomOverlay !== null && !this.roomOverlay.hidden;
  }

  isPassDeviceOpen(): boolean {
    return !this.passDeviceOverlay.hidden;
  }

  private finishPassDevice(cancelled: boolean): void {
    const callbacks = this.passDeviceCallbacks;
    this.passDeviceCallbacks = null;
    this.hidePassDevice();
    if (cancelled) callbacks?.onCancel?.();
    else callbacks?.onReady?.();
  }

  /**
   * Shared main menu. The host supplies the action handler so the menu can
   * start the game, keep itself open, or leave the game to another route.
   */
  showMainMenu(
    data: GameMenuData,
    handlers: { onAction: (action: GameMenuAction) => void; onExit?: () => void },
  ): void {
    this.hideMainMenu();
    this.mainMenu = new MainMenu({ ...data, ...handlers });
    this.root.append(this.mainMenu.el);
    this.mainMenu.focusPrimary();
  }

  hideMainMenu(): void {
    this.mainMenu?.el.remove();
    this.mainMenu = null;
  }

  isMainMenuOpen(): boolean {
    return this.mainMenu !== null;
  }

  /** Clicks a menu action by id (used by hosts and tests). */
  pressMainMenuAction(id: string): boolean {
    const button = this.mainMenu?.actionButton(id);
    if (!button) return false;
    button.click();
    return true;
  }

  /** Clicks the menu's primary action (used to start from the audit). */
  pressMainMenuPrimary(): boolean {
    return this.mainMenu?.pressPrimary() ?? false;
  }

  /** Generic overlay chrome used by cheats, results and other dialogs. */
  showDialog(name: string, options: DialogOptions): HTMLElement {
    if (name === "help") return this.showHelp(options);
    if (name === "result") return this.showResult(options);
    const overlay = this.ensureDialogOverlay(name);

    const body = h("div", { class: "shell-dialog-body" });
    if (typeof options.body === "string") body.textContent = options.body;
    else if (options.body) body.append(options.body);

    const actions = h(
      "div",
      { class: "shell-overlay-actions" },
      ...(options.actions ?? []).map((action) =>
        h(
          "button",
          {
            class: `shell-button${action.variant === "primary" ? " primary" : ""}`,
            type: "button",
            onclick: () => {
              if (action.close !== false) this.hideDialog(name);
              action.onClick?.();
            },
          },
          action.label,
        ),
      ),
    );

    const titleId = `shell-dialog-title-${name}`;
    const card = h(
      "div",
      {
        class: `shell-overlay-card${options.wide ? " wide" : ""}`,
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": titleId,
        tabindex: "-1",
      },
      h(
        "div",
        { class: "shell-dialog-head" },
        h("h2", { id: titleId, text: options.title }),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            "aria-label": "Close dialog",
            onclick: () => this.hideDialog(name),
          },
          icon("x"),
        ),
      ),
      body,
      actions.childElementCount > 0 ? actions : null,
    );
    overlay.replaceChildren(card);
    overlay.hidden = false;
    if (!this.dialogStack.includes(name)) this.dialogStack.push(name);
    this.rememberDialogOpener(name);
    this.trapFocus(card);
    card.focus();
    return overlay;
  }

  /** Keeps the element that opened a dialog so focus can return on close. */
  private rememberDialogOpener(name: string): void {
    if (this.dialogOpeners.has(name)) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) this.dialogOpeners.set(name, active);
  }

  /** Cycles Tab inside a modal card instead of leaking into the game behind. */
  private trapFocus(container: HTMLElement): void {
    container.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const focusable = [
        ...container.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ].filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  /**
   * Shared newspaper help. Legacy games keep calling
   * `showDialog("help", ...)`; their heading + list bodies are normalized into
   * sections automatically, so no game needs to change.
   */
  showHelp(options: HelpDialogOptions = {}): HTMLElement {
    const overlay = this.ensureDialogOverlay("help");
    this.helpBook?.destroy();
    this.helpBook = new HelpBook({
      gameTitle: this.options.title,
      sections: options.sections ?? normalizeHelpSections(options.body),
      subtitle: options.subtitle,
      onDone: () => this.hideDialog("help"),
    });

    const card = h(
      "div",
      {
        class: "shell-overlay-card help-card",
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": "shell-help-title",
        tabindex: "-1",
      },
      this.createWindowTitlebar(options.windowTitle ?? "HELP.HLP", "Close help", "shell-help-title", () =>
        this.hideDialog("help"),
      ),
      this.helpBook.el,
    );

    overlay.replaceChildren(card);
    overlay.hidden = false;
    if (!this.dialogStack.includes("help")) this.dialogStack.push("help");
    this.rememberDialogOpener("help");
    this.trapFocus(card);
    card.focus();
    return overlay;
  }

  /**
   * Lets the host expose level navigation (current level, jump, next, prev)
   * so every game's cheat menu gets the same Level block.
   */
  setLevelNavProvider(provider: (() => CheatLevelNav | null) | null): void {
    this.levelNavProvider = provider;
  }

  /**
   * Shared mod-menu cheats panel. Games provide sections of controls through a
   * provider so values stay fresh while the menu is open.
   */
  showCheats(source: CheatMenuOptions | (() => CheatMenuOptions)): HTMLElement {
    const overlay = this.ensureDialogOverlay("cheats");
    this.cheatMenu?.destroy();
    const base = typeof source === "function" ? source : () => source;
    const provider = (): CheatMenuOptions => {
      const options = base();
      if (!this.levelNavProvider) return options;
      if (options.sections.some((section) => section.id === "level")) return options;
      const nav = this.levelNavProvider();
      return {
        ...options,
        sections: [
          cheatLevelSection(
            nav ?? {
              level: 1,
              disabled: true,
              hint: "No levels in this game.",
              select: () => {},
              next: () => {},
              prev: () => {},
            },
          ),
          ...options.sections,
        ],
      };
    };
    this.cheatMenu = new CheatMenu({ provider });

    const card = h(
      "div",
      {
        class: "shell-overlay-card cheat-card",
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": "shell-cheats-title",
        tabindex: "-1",
      },
      this.createWindowTitlebar("CHEATS.CFG", "Close cheats", "shell-cheats-title", () =>
        this.hideDialog("cheats"),
      ),
      this.cheatMenu.el,
    );

    overlay.replaceChildren(card);
    overlay.hidden = false;
    if (!this.dialogStack.includes("cheats")) this.dialogStack.push("cheats");
    this.rememberDialogOpener("cheats");
    this.trapFocus(card);
    card.focus();
    return overlay;
  }

  /** Re-renders the shared cheat menu after a game state change. */
  refreshCheats(): void {
    this.cheatMenu?.refresh();
  }

  /** Shared end-of-level window with an explicit win/lose banner. */
  showResult(options: Partial<DialogOptions> = {}): HTMLElement {
    const overlay = this.ensureDialogOverlay("result");
    const mode = this.options.room
      ? "Shared room"
      : this.layout === "single"
        ? "Solo"
        : "Local multiplayer";
    const menu = new ResultMenu({
      title: options.title ?? "Result",
      body: options.body,
      details: options.details,
      actions: options.actions,
      status: options.outcome,
      mode,
      onHome: this.options.onExit ? () => this.exit() : undefined,
      onClose: () => this.hideDialog("result"),
    });

    const card = h(
      "div",
      {
        class: "shell-overlay-card result-card",
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": "shell-result-title",
        tabindex: "-1",
      },
      this.createWindowTitlebar("RESULT", "Close result", undefined, () =>
        this.hideDialog("result"),
      ),
      menu.el,
    );

    overlay.replaceChildren(card);
    overlay.hidden = false;
    if (!this.dialogStack.includes("result")) this.dialogStack.push("result");
    this.rememberDialogOpener("result");
    this.trapFocus(card);
    card.focus();
    return overlay;
  }

  private createWindowTitlebar(
    title: string,
    closeLabel: string,
    titleId: string | undefined,
    onClose: () => void,
  ): HTMLElement {
    return h(
      "div",
      { class: "shell-window-titlebar" },
      h("span", { class: "shell-window-title", id: titleId, text: title }),
      h(
        "button",
        {
          class: "shell-button shell-window-close",
          type: "button",
          "aria-label": closeLabel,
          onclick: onClose,
        },
        icon("x"),
      ),
    );
  }

  private ensureDialogOverlay(name: string): HTMLElement {
    let overlay = this.dialogNodes.get(name);
    if (!overlay) {
      overlay = h("div", { class: "shell-overlay", "data-overlay": `dialog-${name}`, hidden: true });
      this.dialogNodes.set(name, overlay);
      this.dialogLayer.append(overlay);
    }
    return overlay;
  }

  hideDialog(name: string): void {
    if (name === "help") {
      this.helpBook?.destroy();
      this.helpBook = null;
    }
    if (name === "cheats") {
      this.cheatMenu?.destroy();
      this.cheatMenu = null;
    }
    const overlay = this.dialogNodes.get(name);
    if (overlay) overlay.hidden = true;
    const position = this.dialogStack.indexOf(name);
    if (position >= 0) this.dialogStack.splice(position, 1);
    const opener = this.dialogOpeners.get(name);
    this.dialogOpeners.delete(name);
    if (opener?.isConnected) opener.focus();
  }

  isDialogOpen(name?: string): boolean {
    return name ? this.dialogStack.includes(name) : this.dialogStack.length > 0;
  }

  destroy(): void {
    window.removeEventListener("keydown", this.keyHandler);
    window.removeEventListener("pointerup", this.releasePointer);
    window.removeEventListener("pointercancel", this.releasePointer);
    window.removeEventListener("blur", this.releaseAllControls);
    this.portraitQuery?.removeEventListener?.("change", this.handlePortraitChange);
    if (this.preferredOrientation !== "any") void platform.lockOrientation("any");
    this.hideMainMenu();
    this.helpBook?.destroy();
    this.helpBook = null;
    this.cheatMenu?.destroy();
    this.cheatMenu = null;
    this.root.remove();
  }
}
