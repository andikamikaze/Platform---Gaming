/*
 * The Kos 404 phone screen: one DOM surface mounted inside the GameShell
 * viewport. Owns navigation for one level at a time and reports progress to
 * the game host through callbacks.
 */
import type {
  AppId,
  ChatMessage,
  ChatThread,
  Contact,
  EmailItem,
  EndingDef,
  FileItem,
  GalleryItem,
  LevelDef,
  NoteItem,
  VoicemailItem,
} from "../engine/types";
import {
  applyFlag,
  availableRounds,
  chooseReply,
  isSolved,
  objectiveDone,
  pendingRounds,
  type LevelRuntime,
} from "../engine/runtime";
import { emptyState, h, icon, listRow, pixelArt, sectionLabel, tag } from "./widgets";

const APP_META: Record<AppId, { label: string; icon: string }> = {
  chat: { label: "Chat", icon: "messageCircle" },
  contacts: { label: "Kontak", icon: "users" },
  notes: { label: "Catatan", icon: "notebook" },
  gallery: { label: "Galeri", icon: "image" },
  calls: { label: "Panggilan", icon: "phone" },
  files: { label: "File", icon: "folder" },
  voicemail: { label: "Voicemail", icon: "headphones" },
  alarm: { label: "Alarm", icon: "clock" },
  calendar: { label: "Kalender", icon: "calendar" },
  browser: { label: "Browser", icon: "globe" },
  location: { label: "Lokasi", icon: "mapPin" },
  email: { label: "Email", icon: "mail" },
};

const CHAPTER_NAMES: Record<number, string> = {
  1: "The First Stranger",
  2: "The Missing Residents",
  3: "The Phone Is Lying",
  4: "The Other Side Is Watching",
  5: "You Are Not the Stranger",
};

const WAVE = [10, 18, 26, 14, 30, 20, 12, 24, 32, 16, 22, 28, 14, 20, 26, 12];

type View =
  | { kind: "home" }
  | { kind: "stranger" }
  | { kind: "case" }
  | { kind: "levels" }
  | { kind: "ending" }
  | { kind: "app"; app: AppId }
  | { kind: "chat-thread"; id: string }
  | { kind: "contact"; id: string }
  | { kind: "note"; id: string }
  | { kind: "photo"; id: string }
  | { kind: "file"; id: string }
  | { kind: "email"; id: string }
  | { kind: "voicemail-item"; id: string };

export interface PhoneProgress {
  unlocked: number;
  done: ReadonlySet<string>;
}

export interface PhoneOptions {
  levels: LevelDef[];
  level: LevelDef;
  runtime: LevelRuntime;
  progress: PhoneProgress;
  onSave: (runtime: LevelRuntime) => void;
  onComplete: (level: LevelDef) => void;
  onSelectLevel: (level: LevelDef) => void;
  onHud?: (level: LevelDef, runtime: LevelRuntime) => void;
}

interface KeypadState {
  title: string;
  hint: string;
  code: string;
  value: string;
  error: string;
  onOk: () => void;
}

interface FragmentPuzzle {
  fileId: string;
  picked: string[];
  error: string;
}

function bubble(message: ChatMessage, group = false): HTMLElement {
  return h(
    "div",
    { class: `kos404-bubble ${message.from}` },
    group && message.sender
      ? h("span", { class: "kos404-bubble-sender", text: message.sender })
      : null,
    h("p", { text: message.text }),
    message.time ? h("span", { class: "kos404-bubble-time", text: message.time }) : null,
  );
}

export class PhoneUI {
  readonly el: HTMLElement;
  private readonly opts: PhoneOptions;
  private readonly level: LevelDef;
  private readonly runtime: LevelRuntime;
  private progress: PhoneProgress;
  private stack: View[] = [{ kind: "home" }];
  private keypad: KeypadState | null = null;
  private puzzle: FragmentPuzzle | null = null;
  private hintsShown = 0;
  private showArchived = false;
  private revealed = new Map<string, number>();
  private revealTimers: number[] = [];
  private toastTimer: number | null = null;
  private paused = false;
  private stickToBottom = false;
  private lastScroll = 0;
  private readonly toastEl: HTMLElement;
  private readonly keyHandler: (event: KeyboardEvent) => void;

  constructor(container: HTMLElement, options: PhoneOptions) {
    this.opts = options;
    this.level = options.level;
    this.runtime = options.runtime;
    this.progress = options.progress;
    this.el = h("div", { class: "kos404-root" });
    this.toastEl = h("div", { class: "kos404-toast", role: "status", "aria-live": "polite" });
    container.append(this.el);
    this.keyHandler = (event) => this.handleKey(event);
    window.addEventListener("keydown", this.keyHandler);
    this.render();
  }

  destroy(): void {
    window.removeEventListener("keydown", this.keyHandler);
    this.clearTimers();
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.el.remove();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.clearTimers();
  }

  // ---------------------------------------------------------------- state

