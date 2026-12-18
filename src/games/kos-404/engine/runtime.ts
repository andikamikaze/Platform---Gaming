/*
 * Runtime interpretation of a LevelDef: evidence flags, trigger chains,
 * stranger replies and serialization for autosave.
 *
 * Flag vocabulary (authored in content and set by the UI):
 *   open:<app>            an app was opened
 *   read:chat:<id>        a chat thread was opened
 *   read:contact:<id>     a contact detail was opened
 *   read:note:<id>        a note was opened
 *   view:gallery:<id>     a photo was viewed
 *   hotspot:<id>          a hotspot inside a photo was inspected
 *   open:file:<id>        a file was read
 *   unlock:file:<id>      a locked file accepted its code
 *   unlock:voicemail:<id> a locked voicemail accepted its code
 *   hear:voicemail:<id>   a voicemail transcript was played
 *   open:calls / open:alarm / open:calendar
 *   reply:<roundId>:<optionId>  the player answered a reply round
 *   fired:<index>         a level trigger already ran (internal)
 */
import type { ChatMessage, LevelDef, ReplyRound } from "./types";

export interface LevelRuntime {
  flags: Set<string>;
  messages: ChatMessage[];
  answeredRounds: Set<string>;
  unread: number;
}

export interface SerializedRuntime {
  flags: string[];
  messages: ChatMessage[];
  answeredRounds: string[];
  unread: number;
}

export function createRuntime(level: LevelDef): LevelRuntime {
  return {
    flags: new Set<string>(),
    messages: level.intro.map((message) => ({ ...message })),
    answeredRounds: new Set<string>(),
    unread: 0,
  };
}

export function serializeRuntime(runtime: LevelRuntime): SerializedRuntime {
  return {
    flags: [...runtime.flags],
    messages: runtime.messages.map((message) => ({ ...message })),
    answeredRounds: [...runtime.answeredRounds],
    unread: runtime.unread,
  };
}

export function restoreRuntime(level: LevelDef, data: SerializedRuntime): LevelRuntime {
  const messages =
    Array.isArray(data.messages) && data.messages.length > 0
      ? data.messages.map((message) => ({ ...message }))
      : level.intro.map((message) => ({ ...message }));
  return {
    flags: new Set(Array.isArray(data.flags) ? data.flags.filter((flag) => typeof flag === "string") : []),
    messages,
    answeredRounds: new Set(
      Array.isArray(data.answeredRounds) ? data.answeredRounds.filter((id) => typeof id === "string") : [],
    ),
    unread: Math.max(0, Math.trunc(Number(data.unread) || 0)),
  };
}

/**
 * Adds a flag and runs any trigger that fires on it. Returns true when the
 * flag was new. Trigger chains are depth-first and each trigger runs once.
 */
export function applyFlag(
  runtime: LevelRuntime,
  level: LevelDef,
  flag: string,
  onNotify?: (text: string) => void,
): boolean {
  if (runtime.flags.has(flag)) return false;
  runtime.flags.add(flag);

  (level.triggers ?? []).forEach((trigger, index) => {
    const ready =
      (trigger.whenFlags?.length ?? 0) > 0
        ? (trigger.whenFlags ?? []).every((entry) => runtime.flags.has(entry))
        : trigger.whenFlag === flag;
    if (!ready) return;
    const fired = `fired:${index}`;
    if (runtime.flags.has(fired)) return;
    runtime.flags.add(fired);
    trigger.do.forEach((action, actionIndex) => {
      if (action.type === "set") {
        applyFlag(runtime, level, action.flag, onNotify);
      } else if (action.type === "message") {
        runtime.messages.push({
          id: action.id ?? `trigger:${index}:${actionIndex}`,
          from: "them",
          text: action.text,
        });
        runtime.unread += 1;
      } else {
        onNotify?.(action.text);
      }
    });
  });
  return true;
}

export function availableRounds(runtime: LevelRuntime, level: LevelDef): ReplyRound[] {
  return (level.replyRounds ?? []).filter(
    (round) =>
      !runtime.answeredRounds.has(round.id) &&
      (round.requires ?? []).every((flag) => runtime.flags.has(flag)),
  );
}

/** Rounds whose requirements are not met yet, for the "need more evidence" line. */
export function pendingRounds(runtime: LevelRuntime, level: LevelDef): ReplyRound[] {
  return (level.replyRounds ?? []).filter(
    (round) =>
      !runtime.answeredRounds.has(round.id) &&
      !(round.requires ?? []).every((flag) => runtime.flags.has(flag)),
  );
}

export function chooseReply(
  runtime: LevelRuntime,
  level: LevelDef,
  round: ReplyRound,
  optionId: string,
  onNotify?: (text: string) => void,
): boolean {
  if (runtime.answeredRounds.has(round.id)) return false;
  const option = round.options.find((entry) => entry.id === optionId);
  if (!option) return false;
  runtime.answeredRounds.add(round.id);

  runtime.messages.push({
    id: `me:${round.id}:${option.id}`,
    from: "me",
    text: option.text,
  });
  (option.response ?? []).forEach((message, index) => {
    runtime.messages.push({ ...message, id: message.id || `reply:${round.id}:${option.id}:${index}` });
    if (message.from === "them") runtime.unread += 1;
  });

  applyFlag(runtime, level, `reply:${round.id}:${option.id}`, onNotify);
  for (const flag of option.sets ?? []) applyFlag(runtime, level, flag, onNotify);
  return true;
}

export function isSolved(level: LevelDef, runtime: LevelRuntime): boolean {
  return level.solution.requires.every((flag) => runtime.flags.has(flag));
}

export function objectiveDone(flag: string, runtime: LevelRuntime): boolean {
  return runtime.flags.has(flag);
}
