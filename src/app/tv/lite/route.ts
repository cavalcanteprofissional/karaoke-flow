import { NextResponse } from "next/server";
import QRCode from "qrcode";

import { getPlayerStateAction } from "@/lib/rooms/playback-actions";
import {
  getTvPairingStatusAction,
  startTvPairingAction,
} from "@/lib/rooms/tv-pairing-actions";
import { tvLiteStartSeconds } from "@/lib/rooms/tv-lite";
import {
  renderTvLiteErrorPage,
  renderTvLiteInactivePage,
  renderTvLitePendingPage,
  renderTvLitePlayerPage,
  renderTvLiteStartPage,
} from "@/lib/rooms/tv-lite";
import { roomJoinUrl } from "@/lib/rooms/utils";

export const dynamic = "force-dynamic";

function html(body: string, status = 200) {
  return new NextResponse(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

async function renderPlayer(
  roomCode: string,
  roomName: string | null,
  isPrimary: boolean,
  origin: string
) {
  const player = await getPlayerStateAction(roomCode, null);
  if (!player.ok) return html(renderTvLiteErrorPage({ error: player.error }), 502);

  let qrDataUrl = "";
  try {
    qrDataUrl = await QRCode.toDataURL(roomJoinUrl(roomCode, origin), {
      width: 360,
      margin: 1,
      errorCorrectionLevel: "M",
    });
  } catch {
    qrDataUrl = "";
  }

  return html(
    renderTvLitePlayerPage({
      roomCode,
      roomName,
      state: player.state,
      isPrimary,
      origin,
      qrDataUrl,
      startSeconds: tvLiteStartSeconds(player.state),
    })
  );
}

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const status = await getTvPairingStatusAction();

  if (status.ok && status.status === "pending") {
    return html(
      renderTvLitePendingPage({ code: status.code, expiresAt: status.expiresAt })
    );
  }

  if (status.ok && status.status === "paired") {
    if (!status.roomActive) {
      return html(renderTvLiteInactivePage({ roomName: status.roomName }));
    }
    return renderPlayer(status.roomCode, status.roomName, status.isPrimary, origin);
  }

  if (status.ok && (status.status === "expired" || status.status === "revoked")) {
    return html(
      renderTvLiteStartPage({
        notice: "Gere um novo código para conectar esta TV.",
      })
    );
  }

  if (!status.ok && status.code !== "NOT_FOUND") {
    return html(
      renderTvLiteStartPage({
        error: "Não foi possível ler o pareamento desta TV.",
      })
    );
  }

  return html(renderTvLiteStartPage({}));
}

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  const status = await getTvPairingStatusAction();

  if (status.ok && status.status === "paired") {
    if (!status.roomActive) {
      return html(renderTvLiteInactivePage({ roomName: status.roomName }));
    }
    return renderPlayer(status.roomCode, status.roomName, status.isPrimary, origin);
  }

  const result = await startTvPairingAction();
  if (!result.ok) {
    return html(
      renderTvLiteStartPage({ error: result.error }),
      result.code === "FAILED" ? 502 : 400
    );
  }

  return html(
    renderTvLitePendingPage({ code: result.code, expiresAt: result.expiresAt })
  );
}
