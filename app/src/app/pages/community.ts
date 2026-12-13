import { h } from "../dom";
import { icon } from "../components/icon";
import { pageHeading } from "../components/ui";
import { toast } from "../components/toast";
import {
  connectCommunity,
  type CommunityClient,
  type CommunityComment,
  type CommunityEvent,
  type CommunityGroup,
  type CommunityPost,
  type CommunityUser,
  type NestedBooleanMap,
} from "../../core/community/client";
import { hasFirebaseConfig } from "../../core/firebase/client";
import { playerInitial, profileStore } from "../../core/stores/profile";
import type { CommunityView } from "../router";
import type { PageContext } from "../context";
import type { Page } from "./types";

interface CommunityState {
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

const VIEWS: Array<{ view: CommunityView; label: string; icon: string }> = [
  { view: "feed", label: "Feed", icon: "activity" },
  { view: "communities", label: "Communities", icon: "users" },
  { view: "events", label: "Events", icon: "calendar" },
  { view: "online", label: "Online", icon: "globe" },
  { view: "guidelines", label: "Guidelines", icon: "helpCircle" },
];

const EMPTY_STATE: CommunityState = {
  users: [],
  communities: [],
  members: {},
  posts: [],
  likes: {},
  comments: {},
  events: [],
  rsvps: {},
  guidelines: "",
};

const TONES = ["blue", "green", "amber", "violet", "red"];

function toneFor(seed: string): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return TONES[Math.abs(hash) % TONES.length] ?? "blue";
}

function countMap(map: Record<string, boolean> | undefined): number {
  return Object.keys(map ?? {}).length;
}

