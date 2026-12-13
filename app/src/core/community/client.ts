import {
  get,
  onDisconnect,
  onValue,
  push,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
  type Database,
} from "firebase/database";
import { ensureSignedIn, getFirebaseServices } from "../firebase/client";

export interface CommunityUser {
  id: string;
  name?: string;
  initials?: string;
  color?: string;
  online?: boolean;
  lastSeen?: number;
  joinedAt?: number;
}

export interface CommunityGroup {
  id: string;
  name?: string;
  description?: string;
  category?: string;
  badge?: string;
  badgeTone?: string;
  createdBy?: string;
}

export interface CommunityPost {
  id: string;
  communityId?: string;
  authorUid?: string;
  authorName?: string;
  authorInitials?: string;
  title?: string;
  body?: string;
  tags?: string[];
  createdAt?: number;
}

export interface CommunityComment {
  id: string;
  authorUid?: string;
  authorName?: string;
  authorInitials?: string;
  body?: string;
  createdAt?: number;
}

export interface CommunityEvent {
  id: string;
  title?: string;
  description?: string;
  communityId?: string;
  startsAt?: string;
  createdBy?: string;
}

export type BooleanMap = Record<string, boolean>;
export type NestedBooleanMap = Record<string, BooleanMap>;

export interface CommunityCollections {
  users: CommunityUser[];
  communities: CommunityGroup[];
  members: NestedBooleanMap;
  posts: CommunityPost[];
  likes: NestedBooleanMap;
  comments: Record<string, CommunityComment[]>;
  events: CommunityEvent[];
  rsvps: NestedBooleanMap;
  guidelines: string;
}

export type CommunityHandlerKey =
  | "onUsers"
  | "onCommunities"
  | "onMembers"
  | "onPosts"
  | "onLikes"
  | "onComments"
  | "onEvents"
  | "onRsvps";

export interface CommunityHandlers {
  onUsers?(value: CommunityUser[]): void;
  onCommunities?(value: CommunityGroup[]): void;
  onMembers?(value: NestedBooleanMap): void;
  onPosts?(value: CommunityPost[]): void;
  onLikes?(value: NestedBooleanMap): void;
  onComments?(value: Record<string, CommunityComment[]>): void;
  onEvents?(value: CommunityEvent[]): void;
  onRsvps?(value: NestedBooleanMap): void;
  onGuidelines?(value: string): void;
  onError?(error: Error, key: string): void;
}

export interface CommunityClient {
  uid: string;
  subscribe(handlers: CommunityHandlers): () => void;
  setOnline(online: boolean): Promise<void>;
  disconnect(): Promise<void>;
  setMember(communityId: string, joined: boolean): Promise<void>;
  createPost(input: { communityId: string; title: string; body: string; tags?: string[] }): Promise<string | null>;
  deletePost(postId: string): Promise<void>;
  toggleLike(postId: string): Promise<void>;
  addComment(postId: string, body: string): Promise<void>;
  deleteComment(postId: string, commentId: string): Promise<void>;
  toggleRsvp(eventId: string): Promise<void>;
  createCommunity(input: { name: string; description?: string; category?: string; badge?: string; badgeTone?: string }): Promise<string | null>;
  createEvent(input: { title: string; description?: string; communityId?: string; startsAt: string }): Promise<string | null>;
}

function listFrom<T extends object>(value: unknown): Array<T & { id: string }> {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value as Record<string, T>).map(([id, item]) => ({ ...(item ?? ({} as T)), id }));
}

function nestedBooleans(value: unknown): NestedBooleanMap {
  if (!value || typeof value !== "object") return {};
  const out: NestedBooleanMap = {};
  for (const [key, item] of Object.entries(value as Record<string, BooleanMap>)) out[key] = { ...(item ?? {}) };
  return out;
}

function commentsByPost(value: unknown): Record<string, CommunityComment[]> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, CommunityComment[]> = {};
  for (const [postId, comments] of Object.entries(value as Record<string, Record<string, Omit<CommunityComment, "id">>>)) {
    out[postId] = listFrom<Omit<CommunityComment, "id">>(comments);
  }
  return out;
}

let communityPromise: Promise<CommunityClient> | null = null;

/**
 * Port of the legacy community client: same RTDB data model under
 * `community/`, same anonymous uid as rooms, all subscriptions live.
 */
