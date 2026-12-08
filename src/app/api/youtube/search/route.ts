import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { readUserGeoFromCookies } from "@/lib/bars/presence";
import { isDevAccount } from "@/lib/dev";
import { createAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  MemoryRateLimiter,
  SEARCH_RATE_LIMIT_MAX,
  SEARCH_RATE_LIMIT_WINDOW_MS,
} from "@/lib/youtube/rate-limit";
import { searchYouTubePage } from "@/lib/youtube/search";
import {
  adminSongCache,
  getRoomContext,
  resolveRoomCredential,
} from "@/lib/youtube/server-context";
import {
  searchYouTubeForRoom,
  type MembershipStatus,
  type SearchOutcome,
} from "@/lib/youtube/service";
import type {
  YouTubeAuthMode,
  YouTubeDurationFilter,
  YouTubeOrder,
  YouTubeSearchFilters,
} from "@/lib/youtube/types";

const limiter = new MemoryRateLimiter(SEARCH_RATE_LIMIT_WINDOW_MS, SEARCH_RATE_LIMIT_MAX);

const DURATION_VALUES = new Set<YouTubeDurationFilter>([
  "any",
  "short",
  "medium",
  "long",
]);
const ORDER_VALUES = new Set<YouTubeOrder>([
  "relevance",
  "viewCount",
  "date",
  "rating",
  "title",
]);

/**
 * Lê os filtros da URL com allowlist: o valor cru nunca vai para o Google (a
 * API recusaria) e um parâmetro novo não muda a chave do cache sem querer.
 */
function parseFilters(params: URLSearchParams): YouTubeSearchFilters {
  const filters: YouTubeSearchFilters = {};

  const duration = params.get("duration");
  if (duration && DURATION_VALUES.has(duration as YouTubeDurationFilter)) {
    filters.duration = duration as YouTubeDurationFilter;
  }

  const order = params.get("order");
  if (order && ORDER_VALUES.has(order as YouTubeOrder)) {
    filters.order = order as YouTubeOrder;
  }

  if (params.get("karaoke") === "1") filters.karaoke = true;

  return filters;
}

