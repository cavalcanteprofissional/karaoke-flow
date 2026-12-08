"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Link2,
  LoaderCircle,
  MapPin,
  Music2,
  Plus,
  Repeat2,
  Search,
  Settings2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SongConfirmDialog } from "@/components/rooms/song-confirm-dialog";
import { captureGeolocation, writeGeoCookie } from "@/lib/consent/geo";
import { addSongToQueueAction, replaceQueueSongAction } from "@/lib/rooms/queue-actions";
import { ownQueueFullMessage } from "@/lib/rooms/queue";
import { announceQueueChange } from "@/lib/rooms/room-channel";
import { useOwnActiveSong } from "@/lib/rooms/use-own-active-song";
import { formatDurationSeconds, formatViewCount } from "@/lib/youtube/format";
import type {
  YouTubeDurationFilter,
  YouTubeOrder,
  YouTubeVideo,
} from "@/lib/youtube/types";
import { looksLikeYouTubeInput } from "@/lib/youtube/url";

type SearchState =
  | { kind: "idle" }
  | { kind: "loading" }
  | {
      kind: "results";
      results: YouTubeVideo[];
      nextPageToken: string | null;
      loadingMore?: boolean;
    }
  | {
      kind: "error";
      message: string;
      code?: string;
      geoRequired?: boolean;
      /**
       * O passo a seguir escrito no servidor (`hint`). Só aparece para quem
       * pode agir: o host da sala. Ver `OWNER_ACTIONS`.
       */
      hint?: string | null;
      /** Esta falha é de configuração do bar, não da rede nem do Google. */
      ownerAction?: boolean;
    };

type LinkState =
  | { kind: "loading" }
  | { kind: "ready"; video: YouTubeVideo }
  | { kind: "error"; message: string; code?: string }
  | null;

const DURATION_OPTIONS: Array<{ value: YouTubeDurationFilter; label: string }> = [
  { value: "any", label: "Qualquer duração" },
  { value: "short", label: "Curtas (até 4 min)" },
  { value: "medium", label: "Médias (4–20 min)" },
  { value: "long", label: "Longas (20 min+)" },
];

const ORDER_OPTIONS: Array<{ value: YouTubeOrder; label: string }> = [
  { value: "relevance", label: "Mais relevantes" },
  { value: "viewCount", label: "Mais vistas" },
  { value: "date", label: "Mais recentes" },
  { value: "rating", label: "Melhor avaliadas" },
  { value: "title", label: "Ordem alfabética" },
];

type SongSearchProps = {
  roomCode: string;
  presenceOk: boolean;
  presenceMessage: string | null;
  /** `rooms.require_song_confirmation`: abre o modal antes de adicionar (Bloco B). */
  requireSongConfirmation: boolean;
  /**
   * Bloco D: id do item da fila que está sendo trocado. search vira troca — a
   * confirmação é obrigatória mesmo com `require_song_confirmation` desligado,
   * porque aqui a ação é sobrescrever o pedido de outra pessoa.
   */
  replaceItemId?: string;
  /** Título do item trocado, só para o texto do modal. */
  replaceItemTitle?: string | null;
  /**
   * Uma música ativa por participante (migration `20261004000042`). Este é o
   * valor do **primeiro render**, lido no servidor por `readOwnActiveSong`.
   * `{ playing: true }` trava os botões — é a sua música tocando e trocá-la
   * cortaria o áudio da TV — e `{ replacedTitle }` avisa que aquele pedido sai da
   * fila quando o próximo entrar.
   *
   * Ele sozinho **não** basta (Fase 8g): como prop de Server Component ele
   * envelhece sem aviso, e a música vira `played` na TV, por dentro de uma RPC
   * que não avisa o celular. Quem manda no botão é `useOwnActiveSong`, que lê o
   * mesmo valor ao vivo; este segue sendo o valor inicial, para a tela não piscar
   * antes de hidratar.
   */
  ownActiveSong?: { playing: boolean; replacedTitle: string | null };
  /**
   * Modo no-stop (Fase 19): várias músicas ativas por pessoa até `maxActive`,
   * sem substituição. Com ele, o aviso "tocando" e o de substituição dão lugar
   * ao contador e à mensagem de teto.
   */
  noStop?: boolean;
  maxActive?: number;
  /** `rooms.id` — a assinatura do realtime é filtrada por sala. */
  roomId: string;
  /** O autor dos pedidos: a leitura ao vivo é só das músicas dele. */
  userId: string;
  /**
   * Esta pessoa é o host da sala? Decide se o passo de configuração vem
   * acompanhado do atalho para as configurações — porque só o host tem onde
   * salvar a chave (ver `OWNER_ACTION_CODES`). Também isenta da trava de música
   * ativa, que é por participante.
   */
  isHost?: boolean;
  /**
   * Código do bar da sala (`null` quando a sala não tem casa). Fase 17: a
   * chave de API virou card da tela `/bar/[codigo]`, então o atalho do passo
   * de configuração vai para lá — sala sem bar cai no `/salas/[codigo]/player`,
   * que é a home de configuração do host e guarda a própria chave.
   */
  barCode?: string | null;
};

