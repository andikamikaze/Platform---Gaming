/*
 * One Little Detective run: the case state machine, score, clock and saved
 * progress, ported from the legacy reducer in Gaming/little-detective.js.
 *
 * Progress lives in the new namespace only: gamespace.v2.little-detective.
 * The legacy littleDetectiveCampaign_v1 key is intentionally ignored.
 */
import { caseForLevel, type CaseFile } from "./case";
import { STAGE_IDS, type DeductionId, type StageId } from "./logic";

const STORAGE_KEY = "gamespace.v2.little-detective";
const SCHEMA = 1;

export type StageStatus = "locked" | "available" | "in-progress" | "completed" | "confirmed" | "incorrect";

export interface StageProgress {
  status: StageStatus;
  answer: string | null;
  tries: number;
  started: boolean;
}

export interface CheatFlags {
  reveal: boolean;
  keys: boolean;
  freeze: boolean;
  unlock: boolean;
  whereHints: boolean;
}

export type CheatKey = keyof CheatFlags;

export interface CaseProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
  bestLevel: number;
}

export interface CaseResult {
  ok: boolean;
  pts?: number;
  timeB?: number;
  culpritId: string;
  levelNum: number;
  reason?: string;
}

export interface Banner {
  tag: string;
  text: string;
  stage?: StageId;
}

export interface CaseState {
  v: number;
  levelNum: number;
  caseIdx: number;
  phase: "brief" | "play" | "result" | "final";
  view: "hub" | "stage" | "evidence";
  activeStage: StageId | null;
  stages: Record<StageId, StageProgress>;
  found: { id: string }[];
  readClues: CaseFile["map"]["clues"];
  mapPickedClues: string[];
  suspectPlacements: Record<string, string>;
  positionsChecked: boolean;
  positionsOk: boolean;
  timelineOrder: string[];
  whoAsked: Record<string, string[]>;
  whoMarks: Record<string, "cleared" | "suspect">;
  gridMarks: Record<string, "Y" | "N" | "?">;
  motiveLinks: { a: string; b: string }[];
  motiveSel: string | null;
  links: Record<string, DeductionId[]>;
  pairLinks: { key: string; a: string; b: string }[];
  pairSel: string | null;
  finalPick: string | null;
  hints: { when: boolean; why: boolean };
  score: number;
  timeLeft: number;
  cheats: CheatFlags;
  cheated: boolean;
  practice?: boolean;
  banner: Banner | null;
  log: string[];
  result: CaseResult | null;
  rev: number;
  progress: CaseProgress;
}

export type InterrogationQuestion = "alibi" | "whereabouts" | "item";

export type CaseAction =
  | { t: "hello" }
  | { t: "restart" }
  | { t: "replay" }
  | { t: "cheat"; key: CheatKey }
  | { t: "cheat-collect" }
  | { t: "cheat-solve" }
  | { t: "cheat-autofill" }
  | { t: "tick" }
  | { t: "hint"; text: string }
  | { t: "start" }
  | { t: "begin" }
  | { t: "next" }
  | { t: "retry" }
  | { t: "banner-x" }
  | { t: "back" }
  | { t: "open-view"; view: "hub" | "evidence" }
  | { t: "stage-start"; id: StageId }
  | { t: "stage-open"; id: StageId }
  | { t: "confirm-stage"; id: DeductionId }
  | { t: "place-suspect"; sid: string; room: string }
  | { t: "check-positions" }
  | { t: "clue-toggle"; cid: string }
  | { t: "map-pick"; room: string }
  | { t: "hidden-search"; hid: string }
  | { t: "timeline-pick"; eid: string }
  | { t: "timeline-reset" }
  | { t: "timeline-submit" }
  | { t: "who-ask"; sid: string; q: InterrogationQuestion }
  | { t: "who-mark"; sid: string; mark: "cleared" | "suspect" }
  | { t: "grid-mark"; row: string; col: string }
  | { t: "grid-check" }
  | { t: "motive-pick"; nid: string }
  | { t: "motive-unlink"; idx: number }
  | { t: "motive-check" }
  | { t: "link-stage"; eid: string; sid: DeductionId }
  | { t: "link-pair"; eid: string }
  | { t: "unlink-pair"; key: string }
  | { t: "final-close"; sid: string };

