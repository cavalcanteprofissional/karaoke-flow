import { describe, expect, it } from "vitest";

import { YouTubeApiError } from "./errors";
import {
  parseIso8601Duration,
  resolveYouTubeVideo,
  searchYouTube,
  searchYouTubePage,
} from "./search";

const API_KEY = "AIzaSy-TEST";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function searchPayload(ids: string[]): unknown {
  return {
    items: ids.map((videoId) => ({
      id: { videoId },
      snippet: {
        title: `Música ${videoId}`,
        channelTitle: "Canal Padrão",
        thumbnails: {
          medium: { url: `https://img.youtube.com/vi/${videoId}/mqdefault.jpg` },
        },
      },
    })),
  };
}

describe("parseIso8601Duration", () => {
  it("converte PT3M45S em segundos", () => {
    expect(parseIso8601Duration("PT3M45S")).toBe(225);
  });

  it("converte PT1H2M3S em segundos", () => {
    expect(parseIso8601Duration("PT1H2M3S")).toBe(3723);
  });

  it("aceita só segundos", () => {
    expect(parseIso8601Duration("PT42S")).toBe(42);
  });

  it("retorna null para duração ausente", () => {
    expect(parseIso8601Duration(undefined)).toBeNull();
  });

  it("retorna null para formato inválido", () => {
    expect(parseIso8601Duration("P1D")).toBeNull();
    expect(parseIso8601Duration("42")).toBeNull();
  });
});

describe("searchYouTube", () => {
  it("busca na API, enriquece com duração e retorna resultados tipados", async () => {
    const urls: string[] = [];
    const fetchFn = (input: string | URL | Request) => {
      urls.push(String(input));
      if (String(input).includes("/search"))
        return Promise.resolve(jsonResponse(searchPayload(["AAA", "BBB"])));
      return Promise.resolve(
        jsonResponse({
          items: [
            { id: "AAA", contentDetails: { duration: "PT3M45S" } },
            { id: "BBB", contentDetails: { duration: "PT5S" } },
          ],
        })
      );
    };

    const results = await searchYouTube({
      query: "  ana castela     vai dar namoro  ",
      apiKey: API_KEY,
      fetchFn,
    });

    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({
      videoId: "AAA",
      title: "Música AAA",
      thumbnailUrl: "https://img.youtube.com/vi/AAA/mqdefault.jpg",
      channelTitle: "Canal Padrão",
      channelId: null,
      publishedAt: null,
      durationSeconds: 225,
      viewCount: null,
    });
    expect(results[1].durationSeconds).toBe(5);

    const searchUrl = urls.find((u) => u.includes("/search")) as string;
    expect(searchUrl).toContain("safeSearch=strict");
    expect(searchUrl).toContain("videoEmbeddable=true");
    expect(searchUrl).toContain(`key=${API_KEY}`);
    expect(searchUrl).toContain("q=");
  });

  it("safeSearch=none vai como parâmetro quando o host desliga o filtro", async () => {
    const urls: string[] = [];
    const fetchFn = (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      urls.push(url);
      return Promise.resolve(jsonResponse({ items: [] }));
    };

    await searchYouTube({ query: "funk", apiKey: API_KEY, safeSearch: "none", fetchFn });

    const searchUrl = urls.find((u) => u.includes("/search")) as string;
    expect(searchUrl).toContain("safeSearch=none");
  });

  it("query vazia retorna [] sem tocar na rede", async () => {
    const fetchFn = () => {
      throw new Error("não deveria chamar a rede");
    };
    await expect(
      searchYouTube({ query: "   ", apiKey: API_KEY, fetchFn })
    ).resolves.toEqual([]);
  });

  it("sem resultados retorna []", async () => {
    const fetchFn = () => Promise.resolve(jsonResponse({ items: [] }));
    await expect(
      searchYouTube({ query: "zzz", apiKey: API_KEY, fetchFn })
    ).resolves.toEqual([]);
  });

  it("lança YouTubeApiError com reason de cota quando o YouTube responde 403", async () => {
    const fetchFn = () =>
      Promise.resolve(
        jsonResponse(
          {
            error: {
              code: 403,
              message: "quotaExceeded",
              errors: [{ reason: "quotaExceeded" }],
            },
          },
          403
        )
      );

    await expect(
      searchYouTube({ query: "qualquer", apiKey: API_KEY, fetchFn })
    ).rejects.toMatchObject({
      name: "YouTubeApiError",
      reason: "quotaExceeded",
      code: 403,
    });
  });

  it("falha de rede vira YouTubeApiError", async () => {
    const fetchFn = () => Promise.reject(new Error("network down"));
    const error = await searchYouTube({
      query: "qualquer",
      apiKey: API_KEY,
      fetchFn,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(YouTubeApiError);
  });

  it("lotes de duração quebram em 50 por chamada", async () => {
    const ids = Array.from({ length: 120 }, (_, i) => `V${String(i).padStart(3, "0")}`);
    let videoCalls = 0;
    const fetchFn = (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/search"))
        return Promise.resolve(jsonResponse(searchPayload(ids)));
      videoCalls += 1;
      const idsInCall = new URL(url).searchParams.get("id")?.split(",") ?? [];
      return Promise.resolve(
        jsonResponse({
          items: idsInCall.map((id) => ({ id, contentDetails: { duration: "PT1M" } })),
        })
      );
    };

    const results = await searchYouTube({ query: "lote", apiKey: API_KEY, fetchFn });
    expect(results).toHaveLength(120);
    expect(videoCalls).toBe(3);
    expect(results[119].durationSeconds).toBe(60);
  });
});

describe("searchYouTubePage", () => {
  it("repassa filtros, página e devolve nextPageToken", async () => {
    const urls: string[] = [];
    const fetchFn = (input: string | URL | Request) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("/search")) {
        return Promise.resolve(
          jsonResponse({ ...(searchPayload(["AAA"]) as object), nextPageToken: "NEXT" })
        );
      }
      return Promise.resolve(
        jsonResponse({
          items: [
            {
              id: "AAA",
              contentDetails: { duration: "PT1M" },
              statistics: { viewCount: "1234" },
            },
          ],
        })
      );
    };

    const page = await searchYouTubePage({
      query: "kate bush",
      apiKey: API_KEY,
      maxResults: 25,
      pageToken: "TOKEN",
      filters: { duration: "medium", order: "viewCount" },
      fetchFn,
    });

    const searchUrl = new URL(urls.find((u) => u.includes("/search")) as string);
    expect(searchUrl.searchParams.get("videoDuration")).toBe("medium");
    expect(searchUrl.searchParams.get("order")).toBe("viewCount");
    expect(searchUrl.searchParams.get("pageToken")).toBe("TOKEN");
    expect(searchUrl.searchParams.get("maxResults")).toBe("25");
    expect(page.nextPageToken).toBe("NEXT");
    expect(page.results[0].viewCount).toBe(1234);
  });

  it("aplica ranking karaokê-first quando o filtro está ligado", async () => {
    const fetchFn = (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/search")) {
        return Promise.resolve(
          jsonResponse({
            items: [
              { id: { videoId: "AAA" }, snippet: { title: "Evidências ao vivo" } },
              { id: { videoId: "BBB" }, snippet: { title: "Evidências karaokê" } },
            ],
          })
        );
      }
      return Promise.resolve(jsonResponse({ items: [] }));
    };

    const page = await searchYouTubePage({
      query: "evidencias",
      apiKey: API_KEY,
      filters: { karaoke: true },
      fetchFn,
    });

    expect(page.results.map((v) => v.videoId)).toEqual(["BBB", "AAA"]);
  });
});

