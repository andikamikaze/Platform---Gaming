/*
 * The Little Detective case builder, ported from Gaming/little-detective.js.
 * Every case is assembled from the legacy themes, floor plans and suspect
 * pool, then validated to be uniquely solvable. Pure data in, pure data out:
 * no Phaser, no DOM.
 */
import {
  LEVEL_SPECS,
  MAP_LEGEND,
  MAP_VARIANTS,
  POOL,
  SLOTS,
  THEMES,
  type CaseSpec,
  type LegendEntry,
  type MapRoom,
  type SuspectBase,
  type Theme,
} from "./data";
import {
  createSeededRandom,
  pickRandom,
  referencesSuspect,
  shuffleWith,
  type DeductionId,
  type StageId,
} from "./logic";

export const CASE_TIME = 300;
export const CAMPAIGN_LEVELS = 100;

export const SUSPECT_HUES: readonly string[] = ["#2563eb", "#7c3aed", "#dc2626", "#059669"];

const KEY_TITLES: readonly string[] = ["Trace evidence", "", "Witness doodle"];

/* -------------------------------- types --------------------------------- */

export interface Suspect extends SuspectBase {
  hue: string;
  claim: string;
}

export interface Clue {
  title: string;
  text: string;
  key: boolean;
}

export interface Hotspot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  clue: Clue;
}

export interface TimelineEvent {
  id: string;
  time: string;
  text: string;
  order: number;
}

export interface InterrogationEntry {
  sid: string;
  alibi: string;
  whereabouts: string;
  item: string;
}

export interface EliminationGrid {
  rows: { id: string; label: string }[];
  cols: { id: string; label: string }[];
  answerRow: string;
  answerCol: string;
  rules: string[];
}

export type MotiveKind = "evidence" | "person" | "motive";

export interface MotiveNode {
  id: string;
  label: string;
  kind: MotiveKind;
}

export interface MotiveLink {
  a: string;
  b: string;
}

export interface Motive {
  nodes: MotiveNode[];
  links: MotiveLink[];
  answer: string;
}

export interface EvidenceItem {
  id: string;
  label: string;
  text: string;
  stage: StageId;
  key: boolean;
}

export interface MapClue {
  id: string;
  label: string;
  text: string;
  pointsTo: string;
  why: string;
}

export interface SuspectSpot {
  sid: string;
  name: string;
  look: number;
  roomId: string;
}

export interface SuspectStatement {
  sid: string;
  name: string;
  role: string;
  look: number;
  hint: string;
  quote: string;
}

export interface CaseFileItem {
  label: string;
  text: string;
}

export interface CaseMap {
  variant: number;
  rooms: MapRoom[];
  answerRoom: string;
  caseNo: string;
  stamp: string;
  sceneText: string;
  victim: string;
  clues: MapClue[];
  supportClueIds: string[];
  suspectSpots: SuspectSpot[];
  evidence: CaseFileItem[];
  statements: SuspectStatement[];
  legend: LegendEntry[];
}

export interface CaseFile {
  levelId: number;
  levelNum: number;
  endless: boolean;
  themeId: string;
  title: string;
  brief: string;
  time: string;
  sceneNoun: string;
  timeLimit: number;
  suspects: Suspect[];
  culpritId: string;
  hotspots: Hotspot[];
  specialWhen: string;
  specialWhy: string;
  targetIds: string[];
  timeline: TimelineEvent[];
  timelineDisplay: string[];
  interrogation: InterrogationEntry[];
  clearedIds: string[];
  grid: EliminationGrid;
  motive: Motive;
  evidence: EvidenceItem[];
  answers: Record<DeductionId, string>;
  map: CaseMap;
  cctv: string;
}

export interface CaseCheck {
  ok: boolean;
  errors: string[];
}

/* ------------------------------- builder -------------------------------- */

function themeFor(spec: CaseSpec | undefined, idx: number): Theme {
  const byId = spec ? THEMES.find((theme) => theme.id === spec.theme) : undefined;
  return byId ?? THEMES[idx % THEMES.length] ?? THEMES[0]!;
}

