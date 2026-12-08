import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  user: { id: "member-id" } as { id: string } | null,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: h.user } }) },
  }),
}));

import { GET } from "./route";

function requestFor(q: string): NextRequest {
  return new NextRequest(
    `http://localhost/api/youtube/suggest?q=${encodeURIComponent(q)}`
  );
}

beforeEach(() => {
  h.user = { id: "member-id" };
});
afterEach(() => {
  h.user = { id: "member-id" };
});

describe("GET /api/youtube/suggest", () => {
  it("sem sessão devolve 401", async () => {
    h.user = null;
    const response = await GET(requestFor("ana"));
    expect(response.status).toBe(401);
  });

  it("devolve sugestões locais para o prefixo", async () => {
    const response = await GET(requestFor("ana castela"));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { suggestions: string[] };
    expect(body.suggestions.length).toBeGreaterThan(0);
    expect(body.suggestions.every((s) => s.toLowerCase().includes("ana castela"))).toBe(
      true
    );
  });

  it("query vazia devolve sugestões de destaque (sem chamada externa)", async () => {
    const response = await GET(requestFor("   "));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { suggestions: string[] };
    expect(body.suggestions.length).toBeGreaterThan(0);
  });
});
