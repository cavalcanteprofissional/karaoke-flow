export type YouTubeVideo = {
  videoId: string;
  title: string;
  thumbnailUrl: string | null;
  channelTitle: string | null;
  channelId?: string | null;
  durationSeconds: number | null;
  /** Visualizações (`statistics.viewCount`). */
  viewCount?: number | null;
  publishedAt?: string | null;
};

export type YouTubeAuthMode = "key" | "bearer";

/** Filtros que viajam na própria `search.list` (mesma chamada, sem custo extra). */
export type YouTubeDurationFilter = "any" | "short" | "medium" | "long";

export type YouTubeOrder = "relevance" | "viewCount" | "date" | "rating" | "title";

export type YouTubeSearchFilters = {
  duration?: YouTubeDurationFilter;
  order?: YouTubeOrder;
  /**
   * Ranking karaokê-first LOCAL. Não vira `videoCategoryId` rígido: karaokês
   * marcados como "Entretenimento" sumiriam. Reordena por heurística de título e
   * canal, sem esconder resultados.
   */
  karaoke?: boolean;
};

export type YouTubeSearchParams = {
  query: string;
  apiKey: string;
  maxResults?: number;
  /** key = `?key=` (API key). bearer = `Authorization: Bearer` (OAuth app/host). */
  authMode?: YouTubeAuthMode;
  /**
   * Filtro de conteúdo explícito (`safeSearch`). `strict` (padrão) esconde
   * conteúdo adulto; `none` desliga o filtro — escolha do host em
   * `rooms.youtube_safe_search` (item 6). `moderate` existe na API do Google,
   * mas o produto só expõe ligado/desligado.
   */
  safeSearch?: "strict" | "none";
  /** Página seguinte (`search.list`). Custa +100 unidades por chamada. */
  pageToken?: string;
  filters?: YouTubeSearchFilters;
  fetchFn?: typeof fetch;
};

export type YouTubeSearchPage = {
  results: YouTubeVideo[];
  nextPageToken: string | null;
};

export type YouTubeApiErrorPayload = {
  error?: {
    code?: number;
    message?: string;
    errors?: Array<{ reason?: string; message?: string }>;
  };
};
