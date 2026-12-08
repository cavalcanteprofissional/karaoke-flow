import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import { SongSearch } from "./song-search";
import type { YouTubeVideo } from "@/lib/youtube/types";

const VIDEO: YouTubeVideo = {
  videoId: "abc123",
  title: "Evidências",
  thumbnailUrl: "https://img.youtube.com/vi/abc123/hqdefault.jpg",
  channelTitle: "Chitãozinho",
  durationSeconds: 245,
};

const mocks = vi.hoisted(() => ({
  addSongToQueueAction: vi.fn(),
  replaceQueueSongAction: vi.fn(),
  announceQueueChange: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
  push: vi.fn(),
  /**
   * O que a leitura ao vivo responde. Começa `undefined` (não montado) e os
   * testes que precisam mexer nisso sobrescrevem antes do render.
   */
  useOwnActiveSong: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: (...args: unknown[]) => mocks.push(...args) }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => mocks.toast.success(...args),
    error: (...args: unknown[]) => mocks.toast.error(...args),
  },
}));

vi.mock("@/lib/rooms/queue-actions", () => ({
  addSongToQueueAction: (...args: unknown[]) =>
    mocks.addSongToQueueAction(...args) as unknown,
  replaceQueueSongAction: (...args: unknown[]) =>
    mocks.replaceQueueSongAction(...args) as unknown,
}));

vi.mock("@/lib/consent/geo", () => ({
  captureGeolocation: vi.fn(),
  writeGeoCookie: vi.fn(),
}));

// Pedir/trocar música tem que aparecer na lista dos outros aparelhos da sala
// na hora (2026-09-27) — daí o aviso por broadcast.
vi.mock("@/lib/rooms/room-channel", () => ({
  announceQueueChange: (...args: unknown[]) =>
    mocks.announceQueueChange(...args) as unknown,
}));

/**
 * A leitura ao vivo (Fase 8g) é um hook de realtime com assinatura própria, testado
 * em `use-own-active-song.test.tsx`. Aqui ele é um espelho controlável, porque o
 * que esta suíte precisa provar é que **o botão segue a leitura ao vivo** e não a
 * prop que o servidor mandou uma vez.
 */
vi.mock("@/lib/rooms/use-own-active-song", () => ({
  useOwnActiveSong: (...args: unknown[]) => mocks.useOwnActiveSong(...args) as unknown,
}));

function searchElement(props: Partial<React.ComponentProps<typeof SongSearch>> = {}) {
  return (
    <SongSearch
      roomCode="KARAOKE"
      roomId="room-1"
      userId="user-1"
      presenceOk
      presenceMessage={null}
      requireSongConfirmation={false}
      {...props}
    />
  );
}

function renderSearch(props: Partial<React.ComponentProps<typeof SongSearch>> = {}) {
  return render(searchElement(props));
}

/**
 * `fetch` roteado por URL: a tela agora fala com três rotas (search, suggest,
 * resolve). Devolver o mesmo corpo para todas esconderia justamente o que o
 * teste quer provar (qual rota foi chamada e com qual query string).
 */
function stubFetch(
  handler: (url: string) => { ok?: boolean; status?: number; body: unknown }
) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const result = handler(url);
    return {
      ok: result.ok ?? true,
      status: result.status ?? 200,
      json: async () => result.body,
    };
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

function calledUrls(fn: ReturnType<typeof stubFetch>): string[] {
  return fn.mock.calls.map((call) => String(call[0]));
}

/** Busca na API (debounce de 500 ms) e devolve o botão da primeira música. */
async function searchAndGetReplaceButton(query = "evidencias") {
  fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
    target: { value: query },
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  return screen.getByRole("button", { name: `Trocar por ${VIDEO.title}` });
}

