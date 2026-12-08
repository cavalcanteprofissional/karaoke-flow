import type {
  YouTubeSearchFilters,
  YouTubeSearchPage,
  YouTubeVideo,
} from "@/lib/youtube/types";

export const SONG_CACHE_TTL_SECONDS = 60 * 60 * 24 * 7;

export const CACHE_BUCKET = 128;

/**
 * Normaliza a consulta para lookup no cache compartilhado (spec §12): minúsculas,
 * espaços colapsados, sem acentos, palavras únicas em ordem alfabética (bucket
 * por prefixo) para reaproveitar resultados entre buscas aproximadas da mesma
 * sala (ex: "kate bush" e "bush kate" compartilham a mesma chave).
 */
export function normalizeQuery(query: string): string {
  const words = [
    ...new Set(
      query
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .split(" ")
        .filter(Boolean)
    ),
  ].sort();
  return words.join(" ").slice(0, CACHE_BUCKET);
}

export function isCacheFresh(createdAt: string, now: number = Date.now()): boolean {
  const ageSeconds = (now - Date.parse(createdAt)) / 1000;
  return (
    Number.isFinite(ageSeconds) && ageSeconds >= 0 && ageSeconds <= SONG_CACHE_TTL_SECONDS
  );
}

/**
 * Monta a chave do cache. O prefixo `S:`/`N:` (safeSearch) já existia; filtros e
 * página entram como sufixo **só quando fogem do padrão** — assim as entradas
 * antigas (`S:ana castela`) continuam válidas e uma busca padrão não invalida
 * cache.
 */
export function buildSearchCacheKey(parts: {
  query: string;
  safeSearch: "strict" | "none";
  filters?: YouTubeSearchFilters;
  pageToken?: string | null;
}): string {
  const base = `${parts.safeSearch === "none" ? "N" : "S"}:${parts.query}`;
  const extras: string[] = [];

  if (parts.filters?.duration && parts.filters.duration !== "any") {
    extras.push(`d=${parts.filters.duration}`);
  }
  if (parts.filters?.order && parts.filters.order !== "relevance") {
    extras.push(`o=${parts.filters.order}`);
  }
  if (parts.filters?.karaoke) extras.push("k=1");
  if (parts.pageToken) extras.push(`p=${parts.pageToken}`);

  return extras.length > 0 ? `${base}#${extras.join("&")}` : base;
}

export type CachedSearch = {
  results: YouTubeVideo[];
  nextPageToken: string | null;
};

export type SongCacheStore = {
  get: (queryNormalized: string) => Promise<CachedSearch | null>;
  put: (queryNormalized: string, page: YouTubeSearchPage) => Promise<void>;
};
