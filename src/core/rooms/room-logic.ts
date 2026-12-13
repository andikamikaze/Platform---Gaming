import { MAX_SEATS, type RoomData, type RoomPlayer, type SeatIndex } from "./types";

export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 6;
export const PRESENCE_TIMEOUT_MS = 60_000;
export const HEARTBEAT_MS = 20_000;

export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, ROOM_CODE_LENGTH);
}

export function isValidRoomCode(code: string): boolean {
  return new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`).test(code);
}

/** Injectable RNG keeps this testable; room codes are not level data. */
export function makeRoomCode(random: () => number = Math.random): string {
  let code = "";
  for (let position = 0; position < ROOM_CODE_LENGTH; position += 1) {
    const index = Math.floor(random() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[index] ?? ROOM_CODE_ALPHABET[0] ?? "A";
  }
  return code;
}

export function clampMaxPlayers(value: number): number {
  return Math.max(1, Math.min(MAX_SEATS, Math.trunc(value)));
}

/** Players seen within the presence window, ordered by seat. */
export function activePlayers(players: Record<string, RoomPlayer> | undefined, now = Date.now()): RoomPlayer[] {
  return Object.values(players ?? {})
    .filter((player) => now - player.lastSeen <= PRESENCE_TIMEOUT_MS)
    .sort((a, b) => a.seat - b.seat);
}

export function nextFreeSeat(
  players: Record<string, RoomPlayer>,
  now = Date.now(),
): SeatIndex | null {
  // Stale players lose their seat so a disconnected player can be replaced.
  const used = new Set(activePlayers(players, now).map((player) => player.seat));
  for (let seat = 0; seat < MAX_SEATS; seat += 1) {
    const candidate = seat as SeatIndex;
    if (!used.has(candidate)) return candidate;
  }
  return null;
}

export interface JoinCheck {
  ok: boolean;
  reason?: string;
  seat?: SeatIndex;
}

export function checkJoin(room: RoomData | null, uid: string, now = Date.now()): JoinCheck {
  if (!room) return { ok: false, reason: "Room tidak ditemukan." };
  if (room.status === "closed") return { ok: false, reason: "Room sudah ditutup." };

  const existing = room.players[uid];
  if (existing) return { ok: true, seat: existing.seat };

  const active = activePlayers(room.players, now);
  if (active.length >= Math.min(room.maxPlayers, MAX_SEATS)) {
    return { ok: false, reason: "Room penuh." };
  }
  const seat = nextFreeSeat(room.players, now);
  if (seat === null) return { ok: false, reason: "Tidak ada seat kosong." };
  return { ok: true, seat };
}

export function canSendAction(room: RoomData | null, uid: string, now = Date.now()): boolean {
  if (!room || room.status === "closed") return false;
  if (!room.players[uid]) return false;
  return activePlayers(room.players, now).some((player) => player.uid === uid);
}

/**
 * Rotates seats among active players (host lobby action). For a 2P room this
 * is a plain swap; for 3-4P every player moves one seat up, wrapping around.
 * Returns the new seat per uid, or [] when there is nothing to rotate.
 */
export function rotateSeats(
  players: readonly RoomPlayer[],
  now = Date.now(),
): Array<{ uid: string; seat: SeatIndex }> {
  const active = players
    .filter((player) => now - player.lastSeen <= PRESENCE_TIMEOUT_MS)
    .sort((a, b) => a.seat - b.seat);
  if (active.length < 2) return [];
  const seats = active.map((player) => player.seat);
  return active.map((player, index) => ({
    uid: player.uid,
    seat: seats[(index + 1) % seats.length] as SeatIndex,
  }));
}