function renderOutcome(outcome: SearchOutcome): NextResponse {
  if (outcome.ok) {
    const headers = { "Cache-Control": "no-store" };
    return NextResponse.json(outcome.data, { status: 200, headers });
  }

  const { failure } = outcome;
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (failure.retryAfterSeconds !== undefined) {
    headers["Retry-After"] = String(failure.retryAfterSeconds);
  }

  const body: Record<string, unknown> = { error: failure.error };
  if (failure.code) body.code = failure.code;
  if (failure.geoRequired) body.geoRequired = true;
  // O passo que o dono do bar precisa. Só strings escritas aqui; nenhuma chave,
  // id de projeto ou token entra no corpo (ver `diagnostics.ts` para o lado do
  // log, que é separado).
  if (failure.hint) body.hint = failure.hint;

  return NextResponse.json(body, { status: failure.status, headers });
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { error: "Faça login para buscar músicas.", code: "UNAUTHENTICATED" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const roomCode = request.nextUrl.searchParams.get("room")?.trim() ?? "";
  const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
  const pageToken = request.nextUrl.searchParams.get("pageToken")?.trim() || null;
  const filters = parseFilters(request.nextUrl.searchParams);
  const cookieStore = await cookies();
  const userCoords = readUserGeoFromCookies(cookieStore);
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

  // Uma única instância por requisição. Antes, `createAdmin()` era chamado duas
  // vezes (linhas 58 e 158) e cada chamada constrói um cliente Supabase novo,
  // com seu próprio pool de conexões HTTP — dentro de uma única busca. Em
  // serverless isso multiplica sockets por lambda.
  const admin = createAdmin();

  /**
   * Envolve TUDO que vem depois em try/catch. Este é o outro defeito da Fase 8f:
   * qualquer exceção (sem `SUPABASE_SERVICE_ROLE_KEY`, banco inacessível, timeout
   * no refresh token) saía da rota como exceção crua, o Next respondia HTML 500
   * e o `fetch` do cliente caía no `catch` de rede — o participante via
   * "Falha de rede ao buscar músicas" para um erro de servidor. Agora a resposta
   * é sempre JSON, com código, e o motivo vai para o log.
   */
  try {
    const room = await getRoomContext(supabase, admin, roomCode);
    const isDev = await isDevAccount(supabase);

    const outcome = await searchYouTubeForRoom({
      roomCode,
      searchQuery: rawQuery,
      userId: user.id,
      clientIp,
      userCoords,
      pageToken,
      filters,
      getRoom: async () => room,
      getMembership: async (roomId, userId) => {
        if (room?.hostId === userId) return "host" satisfies MembershipStatus;
        const { data } = await supabase
          .from("room_members")
          .select("status")
          .eq("room_id", roomId)
          .eq("user_id", userId)
          .maybeSingle();
        return (data?.status ?? "none") as MembershipStatus;
      },
      consumeRateLimit: (key) => limiter.consume(key),
      cache: adminSongCache(admin),
      resolveCredential: async () => {
        // Cadeia: chave do bar → OAuth do host → pool → OAuth do app → dev
        // (`isDev` é o portão dos dois últimos). A leitura mora em
        // `server-context` para a rota de colar link usar a MESMA política.
        return resolveRoomCredential({ admin, room, isDev });
      },
      runSearch: async ({ query, credential, safeSearch, pageToken, filters }) => {
        const authMode: YouTubeAuthMode =
          credential.source === "app" || credential.source === "host" ? "bearer" : "key";
        return searchYouTubePage({
          query,
          apiKey: credential.key,
          authMode,
          // 25 é o teto por chamada: a mesma página de 100 unidades rende mais
          // resultados, o que reduz a necessidade de "carregar mais".
          maxResults: 25,
          safeSearch,
          pageToken: pageToken ?? undefined,
          filters,
        });
      },
    });

    if (!outcome.ok) {
      logSearchFailure({
        roomCode,
        userId: user.id,
        failure: outcome.failure,
        reason: outcome.failure.reason ?? null,
      });
    }

    return renderOutcome(outcome);
  } catch (error) {
    // O detalhe (incluindo o `reason` cru, quando existe) fica no log do
    // servidor; a resposta é genérica DE PROPÓSITO, e com `code` para a tela
    // distinguir "sua configuração" de "nosso servidor".
    logSearchFailure({
      roomCode,
      userId: user.id,
      failure: {
        status: 503,
        error: "A busca está temporariamente indisponível.",
        code: "SERVER_MISCONFIGURED",
        hint: null,
      },
      thrown: error,
    });

    return NextResponse.json(
      {
        error: "A busca está temporariamente indisponível.",
        code: "SERVER_MISCONFIGURED",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}

/**
 * O log que faltava na Fase 4.
 *
 * Por que existe: `YouTubeApiError.reason` era guardado e nunca lido em lugar
 * nenhum, então a produção só podia dizer "502, mensagem genérica". Quem opera
 * o deploy precisa do `reason` real (`dailyLimitExceeded`, `ipRefererBlocked`,
 * `accessNotConfigured`) para saber se é cota, chave restrita ou API desligada —
 * e essa informação é do SERVIDOR, não da tela.
 *
 * O que NÃO entra aqui: chave, token, refresh token, ou o corpo bruto da
 * resposta do Google (que ecoa a URL com a chave no parâetro `key=`). O log leva
 * o código já classificado, o `reason` cru, sala, usuário e bar.
 */
function logSearchFailure(params: {
  roomCode: string;
  userId: string;
  failure: { status: number; error: string; code?: string; hint?: string | null };
  /** `reason` cru do Google, quando a falha veio do `YouTubeApiError`. */
  reason?: string | null;
  thrown?: unknown;
}): void {
  const { roomCode, userId, failure, reason, thrown } = params;
  const thrownMessage =
    thrown instanceof Error ? thrown.message : thrown ? String(thrown) : null;

  console.error(
    JSON.stringify({
      event: "youtube_search_failed",
      room: roomCode || null,
      user: userId,
      status: failure.status,
      code: failure.code ?? null,
      // O campo que faltava desde a Fase 4: `dailyLimitExceeded`,
      // `ipRefererBlocked`, `accessNotConfigured`. É o que separa "cota",
      // "chave restrita" e "API desligada" no log do deploy, e o `code` sozinho
      // não conta a história que o Google contou. Pode mencionar o id do
      // projeto da chave — fica no log do servidor, nunca no corpo da resposta.
      reason: reason ?? null,
      // A mensagem do `thrown`, quando a falha NÃO veio nomeada pelo Google
      // (exceção de config ou de rede). No caminho do `YouTubeApiError` isto é
      // `null` de propósito: a mensagem do Google pode ecoar a URL com a chave
      // no parâmetro `key=`, e o `reason` já cobre o diagnóstico.
      thrown: thrownMessage,
    })
  );
}