  private notify(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add("show");
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove("show");
      this.toastTimer = null;
    }, 3600);
  }

  private touch(flag: string): void {
    if (applyFlag(this.runtime, this.level, flag, (text) => this.notify(text))) {
      this.opts.onSave(this.runtime);
    }
  }

  private touchMany(flags: readonly string[]): void {
    for (const flag of flags) this.touch(flag);
  }

  private clearTimers(): void {
    for (const timer of this.revealTimers) window.clearTimeout(timer);
    this.revealTimers = [];
  }

  private handleKey(event: KeyboardEvent): void {
    if (this.keypad) {
      if (event.key === "Escape") {
        event.preventDefault();
        this.keypad = null;
        this.render();
        return;
      }
      this.trapTab(event);
      return;
    }
    if (event.key === "Escape" && this.stack.length > 1) {
      event.preventDefault();
      this.back();
    }
  }

  private trapTab(event: KeyboardEvent): void {
    if (event.key !== "Tab") return;
    const layer = this.el.querySelector<HTMLElement>(".kos404-modal-layer");
    if (!layer) return;
    const focusables = [...layer.querySelectorAll<HTMLElement>("button, input")].filter(
      (node) => !node.hasAttribute("disabled"),
    );
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  // ------------------------------------------------------------ navigation

  private push(view: View): void {
    this.clearTimers();
    this.stack.push(view);
    this.enter(view);
    this.stickToBottom = view.kind === "stranger" || view.kind === "chat-thread";
    this.render();
  }

  private back(): void {
    if (this.stack.length <= 1) return;
    this.clearTimers();
    this.stack.pop();
    this.stickToBottom = false;
    this.render();
  }

  private home(): void {
    this.clearTimers();
    this.stack = [{ kind: "home" }];
    this.stickToBottom = false;
    this.render();
  }

  private enter(view: View): void {
    switch (view.kind) {
      case "app":
        this.touch(`open:${view.app}`);
        break;
      case "chat-thread":
        this.touch(`read:chat:${view.id}`);
        break;
      case "contact":
        this.touch(`read:contact:${view.id}`);
        break;
      case "note":
        this.touch(`read:note:${view.id}`);
        break;
      case "stranger":
        this.runtime.unread = 0;
        break;
      default:
        break;
    }
  }

  // -------------------------------------------------------------- rendering

  private render(): void {
    const body = this.el.querySelector<HTMLElement>(".kos404-body");
    this.lastScroll = body?.scrollTop ?? 0;
    const view = this.stack[this.stack.length - 1] ?? { kind: "home" };
    const screen = h(
      "div",
      { class: "kos404-screen" },
      this.bezel(),
      this.statusBar(),
      this.appBar(view),
      h(
        "div",
        { class: `kos404-body${view.kind === "home" ? " kos404-home-bg" : ""}`, tabindex: "-1" },
        this.viewBody(view),
      ),
      this.dock(view),
    );
    const pieces: HTMLElement[] = [h("div", { class: "kos404-phone" }, screen), this.toastEl];
    if (this.keypad) pieces.push(this.keypadLayer());
    this.el.replaceChildren(...pieces);

    const nextBody = this.el.querySelector<HTMLElement>(".kos404-body");
    if (nextBody) {
      nextBody.scrollTop = this.stickToBottom ? nextBody.scrollHeight : this.lastScroll;
    }
    if (this.keypad) {
      this.el.querySelector<HTMLInputElement>(".kos404-keypad-input")?.focus();
    }
    this.opts.onHud?.(this.level, this.runtime);
  }

  private bezel(): HTMLElement {
    return h(
      "div",
      { class: "kos404-bezel", "aria-hidden": "true" },
      h("span", { class: "kos404-speaker" }),
      h("span", { class: "kos404-camera" }),
    );
  }

  private statusBar(): HTMLElement {
    return h(
      "div",
      { class: "kos404-status" },
      h("span", { class: "kos404-status-time", text: "03:33" }),
      h(
        "span",
        { class: "kos404-status-icons" },
        icon("signal"),
        icon("wifi"),
        icon("battery"),
      ),
    );
  }

  private appBar(view: View): HTMLElement {
    const back = this.stack.length > 1;
    return h(
      "header",
      { class: "kos404-appbar" },
      back
        ? h(
            "button",
            {
              class: "kos404-icon-button",
              type: "button",
              "aria-label": "Kembali",
              onclick: () => this.back(),
            },
            icon("chevronLeft"),
          )
        : h("span", { class: "kos404-appbar-icon" }, icon("smartphone")),
      h("h1", { class: "kos404-appbar-title", text: this.viewTitle(view) }),
      view.kind === "home"
        ? h("span", { class: "kos404-appbar-tag", text: "PONSEL TEMUAN" })
        : null,
    );
  }

  private dock(view: View): HTMLElement {
    const item = (
      kind: "home" | "stranger" | "case" | "levels",
      iconName: string,
      label: string,
      badge = 0,
    ): HTMLElement => {
      const active = view.kind === kind;
      return h(
        "button",
        {
          class: `kos404-dock-btn${active ? " active" : ""}`,
          type: "button",
          "aria-label": label,
          "aria-current": active ? "page" : "false",
          onclick: () => this.openDock(kind),
        },
        icon(iconName),
        h("span", { class: "kos404-dock-label", text: label }),
        badge > 0 ? h("span", { class: "kos404-dock-badge", text: String(badge) }) : null,
      );
    };
    return h(
      "footer",
      { class: "kos404-dock", "aria-label": "Navigasi ponsel" },
      h(
        "div",
        { class: "kos404-dock-group" },
        item("home", "home", "Beranda"),
        item("stranger", "messageCircle", "Pesan", this.runtime.unread),
        item("case", "fileText", "Berkas"),
      ),
      h("span", { class: "kos404-dock-sep", "aria-hidden": "true" }),
      h(
        "div",
        { class: "kos404-dock-group kos404-dock-group-end" },
        item("levels", "smartphone", "Level"),
      ),
    );
  }

  private openDock(kind: "home" | "stranger" | "case" | "levels"): void {
    const top = this.stack[this.stack.length - 1];
    if (top?.kind === kind) {
      const body = this.el.querySelector<HTMLElement>(".kos404-body");
      if (body) body.scrollTop = 0;
      return;
    }
    if (kind === "home") this.home();
    else if (kind === "stranger") this.push({ kind: "stranger" });
    else if (kind === "case") this.push({ kind: "case" });
    else this.push({ kind: "levels" });
  }

  private viewTitle(view: View): string {
    switch (view.kind) {
      case "home":
        return "KOS 404";
      case "stranger":
        return "Pesan";
      case "case":
        return "Berkas Kasus";
      case "levels":
        return "Daftar Level";
      case "ending":
        return "Kasus Ditutup";
      case "app":
        return this.appLabel(view.app);
      case "chat-thread":
        return this.thread(view.id)?.name ?? "Chat";
      case "contact":
        return this.contact(view.id)?.name ?? "Kontak";
      case "note":
        return this.note(view.id)?.title ?? "Catatan";
      case "photo":
        return this.galleryItem(view.id)?.title ?? "Foto";
      case "file":
        return this.file(view.id)?.name ?? "File";
      case "email":
        return this.email(view.id)?.subject ?? "Email";
      case "voicemail-item":
        return this.voicemail(view.id)?.from ?? "Voicemail";
    }
  }

  private viewBody(view: View): HTMLElement {
    switch (view.kind) {
      case "home":
        return this.homeView();
      case "stranger":
        return this.strangerView();
      case "case":
        return this.caseView();
      case "levels":
        return this.levelsView();
      case "ending":
        return this.endingView();
      case "app":
        return this.appView(view.app);
      case "chat-thread":
        return this.chatThreadView(view.id);
      case "contact":
        return this.contactView(view.id);
      case "note":
        return this.noteView(view.id);
      case "photo":
        return this.photoView(view.id);
      case "file":
        return this.fileView(view.id);
      case "email":
        return this.emailView(view.id);
      case "voicemail-item":
        return this.voicemailView(view.id);
    }
  }

  // ------------------------------------------------------------------ home

  private homeView(): HTMLElement {
    const last = this.runtime.messages[this.runtime.messages.length - 1];
    const total = String(this.opts.levels.length).padStart(2, "0");
    const number = String(this.level.number).padStart(2, "0");
    return h(
      "div",
      { class: "kos404-home" },
      this.windowEl(
        `KASUS ${number}/${total}`,
        h(
          "div",
          { class: "kos404-hero" },
          h("p", {
            class: "kos404-eyebrow",
            text: `BABAK ${this.level.chapter} · PONSEL TEMUAN`,
          }),
          h("h2", { text: this.level.title }),
          h("p", { class: "kos404-hook", text: this.level.hook }),
          h(
            "div",
            { class: "kos404-hero-actions" },
            h(
              "button",
              {
                class: "kos404-button primary",
                type: "button",
                onclick: () => this.push({ kind: "case" }),
              },
              "Berkas Kasus",
            ),
            h(
              "button",
              {
                class: "kos404-button ghost",
                type: "button",
                onclick: () => this.push({ kind: "levels" }),
              },
              "Daftar Level",
            ),
          ),
        ),
        tag(`BABAK ${this.level.chapter}`, "muted"),
      ),
      this.windowEl(
        "PESAN",
        listRow({
          iconName: "messageCircle",
          title: this.level.stranger.name,
          sub: last?.text ?? "",
          meta: "03:33",
          badge: this.runtime.unread > 0 ? String(this.runtime.unread) : undefined,
          onClick: () => this.push({ kind: "stranger" }),
        }),
        this.runtime.unread > 0 ? tag(`${this.runtime.unread} BARU`, "warn") : undefined,
      ),
      this.windowEl(
        "ARSIP",
        h(
          "div",
          {},
          h("p", {
            class: "kos404-owner",
            text: `${this.level.owner.name} · ${this.level.owner.number}`,
          }),
          h(
            "div",
            { class: "kos404-app-grid" },
            ...this.level.homeApps.map((app) => this.appTile(app)),
          ),
        ),
        tag(this.level.owner.name, "muted"),
      ),
      this.progressWindow(number, total),
    );
  }

  /** Real progress only: cases unlocked, evidence found this level, hints. */
  private progressWindow(number: string, total: string): HTMLElement {    const evidence = this.level.evidence ?? [];
    const found = evidence.filter((entry) => this.runtime.flags.has(entry.flag)).length;
    const segments = 20;
    const filled = Math.max(1, Math.round((this.level.number / this.opts.levels.length) * segments));
    return this.windowEl(
      "PROGRES",
      h(
        "div",
        { class: "kos404-progress" },
        h(
          "div",
          { class: "kos404-progress-head" },
          h("span", { class: "kos404-progress-label", text: "KASUS" }),
          h("b", { class: "kos404-progress-count", text: `${number}/${total}` }),
        ),
        h(
          "div",
          {
            class: "kos404-progress-bar",
            role: "img",
            "aria-label": `${number} dari ${total} kasus`,
          },
          ...Array.from({ length: segments }, (_, index) =>
            h("span", { class: index < filled ? "on" : "" }),
          ),
        ),
        h(
          "div",
          { class: "kos404-progress-stats" },
          h("span", {}, h("b", { text: String(found) }), `/${evidence.length} bukti`),
          h("span", {}, h("b", { text: String(this.level.objectives.length) }), " tujuan"),
          h("span", {}, h("b", { text: String(this.level.hints.length) }), " petunjuk"),
          h("span", {}, h("b", { text: this.chapterProgressLabel() }), ` selesai di babak ${this.level.chapter}`),
        ),
        h("p", {
          class: "kos404-progress-hint",
          text: "Ketuk aplikasi untuk menyelidiki arsip.",
        }),
      ),
    );
  }

  private windowEl(title: string, body: HTMLElement, extra?: HTMLElement): HTMLElement {
    return h(
      "section",
      { class: "kos404-window" },
      h(
        "div",
        { class: "kos404-window-bar" },
        h("span", { class: "kos404-window-title", text: title }),
        extra ?? null,
      ),
      h("div", { class: "kos404-window-body" }, body),
    );
  }

  private appTile(app: AppId): HTMLElement {
    const meta = APP_META[app];
    return h(
      "button",
      { class: "kos404-app", type: "button", onclick: () => this.push({ kind: "app", app }) },
      h("span", { class: "kos404-app-icon" }, icon(meta.icon)),
      h("span", { class: "kos404-app-label", text: this.appLabel(app) }),
    );
  }

  /** App name for this level; System Update renames the whole phone. */
  private appLabel(app: AppId): string {
    return this.level.labels?.[app] ?? APP_META[app].label;
  }

  // ------------------------------------------------------------ stranger

  private strangerView(): HTMLElement {
    const children: (HTMLElement | null)[] = [
      h("div", { class: "kos404-log" }, ...this.runtime.messages.map((message) => bubble(message))),
    ];
    const rounds = availableRounds(this.runtime, this.level);
    for (const round of rounds) {
      children.push(
        h(
          "div",
          { class: "kos404-reply" },
          round.prompt ? h("p", { class: "kos404-reply-prompt", text: round.prompt }) : null,
          ...round.options.map((option) =>
            h(
              "button",
              {
                class: "kos404-reply-option",
                type: "button",
                onclick: () => this.answer(round.id, option.id),
              },
              option.text,
            ),
          ),
        ),
      );
    }
    if (rounds.length === 0 && pendingRounds(this.runtime, this.level).length > 0) {
      children.push(
        h("p", {
          class: "kos404-nudge",
          text: "Dia menunggu jawabanmu, tapi kamu belum punya cukup bukti. Selidiki arsip dulu.",
        }),
      );
    }
    if (isSolved(this.level, this.runtime)) {
      children.push(
        h(
          "div",
          { class: "kos404-actions" },
          h(
            "button",
            {
              class: "kos404-button primary",
              type: "button",
              onclick: () => this.push({ kind: "case" }),
            },
            "Buka Berkas Kasus",
          ),
        ),
      );
    }
    return h("div", { class: "kos404-chat" }, ...children);
  }

  private answer(roundId: string, optionId: string): void {
    const round = this.level.replyRounds?.find((entry) => entry.id === roundId);
    if (!round) return;
    if (chooseReply(this.runtime, this.level, round, optionId, (text) => this.notify(text))) {
      this.opts.onSave(this.runtime);
      this.stickToBottom = true;
      this.render();
    }
  }

  // ------------------------------------------------------------------ apps

  private appView(app: AppId): HTMLElement {
    switch (app) {
      case "chat":
        return this.chatListView();
      case "contacts":
        return this.contactsView();
      case "notes":
        return this.notesView();
      case "gallery":
        return this.galleryView();
      case "calls":
        return this.callsView();
      case "files":
        return this.filesView();
      case "voicemail":
        return this.voicemailListView();
      case "alarm":
        return this.alarmView();
      case "calendar":
        return this.calendarView();
      case "browser":
        return this.browserView();
      case "location":
        return this.locationView();
      case "email":
        return this.emailListView();
    }
  }

  // -- chat

  private thread(id: string): ChatThread | undefined {
    return this.level.apps.chat?.find((thread) => thread.id === id);
  }

  private chatListView(): HTMLElement {
    const threads = this.level.apps.chat ?? [];
    if (threads.length === 0) return emptyState("Tidak ada percakapan.");
    const archived = threads.filter((thread) => thread.archived);
    const visible = threads.filter((thread) => !thread.archived || this.showArchived);
    return h(
      "div",
      { class: "kos404-chat-list" },
      h(
        "div",
        { class: "kos404-list" },
        ...visible.map((thread) => {
          const last = thread.messages[thread.messages.length - 1];
          return listRow({
            iconName: thread.archived ? "archive" : "user",
            title: thread.name,
            sub: last?.text ?? "",
            meta: thread.archived ? "ARSIP" : (last?.time ?? ""),
            onClick: () => this.push({ kind: "chat-thread", id: thread.id }),
          });
        }),
      ),
      archived.length > 0
        ? h(
            "button",
            {
              class: "kos404-archive-toggle",
              type: "button",
              "aria-expanded": String(this.showArchived),
              onclick: () => {
                this.showArchived = !this.showArchived;
                this.render();
              },
            },
            icon("archive"),
            h("span", {
              text: `${this.showArchived ? "Sembunyikan" : "Tampilkan"} arsip (${archived.length})`,
            }),
          )
        : null,
    );
  }

  private chatThreadView(id: string): HTMLElement {
    const thread = this.thread(id);
    if (!thread) return emptyState("Percakapan tidak ditemukan.");
    const contact = thread.contactId ? this.contact(thread.contactId) : undefined;
    return h(
      "div",
      { class: "kos404-chat" },
      thread.day ? h("p", { class: "kos404-day", text: thread.day }) : null,
      h("div", { class: "kos404-log" }, ...thread.messages.map((message) => bubble(message, thread.group))),
      thread.typing ? h("p", { class: "kos404-typing", text: "sedang mengetik..." }) : null,
      contact
        ? h(
            "div",
            { class: "kos404-actions" },
            h(
              "button",
              {
                class: "kos404-button ghost",
                type: "button",
                onclick: () => this.push({ kind: "contact", id: contact.id }),
              },
              `Lihat kontak ${contact.name}`,
            ),
          )
        : null,
    );
  }

  // -- contacts

  private contact(id: string): Contact | undefined {
    return this.level.apps.contacts?.find((entry) => entry.id === id);
  }

  private contactsView(): HTMLElement {
    const contacts = this.level.apps.contacts ?? [];
    if (contacts.length === 0) return emptyState("Tidak ada kontak.");
    return h(
      "div",
      { class: "kos404-list" },
      ...contacts.map((contact) =>
        listRow({
          iconName: "user",
          title: contact.name,
          sub: contact.number,
          onClick: () => this.push({ kind: "contact", id: contact.id }),
        }),
      ),
    );
  }

  private contactView(id: string): HTMLElement {
    const contact = this.contact(id);
    if (!contact) return emptyState("Kontak tidak ditemukan.");
    return h(
      "div",
      { class: "kos404-detail" },
      h("div", { class: "kos404-avatar", "aria-hidden": "true", text: contact.name.slice(0, 1) }),
      h("h2", { class: "kos404-detail-title", text: contact.name }),
      h("p", { class: "kos404-detail-sub", text: contact.number }),
      contact.note ? h("p", { class: "kos404-note-body", text: contact.note }) : null,
    );
  }

  // -- notes

  private note(id: string): NoteItem | undefined {
    return this.level.apps.notes?.find((entry) => entry.id === id);
  }

  private notesView(): HTMLElement {
    const notes = this.level.apps.notes ?? [];
    if (notes.length === 0) return emptyState("Tidak ada catatan.");
    return h(
      "div",
      { class: "kos404-list" },
      ...notes.map((note) =>
        listRow({
          iconName: "notebook",
          title: note.title,
          sub: note.body.split("\n")[0] ?? "",
          meta: note.date,
          onClick: () => this.push({ kind: "note", id: note.id }),
        }),
      ),
    );
  }

  private noteView(id: string): HTMLElement {
    const note = this.note(id);
    if (!note) return emptyState("Catatan tidak ditemukan.");
    const body = h("p", {
      class: `kos404-note-body${note.mirror ? " kos404-mirrored" : ""}`,
      text: note.body,
    });
    return h(
      "article",
      { class: "kos404-detail" },
      h("h2", { class: "kos404-detail-title", text: note.title }),
      note.date ? h("p", { class: "kos404-detail-sub", text: note.date }) : null,
      body,
      note.mirror
        ? h(
            "div",
            { class: "kos404-actions" },
            h(
              "button",
              {
                class: "kos404-button ghost",
                type: "button",
                onclick: () => body.classList.toggle("kos404-mirrored"),
              },
              "Balik teks",
            ),
          )
        : null,
      note.history
        ? h(
            "div",
            { class: "kos404-note-history" },
            h("p", { class: "kos404-section-text", text: "RIWAYAT VERSI" }),
            ...note.history.map((version, index) =>
              h(
                "details",
                {},
                h("summary", { text: `Versi ${index + 1}` }),
                h("p", { class: "kos404-note-body", text: version }),
              ),
            ),
          )
        : null,
    );
  }

  // -- gallery

  private galleryItem(id: string): GalleryItem | undefined {
    return this.level.apps.gallery?.find((entry) => entry.id === id);
  }

  private galleryView(): HTMLElement {
    const items = this.level.apps.gallery ?? [];
    if (items.length === 0) return emptyState("Galeri kosong.");
    return h(
      "div",
      { class: "kos404-gallery" },
      ...items.map((item) => {
        const locked = Boolean(item.locked) && !this.runtime.flags.has(`unlock:gallery:${item.id}`);
        return h(
          "button",
          {
            class: `kos404-gallery-card${locked ? " locked" : ""}`,
            type: "button",
            onclick: () => this.push({ kind: "photo", id: item.id }),
          },
          locked
            ? h("span", { class: "kos404-gallery-lock" }, icon("lock"))
            : pixelArt(item.art),
          h("span", { class: "kos404-gallery-title", text: locked ? `${item.title} · terkunci` : item.title }),
          h("span", { class: "kos404-gallery-date", text: item.date }),
        );
      }),
    );
  }

  private photoView(id: string): HTMLElement {
    const item = this.galleryItem(id);
    if (!item) return emptyState("Foto tidak ditemukan.");
    if (item.locked && !this.runtime.flags.has(`unlock:gallery:${id}`)) {
      return this.lockedPanel(item.title, item.locked.hint, () =>
        this.openKeypad({
          title: `Album ${item.title}`,
          hint: item.locked?.hint ?? "",
          code: item.locked?.code ?? "",
          onOk: () => {
            this.touch(`unlock:gallery:${id}`);
            this.touch(`view:gallery:${id}`);
          },
        }),
      );
    }
    this.touch(`view:gallery:${id}`);
    const found = (item.hotspots ?? []).filter((hotspot) =>
      this.runtime.flags.has(`hotspot:${hotspot.id}`),
    );
    const frame = h("div", { class: "kos404-photo" }, pixelArt(item.art, "kos404-photo-art"));
    for (const hotspot of item.hotspots ?? []) {
      const inspected = this.runtime.flags.has(`hotspot:${hotspot.id}`);
      const button = h("button", {
        class: `kos404-hotspot${inspected ? " found" : ""}`,
        type: "button",
        "aria-label": hotspot.label,
        title: hotspot.label,
        onclick: () => {
          this.touch(`hotspot:${hotspot.id}`);
          this.render();
        },
      });
      button.style.left = `${hotspot.x}%`;
      button.style.top = `${hotspot.y}%`;
      button.style.width = `${hotspot.w}%`;
      button.style.height = `${hotspot.h}%`;
      frame.append(button);
    }
    return h(
      "div",
      { class: "kos404-detail" },
      frame,
      h("h2", { class: "kos404-detail-title", text: item.title }),
      h("p", { class: "kos404-detail-sub", text: item.date }),
      item.caption ? h("p", { class: "kos404-note-body", text: item.caption }) : null,
      found.length > 0
        ? h(
            "div",
            { class: "kos404-found" },
            ...found.map((hotspot) =>
              h(
                "p",
                { class: "kos404-found-line" },
                h("b", { text: `${hotspot.label}: ` }),
                hotspot.caption ?? "",
              ),
            ),
          )
        : h("p", { class: "kos404-nudge", text: "Ketuk bagian foto yang mencurigakan." }),
    );
  }

  // -- calls

  private callsView(): HTMLElement {
    const calls = this.level.apps.calls ?? [];
    if (calls.length === 0) return emptyState("Tidak ada riwayat panggilan.");
    return h(
      "div",
      { class: "kos404-list" },
      ...calls.map((call) =>
        listRow({
          iconName: call.kind === "missed" ? "phoneOff" : call.kind === "incoming" ? "phone" : "arrowUpRight",
          title: call.name,
          sub: call.number ?? "",
          meta: call.duration ? `${call.time} · ${call.duration}` : call.time,
          danger: call.kind === "missed",
        }),
      ),
    );
  }

  // -- files

  private file(id: string): FileItem | undefined {
    return this.level.apps.files?.find((entry) => entry.id === id);
  }

  private filesView(): HTMLElement {
    const files = this.level.apps.files ?? [];
    if (files.length === 0) return emptyState("Tidak ada file.");
    const restored = (file: FileItem): boolean => this.runtime.flags.has(`restore:file:${file.id}`);
    const active = files.filter((file) => !file.deleted || restored(file));
    const deleted = files.filter((file) => file.deleted && !restored(file));
    const row = (file: FileItem): HTMLElement =>
      listRow({
        iconName: file.kind === "audio" ? "mic" : file.kind === "image" ? "image" : file.kind === "system" ? "file" : "fileText",
        title: file.name,
        sub: file.code ? "Terkunci" : file.fragments ? "File rusak" : file.kind.toUpperCase(),
        meta: file.size,
        onClick: () => this.push({ kind: "file", id: file.id }),
      });
    return h(
      "div",
      { class: "kos404-files" },
      h("div", { class: "kos404-list" }, ...active.map(row)),
      deleted.length > 0
        ? h(
            "div",
            { class: "kos404-deleted" },
            h("p", { class: "kos404-section-text", text: "RECENTLY DELETED" }),
            h(
              "div",
              { class: "kos404-list" },
              ...deleted.map((file) =>
                listRow({
                  iconName: "trash",
                  title: file.name,
                  sub: "Dihapus. Pulihkan untuk membaca.",
                  onClick: () => {
                    this.touch(`restore:file:${file.id}`);
                    this.render();
                  },
                }),
              ),
            ),
          )
        : null,
    );
  }

  private fileView(id: string): HTMLElement {
    const file = this.file(id);
    if (!file) return emptyState("File tidak ditemukan.");

    if (file.deleted && !this.runtime.flags.has(`restore:file:${id}`)) {
      return this.lockedPanel(
        file.name,
        "File ini ada di Recently Deleted. Pulihkan dulu sebelum membacanya.",
        () => {
          this.touch(`restore:file:${id}`);
          this.render();
        },
        "Pulihkan file",
      );
    }

    if (file.code && !this.runtime.flags.has(`unlock:file:${id}`)) {
      return this.lockedPanel(file.name, file.code.hint, () =>
        this.openKeypad({
          title: `Kode ${file.name}`,
          hint: file.code?.hint ?? "",
          code: file.code?.value ?? "",
          onOk: () => {
            this.touch(`unlock:file:${id}`);
          },
        }),
      );
    }

    if (file.fragments && !this.runtime.flags.has(`solved:file:${id}`)) {
      return this.fragmentView(file);
    }

    this.touch(`open:file:${id}`);
    this.touchMany(file.sets ?? []);
    return h(
      "div",
      { class: "kos404-detail" },
      h("h2", { class: "kos404-detail-title", text: file.name }),
      h("p", { class: "kos404-detail-sub", text: file.kind.toUpperCase() }),
      file.body ? h("p", { class: "kos404-note-body", text: file.body }) : null,
      !file.body && file.fragments
        ? h("p", { class: "kos404-note-body", text: file.fragments.join("\n") })
        : null,
    );
  }

  private lockedPanel(title: string, hint: string, onUnlock: () => void, actionLabel = "Masukkan kode"): HTMLElement {
    return h(
      "div",
      { class: "kos404-locked" },
      h("span", { class: "kos404-locked-icon" }, icon("lock")),
      h("h2", { class: "kos404-detail-title", text: title }),
      h("p", { class: "kos404-note-body", text: hint }),
      h("button", { class: "kos404-button", type: "button", onclick: onUnlock }, actionLabel),
    );
  }

  private fragmentView(file: FileItem): HTMLElement {
    if (!this.puzzle || this.puzzle.fileId !== file.id) {
      this.puzzle = { fileId: file.id, picked: [], error: "" };
    }
    const puzzle = this.puzzle;
    const fragments = file.fragments ?? [];
    const remaining = fragments
      .filter((fragment) => !puzzle.picked.includes(fragment))
      .reverse();
    return h(
      "div",
      { class: "kos404-detail" },
      h("h2", { class: "kos404-detail-title", text: "Pulihkan pesan" }),
      h("p", {
        class: "kos404-note-body",
        text: "File ini rusak. Susun potongan pesan sesuai urutan yang masuk akal.",
      }),
      h(
        "ol",
        { class: "kos404-fragment-slots" },
        ...puzzle.picked.map((fragment) => h("li", { text: fragment })),
        ...Array.from({ length: Math.max(0, fragments.length - puzzle.picked.length) }, () =>
          h("li", { class: "empty", text: "..." }),
        ),
      ),
      puzzle.error ? h("p", { class: "kos404-error", text: puzzle.error }) : null,
      h(
        "div",
        { class: "kos404-fragments" },
        ...remaining.map((fragment) =>
          h(
            "button",
            {
              class: "kos404-fragment",
              type: "button",
              onclick: () => {
                puzzle.picked.push(fragment);
                puzzle.error = "";
                this.render();
              },
            },
            fragment,
          ),
        ),
      ),
      h(
        "div",
        { class: "kos404-actions" },
        h(
          "button",
          {
            class: "kos404-button ghost",
            type: "button",
            onclick: () => {
              puzzle.picked = [];
              puzzle.error = "";
              this.render();
            },
          },
          "Ulangi",
        ),
        h(
          "button",
          {
            class: "kos404-button primary",
            type: "button",
            disabled: puzzle.picked.length !== fragments.length,
            onclick: () => {
              if (puzzle.picked.join("\n") === fragments.join("\n")) {
                this.puzzle = null;
                this.touch(`solved:file:${file.id}`);
                this.touchMany(file.sets ?? []);
                this.render();
              } else {
                puzzle.error = "Urutan belum tepat. Coba lagi.";
                this.render();
              }
            },
          },
          "Periksa",
        ),
      ),
    );
  }

  // -- voicemail

  private voicemail(id: string): VoicemailItem | undefined {
    return this.level.apps.voicemail?.find((entry) => entry.id === id);
  }

  private voicemailListView(): HTMLElement {
    const items = this.level.apps.voicemail ?? [];
    if (items.length === 0) return emptyState("Tidak ada voicemail.");
    return h(
      "div",
      { class: "kos404-list" },
      ...items.map((item) =>
        listRow({
          iconName: "headphones",
          title: item.from,
          sub: item.code && !this.runtime.flags.has(`unlock:voicemail:${item.id}`) ? "Terkunci" : item.lines[0] ?? "",
          meta: item.duration,
          onClick: () => this.push({ kind: "voicemail-item", id: item.id }),
        }),
      ),
    );
  }

  private voicemailView(id: string): HTMLElement {
    const item = this.voicemail(id);
    if (!item) return emptyState("Voicemail tidak ditemukan.");
    if (item.code && !this.runtime.flags.has(`unlock:voicemail:${id}`)) {
      return this.lockedPanel(item.from, item.code.hint, () =>
        this.openKeypad({
          title: `Kode voicemail`,
          hint: item.code?.hint ?? "",
          code: item.code?.value ?? "",
          onOk: () => {
            this.touch(`unlock:voicemail:${id}`);
          },
        }),
      );
    }

    const revealed = this.revealed.get(id) ?? 0;
    return h(
      "div",
      { class: "kos404-detail" },
      h("h2", { class: "kos404-detail-title", text: item.from }),
      h("p", { class: "kos404-detail-sub", text: `Durasi ${item.duration}` }),
      h(
        "div",
        { class: "kos404-wave", "aria-hidden": "true" },
        ...WAVE.map((height, index) => {
          const bar = h("i");
          bar.style.height = `${height}px`;
          if (index < Math.round((revealed / Math.max(1, item.lines.length)) * WAVE.length)) {
            bar.className = "on";
          }
          return bar;
        }),
      ),
      h(
        "div",
        { class: "kos404-actions" },
        h(
          "button",
          {
            class: "kos404-button primary",
            type: "button",
            onclick: () => this.playVoicemail(item),
          },
          revealed > 0 ? "Putar ulang" : "Putar",
        ),
        revealed < item.lines.length
          ? h(
              "button",
              {
                class: "kos404-button ghost",
                type: "button",
                onclick: () => {
                  this.clearTimers();
                  this.revealed.set(id, item.lines.length);
                  this.touch(`hear:voicemail:${id}`);
                  this.render();
                },
              },
              "Tampilkan semua",
            )
          : null,
      ),
      h(
        "div",
        { class: "kos404-transcript" },
        ...item.lines.map((line, index) =>
          h("p", {
            class: `kos404-line${index < revealed ? " on" : ""}`,
            text: index < revealed ? line : "· · ·",
          }),
        ),
      ),
    );
  }

  private playVoicemail(item: VoicemailItem): void {
    this.clearTimers();
    this.touch(`hear:voicemail:${item.id}`);
    const start = this.revealed.get(item.id) ?? 0;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      this.revealed.set(item.id, item.lines.length);
      this.render();
      return;
    }
    item.lines.forEach((_line, index) => {
      if (index < start) return;
      const timer = window.setTimeout(() => {
        if (this.paused) return;
        this.revealed.set(item.id, index + 1);
        this.render();
      }, 900 * (index - start + 1));
      this.revealTimers.push(timer);
    });
    this.render();
  }

  // -- alarm and calendar

  private alarmView(): HTMLElement {
    const alarms = this.level.apps.alarm ?? [];
    if (alarms.length === 0) return emptyState("Tidak ada alarm.");
    return h(
      "div",
      { class: "kos404-list" },
      ...alarms.map((alarm) =>
        listRow({
          iconName: "clock",
          title: alarm.time,
          sub: alarm.label,
          meta: alarm.enabled ? "AKTIF" : "MATI",
        }),
      ),
    );
  }

  private calendarView(): HTMLElement {
    const entries = this.level.apps.calendar ?? [];
    if (entries.length === 0) return emptyState("Kalender kosong.");
    return h(
      "div",
      { class: "kos404-list" },
      ...entries.map((entry) =>
        listRow({
          iconName: "calendar",
          title: entry.title,
          sub: entry.body ?? "",
          meta: entry.time ? `${entry.date} ${entry.time}` : entry.date,
        }),
      ),
    );
  }

  // -- browser and location

  private browserView(): HTMLElement {
    const entries = this.level.apps.browser ?? [];
    if (entries.length === 0) return emptyState("Riwayat browser kosong.");
    return h(
      "div",
      { class: "kos404-list" },
      ...entries.map((entry) =>
        listRow({
          iconName: "globe",
          title: entry.title,
          sub: entry.url ?? "",
          meta: entry.time,
          onClick: () => {
            this.touch(`read:browser:${entry.id}`);
            this.touchMany(entry.sets ?? []);
            this.render();
          },
        }),
      ),
    );
  }

  private locationView(): HTMLElement {
    const entries = this.level.apps.location ?? [];
    if (entries.length === 0) return emptyState("Riwayat lokasi kosong.");
    return h(
      "div",
      { class: "kos404-list" },
      ...entries.map((entry) =>
        listRow({
          iconName: "mapPin",
          title: entry.place,
          sub: entry.note ?? "",
          meta: entry.time,
          onClick: () => {
            this.touch(`read:location:${entry.id}`);
            this.touchMany(entry.sets ?? []);
            this.render();
          },
        }),
      ),
    );
  }

  // -- email

  private email(id: string): EmailItem | undefined {
    return this.level.apps.email?.find((entry) => entry.id === id);
  }

  private emailListView(): HTMLElement {
    const emails = this.level.apps.email ?? [];
    if (emails.length === 0) return emptyState("Tidak ada email.");
    return h(
      "div",
      { class: "kos404-list" },
      ...emails.map((email) =>
        listRow({
          iconName: "mail",
          title: email.subject,
          sub: email.from,
          meta: email.date,
          onClick: () => this.push({ kind: "email", id: email.id }),
        }),
      ),
    );
  }

  private emailView(id: string): HTMLElement {
    const email = this.email(id);
    if (!email) return emptyState("Email tidak ditemukan.");
    this.touch(`read:email:${id}`);
    this.touchMany(email.sets ?? []);
    return h(
      "article",
      { class: "kos404-detail" },
      h("h2", { class: "kos404-detail-title", text: email.subject }),
      h("p", { class: "kos404-detail-sub", text: `${email.from} · ${email.date}` }),
      h("p", { class: "kos404-note-body", text: email.body }),
    );
  }

  // -------------------------------------------------------------- case file

  private caseView(): HTMLElement {
    const solved = isSolved(this.level, this.runtime);
    const found = (this.level.evidence ?? []).filter((entry) =>
      this.runtime.flags.has(entry.flag),
    );
    const hints = this.level.hints;
    return h(
      "div",
      { class: "kos404-case" },
      h("h2", { class: "kos404-case-title", text: this.level.title }),
      h("p", { class: "kos404-eyebrow", text: `PEMILIK: ${this.level.owner.name}` }),
      sectionLabel("TUJUAN"),
      h(
        "div",
        { class: "kos404-objectives" },
        ...this.level.objectives.map((objective) => {
          const done = objectiveDone(objective.flag, this.runtime);
          return h(
            "div",
            { class: `kos404-objective${done ? " done" : ""}` },
            h("span", { class: "kos404-check", text: done ? "x" : "" }),
            h("span", { text: objective.text }),
          );
        }),
      ),
      sectionLabel("BUKTI", tag(`${found.length}/${this.level.evidence?.length ?? 0}`, "muted")),
      found.length > 0
        ? h(
            "div",
            { class: "kos404-evidence" },
            ...found.map((entry) =>
              h(
                "p",
                { class: "kos404-evidence-line" },
                h("b", { text: "> " }),
                entry.label,
              ),
            ),
          )
        : emptyState("Belum ada bukti terkumpul."),
      sectionLabel("PETUNJUK"),
      h(
        "div",
        { class: "kos404-hints" },
        ...hints.slice(0, this.hintsShown).map((hint) =>
          h("p", { class: "kos404-hint", text: hint }),
        ),
        this.hintsShown < hints.length
          ? h(
              "button",
              {
                class: "kos404-button ghost",
                type: "button",
                onclick: () => {
                  this.hintsShown += 1;
                  this.render();
                },
              },
              `Buka petunjuk (${this.hintsShown}/${hints.length})`,
            )
          : null,
      ),
      solved
        ? h(
            "div",
            { class: "kos404-case-done" },
            h("p", { class: "kos404-case-done-title", text: "KASUS SELESAI" }),
            h("p", {
              class: "kos404-note-body",
              text: "Semua bukti utama sudah terkumpul. Tutup kasus untuk melihat hasilnya.",
            }),
            h(
              "button",
              {
                class: "kos404-button primary",
                type: "button",
                onclick: () => this.closeCase(),
              },
              "Tutup Kasus",
            ),
          )
        : null,
    );
  }

  private closeCase(): void {
    this.progress = {
      unlocked: Math.max(this.progress.unlocked, this.level.number + 1),
      done: new Set([...this.progress.done, this.level.id]),
    };
    this.opts.onComplete(this.level);
    this.push({ kind: "ending" });
  }

  // ---------------------------------------------------------------- levels

  private levelsView(): HTMLElement {
    const chapters = new Map<number, LevelDef[]>();
    for (const level of this.opts.levels) {
      const list = chapters.get(level.chapter) ?? [];
      list.push(level);
      chapters.set(level.chapter, list);
    }
    const done = this.opts.levels.filter((level) => this.progress.done.has(level.id)).length;

    const row = (level: LevelDef): HTMLElement => {
      const locked = level.number > this.progress.unlocked;
      const finished = this.progress.done.has(level.id);
      const current = level.id === this.level.id;
      const meta = locked ? "TERKUNCI" : finished ? "SELESAI" : current ? "SEKARANG" : "TERBUKA";
      return listRow({
        title: `${String(level.number).padStart(2, "0")} · ${level.title}`,
        sub: level.hook,
        meta,
        onClick: locked ? undefined : () => this.opts.onSelectLevel(level),
      });
    };

    return h(
      "div",
      { class: "kos404-levels" },
      h("p", { class: "kos404-levels-summary", text: `${done}/${this.opts.levels.length} kasus selesai` }),
      ...[...chapters.entries()].map(([chapter, levels]) => {
        const chapterDone = levels.filter((level) => this.progress.done.has(level.id)).length;
        return h(
          "details",
          { class: "kos404-chapter", open: chapter === this.level.chapter },
          h(
            "summary",
            { class: "kos404-chapter-head" },
            h("span", {
              class: "kos404-chapter-title",
              text: `BABAK ${chapter} · ${CHAPTER_NAMES[chapter] ?? ""}`.trim(),
            }),
            h("span", { class: "kos404-chapter-count", text: `${chapterDone}/${levels.length}` }),
          ),
          h("div", { class: "kos404-list" }, ...levels.map(row)),
        );
      }),
    );
  }

  // ---------------------------------------------------------------- ending

  private endingView(): HTMLElement {
    const ending = this.endingFor();
    const next = this.opts.levels.find((level) => level.number === this.level.number + 1);
    const canContinue = next ? next.number <= this.progress.unlocked : false;
    const epilogue = this.chapterEpilogue();
    return h(
      "div",
      { class: "kos404-ending" },
      h("p", { class: "kos404-eyebrow", text: "KASUS DITUTUP" }),
      h("h2", { text: ending.title }),
      h("p", { class: "kos404-ending-body", text: ending.body }),
      epilogue
        ? h(
            "div",
            { class: "kos404-chapter-done" },
            h("p", {
              class: "kos404-chapter-done-title",
              text: `BABAK ${this.level.chapter} SELESAI`,
            }),
            h("p", { class: "kos404-chapter-done-body", text: epilogue }),
          )
        : null,
      h(
        "div",
        { class: "kos404-actions center" },
        canContinue && next
          ? h(
              "button",
              {
                class: "kos404-button primary",
                type: "button",
                onclick: () => this.opts.onSelectLevel(next),
              },
              "Kasus Berikutnya",
            )
          : null,
        h(
          "button",
          {
            class: "kos404-button ghost",
            type: "button",
            onclick: () => this.push({ kind: "levels" }),
          },
          "Daftar Level",
        ),
      ),
    );
  }

  /** Chapter epilogue once every level of that chapter is marked done. */
  private chapterEpilogue(): string | null {
    if (!this.level.chapterEnding) return null;
    const chapterLevels = this.opts.levels.filter((level) => level.chapter === this.level.chapter);
    const complete = chapterLevels.every((level) => this.progress.done.has(level.id));
    return complete ? this.level.chapterEnding : null;
  }

  private chapterProgressLabel(): string {
    const chapterLevels = this.opts.levels.filter((level) => level.chapter === this.level.chapter);
    const done = chapterLevels.filter((level) => this.progress.done.has(level.id)).length;
    return `${done}/${chapterLevels.length}`;
  }

  /** First ending override whose flag is set, else the level's main ending. */
  private endingFor(): EndingDef {
    for (const entry of this.level.endings ?? []) {
      if (this.runtime.flags.has(entry.whenFlag)) return entry.ending;
    }
    return this.level.ending;
  }

  // ----------------------------------------------------------------- keypad

  private openKeypad(options: { title: string; hint: string; code: string; onOk: () => void }): void {
    this.keypad = { ...options, value: "", error: "" };
    this.render();
  }

  private keypadLayer(): HTMLElement {
    const keypad = this.keypad;
    if (!keypad) return h("div");
    const press = (digit: string): void => {
      const input = this.el.querySelector<HTMLInputElement>(".kos404-keypad-input");
      if (!input) return;
      input.value = `${input.value}${digit}`.slice(0, 6);
      keypad.value = input.value;
    };
    return h(
      "div",
      { class: "kos404-modal-layer" },
      h(
        "div",
        {
          class: "kos404-modal",
          role: "dialog",
          "aria-modal": "true",
          "aria-labelledby": "kos404-keypad-title",
        },
        h(
          "div",
          { class: "kos404-modal-titlebar" },
          h("span", { id: "kos404-keypad-title", text: keypad.title }),
          h(
            "button",
            {
              class: "kos404-modal-close",
              type: "button",
              "aria-label": "Tutup",
              onclick: () => {
                this.keypad = null;
                this.render();
              },
            },
            icon("x"),
          ),
        ),
        h(
          "div",
          { class: "kos404-modal-body" },
          h("p", { class: "kos404-note-body", text: keypad.hint }),
          h("input", {
            class: "kos404-keypad-input",
            type: "text",
            inputmode: "numeric",
            autocomplete: "off",
            maxlength: 6,
            "aria-label": "Kode",
            value: keypad.value,
            oninput: (event: Event) => {
              const input = event.target as HTMLInputElement;
              keypad.value = input.value.replace(/\D/g, "").slice(0, 6);
              input.value = keypad.value;
            },
          }),
          keypad.error ? h("p", { class: "kos404-error", text: keypad.error }) : null,
          h(
            "div",
            { class: "kos404-keypad-grid" },
            ...["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) =>
              h(
                "button",
                { class: "kos404-key", type: "button", onclick: () => press(digit) },
                digit,
              ),
            ),
            h(
              "button",
              {
                class: "kos404-key ghost",
                type: "button",
                onclick: () => {
                  const input = this.el.querySelector<HTMLInputElement>(".kos404-keypad-input");
                  if (!input) return;
                  input.value = input.value.slice(0, -1);
                  keypad.value = input.value;
                },
              },
              "Hapus",
            ),
            h(
              "button",
              { class: "kos404-key", type: "button", onclick: () => press("0") },
              "0",
            ),
            h(
              "button",
              { class: "kos404-key primary", type: "button", onclick: () => this.submitKeypad() },
              "Buka",
            ),
          ),
        ),
      ),
    );
  }

  private submitKeypad(): void {
    const keypad = this.keypad;
    if (!keypad) return;
    if (keypad.value === keypad.code) {
      this.keypad = null;
      keypad.onOk();
      this.render();
    } else {
      keypad.error = "Kode salah.";
      keypad.value = "";
      this.render();
    }
  }
}