beforeEach(() => {
  vi.useFakeTimers();
  mocks.replaceQueueSongAction.mockResolvedValue({ ok: true });
  mocks.addSongToQueueAction.mockResolvedValue({ ok: true, item: { status: "pending" } });
  mocks.announceQueueChange.mockClear();
  // Sem leitura ao viva, o hook responde "não sei" e a tela segue com a prop.
  mocks.useOwnActiveSong.mockReset();
  mocks.useOwnActiveSong.mockReturnValue(undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ results: [VIDEO] }),
    }))
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("SongSearch — modo troca (Bloco D)", () => {
  it("avisa qual música está sendo trocada e oferece voltar para a fila", () => {
    renderSearch({
      replaceItemId: "item-1",
      replaceItemTitle: "Evidências (toca agora)",
    });

    expect(screen.getByText("Evidências (toca agora)")).toBeInTheDocument();
    expect(screen.getByText(/posição e a aprovação são mantidas/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Voltar para a fila/ })).toHaveAttribute(
      "href",
      "/salas/KARAOKE"
    );
    expect(
      screen.getByPlaceholderText("Buscar a música que vai substituir…")
    ).toBeInTheDocument();
  });

  it("exige confirmação mesmo com require_song_confirmation desligado e troca o item certo", async () => {
    renderSearch({
      replaceItemId: "item-1",
      replaceItemTitle: "Evidências (toca agora)",
    });

    const button = await searchAndGetReplaceButton();
    fireEvent.click(button);

    expect(
      screen.getByRole("heading", { name: /Trocar a música da fila\?/ })
    ).toBeInTheDocument();
    expect(mocks.replaceQueueSongAction).not.toHaveBeenCalled();
    expect(mocks.addSongToQueueAction).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Trocar" }));
    });

    expect(mocks.replaceQueueSongAction).toHaveBeenCalledWith("item-1", VIDEO);
    expect(mocks.addSongToQueueAction).not.toHaveBeenCalled();
  });

  it("sucesso da troca confirma que posição e status foram mantidos", async () => {
    renderSearch({ replaceItemId: "item-1" });

    fireEvent.click(await searchAndGetReplaceButton());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Trocar" }));
    });

    expect(mocks.toast.success).toHaveBeenCalledWith(
      "Evidências — música trocada, posição e status mantidos."
    );
  });

  it("falha da troca mostra o erro da action e não enfileira nada", async () => {
    mocks.replaceQueueSongAction.mockResolvedValue({
      ok: false,
      error: "Esta música já saiu da fila.",
    });
    renderSearch({ replaceItemId: "item-1" });

    fireEvent.click(await searchAndGetReplaceButton());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Trocar" }));
    });

    expect(mocks.toast.error).toHaveBeenCalledWith("Esta música já saiu da fila.");
    expect(mocks.addSongToQueueAction).not.toHaveBeenCalled();
  });

  it("no modo troca o resultado não vira badge 'na fila' (o item segue substituível)", async () => {
    renderSearch({ replaceItemId: "item-1" });

    fireEvent.click(await searchAndGetReplaceButton());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Trocar" }));
    });

    fireEvent.click(screen.getByRole("button", { name: "Limpar busca" }));
    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "outra" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(screen.queryByText("na fila")).toBeNull();
    expect(
      screen.getByRole("button", { name: `Trocar por ${VIDEO.title}` })
    ).toBeInTheDocument();
  });

  it("sem replaceItemId continua no fluxo de adicionar à fila", async () => {
    renderSearch();

    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "evidencias" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    fireEvent.click(
      screen.getByRole("button", { name: `Adicionar ${VIDEO.title} à fila` })
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(mocks.addSongToQueueAction).toHaveBeenCalledWith({
      roomCode: "KARAOKE",
      video: VIDEO,
    });
    expect(mocks.replaceQueueSongAction).not.toHaveBeenCalled();
    expect(
      screen.getByPlaceholderText("Buscar música ou colar um link do YouTube…")
    ).toBeInTheDocument();
  });

  it("permanece na busca depois de pedir a música (dá para pedir várias)", async () => {
    renderSearch();

    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "evidencias" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    fireEvent.click(
      screen.getByRole("button", { name: `Adicionar ${VIDEO.title} à fila` })
    );
    await act(async () => {
      await Promise.resolve();
    });

    // Paridade com o YouTube: pedir música não navega; o badge "na fila"
    // confirma que entrou e a busca continua ali para o próximo pedido.
    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.getByText("na fila")).toBeInTheDocument();
    // E a sala é avisada: era o aviso que não existia, e a lista alheia não
    // atualizava quando alguém pedia/trocava uma música.
    expect(mocks.announceQueueChange).toHaveBeenCalledWith("KARAOKE");
  });

  it("não sai da busca quando a música não entrou na fila", async () => {
    mocks.addSongToQueueAction.mockResolvedValue({
      ok: false,
      error: "Você já tem 3 pedidos aguardando.",
    });
    renderSearch();

    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "evidencias" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    fireEvent.click(
      screen.getByRole("button", { name: `Adicionar ${VIDEO.title} à fila` })
    );
    await act(async () => {
      await Promise.resolve();
    });

    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("na troca de música continua na tela de busca (não é hora de watch party)", async () => {
    renderSearch({ replaceItemId: "item-1", replaceItemTitle: "Evidências" });

    fireEvent.click(await searchAndGetReplaceButton());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Trocar" }));
    });

    expect(mocks.replaceQueueSongAction).toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
    // A troca muda o título/duração que a sala inteira vê: avisa também.
    expect(mocks.announceQueueChange).toHaveBeenCalledWith("KARAOKE");
  });
});

