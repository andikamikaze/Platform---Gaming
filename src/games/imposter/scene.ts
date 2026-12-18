/*
 * Phaser view for Imposter. Rules and campaign state live in logic.ts /
 * session.ts; this scene draws the secret bar, seats, clue feed and the
 * phase stage in the shared OS 9x pixel kit, and turns pointer, keyboard and
 * touch-pad input into actions.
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
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  CAMPAIGN_LEVELS,
  type ClueKind,
  clueOptions,
  discussionLines,
  latestClue,
} from "./logic";
import { type CheatId, ImposterSession, type MatchResult, type Phase } from "./session";

const C = cartridge("imposter");

/* Desktop, chrome and paper. Imposter has no cartridge entry yet, so the
 * neutral navy family carries the accent while the rest stays in the VGA set. */
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const NAVY = VGA.navy;
const NAVY_LIGHT = VGA.blue;
const NAVY_DEEP = MIX.deepNavy;
const GOOD = VGA.green;
const BAD = VGA.red;
const BAD_DEEP = VGA.maroon;
const GOLD = VGA.yellow;
const ACCENT = C.accent;
const PAD_RESERVE = 88;
const SEAT_H = 24;
const SEAT_GAP = 4;
const TITLE_H = 16;

const TEXT = {
  black: hex(INK),
  white: hex(VGA.white),
  muted: hex(MIX.inkMuted),
  navy: hex(NAVY),
  green: hex(GOOD),
  red: hex(BAD_DEEP),
  gold: hex(GOLD),
  silver: hex(MIX.silverLight),
} as const;

/* Stamped role icons: an eye for crew, a question mark for the imposter. */
const ICON_EYE = [
  "............",
  "............",
  "....####....",
  "..##....##..",
  ".##..##..##.",
  "##...##...##",
  ".##..##..##.",
  "..##....##..",
  "....####....",
  "............",
  "............",
  "............",
] as const;

const ICON_QUESTION = [
  "....####....",
  "...######...",
  "..###..###..",
  "..##....##..",
  "........##..",
  ".......##...",
  "......##....",
  "......##....",
  "............",
  "......##....",
  "......##....",
] as const;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Layout {
  secret: Rect;
  seats: Rect;
  feed: Rect | null;
  stage: Rect;
}

interface StageButton {
  label: string;
  sub?: string;
  enabled?: boolean;
  primary?: boolean;
  active?: boolean;
  onClick: () => void;
}

interface StageView {
  title: string;
  lines: string[];
  buttons: StageButton[];
  /** 0..1 discussion timer, omitted when the level has no discussion. */
  timer?: number;
}

interface Option {
  run: () => void;
  enabled: boolean;
}

