"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";

import { PlayerErrorBoundary } from "@/components/rooms/player-error-boundary";
import { PlayerKiosk } from "@/components/rooms/player-kiosk";
import type { PlayerState } from "@/lib/rooms/playback";
import { getTvPairingStatusAction } from "@/lib/rooms/tv-pairing-actions";
import { shouldRefreshTvPlayer } from "@/lib/rooms/tv-paired";

type TvPairedPlayerProps = {
  roomCode: string;
  isPrimary: boolean;
  initialState: PlayerState;
};

export function TvPairedPlayer({
  roomCode,
  isPrimary,
  initialState,
}: TvPairedPlayerProps) {
  const router = useRouter();

  const handleInvalid = useCallback(async () => {
    try {
      const status = await getTvPairingStatusAction();
      if (shouldRefreshTvPlayer(status, { roomCode, isPrimary })) {
        router.refresh();
      }
    } catch {
      return;
    }
  }, [isPrimary, roomCode, router]);

  return (
    <PlayerErrorBoundary>
      <PlayerKiosk
        roomCode={roomCode}
        token={null}
        deviceAuth
        devicePrimary={isPrimary}
        initialState={initialState}
        onInvalid={() => void handleInvalid()}
      />
    </PlayerErrorBoundary>
  );
}
