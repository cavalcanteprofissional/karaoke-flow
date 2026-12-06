export type TvPairingSnapshot =
  | { ok: false }
  | { ok: true; status: "pending" | "expired" | "revoked" }
  | {
      ok: true;
      status: "paired";
      roomCode: string;
      roomActive: boolean;
      isPrimary: boolean;
    };

export function shouldRefreshTvPlayer(
  snapshot: TvPairingSnapshot,
  current: { roomCode: string; isPrimary: boolean }
): boolean {
  if (!snapshot.ok) return false;
  if (snapshot.status !== "paired") return true;
  if (!snapshot.roomActive) return true;
  return (
    snapshot.roomCode !== current.roomCode || snapshot.isPrimary !== current.isPrimary
  );
}
