// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { GameShell } from "../../shell/GameShell";
import { kos404Game } from "./index";
import type { Kos404Game } from "./game";

function mount(): { shell: GameShell; game: Kos404Game; root: HTMLElement } {
  const shell = new GameShell({
    title: kos404Game.meta.name,
    chips: kos404Game.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: null,
  });
  const game = kos404Game.create({ shell }) as Kos404Game;
  const root = shell.viewport.querySelector<HTMLElement>(".kos404-root");
  if (!root) throw new Error("phone root did not mount");
  return { shell, game, root };
}

function button(root: HTMLElement, text: string, selector = "button"): HTMLButtonElement {
  const match = [...root.querySelectorAll<HTMLButtonElement>(selector)].find((node) =>
    (node.textContent ?? "").includes(text),
  );
  if (!match) throw new Error(`button "${text}" not found`);
  return match;
}

function iconButton(root: HTMLElement, label: string): HTMLButtonElement {
  const match = root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!match) throw new Error(`icon button "${label}" not found`);
  return match;
}

describe("kos-404 found phone", () => {
  beforeEach(() => localStorage.clear());

  it("plays level 1: reads evidence, answers the stranger and closes the case", () => {
    const { shell, game, root } = mount();

    // Open the Rani chat from the archive.
    button(root, "Chat", ".kos404-app").click();
    button(root, "Rani", ".kos404-row").click();
    expect(root.textContent).toContain("Di sini.");
    iconButton(root, "Kembali").click();
    iconButton(root, "Kembali").click();

    // Notes and contact detail.
    button(root, "Catatan", ".kos404-app").click();
    button(root, "catatan", ".kos404-row").click();
    expect(root.textContent).toContain("Jangan bangunkan");
    iconButton(root, "Kembali").click();
    iconButton(root, "Kembali").click();

    button(root, "Kontak", ".kos404-app").click();
    button(root, "Kamar 07", ".kos404-row").click();
    expect(root.textContent).toContain("0813 3390 7742");
    iconButton(root, "Kembali").click();
    iconButton(root, "Kembali").click();

    // The stranger now offers a reply that only unlocked with evidence.
    button(root, "Nomor Tak Dikenal", ".kos404-row").click();
    button(root, "Rani berhenti keluar 3 hari lalu").click();
    expect(root.textContent).toContain("Berarti yang membalas bukan Rani");
    iconButton(root, "Kembali").click();

    // Case file completes and the ending opens.
    button(root, "Berkas", ".kos404-dock-btn").click();
    expect(root.textContent).toContain("KASUS SELESAI");
    button(root, "Tutup Kasus").click();
    expect(root.textContent).toContain("Nomor Salah");

    game.destroy();
    shell.destroy();
  });

  it("locks later levels until the previous case is closed", () => {
    const { shell, game, root } = mount();
    button(root, "Daftar Level").click();
    expect(root.textContent).toContain("TERKUNCI");
    const rows = [...root.querySelectorAll<HTMLElement>(".kos404-row")];
    const levelTwo = rows.find((row) => (row.textContent ?? "").includes("Unsent Message"));
    expect(levelTwo?.tagName).not.toBe("BUTTON");
    game.destroy();
    shell.destroy();
  });

  it("autosaves the current case and restores it on remount", () => {
    const first = mount();
    button(first.root, "Chat", ".kos404-app").click();
    button(first.root, "Rani", ".kos404-row").click();
    first.game.destroy();
    first.shell.destroy();

    const second = mount();
    // The reply round only unlocks with read:chat:rani, so seeing it proves
    // the runtime was restored from the save rather than started fresh.
    button(second.root, "Nomor Tak Dikenal", ".kos404-row").click();
    expect(second.root.textContent).toContain("Apa yang kamu temukan?");
    const raw = localStorage.getItem("gamespace.kos404.phone.v1");
    expect(raw).toContain("read:chat:rani");
    second.game.destroy();
    second.shell.destroy();
  });

  it("wipes saved progress and restarts from the first case on new game", () => {
    localStorage.setItem(
      "gamespace.kos404.phone.v1",
      JSON.stringify({ schema: 1, unlocked: 3, done: ["01", "02"] }),
    );
    const { shell, game, root } = mount();
    expect((game.saveState() as { unlocked: number }).unlocked).toBe(3);

    game.newGame();
    const state = game.saveState() as { unlocked: number; done: string[]; current?: unknown };
    expect(state.unlocked).toBe(1);
    expect(state.done).toEqual([]);
    expect(state.current).toBeUndefined();

    const stored = JSON.parse(localStorage.getItem("gamespace.kos404.phone.v1") ?? "{}") as {
      unlocked?: number;
      done?: string[];
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.done).toEqual([]);

    const freshRoot = shell.viewport.querySelector<HTMLElement>(".kos404-root");
    expect(freshRoot).toBeTruthy();
    expect(freshRoot).not.toBe(root);
    game.destroy();
    shell.destroy();
  });

  it("shows the chapter epilogue after the last case of a chapter", () => {
    const done = Array.from({ length: 19 }, (_, index) => String(index + 1).padStart(2, "0"));
    localStorage.setItem(
      "gamespace.kos404.phone.v1",
      JSON.stringify({
        schema: 1,
        unlocked: 20,
        done,
        current: {
          levelId: "20",
          runtime: {
            flags: ["read:note:n404", "view:gallery:pintu", "open:calendar"],
            messages: [],
            answeredRounds: [],
            unread: 0,
          },
        },
      }),
    );
    const { shell, game, root } = mount();
    expect(root.querySelector(".kos404-progress-stats")?.textContent).toContain(
      "selesai di babak 1",
    );
    button(root, "Berkas", ".kos404-dock-btn").click();
    button(root, "Tutup Kasus").click();
    expect(root.querySelector(".kos404-chapter-done")?.textContent).toContain("BABAK 1 SELESAI");
    expect(root.querySelector(".kos404-chapter-done")?.textContent).toContain(
      "penghuni kedelapan",
    );
    game.destroy();
    shell.destroy();
  });
});
