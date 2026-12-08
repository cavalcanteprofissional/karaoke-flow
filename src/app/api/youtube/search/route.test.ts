import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { setupServer } from "msw/node";
import { http, HttpResponse } from "msw";

import { clearCachedAppToken } from "@/lib/youtube/app-oauth";
import { clearCachedHostTokens } from "@/lib/youtube/host-oauth";

const h = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  type GeoValue = string | null;

  const state = {
    user: null as { id: string } | null,
    geo: new Map<string, GeoValue>(),
    songCache: new Map<
      string,
      { results: Row[]; next_page_token?: string | null; created_at: string }
    >(),
    hostTokens: new Map<string, { refresh_token: string }>(),
    // Papel `dev` da sessão — a trava da Fase 8f. Fica no banco
    // (`dev_accounts`), não numa env, então o mock responde a `is_dev`.
    isDev: false,
    tables: {
      rooms: [] as Row[],
      bars: [] as Row[],
      members: [] as Row[],
    },
    // Pools da plataforma (migration 20261005000043): só service role lê.
    pools: [] as Row[],
  };

  type WalkableQuery = {
    select(): WalkableQuery;
    eq(field: string, value: unknown): WalkableQuery;
    maybeSingle(): Promise<{ data: unknown }>;
    upsert(row: Record<string, unknown>): Promise<{ error: null; data: null }>;
  };

  const createQuery = (table: string, admin: boolean): WalkableQuery => {
    const conditions: Array<[string, unknown]> = [];
    const query: WalkableQuery = {
      select(): WalkableQuery {
        return query;
      },
      eq(field: string, value: unknown): WalkableQuery {
        conditions.push([field, value]);
        return query;
      },
      maybeSingle: async () => {
        if (admin && table === "song_cache") {
          const key = conditions.find(([f]) => f === "query_normalized")?.[1];
          return {
            data:
              (key !== undefined &&
                typeof key === "string" &&
                state.songCache.get(key)) ||
              null,
          };
        }
        if (admin && table === "youtube_oauth_tokens") {
          const hostId = conditions.find(([f]) => f === "host_id")?.[1];
          return {
            data:
              hostId !== undefined && typeof hostId === "string"
                ? (state.hostTokens.get(hostId) ?? null)
                : null,
          };
        }
        // `rooms_public` (migration 20260930038) é a view sem as colunas
        // sensíveis; nos fixtures ela resolve para as mesmas linhas de `rooms`,
        // porque o que o teste observa aqui é a sala e a participação, não o shape.
        // A chave é lida pelo client de service role, e o `select` da rota para
        // `rooms_public` é o que impede o participante de pedi-la.
        const key = table === "rooms_public" ? "rooms" : table;
        const rows =
          table === "room_members"
            ? state.tables.members
            : table === "youtube_credential_pools"
              ? state.pools
              : (state.tables[key as keyof typeof state.tables] ?? []);
        const match = rows.find((row: Row) =>
          conditions.every(([field, value]) => row[field] === value)
        );
        return { data: match ?? null };
      },
      upsert: async (row: Row) => {
        if (table === "song_cache") {
          const normalized = row.query_normalized as string;
          state.songCache.set(normalized, {
            results: (row.results as Row[]) ?? [],
            next_page_token: (row.next_page_token as string | null) ?? null,
            created_at: new Date().toISOString(),
          });
        }
        if (table === "youtube_oauth_tokens") {
          state.hostTokens.set(row.host_id as string, {
            refresh_token: row.refresh_token as string,
          });
        }
        return { error: null, data: null };
      },
    };
    return query;
  };

  return {
    state,
    reset(config: {
      rooms?: Row[];
      bars?: Row[];
      members?: Row[];
      pools?: Row[];
      isDev?: boolean;
    }) {
      state.tables.rooms = config.rooms ?? [];
      state.tables.bars = config.bars ?? [];
      state.tables.members = config.members ?? [];
      state.pools = config.pools ?? [];
      state.isDev = config.isDev ?? false;
      state.user = { id: "member-id" };
      state.geo.clear();
      state.songCache.clear();
      state.hostTokens.clear();
    },
    makeSupabase: () => ({
      auth: {
        getUser: async () => ({ data: { user: state.user } }),
      },
      // `is_dev` é a RPC que decide se os degraus "dono do produto" da cadeia
      // de credencial são alcançáveis. `isDevAccount` falha fechada em erro,
      // então o mock de `rpc` precisa devolver o papel explicitamente.
      rpc: async (name: string) => {
        if (name === "is_dev") return { data: state.isDev, error: null };
        return { data: null, error: { message: `rpc ${name} não mockada` } };
      },
      from: (table: string) => createQuery(table, false),
    }),
    makeAdmin: () => ({
      from: (table: string) => createQuery(table, true),
    }),
  };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = h.state.geo.get(name);
      return value !== undefined && value !== null ? { value } : undefined;
    },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => h.makeSupabase(),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdmin: () => h.makeAdmin(),
}));

