import { claimNextSongAction } from "@/lib/rooms/playback-actions";
import { getTvPairingStatusAction } from "@/lib/rooms/tv-pairing-actions";
import {
  isJsonSameOrigin,
  readTvLiteSnapshot,
  tvLiteFailure,
  tvLiteJson,
} from "@/lib/rooms/tv-lite-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isJsonSameOrigin(request)) {
    return tvLiteJson(tvLiteFailure(403, "FORBIDDEN", "Origem inválida."), 403);
  }

  const status = await getTvPairingStatusAction();
  if (!status.ok || status.status !== "paired") {
    return tvLiteJson(tvLiteFailure(410, "NOT_PAIRED", "Esta TV não está pareada."), 410);
  }
  if (!status.roomActive) {
    return tvLiteJson(
      tvLiteFailure(410, "INACTIVE", "A sala desta TV foi encerrada."),
      410
    );
  }
  if (!status.isPrimary) {
    return tvLiteJson(tvLiteFailure(403, "NOT_PRIMARY", "Esta TV é secundária."), 403);
  }

  let finishedItemId: string | null = null;
  try {
    const body = (await request.json()) as { finishedItemId?: unknown } | null;
    if (body && typeof body.finishedItemId === "string") {
      finishedItemId = body.finishedItemId;
    }
  } catch {
    finishedItemId = null;
  }

  const result = await claimNextSongAction(status.roomCode, null, finishedItemId);
  if (!result.ok) {
    const code =
      result.code === "NOT_PRIMARY" ? 403 : result.code === "CLAIM_REJECTED" ? 409 : 502;
    return tvLiteJson(tvLiteFailure(code, result.code, result.error), code);
  }

  const snapshot = await readTvLiteSnapshot();
  if (!snapshot.ok) return tvLiteJson(snapshot, snapshot.status);
  return tvLiteJson(snapshot);
}
