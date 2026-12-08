import type { SupabaseClient } from "@supabase/supabase-js";

import { isCacheFresh } from "@/lib/youtube/cache";
import type { CachedSearch, SongCacheStore } from "@/lib/youtube/cache";
import {
  defaultAppTokenProvider,
  resolveDevApiKeyFromEnv,
  resolveYouTubeApiKey,
} from "@/lib/youtube/credentials";
import type { ResolvedApiKey } from "@/lib/youtube/credentials";
import { getHostAccessToken } from "@/lib/youtube/host-oauth";
import type { CredentialPolicy, RoomSearchContext } from "@/lib/youtube/service";
import type { YouTubeVideo } from "@/lib/youtube/types";

/**
 * Contexto da sala para a busca do YouTube (spec §12/§13, Fase 8f).
 *
 * Duas leituras, de propósito, e a ordem importa:
 *
 * 1) com o client do USUÁRIO, para a RLS decidir: se a pessoa não for membro da
 *    sala, `rooms_public` devolve nada e a rota segue negando. A autorização fica
 *    no banco, não num `if` do TypeScript.
 * 2) a chave de API só no SERVIDOR, com service role: ela deixou de ser legível
 *    pelo papel `authenticated` na migration `20260930038`. A chave é lida depois
 *    da autorização e nunca volta para o browser.
 *
 * A política e o pool são decisão do dono do BAR (uma bar tem várias salas). O
 * pool é segredo (RLS sem policy, migration `20261005000043`) e só é lido quando
 * a política é `platform_pool`.
 */
export async function getRoomContext(
  supabase: SupabaseClient,
  admin: SupabaseClient,
  code: string
): Promise<RoomSearchContext | null> {
  const { data: room } = await supabase
    .from("rooms_public")
    .select("id, host_id, bar_id, youtube_safe_search")
    .eq("code", code)
    .maybeSingle();
  if (!room) return null;

  const { data: secretRow } = await admin
    .from("rooms")
    .select("youtube_api_key")
    .eq("id", room.id)
    .maybeSingle();

  let bar: RoomSearchContext["bar"] = {
    latitude: null,
    longitude: null,
    raioPermitidoMetros: null,
  };
  let policy: CredentialPolicy = "own_only";
  let poolKey: string | null = null;

  if (room.bar_id) {
    const { data: barRow } = await supabase
      .from("bars")
      .select(
        "latitude, longitude, raio_permitido_metros, youtube_credential_policy, youtube_pool_id"
      )
      .eq("id", room.bar_id)
      .maybeSingle();
    if (barRow) {
      bar = {
        latitude: barRow.latitude ?? null,
        longitude: barRow.longitude ?? null,
        raioPermitidoMetros: barRow.raio_permitido_metros ?? null,
      };
      policy = (barRow.youtube_credential_policy as CredentialPolicy) ?? "own_only";
    }

    // Pool inativo NÃO vira erro: a cadeia segue até `resolveYouTubeApiKey`
    // devolver null e o participante receber "CREDENTIAL_NOT_CONFIGURED" com o
    // texto certo para a política.
    if (policy === "platform_pool" && barRow?.youtube_pool_id) {
      const { data: pool } = await admin
        .from("youtube_credential_pools")
        .select("api_key, active")
        .eq("id", barRow.youtube_pool_id)
        .maybeSingle();
      if (pool?.active) poolKey = pool.api_key;
    }
  }

  return {
    roomId: room.id,
    hostId: room.host_id,
    youtubeApiKey: secretRow?.youtube_api_key ?? null,
    bar,
    policy,
    poolKey,
    // `null`/ausente = filtro ligado (padrão `strict`).
    safeSearch: room.youtube_safe_search === false ? "none" : "strict",
  };
}

/**
 * Cadeia de credencial da sala: chave do bar → OAuth do host → pool → OAuth do
 * app → chave de dev (só conta `dev`). Ver a doc de `resolveYouTubeApiKey`; o
 * `isDev` é o portão dos dois últimos degraus.
 */
export async function resolveRoomCredential(params: {
  admin: SupabaseClient;
  room: RoomSearchContext | null;
  isDev: boolean;
}): Promise<ResolvedApiKey | null> {
  const { admin, room, isDev } = params;

  const hostToken = room
    ? await getHostAccessToken({
        hostId: room.hostId,
        store: {
          getRefreshToken: async (hostId) => {
            const { data } = await admin
              .from("youtube_oauth_tokens")
              .select("refresh_token")
              .eq("host_id", hostId)
              .maybeSingle();
            return data?.refresh_token ?? null;
          },
        },
      })
    : null;

  return resolveYouTubeApiKey({
    roomKey: room?.youtubeApiKey ?? null,
    hostToken,
    platformKey: room?.poolKey ?? null,
    isDev,
    appToken: defaultAppTokenProvider(),
    devApiKey: resolveDevApiKeyFromEnv(),
  });
}

/** Cache compartilhado da busca (service role; RLS bloqueia o resto). */
export function adminSongCache(admin: SupabaseClient): SongCacheStore {
  return {
    async get(queryNormalized): Promise<CachedSearch | null> {
      const { data } = await admin
        .from("song_cache")
        .select("results, next_page_token, created_at")
        .eq("query_normalized", queryNormalized)
        .maybeSingle();
      if (!data || !isCacheFresh(data.created_at)) return null;
      return {
        // Linhas antigas guardavam só o array; `next_page_token` é coluna nova.
        results: (data.results ?? []) as unknown as YouTubeVideo[],
        nextPageToken: (data.next_page_token as string | null) ?? null,
      };
    },
    async put(queryNormalized, page) {
      await admin.from("song_cache").upsert(
        {
          query_normalized: queryNormalized,
          results: page.results,
          next_page_token: page.nextPageToken,
        },
        { onConflict: "query_normalized" }
      );
    },
  };
}
