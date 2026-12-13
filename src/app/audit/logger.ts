import type { AuditLogLine, AuditLogScope, CheckStatus } from "./types";

/** Keep persisted logs small: enough context, bounded localStorage growth. */
export const MAX_LOG_LINES = 60;

export interface AuditLogger {
  readonly lines: AuditLogLine[];
  add(scope: AuditLogScope, text: string, status?: CheckStatus): void;
  clear(): void;
}

export function formatLogLine(line: AuditLogLine): string {
  const tag = line.status ? `${line.scope}:${line.status}` : line.scope;
  return `[${tag}] ${line.text}`;
}

/**
 * Collects one card run's log. The callback fires per line so the UI can
 * stream results while checks are still running.
 */
export function createAuditLog(
  onLine?: (line: AuditLogLine) => void,
  seed: readonly AuditLogLine[] = [],
): AuditLogger {
  const lines: AuditLogLine[] = [...seed].slice(-MAX_LOG_LINES);
  return {
    lines,
    add(scope, text, status) {
      const line: AuditLogLine = { at: Date.now(), scope, text, ...(status ? { status } : {}) };
      lines.push(line);
      if (lines.length > MAX_LOG_LINES) lines.splice(0, lines.length - MAX_LOG_LINES);
      onLine?.(line);
    },
    clear() {
      lines.length = 0;
    },
  };
}