import { GET } from "./route";

const ROOM_KEY = "YT-KEY-ROOM-SECRET-123";

let googleMode: "ok" | "quota" | "search-error" = "ok";
const searchCalls: Array<{
  q: string | null;
  key: string | null;
  auth: string | null;
  safe: string | null;
  duration: string | null;
  order: string | null;
  pageToken: string | null;
  maxResults: string | null;
}> = [];

const server = setupServer(
  http.post("https://oauth2.googleapis.com/token", () =>
    HttpResponse.json({ access_token: "ya29.TEST_ACCESS", expires_in: 3600 })
  ),
  http.get("https://www.googleapis.com/youtube/v3/search", ({ request }) => {
    const url = new URL(request.url);
    searchCalls.push({
      q: url.searchParams.get("q"),
      key: url.searchParams.get("key"),
      auth: request.headers.get("authorization"),
      safe: url.searchParams.get("safeSearch"),
      duration: url.searchParams.get("videoDuration"),
      order: url.searchParams.get("order"),
      pageToken: url.searchParams.get("pageToken"),
      maxResults: url.searchParams.get("maxResults"),
    });
    if (googleMode === "quota") {
      return HttpResponse.json(
        {
          error: {
            code: 403,
            message: "The quota for the project was exceeded.",
            errors: [{ reason: "quotaExceeded", message: "..." }],
          },
        },
        { status: 403 }
      );
    }
    if (googleMode === "search-error") {
      return HttpResponse.json(
        { error: { code: 500, message: "nope" } },
        { status: 500 }
      );
    }
    return HttpResponse.json({
      nextPageToken: "NEXT-PAGE",
      items: [
        {
          id: { kind: "youtube#video", videoId: "vid-abc-123" },
          snippet: {
            title: "Love Shack — Karaokê",
            channelTitle: "Karaokê Brasil",
            thumbnails: { medium: { url: "https://img.example/thumb1.jpg" } },
          },
        },
        {
          id: { videoId: "vid-def-456" },
          snippet: { title: "Total Eclipse Song", channelTitle: "Chorus" },
        },
      ],
    });
  }),
  http.get("https://www.googleapis.com/youtube/v3/videos", () =>
    HttpResponse.json({
      items: [
        { id: "vid-abc-123", contentDetails: { duration: "PT3M21S" } },
        { id: "vid-def-456", contentDetails: { duration: "PT4M5S" } },
      ],
    })
  )
);

function requestFor(extra: Record<string, string> = {}): NextRequest {
  return new NextRequest("http://localhost/api/youtube/search?room=AB12&q=kate%20bush", {
    headers: { "x-forwarded-for": "1.2.3.4", ...extra },
  });
}

function seedRoom(overrides: Record<string, unknown> = {}): void {
  h.reset({
    rooms: [
      {
        id: "r1",
        code: "AB12",
        host_id: "host-id",
        youtube_api_key: ROOM_KEY,
        bar_id: "b1",
        ...overrides,
      },
    ],
    bars: [
      {
        id: "b1",
        latitude: -23.55066,
        longitude: -46.63338,
        raio_permitido_metros: 150,
      },
    ],
    members: [{ room_id: "r1", user_id: "member-id", status: "approved" }],
  });
  h.state.geo.set(
    "kf-geo",
    JSON.stringify({
      status: "granted",
      coords: { latitude: -23.55066, longitude: -46.63337 },
      ts: new Date().toISOString(),
    })
  );
}

function setGeoCookie(latitude: number, longitude: number): void {
  h.state.geo.set(
    "kf-geo",
    JSON.stringify({
      status: "granted",
      coords: { latitude, longitude },
      ts: new Date().toISOString(),
    })
  );
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  googleMode = "ok";
  searchCalls.length = 0;
  clearCachedAppToken();
  // O cache de token do host é por instância de módulo (Fase 8f); sem limpar
  // aqui, o caso do OAuth do host contaminaria o seguinte.
  clearCachedHostTokens();
  vi.unstubAllEnvs();
  h.reset({});
});
afterAll(() => {
  server.close();
});

