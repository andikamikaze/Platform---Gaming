/*
 * Firestore rejects nested arrays (a board is an array of rows), so room
 * payloads travel as JSON text. Decoding also accepts plain objects written
 * by older builds, which keeps existing rooms readable.
 */

export function encodeRoomValue(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export function decodeRoomValue<T>(value: unknown): T | null {
  if (typeof value !== "string") return (value as T) ?? null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}