/**
 * A regra de "uma música ativa por participante" (migration `20261004000042`)
 * tem duas metades: o banco decide, e a tela **avisa**. Este bloco cobre a
 * segunda. O que NÃO está aqui, e por quê: a decisão final — a action e a
 * trigger recusam de qualquer jeito (`queue-actions.test.ts` e a série Q do smoke
 * cobrem isso), então um teste de tela "provando a regra" provaria a coisa errada.
 */
describe("SongSearch — uma música ativa por participante", () => {
  /** Busca na API (debounce de 500 ms) e devolve o botão de adicionar. */
  async function searchAndGetAddButton() {
    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "evidencias" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    return screen.getByRole("button", { name: `Adicionar ${VIDEO.title} à fila` });
  }

  it("avisa ANTES que o próximo pedido substitui a música que está na fila", async () => {
    renderSearch({ ownActiveSong: { playing: false, replacedTitle: "Já pedi essa" } });

    const aviso = screen.getByTestId("aviso-substituicao");
    expect(aviso).toHaveTextContent("Já pedi essa");
    expect(aviso).toHaveTextContent("substitui esse pedido");
    // O aviso informa, não impede: ainda dá para pedir.
    expect(await searchAndGetAddButton()).toBeEnabled();
  });

  it("depois do pedido, o toast nomeia a música que saiu da fila", async () => {
    mocks.addSongToQueueAction.mockResolvedValue({
      ok: true,
      item: { status: "pending" },
      replaced: { id: "item-1", title: "Já pedi essa" },
    });
    renderSearch({ ownActiveSong: { playing: false, replacedTitle: "Já pedi essa" } });

    fireEvent.click(await searchAndGetAddButton());
    await act(async () => {
      await Promise.resolve();
    });

    const texto = mocks.toast.success.mock.calls[0][0] as string;
    expect(texto).toContain(VIDEO.title);
    expect(texto).toContain("Já pedi essa");
    expect(texto).toContain("saiu da fila");
  });

  it("com a música tocando, trava o botão e explica que é para esperar", async () => {
    renderSearch({ ownActiveSong: { playing: true, replacedTitle: "Tocando pra mim" } });

    const aviso = screen.getByTestId("aviso-tocando");
    expect(aviso).toHaveTextContent("Tocando pra mim");
    expect(aviso).toHaveTextContent("quando ela terminar");
    expect(await searchAndGetAddButton()).toBeDisabled();
    // Nada de aviso de substituição: só uma regra por vez.
    expect(screen.queryByTestId("aviso-substituicao")).toBeNull();
  });

  it("sem música ativa, nenhum aviso aparece — o caso comum não muda", async () => {
    renderSearch({ ownActiveSong: { playing: false, replacedTitle: null } });

    expect(screen.queryByTestId("aviso-substituicao")).toBeNull();
    expect(screen.queryByTestId("aviso-tocando")).toBeNull();

    fireEvent.click(await searchAndGetAddButton());
    await act(async () => {
      await Promise.resolve();
    });

    expect(mocks.addSongToQueueAction).toHaveBeenCalled();
    expect(mocks.toast.success.mock.calls[0][0] as string).not.toContain("saiu da fila");
  });

  /**
   * A regressão do "demora para pedir a próxima" (Fase 8g).
   *
   * A música terminou **na TV**, dentro da RPC `claim_next_song`, e o celular não
   * é avisado por nada disso: a prop `ownActiveSong` é do primeiro render. Com só
   * ela, o botão ficava travado com "você já tem uma música tocando" até o
   * cliente voltar para a página — na prática, o F5. Aqui a leitura ao vivo
   * responde que acabou e o botão abre **sem nenhuma navegação**.
   */
  it("o botão destrava sozinho quando a música acaba, sem recarregar a página", async () => {
    mocks.useOwnActiveSong.mockReturnValue({ playing: true, title: "Tocando pra mim" });
    const { rerender } = renderSearch({
      ownActiveSong: { playing: true, replacedTitle: "Tocando pra mim" },
    });

    expect(await searchAndGetAddButton()).toBeDisabled();
    expect(screen.getByTestId("aviso-tocando")).toBeInTheDocument();

    // A faixa acabou na TV e o realtime chegou: nada de novo pedido, nada de F5.
    mocks.useOwnActiveSong.mockReturnValue({ playing: false, title: null });
    rerender(
      searchElement({
        ownActiveSong: { playing: true, replacedTitle: "Tocando pra mim" },
      })
    );

    expect(await searchAndGetAddButton()).toBeEnabled();
    expect(screen.queryByTestId("aviso-tocando")).toBeNull();
  });

  /**
   * Quem manda é a leitura ao vivo. Se a prop velha do servidor vencesse, o
   * botão ficaria preso mesmo com o realtime dizendo que a música acabou — que
   * é exatamente o defeito que a Fase 8g fecha.
   */
  it("a leitura ao vivo tem precedência sobre a prop velha do servidor", async () => {
    mocks.useOwnActiveSong.mockReturnValue({ playing: false, title: null });
    renderSearch({ ownActiveSong: { playing: true, replacedTitle: "Tocando pra mim" } });

    expect(await searchAndGetAddButton()).toBeEnabled();
    expect(screen.queryByTestId("aviso-tocando")).toBeNull();
  });

  /**
   * A leitura ao viva devolveu `undefined` (assinatura sem resposta, rede, ou
   * primeiro render): aí a prop do servidor é a reserva, e a tela continua
   * mostrando o que o servidor respondeu em vez de fingir que pode pedir.
   */
  it("sem leitura ao vivo, o valor do servidor ainda vale", async () => {
    mocks.useOwnActiveSong.mockReturnValue(undefined);
    renderSearch({ ownActiveSong: { playing: true, replacedTitle: "Tocando pra mim" } });

    expect(await searchAndGetAddButton()).toBeDisabled();
    expect(screen.getByTestId("aviso-tocando")).toHaveTextContent("Tocando pra mim");
  });

  it("a troca autorizada ignora a trava — ali o limite é outro", async () => {
    renderSearch({
      replaceItemId: "item-1",
      replaceItemTitle: "Tocando pra mim",
      ownActiveSong: { playing: true, replacedTitle: "Tocando pra mim" },
    });

    // Sem botão de adicionar e sem o aviso de "toca agora": a trava é do pedido.
    expect(screen.queryByRole("button", { name: /Adicionar/ })).toBeNull();
    expect(screen.queryByTestId("aviso-tocando")).toBeNull();

    fireEvent.click(await searchAndGetReplaceButton());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Trocar" }));
    });

    expect(mocks.replaceQueueSongAction).toHaveBeenCalled();
  });
});