export type ActionResult = boolean | "reset";

/* ------------------------------ scaffolding ----------------------------- */

export function newStageMap(): Record<StageId, StageProgress> {
  const map = {} as Record<StageId, StageProgress>;
  for (const id of [...STAGE_IDS, "final"] as StageId[]) {
    map[id] = { status: "locked", answer: null, tries: 0, started: false };
  }
  map.where.status = "available";
  return map;
}

export function freshProgress(): CaseProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, bestLevel: 0 };
}

export function loadProgress(): CaseProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<CaseProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(9999, Math.floor(Number(raw.unlocked) || 1))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: CaseProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify({ ...freshProgress(), ...progress, schema: SCHEMA }));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export function initialState(progress: CaseProgress, caseFile: CaseFile): CaseState {
  const unlocked = Math.max(1, Math.floor(progress.unlocked || 1));
  return {
    v: 4,
    levelNum: unlocked,
    caseIdx: Math.max(0, unlocked - 1),
    phase: "brief",
    view: "hub",
    activeStage: null,
    stages: newStageMap(),
    found: [],
    readClues: [],
    mapPickedClues: [],
    suspectPlacements: {},
    positionsChecked: false,
    positionsOk: false,
    timelineOrder: [],
    whoAsked: {},
    whoMarks: {},
    gridMarks: {},
    motiveLinks: [],
    motiveSel: null,
    links: {},
    pairLinks: [],
    pairSel: null,
    finalPick: null,
    hints: { when: false, why: false },
    score: 0,
    timeLeft: caseFile.timeLimit,
    cheats: { reveal: false, keys: false, freeze: false, unlock: false, whereHints: false },
    cheated: false,
    practice: false,
    banner: null,
    log: [],
    result: null,
    rev: 0,
    progress,
  };
}

function pushLog(state: CaseState, message: string): void {
  state.log.push(message);
  state.log = state.log.slice(-8);
}

/** Resets the per-case fields, keeping the level number. */
export function setupCase(state: CaseState, levelNum: number, caseFile: CaseFile): void {
  const level = Math.max(1, Math.floor(levelNum));
  state.levelNum = level;
  state.caseIdx = Math.max(0, level - 1);
  state.view = "hub";
  state.activeStage = null;
  state.stages = newStageMap();
  state.found = [];
  state.readClues = [];
  state.mapPickedClues = [];
  state.suspectPlacements = {};
  state.positionsChecked = false;
  state.positionsOk = false;
  state.timelineOrder = [];
  state.whoAsked = {};
  state.whoMarks = {};
  state.gridMarks = {};
  state.motiveLinks = [];
  state.motiveSel = null;
  state.links = {};
  state.pairLinks = [];
  state.pairSel = null;
  state.finalPick = null;
  state.hints = { when: false, why: false };
  state.timeLeft = caseFile.timeLimit;
  state.banner = null;
  state.result = null;
  state.phase = "brief";
  state.practice = false;
}

export function evidenceLinked(state: CaseState, stageId: DeductionId): boolean {
  return Object.keys(state.links).some((eid) => (state.links[eid] ?? []).includes(stageId));
}

function stageOf(state: CaseState, id: StageId): StageProgress | undefined {
  return state.stages[id];
}

function isOpen(state: CaseState, id: StageId): boolean {
  const stage = stageOf(state, id);
  return Boolean(stage && stage.status !== "locked");
}