export interface ImposterSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class ImposterScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ImposterSceneHooks;
  readonly session: ImposterSession;

  private root: Phaser.GameObjects.Container | null = null;
  private wall: Phaser.GameObjects.TileSprite | null = null;
  private options: Option[] = [];
  private cursor = 0;
  private lastPhase: Phase | null = null;
  private animateStage = false;
  private padReserve = PAD_RESERVE;

  constructor(shell: GameShell, hooks: ImposterSceneHooks) {
    super("imposter");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ImposterSession({
      onHud: () => this.updateHud(),
      onChange: () => this.rebuild(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK_DEEP);
    this.wall = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "imposter-desk", DESK, DESK_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(0);
    this.root = this.add.container(0, 0);

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    this.padReserve = padVisible ? PAD_RESERVE : 16;

    this.bindInput();
    this.scale.on("resize", this.rebuild, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.rebuild, this);
      this.input.keyboard?.removeAllListeners();
      this.wall = null;
    });
    this.rebuild();
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.tick(delta) && this.session.phase === "discussion") this.rebuild();
  }

  /* ------------------------------ public controls ---------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    for (const name of ["result", "clue", "guess"]) this.shell.hideDialog(name);
    this.session.retryLevel();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.session.onlineMode) return;
    for (const name of ["result", "clue", "guess", "help", "cheats"]) this.shell.hideDialog(name);
    this.session.newGame();
  }

  /** Loads an arbitrary level for practice; progress is never recorded. */
  loadLevel(index: number): void {
    for (const name of ["result", "clue", "guess"]) this.shell.hideDialog(name);
    this.session.cheatJump(Math.max(1, Math.floor(index)));
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: session.levelNum,
        disabled: true,
        hint: "Level navigation is off in an online room.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelNum,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelNum + 1),
      prev: () => this.loadLevel(session.levelNum - 1),
    };
  }

  applyCheat(id: CheatId): void {
    this.session.applyCheat(id);
  }

  get revealWordEnabled(): boolean {
    return this.session.revealWord;
  }

  get revealImpostersEnabled(): boolean {
    return this.session.revealImposters;
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (event.code === "KeyH") {
        event.preventDefault();
        this.toggleHelp();
      } else if (event.code === "KeyC") {
        event.preventDefault();
        this.toggleCheats();
      }
      return;
    }

    switch (event.code) {
      case "ArrowUp":
      case "ArrowLeft":
        event.preventDefault();
        this.moveCursor(-1);
        return;
      case "ArrowDown":
      case "ArrowRight":
        event.preventDefault();
        this.moveCursor(1);
        return;
      case "Enter":
      case "Space":
        event.preventDefault();
        this.activateOption();
        return;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        return;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        return;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        return;
      default:
        return;
    }
  }

  private pollPad(): void {
    const seat = this.shell.getActiveSeat();
    const back = this.shell.consumePress(seat, "up") || this.shell.consumePress(seat, "left");
    const forward = this.shell.consumePress(seat, "down") || this.shell.consumePress(seat, "right");
    const act = this.shell.consumePress(seat, "act");
    const advance = this.shell.consumePress(seat, "advance");
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (back) this.moveCursor(-1);
    if (forward) this.moveCursor(1);
    if (act) this.activateOption();
    if (advance) this.primaryAction();
  }

  private moveCursor(delta: number): void {
    if (!this.options.length) return;
    this.cursor = (this.cursor + delta + this.options.length) % this.options.length;
    this.rebuild();
  }

  private activateOption(): void {
    const option = this.options[this.cursor];
    if (option?.enabled) option.run();
  }

  private primaryAction(): void {
    switch (this.session.phase) {
      case "reveal":
        this.session.startClues();
        return;
      case "clue":
        if (this.session.humanCanClue()) this.openClueDialog();
        else this.session.advanceClueRound();
        return;
      case "discussion":
        this.session.openVote();
        return;
      case "vote":
        this.session.confirmVote();
        return;
      case "runoff":
        this.session.confirmRunoff();
        return;
      case "guess":
        this.openGuessDialog();
        return;
      case "result":
        this.openResultDialog();
        return;
      default:
        return;
    }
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

  /* -------------------------------- dialogs -------------------------------- */

  private openClueDialog(prefill = "", kind?: ClueKind): void {
    if (this.session.phase !== "clue") return;
    const input = h("input", {
      type: "text",
      maxlength: "42",
      value: prefill,
      placeholder: "your clue (max 3 words)",
      "aria-label": "Your clue",
    });
    let selectedKind = kind;
    input.addEventListener("input", () => {
      selectedKind = undefined;
    });
    const submit = (): void => {
      if (!this.session.giveClue(input.value, selectedKind)) {
        this.openClueDialog(input.value, selectedKind);
        return;
      }
      this.shell.hideDialog("clue");
    };
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      submit();
    });
    const suggestions = clueOptions(this.session.game);
    this.shell.showDialog("clue", {
      title: `Clue round ${this.session.game.clueRound}/${this.session.level.clueRounds}`,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text:
            this.session.clueMessage ||
            "One to three words. Crew clues should prove you know the word without saying it.",
        }),
        input,
        suggestions.length
          ? h(
              "div",
              { class: "shell-cheats" },
              ...suggestions.map((option) =>
                h(
                  "button",
                  {
                    class: "shell-button",
                    type: "button",
                    onclick: () => {
                      input.value = option.text;
                      input.focus();
                    },
                  },
                  option.text,
                ),
              ),
            )
          : null,
      ),
      actions: [
        { label: "Give clue", variant: "primary", close: false, onClick: submit },
        { label: "Cancel" },
      ],
    });
    input.focus();
  }

  private openGuessDialog(): void {
    if (this.session.phase !== "guess") return;
    const input = h("input", {
      type: "text",
      maxlength: "42",
      placeholder: "your guess",
      "aria-label": "Your guess",
    });
    const submit = (): void => {
      if (!this.session.submitGuess(input.value)) return;
      this.shell.hideDialog("guess");
    };
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      submit();
    });
    this.shell.showDialog("guess", {
      title: "Last guess",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `Category: ${this.session.game.category}. One guess at the secret word.`,
        }),
        input,
      ),
      actions: [
        { label: "Guess", variant: "primary", close: false, onClick: submit },
        { label: "Cancel" },
      ],
    });
    input.focus();
  }

  private showResult(result: MatchResult): void {
    const game = this.session.game;
    const imposters = game.players
      .filter((player) => player.imposter)
      .map((player) => player.name)
      .join(", ");
    const milestone = result.won && result.level === CAMPAIGN_LEVELS;
    const suffix = result.cheated ? " Cheats used: this win does not unlock progress." : "";
    this.shell.showDialog("result", {
      title: result.won ? "Victory" : "Defeat",
      body:
        `${this.reasonText(game.winReason)} Word "${game.word}" (${game.category}). ` +
        `Imposters: ${imposters}.${suffix} Best: ${this.session.bestLabel}.`,
      actions: result.won
        ? [
            {
              label: milestone ? "Start endless" : "Next level",
              variant: "primary",
              onClick: () => this.session.nextLevel(),
            },
            { label: "Replay", onClick: () => this.session.retryLevel() },
          ]
        : [{ label: "Retry level", variant: "primary", onClick: () => this.session.retryLevel() }],
    });
  }

  private openResultDialog(): void {
    const result = this.session.currentResult();
    if (result) this.showResult(result);
  }

  private reasonText(reason: string): string {
    switch (reason) {
      case "innocent":
        return "The table voted out an innocent. Imposters win.";
      case "lastGuess":
        return "The imposter guessed the secret word. Imposters win.";
      case "caught":
        return "The imposters were caught and could not guess the word. Crew wins.";
      case "doubleTie":
        return "The vote tied twice. Imposters win.";
      case "cheat":
        return "Cheat applied.";
      default:
        return this.session.game.outcome === "crew" ? "Crew wins." : "Imposters win.";
    }
  }

  /* --------------------------------- layout -------------------------------- */

  private computeLayout(): Layout {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.round(Math.max(6, Math.min(12, width * 0.015)));
    const gap = 8;
    const compact = height < 460;
    const secretH = compact ? 32 : 46;
    const players = this.session.game.players.length;
    const seatsCols = Math.max(3, Math.floor((width - margin * 2 + SEAT_GAP) / 118));
    const seatRows = Math.ceil(players / seatsCols);
    const seatsH = seatRows * SEAT_H + (seatRows - 1) * SEAT_GAP;
    const top = margin + secretH + gap + seatsH + gap;
    const bottom = height - this.padReserve - margin;
    const available = Math.max(0, bottom - top);
    const dense =
      this.session.phase === "vote" ||
      this.session.phase === "runoff" ||
      this.session.phase === "guess";
    const stageMin = compact ? 108 : 150;
    const preferred = height * (dense ? 0.52 : 0.4);
    const stageH = Math.max(stageMin, Math.min(Math.max(stageMin, available), Math.max(stageMin, preferred)));
    const stageY = Math.round(bottom - stageH);
    const feedH = Math.round(stageY - gap - top);

    let stage: Rect = { x: margin, y: stageY, w: width - margin * 2, h: Math.round(stageH) };
    let feed: Rect | null =
      feedH >= 46 ? { x: margin, y: top, w: width - margin * 2, h: feedH } : null;
    if (!feed) stage = { x: margin, y: top, w: width - margin * 2, h: Math.max(0, Math.round(available)) };

    return {
      secret: { x: margin, y: margin, w: width - margin * 2, h: secretH },
      seats: { x: margin, y: margin + secretH + gap, w: width - margin * 2, h: seatsH },
      feed,
      stage,
    };
  }

  private rebuild(): void {
    const root = this.root;
    if (!root) return;
    this.tweens.killAll();
    root.removeAll(true);
    this.options = [];
    if (this.session.phase !== this.lastPhase) {
      this.lastPhase = this.session.phase;
      this.cursor = 0;
      this.animateStage = true;
    }
    this.wall?.setDisplaySize(this.scale.width, this.scale.height);
    const layout = this.computeLayout();
    this.drawSecretBar(layout.secret);
    this.drawSeats(layout.seats);
    if (layout.feed) this.drawFeed(layout.feed);
    this.drawStage(layout.stage);
    this.updateHud();
  }

  /* -------------------------------- drawing -------------------------------- */

  private bevelPanel(
    rect: Rect,
    options: {
      fill?: number;
      raised?: boolean;
      thickness?: number;
      light?: number;
      dark?: number;
      shadow?: boolean;
    } = {},
  ): Phaser.GameObjects.Graphics {
    const graphics = this.add.graphics();
    if (options.shadow) hardShadow(graphics, rect.x, rect.y, rect.w, rect.h, 2);
    bevelRect(graphics, rect.x, rect.y, rect.w, rect.h, {
      fill: options.fill ?? CHROME,
      light: options.light ?? CHROME_LIGHT,
      dark: options.dark ?? CHROME_DARK,
      thickness: options.thickness ?? 2,
      raised: options.raised ?? true,
    });
    this.root?.add(graphics);
    return graphics;
  }

  private text(
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: string,
    originX = 0,
    originY = 0,
    options: { family?: "ui" | "display"; layer?: Phaser.GameObjects.Container | null } = {},
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(Math.round(x), Math.round(y), value, pixelTextStyle(size, color, { family: options.family }))
      .setOrigin(originX, originY);
    (options.layer ?? this.root)?.add(node);
    return node;
  }

  /** OS window: raised silver frame, navy title bar. Returns the content area. */
  private windowFrame(
    rect: Rect,
    title: string,
    options: { shadow?: boolean; layer?: Phaser.GameObjects.Container | null } = {},
  ): Rect {
    const layer = options.layer ?? this.root;
    const graphics = this.add.graphics();
    if (options.shadow) hardShadow(graphics, rect.x, rect.y, rect.w, rect.h, 2);
    bevelRect(graphics, rect.x, rect.y, rect.w, rect.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(graphics, rect.x + 2, rect.y + 2, rect.w - 4, TITLE_H, NAVY);
    pixelRect(graphics, rect.x + 2, rect.y + 2 + TITLE_H, rect.w - 4, 1, NAVY_DEEP);
    layer?.add(graphics);
    this.text(rect.x + 6, rect.y + 2 + TITLE_H / 2, title.toUpperCase(), 12, TEXT.white, 0, 0.5, {
      layer,
    });
    return { x: rect.x + 4, y: rect.y + TITLE_H + 6, w: rect.w - 8, h: rect.h - TITLE_H - 10 };
  }

  private drawSecretBar(rect: Rect): void {
    const compact = rect.h < 40;
    const game = this.session.game;
    const human = this.session.human;
    const graphics = this.bevelPanel(rect);

    const inset = 4;
    const wellH = compact ? rect.h - inset * 2 : 22;
    const roleW = Math.max(96, Math.min(156, Math.round(rect.w * 0.34)));
    const roleX = rect.x + inset;
    const roleY = rect.y + inset;
    wellRect(graphics, roleX, roleY, roleW, wellH, PAPER, {
      thickness: 2,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
    });
    pixelRect(graphics, roleX + 2, roleY + 2, 4, wellH - 4, human.imposter ? BAD : GOOD);
    this.text(
      roleX + 12,
      roleY + wellH / 2,
      human.imposter ? "IMPOSTER" : "CREW",
      compact ? 16 : 24,
      TEXT.black,
      0,
      0.5,
      { family: "display" },
    );

    const wordX = roleX + roleW + 4;
    const wordW = rect.x + rect.w - inset - wordX;
    wellRect(graphics, wordX, roleY, wordW, wellH, PAPER, {
      thickness: 2,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
    });
    const showWord = !human.imposter || this.session.revealWord || game.outcome !== null;
    const word = showWord ? game.word : "???";
    const labelW = 4 * 7;
    this.text(wordX + 6, roleY + wellH / 2, "WORD", 12, TEXT.muted, 0, 0.5);
    const size: PixelTextSize = compact || word.length > 12 ? 16 : 24;
    const advance = Math.max(6, size * 0.46);
    const maxChars = Math.max(3, Math.floor((wordW - 12 - labelW - 4) / advance));
    this.text(
      wordX + 6 + labelW + 4,
      roleY + wellH / 2,
      fitText(word, maxChars),
      size,
      showWord ? TEXT.black : TEXT.muted,
      0,
      0.5,
      { family: "display" },
    );

    if (!compact) {
      const line = `CAT ${game.category}  \u00b7  ROUND ${game.round}  \u00b7  CLUE ${game.clueRound}/${game.level.clueRounds}`;
      this.text(
        rect.x + 6,
        rect.y + rect.h - 16,
        fitText(line, Math.floor((rect.w - 12) / 7)),
        12,
        TEXT.black,
      );
    }
  }

  private drawSeats(rect: Rect): void {
    const players = this.session.game.players;
    const cols = Math.max(3, Math.floor((rect.w + SEAT_GAP) / 118));
    const chipW = Math.max(60, Math.floor((rect.w - SEAT_GAP * (cols - 1)) / cols));
    const chipH = SEAT_H;
    const reveal = Boolean(this.session.game.outcome) || this.session.revealImposters;

    players.forEach((player, index) => {
      const row = Math.floor(index / cols);
      const col = index % cols;
      const x = Math.round(rect.x + col * (chipW + SEAT_GAP));
      const y = Math.round(rect.y + row * (chipH + SEAT_GAP));
      const out = !player.alive;
      const imposter = reveal && player.imposter;

      const graphics = this.add.graphics();
      if (out) {
        ditherFill(graphics, x, y, chipW, chipH, CHROME, MIX.silverLight, DITHER.check25, 2);
        bevelRect(graphics, x, y, chipW, chipH, {
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      } else {
        bevelRect(graphics, x, y, chipW, chipH, {
          fill: CHROME,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      }
      this.root?.add(graphics);

      const selected =
        this.session.selectedVote === player.id || this.session.runoffSelection === player.id;
      if (selected) {
        pixelRect(graphics, x + 2, y + 2, chipW - 4, 2, NAVY);
        pixelRect(graphics, x + 2, y + chipH - 4, chipW - 4, 2, NAVY);
        pixelRect(graphics, x + 2, y + 2, 2, chipH - 4, NAVY);
        pixelRect(graphics, x + chipW - 4, y + 2, 2, chipH - 4, NAVY);
      }

      const square = 10;
      const sx = x + 6;
      const sy = y + Math.floor((chipH - square) / 2);
      pixelRect(graphics, sx, sy, square, square, INK);
      pixelRect(
        graphics,
        sx + 1,
        sy + 1,
        square - 2,
        square - 2,
        imposter ? BAD : out ? VGA.gray : player.human ? ACCENT : GOOD,
      );
      if (imposter) {
        pixelRect(graphics, sx + 4, sy + 2, 2, 4, PAPER);
        pixelRect(graphics, sx + 4, sy + 7, 2, 2, PAPER);
      }

      let tag = "";
      let tagFill: number = NAVY;
      if (imposter) {
        tag = "IMP";
        tagFill = BAD_DEEP;
      } else if (out) {
        tag = "OUT";
        tagFill = MIX.inkMuted;
      } else if (player.human) {
        tag = "YOU";
        tagFill = NAVY;
      }
      const tagW = tag ? tag.length * 7 + 6 : 0;
      const tagX = x + chipW - tagW - 4;
      const showTag = Boolean(tag) && chipW >= 88;
      if (showTag) {
        pixelRect(graphics, tagX, y + 5, tagW, chipH - 10, tagFill);
        this.text(tagX + tagW / 2, y + chipH / 2, tag, 12, TEXT.white, 0.5, 0.5);
      }

      const nameX = sx + square + 5;
      const nameW = (showTag ? tagX : x + chipW) - nameX - 4;
      this.text(
        nameX,
        y + chipH / 2,
        fitText(player.name, Math.max(1, Math.floor(nameW / 7))),
        12,
        out ? TEXT.muted : TEXT.black,
        0,
        0.5,
      );
    });
  }

  private drawFeed(rect: Rect): void {
    const content = this.windowFrame(rect, "Clues");
    const game = this.session.game;
    const graphics = this.add.graphics();
    this.root?.add(graphics);
    wellRect(graphics, content.x, content.y, content.w, content.h, PAPER, {
      thickness: 2,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
    });

    const pad = content.h >= 40 ? 6 : 4;
    const lineH = 15;
    const maxLines = Math.max(1, Math.floor((content.h - pad * 2) / lineH));
    const clues = game.clues.slice(-maxLines);
    if (!clues.length) {
      ditherFill(
        graphics,
        content.x + 2,
        content.y + 2,
        content.w - 4,
        content.h - 4,
        PAPER,
        MIX.silverLight,
        DITHER.check25,
        2,
      );
      this.text(
        content.x + content.w / 2,
        content.y + content.h / 2,
        "No clues yet.",
        12,
        TEXT.muted,
        0.5,
        0.5,
      );
      return;
    }

    const roundTagW = 24;
    const maxChars = Math.max(4, Math.floor((content.w - pad * 2 - 10 - roundTagW) / 7));
    clues.forEach((clue, index) => {
      const name = game.players[clue.playerId]?.name ?? "?";
      const y = content.y + pad + index * lineH;
      const mine = clue.playerId === 0;
      pixelRect(graphics, content.x + pad, y + 5, 4, 4, mine ? ACCENT : VGA.gray);
      this.text(
        content.x + pad + 8,
        y,
        fitText(`${name}: ${clue.text}`, maxChars),
        12,
        mine ? TEXT.navy : TEXT.black,
      );
      this.text(content.x + content.w - pad, y, `R${clue.round}`, 12, TEXT.muted, 1, 0);
    });
  }

  private drawStage(rect: Rect): void {
    const view = this.stageView();
    const layer = this.add.container(0, 0);
    this.root?.add(layer);
    const content = this.windowFrame(rect, view.title, { shadow: true, layer });

    const cols = Math.max(2, Math.floor((rect.w - 20) / 104));
    const gap = rect.h < 170 ? 4 : 6;
    const rows = Math.ceil(view.buttons.length / cols);
    const maxButtonsH = Math.max(56, rect.h - 42);
    const buttonH = Math.max(
      22,
      Math.min(34, Math.floor((maxButtonsH - (rows - 1) * gap) / Math.max(1, rows))),
    );
    const buttonsH = rows > 0 ? rows * buttonH + (rows - 1) * gap : 0;
    const buttonsTop = rect.y + rect.h - 6 - buttonsH;

    const wellH = Math.max(24, buttonsTop - 8 - content.y);
    const well = this.add.graphics();
    layer.add(well);
    wellRect(well, content.x, content.y, content.w, wellH, PAPER, {
      thickness: 2,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
    });

    const pad = 6;
    let lineY = content.y + pad;

    if (this.session.phase === "reveal" && wellH >= 60) {
      const human = this.session.human;
      const big = wellH >= 88;
      const stamp = big ? 36 : 24;
      const scale = big ? 3 : 2;
      const roleSize: PixelTextSize = big ? 32 : 24;
      const plateX = content.x + pad;
      ditherFill(well, plateX, lineY, stamp, stamp, PAPER, MIX.silverLight, DITHER.check25, 2);
      bevelRect(well, plateX, lineY, stamp, stamp, {
        raised: false,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
      stampSprite(
        well,
        human.imposter ? ICON_QUESTION : ICON_EYE,
        { "#": human.imposter ? BAD_DEEP : GOOD },
        plateX + stamp / 2,
        lineY + stamp / 2,
        scale,
      );
      this.text(
        content.x + pad + stamp + 8,
        lineY + stamp / 2,
        human.imposter ? "IMPOSTER" : "CREW",
        roleSize,
        human.imposter ? TEXT.red : TEXT.green,
        0,
        0.5,
        { family: "display", layer },
      );
      lineY += stamp + 6;
    }

    const timerSpace = view.timer !== undefined ? 14 : 0;
    const lineLimit = content.y + wellH - pad - timerSpace;
    const maxLines = Math.max(1, Math.floor((lineLimit - lineY) / 14));
    for (const line of view.lines.slice(0, maxLines)) {
      const node = this.text(content.x + pad, lineY, line, 12, TEXT.black, 0, 0, { layer });
      node.setWordWrapWidth(Math.max(60, content.w - pad * 2));
      lineY += Math.min(30, node.height + 2);
      if (lineY > lineLimit) break;
    }

    if (view.timer !== undefined) {
      const fraction = Math.max(0, Math.min(1, view.timer));
      const barH = 8;
      const barX = content.x + pad;
      const barW = content.w - pad * 2;
      const barY = content.y + wellH - pad - barH;
      if (barW > 8) {
        pixelRect(well, barX - 1, barY - 1, barW + 2, barH + 2, INK);
        pixelRect(well, barX, barY, barW, barH, MIX.silverLight);
        const segments = 10;
        const segW = Math.floor((barW - 4) / segments);
        const filled = Math.round(segments * fraction);
        const color = fraction <= 0.2 ? BAD : fraction <= 0.4 ? GOLD : NAVY;
        for (let i = 0; i < segments; i += 1) {
          pixelRect(
            well,
            barX + 2 + i * segW,
            barY + 2,
            Math.max(1, segW - 2),
            barH - 4,
            i < filled ? color : MIX.silverLight,
          );
        }
      }
    }

    view.buttons.forEach((button, index) => {
      const row = Math.floor(index / cols);
      const col = index % cols;
      const count = Math.min(cols, view.buttons.length - row * cols);
      const w = Math.floor((rect.w - 20 - (count - 1) * gap) / count);
      const x = Math.round(rect.x + 10 + col * (w + gap));
      const y = Math.round(buttonsTop + row * (buttonH + gap));
      this.drawButton(button, x, y, w, buttonH, layer);
    });

    if (this.animateStage) {
      this.animateStage = false;
      layer.setAlpha(0);
      this.tweens.add({
        targets: layer,
        alpha: 1,
        duration: 160,
        ease: (t: number) => Math.floor(t * 3) / 3,
      });
    }
  }

  private drawButton(
    button: StageButton,
    x: number,
    y: number,
    w: number,
    h: number,
    layer: Phaser.GameObjects.Container,
  ): void {
    const enabled = button.enabled !== false;
    const index = this.options.length;
    const focused = index === this.cursor && enabled;
    const primary = Boolean(button.primary);
    const active = Boolean(button.active);
    const graphics = this.add.graphics();
    layer.add(graphics);

    const fill = !enabled ? MIX.silverLight : active || primary ? NAVY : CHROME;
    const light = active || primary ? NAVY_LIGHT : CHROME_LIGHT;
    const dark = active || primary ? NAVY_DEEP : CHROME_DARK;
    bevelRect(graphics, x, y, w, h, { fill, light, dark, thickness: 2, raised: !active });

    if (focused) {
      const dot = active || primary ? PAPER : INK;
      for (let dx = 4; dx < w - 4; dx += 3) {
        pixelRect(graphics, x + dx, y + 4, 1, 1, dot);
        pixelRect(graphics, x + dx, y + h - 5, 1, 1, dot);
      }
      for (let dy = 4; dy < h - 4; dy += 3) {
        pixelRect(graphics, x + 4, y + dy, 1, 1, dot);
        pixelRect(graphics, x + w - 5, y + dy, 1, 1, dot);
      }
    }

    const color = !enabled ? TEXT.muted : active || primary ? TEXT.white : TEXT.black;
    const stacked = Boolean(button.sub) && h >= 28;
    this.text(
      x + w / 2,
      stacked ? y + h / 2 - 7 : y + h / 2,
      button.label,
      12,
      color,
      0.5,
      0.5,
      { layer },
    );
    if (button.sub && stacked) {
      this.text(
        x + w / 2,
        y + h / 2 + 7,
        button.sub,
        12,
        active || primary ? TEXT.silver : TEXT.muted,
        0.5,
        0.5,
        { layer },
      );
    }

    const zone = this.add
      .zone(Math.round(x + w / 2), Math.round(y + h / 2), w, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: enabled });
    zone.on("pointerdown", () => {
      if (!enabled) return;
      this.cursor = index;
      button.onClick();
    });
    layer.add(zone);
    this.options.push({ run: button.onClick, enabled });
  }

  /* --------------------------------- stage --------------------------------- */

  private stageView(): StageView {
    const session = this.session;
    const game = session.game;
    switch (session.phase) {
      case "reveal": {
        const human = session.human;
        return {
          title: "Your role",
          lines: [
            human.imposter
              ? "You only know the category. Bluff a clue, sound confident and survive the vote."
              : "Give a clue that proves you know the word without saying it.",
            human.imposter
              ? "If you are caught you get one last guess at the secret word."
              : "Crew win by voting out every imposter and surviving the last guess.",
            `${game.players.length} players \u00b7 ${game.imposterCount} imposter${
              game.imposterCount === 1 ? "" : "s"
            } \u00b7 ${game.level.name}`,
          ],
          buttons: [{ label: "Start clues", primary: true, onClick: () => session.startClues() }],
        };
      }
      case "clue": {
        const canClue = session.humanCanClue();
        const buttons: StageButton[] = [];
        if (canClue) {
          for (const option of clueOptions(game).slice(0, 3)) {
            buttons.push({
              label: option.text,
              sub: option.kind,
              onClick: () => session.giveClue(option.text, option.kind),
            });
          }
          buttons.push({ label: "Type clue", primary: true, onClick: () => this.openClueDialog() });
        } else {
          buttons.push({
            label: session.human.alive ? "Continue" : "Continue (out)",
            primary: true,
            onClick: () => session.advanceClueRound(),
          });
        }
        return {
          title: `Clue round ${game.clueRound}/${game.level.clueRounds}`,
          lines: [
            canClue
              ? "Your turn: one to three words."
              : session.human.alive
                ? "Clue given. The table waits."
                : "You are out; the table continues.",
            session.clueMessage,
            `Round ${game.round} \u00b7 ${game.players.filter((player) => player.alive).length} alive`,
          ].filter((line) => Boolean(line)),
          buttons,
        };
      }
      case "discussion": {
        const lines = discussionLines(game).map((line) =>
          line.name ? `${line.name}: ${line.text}` : line.text,
        );
        const hasTimer = game.level.discussionSec > 0;
        return {
          title: "Discussion",
          lines: hasTimer ? [...lines, `Timer: ${session.discussionLeftSec}s`] : lines,
          timer: hasTimer ? session.discussionLeftSec / game.level.discussionSec : undefined,
          buttons: [{ label: "Vote now", primary: true, onClick: () => session.openVote() }],
        };
      }
      case "vote": {
        const buttons: StageButton[] = session.votablePlayers().map((player) => ({
          label: player.name,
          sub: latestClue(game, player.id) || "no clue yet",
          active: session.selectedVote === player.id,
          onClick: () => session.selectVote(player.id),
        }));
        buttons.push({
          label: "Confirm vote",
          primary: true,
          enabled: session.selectedVote !== null,
          onClick: () => session.confirmVote(),
        });
        return {
          title: "Vote",
          lines: ["Who is the imposter? You cannot vote for yourself."],
          buttons,
        };
      }
      case "runoff": {
        const candidates = session.runoffCandidates ?? [];
        const votable = candidates.filter((id) => id !== 0);
        const buttons: StageButton[] = [];
        for (const id of votable) {
          const player = game.players[id];
          if (!player) continue;
          buttons.push({
            label: player.name,
            sub: latestClue(game, id) || "no clue yet",
            active: session.runoffSelection === id,
            onClick: () => session.selectVote(id),
          });
        }
        buttons.push({
          label: "Confirm runoff",
          primary: true,
          enabled: votable.length === 0 || session.runoffSelection !== null,
          onClick: () => session.confirmRunoff(),
        });
        return {
          title: "Runoff vote",
          lines: [
            "The first vote tied. Vote again between the tied players.",
            "A second tie means the imposters win.",
            ...(candidates.includes(0) ? ["You are in the runoff - the table decides."] : []),
          ],
          buttons,
        };
      }
      case "guess":
        return {
          title: "Last guess",
          lines: [
            "You were voted out. One last guess at the secret word.",
            `Category: ${game.category}. Use the clues you heard.`,
          ],
          buttons: [{ label: "Type guess", primary: true, onClick: () => this.openGuessDialog() }],
        };
      case "result":
      default: {
        const result = session.currentResult();
        const buttons: StageButton[] = [
          result?.won
            ? {
                label: session.levelNum >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
                primary: true,
                onClick: () => session.nextLevel(),
              }
            : { label: "Retry level", primary: true, onClick: () => session.retryLevel() },
          { label: "Result dialog", onClick: () => this.openResultDialog() },
        ];
        return {
          title: "Match over",
          lines: [
            result?.won ? "You win." : "You lose.",
            `Word: ${game.word} \u00b7 Category: ${game.category}`,
            `Imposters: ${game.players
              .filter((player) => player.imposter)
              .map((player) => player.name)
              .join(", ")}`,
            this.reasonText(game.winReason),
          ],
          buttons,
        };
      }
    }
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const game = session.game;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("score", String(session.highestCleared));
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("left", String(game.players.filter((player) => player.alive).length));
    this.shell.setChip("role", session.human.imposter ? "Imposter" : "Crew");
    this.shell.setChip("round", String(game.round));
    this.shell.setChip("category", game.category);
    this.shell.setChip("phase", phaseLabel(session.phase));
  }
}

function phaseLabel(phase: Phase): string {
  switch (phase) {
    case "reveal":
      return "Role";
    case "clue":
      return "Clues";
    case "discussion":
      return "Discuss";
    case "vote":
      return "Vote";
    case "runoff":
      return "Runoff";
    case "guess":
      return "Last guess";
    case "result":
      return "Finished";
    default:
      return "Ready";
  }
}

/** Trim a line to the room it has; the ellipsis keeps it honest. */
function fitText(value: string, maxChars: number): string {
  if (maxChars <= 3) return "";
  return value.length <= maxChars ? value : `${value.slice(0, maxChars - 3)}...`;
}
