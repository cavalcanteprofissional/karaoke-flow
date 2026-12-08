import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { isDevAccount } from "@/lib/dev";
import { createAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  MemoryRateLimiter,
  SEARCH_RATE_LIMIT_MAX,
  SEARCH_RATE_LIMIT_WINDOW_MS,
} from "@/lib/youtube/rate-limit";
import { resolveYouTubeVideo } from "@/lib/youtube/search";
import { getRoomContext, resolveRoomCredential } from "@/lib/youtube/server-context";
import type { MembershipStatus } from "@/lib/youtube/service";
import type { YouTubeAuthMode } from "@/lib/youtube/types";
import { parseYouTubeVideoId } from "@/lib/youtube/url";

const limiter = new MemoryRateLimiter(SEARCH_RATE_LIMIT_WINDOW_MS, SEARCH_RATE_LIMIT_MAX);

const NO_STORE = { "Cache-Control": "no-store" };

function fail(status: number, error: string, code: string, extra?: object) {
  return NextResponse.json({ error, code, ...extra }, { status, headers: NO_STORE });
}

/**
 * Resolve um vídeo colado (URL ou id) sem passar pela `search.list`:
 * `videos.list` custa **1 unidade** em vez de 100. A validação de
 * `status.embeddable` evita enfileirar algo que a TV não toca.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail(401, "Faça login para adicionar músicas.", "UNAUTHENTICATED");
  }

  const raw = request.nextUrl.searchParams.get("url")?.trim() ?? "";
  const videoId = parseYouTubeVideoId(raw);
  if (!videoId) {
    return fail(400, "Cole um link de vídeo do YouTube válido.", "INVALID_URL");
  }

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limit = limiter.consume(`${clientIp}:${user.id}:resolve`);
  if (!limit.allowed) {
    return fail(
      429,
      "Você buscou demais. Espere um pouco e tente de novo.",
      "RATE_LIMITED",
      {
        retryAfterSeconds: Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000)),
      }
    );
  }

  const roomCode = request.nextUrl.searchParams.get("room")?.trim() ?? "";
  const admin = createAdmin();

  try {
    const room = await getRoomContext(supabase, admin, roomCode);
    if (!room) return fail(404, "Sala não encontrada.", "ROOM_NOT_FOUND");

    const membership: MembershipStatus =
      room.hostId === user.id
        ? "host"
        : (((
            await supabase
              .from("room_members")
              .select("status")
              .eq("room_id", room.roomId)
              .eq("user_id", user.id)
              .maybeSingle()
          ).data?.status as MembershipStatus | undefined) ?? "none");

    if (membership === "none" || membership === "pending") {
      return fail(
        403,
        membership === "pending"
          ? "Você ainda não foi aprovado nesta sala."
          : "Você não é membro desta sala.",
        membership === "pending" ? "PENDING" : "NOT_MEMBER"
      );
    }

    const isDev = await isDevAccount(supabase);
    const credential = await resolveRoomCredential({ admin, room, isDev });
    if (!credential) {
      return fail(
        503,
        "Nenhuma credencial do YouTube configurada para este bar.",
        "CREDENTIAL_NOT_CONFIGURED",
        {
          hint:
            room.policy === "own_only"
              ? "O dono do bar precisa salvar uma chave da YouTube Data API v3 nas configurações da sala."
              : "Este bar pediu a chave da plataforma, mas nenhuma está disponível agora.",
        }
      );
    }

    const authMode: YouTubeAuthMode =
      credential.source === "app" || credential.source === "host" ? "bearer" : "key";
    const result = await resolveYouTubeVideo({
      videoId,
      apiKey: credential.key,
      authMode,
    });

    if (result.status === "not_found") {
      return fail(404, "Vídeo não encontrado no YouTube.", "VIDEO_NOT_FOUND");
    }
    if (result.status === "not_embeddable") {
      return fail(
        422,
        "Este vídeo não pode ser exibido no player do karaokê.",
        "NOT_EMBEDDABLE"
      );
    }

    return NextResponse.json({ video: result.video }, { headers: NO_STORE });
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "youtube_resolve_failed",
        room: roomCode || null,
        user: user.id,
        thrown: error instanceof Error ? error.message : String(error),
      })
    );
    return fail(
      503,
      "Não foi possível carregar este vídeo agora. Tente de novo em instantes.",
      "SERVER_MISCONFIGURED"
    );
  }
}