function timeAgo(value: number | undefined): string {
  if (!value) return "just now";
  const seconds = Math.max(1, Math.round((Date.now() - value) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function eventDate(value: string | undefined): string {
  if (!value) return "Date TBA";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Date TBA";
  return date.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function avatar(initials: string | undefined, seed: string, size = ""): HTMLElement {
  return h(
    "span",
    { class: `avatar avatar-tone-${toneFor(seed)}${size ? ` avatar-${size}` : ""}`, "aria-hidden": "true" },
    (initials || "G").slice(0, 2).toUpperCase(),
  );
}

export function createCommunityPage(context: PageContext, requestedView: CommunityView | null): Page {
  const state: CommunityState = { ...EMPTY_STATE };
  const main = h("div", { class: "community-main" });
  const stats = h("div", { class: "community-stats" });
  let client: CommunityClient | null = null;
  let unsubscribe: (() => void) | null = null;
  let destroyed = false;
  let view: CommunityView = requestedView ?? "feed";
  let openComments = new Set<string>();

  const viewButtons = new Map<CommunityView, HTMLElement>();

  const communityName = (id: string | undefined): string =>
    state.communities.find((entry) => entry.id === id)?.name ?? "General";
  const isMember = (id: string): boolean => Boolean(state.members[id]?.[client?.uid ?? ""]);
  const isLiked = (postId: string): boolean => Boolean(state.likes[postId]?.[client?.uid ?? ""]);
  const isRsvped = (eventId: string): boolean => Boolean(state.rsvps[eventId]?.[client?.uid ?? ""]);
  const myUid = (): string => client?.uid ?? "";

  function renderStats(): void {
    stats.replaceChildren(
      h("article", { class: "stat-card" }, h("span", { class: "stat-label", text: "Members" }), h("strong", { class: "stat-value", text: String(state.users.length) })),
      h("article", { class: "stat-card" }, h("span", { class: "stat-label", text: "Communities" }), h("strong", { class: "stat-value", text: String(state.communities.length) })),
      h("article", { class: "stat-card" }, h("span", { class: "stat-label", text: "Posts" }), h("strong", { class: "stat-value", text: String(state.posts.length) })),
      h("article", { class: "stat-card" }, h("span", { class: "stat-label", text: "Events" }), h("strong", { class: "stat-value", text: String(state.events.length) })),
    );
  }

  function renderSide(): HTMLElement {
    const communityList = h(
      "div",
      { class: "community-side-list" },
      ...(state.communities.length
        ? state.communities.map((community) =>
            h(
              "button",
              { class: "community-side-item", type: "button", onclick: () => switchView("communities") },
              h("span", { class: `community-badge badge-${community.badgeTone ?? "blue"}`, text: community.badge ?? "G" }),
              h("span", {}, h("strong", { text: community.name ?? "Community" }), h("small", { text: `${countMap(state.members[community.id])} members` })),
            ),
          )
        : [h("p", { class: "community-side-empty", text: "No communities yet." })]),
    );

    return h(
      "aside",
      { class: "community-side" },
      h(
        "nav",
        { class: "community-tabs", "aria-label": "Community views" },
        ...VIEWS.map((entry) => {
          const button = h(
            "button",
            {
              class: `community-tab${entry.view === view ? " active" : ""}`,
              type: "button",
              onclick: () => switchView(entry.view),
            },
            icon(entry.icon),
            entry.label,
          );
          viewButtons.set(entry.view, button);
          return button;
        }),
      ),
      h("p", { class: "eyebrow community-side-caption", text: "COMMUNITIES" }),
      communityList,
    );
  }

  function switchView(next: CommunityView): void {
    view = next;
    for (const [key, button] of viewButtons) button.classList.toggle("active", key === next);
    context.navigate(next === "feed" ? "/community" : `/community/${next}`);
    void render();
  }

  async function render(): Promise<void> {
    if (destroyed) return;
    renderStats();
    main.replaceChildren();
    if (!hasFirebaseConfig()) {
      main.append(
        h(
          "div",
          { class: "page-card community-setup" },
          h("h2", { text: "Community needs Firebase" }),
          h("p", { text: "Isi VITE_FIREBASE_* di .env.local untuk mengaktifkan komunitas, post, dan event." }),
        ),
      );
      return;
    }
    if (!client) {
      main.append(h("p", { class: "community-loading", text: "Menghubungkan ke komunitas..." }));
      return;
    }
    if (view === "feed") main.append(renderFeed());
    else if (view === "communities") main.append(renderCommunities());
    else if (view === "events") main.append(renderEvents());
    else if (view === "online") main.append(renderOnline());
    else main.append(renderGuidelines());
  }

  /* ------------------------------- feed -------------------------------- */

  function renderFeed(): HTMLElement {
    const communitySelect = h(
      "select",
      {},
      ...state.communities.map((community) => h("option", { value: community.id, text: community.name ?? "Community" })),
    );
    const title = h("input", { placeholder: "Post title", maxlength: 80 });
    const body = h("textarea", { placeholder: "What do you want to share?", rows: 3, maxlength: 500 });
    const submit = h(
      "button",
      {
        class: "button button-primary",
        type: "button",
        onclick: () => {
          const communityId = communitySelect.value;
          if (!communityId) return toast("Create or join a community first.", "warning");
          if (!title.value.trim() || !body.value.trim()) return toast("Title and body are required.", "warning");
          void withClient((active) => active.createPost({ communityId, title: title.value.trim(), body: body.value.trim() }));
          title.value = "";
          body.value = "";
        },
      },
      icon("plus"),
      "Share post",
    );

    const posts = [...state.posts].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    return h(
      "div",
      { class: "community-view" },
      h(
        "section",
        { class: "page-card post-composer" },
        h("h2", { text: "Share something" }),
        h("div", { class: "post-composer-fields" }, communitySelect, title, body),
        submit,
      ),
      h(
        "div",
        { class: "post-list" },
        ...(posts.length
          ? posts.map(renderPost)
          : [h("p", { class: "usage-empty", text: "No posts yet. Be the first to share something." })]),
      ),
    );
  }

  function renderPost(post: CommunityPost): HTMLElement {
    const liked = isLiked(post.id);
    const likeCount = countMap(state.likes[post.id]);
    const comments = state.comments[post.id] ?? [];
    const commentsOpen = openComments.has(post.id);
    const commentInput = h("input", { placeholder: "Write a comment", maxlength: 200 });
    const postComments = h(
      "div",
      { class: "post-comments", hidden: !commentsOpen },
      ...comments.map((comment) =>
        h(
          "div",
          { class: "post-comment" },
          avatar(comment.authorInitials, comment.authorUid ?? comment.id, "tiny"),
          h("div", {}, h("strong", { text: comment.authorName ?? "Player" }), h("p", { text: comment.body ?? "" })),
          comment.authorUid === myUid()
            ? h(
                "button",
                { class: "text-action danger", type: "button", onclick: () => void withClient((active) => active.deleteComment(post.id, comment.id)) },
                "Delete",
              )
            : null,
        ),
      ),
      h(
        "div",
        { class: "post-comment-form" },
        commentInput,
        h(
          "button",
          {
            class: "button",
            type: "button",
            onclick: () => {
              if (!commentInput.value.trim()) return;
              void withClient((active) => active.addComment(post.id, commentInput.value.trim()));
              commentInput.value = "";
            },
          },
          "Send",
        ),
      ),
    );

    return h(
      "article",
      { class: "page-card post-card" },
      h(
        "header",
        { class: "post-head" },
        avatar(post.authorInitials, post.authorUid ?? post.id),
        h(
          "div",
          { class: "post-meta" },
          h("strong", { text: post.authorName ?? "Player" }),
          h("span", { text: `${communityName(post.communityId)} · ${timeAgo(post.createdAt)}` }),
        ),
        post.authorUid === myUid()
          ? h("button", { class: "icon-button", type: "button", "aria-label": "Delete post", onclick: () => void withClient((active) => active.deletePost(post.id)) }, icon("trash"))
          : null,
      ),
      h("h3", { text: post.title ?? "" }),
      h("p", { class: "post-body", text: post.body ?? "" }),
      post.tags?.length ? h("div", { class: "game-tags" }, ...post.tags.map((tag) => h("span", { class: "game-tag", text: `#${tag}` }))) : null,
      h(
        "footer",
        { class: "post-actions" },
        h(
          "button",
          { class: `text-action${liked ? " active" : ""}`, type: "button", onclick: () => void withClient((active) => active.toggleLike(post.id)) },
          icon("heart"),
          `${likeCount} likes`,
        ),
        h(
          "button",
          {
            class: "text-action",
            type: "button",
            onclick: () => {
              if (commentsOpen) openComments.delete(post.id);
              else openComments.add(post.id);
              void render();
            },
          },
          icon("messageCircle"),
          `${comments.length} comments`,
        ),
      ),
      postComments,
    );
  }

  /* --------------------------- communities ----------------------------- */

  function renderCommunities(): HTMLElement {
    return h(
      "div",
      { class: "community-view" },
      h(
        "div",
        { class: "community-view-head" },
        h("div", {}, h("h2", { text: "Communities" }), h("p", { text: "Join a group or start your own." })),
        h("button", { class: "button button-primary", type: "button", onclick: openCreateCommunity }, icon("plus"), "New community"),
      ),
      h(
        "div",
        { class: "community-grid" },
        ...(state.communities.length
          ? state.communities.map((community) => {
              const joined = isMember(community.id);
              return h(
                "article",
                { class: "page-card community-card" },
                h("span", { class: `community-badge badge-${community.badgeTone ?? "blue"}`, text: community.badge ?? "G" }),
                h("h3", { text: community.name ?? "Community" }),
                h("p", { text: community.description || "No description yet." }),
                h(
                  "div",
                  { class: "community-card-foot" },
                  h("span", { class: "game-tag", text: community.category ?? "co-op" }),
                  h("span", { class: "game-tag", text: `${countMap(state.members[community.id])} members` }),
                  h(
                    "button",
                    {
                      class: `button${joined ? "" : " button-primary"}`,
                      type: "button",
                      onclick: () => void withClient((active) => active.setMember(community.id, !joined)),
                    },
                    joined ? "Leave" : "Join",
                  ),
                ),
              );
            })
          : [h("p", { class: "usage-empty", text: "No communities yet. Create the first one." })]),
      ),
    );
  }

  function openCreateCommunity(): void {
    const name = h("input", { placeholder: "Community name", maxlength: 40 });
    const description = h("textarea", { placeholder: "What is this community about?", rows: 3, maxlength: 200 });
    const category = h(
      "select",
      {},
      ...["co-op", "competitive", "casual", "board", "party"].map((value) => h("option", { value, text: value })),
    );
    context.dialogs.open({
      eyebrow: "NEW GROUP",
      title: "Create a community",
      body: h("div", { class: "field-group" }, name, description, category),
      actions: [
        {
          label: "Create",
          variant: "primary",
          onClick: () => {
            if (!name.value.trim()) return toast("A community name is required.", "warning");
            void withClient((active) =>
              active.createCommunity({
                name: name.value,
                description: description.value,
                category: category.value,
                badge: name.value.trim().slice(0, 2),
                badgeTone: toneFor(name.value),
              }),
            );
          },
        },
      ],
    });
  }

  /* ------------------------------ events ------------------------------- */

  function renderEvents(): HTMLElement {
    const events = [...state.events].sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? ""));
    return h(
      "div",
      { class: "community-view" },
      h(
        "div",
        { class: "community-view-head" },
        h("div", {}, h("h2", { text: "Events" }), h("p", { text: "Game nights, tournaments and meetups." })),
        h("button", { class: "button button-primary", type: "button", onclick: openCreateEvent }, icon("plus"), "New event"),
      ),
      h(
        "div",
        { class: "event-list" },
        ...(events.length
          ? events.map((event) => {
              const going = isRsvped(event.id);
              return h(
                "article",
                { class: "page-card event-card" },
                h("span", { class: "event-date" }, icon("calendar"), eventDate(event.startsAt)),
                h("h3", { text: event.title ?? "Event" }),
                h("p", { text: event.description || "No description yet." }),
                h(
                  "div",
                  { class: "community-card-foot" },
                  h("span", { class: "game-tag", text: communityName(event.communityId) }),
                  h("span", { class: "game-tag", text: `${countMap(state.rsvps[event.id])} going` }),
                  h(
                    "button",
                    {
                      class: `button${going ? "" : " button-primary"}`,
                      type: "button",
                      onclick: () => void withClient((active) => active.toggleRsvp(event.id)),
                    },
                    going ? "Cancel RSVP" : "RSVP",
                  ),
                ),
              );
            })
          : [h("p", { class: "usage-empty", text: "No events yet. Create the first game night." })]),
      ),
    );
  }

  function openCreateEvent(): void {
    const title = h("input", { placeholder: "Event title", maxlength: 60 });
    const description = h("textarea", { placeholder: "Details", rows: 3, maxlength: 300 });
    const community = h(
      "select",
      {},
      h("option", { value: "", text: "No community" }),
      ...state.communities.map((entry) => h("option", { value: entry.id, text: entry.name ?? "Community" })),
    );
    const startsAt = h("input", { type: "datetime-local" });
    context.dialogs.open({
      eyebrow: "NEW EVENT",
      title: "Create an event",
      body: h("div", { class: "field-group" }, title, description, community, startsAt),
      actions: [
        {
          label: "Create",
          variant: "primary",
          onClick: () => {
            if (!title.value.trim()) return toast("An event title is required.", "warning");
            void withClient((active) =>
              active.createEvent({
                title: title.value,
                description: description.value,
                communityId: community.value,
                startsAt: startsAt.value,
              }),
            );
          },
        },
      ],
    });
  }

  /* ------------------------------ online ------------------------------- */

  function renderOnline(): HTMLElement {
    const online = state.users.filter((user) => user.online).sort((a, b) => (b.lastSeen ?? 0) - (a.lastSeen ?? 0));
    return h(
      "div",
      { class: "community-view" },
      h("div", { class: "community-view-head" }, h("div", {}, h("h2", { text: "Online now" }), h("p", { text: "Players active in the community." }))),
      h(
        "div",
        { class: "community-grid" },
        ...(online.length
          ? online.map((user) =>
              h(
                "article",
                { class: "page-card online-card" },
                avatar(user.initials, user.id),
                h("div", {}, h("strong", { text: user.name ?? "Player" }), h("small", { text: `Seen ${timeAgo(user.lastSeen)}` })),
                h("span", { class: "status-dot" }),
              ),
            )
          : [h("p", { class: "usage-empty", text: "Nobody is online right now." })]),
      ),
    );
  }

  /* ---------------------------- guidelines ----------------------------- */

  function renderGuidelines(): HTMLElement {
    return h(
      "div",
      { class: "community-view" },
      h("div", { class: "community-view-head" }, h("div", {}, h("h2", { text: "Community guidelines" }), h("p", { text: "Published by the moderators." }))),
      h(
        "article",
        { class: "page-card community-guidelines" },
        h("p", {
          text:
            state.guidelines ||
            "No guidelines have been published by the moderators yet.",
        }),
      ),
    );
  }

  /* ----------------------------- plumbing ------------------------------ */

  async function withClient(action: (active: CommunityClient) => Promise<unknown>): Promise<void> {
    if (!client) return;
    try {
      await action(client);
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), "error");
    }
  }

  async function boot(): Promise<void> {
    if (!hasFirebaseConfig()) {
      await render();
      return;
    }
    try {
      client = await connectCommunity({
        name: profileStore.getState().name || "Guest",
        initials: playerInitial(),
        color: "blue",
      });
      if (destroyed) {
        void client.disconnect();
        return;
      }
      unsubscribe = client.subscribe({
        onUsers: (users) => {
          state.users = users;
          void render();
        },
        onCommunities: (communities) => {
          state.communities = communities;
          void render();
        },
        onMembers: (members) => {
          state.members = members;
          void render();
        },
        onPosts: (posts) => {
          state.posts = posts;
          void render();
        },
        onLikes: (likes) => {
          state.likes = likes;
          void render();
        },
        onComments: (comments) => {
          state.comments = comments;
          void render();
        },
        onEvents: (events) => {
          state.events = events;
          void render();
        },
        onRsvps: (rsvps) => {
          state.rsvps = rsvps;
          void render();
        },
        onGuidelines: (guidelines) => {
          state.guidelines = guidelines;
          void render();
        },
        onError: (error, key) => {
          console.error(`[community] ${key}`, error);
          toast(`Community ${key} failed to load.`, "error");
        },
      });
    } catch (error) {
      console.error(error);
      toast(error instanceof Error ? error.message : String(error), "error");
    }
    await render();
  }

  const side = renderSide();
  const el = h(
    "section",
    { class: "page-view community-page" },
    pageHeading("COMMUNITY", "Community", "Meet players, share posts, and join game nights."),
    stats,
    h("div", { class: "community-layout" }, side, main),
  );

  void boot();

  return {
    el,
    destroy() {
      destroyed = true;
      unsubscribe?.();
      if (client) void client.disconnect();
      client = null;
    },
  };
}
