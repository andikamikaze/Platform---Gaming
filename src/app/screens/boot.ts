import { h } from "../dom";
import { icon } from "../components/icon";
import { prefersReducedMotion } from "../../core/stores/settings";

const SEGMENTS = 20;

/** Full-screen boot splash with a segmented progress bar and a skip path. */
export class BootScreen {
  private readonly el: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly percent: HTMLElement;
  private readonly segments: HTMLElement[] = [];
  private timer = 0;
  private resolveRun: (() => void) | null = null;
  private progress = 0;
  private finished = false;

  constructor() {
    this.bar = h("div", {
      class: "boot-progress",
      role: "progressbar",
      "aria-label": "Boot progress",
      "aria-valuemin": "0",
      "aria-valuemax": "100",
      "aria-valuenow": "0",
    });
    for (let index = 0; index < SEGMENTS; index += 1) {
      const segment = h("span", { class: "boot-segment" });
      this.segments.push(segment);
      this.bar.append(segment);
    }
    this.percent = h("span", { class: "boot-percent", text: "0%" });

    this.el = h(
      "div",
      { class: "boot-screen", role: "dialog", "aria-modal": "true", "aria-label": "Booting Game Space" },
      h(
        "div",
        { class: "boot-sky", "aria-hidden": "true" },
        h("span", { class: "boot-stars" }),
        h("span", { class: "boot-moon" }),
        h("span", { class: "boot-rocket" }, icon("rocket")),
        h("span", { class: "boot-skyline" }),
      ),
      h(
        "div",
        { class: "boot-content" },
        h(
          "div",
          { class: "boot-monitor", "aria-hidden": "true" },
          h("div", { class: "boot-monitor-screen" }, icon("gamepad2")),
          h(
            "div",
            { class: "boot-monitor-base" },
            h("span", { class: "boot-floppy" }),
            h("span", { class: "boot-led" }),
          ),
        ),
        h("h1", { class: "boot-wordmark" }, "GAME ", h("span", { text: "SPACE" })),
        h("p", { class: "boot-tagline", text: "PLAY \u00b7 DISCOVER \u00b7 ENJOY" }),
        h(
          "div",
          { class: "boot-progress-panel" },
          h("p", { class: "boot-message", role: "status", "aria-live": "polite", text: "Booting Game Space..." }),
          h("div", { class: "boot-progress-row" }, this.bar, this.percent),
          h(
            "button",
            { class: "boot-skip button", type: "button", onclick: () => this.skip() },
            "Skip",
          ),
        ),
      ),
    );
  }

  mount(parent: HTMLElement = document.body): void {
    parent.append(this.el);
    document.addEventListener("keydown", this.onKeydown);
    this.el.querySelector<HTMLButtonElement>(".boot-skip")?.focus();
  }

  private readonly onKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Tab") {
      event.preventDefault();
      this.el.querySelector<HTMLButtonElement>(".boot-skip")?.focus();
      return;
    }
    this.skip();
  };

  run(): Promise<void> {
    if (this.finished) return Promise.resolve();
    return new Promise((resolve) => {
      this.resolveRun = resolve;
      const reduced = prefersReducedMotion();
      const duration = reduced ? 260 : 1400;
      const stepTime = Math.max(20, Math.round(duration / SEGMENTS));
      this.timer = window.setInterval(() => {
        this.setProgress(this.progress + 100 / SEGMENTS);
        if (this.progress >= 100) {
          window.clearInterval(this.timer);
          window.setTimeout(() => this.finish(), reduced ? 0 : 180);
        }
      }, stepTime);
    });
  }

  private setProgress(value: number): void {
    this.progress = Math.min(100, Math.round(value));
    const filled = Math.round((this.progress / 100) * SEGMENTS);
    this.segments.forEach((segment, index) => segment.classList.toggle("is-on", index < filled));
    this.bar.setAttribute("aria-valuenow", String(this.progress));
    this.percent.textContent = `${this.progress}%`;
  }

  skip(): void {
    if (this.finished) return;
    this.setProgress(100);
    this.finish();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    window.clearInterval(this.timer);
    document.removeEventListener("keydown", this.onKeydown);
    this.el.classList.add("is-done");
    const done = (): void => {
      this.el.remove();
      this.resolveRun?.();
      this.resolveRun = null;
    };
    if (prefersReducedMotion()) done();
    else window.setTimeout(done, 140);
  }

  destroy(): void {
    window.clearInterval(this.timer);
    document.removeEventListener("keydown", this.onKeydown);
    this.el.remove();
    this.resolveRun?.();
    this.resolveRun = null;
    this.finished = true;
  }
}
