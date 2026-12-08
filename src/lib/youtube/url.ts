const VIDEO_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "youtu.be",
]);

/**
 * Extrai o `videoId` de uma URL do YouTube ou aceita o próprio id (11 chars).
 *
 * Cobre os formatos que as pessoas realmente colam: `watch?v=`, `youtu.be/`,
 * `/shorts/`, `/embed/`, `/live/` e `music.youtube.com`. Custo zero — quem
 * resolve o vídeo de verdade é a `videos.list` (1 unidade), não a busca (100).
 */
export function parseYouTubeVideoId(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;

  // Id colado direto, sem URL.
  if (VIDEO_ID_PATTERN.test(raw)) return raw;

  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!YOUTUBE_HOSTS.has(host)) return null;

  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0] ?? "";
    return VIDEO_ID_PATTERN.test(id) ? id : null;
  }

  const fromQuery = url.searchParams.get("v");
  if (fromQuery && VIDEO_ID_PATTERN.test(fromQuery)) return fromQuery;

  // `/shorts/<id>`, `/embed/<id>`, `/live/<id>`, `/v/<id>`.
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length >= 2 && ["shorts", "embed", "live", "v"].includes(parts[0])) {
    const id = parts[1] ?? "";
    return VIDEO_ID_PATTERN.test(id) ? id : null;
  }

  return null;
}

/** True quando o texto parece (ou é) um link/id do YouTube. */
export function looksLikeYouTubeInput(input: string): boolean {
  const raw = input.trim();
  if (!raw) return false;
  if (VIDEO_ID_PATTERN.test(raw)) return true;
  return /youtu\.?be|youtube\.com|youtube-nocookie/i.test(raw);
}