describe("GET /api/youtube/search", () => {
  it("não autenticado retorna 401", async () => {
    h.reset({});
    h.state.user = null;
    const response = await GET(requestFor());
    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe("UNAUTHENTICATED");
    expect(searchCalls).toHaveLength(0);
  });

  it("sala não encontrada retorna 404", async () => {
    h.reset({});
    const response = await GET(requestFor());
    expect(response.status).toBe(404);
    expect((await response.json()).code).toBe("ROOM_NOT_FOUND");
  });

  it("membro pendente retorna 403 PENDING", async () => {
    h.reset({
      rooms: [
        {
          id: "r1",
          code: "AB12",
          host_id: "host-id",
          youtube_api_key: ROOM_KEY,
          bar_id: null,
        },
      ],
      members: [{ room_id: "r1", user_id: "member-id", status: "pending" }],
    });
    const response = await GET(requestFor());
    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("PENDING");
    expect(searchCalls).toHaveLength(0);
  });

  it("busca com sucesso usando a chave do bar, cache miss", async () => {
    seedRoom();
    const response = await GET(requestFor());

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      results: Array<{ videoId: string; title: string; durationSeconds: number | null }>;
      cached: boolean;
      source: string;
    };
    expect(body.cached).toBe(false);
    expect(body.source).toBe("room");
    expect(body.results).toEqual([
      {
        videoId: "vid-abc-123",
        title: "Love Shack — Karaokê",
        thumbnailUrl: "https://img.example/thumb1.jpg",
        channelTitle: "Karaokê Brasil",
        channelId: null,
        publishedAt: null,
        durationSeconds: 201,
        viewCount: null,
      },
      {
        videoId: "vid-def-456",
        title: "Total Eclipse Song",
        thumbnailUrl: null,
        channelTitle: "Chorus",
        channelId: null,
        publishedAt: null,
        durationSeconds: 245,
        viewCount: null,
      },
    ]);
    expect(searchCalls).toHaveLength(1);
    expect(searchCalls[0].key).toBe(ROOM_KEY);
  });

  it("repassa filtros e página e devolve nextPageToken", async () => {
    seedRoom();
    const response = await GET(
      new NextRequest(
        "http://localhost/api/youtube/search?room=AB12&q=kate%20bush&duration=long&order=viewCount&karaoke=1&pageToken=P2",
        { headers: { "x-forwarded-for": "1.2.3.4" } }
      )
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { nextPageToken: string | null };
    expect(body.nextPageToken).toBe("NEXT-PAGE");
    expect(searchCalls).toHaveLength(1);
    expect(searchCalls[0].duration).toBe("long");
    expect(searchCalls[0].order).toBe("viewCount");
    expect(searchCalls[0].pageToken).toBe("P2");
    expect(searchCalls[0].maxResults).toBe("25");
  });

  it("a chave do bar nunca vaza no payload da resposta", async () => {
    seedRoom();
    const response = await GET(requestFor());
    const text = await response.text();
    expect(text).not.toContain(ROOM_KEY);
  });

  it("segunda busca usa o cache compartilhado sem bater no YouTube", async () => {
    seedRoom();
    await GET(requestFor());
    expect(searchCalls).toHaveLength(1);

    const second = await GET(requestFor());
    expect(second.status).toBe(200);
    const body = (await second.json()) as { cached: boolean; source: string | null };
    expect(body.cached).toBe(true);
    expect(body.source).toBeNull();
    expect(searchCalls).toHaveLength(1);
  });

  // `API_ERROR` era o rótulo que escondia a causa (Fase 8f). A recusa do
  // Google agora chega nomeada, e o `hint` diz o passo — que é o que permite ao
  // dono do bar distinguir "cota acabou" de "minha chave está restrita".
  it("cota esgotada do YouTube vira 502 QUOTA_EXHAUSTED com passo", async () => {
    seedRoom();
    googleMode = "quota";
    const response = await GET(requestFor());
    expect(response.status).toBe(502);
    const body = (await response.json()) as {
      error: string;
      code?: string;
      hint?: string;
    };
    expect(body.code).toBe("QUOTA_EXHAUSTED");
    expect(body.error).toContain("cota");
    expect(body.hint).toBeTruthy();
  });

  it("erro do YouTube sem cota recusa nomeada, não texto genérico", async () => {
    seedRoom();
    googleMode = "search-error";
    const response = await GET(requestFor());
    expect(response.status).toBe(502);
    const body = (await response.json()) as { error: string; code?: string };
    expect(body.code).toBe("UNKNOWN");
    expect(body.error).toContain("YouTube");
  });

  it("sem credencial configurada retorna 503 CREDENTIAL_NOT_CONFIGURED", async () => {
    seedRoom({ youtube_api_key: null });
    const previous = process.env.YOUTUBE_API_KEY;
    delete process.env.YOUTUBE_API_KEY;
    const response = await GET(requestFor());
    if (previous !== undefined) process.env.YOUTUBE_API_KEY = previous;
    expect(response.status).toBe(503);
    const body = (await response.json()) as { code: string; hint?: string };
    expect(body.code).toBe("CREDENTIAL_NOT_CONFIGURED");
    expect(body.hint).toContain("configurações da sala");
    expect(searchCalls).toHaveLength(0);
  });

  it("rate limit por ip:usuário retorna 429 com Retry-After", async () => {
    seedRoom();
    h.state.user = { id: "rl-user" };

    const url = new URL("http://localhost/api/youtube/search");
    url.searchParams.set("room", "AB12");
    url.searchParams.set("q", "love");
    const many = new NextRequest(url, { headers: { "x-forwarded-for": "1.2.3.4" } });

    let allowed = 0;
    let blocked: number | null = null;
    let retryAfter: string | null = null;
    for (let i = 0; i < 70; i++) {
      const response = await GET(many);
      if (response.status === 429) {
        blocked = response.status;
        retryAfter = response.headers.get("Retry-After");
        break;
      }
      allowed += 1;
    }
    expect(allowed).toBe(60);
    expect(blocked).toBe(429);
    expect(retryAfter).toMatch(/^\d+$/);
  });

  it("participante fora do raio do bar é bloqueado (OUTSIDE_BAR)", async () => {
    seedRoom();
    setGeoCookie(-23.6, -46.7);
    const response = await GET(requestFor());
    expect(response.status).toBe(403);
    const body = (await response.json()) as { code: string; geoRequired: boolean };
    expect(body.code).toBe("OUTSIDE_BAR");
    expect(body.geoRequired).toBe(true);
    expect(searchCalls).toHaveLength(0);
  });

  it("participante dentro do raio consegue buscar", async () => {
    seedRoom();
    const response = await GET(requestFor());
    expect(response.status).toBe(200);
    expect((await response.json()).cached).toBe(false);
  });

  it("bar sem coords + participante sem geo é bloqueado (GEO_UNAVAILABLE)", async () => {
    h.reset({
      rooms: [
        {
          id: "r1",
          code: "AB12",
          host_id: "host-id",
          youtube_api_key: ROOM_KEY,
          bar_id: null,
        },
      ],
      members: [{ room_id: "r1", user_id: "member-id", status: "approved" }],
    });
    const response = await GET(requestFor());
    expect(response.status).toBe(403);
    const body = (await response.json()) as { code: string; geoRequired: boolean };
    expect(body.code).toBe("GEO_UNAVAILABLE");
    expect(body.geoRequired).toBe(true);
  });

  it("o host é isento do geo gate", async () => {
    seedRoom();
    h.state.user = { id: "host-id" };
    const response = await GET(requestFor());
    expect(response.status).toBe(200);
    expect((await response.json()).source).toBe("room");
  });

  it("token OAuth do host é enviado como Bearer e a key não vaza", async () => {
    seedRoom({ youtube_api_key: null });
    vi.stubEnv("YOUTUBE_OAUTH_CLIENT_ID", "client.web");
    vi.stubEnv("YOUTUBE_OAUTH_CLIENT_SECRET", "secret");
    await h.makeAdmin().from("youtube_oauth_tokens").upsert({
      host_id: "host-id",
      refresh_token: "host-refresh",
    });
    h.state.user = { id: "host-id" };

    const response = await GET(requestFor());
    expect(response.status).toBe(200);
    expect((await response.json()).source).toBe("host");
    expect(searchCalls).toHaveLength(1);
    expect(searchCalls[0].key).toBeNull();
    expect(searchCalls[0].auth).toBe("Bearer ya29.TEST_ACCESS");
  });

  it("token OAuth do app é enviado como Bearer (sem chave de dev)", async () => {
    seedRoom({ youtube_api_key: null });
    h.state.isDev = true;
    vi.stubEnv("YOUTUBE_OAUTH_CLIENT_ID", "client.web");
    vi.stubEnv("YOUTUBE_OAUTH_CLIENT_SECRET", "secret");
    vi.stubEnv("YOUTUBE_APP_REFRESH_TOKEN", "app-refresh");

    const response = await GET(requestFor());
    expect(response.status).toBe(200);
    expect((await response.json()).source).toBe("app");
    expect(searchCalls[0].key).toBeNull();
    expect(searchCalls[0].auth).toBe("Bearer ya29.TEST_ACCESS");
  });

  // ── A trava da Fase 8f, no nível da rota ───────────────────────────────────
  it("a chave de dev NÃO é alcançada por participante que não é dev", async () => {
    seedRoom({ youtube_api_key: null });
    vi.stubEnv("YOUTUBE_API_KEY", "AIzaSy-DEV-KEY");

    const response = await GET(requestFor());
    expect(response.status).toBe(503);
    expect((await response.json()).code).toBe("CREDENTIAL_NOT_CONFIGURED");
    expect(searchCalls).toHaveLength(0);
  });

  it("a chave de dev é alcançada pela conta dev, local e remoto", async () => {
    seedRoom({ youtube_api_key: null });
    h.state.isDev = true;
    vi.stubEnv("YOUTUBE_API_KEY", "AIzaSy-DEV-KEY");

    const response = await GET(requestFor());
    expect(response.status).toBe(200);
    expect((await response.json()).source).toBe("dev");
    expect(searchCalls[0].key).toBe("AIzaSy-DEV-KEY");
  });

  it("pool da plataforma é usado quando a política do bar é platform_pool", async () => {
    seedRoom({ youtube_api_key: null });
    h.state.tables.bars = [
      {
        id: "b1",
        latitude: -23.55066,
        longitude: -46.63338,
        raio_permitido_metros: 150,
        youtube_credential_policy: "platform_pool",
        youtube_pool_id: "pool-1",
      },
    ];
    h.state.pools = [{ id: "pool-1", api_key: "POOL-KEY-123", active: true }];

    const response = await GET(requestFor());
    expect(response.status).toBe(200);
    // A chave da plataforma é tão secreta quanto a do bar: o `source` diz de
    // onde veio, e o texto inteiro não pode conter a chave.
    const raw = await response.text();
    expect(raw).not.toContain("POOL-KEY-123");
    expect((JSON.parse(raw) as { source: string }).source).toBe("platform");
    expect(searchCalls[0].key).toBe("POOL-KEY-123");
  });

  it("pool inativo não vira 503 de servidor: vira CREDENTIAL_NOT_CONFIGURED", async () => {
    seedRoom({ youtube_api_key: null });
    h.state.tables.bars = [
      {
        id: "b1",
        latitude: -23.55066,
        longitude: -46.63338,
        raio_permitido_metros: 150,
        youtube_credential_policy: "platform_pool",
        youtube_pool_id: "pool-1",
      },
    ];
    h.state.pools = [{ id: "pool-1", api_key: "POOL-KEY-123", active: false }];

    const response = await GET(requestFor());
    expect(response.status).toBe(503);
    const body = (await response.json()) as { code: string; hint?: string };
    expect(body.code).toBe("CREDENTIAL_NOT_CONFIGURED");
    // O texto não manda o dono configurar uma chave que a política dele proíbe.
    expect(body.hint).not.toContain("configurações da sala");
    expect(searchCalls).toHaveLength(0);
  });

  it("own_only não lê o pool, mesmo com a coluna apontada", async () => {
    seedRoom({ youtube_api_key: null });
    h.state.tables.bars = [
      {
        id: "b1",
        latitude: -23.55066,
        longitude: -46.63338,
        raio_permitido_metros: 150,
        youtube_credential_policy: "own_only",
        // Estado que o trigger da migration 43 proíbe; se a rota obedecesse
        // só o id, este bar usaria a chave da plataforma.
        youtube_pool_id: "pool-1",
      },
    ];
    h.state.pools = [{ id: "pool-1", api_key: "POOL-KEY-123", active: true }];

    const response = await GET(requestFor());
    expect(response.status).toBe(503);
    expect(searchCalls).toHaveLength(0);
  });

  // Item 6: a sala decide o filtro de conteúdo explícito da busca.
  it("por padrão a busca do YouTube vai com safeSearch=strict", async () => {
    seedRoom();
    const response = await GET(requestFor());
    expect(response.status).toBe(200);
    expect(searchCalls[0].safe).toBe("strict");
  });

  it("sala com youtube_safe_search=false busca com safeSearch=none", async () => {
    seedRoom({ youtube_safe_search: false });
    const response = await GET(requestFor());
    expect(response.status).toBe(200);
    expect(searchCalls[0].safe).toBe("none");
  });

  it("ligado e desligado não compartilham cache", async () => {
    seedRoom({ youtube_safe_search: true });
    await GET(requestFor());
    expect(searchCalls).toHaveLength(1);

    // Mesma query, filtro diferente → precisa bater no YouTube de novo.
    h.state.tables.rooms[0].youtube_safe_search = false;
    const second = await GET(requestFor());
    expect((await second.json()).cached).toBe(false);
    expect(searchCalls).toHaveLength(2);
    expect(searchCalls[1].safe).toBe("none");
  });
});
