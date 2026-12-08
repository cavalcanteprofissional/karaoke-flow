import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { setupServer } from "msw/node";
import { http, HttpResponse } from "msw";

import { clearCachedHostTokens } from "@/lib/youtube/host-oauth";

const h = vi.hoisted(() => {
  type Row = Record<string, unknown>;

  const state = {
    user: { id: "member-id" } as { id: string } | null,
    isDev: false,
    rooms: [] as Row[],
    bars: [] as Row[],
    members: [] as Row[],
    pools: [] as Row[],
    hostTokens: [] as Row[],
  };

  const make = () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user } }),
    },
    rpc: async (name: string) =>
      name === "is_dev"
        ? { data: state.isDev, error: null }
        : { data: null, error: { message: `rpc ${name} não mockada` } },
    from(table: string) {
      const conditions: Array<[string, unknown]> = [];
      const rows =
        table === "rooms_public" || table === "rooms"
          ? state.rooms
          : table === "bars"
            ? state.bars
            : table === "room_members"
              ? state.members
              : table === "youtube_credential_pools"
                ? state.pools
                : table === "youtube_oauth_tokens"
                  ? state.hostTokens
                  : [];
      const query = {
        select: () => query,
        eq: (field: string, value: unknown) => {
          conditions.push([field, value]);
          return query;
        },
        maybeSingle: async () => ({
          data: rows.find((row) => conditions.every(([f, v]) => row[f] === v)) ?? null,
        }),
        upsert: async () => ({ error: null, data: null }),
      };
      return query;
    },
  });

  return { state, make };
});

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => h.make(),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdmin: () => h.make(),
}));

import { GET } from "./route";

let videosMode: "ok" | "not-embeddable" | "not-found" = "ok";
const videoCalls: Array<{ id: string | null; key: string | null }> = [];

const server = setupServer(
  http.get("https://www.googleapis.com/youtube/v3/videos", ({ request }) => {
    const url = new URL(request.url);
    videoCalls.push({
      id: url.searchParams.get("id"),
      key: url.searchParams.get("key"),
    });
    if (videosMode === "not-embeddable") {
      return HttpResponse.json({
        items: [
          {
            id: "vid-abc-123",
            snippet: { title: "Bloqueado", channelTitle: "Canal" },
            status: { embeddable: false },
          },
        ],
      });
    }
    if (videosMode === "not-found") return HttpResponse.json({ items: [] });
    return HttpResponse.json({
      items: [
        {
          id: "vid-abc-123",
          snippet: {
            title: "Love Shack — Karaokê",
            channelTitle: "Karaokê Brasil",
            channelId: "chan-1",
            publishedAt: "2024-05-01T00:00:00Z",
            thumbnails: { medium: { url: "https://img.example/thumb1.jpg" } },
          },
          contentDetails: { duration: "PT3M21S" },
          statistics: { viewCount: "1234567" },
          status: { embeddable: true },
        },
      ],
    });
  })
);

function requestFor(params: Record<string, string> = {}): NextRequest {
  const search = new URLSearchParams({
    room: "AB12",
    url: "https://www.youtube.com/watch?v=vid-abc-123",
    ...params,
  });
  return new NextRequest(`http://localhost/api/youtube/resolve?${search.toString()}`, {
    headers: { "x-forwarded-for": "1.2.3.4" },
  });
}

function seedRoom(overrides: Record<string, unknown> = {}): void {
  h.state.user = { id: "member-id" };
  h.state.isDev = false;
  h.state.rooms = [
    {
      id: "r1",
      code: "AB12",
      host_id: "host-id",
      youtube_api_key: "YT-KEY-ROOM-SECRET-123",
      bar_id: null,
      youtube_safe_search: true,
      ...overrides,
    },
  ];
  h.state.bars = [];
  h.state.members = [{ room_id: "r1", user_id: "member-id", status: "approved" }];
  h.state.pools = [];
  h.state.hostTokens = [];
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  videosMode = "ok";
  videoCalls.length = 0;
  clearCachedHostTokens();
  vi.unstubAllEnvs();
  seedRoom();
});
afterAll(() => {
  server.close();
});

describe("GET /api/youtube/resolve", () => {
  it("sem sessão devolve 401", async () => {
    h.state.user = null;
    const response = await GET(requestFor());
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("link inválido devolve 400 sem chamar o Google", async () => {
    const response = await GET(requestFor({ url: "https://example.com/nao-e-video" }));
    expect(response.status).toBe(400);
    expect(videoCalls).toHaveLength(0);
  });

  it("sala inexistente devolve 404", async () => {
    h.state.rooms = [];
    const response = await GET(requestFor());
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "ROOM_NOT_FOUND" });
  });

  it("não membro devolve 403", async () => {
    h.state.members = [];
    const response = await GET(requestFor());
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "NOT_MEMBER" });
  });

  it("resolve vídeo colado com videos.list (1 unidade) e devolve metadados", async () => {
    const response = await GET(requestFor());

    expect(response.status).toBe(200);
    expect(videoCalls).toEqual([{ id: "vid-abc-123", key: "YT-KEY-ROOM-SECRET-123" }]);
    const body = (await response.json()) as { video: Record<string, unknown> };
    expect(body.video).toMatchObject({
      videoId: "vid-abc-123",
      title: "Love Shack — Karaokê",
      channelTitle: "Karaokê Brasil",
      durationSeconds: 201,
      viewCount: 1234567,
      publishedAt: "2024-05-01T00:00:00Z",
    });
  });

  it("vídeo removido devolve 404", async () => {
    videosMode = "not-found";
    const response = await GET(requestFor());
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "VIDEO_NOT_FOUND" });
  });

  it("vídeo não embutível devolve 422", async () => {
    videosMode = "not-embeddable";
    const response = await GET(requestFor());
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ code: "NOT_EMBEDDABLE" });
  });

  it("sem credencial devolve 503 com dica", async () => {
    seedRoom({ youtube_api_key: null });
    const response = await GET(requestFor());
    expect(response.status).toBe(503);
    const body = (await response.json()) as { code: string; hint?: string };
    expect(body.code).toBe("CREDENTIAL_NOT_CONFIGURED");
    expect(body.hint).toBeTruthy();
    expect(videoCalls).toHaveLength(0);
  });
});