function refreshUnlocks(state: CaseState): void {
  const available = (id: StageId): void => {
    const stage = stageOf(state, id);
    if (stage && stage.status === "locked") stage.status = "available";
  };
  const confirmed = (id: StageId): boolean => stageOf(state, id)?.status === "confirmed";
  if (confirmed("where")) available("what");
  if (confirmed("what") || state.hints.when) available("when");
  if (confirmed("when")) available("who");
  if (confirmed("who")) available("how");
  if (confirmed("how") || (state.hints.why && confirmed("what"))) available("why");
  if (STAGE_IDS.every((id) => confirmed(id))) available("final");
  if (state.cheats.unlock) {
    for (const id of [...STAGE_IDS, "final"] as StageId[]) available(id);
  }
}

function completeStage(state: CaseState, id: StageId, answer: string, reveal: string): void {
  const stage = stageOf(state, id);
  if (!stage || stage.status === "confirmed") return;
  stage.status = "completed";
  stage.answer = answer;
  stage.tries = 0;
  state.score += 25;
  state.banner = { tag: "SOLVED", text: `${reveal} Link supporting evidence, then confirm this deduction.`, stage: id };
  pushLog(state, `${id.toUpperCase()} solved (+25).`);
  refreshUnlocks(state);
}

function markIncorrect(state: CaseState, id: StageId, message: string): void {
  const stage = stageOf(state, id);
  if (!stage || stage.status === "confirmed") return;
  stage.status = "incorrect";
  stage.tries += 1;
  state.score = Math.max(0, state.score - 5);
  state.banner = { tag: "INCORRECT", text: `${message} Review the clues and try again.`, stage: id };
  pushLog(state, `${id.toUpperCase()} answer rejected (-5).`);
}

function winCase(state: CaseState, caseFile: CaseFile): void {
  const timeB = Math.floor(state.timeLeft / 5);
  const pts = 100 + timeB + 50;
  state.score += pts;
  const cleared = Math.max(1, Math.floor(state.levelNum || 1));
  if (!state.practice) {
    state.progress.unlocked = Math.max(state.progress.unlocked || 1, cleared + 1);
    state.progress.bestLevel = Math.max(state.progress.bestLevel || 0, cleared);
    if (!state.cheated) state.progress.bestScore = Math.max(state.progress.bestScore || 0, state.score);
    saveProgress(state.progress);
  }
  state.result = { ok: true, pts, timeB, culpritId: caseFile.culpritId, levelNum: cleared };
  state.phase = "result";
  state.view = "hub";
  state.activeStage = null;
  pushLog(state, `Case closed (+${pts}).`);
}

function failCase(state: CaseState, caseFile: CaseFile): void {
  state.result = {
    ok: false,
    reason: "Out of time - the trail went cold.",
    culpritId: caseFile.culpritId,
    levelNum: Math.max(1, Math.floor(state.levelNum || 1)),
  };
  state.phase = "result";
  state.view = "hub";
  state.activeStage = null;
  pushLog(state, "Case failed: out of time.");
}

/* -------------------------------- reducer ------------------------------- */

/**
 * Applies one legacy action. Mutates the state (the legacy reducer did too);
 * returns true when something changed and "reset" when the match restarts.
 */