/**
 * Fase 8f — o que a tela mostra quando a busca falha.
 *
 * O defeito reportado era duplo no cliente: (1) uma resposta HTTP com erro
 * caía no `catch` e virava "Falha de rede", culpando a internet da pessoa; e
 * (2) mesmo com a mensagem certa, não havia o passo a seguir — o dono do bar
 * ficava sem saber o que fazer.
 */
describe("SongSearch — erros de busca (Fase 8f)", () => {
  /** Faz a busca responder com um corpo JSON de erro e devolve a tela. */
  async function searchWithError(body: Record<string, unknown>, status = 502) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status,
        json: async () => body,
      }))
    );
    renderSearch({ isHost: true });
    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "evidencias" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
  }

  it("erro de configuração mostra o passo do servidor e o atalho de configurações", async () => {
    await searchWithError({
      error: "Nenhuma credencial do YouTube configurada para este bar.",
      code: "CREDENTIAL_NOT_CONFIGURED",
      hint: "O dono do bar precisa salvar uma chave da YouTube Data API v3 nas configurações da sala.",
    });

    expect(
      screen.getByText(/precisa salvar uma chave da YouTube Data API v3/)
    ).toBeTruthy();
    // Fase 17: a chave virou card da tela do bar; sala sem bar cai no player,
    // que é a home de configuração do host.
    expect(screen.getByRole("link", { name: /abrir configurações/i })).toHaveAttribute(
      "href",
      "/salas/KARAOKE/player"
    );
  });

  it("erro de configuração com bar leva para /bar/[codigo]", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 502,
        json: async () => ({
          error: "Nenhuma credencial do YouTube configurada para este bar.",
          code: "CREDENTIAL_NOT_CONFIGURED",
          hint: "O dono do bar precisa salvar uma chave da YouTube Data API v3 nas configurações do bar.",
        }),
      }))
    );
    renderSearch({ isHost: true, barCode: "BARZADA" });

    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "evidencias" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(screen.getByRole("link", { name: /configurações do bar/i })).toHaveAttribute(
      "href",
      "/bar/BARZADA"
    );
  });

  it("chave com restrição de origem mostra o passo do Google Cloud", async () => {
    await searchWithError({
      error:
        "A chave do YouTube deste bar tem restrição de origem e a busca não consegue usar.",
      code: "KEY_RESTRICTED",
      hint: "No Google Cloud, edite a chave e deixe as restrições sem restrição.",
    });

    expect(screen.getByText(/No Google Cloud/)).toBeTruthy();
  });

  // Quem não é host não tem onde salvar chave nenhuma: mostrar um botão que leva a uma
  // tela onde ela não pode agir seria pior que não mostrar nada.
  it("participante não-dev vê o passo, mas sem o atalho", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 503,
        json: async () => ({
          error: "Nenhuma credencial do YouTube configurada para este bar.",
          code: "CREDENTIAL_NOT_CONFIGURED",
          hint: "O dono do bar precisa salvar uma chave nas configurações da sala.",
        }),
      }))
    );
    renderSearch({ isHost: false });
    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "evidencias" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(screen.getByText(/O dono do bar precisa salvar uma chave/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: /configurações da sala/i })).toBeNull();
  });

  // O teste que fecha o defeito: HTTP 503 NÃO pode virar "falha de rede".
  it("resposta HTTP de erro nunca aparece como 'falha de rede'", async () => {
    await searchWithError({
      error: "A busca está temporariamente indisponível.",
      code: "SERVER_MISCONFIGURED",
    });

    expect(screen.queryByText(/Falha de rede/)).toBeNull();
    expect(screen.getByText("A busca está temporariamente indisponível.")).toBeTruthy();
  });

  // Um proxy devolvendo HTML num 500 não pode virar "falha de rede" nem
  // estourar exceção no `response.json()`.
  it("resposta sem JSON válido não quebra a tela nem vira 'falha de rede'", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 500,
        json: async () => {
          throw new SyntaxError("Unexpected token < in JSON");
        },
      }))
    );
    renderSearch();
    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "evidencias" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(screen.queryByText(/Falha de rede/)).toBeNull();
    expect(screen.getByText("Não foi possível buscar agora.")).toBeTruthy();
  });

  // Só `fetch` recusado é rede. Offline, DNS, CORS bloqueado.
  it("só fetch recusado diz 'falha de rede'", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      })
    );
    renderSearch();
    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "evidencias" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(screen.getByText("Falha de rede ao buscar músicas.")).toBeTruthy();
  });

  it("rate limit continua dizendo para aguardar", async () => {
    await searchWithError(
      {
        error: "Você buscou demais. Espere um pouco e tente de novo.",
        code: "RATE_LIMITED",
      },
      429
    );

    expect(screen.getByText(/aguarde um pouco\)/)).toBeTruthy();
    // Rate limit não é problema de configuração: nada de atalho para o host.
    expect(screen.queryByRole("link", { name: /configurações da sala/i })).toBeNull();
  });
});