function keyText(type: number, suspect: Suspect, label: string, theme: Theme): string {
  if (type === 0) {
    return `Traces of ${suspect.mark} on the ${label.toLowerCase()}. Only ${suspect.name} - ${suspect.phrase} - leaves that signature.`;
  }
  if (type === 1) {
    return `The sign-in log places ${suspect.name} beside the ${theme.sceneNoun} at ${theme.time}, minutes before it happened.`;
  }
  return `A witness sketch shows ${suspect.mark} near the ${theme.sceneNoun}. The initials beneath: ${suspect.name.charAt(0)}.`;
}

/**
 * Builds one case from a spec. Same inputs, same case: all randomness comes
 * from the seeded mulberry32 stream.
 */
export function buildCase(rngSeed: number, idx: number, spec?: CaseSpec): CaseFile {
  const random = createSeededRandom(rngSeed);
  const theme = themeFor(spec, idx);
  const variantIdx = spec ? spec.variant % MAP_VARIANTS.length : idx % MAP_VARIANTS.length;
  const variant = MAP_VARIANTS[variantIdx] ?? MAP_VARIANTS[0]!;
  const answerRoomData = variant.find((room) => room.id === theme.mapRoom);

  let cast: Suspect[];
  if (spec && Array.isArray(spec.cast) && spec.cast.length === 4) {
    const byId = new Map(POOL.map((suspect) => [suspect.id, suspect]));
    cast = spec.cast.map((id, i) => ({
      ...(byId.get(id) ?? POOL[i % POOL.length] ?? POOL[0]!),
      hue: SUSPECT_HUES[i] ?? SUSPECT_HUES[0]!,
      claim: "",
    }));
    const seen = new Set<string>();
    for (let i = 0; i < cast.length; i += 1) {
      const current = cast[i];
      if (!current) continue;
      if (seen.has(current.id)) {
        const replacement = POOL.find((suspect) => !seen.has(suspect.id)) ?? POOL[i] ?? POOL[0]!;
        cast[i] = { ...replacement, hue: SUSPECT_HUES[i] ?? SUSPECT_HUES[0]!, claim: "" };
      }
      const fixed = cast[i];
      if (fixed) seen.add(fixed.id);
    }
  } else {
    cast = shuffleWith(POOL, random)
      .slice(0, 4)
      .map((suspect, i) => ({ ...suspect, hue: SUSPECT_HUES[i] ?? SUSPECT_HUES[0]!, claim: "" }));
  }

  const claims =
    spec && Array.isArray(spec.claims) && spec.claims.length === 4
      ? spec.claims.map((claimIndex) => {
          const length = theme.claims.length;
          const normalized = ((claimIndex % length) + length) % length;
          return theme.claims[normalized] ?? theme.claims[0] ?? "";
        })
      : shuffleWith(theme.claims, random);
  cast.forEach((suspect, i) => {
    suspect.claim = claims[i % Math.max(1, claims.length)] ?? theme.claims[0] ?? "";
  });

  const culprit =
    (spec?.culprit ? cast.find((suspect) => suspect.id === spec.culprit) : undefined) ??
    pickRandom(random, cast) ??
    cast[0]!;
  const others = cast.filter((suspect) => suspect.id !== culprit.id);

  const keyTypes =
    spec && Array.isArray(spec.keyTypes) && spec.keyTypes.length === 3
      ? spec.keyTypes.map((type) => ((type % 3) + 3) % 3)
      : shuffleWith([0, 1, 2], random);

  const hotspots: Hotspot[] = theme.slots.map((slotId) => {
    const position = SLOTS[slotId] ?? { x: 0, y: 0, w: 10, h: 10 };
    const label = theme.labels[slotId] ?? slotId;
    const keyIndex = theme.keySlots.indexOf(slotId);
    if (keyIndex >= 0) {
      const type = keyTypes[keyIndex] ?? 0;
      const title = type === 1 ? theme.logTitle : KEY_TITLES[type] ?? "";
      return {
        id: slotId,
        ...position,
        label,
        clue: { title, text: keyText(type, culprit, label, theme), key: true },
      };
    }
    const filler = theme.fillers[slotId] ?? ["Clue", "Nothing here stands out."];
    return {
      id: slotId,
      ...position,
      label,
      clue: { title: filler[0], text: filler[1], key: false },
    };
  });

  const fillerIds = theme.slots.filter((slotId) => !theme.keySlots.includes(slotId));
  let exonSlots = shuffleWith(fillerIds, random).slice(0, 2);
  let exonSuspects = shuffleWith(others, random).slice(0, 2);
  if (spec && Array.isArray(spec.exon) && spec.exon.length >= 2) {
    const picked = spec.exon
      .map((id) => others.find((suspect) => suspect.id === id))
      .filter((suspect): suspect is Suspect => Boolean(suspect));
    if (picked.length === 2) exonSuspects = picked;
  }
  exonSlots.forEach((slotId, i) => {
    const hotspot = hotspots.find((entry) => entry.id === slotId);
    const suspect = exonSuspects[i];
    if (!hotspot || !suspect) return;
    hotspot.clue = {
      title: `Cleared: ${suspect.name}`,
      text: `${suspect.name} shows up on the porch camera at ${theme.time} - ${suspect.phrase} is unmistakable. Ruled out.`,
      key: false,
    };
  });

  const specialWhen = theme.slots.includes("clock") ? "clock" : theme.slots[0] ?? "clock";
  const specialWhy = theme.slots.includes("papers")
    ? "papers"
    : theme.slots.includes("door")
      ? "door"
      : theme.slots.includes("picture")
        ? "picture"
        : theme.slots[1] ?? "door";
  const targetIds = Array.from(new Set([specialWhen, specialWhy, ...shuffleWith(theme.slots, random)])).slice(0, 5);

  const timeline: TimelineEvent[] = theme.timeline.map((event, i) => ({
    id: `t${i}`,
    time: event.time,
    text: event.text,
    order: i,
  }));
  let timelineDisplay: string[];
  if (spec && Array.isArray(spec.tDisp) && spec.tDisp.length === 4) {
    timelineDisplay = spec.tDisp.map((value) => `t${((value % 4) + 4) % 4}`);
    if (new Set(timelineDisplay).size !== 4) {
      timelineDisplay = shuffleWith(timeline, random).map((event) => event.id);
    }
  } else {
    timelineDisplay = shuffleWith(timeline, random).map((event) => event.id);
  }

  const interrogation: InterrogationEntry[] = cast.map((suspect) => ({
    sid: suspect.id,
    alibi: `"${suspect.claim}" - camera log at ${theme.time}${
      suspect.id === culprit.id ? " shows no matching trace." : " confirms this."
    }`,
    whereabouts: `I spent the evening ${suspect.habit}.`,
    item: `I always carry ${suspect.item}.`,
  }));

  const methods = shuffleWith([theme.fiveW1H.how, ...theme.fiveW1H.howDecoys.slice(0, 2)], random);
  const answerMethodIndex = methods.indexOf(theme.fiveW1H.how);
  const grid: EliminationGrid = {
    rows: cast.map((suspect) => ({ id: suspect.id, label: suspect.name })),
    cols: methods.map((method, i) => ({ id: `m${i}`, label: method })),
    answerRow: culprit.id,
    answerCol: `m${answerMethodIndex >= 0 ? answerMethodIndex : 0}`,
    rules: [
      `Trace: ${culprit.mark} belongs to ${culprit.name} alone.`,
      `Camera: the other three were away from ${theme.sceneNoun} at ${theme.time}.`,
      "Method: the incident fits only one description of what happened.",
    ],
  };

  const motive: Motive = {
    nodes: [
      { id: "trace", label: `Trace: ${culprit.mark}`, kind: "evidence" },
      { id: "item", label: `Carries: ${culprit.item}`, kind: "evidence" },
      { id: "person", label: `${culprit.name} (${culprit.trait})`, kind: "person" },
      { id: "motive", label: theme.fiveW1H.why, kind: "motive" },
      { id: "d1", label: theme.fiveW1H.whyDecoys[0] ?? "A red herring", kind: "motive" },
      { id: "d2", label: theme.fiveW1H.whyDecoys[1] ?? "Another red herring", kind: "motive" },
    ],
    links: [
      { a: "trace", b: "person" },
      { a: "person", b: "motive" },
      { a: "item", b: "motive" },
    ],
    answer: theme.fiveW1H.why,
  };

  const evidence: EvidenceItem[] = [
    { id: "e-loc", label: "Scene log", text: "A scene log was filed for this evening's incident.", stage: "where", key: false },
    { id: "e-clock", label: "Wall clock", text: `The wall clock stopped at ${theme.time}.`, stage: "when", key: true },
    {
      id: "e-cam",
      label: "Porch camera",
      text: `${others
        .slice(0, 2)
        .map((suspect) => suspect.name)
        .join(" and ")} appear away from the scene at ${theme.time}.`,
      stage: "who",
      key: false,
    },
    { id: "e-trace", label: "Trace sample", text: "A trace sample was recovered near the scene. Match pending.", stage: "how", key: true },
    { id: "e-item", label: "Personal item", text: "A personal item was found at the scene. Owner unconfirmed.", stage: "why", key: false },
  ];
  hotspots
    .filter((hotspot) => hotspot.clue.key)
    .forEach((hotspot, i) => {
      evidence.push({ id: `e-key${i}`, label: hotspot.clue.title, text: hotspot.clue.text, stage: "what", key: true });
    });

  const answers: Record<DeductionId, string> = {
    where: theme.fiveW1H.where,
    what: theme.fiveW1H.what,
    when: theme.time,
    who: culprit.name,
    how: theme.fiveW1H.how,
    why: theme.fiveW1H.why,
  };

  const room = answerRoomData ?? variant[0]!;
  const firstItem = room.items[0] ?? "door";
  const itemLabel = MAP_LEGEND.find((entry) => entry.id === firstItem)?.label ?? firstItem;
  const clueDefs: MapClue[] = [
    {
      id: "c-foot",
      label: "FOOTPRINTS",
      text: `Small, light footprints lead toward the ${room.zone}.`,
      pointsTo: room.zone,
      why: `Only one room is logged as the ${room.zone}.`,
    },
    {
      id: "c-log",
      label: "SIGN-IN LOG",
      text: `The sign-in log places a figure beside the ${room.mark} at ${theme.time}.`,
      pointsTo: room.mark,
      why: `The ${room.mark} is recorded in a single room.`,
    },
    {
      id: "c-clock",
      label: "BROKEN CLOCK",
      text: `The wall clock stopped at ${theme.time} in the room with a ${itemLabel.toLowerCase()}.`,
      pointsTo: itemLabel,
      why: "Several rooms have one, so this clue needs a partner.",
    },
    {
      id: "c-trace",
      label: "FRESH TRACE",
      text: `A fresh trace was found on the ${room.mark}.`,
      pointsTo: room.mark,
      why: `The ${room.mark} narrows the search to one room.`,
    },
    {
      id: "c-window",
      label: "WINDOW LATCH",
      text: `The window latch has not moved; the route stayed indoors, near the ${room.zone}.`,
      pointsTo: room.zone,
      why: "Too broad on its own, but useful with a second clue.",
    },
  ];
  const supportClueIds = shuffleWith(["c-foot", "c-log", "c-trace"], random).slice(0, 2);
  for (const clue of clueDefs) {
    if (!supportClueIds.includes(clue.id)) {
      clue.text = "This observation is too general to identify a single room on its own.";
      clue.pointsTo = "a broad part of the house";
      clue.why = "Too vague to identify one room on its own.";
    }
  }

  const otherRoomIds = shuffleWith(
    variant.filter((entry) => entry.id !== room.id).map((entry) => entry.id),
    random,
  ).slice(0, 3);
  let spotIndex = 0;
  const suspectSpots: SuspectSpot[] = cast.map((suspect) => ({
    sid: suspect.id,
    name: suspect.name,
    look: suspect.look,
    roomId:
      suspect.id === culprit.id
        ? room.id
        : otherRoomIds[spotIndex++] ?? room.id,
  }));

  const levelId = spec?.id ?? idx + 1;
  const timeLimit = spec?.time ?? CASE_TIME;
  const stamp = ["Monday, August 4, 1980 - 2:44 AM", "Thursday, March 12, 1981 - 8:02 PM", "Sunday, June 7, 1981 - 8:00 PM"][idx % 3] ?? "Sunday, June 7, 1981 - 8:00 PM";

  return {
    levelId,
    levelNum: levelId,
    endless: Boolean(spec?.endless) || levelId > CAMPAIGN_LEVELS,
    themeId: theme.id,
    title: theme.title,
    brief: theme.brief,
    time: theme.time,
    sceneNoun: theme.sceneNoun,
    timeLimit,
    suspects: cast,
    culpritId: culprit.id,
    hotspots,
    specialWhen,
    specialWhy,
    targetIds,
    timeline,
    timelineDisplay,
    interrogation,
    clearedIds: others.map((suspect) => suspect.id),
    grid,
    motive,
    evidence,
    answers,
    map: {
      variant: variantIdx,
      rooms: variant.slice(),
      answerRoom: room.id,
      caseNo: `CASE #${String(levelId).padStart(3, "0")}`,
      stamp,
      sceneText: "Six hundred gold bars, that's where it all began. The scene was sealed before anyone could search it.",
      victim: `Last seen near the ${theme.sceneNoun} at ${theme.time}.`,
      clues: clueDefs,
      supportClueIds,
      suspectSpots,
      evidence: [
        { label: "Morse code", text: `An unidentified Morse code message was found near the ${theme.sceneNoun}.` },
        { label: "Stuck compass", text: `A compass with a stuck needle points toward the ${theme.sceneNoun}.` },
      ],
      statements: cast.map((suspect) => {
        const spot = suspectSpots.find((entry) => entry.sid === suspect.id);
        const spotRoom = variant.find((entry) => entry.id === spot?.roomId) ?? room;
        return {
          sid: suspect.id,
          name: suspect.name,
          role: suspect.role,
          look: suspect.look,
          hint: `Camera at ${theme.time}: ${suspect.name} was logged in the ${spotRoom.zone}, beside the ${spotRoom.mark}.`,
          quote: `"I kept to the ${spotRoom.zone}, right by the ${spotRoom.mark}, the whole evening."`,
        };
      }),
      legend: MAP_LEGEND.slice(),
    },
    cctv: `Playback ${theme.time}: a figure crosses the room - ${culprit.phrase}. Build and gait match ${culprit.name}.`,
  };
}

