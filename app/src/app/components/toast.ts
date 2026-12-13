import { h } from "../dom";

export type ToastKind = "" | "success" | "warning" | "error";

let region: HTMLElement | null = null;

function ensureRegion(): HTMLElement {
  if (region?.isConnected) return region;
  region = h("div", { class: "toast-region", "aria-live": "polite", "aria-atomic": "true" });
  document.body.append(region);
  return region;
}

export function toast(message: string, kind: ToastKind = ""): void {
  const node = h("div", { class: `toast-message${kind ? ` ${kind}` : ""}`, text: message });
  ensureRegion().append(node);
  window.setTimeout(() => node.remove(), 3400);
}