/**
 * Fase B (2026-12-07): paridade de interação com o YouTube — sugestões, link
 * colado, "carregar mais" e filtros. Só a primeira página é automática; as
 * demais custam 100 unidades cada e por isso são um clique explícito.
 */
describe("SongSearch — paridade com o YouTube", () => {
  const VIDEO_2: YouTubeVideo = {
    ...VIDEO,
    videoId: "def456",
    title: "Outra música",
  };

  it("completa a busca com sugestões locais e busca ao escolher uma", async () => {
    const fetchFn = stubFetch((url) =>
      url.includes("/api/youtube/suggest")
        ? { body: { suggestions: ["Ana Castela", "Ana Castela karaokê"] } }
        : { body: { results: [VIDEO], nextPageToken: null } }
    );
    renderSearch();

    const input = screen.getByLabelText("Buscar música no YouTube");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "ana" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    fireEvent.click(screen.getByRole("button", { name: "Ana Castela" }));
    expect(input).toHaveValue("Ana Castela");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(
      calledUrls(fetchFn).some(
        (url) =>
          url.includes("/api/youtube/search") &&
          (url.includes("q=Ana+Castela") || url.includes("q=Ana%20Castela"))
      )
    ).toBe(true);
  });

  it("cola um link e resolve via videos.list (1 unidade), sem search.list", async () => {
    const fetchFn = stubFetch((url) =>
      url.includes("/api/youtube/resolve")
        ? { body: { video: VIDEO } }
        : { body: { results: [], nextPageToken: null } }
    );
    renderSearch();

    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "https://youtu.be/dQw4w9WgXcQ" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    const urls = calledUrls(fetchFn);
    expect(urls.some((url) => url.includes("/api/youtube/resolve"))).toBe(true);
    expect(urls.some((url) => url.includes("/api/youtube/search"))).toBe(false);
    expect(
      screen.getByRole("button", { name: `Adicionar ${VIDEO.title} à fila` })
    ).toBeInTheDocument();
  });

  it("carrega a próxima página com pageToken e junta sem duplicar", async () => {
    const fetchFn = stubFetch((url) =>
      url.includes("pageToken=P2")
        ? { body: { results: [VIDEO_2, VIDEO], nextPageToken: null } }
        : { body: { results: [VIDEO], nextPageToken: "P2" } }
    );
    renderSearch();

    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "evidencias" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Carregar mais/ }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(
      calledUrls(fetchFn).some(
        (url) => url.includes("/api/youtube/search") && url.includes("pageToken=P2")
      )
    ).toBe(true);
    expect(screen.getByText(VIDEO.title)).toBeInTheDocument();
    expect(screen.getByText(VIDEO_2.title)).toBeInTheDocument();
    // O vídeo repetido aparece uma vez só.
    expect(screen.getAllByText(VIDEO.title)).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Carregar mais/ })).toBeNull();
  });

  it("desliga o ranking de karaokê e some o parâmetro da busca", async () => {
    const fetchFn = stubFetch(() => ({
      body: { results: [VIDEO], nextPageToken: null },
    }));
    renderSearch();

    fireEvent.change(screen.getByLabelText("Buscar música no YouTube"), {
      target: { value: "evidencias" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    const searchUrls = () =>
      calledUrls(fetchFn).filter((url) => url.includes("/api/youtube/search"));
    expect(searchUrls().at(-1)).toContain("karaoke=1");

    fireEvent.click(screen.getByRole("button", { name: /Karaokê primeiro/ }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(searchUrls().at(-1)).not.toContain("karaoke=1");
  });
});
