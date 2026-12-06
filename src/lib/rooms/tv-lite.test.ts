import { describe, expect, it } from "vitest";

import type { PlayerState } from "./playback";
import {
  escapeHtml,
  escapeJsonForHtml,
  renderTvLiteErrorPage,
  renderTvLiteInactivePage,
  renderTvLitePendingPage,
  renderTvLitePlayerPage,
  renderTvLiteStartPage,
  tvLiteStartSeconds,
} from "./tv-lite";

const NOW = Date.parse("2026-01-01T12:00:00.000Z");

function playerState(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    ok: true,
    room: {
      code: "KARAOKE",
      status: "active",
      playback_status: "playing",
      queue_approval_mode: "auto",
      require_song_confirmation: false,
    },
    current: {
      id: "11111111-1111-4111-8111-111111111111",
      position: 0,
      youtube_video_id: "dQw4w9WgXcQ",
      title: "Song <A>",
      duration_seconds: 200,
      status: "playing",
      requested_by: "Ana",
      started_at: new Date(NOW - 12_000).toISOString(),
      elapsed_seconds: 12,
    },
    queue: [
      {
        id: "22222222-2222-4222-8222-222222222222",
        position: 1,
        youtube_video_id: "abc123",
        title: "Próxima",
        duration_seconds: 180,
        status: "approved",
        requested_by: "Bia",
      },
    ],
    pending_count: 2,
    ...overrides,
  };
}

describe("escapeHtml", () => {
  it("escapa os caracteres perigosos do HTML", () => {
    expect(escapeHtml(`<img src="x" onerror='alert(1)'> &`)).toBe(
      "&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp;"
    );
  });
});

describe("escapeJsonForHtml", () => {
  it("impede fechar o script e preserva separadores Unicode", () => {
    const result = escapeJsonForHtml({ title: "</script>\u2028\u2029" });
    expect(result).not.toContain("</script>");
    expect(result).toContain("\\u003c/script>");
    expect(result).toContain("\\u2028");
    expect(result).toContain("\\u2029");
  });
});

describe("tvLiteStartSeconds", () => {
  it("usa started_at quando a sala está tocando", () => {
    expect(tvLiteStartSeconds(playerState(), NOW)).toBe(12);
  });

  it("usa elapsed_seconds quando está pausada", () => {
    const state = playerState({
      room: { ...playerState().room, playback_status: "paused" },
    });
    expect(tvLiteStartSeconds(state, NOW)).toBe(12);
  });

  it("começa do zero sem música atual", () => {
    expect(tvLiteStartSeconds(playerState({ current: null }), NOW)).toBe(0);
  });
});

describe("renderTvLiteStartPage", () => {
  it("oferece o formulário que gera o código", () => {
    const html = renderTvLiteStartPage({});
    expect(html).toContain('action="/tv/lite"');
    expect(html).toContain('method="post"');
    expect(html).toContain("Gerar código");
  });

  it("escapa erro e aviso", () => {
    const html = renderTvLiteStartPage({
      error: "<erro>",
      notice: "<aviso>",
    });
    expect(html).toContain("&lt;erro&gt;");
    expect(html).toContain("&lt;aviso&gt;");
  });
});

describe("renderTvLitePendingPage", () => {
  it("mostra o código e recarrega sozinha", () => {
    const html = renderTvLitePendingPage({
      code: "123456",
      expiresAt: new Date(NOW + 5 * 60_000).toISOString(),
    });
    expect(html).toContain("123456");
    expect(html).toContain('http-equiv="refresh" content="3"');
    expect(html).toContain("Player da TV");
  });

  it("mantém o código grande apesar do estilo base do parágrafo", () => {
    const html = renderTvLitePendingPage({ code: "123456", expiresAt: null });
    expect(html).toContain(".kf-pair-wrap .kf-code{font-family:");
    expect(html).toContain(".kf-pair-wrap .kf-code{font-size:48px");
  });
});

describe("renderTvLitePlayerPage", () => {
  const base = {
    roomCode: "KARAOKE",
    roomName: "Bar do Zé",
    state: playerState(),
    isPrimary: true,
    origin: "http://192.168.0.24:3000",
    qrDataUrl: "data:image/png;base64,abc",
    startSeconds: 12,
  };

  it("embute o estado, o QR e o botão de iniciar", () => {
    const html = renderTvLitePlayerPage(base);
    expect(html).toContain("window.__KF_TV__=");
    expect(html).toContain("KARAOKE");
    expect(html).toContain("data:image/png;base64,abc");
    expect(html).toContain('id="kf-start"');
    expect(html).toContain("Trancar TV");
    expect(html).toContain("Próxima");
  });

  it("não mostra Trancar TV para a TV secundária", () => {
    const html = renderTvLitePlayerPage({ ...base, isPrimary: false });
    expect(html).not.toContain('id="kf-release"');
  });

  it("usa somente CSS e JS compatíveis com webOS antigo", () => {
    const html = renderTvLitePlayerPage(base);
    expect(html).not.toContain("@layer");
    expect(html).not.toContain("oklch");
    expect(html).not.toContain("dvh");
    expect(html).not.toContain(":has(");
    expect(html).not.toContain("const ");
    expect(html).not.toContain("let ");
    expect(html).not.toContain("=>");
    expect(html).not.toContain("fetch(");
  });

  it("escapa títulos no HTML e no JSON embutido", () => {
    const html = renderTvLitePlayerPage(base);
    expect(html).not.toContain("Song <A>");
    expect(html).toContain("Song &lt;A&gt;");
  });

  it("preserva o destaque do código da sala e do kicker no overlay", () => {
    const html = renderTvLitePlayerPage(base);
    expect(html).toContain(".kf-overlay .kf-room-code{font-family:");
    expect(html).toContain(".kf-overlay .kf-kicker{font-size:16px");
  });

  it("estiliza o botão de iniciar e a tela de desconexão", () => {
    const html = renderTvLitePlayerPage(base);
    expect(html).toContain("#kf-start{font-size:24px");
    expect(html).toContain("#kf-disconnect p{font-size:20px");
  });
});

describe("renderTvLiteInactivePage", () => {
  it("avisa que a sala encerrou e oferece novo código", () => {
    const html = renderTvLiteInactivePage({ roomName: "Bar do Zé" });
    expect(html).toContain("Bar do Zé");
    expect(html).toContain("Sala encerrada");
    expect(html).toContain('action="/tv/lite"');
  });
});

describe("renderTvLiteErrorPage", () => {
  it("mostra o erro escapado", () => {
    const html = renderTvLiteErrorPage({ error: "<falha>" });
    expect(html).toContain("&lt;falha&gt;");
  });
});
