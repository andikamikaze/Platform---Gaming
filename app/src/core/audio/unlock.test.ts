// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAudioContext, resetAudioUnlockForTests, resumeAudioOnGesture } from "./unlock";

class FakeAudioContext {
  state: "suspended" | "running" | "closed" = "suspended";
  resumed = 0;

  async resume(): Promise<void> {
    this.resumed += 1;
    this.state = "running";
  }

  close(): void {
    this.state = "closed";
  }
}

beforeEach(() => {
  vi.stubGlobal("AudioContext", FakeAudioContext);
  resetAudioUnlockForTests();
});

afterEach(() => {
  resetAudioUnlockForTests();
  vi.unstubAllGlobals();
});

describe("audio unlock", () => {
  it("creates a context when the browser supports it", () => {
    expect(createAudioContext()).toBeInstanceOf(FakeAudioContext);
  });

  it("returns null when the browser has no AudioContext", () => {
    vi.stubGlobal("AudioContext", undefined);
    expect(createAudioContext()).toBeNull();
  });

  it("resumes on the first gesture and then stops listening", () => {
    const context = createAudioContext() as unknown as FakeAudioContext;
    document.dispatchEvent(new Event("pointerdown"));
    expect(context.resumed).toBe(1);

    document.dispatchEvent(new Event("pointerdown"));
    expect(context.resumed).toBe(1);
  });

  it("keeps listening while the context stays suspended", () => {
    const context = createAudioContext() as unknown as FakeAudioContext;
    const resume = vi.spyOn(context, "resume").mockRejectedValue(new Error("blocked"));

    document.dispatchEvent(new Event("keydown"));
    document.dispatchEvent(new Event("keydown"));
    expect(resume).toHaveBeenCalledTimes(2);
  });

  it("stops tracking contexts the game closed", () => {
    const context = createAudioContext() as unknown as FakeAudioContext;
    context.close();

    // A closed context must not keep the gesture listeners alive forever.
    document.dispatchEvent(new Event("pointerdown"));
    document.dispatchEvent(new Event("pointerdown"));
    expect(context.resumed).toBe(0);
  });

  it("tracks game-owned contexts created elsewhere", () => {
    const own = new FakeAudioContext() as unknown as AudioContext;
    resumeAudioOnGesture(own);
    document.dispatchEvent(new Event("touchstart"));
    expect((own as unknown as FakeAudioContext).state).toBe("running");
  });
});
