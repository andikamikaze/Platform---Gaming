// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { GamePreview } from "../game-preview";
import { PreviewPool } from "./preview-pool";

type FakePreview = GamePreview & {
  mount: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
};

function fakePreview(id: string): FakePreview {
  const el = document.createElement("div");
  el.dataset.game = id;
  return {
    id,
    el,
    mount: vi.fn(),
    destroy: vi.fn(() => el.remove()),
  } as unknown as FakePreview;
}

function mountBox(): HTMLElement {
  const container = document.createElement("div");
  document.body.append(container);
  return container;
}

describe("preview pool", () => {
  it("mounts a preview into the card container", async () => {
    const preview = fakePreview("snake");
    const pool = new PreviewPool({ max: 2, create: async () => preview });
    const container = mountBox();

    const acquired = await pool.acquire("snake", container);
    expect(acquired).toBe(preview);
    expect(preview.mount).toHaveBeenCalledOnce();
    expect(container.contains(preview.el)).toBe(true);
    expect(pool.size()).toBe(1);
  });

  it("refuses a seventh preview when six are live", async () => {
    const created: string[] = [];
    const pool = new PreviewPool({
      max: 2,
      create: async (id) => {
        created.push(id);
        return fakePreview(id);
      },
    });

    expect(await pool.acquire("a", mountBox())).not.toBeNull();
    expect(await pool.acquire("b", mountBox())).not.toBeNull();
    expect(await pool.acquire("c", mountBox())).toBeNull();
    expect(created).toEqual(["a", "b"]);
  });

  it("releases a slot and destroys the preview", async () => {
    const preview = fakePreview("chess");
    const pool = new PreviewPool({ max: 1, create: async () => preview });
    const container = mountBox();
    await pool.acquire("chess", container);

    pool.release("chess");
    expect(preview.destroy).toHaveBeenCalledOnce();
    expect(container.childElementCount).toBe(0);
    expect(pool.hasCapacity()).toBe(true);
    expect(await pool.acquire("chess", container)).toBe(preview);
  });

  it("dedupes concurrent acquires of the same game", async () => {
    const create = vi.fn(async (id: string) => fakePreview(id));
    const pool = new PreviewPool({ max: 2, create });

    const [first, second] = await Promise.all([pool.acquire("pong", mountBox()), pool.acquire("pong", mountBox())]);
    expect(create).toHaveBeenCalledOnce();
    expect(first).toBe(second);
  });

  it("keeps the slot free when a game has no loader", async () => {
    const pool = new PreviewPool({ max: 1, create: async () => null });
    expect(await pool.acquire("missing", mountBox())).toBeNull();
    expect(pool.hasCapacity()).toBe(true);
    expect(pool.size()).toBe(0);
  });

  it("destroys a preview that lost the race for the last slot", async () => {
    const resolvers: Array<(preview: GamePreview | null) => void> = [];
    const previews: FakePreview[] = [];
    const pool = new PreviewPool({
      max: 1,
      create: (id) =>
        new Promise((resolve) => {
          previews.push(fakePreview(id));
          resolvers.push(resolve);
        }),
    });

    const first = pool.acquire("a", mountBox());
    const second = pool.acquire("b", mountBox());
    resolvers[0]?.(previews[0] ?? null);
    expect(await first).toBe(previews[0]);
    resolvers[1]?.(previews[1] ?? null);
    expect(await second).toBeNull();
    expect(previews[1]?.destroy).toHaveBeenCalledOnce();
  });

  it("releases everything at once", async () => {
    const pool = new PreviewPool({ max: 3, create: async (id) => fakePreview(id) });
    for (const id of ["a", "b", "c"]) await pool.acquire(id, mountBox());
    pool.releaseAll();
    expect(pool.size()).toBe(0);
  });
});