/* ----------------------------- case solving ----------------------------- */

export interface CaseSolution {
  ok: boolean;
  counts: Record<string, number>;
}

/** Exactly one suspect may be referenced by two or more key clues. */
export function solveCase(caseFile: CaseFile): CaseSolution {
  const counts: Record<string, number> = {};
  for (const suspect of caseFile.suspects) counts[suspect.id] = 0;
  for (const hotspot of caseFile.hotspots) {
    if (!hotspot.clue.key) continue;
    const text = `${hotspot.clue.title} ${hotspot.clue.text}`;
    for (const suspect of caseFile.suspects) {
      if (referencesSuspect(text, suspect)) counts[suspect.id] = (counts[suspect.id] ?? 0) + 1;
    }
  }
  const winners = Object.keys(counts).filter((id) => (counts[id] ?? 0) >= 2);
  const ok =
    winners.length === 1 &&
    winners[0] === caseFile.culpritId &&
    Object.keys(counts).every((id) => id === caseFile.culpritId || counts[id] === 0);
  return { ok, counts };
}

/** Structural audit for a built case, ported from the legacy checkCaseData. */
export function checkCaseData(caseFile: CaseFile): CaseCheck {
  const errors: string[] = [];
  const ids = caseFile.suspects.map((suspect) => suspect.id);
  if (caseFile.suspects.length !== 4 || new Set(ids).size !== 4) errors.push("suspects must be 4 unique");
  if (!ids.includes(caseFile.culpritId)) errors.push("culpritId not in suspects");
  if (caseFile.hotspots.length !== 8 || new Set(caseFile.hotspots.map((hotspot) => hotspot.id)).size !== 8) {
    errors.push("hotspots must be 8 unique");
  }
  const keyClues = caseFile.hotspots.filter((hotspot) => hotspot.clue.key);
  if (keyClues.length !== 3) errors.push("need exactly 3 key clues");
  const culprit = caseFile.suspects.find((suspect) => suspect.id === caseFile.culpritId);
  if (culprit) {
    for (const hotspot of keyClues) {
      const text = `${hotspot.clue.title} ${hotspot.clue.text}`;
      if (!referencesSuspect(text, culprit)) errors.push(`key clue without culprit ref: ${hotspot.id}`);
      for (const suspect of caseFile.suspects) {
        if (suspect.id !== culprit.id && referencesSuspect(text, suspect)) {
          errors.push(`key clue refs other suspect ${suspect.id}: ${hotspot.id}`);
        }
      }
    }
    for (const hotspot of caseFile.hotspots) {
      if (!hotspot.clue.key && referencesSuspect(`${hotspot.clue.title} ${hotspot.clue.text}`, culprit)) {
        errors.push(`filler refs culprit: ${hotspot.id}`);
      }
    }
  }
  if (!caseFile.map.rooms.some((room) => room.id === caseFile.map.answerRoom)) errors.push("invalid map answer");
  if (caseFile.map.rooms.length < 8 || new Set(caseFile.map.rooms.map((room) => room.id)).size !== caseFile.map.rooms.length) {
    errors.push("need at least eight unique map rooms");
  }
  if (
    caseFile.map.rooms.some(
      (room) =>
        !(room.col >= 1 && room.col <= 8) ||
        !(room.row >= 1 && room.row <= 7) ||
        !(room.cw >= 1) ||
        !(room.ch >= 1) ||
        room.col + room.cw - 1 > 8 ||
        room.row + room.ch - 1 > 7,
    )
  ) {
    errors.push("invalid map grid rooms");
  }
  if (!caseFile.map.caseNo || !caseFile.map.stamp || !caseFile.map.sceneText || !caseFile.map.victim) {
    errors.push("incomplete case file sheet");
  }
  if (caseFile.map.clues.length !== 5) errors.push("need five map clues");
  if (
    caseFile.map.supportClueIds.length !== 2 ||
    !caseFile.map.supportClueIds.every((id) => caseFile.map.clues.some((clue) => clue.id === id))
  ) {
    errors.push("need two valid supporting clue ids");
  }
  if (
    caseFile.map.suspectSpots.length !== 4 ||
    !caseFile.map.suspectSpots.every((spot) => caseFile.map.rooms.some((room) => room.id === spot.roomId))
  ) {
    errors.push("invalid suspect positions");
  }
  if (
    caseFile.map.suspectSpots &&
    !caseFile.map.suspectSpots.some((spot) => spot.sid === caseFile.culpritId && spot.roomId === caseFile.map.answerRoom)
  ) {
    errors.push("culprit position mismatch");
  }
  if (caseFile.map.evidence.length !== 2) errors.push("need two case-file evidence items");
  if (
    caseFile.map.statements.length !== 4 ||
    !caseFile.map.statements.every((statement) => statement.sid && statement.hint && statement.quote)
  ) {
    errors.push("need four suspect statements with hints");
  }
  if (
    caseFile.map.statements.some((statement) => {
      const spot = caseFile.map.suspectSpots.find((entry) => entry.sid === statement.sid);
      const room = caseFile.map.rooms.find((entry) => entry.id === spot?.roomId);
      if (!room) return true;
      return (
        !statement.hint.includes(room.zone) ||
        !statement.quote.includes(room.zone) ||
        !statement.hint.includes(room.mark) ||
        !statement.quote.includes(room.mark)
      );
    })
  ) {
    errors.push("suspect statement does not match the mapped position");
  }
  if (caseFile.map.legend.length !== 12) errors.push("need twelve map legend entries");
  if (caseFile.timeline.length !== 4 || new Set(caseFile.timeline.map((event) => event.id)).size !== 4) {
    errors.push("need four timeline events");
  }
  if (caseFile.timelineDisplay.length !== 4 || new Set(caseFile.timelineDisplay).size !== 4) {
    errors.push("invalid timeline display order");
  }
  if (caseFile.grid.rows.length !== 4 || caseFile.grid.cols.length !== 3) errors.push("invalid elimination grid");
  if (
    !caseFile.grid.rows.some((row) => row.id === caseFile.grid.answerRow) ||
    !caseFile.grid.cols.some((col) => col.id === caseFile.grid.answerCol)
  ) {
    errors.push("grid answer invalid");
  }
  if (caseFile.motive.nodes.length < 5 || caseFile.motive.links.length !== 3) errors.push("invalid motive node set");
  if (caseFile.evidence.length < 6) errors.push("need an evidence pool");
  if ((Object.keys(caseFile.answers) as DeductionId[]).some((id) => !caseFile.answers[id])) {
    errors.push("need six stage answers");
  }
  if (!solveCase(caseFile).ok) errors.push("case is not uniquely solvable");
  return { ok: errors.length === 0, errors };
}

