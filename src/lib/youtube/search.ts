import { YouTubeApiError } from "@/lib/youtube/errors";
import { dedupeVideos, rankKaraokeFirst } from "@/lib/youtube/ranking";
import type {
  YouTubeApiErrorPayload,
  YouTubeAuthMode,
  YouTubeSearchPage,
  YouTubeSearchParams,
  YouTubeVideo,
} from "@/lib/youtube/types";

const API_BASE = "https://www.googleapis.com/youtube/v3";
const DURATION_BATCH_SIZE = 50;

type RequestInitLite = {
  headers?: Record<string, string>;
};

/**
 * Aplica a credencial na URL/chamada: OAuth (app/host) vai em `Authorization:
 * Bearer`; API key vai como parâmetro `?key=`. Nunca os dois juntos.
 */
function withAuth(url: URL, apiKey: string, authMode: YouTubeAuthMode): RequestInitLite {
  if (authMode === "bearer") {
    return { headers: { Authorization: `Bearer ${apiKey}` } };
  }
  url.searchParams.set("key", apiKey);
  return {};
}

type SearchSnippet = {
  title?: string;
  channelTitle?: string;
  channelId?: string;
  publishedAt?: string;
  thumbnails?: { medium?: { url?: string } };
};

type SearchResponse = {
  nextPageToken?: string;
  items?: Array<{ id?: { videoId?: string }; snippet?: SearchSnippet }>;
};

type VideosResponse = {
  items?: Array<{
    id?: string;
    snippet?: SearchSnippet;
    contentDetails?: { duration?: string };
    statistics?: { viewCount?: string };
    status?: { embeddable?: boolean };
  }>;
};

type VideoDetails = {
  durationSeconds: number | null;
  viewCount: number | null;
};

/**
 * Busca vídeos de karaokê na YouTube Data API v3 (servidor) e devolve uma
 * **página**: resultados + `nextPageToken`.
 *
 * `safeSearch` (item 6) é `strict` por padrão e o host pode desligar por sala;
 * `videoEmbeddable=true` garante vídeos reproduzíveis no player. Duração e
 * visualizações vêm numa segunda chamada em lotes (`videos.list`, 1 unidade),
 * então a popularidade não custa uma busca extra. O ranking karaokê-first é
 * local (`filters.karaoke`) — não vira filtro rígido de categoria.
 * `fetchFn` injetável para testes.
 */
export async function searchYouTubePage(
  params: YouTubeSearchParams
): Promise<YouTubeSearchPage> {
  const { apiKey, fetchFn = fetch } = params;
  const authMode = params.authMode ?? "key";
  const query = params.query.trim();
  if (!query) return { results: [], nextPageToken: null };

  const maxResults = Math.min(Math.max(1, params.maxResults ?? 10), 25);

  const searchUrl = new URL(`${API_BASE}/search`);
  searchUrl.searchParams.set("part", "snippet");
  searchUrl.searchParams.set("type", "video");
  searchUrl.searchParams.set("q", query);
  searchUrl.searchParams.set("maxResults", String(maxResults));
  searchUrl.searchParams.set("safeSearch", params.safeSearch ?? "strict");
  searchUrl.searchParams.set("videoEmbeddable", "true");

  const filters = params.filters ?? {};
  if (filters.duration && filters.duration !== "any") {
    searchUrl.searchParams.set("videoDuration", filters.duration);
  }
  if (filters.order && filters.order !== "relevance") {
    searchUrl.searchParams.set("order", filters.order);
  }
  if (params.pageToken) {
    searchUrl.searchParams.set("pageToken", params.pageToken);
  }

  const searchInit = withAuth(searchUrl, apiKey, authMode);

  const searchBody = (
    await requestJson<SearchResponse>(searchUrl.toString(), fetchFn, searchInit)
  ).body;

  const items = searchBody?.items ?? [];
  const nextPageToken = searchBody?.nextPageToken ?? null;
  if (items.length === 0) return { results: [], nextPageToken };

  const found: YouTubeVideo[] = [];

  for (const item of items) {
    const videoId = item.id?.videoId;
    const title = item.snippet?.title;
    if (!videoId || !title) continue;
    found.push({
      videoId,
      title,
      thumbnailUrl: item.snippet?.thumbnails?.medium?.url ?? null,
      channelTitle: item.snippet?.channelTitle ?? null,
      channelId: item.snippet?.channelId ?? null,
      publishedAt: item.snippet?.publishedAt ?? null,
      durationSeconds: null,
      viewCount: null,
    });
  }

  if (found.length === 0) return { results: [], nextPageToken };

  const details = await fetchVideoDetails(
    found.map((video) => video.videoId),
    apiKey,
    authMode,
    fetchFn
  );

  const enriched = found.map((video) => {
    const extra = details.get(video.videoId);
    return {
      ...video,
      durationSeconds: extra?.durationSeconds ?? null,
      viewCount: extra?.viewCount ?? null,
    };
  });

  const unique = dedupeVideos(enriched);
  const results = filters.karaoke ? rankKaraokeFirst(unique) : unique;

  return { results, nextPageToken };
}

