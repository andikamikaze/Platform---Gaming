// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mountSpy, inputSpy, gameScenes } = vi.hoisted(() => ({
  mountSpy: vi.fn(),
  inputSpy: vi.fn(),
  // Non-empty by default so the Phaser path stays covered; DOM-first games
  // empty this out.
  gameScenes: [{}] as unknown[],
}));

vi.mock("../engine/PhaserHost", () => ({
  PhaserHost: class {
    mount = mountSpy;
    destroy = vi.fn();
    setInputEnabled = inputSpy;
    getDiagnostics = () => null;
  },
}));

vi.mock("../engine/pixel", () => ({ waitForFonts: () => Promise.resolve() }));

vi.mock("../games/registry", () => {
  const game = {
    meta: {
      id: "fake",
      name: "Fake Game",
      category: "casual",
      catLabel: "Casual",
      description: "Fake",
      modes: ["solo"],
      layouts: ["single"],
      maxPlayers: 1,
      hiddenInfo: false,
    },
    create: () => ({
      scenes: gameScenes,
      destroy: () => {},
    }),
  };
  return { GAME_LOADERS: { fake: async () => game } };
});

import { createGamePreview } from "./game-preview";

describe("createGamePreview main menu gate", () => {
  beforeEach(() => {
    localStorage.clear();
    mountSpy.mockClear();
    inputSpy.mockClear();
    gameScenes.splice(0, gameScenes.length, {});
  });

  it("shows the standard menu before mounting Phaser", async () => {
    const preview = await createGamePreview("fake", {});
    expect(preview).not.toBeNull();
    preview!.mount();

    expect(preview!.menuSource).toBe("standard");
    expect(preview!.isMenuOpen()).toBe(true);
    expect(preview!.el.querySelector('[data-overlay="main-menu"]')).not.toBeNull();
    expect(mountSpy).not.toHaveBeenCalled();

    preview!.start();
    expect(preview!.isMenuOpen()).toBe(false);
    expect(mountSpy).toHaveBeenCalledOnce();

    preview!.destroy();
  });

  it("mounts straight away when the menu is disabled", async () => {
    const preview = await createGamePreview("fake", { menu: false });
    preview!.mount();

    expect(preview!.menuSource).toBe("none");
    expect(preview!.isMenuOpen()).toBe(false);
    expect(mountSpy).toHaveBeenCalledOnce();

    preview!.destroy();
  });

  it("skips Phaser for DOM-first games that return no scenes", async () => {
    gameScenes.length = 0;
    const preview = await createGamePreview("fake", { menu: false });
    preview!.mount();

    expect(mountSpy).not.toHaveBeenCalled();

    preview!.destroy();
  });
});
