import type { AppShell } from "./shell/AppShell";
import type { DialogHost } from "./components/dialog";

/** Shared services every page receives from the router. */
export interface PageContext {
  navigate(path: string): void;
  dialogs: DialogHost;
  shell: AppShell;
}