export async function connectCommunity(identity: {
  name: string;
  initials: string;
  color: string;
}): Promise<CommunityClient> {
  if (communityPromise) return communityPromise;
  communityPromise = (async () => {
    const services = getFirebaseServices();
    const user = await ensureSignedIn();
    const db: Database = services.database;
    const uid = user.uid;
    const path = (...segments: string[]) => ref(db, ["community", ...segments].join("/"));
    const refs = {
      users: path("users"),
      communities: path("communities"),
      members: path("members"),
      posts: path("posts"),
      likes: path("likes"),
      comments: path("comments"),
      events: path("events"),
      rsvps: path("rsvps"),
      guidelines: path("content", "guidelines"),
    };
    const userRef = path("users", uid);
    const { name, initials, color } = identity;

    const client: CommunityClient = {
      uid,
      subscribe(handlers) {
        const stops: Array<() => void> = [];
        const listen = <T>(key: CommunityHandlerKey, target: ReturnType<typeof ref>, map: (value: unknown) => T): void => {
          const handler = handlers[key] as ((value: T) => void) | undefined;
          if (!handler) return;
          stops.push(
            onValue(
              target,
              (snapshot) => handler(map(snapshot.val())),
              (error) => handlers.onError?.(error, key),
            ),
          );
        };
        listen("onUsers", refs.users, (value) => listFrom<Omit<CommunityUser, "id">>(value));
        listen("onCommunities", refs.communities, (value) => listFrom<Omit<CommunityGroup, "id">>(value));
        listen("onMembers", refs.members, nestedBooleans);
        listen("onPosts", refs.posts, (value) => listFrom<Omit<CommunityPost, "id">>(value));
        listen("onLikes", refs.likes, nestedBooleans);
        listen("onComments", refs.comments, commentsByPost);
        listen("onEvents", refs.events, (value) => listFrom<Omit<CommunityEvent, "id">>(value));
        listen("onRsvps", refs.rsvps, nestedBooleans);
        if (handlers.onGuidelines) {
          stops.push(
            onValue(
              refs.guidelines,
              (snapshot) => handlers.onGuidelines?.(String(snapshot.val() ?? "")),
              (error) => handlers.onError?.(error, "onGuidelines"),
            ),
          );
        }
        return () => stops.forEach((stop) => stop());
      },

      async setOnline(online) {
        await update(userRef, { online: Boolean(online), lastSeen: serverTimestamp() });
      },

      async disconnect() {
        try {
          await onDisconnect(userRef).cancel();
        } catch {
          /* already gone */
        }
        await client.setOnline(false);
      },

      async setMember(communityId, joined) {
        const target = path("members", communityId, uid);
        if (joined) await set(target, true);
        else await remove(target);
      },

      async createPost({ communityId, title, body, tags = [] }) {
        const node = push(refs.posts, {
          communityId,
          authorUid: uid,
          authorName: name,
          authorInitials: initials,
          title,
          body,
          tags,
          createdAt: serverTimestamp(),
        });
        await node;
        return node.key;
      },

      async deletePost(postId) {
        const target = path("posts", postId);
        const snapshot = await get(target);
        if ((snapshot.val() as CommunityPost | null)?.authorUid !== uid) {
          throw new Error("You can only delete your own posts.");
        }
        await remove(target);
      },

      async toggleLike(postId) {
        const target = path("likes", postId, uid);
        const snapshot = await get(target);
        if (snapshot.exists()) await remove(target);
        else await set(target, true);
      },

      async addComment(postId, body) {
        await push(path("comments", postId), {
          authorUid: uid,
          authorName: name,
          authorInitials: initials,
          body,
          createdAt: serverTimestamp(),
        });
      },

      async deleteComment(postId, commentId) {
        const target = path("comments", postId, commentId);
        const snapshot = await get(target);
        if ((snapshot.val() as CommunityComment | null)?.authorUid !== uid) {
          throw new Error("You can only delete your own comments.");
        }
        await remove(target);
      },

      async toggleRsvp(eventId) {
        const target = path("rsvps", eventId, uid);
        const snapshot = await get(target);
        if (snapshot.exists()) await remove(target);
        else await set(target, true);
      },

      async createCommunity({ name, description = "", category = "co-op", badge = "G", badgeTone = "blue" }) {
        const clean = name.trim();
        if (!clean) throw new Error("A community name is required.");
        const node = push(refs.communities, {
          name: clean,
          description: description.trim(),
          category,
          badge: badge.trim().slice(0, 3).toUpperCase() || "G",
          badgeTone,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
        await client.setMember(node.key ?? "", true);
        return node.key;
      },

      async createEvent({ title, description = "", communityId = "", startsAt }) {
        const clean = title.trim();
        const date = new Date(startsAt);
        if (!clean) throw new Error("An event title is required.");
        if (!Number.isFinite(date.getTime())) throw new Error("Choose a valid date and time.");
        const node = push(refs.events, {
          title: clean,
          description: description.trim(),
          communityId,
          startsAt: date.toISOString(),
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
        await set(path("rsvps", node.key ?? "", uid), true);
        return node.key;
      },
    };

    const snapshot = await get(userRef);
    const patch: Record<string, unknown> = { name, initials, color, online: true, lastSeen: serverTimestamp() };
    if (!snapshot.exists()) patch.joinedAt = serverTimestamp();
    await update(userRef, patch);
    await onDisconnect(userRef).update({ online: false, lastSeen: serverTimestamp() });
    return client;
  })().catch((error: unknown) => {
    communityPromise = null;
    throw error;
  });
  return communityPromise;
}
