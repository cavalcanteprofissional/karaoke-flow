import { NextResponse } from "next/server";

import { getPlayerStateAction } from "./playback-actions";
import { getTvPairingStatusAction } from "./tv-pairing-actions";
import { tvLiteStartSeconds } from "./tv-lite";
import type { PlayerState } from "./playback";

export type TvLiteSnapshot = {
  ok: true;
  roomCode: string;
  roomName: string | null;
  isPrimary: boolean;
  roomActive: true;
  startSeconds: number;
  state: PlayerState;
};

export type TvLiteFailure = {
  ok: false;
  status: number;
  code: string;
  error: string;
};

export function tvLiteFailure(
  status: number,
  code: string,
  error: string
): TvLiteFailure {
  return { ok: false, status, code, error };
}

export async function readTvLiteSnapshot(): Promise<TvLiteSnapshot | TvLiteFailure> {
  const status = await getTvPairingStatusAction();
  if (!status.ok || status.status !== "paired") {
    return tvLiteFailure(410, "NOT_PAIRED", "Esta TV não está pareada.");
  }
  if (!status.roomActive) {
    return tvLiteFailure(410, "INACTIVE", "A sala desta TV foi encerrada.");
  }

  const result = await getPlayerStateAction(status.roomCode, null);
  if (!result.ok) {
    return tvLiteFailure(502, "PLAYER_INVALID", result.error);
  }

  return {
    ok: true,
    roomCode: status.roomCode,
    roomName: status.roomName,
    isPrimary: status.isPrimary,
    roomActive: true,
    startSeconds: tvLiteStartSeconds(result.state),
    state: result.state,
  };
}

export function tvLiteJson(payload: unknown, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function isJsonSameOrigin(request: Request): boolean {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const originUrl = new URL(origin);
    const host = request.headers.get("host");
    if (host && originUrl.host === host) return true;
    return originUrl.origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}
