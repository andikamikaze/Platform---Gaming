import { h } from "../app/dom";
import { platform } from "../core/platform";
import type { GamePadActionMeta, GamePadMeta, LayoutMode, SeatIndex } from "../shared/player";

export interface HudChipConfig {
  key: string;
  label: string;
  value?: string;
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

export interface GameShellOptions {
  title: string;
  categoryLabel?: string;
  chips?: HudChipConfig[];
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
  actions?: DialogAction[];
  wide?: boolean;
}

interface ActivePointer {
  seat: SeatIndex;
  control: string;
  button: HTMLButtonElement;
}

const DEFAULT_PLAYER_COUNTS: Record<LayoutMode, number> = {
  single: 1,
  hotseat: 4,
  split2: 2,
  split4: 4,
};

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
  private readonly padLayer: HTMLElement;
  private readonly pauseOverlay: HTMLElement;
  private readonly dialogLayer: HTMLElement;
  private readonly dialogStack: string[] = [];
  private readonly dialogNodes = new Map<string, HTMLElement>();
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
    if (event.code === "Escape" || event.code === "KeyP") {
      event.preventDefault();
      this.togglePause();
    }
  };

  private readonly releasePointer = (event: PointerEvent): void => {
    const pointerId = event.pointerId ?? 0;
    const entry = this.activePointers.get(pointerId);
    if (!entry) return;
    this.activePointers.delete(pointerId);
    entry.button.dataset.pressed = "false";
    this.setControl(entry.seat, entry.control, false);
  };

  private readonly releaseAllControls = (): void => {
    for (const [pointerId, entry] of [...this.activePointers.entries()]) {
      this.activePointers.delete(pointerId);
      entry.button.dataset.pressed = "false";
      this.setControl(entry.seat, entry.control, false);
    }
    // Drop pending press edges too, so a paused game cannot consume a stale tap.
    for (const pressed of this.padPressed.values()) pressed.clear();
  };

  constructor(options: GameShellOptions) {
    this.options = options;
    this.hiddenInfo = options.hiddenInfo ?? false;
    this.layout = options.layout ?? "single";
    this.playerCount = Math.max(
      1,
      Math.min(4, Math.trunc(options.playerCount ?? DEFAULT_PLAYER_COUNTS[this.layout])),
    );

    const backButton = h(
      "button",
      { class: "shell-button shell-back", type: "button", onclick: () => this.options.onExit?.() },
      "Back",
    );

    const titleBlock = h(
      "div",
      { class: "shell-title" },
      h("h1", { text: options.title }),
      options.categoryLabel ? h("span", { class: "shell-category", text: options.categoryLabel }) : null,
    );

    const chips = h(
      "div",
      { class: "shell-chips" },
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

    const seatStrip = h("div", { class: "shell-seats", hidden: this.playerCount < 2 });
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
      { class: "shell-actions" },
      this.options.onHelp ? this.actionButton("Help", () => this.options.onHelp?.()) : null,
      this.options.onCheats ? this.actionButton("Cheats", () => this.options.onCheats?.()) : null,
      this.actionButton("Pause", () => this.togglePause()),
      this.options.onRestart ? this.actionButton("Restart", () => this.options.onRestart?.()) : null,
      this.actionButton("Exit", () => this.options.onExit?.()),
    );

    const header = h("header", { class: "shell-header" }, backButton, titleBlock, chips, seatStrip, actions);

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

    this.stage = h("main", { class: "shell-stage", "data-shell-stage": "" }, this.padLayer);

    this.pauseOverlay = h(
      "div",
      { class: "shell-overlay", "data-overlay": "pause", hidden: true },
      h(
        "div",
        { class: "shell-overlay-card" },
        h("h2", { text: "Paused" }),
        h("p", { text: "The game is paused. Your progress is kept." }),
        h(
          "div",
          { class: "shell-overlay-actions" },
          h("button", { class: "shell-button primary", type: "button", onclick: () => this.setPaused(false) }, "Resume"),
          this.options.onRestart
            ? h(
                "button",
                {
                  class: "shell-button",
                  type: "button",
                  onclick: () => {
                    this.setPaused(false);
                    this.options.onRestart?.();
                  },
                },
                "Restart",
              )
            : null,
          h("button", { class: "shell-button", type: "button", onclick: () => this.options.onExit?.() }, "Exit"),
        ),
      ),
    );

    this.dialogLayer = h("div", { class: "shell-dialog-layer", "data-shell-dialogs": "" });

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
      this.passDeviceOverlay,
    );

    window.addEventListener("keydown", this.keyHandler);
    window.addEventListener("pointerup", this.releasePointer);
    window.addEventListener("pointercancel", this.releasePointer);
    window.addEventListener("blur", this.releaseAllControls);

    // Split-screen layouts only make sense in landscape; single-player games
    // stay free so portrait-first games still work.
    void platform.lockOrientation(this.layout === "single" ? "any" : "landscape");
  }

  private actionButton(label: string, handler: () => void): HTMLElement {
    return h(
      "button",
      {
        class: "shell-button shell-action",
        type: "button",
        "data-action": label.toLowerCase(),
        onclick: handler,
      },
      label,
    );
  }

  private createPad(seat: SeatIndex, config: PadConfig): HTMLElement {
    const pad = h("div", { class: "shell-pad", "data-seat": String(seat) });

    if (config.dpad !== false) {
      const dpad = h("div", { class: "shell-dpad" });
      for (const [control, label] of [
        ["up", "\u25b2"],
        ["left", "\u25c0"],
        ["right", "\u25b6"],
        ["down", "\u25bc"],
      ] as const) {
        dpad.append(this.createPadButton(pad, control, label, "dpad"));
      }
      pad.append(dpad);
    }

    const acts = h("div", { class: "shell-acts" });
    for (const action of config.actions ?? []) {
      acts.append(this.createPadButton(pad, action.id, action.label, "action", action.variant));
    }
    if (acts.childElementCount > 0) pad.append(acts);

    return pad;
  }

  private createPadButton(
    pad: HTMLElement,
    control: string,
    label: string,
    kind: "dpad" | "action",
    variant?: "primary" | "ghost",
  ): HTMLButtonElement {
    const classes = ["shell-key", kind];
    if (variant) classes.push(variant);
    const button = h(
      "button",
      {
        class: classes.join(" "),
        type: "button",
        "data-control": control,
        "data-pressed": "false",
        "aria-label": control,
      },
      label,
    );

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

  setChip(key: string, value: string): void {
    const node = this.chipNodes.get(key);
    if (node) node.textContent = value;
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    if (paused) this.releaseAllControls();
    this.paused = paused;
    this.pauseOverlay.hidden = !paused;
    this.options.onPause?.(paused);
  }

  togglePause(): void {
    this.setPaused(!this.paused);
  }

  isPaused(): boolean {
    return this.paused;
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

  /** Generic overlay chrome used by help, cheats and result dialogs. */
  showDialog(name: string, options: DialogOptions): HTMLElement {
    let overlay = this.dialogNodes.get(name);
    if (!overlay) {
      overlay = h("div", { class: "shell-overlay", "data-overlay": `dialog-${name}`, hidden: true });
      this.dialogNodes.set(name, overlay);
      this.dialogLayer.append(overlay);
    }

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

    overlay.replaceChildren(
      h(
        "div",
        { class: `shell-overlay-card${options.wide ? " wide" : ""}` },
        h(
          "div",
          { class: "shell-dialog-head" },
          h("h2", { text: options.title }),
          h("button", { class: "shell-button", type: "button", onclick: () => this.hideDialog(name) }, "Close"),
        ),
        body,
        actions.childElementCount > 0 ? actions : null,
      ),
    );
    overlay.hidden = false;
    if (!this.dialogStack.includes(name)) this.dialogStack.push(name);
    return overlay;
  }

  hideDialog(name: string): void {
    const overlay = this.dialogNodes.get(name);
    if (overlay) overlay.hidden = true;
    const position = this.dialogStack.indexOf(name);
    if (position >= 0) this.dialogStack.splice(position, 1);
  }

  isDialogOpen(name?: string): boolean {
    return name ? this.dialogStack.includes(name) : this.dialogStack.length > 0;
  }

  destroy(): void {
    window.removeEventListener("keydown", this.keyHandler);
    window.removeEventListener("pointerup", this.releasePointer);
    window.removeEventListener("pointercancel", this.releasePointer);
    window.removeEventListener("blur", this.releaseAllControls);
    this.root.remove();
  }
}