export function applyAction(state: CaseState, action: CaseAction, caseFile: CaseFile): ActionResult {
  const phase = state.phase;
  const t = action.t;

  if (t === "hello") return true;
  if (t === "restart" || (t === "replay" && phase === "final")) return "reset";

  if (t === "cheat") {
    if (!(action.key in state.cheats)) return false;
    state.cheats[action.key] = !state.cheats[action.key];
    if (state.cheats[action.key]) state.cheated = true;
    pushLog(state, `Cheat ${action.key}${state.cheats[action.key] ? " on." : " off."}`);
    refreshUnlocks(state);
    return true;
  }
  if (t === "cheat-collect") {
    if (phase !== "play") return false;
    for (const hotspot of caseFile.hotspots) {
      if (!state.found.some((found) => found.id === hotspot.id)) state.found.push({ id: hotspot.id });
    }
    state.hints.when = true;
    state.hints.why = true;
    state.cheated = true;
    state.banner = { tag: "INFO", text: "Cheat: all scene objects collected." };
    refreshUnlocks(state);
    return true;
  }
  if (t === "cheat-solve") {
    if (phase !== "play") return false;
    state.cheated = true;
    winCase(state, caseFile);
    return true;
  }
  if (t === "cheat-autofill") {
    if (phase !== "play" || state.activeStage !== "where") return false;
    state.cheated = true;
    state.mapPickedClues = caseFile.map.supportClueIds.slice();
    state.suspectPlacements = {};
    for (const spot of caseFile.map.suspectSpots) state.suspectPlacements[spot.sid] = spot.roomId;
    state.positionsChecked = true;
    state.positionsOk = true;
    state.banner = { tag: "INFO", text: "Cheat: WHERE answers filled. Mark the highlighted room to continue." };
    return true;
  }
  if (t === "hint") {
    if (phase !== "play") return false;
    state.cheated = true;
    state.banner = { tag: "HINT", text: action.text };
    return true;
  }
  if (t === "tick") {
    if (phase !== "play" || state.cheats.freeze) return false;
    state.timeLeft -= 1;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      failCase(state, caseFile);
      return true;
    }
    return true;
  }

  if (phase === "brief") {
    if (t !== "begin") return false;
    state.phase = "play";
    state.view = "hub";
    return true;
  }
  if (phase === "result") {
    if (t === "next" && state.result?.ok) {
      // The session swaps the case file when the level changes.
      return "reset";
    }
    if (t === "retry" && state.result && !state.result.ok) return "reset";
    return false;
  }
  if (phase !== "play") return false;

  if (t === "banner-x") {
    state.banner = null;
    return true;
  }
  if (t === "back") {
    state.view = "hub";
    state.activeStage = null;
    return true;
  }
  if (t === "open-view") {
    if (action.view !== "hub" && action.view !== "evidence") return false;
    state.view = action.view;
    state.activeStage = null;
    return true;
  }
  if (t === "stage-start") {
    const stage = stageOf(state, action.id);
    if (!stage || stage.status !== "available") return false;
    stage.status = "in-progress";
    stage.started = true;
    state.view = "stage";
    state.activeStage = action.id;
    state.banner = null;
    if (action.id === "what") state.readClues = caseFile.map.clues.slice();
    return true;
  }
  if (t === "stage-open") {
    if (!isOpen(state, action.id)) return false;
    const stage = stageOf(state, action.id);
    if (stage && stage.status === "available") stage.status = "in-progress";
    state.view = "stage";
    state.activeStage = action.id;
    state.banner = null;
    if (action.id === "what") state.readClues = caseFile.map.clues.slice();
    return true;
  }

  const active = state.activeStage;

  if (t === "confirm-stage") {
    const id = action.id;
    if (!isOpen(state, id) || stageOf(state, id)?.status !== "completed") return false;
    if (!evidenceLinked(state, id)) {
      state.banner = { tag: "INFO", text: `Link at least one evidence item to ${id.toUpperCase()} on the Evidence Board first.`, stage: id };
      return true;
    }
    const stage = stageOf(state, id);
    if (stage) stage.status = "confirmed";
    state.score += 15;
    state.banner = { tag: "CONFIRMED", text: `${id.toUpperCase()} is now confirmed with supporting evidence.` };
    pushLog(state, `${id.toUpperCase()} confirmed (+15).`);
    refreshUnlocks(state);
    return true;
  }

  if (t === "place-suspect") {
    if (active !== "where" || !isOpen(state, "where")) return false;
    if (!caseFile.suspects.some((suspect) => suspect.id === action.sid)) return false;
    if (!caseFile.map.rooms.some((room) => room.id === action.room)) return false;
    state.suspectPlacements[action.sid] = action.room;
    state.positionsChecked = false;
    state.positionsOk = false;
    return true;
  }
  if (t === "check-positions") {
    if (active !== "where" || !isOpen(state, "where")) return false;
    if (caseFile.suspects.some((suspect) => !state.suspectPlacements[suspect.id])) return false;
    const correct = caseFile.map.suspectSpots.filter((spot) => state.suspectPlacements[spot.sid] === spot.roomId).length;
    state.positionsChecked = true;
    state.positionsOk = correct === 4;
    state.banner = {
      tag: correct === 4 ? "CONFIRMED" : "INFO",
      text:
        correct === 4
          ? "All four suspect positions match the alibis and clues."
          : `${correct} of 4 positions match the alibis. Review the whereabouts and try again.`,
    };
    return true;
  }
  if (t === "clue-toggle") {
    if (active !== "where" || !isOpen(state, "where")) return false;
    if (!caseFile.map.clues.some((clue) => clue.id === action.cid)) return false;
    const index = state.mapPickedClues.indexOf(action.cid);
    if (index >= 0) state.mapPickedClues.splice(index, 1);
    else {
      if (state.mapPickedClues.length >= 2) return false;
      state.mapPickedClues.push(action.cid);
    }
    return true;
  }
  if (t === "map-pick") {
    if (active !== "where" || !isOpen(state, "where")) return false;
    if (state.mapPickedClues.length !== 2 || !state.positionsOk) return false;
    const picked = state.mapPickedClues.slice().sort().join(",");
    const support = caseFile.map.supportClueIds.slice().sort().join(",");
    const room = caseFile.map.rooms.find((entry) => entry.id === action.room);
    if (action.room === caseFile.map.answerRoom && picked === support) {
      completeStage(
        state,
        "where",
        caseFile.map.answerRoom,
        `Crime location identified: ${room?.name ?? action.room}. Suspect positions are now revealed.`,
      );
    } else if (action.room !== caseFile.map.answerRoom) {
      markIncorrect(state, "where", "That room does not match the two clues you marked.");
    } else {
      markIncorrect(state, "where", "The room fits, but those two clues do not support it. Choose the specific clues.");
    }
    return true;
  }

  if (t === "hidden-search") {
    if (active !== "what" || !isOpen(state, "what")) return false;
    const hotspot = caseFile.hotspots.find((entry) => entry.id === action.hid);
    if (!hotspot || state.found.some((found) => found.id === hotspot.id)) return false;
    state.found.push({ id: hotspot.id });
    state.score += hotspot.clue.key ? 25 : 10;
    if (hotspot.id === caseFile.specialWhen) state.hints.when = true;
    if (hotspot.id === caseFile.specialWhy) state.hints.why = true;
    if (caseFile.targetIds.every((id) => state.found.some((found) => found.id === id))) {
      completeStage(state, "what", `${caseFile.targetIds.length} objects`, `All ${caseFile.targetIds.length} mystery objects recovered.`);
    } else {
      state.banner = { tag: "CLUE", text: `${hotspot.clue.title} - ${hotspot.clue.text}`, stage: "what" };
    }
    pushLog(state, `Found ${hotspot.clue.title}.`);
    refreshUnlocks(state);
    return true;
  }

  if (t === "timeline-pick") {
    if (active !== "when" || !isOpen(state, "when")) return false;
    if (state.timelineOrder.includes(action.eid)) return false;
    state.timelineOrder.push(action.eid);
    return true;
  }
  if (t === "timeline-reset") {
    if (active !== "when") return false;
    state.timelineOrder = [];
    return true;
  }
  if (t === "timeline-submit") {
    if (active !== "when" || !isOpen(state, "when")) return false;
    const correct = caseFile.timeline
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((event) => event.id);
    if (state.timelineOrder.length !== 4 || state.timelineOrder.join(",") !== correct.join(",")) {
      markIncorrect(state, "when", "That order conflicts with the clock and the log.");
    } else {
      completeStage(state, "when", caseFile.time, `Timeline reconstructed: the incident happened at ${caseFile.time}.`);
    }
    return true;
  }

  if (t === "who-ask") {
    if (active !== "who" || !isOpen(state, "who")) return false;
    const asked = state.whoAsked[action.sid] ?? [];
    if (asked.includes(action.q)) return false;
    asked.push(action.q);
    state.whoAsked[action.sid] = asked;
    state.score += 2;
    return true;
  }
  if (t === "who-mark") {
    if (active !== "who" || !isOpen(state, "who")) return false;
    if (!caseFile.suspects.some((suspect) => suspect.id === action.sid)) return false;
    state.whoMarks[action.sid] = action.mark;
    const ok = caseFile.suspects.every((suspect) =>
      suspect.id === caseFile.culpritId
        ? state.whoMarks[suspect.id] === "suspect"
        : state.whoMarks[suspect.id] === "cleared",
    );
    if (ok) {
      const culprit = caseFile.suspects.find((suspect) => suspect.id === caseFile.culpritId);
      completeStage(state, "who", culprit?.id ?? caseFile.culpritId, `Interrogation complete: ${culprit?.name ?? "the culprit"} is the only suspect left.`);
    } else if (caseFile.suspects.every((suspect) => Boolean(state.whoMarks[suspect.id]))) {
      markIncorrect(state, "who", "That reading does not fit the camera log.");
    }
    return true;
  }

  if (t === "grid-mark") {
    if (active !== "how" || !isOpen(state, "how")) return false;
    const key = `${action.row}:${action.col}`;
    const current = state.gridMarks[key] ?? "?";
    state.gridMarks[key] = current === "?" ? "Y" : current === "Y" ? "N" : "?";
    return true;
  }
  if (t === "grid-check") {
    if (active !== "how" || !isOpen(state, "how")) return false;
    let ok = true;
    for (const row of caseFile.grid.rows) {
      for (const col of caseFile.grid.cols) {
        const want = row.id === caseFile.grid.answerRow && col.id === caseFile.grid.answerCol ? "Y" : "N";
        if ((state.gridMarks[`${row.id}:${col.id}`] ?? "?") !== want) ok = false;
      }
    }
    if (ok) {
      const answer = caseFile.grid.cols.find((col) => col.id === caseFile.grid.answerCol)?.label ?? "the method";
      completeStage(state, "how", answer, `Method reconstructed: ${answer}`);
    } else {
      markIncorrect(state, "how", "The grid still has cells that conflict with the evidence.");
    }
    return true;
  }

  if (t === "motive-pick") {
    if (active !== "why" || !isOpen(state, "why")) return false;
    if (!caseFile.motive.nodes.some((node) => node.id === action.nid)) return false;
    if (!state.motiveSel) {
      state.motiveSel = action.nid;
      return true;
    }
    if (state.motiveSel === action.nid) {
      state.motiveSel = null;
      return true;
    }
    const pair = { a: state.motiveSel, b: action.nid };
    if (!state.motiveLinks.some((link) => (link.a === pair.a && link.b === pair.b) || (link.a === pair.b && link.b === pair.a))) {
      state.motiveLinks.push(pair);
    }
    state.motiveSel = null;
    return true;
  }
  if (t === "motive-unlink") {
    if (active !== "why") return false;
    state.motiveLinks = state.motiveLinks.filter((_, index) => index !== action.idx);
    return true;
  }
  if (t === "motive-check") {
    if (active !== "why" || !isOpen(state, "why")) return false;
    const ok = caseFile.motive.links.every((need) =>
      state.motiveLinks.some((link) => (link.a === need.a && link.b === need.b) || (link.a === need.b && link.b === need.a)),
    );
    if (ok) completeStage(state, "why", caseFile.motive.answer, `Motive identified: ${caseFile.motive.answer}`);
    else markIncorrect(state, "why", "Those links do not connect the trace, the person and the reason.");
    return true;
  }

  if (t === "link-stage") {
    if (!caseFile.evidence.some((evidence) => evidence.id === action.eid)) return false;
    if (!STAGE_IDS.includes(action.sid)) return false;
    const list = state.links[action.eid] ?? [];
    if (!list.includes(action.sid)) {
      list.push(action.sid);
      state.score += 5;
    }
    state.links[action.eid] = list;
    return true;
  }
  if (t === "link-pair") {
    if (!caseFile.evidence.some((evidence) => evidence.id === action.eid)) return false;
    if (!state.pairSel) {
      state.pairSel = action.eid;
      return true;
    }
    if (state.pairSel === action.eid) {
      state.pairSel = null;
      return true;
    }
    const key = [state.pairSel, action.eid].sort().join("|");
    if (!state.pairLinks.some((pair) => pair.key === key)) {
      state.pairLinks.push({ key, a: state.pairSel, b: action.eid });
    }
    state.pairSel = null;
    return true;
  }
  if (t === "unlink-pair") {
    state.pairLinks = state.pairLinks.filter((pair) => pair.key !== action.key);
    return true;
  }

  if (t === "final-close") {
    if (active !== "final" || !isOpen(state, "final")) return false;
    if (action.sid !== caseFile.culpritId) {
      markIncorrect(state, "final", "That person is not supported by the evidence.");
      return true;
    }
    if (!STAGE_IDS.every((id) => stageOf(state, id)?.status === "confirmed" && evidenceLinked(state, id))) {
      state.banner = { tag: "INFO", text: "Every deduction must be confirmed and linked to evidence before you close the case." };
      return true;
    }
    winCase(state, caseFile);
    return true;
  }
  return false;
}