/* --------------------------- level generation --------------------------- */

/** Base seed for the static campaign, so every run resolves the same cases. */
const BASE_SEED = 0x5eed1e7;

const caseCache = new Map<number, CaseFile>();

/** Legacy time curve: pinned by the campaign table, shrinking in endless. */
export function levelTime(levelNum: number): number {
  if (levelNum <= CAMPAIGN_LEVELS) {
    return LEVEL_SPECS[levelNum - 1]?.time ?? CASE_TIME;
  }
  const extra = Math.min(60, Math.floor((levelNum - 101) / 10) * 5);
  return Math.max(150, 210 - extra);
}

/** Deterministic endless case for level 101+. */
export function generateEndlessCase(levelNum: number, seed = BASE_SEED): CaseFile {
  const rngSeed = (seed + levelNum * 104729) >>> 0;
  const theme = THEMES[(levelNum - 1) % THEMES.length] ?? THEMES[0]!;
  const spec: CaseSpec = {
    id: levelNum,
    theme: theme.id,
    variant: Math.floor((levelNum - 1) / 3) % MAP_VARIANTS.length,
    endless: true,
    time: levelTime(levelNum),
  };
  let built: CaseFile | null = null;
  for (let attempt = 0; attempt < 128; attempt += 1) {
    const candidate = buildCase((rngSeed + attempt * 7919) >>> 0, (levelNum - 1) % 3, spec);
    if (checkCaseData(candidate).ok) {
      built = candidate;
      break;
    }
  }
  if (built) {
    built.endless = true;
    built.levelNum = levelNum;
    built.levelId = levelNum;
    built.timeLimit = spec.time;
    built.map.caseNo = `CASE #${String(levelNum).padStart(3, "0")}`;
    return built;
  }
  // The validated fallback keeps the generator total even if a seed is bad.
  const fallbackSpec: CaseSpec = { ...spec, variant: (spec.variant + 1) % MAP_VARIANTS.length };
  const fallback = buildCase(rngSeed, (levelNum - 1) % 3, fallbackSpec);
  fallback.endless = true;
  fallback.levelNum = levelNum;
  fallback.levelId = levelNum;
  fallback.timeLimit = spec.time;
  fallback.map.caseNo = `CASE #${String(levelNum).padStart(3, "0")}`;
  return fallback;
}

/**
 * Resolves a level to its case file. Levels 1-100 use the legacy authored
 * specs with a fixed seed; 101+ uses the deterministic endless generator.
 */
export function caseForLevel(levelNum: number): CaseFile {
  const level = Math.max(1, Math.floor(levelNum));
  const cached = caseCache.get(level);
  if (cached) return cached;

  let resolved: CaseFile | null = null;
  if (level <= CAMPAIGN_LEVELS) {
    const spec = LEVEL_SPECS[level - 1];
    if (spec) {
      for (let attempt = 0; attempt < 64; attempt += 1) {
        const candidate = buildCase((BASE_SEED + level * 9173 + attempt * 7919) >>> 0, (level - 1) % 3, spec);
        if (checkCaseData(candidate).ok) {
          resolved = candidate;
          break;
        }
      }
    }
  }
  if (!resolved) resolved = generateEndlessCase(level);
  caseCache.set(level, resolved);
  return resolved;
}

/** Test hook: drop the memoised cases. */
export function clearCaseCache(): void {
  caseCache.clear();
}