describe("resolveYouTubeVideo", () => {
  it("resolve um vídeo e traz duração/views", async () => {
    const fetchFn = () =>
      Promise.resolve(
        jsonResponse({
          items: [
            {
              id: "AAA",
              snippet: {
                title: "Música",
                channelTitle: "Canal",
                channelId: "CH1",
                publishedAt: "2026-01-01T00:00:00Z",
                thumbnails: { medium: { url: "https://img/AAA.jpg" } },
              },
              contentDetails: { duration: "PT3M" },
              statistics: { viewCount: "99" },
              status: { embeddable: true },
            },
          ],
        })
      );

    const result = await resolveYouTubeVideo({
      videoId: "AAA",
      apiKey: API_KEY,
      fetchFn,
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.video).toMatchObject({
      videoId: "AAA",
      title: "Música",
      durationSeconds: 180,
      viewCount: 99,
    });
  });

  it("recusa vídeo não incorporável", async () => {
    const fetchFn = () =>
      Promise.resolve(
        jsonResponse({
          items: [
            {
              id: "AAA",
              snippet: { title: "Música" },
              status: { embeddable: false },
            },
          ],
        })
      );

    const result = await resolveYouTubeVideo({
      videoId: "AAA",
      apiKey: API_KEY,
      fetchFn,
    });
    expect(result.status).toBe("not_embeddable");
  });

  it("devolve not_found quando o YouTube não traz item", async () => {
    const fetchFn = () => Promise.resolve(jsonResponse({ items: [] }));
    const result = await resolveYouTubeVideo({
      videoId: "AAA",
      apiKey: API_KEY,
      fetchFn,
    });
    expect(result.status).toBe("not_found");
  });
});