const DEBOUNCE_MS = 500;
const SUGGEST_DEBOUNCE_MS = 180;

/**
 * Códigos que a busca devolve quando o problema é CONFIGURAÇÃO DO BAR, e não a
 * rede nem o Google (Fase 8f).
 *
 * A distinção importa porque cada grupo tem um interlocutor e um conserto
 * diferentes:
 *
 *  - `CREDENTIAL_NOT_CONFIGURED`: o bar nunca configurou credencial. Quem
 *    resolve é o host, em `/salas/<código>` (Configurações).
 *  - `KEY_INVALID`, `KEY_RESTRICTED`, `API_NOT_ENABLED`, `SCOPES_INSUFFICIENT`:
 *    existe credencial, e ela é rejeitada. O conserto é no Google Cloud ou
 *    reconectando a conta — repetir a busca não muda nada.
 *  - `QUOTA_EXHAUSTED`: conserto é de infraestrutura (chave nova ou pool).
 *
 * Antes, todos caíam no mesmo texto genérico e a pessoa achava que era a
 * internet dela.
 */
const OWNER_ACTION_CODES = new Set([
  "CREDENTIAL_NOT_CONFIGURED",
  "KEY_INVALID",
  "KEY_RESTRICTED",
  "API_NOT_ENABLED",
  "SCOPES_INSUFFICIENT",
  "QUOTA_EXHAUSTED",
]);

/**
 * Lê a resposta como JSON sem deixar a exceção escapar.
 *
 * A rota responde JSON sempre (Fase 8f), mas um proxy ou o próprio Next pode
 * devolver HTML num 500 — e `response.json()` nesse caso lança, caindo no
 * `catch` de rede com uma mentira. Aqui o parse é tolerante e o corpo vira
 * objeto vazio, então a tela mostra a mensagem padrão e o status continua
 * disponíveis.
 */