/**
 * Compatibilidade com o contrato antigo (array puro). A rota usa
 * `searchYouTubePage` para enxergar o `nextPageToken`.
 */
export async function searchYouTube(
  params: YouTubeSearchParams
): Promise<YouTubeVideo[]> {
  return (await searchYouTubePage(params)).results;
}

export type YouTubeResolveResult =
  | { status: "ok"; video: YouTubeVideo }
  | { status: "not_found" }
  | { status: "not_embeddable" };

/**
 * Resolve um vídeo específico (colar link). `videos.list` custa **1 unidade**,
 * contra 100 de uma busca — por isso o link colado não passa pela `search.list`.
 * `status.embeddable` é checado para não enfileirar algo que a TV não toca.
 */
export async function resolveYouTubeVideo(params: {
  videoId: string;
  apiKey: string;
  authMode?: YouTubeAuthMode;
  fetchFn?: typeof fetch;
}): Promise<YouTubeResolveResult> {
  const { apiKey, videoId, fetchFn = fetch } = params;
  const authMode = params.authMode ?? "key";

  const url = new URL(`${API_BASE}/videos`);
  url.searchParams.set("part", "snippet,contentDetails,statistics,status");
  url.searchParams.set("id", videoId);
  const init = withAuth(url, apiKey, authMode);

  const { body } = await requestJson<VideosResponse>(url.toString(), fetchFn, init);
  const item = body.items?.[0];
  if (!item?.id || !item.snippet?.title) return { status: "not_found" };
  if (item.status?.embeddable === false) return { status: "not_embeddable" };

  return {
    status: "ok",
    video: {
      videoId: item.id,
      title: item.snippet.title,
      thumbnailUrl: item.snippet.thumbnails?.medium?.url ?? null,
      channelTitle: item.snippet.channelTitle ?? null,
      channelId: item.snippet.channelId ?? null,
      publishedAt: item.snippet.publishedAt ?? null,
      durationSeconds: parseIso8601Duration(item.contentDetails?.duration),
      viewCount: parseViewCount(item.statistics?.viewCount),
    },
  };
}

async function fetchVideoDetails(
  videoIds: string[],
  apiKey: string,
  authMode: YouTubeAuthMode,
  fetchFn: typeof fetch
): Promise<Map<string, VideoDetails>> {
  const details = new Map<string, VideoDetails>();

  for (let i = 0; i < videoIds.length; i += DURATION_BATCH_SIZE) {
    const batch = videoIds.slice(i, i + DURATION_BATCH_SIZE);
    const videosUrl = new URL(`${API_BASE}/videos`);
    videosUrl.searchParams.set("part", "contentDetails,statistics");
    videosUrl.searchParams.set("id", batch.join(","));
    const init = withAuth(videosUrl, apiKey, authMode);

    const { body } = await requestJson<VideosResponse>(
      videosUrl.toString(),
      fetchFn,
      init
    );
    for (const item of body.items ?? []) {
      if (!item.id) continue;
      details.set(item.id, {
        durationSeconds: parseIso8601Duration(item.contentDetails?.duration),
        viewCount: parseViewCount(item.statistics?.viewCount),
      });
    }
  }

  return details;
}

function parseViewCount(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

async function requestJson<T>(
  url: string,
  fetchFn: typeof fetch,
  init: RequestInitLite = {}
): Promise<{ status: number; body: T }> {
  let response: Response;
  try {
    response = await fetchFn(url, init);
  } catch {
    throw new YouTubeApiError("Falha de rede ao falar com o YouTube.", {}, null);
  }

  let payload: YouTubeApiErrorPayload = {};
  try {
    payload = (await response.json()) as YouTubeApiErrorPayload;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const details =
      typeof payload?.error?.message === "string" ? payload.error.message : "";
    throw new YouTubeApiError(
      details,
      payload,
      response.status,
      // `Retry-After` sobrevive à camada de status, e é ele que distingue "espere
      // N segundos" de "tente de novo". Preservado aqui para o classificador.
      response.headers.get("retry-after")
    );
  }

  return { status: response.status, body: payload as unknown as T };
}

/**
 * Converte duração ISO 8601 (PT1H2M3S) da YouTube para segundos.
 * Retorna null quando o formato não é válido.
 */
export function parseIso8601Duration(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) {
    return null;
  }
  return hours * 3600 + minutes * 60 + seconds;
}