/* -------------------------------- session ------------------------------- */

export interface DetectiveEvents {
  onChange?: () => void;
  /** Light-weight update for the clock chip; does not rebuild the board. */
  onHud?: () => void;
  onResult?: (result: CaseResult) => void;
}

/** One solo campaign run: owns the state, the case and the saved progress. */
export class DetectiveSession {
  state: CaseState;
  caseFile: CaseFile;
  private readonly events: DetectiveEvents;
  private progress: CaseProgress;

  constructor(events: DetectiveEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.caseFile = caseForLevel(this.progress.unlocked);
    this.state = initialState(this.progress, this.caseFile);
  }

  get levelIndex(): number {
    return this.state.levelNum;
  }

  get timeLeft(): number {
    return this.state.timeLeft;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  /** Applies an action, swapping in a new case on level changes. */
  dispatch(action: CaseAction): boolean {
    const beforePhase = this.state.phase;
    const result = applyAction(this.state, action, this.caseFile);
    if (result === "reset") {
      if (action.t === "restart") {
        // Legacy resetMatch(): a full restart clears the run, not just the board.
        this.state.score = 0;
        this.state.cheats = { reveal: false, keys: false, freeze: false, unlock: false, whereHints: false };
        this.state.cheated = false;
        this.state.log = [];
      }
      if (action.t === "next") this.startLevel(this.state.levelNum + 1);
      else this.startLevel(this.state.levelNum);
      this.events.onChange?.();
      return true;
    }
    if (!result) return false;
    this.state.rev += 1;
    if (action.t === "tick" && this.state.phase === "play") {
      this.events.onHud?.();
      return true;
    }
    this.events.onChange?.();
    if (this.state.phase === "result" && beforePhase !== "result" && this.state.result) {
      this.events.onResult?.(this.state.result);
    }
    return true;
  }

  startLevel(levelNum: number): void {
    this.caseFile = caseForLevel(levelNum);
    setupCase(this.state, levelNum, this.caseFile);
    this.state.progress = this.progress;
    this.state.rev += 1;
  }

  /** Loads any case for practice; the run never saves progress or bests. */
  cheatJump(levelNum: number): void {
    this.startLevel(Math.max(1, Math.floor(levelNum)));
    this.state.practice = true;
    this.state.cheated = true;
    this.events.onChange?.();
  }

  /** Restart the current case (the legacy restart action). */
  restart(): void {
    this.dispatch({ t: "restart" });
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.state.score = 0;
    this.state.cheats = { reveal: false, keys: false, freeze: false, unlock: false, whereHints: false };
    this.state.cheated = false;
    this.state.log = [];
    this.startLevel(1);
  }

  tick(): void {
    this.dispatch({ t: "tick" });
  }

  syncProgress(): void {
    this.progress = this.state.progress;
  }
}
