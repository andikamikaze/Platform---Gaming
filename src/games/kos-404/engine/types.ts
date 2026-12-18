/*
 * Content model for Kos 404 found-phone investigations. Levels are pure data:
 * apps, messages, evidence flags and reply rounds. The runtime in runtime.ts
 * interprets them, and validate.ts proves each level is solvable.
 */

export type AppId =
  | "chat"
  | "contacts"
  | "notes"
  | "gallery"
  | "calls"
  | "files"
  | "voicemail"
  | "alarm"
  | "calendar"
  | "browser"
  | "location"
  | "email";

export interface ChatMessage {
  id: string;
  from: "me" | "them" | "system";
  text: string;
  time?: string;
  /** Group chats: who wrote the message. */
  sender?: string;
}

export interface Contact {
  id: string;
  name: string;
  number: string;
  note?: string;
}

export interface ChatThread {
  id: string;
  name: string;
  contactId?: string;
  day?: string;
  /** Group threads show the sender above each incoming bubble. */
  group?: boolean;
  /** Archived threads stay hidden behind the archive toggle. */
  archived?: boolean;
  /** Shows a "typing" line under the log without sending anything. */
  typing?: boolean;
  messages: ChatMessage[];
}

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  date?: string;
  /** Old versions, newest last, shown as an expandable history. */
  history?: string[];
  /** Renders the body mirrored until the player flips it. */
  mirror?: boolean;
}

export interface Hotspot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  caption?: string;
}

export interface GalleryItem {
  id: string;
  title: string;
  date: string;
  /** Key into the placeholder pixel-art catalogue in ui/widgets.ts. */
  art: string;
  caption?: string;
  hotspots?: Hotspot[];
  /** Hidden album: needs a code before the photo is visible. */
  locked?: { code: string; hint: string };
}

export interface CallEntry {
  id: string;
  name: string;
  number?: string;
  kind: "missed" | "incoming" | "outgoing";
  time: string;
  day?: string;
  duration?: string;
}

export interface FileItem {
  id: string;
  name: string;
  kind: "audio" | "text" | "image" | "system";
  size?: string;
  body?: string;
  /** Locked files ask for a code before their body is readable. */
  code?: { value: string; hint: string };
  /** When present, opening the file starts the fragment reconstruction puzzle. */
  fragments?: string[];
  /** Sits in Recently Deleted until restored. */
  deleted?: boolean;
  /** Extra evidence flag granted once the file is read. */
  sets?: string[];
}

export interface VoicemailItem {
  id: string;
  from: string;
  duration: string;
  lines: string[];
  code?: { value: string; hint: string };
}

export interface AlarmItem {
  id: string;
  time: string;
  label: string;
  enabled: boolean;
}

export interface CalendarItem {
  id: string;
  date: string;
  time?: string;
  title: string;
  body?: string;
}

export interface BrowserEntry {
  id: string;
  time: string;
  title: string;
  url?: string;
  sets?: string[];
}

export interface LocationEntry {
  id: string;
  time: string;
  place: string;
  note?: string;
  sets?: string[];
}

export interface EmailItem {
  id: string;
  from: string;
  subject: string;
  date: string;
  body: string;
  sets?: string[];
}

export interface LevelApps {
  chat?: ChatThread[];
  contacts?: Contact[];
  notes?: NoteItem[];
  gallery?: GalleryItem[];
  calls?: CallEntry[];
  files?: FileItem[];
  voicemail?: VoicemailItem[];
  alarm?: AlarmItem[];
  calendar?: CalendarItem[];
  browser?: BrowserEntry[];
  location?: LocationEntry[];
  email?: EmailItem[];
}

export interface Objective {
  id: string;
  text: string;
  /** Objective is done once this evidence flag is set. */
  flag: string;
}

export interface EvidenceDef {
  flag: string;
  label: string;
}

export type TriggerAction =
  | { type: "set"; flag: string }
  | { type: "message"; text: string; id?: string }
  | { type: "notify"; text: string };

export interface LevelTrigger {
  /** Fires once, the first time this flag becomes set. */
  whenFlag?: string;
  /** Or fires once all of these flags are set (checked on every change). */
  whenFlags?: string[];
  do: TriggerAction[];
}

export interface ReplyOption {
  id: string;
  text: string;
  sets?: string[];
  response?: ChatMessage[];
}

export interface ReplyRound {
  id: string;
  prompt?: string;
  /** Round only appears once all these flags are set. */
  requires?: string[];
  options: ReplyOption[];
}

export interface Stranger {
  name: string;
  number: string;
}

export interface EndingDef {
  title: string;
  body: string;
}

export interface LevelDef {
  id: string;
  number: number;
  chapter: number;
  title: string;
  hook: string;
  owner: { name: string; number: string };
  stranger: Stranger;
  intro: ChatMessage[];
  apps: LevelApps;
  homeApps: AppId[];
  /** Per-level app names, for a phone that was "updated" (System Update). */
  labels?: Partial<Record<AppId, string>>;
  objectives: Objective[];
  evidence?: EvidenceDef[];
  triggers?: LevelTrigger[];
  replyRounds?: ReplyRound[];
  solution: { requires: string[] };
  ending: EndingDef;
  /** Alternative endings, checked in order against evidence flags. */
  endings?: { whenFlag: string; ending: EndingDef }[];
  /** Shown on the last level of a chapter once every level in it is done. */
  chapterEnding?: string;
  hints: string[];
}
