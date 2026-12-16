// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// happy-dom has no canvas, so Phaser is replaced by tiny drawing stubs. This
// exercises the scene's create/render/scroll/input code paths for every view.
vi.mock("phaser", () => {
  class Graphics {
    setDepth(): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
  }

  class TileSprite {
    setOrigin(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
  }

  class Rectangle {
    input = null;
    setOrigin(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setInteractive(): this {
      return this;
    }
    on(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setSize(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setVisible(): this {
      return this;
    }
  }

  class Text {
    x = 0;
    y = 0;
    width = 40;
    height = 14;
    setOrigin(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    setText(): this {
      return this;
    }
    setColor(): this {
      return this;
    }
    setFontSize(): this {
      return this;
    }
    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }
    setVisible(): this {
      return this;
    }
    setAlpha(): this {
      return this;
    }
    setShadow(): this {
      return this;
    }
    setWordWrapWidth(): this {
      return this;
    }
    setMaxLines(): this {
      return this;
    }
    setScale(): this {
      return this;
    }
  }

  class Container {
    list: unknown[] = [];
    add(child: unknown): this {
      if (Array.isArray(child)) this.list.push(...child);
      else this.list.push(child);
      return this;
    }
    removeAll(): this {
      this.list.length = 0;
      return this;
    }
    setPosition(): this {
      return this;
    }
    destroy(): void {
      this.list.length = 0;
    }
  }

  class Scene {
    add = {
      graphics: () => new Graphics(),
      tileSprite: () => new TileSprite(),
      rectangle: () => new Rectangle(),
      text: () => new Text(),
      container: () => new Container(),
    };
    textures = { exists: () => true };
    time = { delayedCall: () => ({ remove: () => undefined }) };
    scale = { width: 900, height: 640, on: () => undefined, off: () => undefined };
    input = {
      on: () => undefined,
      off: () => undefined,
      keyboard: { on: () => undefined, off: () => undefined, addCapture: () => undefined },
      mouse: { disableContextMenu: () => undefined },
    };
    cameras = { main: { setBackgroundColor: () => undefined } };
    events = { once: () => undefined };
    scene = { pause: () => undefined, resume: () => undefined };

    constructor(_key?: string) {}
  }

  return {
    default: {
      Scene,
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: { Rectangle: class {} },
    },
  };
});

import { GameShell } from "../../shell/GameShell";
import { littleDetectiveGame } from "./index";
import type { LittleDetectiveScene } from "./scene";
import type { DetectiveSession } from "./session";

function makeShell(): GameShell {
  return new GameShell({
    title: littleDetectiveGame.meta.name,
    chips: littleDetectiveGame.meta.hud?.map((chip) => ({
      key: chip.key,
      label: chip.label,
      value: chip.initial,
    })),
    pad: littleDetectiveGame.meta.pad ?? null,
  });
}

describe("little-detective scene", () => {
  it("renders every case view and survives the cheat flow without a canvas", () => {
    expect(littleDetectiveGame.meta.pixelArt).toBe(true);
    const shell = makeShell();
    const game = littleDetectiveGame.create({ shell });
    const scene = game.scenes[0] as LittleDetectiveScene | undefined;
    expect(scene).toBeDefined();
    if (!scene) return;

    scene.create();
    scene.update(0, 16);

    const internals = scene as unknown as {
      session: DetectiveSession;
      openStageByNumber(n: number): void;
      render(): void;
      scrollBy(delta: number): void;
      handleResize(): void;
      activeSuspect: string | null;
      whereDetail: string | null;
      evidenceTab: "stage" | "pairs";
    };

    // Briefing -> hub.
    internals.session.dispatch({ t: "begin" });
    expect(internals.session.state.phase).toBe("play");

    // WHERE: place suspects, verify, pick the supporting clues, mark the room.
    internals.openStageByNumber(1);
    const caseFile = internals.session.caseFile;
    for (const spot of caseFile.map.suspectSpots) {
      internals.session.dispatch({ t: "place-suspect", sid: spot.sid, room: spot.roomId });
    }
    internals.session.dispatch({ t: "check-positions" });
    for (const id of caseFile.map.supportClueIds) {
      internals.session.dispatch({ t: "clue-toggle", cid: id });
    }
    internals.session.dispatch({ t: "map-pick", room: caseFile.map.answerRoom });
    expect(internals.session.state.stages.where.status).toBe("completed");

    // Room detail panel and an active suspect pin.
    internals.whereDetail = caseFile.map.rooms[0]?.id ?? null;
    internals.activeSuspect = caseFile.suspects[0]?.id ?? null;
    internals.render();

    // Unlock everything, then walk the remaining stage views.
    scene.toggleCheat("unlock");
    scene.toggleCheat("whereHints");

    internals.openStageByNumber(2);
    scene.cheatCollect();

    internals.openStageByNumber(3);
    for (const event of caseFile.timelineDisplay) {
      internals.session.dispatch({ t: "timeline-pick", eid: event });
    }
    internals.session.dispatch({ t: "timeline-reset" });
    for (const event of caseFile.timeline.slice().sort((a, b) => a.order - b.order)) {
      internals.session.dispatch({ t: "timeline-pick", eid: event.id });
    }
    internals.session.dispatch({ t: "timeline-submit" });
    expect(internals.session.state.stages.when.status).toBe("completed");

    internals.openStageByNumber(4);
    for (const suspect of caseFile.suspects) {
      for (const q of ["alibi", "whereabouts", "item"] as const) {
        internals.session.dispatch({ t: "who-ask", sid: suspect.id, q });
      }
      internals.session.dispatch({
        t: "who-mark",
        sid: suspect.id,
        mark: suspect.id === caseFile.culpritId ? "suspect" : "cleared",
      });
    }
    expect(internals.session.state.stages.who.status).toBe("completed");

    internals.openStageByNumber(5);
    for (const row of caseFile.grid.rows) {
      for (const col of caseFile.grid.cols) {
        const want = row.id === caseFile.grid.answerRow && col.id === caseFile.grid.answerCol ? "Y" : "N";
        const key = `${row.id}:${col.id}`;
        let guard = 0;
        while ((internals.session.state.gridMarks[key] ?? "?") !== want && guard < 4) {
          internals.session.dispatch({ t: "grid-mark", row: row.id, col: col.id });
          guard += 1;
        }
      }
    }
    internals.session.dispatch({ t: "grid-check" });
    expect(internals.session.state.stages.how.status).toBe("completed");

    internals.openStageByNumber(6);
    for (const link of caseFile.motive.links) {
      internals.session.dispatch({ t: "motive-pick", nid: link.a });
      internals.session.dispatch({ t: "motive-pick", nid: link.b });
    }
    internals.session.dispatch({ t: "motive-check" });
    expect(internals.session.state.stages.why.status).toBe("completed");

    internals.openStageByNumber(7);
    internals.session.dispatch({ t: "final-close", sid: caseFile.culpritId });

    // Evidence board: both tabs, a stage link and a pair link.
    internals.session.dispatch({ t: "open-view", view: "evidence" });
    const first = caseFile.evidence[0];
    const second = caseFile.evidence[1];
    if (first) internals.session.dispatch({ t: "link-stage", eid: first.id, sid: "where" });
    internals.evidenceTab = "pairs";
    internals.render();
    if (first && second) {
      internals.session.dispatch({ t: "link-pair", eid: first.id });
      internals.session.dispatch({ t: "link-pair", eid: second.id });
    }
    internals.render();

    // Hint banner, then the solved-case result screen.
    scene.giveHint();
    scene.cheatSolve();
    expect(internals.session.state.phase).toBe("result");
    expect(internals.session.state.result?.ok).toBe(true);

    internals.scrollBy(240);
    internals.scrollBy(-240);
    internals.handleResize();
    scene.nextLevel();
    scene.restartLevel();
    scene.setPaused(true);
    scene.setPaused(false);
    scene.update(0, 16);

    game.destroy();
    shell.destroy();
  });
});
