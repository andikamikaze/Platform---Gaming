/*
 * Static solvability check for a level: simulate every flag a player could
 * collect (optimistically, assuming codes are found and puzzles solved),
 * run trigger chains to a fixpoint, then assert the solution and every
 * objective are reachable and all cross-references resolve.
 */
import type { LevelDef } from "./types";

function duplicateIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) dupes.add(id);
    seen.add(id);
  }
  return [...dupes];
}

export function validateLevel(level: LevelDef): string[] {
  const problems: string[] = [];
  const reachable = new Set<string>();

  const add = (flag: string): void => {
    reachable.add(flag);
  };

  const apps = level.apps;
  const hasContent: Record<string, boolean> = {
    chat: (apps.chat?.length ?? 0) > 0,
    contacts: (apps.contacts?.length ?? 0) > 0,
    notes: (apps.notes?.length ?? 0) > 0,
    gallery: (apps.gallery?.length ?? 0) > 0,
    calls: (apps.calls?.length ?? 0) > 0,
    files: (apps.files?.length ?? 0) > 0,
    voicemail: (apps.voicemail?.length ?? 0) > 0,
    alarm: (apps.alarm?.length ?? 0) > 0,
    calendar: (apps.calendar?.length ?? 0) > 0,
    browser: (apps.browser?.length ?? 0) > 0,
    location: (apps.location?.length ?? 0) > 0,
    email: (apps.email?.length ?? 0) > 0,
  };
  for (const app of level.homeApps) {
    if (!hasContent[app]) problems.push(`homeApps lists "${app}" but the level has no ${app} content`);
    add(`open:${app}`);
  }

  const contactIds = new Set((apps.contacts ?? []).map((contact) => contact.id));
  for (const id of duplicateIds((apps.contacts ?? []).map((contact) => contact.id))) {
    problems.push(`duplicate contact id "${id}"`);
  }
  for (const id of duplicateIds((apps.chat ?? []).map((thread) => thread.id))) {
    problems.push(`duplicate chat thread id "${id}"`);
  }
  for (const id of duplicateIds((apps.notes ?? []).map((note) => note.id))) {
    problems.push(`duplicate note id "${id}"`);
  }
  for (const id of duplicateIds((apps.gallery ?? []).map((item) => item.id))) {
    problems.push(`duplicate gallery id "${id}"`);
  }
  for (const id of duplicateIds((apps.files ?? []).map((file) => file.id))) {
    problems.push(`duplicate file id "${id}"`);
  }
  for (const id of duplicateIds((apps.voicemail ?? []).map((item) => item.id))) {
    problems.push(`duplicate voicemail id "${id}"`);
  }

  for (const thread of apps.chat ?? []) {
    add(`read:chat:${thread.id}`);
    if (thread.contactId && !contactIds.has(thread.contactId)) {
      problems.push(`chat "${thread.id}" references missing contact "${thread.contactId}"`);
    }
  }
  for (const contact of apps.contacts ?? []) add(`read:contact:${contact.id}`);
  for (const note of apps.notes ?? []) add(`read:note:${note.id}`);
  for (const item of apps.gallery ?? []) {
    if (item.locked) {
      if (!item.locked.hint.trim()) problems.push(`gallery "${item.id}" is locked without a hint`);
      add(`unlock:gallery:${item.id}`);
    }
    add(`view:gallery:${item.id}`);
    for (const hotspot of item.hotspots ?? []) add(`hotspot:${hotspot.id}`);
  }
  if ((apps.calls?.length ?? 0) > 0) add("open:calls");
  if ((apps.alarm?.length ?? 0) > 0) add("open:alarm");
  if ((apps.calendar?.length ?? 0) > 0) add("open:calendar");

  for (const file of apps.files ?? []) {
    if (file.code) {
      if (!file.code.hint.trim()) problems.push(`file "${file.id}" is locked without a hint`);
      add(`unlock:file:${file.id}`);
    }
    if (file.fragments) {
      if (file.fragments.length < 3) problems.push(`file "${file.id}" needs at least 3 fragments`);
    }
    if (file.deleted) add(`restore:file:${file.id}`);
    add(`open:file:${file.id}`);
    for (const flag of file.sets ?? []) add(flag);
  }
  for (const item of apps.voicemail ?? []) {
    if (item.code) {
      if (!item.code.hint.trim()) problems.push(`voicemail "${item.id}" is locked without a hint`);
      add(`unlock:voicemail:${item.id}`);
    }
    add(`hear:voicemail:${item.id}`);
  }
  for (const entry of apps.browser ?? []) {
    add("open:browser");
    add(`read:browser:${entry.id}`);
    for (const flag of entry.sets ?? []) add(flag);
  }
  for (const entry of apps.location ?? []) {
    add("open:location");
    add(`read:location:${entry.id}`);
    for (const flag of entry.sets ?? []) add(flag);
  }
  for (const entry of apps.email ?? []) {
    add("open:email");
    add(`read:email:${entry.id}`);
    for (const flag of entry.sets ?? []) add(flag);
  }

  // Trigger chains: repeat until nothing new can fire.
  let changed = true;
  while (changed) {
    changed = false;
    for (const trigger of level.triggers ?? []) {
      const ready =
        (trigger.whenFlags?.length ?? 0) > 0
          ? (trigger.whenFlags ?? []).every((flag) => reachable.has(flag))
          : trigger.whenFlag
            ? reachable.has(trigger.whenFlag)
            : false;
      if (!ready) continue;
      for (const action of trigger.do) {
        if (action.type !== "set" || reachable.has(action.flag)) continue;
        add(action.flag);
        changed = true;
      }
    }
    for (const round of level.replyRounds ?? []) {
      if (!(round.requires ?? []).every((flag) => reachable.has(flag))) continue;
      if (round.options.length === 0) problems.push(`reply round "${round.id}" has no options`);
      for (const option of round.options) {
        const flag = `reply:${round.id}:${option.id}`;
        if (!reachable.has(flag)) {
          add(flag);
          changed = true;
        }
        for (const set of option.sets ?? []) {
          if (reachable.has(set)) continue;
          add(set);
          changed = true;
        }
      }
    }
  }

  for (const flag of level.solution.requires) {
    if (!reachable.has(flag)) problems.push(`solution needs unreachable flag "${flag}"`);
  }
  for (const objective of level.objectives) {
    if (!reachable.has(objective.flag)) {
      problems.push(`objective "${objective.id}" needs unreachable flag "${objective.flag}"`);
    }
  }
  for (const round of level.replyRounds ?? []) {
    for (const flag of round.requires ?? []) {
      if (!reachable.has(flag)) problems.push(`reply round "${round.id}" needs unreachable flag "${flag}"`);
    }
  }
  for (const entry of level.endings ?? []) {
    if (!reachable.has(entry.whenFlag)) {
      problems.push(`ending override needs unreachable flag "${entry.whenFlag}"`);
    }
  }

  if (level.intro.length === 0) problems.push("level has no intro messages");
  if (level.objectives.length === 0) problems.push("level has no objectives");
  if (level.solution.requires.length === 0) problems.push("level has no solution requirements");
  if (level.hints.length === 0) problems.push("level has no hints");
  return problems;
}