async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const parsed = await response.json();
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function SongSearch({
  roomCode,
  roomId,
  userId,
  presenceOk,
  presenceMessage,
  requireSongConfirmation,
  replaceItemId,
  replaceItemTitle,
  ownActiveSong,
  noStop = false,
  maxActive = 1,
  isHost = false,
  barCode = null,
}: SongSearchProps) {
  const isReplace = Boolean(replaceItemId);
  /**
   * A leitura ao vivo (Fase 8g). A regra é a mesma do servidor
   * (`ownActiveSongView`); o que muda aqui é **quando** ela é lida. Sem isto,
   * a música que acabava na TV continuava travando o botão até o cliente
   * navegar de novo.
   */
  const liveOwn = useOwnActiveSong({
    roomId,
    roomCode,
    userId,
    isHost,
    noStop,
    maxActive,
    initial: ownActiveSong
      ? { playing: ownActiveSong.playing, title: ownActiveSong.replacedTitle }
      : undefined,
  });
  /**
   * Quem manda é o valor ao vivo; a prop do servidor entra como reserva para o
   * instante antes da primeira leitura e para o caso de a assinatura não entregar
   * nada. `undefined` do hook é "não sei" — não trava nem destrava sozinho.
   */
  const ownSong = {
    playing: liveOwn?.playing ?? ownActiveSong?.playing ?? false,
    replacedTitle: liveOwn?.title ?? ownActiveSong?.replacedTitle ?? null,
    noStop: liveOwn?.noStop ?? noStop,
    activeCount: liveOwn?.activeCount ?? 0,
    maxActive: liveOwn?.maxActive ?? maxActive,
  };
  /**
   * A trava do player não vale para a troca autorizada (Bloco D): ali quem troca é
   * o host, ou o próprio autor em item que não está tocando, e a ação segue valendo
   * — é a fila do participante que a regra limita, não o texto da busca.
   */
  const ownSongPlaying = !isReplace && ownSong.playing;
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>({ kind: "idle" });
  const [link, setLink] = useState<LinkState>(null);
  // O padrão do produto é karaokê: o ranking local põe karaokê no topo sem
  // esconder o resto. O chip desliga quando a pessoa quer o clipe original.
  const [duration, setDuration] = useState<YouTubeDurationFilter>("any");
  const [order, setOrder] = useState<YouTubeOrder>("relevance");
  const [karaoke, setKaraoke] = useState(true);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestIndex, setSuggestIndex] = useState(-1);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<YouTubeVideo | null>(null);
  const [granting, setGranting] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const loadMoreRef = useRef<AbortController | null>(null);

  const canSearch = presenceOk;

  useEffect(() => {
    if (!canSearch) return;
    const trimmed = query.trim();
    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;
    loadMoreRef.current?.abort();
    loadMoreRef.current = null;

    if (!trimmed) return;

    const timer = setTimeout(async () => {
      // Link colado não passa pela `search.list`: `videos.list` custa 1
      // unidade em vez de 100 e já diz se o vídeo é embutível.
      if (looksLikeYouTubeInput(trimmed)) {
        setState({ kind: "idle" });
        setLink({ kind: "loading" });
        try {
          const response = await fetch(
            `/api/youtube/resolve?room=${encodeURIComponent(roomCode)}&url=${encodeURIComponent(trimmed)}`,
            { signal: controller.signal, headers: { Accept: "application/json" } }
          );
          const body = (await readJson(response)) as {
            video?: YouTubeVideo;
            error?: string;
            code?: string;
          };
          if (controller.signal.aborted) return;
          if (!response.ok || !body.video) {
            setLink({
              kind: "error",
              message: body.error ?? "Não foi possível carregar este link.",
              code: body.code,
            });
          } else {
            setLink({ kind: "ready", video: body.video });
          }
        } catch {
          if (!controller.signal.aborted) {
            setLink({ kind: "error", message: "Falha de rede ao carregar o link." });
          }
        }
        return;
      }

      setLink(null);
      setState({ kind: "loading" });
      const params = new URLSearchParams({ room: roomCode, q: trimmed });
      if (duration !== "any") params.set("duration", duration);
      if (order !== "relevance") params.set("order", order);
      if (karaoke) params.set("karaoke", "1");

      try {
        const response = await fetch(`/api/youtube/search?${params.toString()}`, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        const body = (await readJson(response)) as {
          results?: YouTubeVideo[];
          nextPageToken?: string | null;
          error?: string;
          code?: string;
          geoRequired?: boolean;
          hint?: string;
        };
        if (!controller.signal.aborted) {
          if (!response.ok) {
            setState({
              kind: "error",
              message: body.error ?? "Não foi possível buscar agora.",
              code: body.code,
              geoRequired: body.geoRequired,
              hint: body.hint ?? null,
              ownerAction: body.code ? OWNER_ACTION_CODES.has(body.code) : false,
            });
          } else {
            setState({
              kind: "results",
              results: body.results ?? [],
              nextPageToken: body.nextPageToken ?? null,
            });
          }
        }
      } catch {
        // Só aqui — `fetch` recusado, offline, DNS — "falha de rede" é a
        // descrição correta. Qualquer resposta HTTP, mesmo 500 com HTML, tem
        // que sair pelo caminho de cima com o código: foi isso que fazia um
        // erro de configuração do bar aparecer como "falha de rede".
        if (!controller.signal.aborted) {
          setState({ kind: "error", message: "Falha de rede ao buscar músicas." });
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, duration, order, karaoke, roomCode, canSearch]);

  // Sugestões locais. Só custo de rede próprio; sem endpoint do Google.
  useEffect(() => {
    if (!canSearch || !suggestOpen) return;
    const trimmed = query.trim();
    if (looksLikeYouTubeInput(trimmed)) return;
    const controller = new AbortController();
    suggestAbortRef.current?.abort();
    suggestAbortRef.current = controller;

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/youtube/suggest?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal, headers: { Accept: "application/json" } }
        );
        if (!response.ok) return;
        const body = (await readJson(response)) as { suggestions?: unknown };
        if (controller.signal.aborted) return;
        const list = Array.isArray(body.suggestions)
          ? body.suggestions.filter((item): item is string => typeof item === "string")
          : [];
        setSuggestions(list.slice(0, 8));
        setSuggestIndex(-1);
      } catch {
        // Sugestão é enfeite: falhar em silêncio não pode atrapalhar a busca.
      }
    }, SUGGEST_DEBOUNCE_MS);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, suggestOpen, canSearch]);

  function selectSuggestion(value: string) {
    setQuery(value);
    setSuggestOpen(false);
    setSuggestions([]);
    setSuggestIndex(-1);
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!suggestOpen || suggestions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSuggestIndex((index) => (index + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSuggestIndex((index) => (index <= 0 ? suggestions.length - 1 : index - 1));
    } else if (event.key === "Enter" && suggestIndex >= 0) {
      event.preventDefault();
      selectSuggestion(suggestions[suggestIndex]);
    } else if (event.key === "Escape") {
      setSuggestOpen(false);
    }
  }

  async function handleLoadMore() {
    if (state.kind !== "results") return;
    if (!state.nextPageToken || state.loadingMore) return;

    const token = state.nextPageToken;
    const controller = new AbortController();
    loadMoreRef.current = controller;
    setState({ ...state, loadingMore: true });

    const params = new URLSearchParams({
      room: roomCode,
      q: query.trim(),
      pageToken: token,
    });
    if (duration !== "any") params.set("duration", duration);
    if (order !== "relevance") params.set("order", order);
    if (karaoke) params.set("karaoke", "1");

    try {
      const response = await fetch(`/api/youtube/search?${params.toString()}`, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      const body = (await readJson(response)) as {
        results?: YouTubeVideo[];
        nextPageToken?: string | null;
        error?: string;
      };
      if (controller.signal.aborted) return;
      if (!response.ok) {
        toast.error(body.error ?? "Não foi possível carregar mais músicas.");
        setState((prev) =>
          prev.kind === "results" ? { ...prev, loadingMore: false } : prev
        );
        return;
      }
      const more = body.results ?? [];
      setState((prev) => {
        if (prev.kind !== "results") return prev;
        const seen = new Set(prev.results.map((video) => video.videoId));
        const merged = [...prev.results];
        for (const video of more) {
          if (seen.has(video.videoId)) continue;
          seen.add(video.videoId);
          merged.push(video);
        }
        return {
          kind: "results",
          results: merged,
          nextPageToken: body.nextPageToken ?? null,
          loadingMore: false,
        };
      });
    } catch {
      if (!controller.signal.aborted) {
        toast.error("Falha de rede ao carregar mais músicas.");
        setState((prev) =>
          prev.kind === "results" ? { ...prev, loadingMore: false } : prev
        );
      }
    }
  }

  async function handleGrantLocation() {
    setGranting(true);
    const geo = await captureGeolocation();
    if (geo.status === "denied") {
      toast.error(
        "Permissão de localização negada. Habilite no navegador para pedir músicas."
      );
    } else if (geo.status === "unavailable") {
      toast.error("Não foi possível obter sua localização neste dispositivo.");
    } else {
      writeGeoCookie(geo);
      window.location.reload();
      return;
    }
    setGranting(false);
  }

  function handleAdd(video: YouTubeVideo) {
    if (adding) return;
    if (!isReplace && added.has(video.videoId)) return;
    // Há de vir na prop, mas a trava é repetida aqui: é o botão que a pessoa
    // realmente toca, e um clique no tempo certo entre o render e o clique
    // mostraria uma busca que aceita pedidos que o servidor vai recusar.
    if (ownSongPlaying) {
      toast.error(
        ownSong.noStop
          ? ownQueueFullMessage(ownSong.maxActive)
          : "Você já tem uma música tocando nesta sala. Dá para pedir outra quando ela terminar."
      );
      return;
    }
    if (requireSongConfirmation || isReplace) {
      setConfirming(video);
      return;
    }
    void addToQueue(video);
  }

  async function addToQueue(video: YouTubeVideo) {
    setAdding(video.videoId);
    if (replaceItemId) {
      const result = await replaceQueueSongAction(replaceItemId, video);
      setAdding(null);
      setConfirming(null);
      if (result.ok) {
        // A troca muda título/duração do item que TODO mundo vê na lista: os
        // aparelhos da sala precisam reler (o poll de 10s cobre quem não ouvir).
        void announceQueueChange(roomCode);
        toast.success(`${video.title} — música trocada, posição e status mantidos.`);
        return;
      }
      toast.error(result.error ?? "Não foi possível trocar a música.");
      return;
    }

    const result = await addSongToQueueAction({ roomCode, video });
    setAdding(null);
    setConfirming(null);
    if (result.ok) {
      setAdded((prev) => new Set(prev).add(video.videoId));
      // A sala precisa ver o pedido chegar na hora — em especial o host, que é
      // quem aprova, e os outros participantes, que era o que não acontecia.
      void announceQueueChange(roomCode);
      const label =
        result.item.status === "pending" ? "aguardando aprovação do host" : "na fila";
      /**
       * O aviso pós-ação cita a música que SAIU, não só a que entrou: sem o
       * título anterior o participante vê o pedido novo e só percebe a troca
       * quando a música some da lista. `result.replaced` vem do servidor porque
       * foi a trigger que apagou — a tela não pode adivinhar o que o banco fez.
       */
      toast.success(
        result.replaced
          ? `${video.title} — ${label}. “${result.replaced.title}” saiu da fila: cada participante tem uma música ativa por vez.`
          : `${video.title} — ${label}`
      );
      // Permanece na busca (paridade com o YouTube): dá para pedir várias
      // músicas seguidas sem ir e voltar. O badge "na fila" marca o que já
      // entrou, e o link no topo leva à fila quando a pessoa terminar.
    } else {
      if (result.geoRequired) {
        toast.error(result.error);
        window.location.reload();
        return;
      }
      toast.error(result.error ?? "Não foi possível adicionar a música.");
    }
  }

  function renderResult(video: YouTubeVideo, keyPrefix = "") {
    const durationLabel = formatDurationSeconds(video.durationSeconds);
    const views = formatViewCount(video.viewCount);
    const isAdded = !isReplace && added.has(video.videoId);
    return (
      <li
        key={`${keyPrefix}${video.videoId}`}
        className="border-border bg-background flex items-center gap-3 rounded-xl border p-2"
      >
        <div className="relative shrink-0">
          {video.thumbnailUrl ? (
            <div
              className="bg-muted relative aspect-video w-[120px] rounded-lg"
              style={{
                backgroundImage: `url(${video.thumbnailUrl})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
              aria-hidden
            />
          ) : (
            <div className="bg-muted flex aspect-video w-[120px] items-center justify-center rounded-lg">
              <Music2 className="text-muted-foreground size-5" />
            </div>
          )}
          {durationLabel && (
            <span className="absolute right-1 bottom-1 rounded bg-black/80 px-1 text-xs font-medium text-white">
              {durationLabel}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-medium">{video.title}</p>
          {(video.channelTitle || views) && (
            <p className="text-muted-foreground truncate text-xs">
              {video.channelTitle ?? ""}
              {video.channelTitle && views ? " · " : ""}
              {views ?? ""}
            </p>
          )}
        </div>
        {isAdded ? (
          <Badge variant="secondary">na fila</Badge>
        ) : (
          <Button
            size="icon"
            onClick={() => handleAdd(video)}
            disabled={adding === video.videoId || ownSongPlaying}
            aria-label={
              isReplace ? `Trocar por ${video.title}` : `Adicionar ${video.title} à fila`
            }
            title={
              ownSongPlaying
                ? ownSong.noStop
                  ? `Você já tem ${ownSong.maxActive} músicas na fila nesta sala`
                  : "Você já tem uma música tocando nesta sala"
                : isReplace
                  ? "Trocar por esta música"
                  : "Adicionar à fila"
            }
          >
            {adding === video.videoId ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : isReplace ? (
              <Repeat2 className="size-4" />
            ) : (
              <Plus className="size-4" />
            )}
          </Button>
        )}
      </li>
    );
  }

  function placesLabel() {
    if (!query.trim()) {
      return (
        <p className="text-muted-foreground text-sm">
          Digite o nome da música (ou artista) para buscar no YouTube. Você também pode
          colar o link de um vídeo.
        </p>
      );
    }
    if (looksLikeYouTubeInput(query.trim())) {
      if (!link || link.kind === "loading") {
        return (
          <span className="text-muted-foreground flex items-center gap-2 text-sm">
            <LoaderCircle className="size-4 animate-spin" />
            lendo o link do YouTube…
          </span>
        );
      }
      if (link.kind === "error") {
        return (
          <div className="flex flex-col gap-2">
            <p className="text-muted-foreground text-sm">{link.message}</p>
            {link.code === "NOT_EMBEDDABLE" && (
              <p className="text-muted-foreground text-xs">
                Dica: procure a versão “karaokê” ou “ao vivo” — alguns clipes oficiais
                bloqueiam o player.
              </p>
            )}
          </div>
        );
      }
      return <ul className="flex flex-col gap-2">{renderResult(link.video, "link-")}</ul>;
    }
    switch (state.kind) {
      case "loading":
        return (
          <span className="text-muted-foreground flex items-center gap-2 text-sm">
            <LoaderCircle className="size-4 animate-spin" />
            buscando no YouTube…
          </span>
        );
      case "results":
        if (state.results.length === 0) {
          return (
            <p className="text-muted-foreground text-sm">
              Nada encontrado. Tente outra busca ou colar um link.
            </p>
          );
        }
        return (
          <div className="flex flex-col gap-2">
            <ul className="flex flex-col gap-2">
              {state.results.map((video) => renderResult(video))}
            </ul>
            {/* Só a primeira página é automática: cada "page" custa 100
                unidades, então carregar mais é uma escolha explícita. */}
            {state.nextPageToken && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleLoadMore()}
                disabled={state.loadingMore}
                className="w-fit rounded-full"
              >
                {state.loadingMore ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <Plus className="size-3.5" />
                )}
                Carregar mais
              </Button>
            )}
          </div>
        );
      case "error":
        return (
          <div className="flex flex-col gap-2">
            <p className="text-muted-foreground text-sm">
              {state.message}
              {state.code === "RATE_LIMITED" && " (aguarde um pouco)"}
            </p>
            {state.geoRequired && (
              <Button size="sm" onClick={handleGrantLocation} disabled={granting}>
                {granting ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <MapPin className="size-3.5" />
                )}
                Permitir localização
              </Button>
            )}
            {/**
             * O passo do host. Só aparece quando o código é de configuração, e o
             * texto vem do servidor (`hint`): a tela não inventa instrução sobre
             * Google Cloud, porque errar o passo aqui manda a pessoa procurar
             * coisa que não existe.
             *
             * Sem link para o participante não-dev: ele não tem onde salvar
             * chave nenhuma, e um botão que leva a uma tela onde ele não pode
             * agir é pior que nenhum.
             */}
            {state.ownerAction && state.hint && (
              <div className="border-border bg-muted/40 flex flex-col gap-2 rounded-xl border p-3">
                <p className="text-sm">{state.hint}</p>
                {isHost && (
                  <Button asChild size="sm" variant="outline" className="w-fit">
                    <Link
                      href={barCode ? `/bar/${barCode}` : `/salas/${roomCode}/player`}
                    >
                      <Settings2 className="size-3.5" />
                      {barCode ? "Abrir configurações do bar" : "Abrir configurações"}
                    </Link>
                  </Button>
                )}
              </div>
            )}
          </div>
        );
      default:
        return null;
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {!presenceOk && (
        <div className="border-warning/40 bg-warning/10 flex items-start gap-2 rounded-xl border p-3 text-sm">
          <MapPin className="text-warning mt-0.5 size-4 shrink-0" />
          <div className="flex flex-col gap-2">
            <p>
              {presenceMessage ??
                "Precisamos da sua localização para confirmar que você está no bar."}
            </p>
            <div>
              <Button size="sm" onClick={handleGrantLocation} disabled={granting}>
                {granting ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <MapPin className="size-3.5" />
                )}
                Permitir localização
              </Button>
            </div>
          </div>
        </div>
      )}

      {/**
       * Aviso do no-stop (Fase 19): contador enquanto há vaga e a mensagem de
       * teto quando ela acaba. Substitui os dois avisos clássicos, que falam de
       * uma música só.
       */}
      {!isReplace && ownSong.noStop && (
        <div
          className="border-warning/40 bg-warning/10 flex items-start gap-2 rounded-xl border p-3 text-sm"
          data-testid="aviso-no-stop"
        >
          {ownSong.playing ? (
            <>
              <X className="text-warning mt-0.5 size-4 shrink-0" />
              <p>{ownQueueFullMessage(ownSong.maxActive)}</p>
            </>
          ) : (
            <>
              <Plus className="text-warning mt-0.5 size-4 shrink-0" />
              <p>
                Modo no-stop: você já tem{" "}
                <span className="text-foreground font-medium">
                  {ownSong.activeCount} de {ownSong.maxActive}
                </span>{" "}
                músicas na fila nesta sala. Ainda dá para pedir mais.
              </p>
            </>
          )}
        </div>
      )}

      {/**
       * Aviso ANTES da ação (a escolha do usuário foi avisar nos dois momentos):
       * quando existe uma ativa, o próximo pedido sai da fila. Sem esta frase a
       * substituição só apareceria no toast depois do clique, e a pessoa já teria
       * clicado achando que as duas iam tocar.
       */}
      {!isReplace && !ownSong.noStop && !ownSong.playing && ownSong.replacedTitle && (
        <div
          className="border-warning/40 bg-warning/10 flex items-start gap-2 rounded-xl border p-3 text-sm"
          data-testid="aviso-substituicao"
        >
          <Repeat2 className="text-warning mt-0.5 size-4 shrink-0" />
          <p>
            Você já tem{" "}
            <span className="text-foreground font-medium">{ownSong.replacedTitle}</span>{" "}
            na fila. Pedir outra música substitui esse pedido — cada participante tem uma
            música ativa por vez.
          </p>
        </div>
      )}

      {ownSongPlaying && !ownSong.noStop && (
        <div
          className="border-warning/40 bg-warning/10 flex items-start gap-2 rounded-xl border p-3 text-sm"
          data-testid="aviso-tocando"
        >
          <Music2 className="text-warning mt-0.5 size-4 shrink-0" />
          <p>
            {ownSong.replacedTitle ? (
              <>
                <span className="text-foreground font-medium">
                  {ownSong.replacedTitle}
                </span>{" "}
                está tocando agora.
              </>
            ) : (
              "Sua música está tocando agora."
            )}{" "}
            Dá para pedir outra quando ela terminar.
          </p>
        </div>
      )}

      {isReplace && (
        <div className="flex flex-col gap-2">
          <Button asChild size="sm" variant="ghost" className="w-fit">
            <Link href={`/salas/${roomCode}`}>
              <ArrowLeft className="size-4" />
              Voltar para a fila
            </Link>
          </Button>
          <p className="text-muted-foreground text-sm">
            Trocando a música{" "}
            <span className="text-foreground font-medium">
              {replaceItemTitle ?? "da fila"}
            </span>
            . A posição e a aprovação são mantidas.
          </p>
        </div>
      )}

      <div className="relative">
        {looksLikeYouTubeInput(query.trim()) ? (
          <Link2 className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        ) : (
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        )}
        <Input
          value={query}
          disabled={canSearch === false}
          onChange={(event) => {
            const value = event.target.value;
            setQuery(value);
            setSuggestOpen(true);
            // Limpar aqui (e não no efeito) evita setState síncrono no efeito,
            // que o lint do React Compiler barra.
            if (!value.trim()) {
              setState({ kind: "idle" });
              setLink(null);
            }
            if (looksLikeYouTubeInput(value.trim())) {
              setSuggestions([]);
              setSuggestIndex(-1);
            }
          }}
          onFocus={() => setSuggestOpen(true)}
          onBlur={() => setTimeout(() => setSuggestOpen(false), 120)}
          onKeyDown={handleSearchKeyDown}
          autoComplete="off"
          role="combobox"
          aria-expanded={suggestOpen && suggestions.length > 0}
          aria-controls="song-search-suggestions"
          aria-autocomplete="list"
          aria-activedescendant={
            suggestIndex >= 0 ? `song-search-suggestion-${suggestIndex}` : undefined
          }
          placeholder={
            isReplace
              ? "Buscar a música que vai substituir…"
              : "Buscar música ou colar um link do YouTube…"
          }
          className="h-12 rounded-xl pr-9 pl-9 text-base"
          aria-label="Buscar música no YouTube"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSuggestions([]);
              setLink(null);
              setState({ kind: "idle" });
            }}
            className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2"
            aria-label="Limpar busca"
          >
            <X className="size-4" />
          </button>
        )}

        {suggestOpen && suggestions.length > 0 && (
          <ul
            id="song-search-suggestions"
            role="listbox"
            aria-label="Sugestões de busca"
            className="border-border bg-popover text-popover-foreground absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border p-1 shadow-md"
          >
            {suggestions.map((suggestion, index) => (
              <li
                key={suggestion}
                id={`song-search-suggestion-${index}`}
                role="option"
                aria-selected={index === suggestIndex}
              >
                <button
                  type="button"
                  // `preventDefault` mantém o foco no input, senão o blur
                  // fecha a lista antes do clique.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectSuggestion(suggestion)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm ${
                    index === suggestIndex ? "bg-muted" : "hover:bg-muted/60"
                  }`}
                >
                  <Search className="text-muted-foreground size-3.5 shrink-0" />
                  <span className="truncate">{suggestion}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground flex items-center gap-1 text-xs">
          <SlidersHorizontal className="size-3.5" />
          Filtros
        </span>
        <button
          type="button"
          onClick={() => setKaraoke((value) => !value)}
          aria-pressed={karaoke}
          className={`inline-flex h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
            karaoke
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background text-muted-foreground hover:text-foreground"
          }`}
        >
          <Music2 className="size-3.5" />
          Karaokê primeiro
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-11 gap-1 rounded-full px-3 text-xs"
            >
              {DURATION_OPTIONS.find((option) => option.value === duration)?.label}
              <ChevronDown className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {DURATION_OPTIONS.map((option) => (
              <DropdownMenuItem
                key={option.value}
                onSelect={() => setDuration(option.value)}
              >
                <Check
                  className={`size-3.5 ${
                    duration === option.value ? "opacity-100" : "opacity-0"
                  }`}
                />
                {option.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-11 gap-1 rounded-full px-3 text-xs"
            >
              {ORDER_OPTIONS.find((option) => option.value === order)?.label}
              <ChevronDown className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {ORDER_OPTIONS.map((option) => (
              <DropdownMenuItem
                key={option.value}
                onSelect={() => setOrder(option.value)}
              >
                <Check
                  className={`size-3.5 ${
                    order === option.value ? "opacity-100" : "opacity-0"
                  }`}
                />
                {option.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {placesLabel()}

      <SongConfirmDialog
        video={confirming}
        busy={adding === confirming?.videoId}
        mode={isReplace ? "replace" : "add"}
        replaceItemTitle={replaceItemTitle ?? null}
        onCancel={() => setConfirming(null)}
        onConfirm={(video) => void addToQueue(video)}
      />
    </div>
  );
}
