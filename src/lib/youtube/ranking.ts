import type { YouTubeVideo } from "@/lib/youtube/types";

/**
 * Sinais de que o vídeo é uma versão de karaokê. São heurísticos de propósito:
 * um filtro rígido de categoria (`videoCategoryId=10`) esconderia karaokês
 * marcados como "Entretenimento". Aqui só promovemos, nunca removemos.
 */
const KARAOKE_SIGNALS: Array<{ pattern: RegExp; weight: number }> = [
  { pattern: /\bkaraokes?\b/, weight: 4 },
  { pattern: /\bkleokes?\b/, weight: 4 },
  { pattern: /\binstrumental\b/, weight: 3 },
  { pattern: /\bplayback\b/, weight: 3 },
  { pattern: /\bcom letra\b/, weight: 2 },
  { pattern: /\bletra\b/, weight: 1 },
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function karaokeScore(video: YouTubeVideo): number {
  const haystack = normalize(`${video.title} ${video.channelTitle ?? ""}`);
  let score = 0;
  for (const signal of KARAOKE_SIGNALS) {
    if (signal.pattern.test(haystack)) score += signal.weight;
  }
  return score;
}

/**
 * Reordena os resultados colocando versões de karaokê no topo, preservando a
 * ordem relativa do YouTube dentro de cada faixa de score (sort estável).
 */
export function rankKaraokeFirst(results: YouTubeVideo[]): YouTubeVideo[] {
  return results
    .map((video, index) => ({ video, index, score: karaokeScore(video) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.video);
}

/** Remove vídeos repetidos (a mesma faixa pode aparecer em páginas diferentes). */
export function dedupeVideos(results: YouTubeVideo[]): YouTubeVideo[] {
  const seen = new Set<string>();
  const unique: YouTubeVideo[] = [];
  for (const video of results) {
    if (seen.has(video.videoId)) continue;
    seen.add(video.videoId);
    unique.push(video);
  }
  return unique;
}
