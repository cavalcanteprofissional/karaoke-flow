"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type TouchEvent,
} from "react";
import {
  Check,
  Clock,
  Copy,
  GripVertical,
  ListMusic,
  LoaderCircle,
  Mic2,
  MoreVertical,
  Music2,
  Repeat2,
  SkipForward,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { EmptyState } from "@/components/shared/empty-state";
import { createClient } from "@/lib/supabase/client";
import {
  QUEUE_VISIBLE_STATUSES,
  composeQueueOrder,
  moveQueueItem,
  queueStatusView,
} from "@/lib/rooms/queue";
import {
  removeQueueItemAction,
  reorderQueueAction,
  setQueueItemStatusAction,
} from "@/lib/rooms/queue-actions";
import { announcePlaybackChange } from "@/lib/rooms/player-channel";
import { announceQueueChange, subscribeToQueueChanges } from "@/lib/rooms/room-channel";
import { SPECTATOR_QUEUE_NOTICE } from "@/lib/rooms/spectator";
import { formatDurationSeconds } from "@/lib/youtube/format";

export type QueueItem = {
  id: string;
  title: string;
  status: string;
  position: number;
  duration_seconds: number | null;
  thumbnail_url: string | null;
  added_by_user_id: string;
  youtube_video_id: string;
};

type QueueListProps = {
  roomId: string;
  roomCode: string;
  initial: QueueItem[];
  isHost: boolean;
  currentUserId: string;
  /**
   * A tela pode pedir música? `false` para o espectador (entrou fora do raio):
   * ele acompanha a fila, mas não recebe os botões de pedir/trocar. A regra mora
   * em `canRequestSongs` — aqui só chega a resposta.
   */
  canRequest?: boolean;
  /**
   * Fração que explica por que `canRequest` é `false`, para o card da fila.
   * Sem ela o default é a mensagem do espectador (`SPECTATOR_QUEUE_NOTICE`); a
   * página da sala troca pela mensagem da pulseira quando o impedimento é a
   * Fase 18 (regra em `pulseiraBarrada`).
   */
  canRequestNotice?: string | null;
};

/**
 * Rede de segurança da lista: 10s. Curto o bastante para o participante não
 * achar que a tela travou, longo o bastante para não martelar o banco com um
 * celular de participant em cada mesa do bar.
 */
const POLL_MS = 10_000;

/**
 * Janela do "desfazer remoção". O delete só vai ao banco depois disso; nesse
 * meio-tempo a linha some da tela (otimista) e o toast oferece desfazer. Curto
 * o bastante para não segurar lixo, longo o bastante para o dedo errado voltar.
 */
const UNDO_WINDOW_MS = 5_000;

export function QueueList({
  roomId,
  roomCode,
  initial,
  isHost,
  currentUserId,
  canRequest = true,
  canRequestNotice,
}: QueueListProps) {
  const [items, setItems] = useState<QueueItem[]>(initial);
  const [names, setNames] = useState<Map<string, string | null>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);
  /** Ordem das aprovadas durante o drag/⬆/⬇, antes do fetch reconciliar. */
  const [draftOrder, setDraftOrder] = useState<string[] | null>(null);
  /**
   * Ids com delete agendado. O `fetchItems` filtra por eles para um broadcast
   * alheio (ou o poll) não ressuscitar a linha durante a janela de desfazer.
   */
  const pendingRemovalRef = useRef<Set<string>>(new Set());
  const undoTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // `distance` evita que o scroll do celular seja capturado como arrasto; o
  // KeyboardSensor mantém o reorden acessível sem mouse.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const fetchItems = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("queue_items")
      .select(
        "id, title, status, position, duration_seconds, thumbnail_url, added_by_user_id, youtube_video_id"
      )
      .eq("room_id", roomId)
      .in("status", QUEUE_VISIBLE_STATUSES)
      .order("position", { ascending: true })
      .limit(100);
    const list = ((data ?? []) as QueueItem[]).filter(
      (item) => !pendingRemovalRef.current.has(item.id)
    );
    setItems(list);

    // `profiles_public` é uma view (sem FK para PostgREST): o nome de quem pediu
    // vem numa segunda query, como em `PendingEntries`.
    if (list.length > 0) {
      const ids = [...new Set(list.map((item) => item.added_by_user_id))];
      const { data: profiles } = await supabase
        .from("profiles_public")
        .select("id, name")
        .in("id", ids);
      setNames(new Map((profiles ?? []).map((p) => [p.id, p.name])));
    } else {
      setNames(new Map());
    }
  }, [roomId]);

  /**
   * Duas camadas — o `postgres_changes` saiu (2026-10-13). A lista do
   * participante parava de atualizar e nada explicava, então a correção original
   * tinha três camadas. O `postgres_changes` em `queue_items` saiu porque custava
   * **uma mensagem Realtime por aparelho da sala a cada mudança de linha** — e a
   * TV mexe na fila toda vez que puxa a próxima faixa — inflando o consumo do
   * free tier sem cobrir nada que as outras duas camadas já não cubram. Sobram:
   * broadcast de quem mutou (não depende de publicação nem de RLS) e poll de 10s
   * + relê quando a tela volta a ficar visível. Cada camada é barata e vale a
   * redundância porque o custo de uma lista parada é o participante achando que
   * deu errado.
   */
  useEffect(() => {
    // Broadcast: quem mutou a fila (o app ou a TV) avisa, sem depender de RLS/publicação.
    const unsubscribeBroadcast = subscribeToQueueChanges(
      roomCode,
      () => void fetchItems(),
      (status) => {
        if (status === "SUBSCRIBED") {
          // Primeira leitura quando o canal sobe — o mesmo gatilho que o antigo
          // `postgres_changes` dava. Reconcilia o `initial` do servidor sem
          // esperar o poll de 10s. (Chamada em callback de evento externo, não
          // no corpo do efeito.)
          void fetchItems();
          return;
        }
        console.warn(
          `[fila ${roomCode}] realtime da fila em ${status} — caindo no poll de ${POLL_MS / 1000}s.`
        );
      }
    );

    // Poll de segurança, só com a tela visível: TV e celular dormem.
    const poll = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden")
        return;
      void fetchItems();
    }, POLL_MS);

    // O caso real do bar: a tela estava travada e o WS nunca acordou.
    const wake = () => {
      void fetchItems();
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", wake);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("focus", wake);
      window.addEventListener("online", wake);
    }

    return () => {
      clearInterval(poll);
      unsubscribeBroadcast();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", wake);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", wake);
        window.removeEventListener("online", wake);
      }
    };
  }, [roomId, roomCode, fetchItems]);

  /**
   * Remoção com desfazer: a linha some na hora, mas o `delete` só vai ao banco
   * depois de `UNDO_WINDOW_MS`. Enquanto isso o id fica "congelado" em
   * `pendingRemovalRef`, para um refetch não trazer a música de volta.
   */
  function scheduleRemove(item: QueueItem) {
    pendingRemovalRef.current.add(item.id);
    setItems((prev) => prev.filter((i) => i.id !== item.id));

    const timer = setTimeout(async () => {
      undoTimersRef.current.delete(item.id);
      const result = await removeQueueItemAction(item.id);
      if (!result.ok) {
        pendingRemovalRef.current.delete(item.id);
        toast.error(result.error ?? "Não foi possível remover a música.");
        void fetchItems();
        return;
      }
      pendingRemovalRef.current.delete(item.id);
      await Promise.all([
        announcePlaybackChange(roomCode),
        announceQueueChange(roomCode),
      ]);
      void fetchItems();
    }, UNDO_WINDOW_MS);

    undoTimersRef.current.set(item.id, timer);
    toast.success(`${item.title} — removida da fila.`, {
      action: {
        label: "Desfazer",
        onClick: () => undoRemove(item),
      },
    });
  }

  function undoRemove(item: QueueItem) {
    const timer = undoTimersRef.current.get(item.id);
    if (timer) clearTimeout(timer);
    undoTimersRef.current.delete(item.id);
    pendingRemovalRef.current.delete(item.id);
    setItems((prev) =>
      prev.some((i) => i.id === item.id)
        ? prev
        : [...prev, item].sort((a, b) => a.position - b.position)
    );
  }

  async function moderate(item: QueueItem, action: "approved" | "rejected" | "remove") {
    if (busy) return;
    if (action === "remove") {
      scheduleRemove(item);
      return;
    }

    setBusy(item.id);
    // Otimista: o participante vê o efeito na hora; o fetch ao final reconcilia.
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, status: action } : i))
    );

    const result = await setQueueItemStatusAction(item.id, action);
    setBusy(null);

    if (!result.ok) {
      toast.error(result.error ?? "Não foi possível atualizar a música.");
      void fetchItems();
      return;
    }
    // Duas audiências, um aviso cada: a TV (que pode estar ociosa e precisa
    // puxar a próxima) e os aparelhos da sala (a lista de quem está com o
    // celular na mão). Em paralelo, para não somar latência.
    await Promise.all([announcePlaybackChange(roomCode), announceQueueChange(roomCode)]);
    // Reconcilia posição/status localmente. O aviso para a sala (e para a TV) já
    // saiu por broadcast acima; a lista não depende mais do `postgres_changes`.
    void fetchItems();
  }

  /**
   * Grava a nova ordem na fila. O `reorder_queue` exige a fila visível INTEIRA,
   * então compomos [tocando, aprovadas na ordem escolhida, pendentes] — as
   * pendentes ficam sempre no fim porque ainda não entraram na ordem do host.
   * `movedId` é a música que o host moveu à mão: no no-stop ela vira "fixada" e o
   * rodízio não a desloca; fora do no-stop o banco ignora.
   */
  async function commitOrder(approvedIds: string[], movedId: string) {
    const nextApproved = approvedIds.filter((id) =>
      items.some((item) => item.id === id && item.status === "approved")
    );
    if (JSON.stringify(nextApproved) === JSON.stringify(approved.map((i) => i.id))) {
      return;
    }

    setDraftOrder(nextApproved);
    setBusy("order");
    const payload = composeQueueOrder({
      playing: playing.map((item) => item.id),
      pending: pending.map((item) => item.id),
      approved: nextApproved,
    });
    const result = await reorderQueueAction(roomId, payload, movedId);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error ?? "Não foi possível reordenar a fila.");
    }
    // A TV mostra a ordem da fila e a sala mostra a lista: sem o aviso, os dois
    // ficariam com a ordem antiga até o poll.
    await Promise.all([announcePlaybackChange(roomCode), announceQueueChange(roomCode)]);
    // O realtime também avisa, mas o fetch garante a ordem real (reconcilia
    // `STALE_QUEUE` e qualquer approve/remove que tenha corrido em paralelo).
    void fetchItems().finally(() => setDraftOrder(null));
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const current = approved.map((item) => item.id);
    const from = current.indexOf(String(active.id));
    const to = current.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    void commitOrder(arrayMove(current, from, to), String(active.id));
  }

  const pending = items.filter((item) => item.status === "pending");
  // O host vê as pendentes no bloco de aprovação acima; para o participante elas
  // continuam na lista com o badge "aguardando aprovação".
  const rest = isHost ? items.filter((item) => item.status !== "pending") : items;
  const waiting = isHost ? pending : [];
  // Só o item em reprodução e as aprovadas formam a ordem que o host controla:
  // tocando fica fixo no topo e pendentes não entram no reorden.
  const playing = rest.filter((item) => item.status === "playing");
  const approved = rest.filter((item) => item.status === "approved");
  const approvedIds = draftOrder ?? approved.map((item) => item.id);
  const ordered = approvedIds
    .map((id) => approved.find((item) => item.id === id))
    .filter((item): item is QueueItem => Boolean(item));

  function requesterName(item: QueueItem) {
    if (item.added_by_user_id === currentUserId) return "você";
    return names.get(item.added_by_user_id) ?? "Participante";
  }

  function metaLine(item: QueueItem) {
    const duration = formatDurationSeconds(item.duration_seconds);
    return [duration, `pedido por ${requesterName(item)}`].filter(Boolean).join(" · ");
  }

  /** D1: o autor troca a própria música e o host troca qualquer uma; D3: nunca o que já tocou. */
  function canReplace(item: QueueItem) {
    const mine = item.added_by_user_id === currentUserId;
    // O espectador não tem o botão: trocar aponta para a tela de solicitação, que
    // ele não acessa. Tirar a própria música continua liberado — retirar não é
    // pedir, e o item dele precisa poder sair da fila.
    return (
      canRequest && (mine || isHost) && ["pending", "approved"].includes(item.status)
    );
  }

  /**
   * "Tocar em seguida": põe a aprovada na frente das outras aprovadas (o
   * tocando continua fixo no topo). Reusa o `reorderQueueAction`, que é
   * host-only — por isso o item do menu só aparece para o host.
   */
  function moveToFront(item: QueueItem) {
    if (busy || item.status !== "approved") return;
    const others = approvedIds.filter((id) => id !== item.id);
    void commitOrder([item.id, ...others], item.id);
  }

  async function copyLink(item: QueueItem) {
    try {
      await navigator.clipboard.writeText(
        `https://www.youtube.com/watch?v=${item.youtube_video_id}`
      );
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  }

  /**
   * Menu ⋮: dropdown no desktop e bottom sheet no toque (celular). O conjunto de
   * ações é o mesmo; o sheet evita alvos minúsculos no polegar.
   */
  function actionsMenu(item: QueueItem) {
    return (
      <RowActions
        item={item}
        roomCode={roomCode}
        canReorder={isHost && item.status === "approved"}
        canReplace={canReplace(item)}
        canRemove={isHost || item.added_by_user_id === currentUserId}
        busy={busy !== null}
        onMoveToFront={() => moveToFront(item)}
        onRemove={() => void moderate(item, "remove")}
        onCopyLink={() => void copyLink(item)}
      />
    );
  }

  function replaceButton(item: QueueItem) {
    if (!canReplace(item)) return null;
    return (
      <Button
        asChild
        size="icon"
        variant="ghost"
        className="max-sm:hidden"
        aria-label={`Trocar ${item.title}`}
        title="Trocar esta música"
      >
        <Link href={`/salas/${roomCode}/buscar?trocar=${item.id}`}>
          <Repeat2 className="text-muted-foreground size-4" />
        </Link>
      </Button>
    );
  }

  function removeButton(item: QueueItem) {
    return (
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="max-sm:hidden"
        aria-label={`Remover ${item.title}`}
        disabled={busy === item.id}
        onClick={() => moderate(item, "remove")}
      >
        {busy === item.id ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : (
          <Trash2 className="text-muted-foreground size-4" />
        )}
      </Button>
    );
  }

  return (
    <Card className="border-dashed">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ListMusic className="text-muted-foreground size-4" />
          Fila de músicas
        </CardTitle>
        {/* Fase 17: o host também pede música (quantas quiser na própria sala,
            o trigger `20261004000042` já isenta o dono do limite) — esconder o
            link dele era a última peça faltando para o pedido funcionar na UI.
            Em `CardAction`, fora do `CardTitle`: dentro do título o botão entrava
            no nome acessível do heading ("Fila de músicasPedir música"). */}
        {canRequest && (
          <CardAction>
            <Button asChild size="sm" variant="outline" className="h-11">
              <Link href={`/salas/${roomCode}/buscar`}>
                <Mic2 className="size-3.5" />
                Pedir música
              </Link>
            </Button>
          </CardAction>
        )}
        {isHost ? (
          <CardDescription>
            {pending.length > 0
              ? `${pending.length} música${pending.length > 1 ? "s" : ""} aguardando sua aprovação.`
              : "As músicas pedidas chegam aqui na hora."}
          </CardDescription>
        ) : canRequest ? (
          <CardDescription>
            Sua sala atualiza ao vivo conforme o host aprova e o player toca.
          </CardDescription>
        ) : (
          /* Sem botão desabilitado: um controle que a pessoa vê e não funciona
             lê como defeito. A regra em uma frase, e a lista segue viva. */
          <CardDescription>{canRequestNotice ?? SPECTATOR_QUEUE_NOTICE}</CardDescription>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {waiting.length > 0 && (
          <section aria-label="Aguardando sua aprovação" className="flex flex-col gap-2">
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Aguardando sua aprovação ({waiting.length})
            </p>
            <ul className="flex flex-col gap-1.5">
              {waiting.map((item) => (
                <li
                  key={item.id}
                  className="border-warning/40 bg-warning/5 flex items-center gap-3 rounded-xl border p-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.title}</p>
                    <p className="text-muted-foreground text-xs">{metaLine(item)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Aprovar ${item.title}`}
                      disabled={busy === item.id}
                      onClick={() => moderate(item, "approved")}
                    >
                      {busy === item.id ? (
                        <LoaderCircle className="size-4 animate-spin" />
                      ) : (
                        <Check className="text-success size-4" />
                      )}
                      Aprovar
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Rejeitar ${item.title}`}
                      disabled={busy === item.id}
                      onClick={() => moderate(item, "rejected")}
                    >
                      <X className="text-destructive size-4" />
                    </Button>
                    {removeButton(item)}
                    {actionsMenu(item)}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {items.length === 0 ? (
          <EmptyState
            variant="quiet"
            description={
              canRequest
                ? "A fila está vazia — peça a primeira música!"
                : "Nada tocando agora. A fila aparece aqui assim que o dono liberar uma música."
            }
            action={
              canRequest && (
                <Button asChild>
                  <Link href={`/salas/${roomCode}/buscar`}>
                    <Mic2 className="size-4" />
                    Pedir música
                  </Link>
                </Button>
              )
            }
          />
        ) : (
          isHost &&
          ordered.length > 0 && (
            <p className="text-muted-foreground text-xs">
              Arraste ou use as setas para mudar a ordem das próximas músicas.
            </p>
          )
        )}

        {isHost && playing.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {playing.map((item) => (
              <QueueRow
                key={item.id}
                item={item}
                meta={metaLine(item)}
                onSwipeRemove={isHost ? () => void moderate(item, "remove") : undefined}
                trailing={
                  <>
                    {removeButton(item)}
                    {actionsMenu(item)}
                  </>
                }
              />
            ))}
          </ul>
        )}

        {isHost
          ? ordered.length > 0 && (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                modifiers={[restrictToVerticalAxis]}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={approvedIds}
                  strategy={verticalListSortingStrategy}
                >
                  <ul className="flex flex-col gap-1.5">
                    {ordered.map((item, index) => (
                      <SortableQueueRow
                        key={item.id}
                        item={item}
                        index={index}
                        total={ordered.length}
                        meta={metaLine(item)}
                        reorderable={busy !== "order"}
                        reorder={(direction) =>
                          void commitOrder(
                            moveQueueItem(approvedIds, item.id, direction),
                            item.id
                          )
                        }
                        trailing={
                          <>
                            {replaceButton(item)}
                            {removeButton(item)}
                            {actionsMenu(item)}
                          </>
                        }
                      />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
            )
          : rest.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {rest.map((item) => (
                  <QueueRow
                    key={item.id}
                    item={item}
                    meta={metaLine(item)}
                    onSwipeRemove={
                      item.added_by_user_id === currentUserId &&
                      ["pending", "approved"].includes(item.status)
                        ? () => void moderate(item, "remove")
                        : undefined
                    }
                    trailing={
                      isHost ? (
                        removeButton(item)
                      ) : (
                        <>
                          {replaceButton(item)}
                          {item.added_by_user_id === currentUserId &&
                            ["pending", "approved"].includes(item.status) && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="max-sm:hidden"
                                disabled={busy === item.id}
                                onClick={() => moderate(item, "remove")}
                              >
                                {busy === item.id ? (
                                  <LoaderCircle className="size-4 animate-spin" />
                                ) : (
                                  <Trash2 className="size-4" />
                                )}
                                Tirar da fila
                              </Button>
                            )}
                          {actionsMenu(item)}
                        </>
                      )
                    }
                  />
                ))}
              </ul>
            )}
      </CardContent>
    </Card>
  );
}

type RowActionsProps = {
  item: QueueItem;
  roomCode: string;
  canReorder: boolean;
  canReplace: boolean;
  canRemove: boolean;
  busy: boolean;
  onMoveToFront: () => void;
  onRemove: () => void;
  onCopyLink: () => void;
};

/** Ações da linha em dois invólucros: dropdown (≥sm) e bottom sheet (<sm). */
function RowActions({
  item,
  roomCode,
  canReorder,
  canReplace,
  canRemove,
  busy,
  onMoveToFront,
  onRemove,
  onCopyLink,
}: RowActionsProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const closeThen = (action: () => void) => {
    setSheetOpen(false);
    action();
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="max-sm:hidden"
            aria-label={`Mais ações para ${item.title}`}
          >
            <MoreVertical className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canReorder && (
            <>
              <DropdownMenuItem onSelect={onMoveToFront} disabled={busy}>
                <SkipForward className="size-4" />
                Tocar em seguida
              </DropdownMenuItem>
            </>
          )}
          {canReplace && (
            <DropdownMenuItem asChild>
              <Link href={`/salas/${roomCode}/buscar?trocar=${item.id}`}>
                <Repeat2 className="size-4" />
                Trocar música
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={onCopyLink}>
            <Copy className="size-4" />
            Copiar link
          </DropdownMenuItem>
          {canRemove && (
            <DropdownMenuItem variant="destructive" onSelect={onRemove}>
              <Trash2 className="size-4" />
              Remover
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetTrigger asChild>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="sm:hidden"
            aria-label={`Abrir ações para ${item.title}`}
          >
            <MoreVertical className="size-4" />
          </Button>
        </SheetTrigger>
        <SheetContent side="bottom" className="pb-8">
          <SheetHeader>
            <SheetTitle className="truncate pr-14">{item.title}</SheetTitle>
            <SheetDescription>Ações da fila</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-1 px-4">
            {canReorder && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  className="justify-start gap-2"
                  disabled={busy}
                  onClick={() => closeThen(onMoveToFront)}
                >
                  <SkipForward className="size-4" />
                  Tocar em seguida
                </Button>
              </>
            )}
            {canReplace && (
              <Button asChild variant="ghost" className="justify-start gap-2">
                <Link href={`/salas/${roomCode}/buscar?trocar=${item.id}`}>
                  <Repeat2 className="size-4" />
                  Trocar música
                </Link>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              className="justify-start gap-2"
              onClick={() => closeThen(onCopyLink)}
            >
              <Copy className="size-4" />
              Copiar link
            </Button>
            {canRemove && (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive justify-start gap-2"
                onClick={() => closeThen(onRemove)}
              >
                <Trash2 className="size-4" />
                Remover
              </Button>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

type QueueRowProps = {
  item: QueueItem;
  meta: string;
  /** Controles à direita (aprovar/remover/trocar). */
  trailing?: ReactNode;
  /** Handle de arrasto do Bloco C (apenas nas aprovadas, só para o host). */
  handle?: ReactNode;
  /** Botões ⬆/⬇, acessíveis por teclado como alternativa ao arrasto. */
  arrows?: ReactNode;
  /** Props do `useSortable` quando a linha é arrastável. */
  sortable?: { ref: (node: HTMLLIElement | null) => void; style?: CSSProperties };
  /** Swipe para a esquerda remove (com desfazer). Só quando a pessoa pode remover. */
  onSwipeRemove?: () => void;
};

function QueueRow({
  item,
  meta,
  trailing,
  handle,
  arrows,
  sortable,
  onSwipeRemove,
}: QueueRowProps) {
  const view = queueStatusView(item.status);
  const [offset, setOffset] = useState(0);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const offsetRef = useRef(0);

  function handleTouchStart(event: TouchEvent<HTMLLIElement>) {
    if (!onSwipeRemove) return;
    const touch = event.touches[0];
    if (!touch) return;
    startRef.current = { x: touch.clientX, y: touch.clientY };
    offsetRef.current = 0;
  }

  function handleTouchMove(event: TouchEvent<HTMLLIElement>) {
    const start = startRef.current;
    const touch = event.touches[0];
    if (!onSwipeRemove || !start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    // Só assume o gesto quando ele é claramente horizontal; do contrário, deixa
    // o scroll vertical da lista em paz.
    if (Math.abs(dx) <= Math.abs(dy)) return;
    const next = Math.max(-96, Math.min(0, dx));
    offsetRef.current = next;
    setOffset(next);
  }

  function handleTouchEnd() {
    if (!onSwipeRemove) return;
    startRef.current = null;
    if (offsetRef.current <= -64) {
      onSwipeRemove();
    }
    offsetRef.current = 0;
    setOffset(0);
  }

  return (
    <li
      ref={sortable?.ref}
      style={sortable?.style}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="relative overflow-hidden rounded-xl"
    >
      {onSwipeRemove && (
        <div className="bg-destructive/10 text-destructive pointer-events-none absolute inset-y-0 right-0 flex w-24 items-center justify-center gap-1 text-xs font-medium">
          <Trash2 className="size-4" />
          Remover
        </div>
      )}
      <div
        className={`border-border bg-card relative z-10 flex items-center gap-2 rounded-xl border p-2 sm:gap-3 ${
          view.isPlaying ? "border-success/50 bg-success/5" : ""
        } ${offset === 0 ? "transition-transform duration-200" : ""}`}
        style={{ transform: offset === 0 ? undefined : `translateX(${offset}px)` }}
      >
        {handle}
        <div className="bg-muted relative aspect-video w-14 shrink-0 overflow-hidden rounded-md sm:w-20">
          {item.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- host externo (YouTube), sem optimize
            <img
              src={item.thumbnail_url}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="text-muted-foreground flex h-full w-full items-center justify-center">
              <Music2 className="size-4" />
            </div>
          )}
        </div>
        <span className="text-muted-foreground font-mono text-xs font-semibold max-sm:hidden">
          #{item.position}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{item.title}</p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-muted-foreground truncate text-xs">{meta}</p>
            <Badge variant={view.variant} className="shrink-0 text-xs">
              {view.isPlaying && <Clock className="size-3" />}
              {view.label}
            </Badge>
          </div>
        </div>
        {arrows}
        {trailing}
      </div>
    </li>
  );
}

type SortableQueueRowProps = Omit<QueueRowProps, "handle" | "arrows"> & {
  index: number;
  total: number;
  reorderable: boolean;
  reorder: (direction: "up" | "down") => void;
};

function SortableQueueRow({
  item,
  meta,
  trailing,
  index,
  total,
  reorderable,
  reorder,
}: SortableQueueRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({
      id: item.id,
      disabled: !reorderable,
    });

  return (
    <QueueRow
      item={item}
      meta={meta}
      trailing={trailing}
      sortable={{
        ref: setNodeRef,
        style: {
          transform: CSS.Transform.toString(transform),
          transition,
          zIndex: isDragging ? 10 : undefined,
          opacity: isDragging ? 0.7 : undefined,
        },
      }}
      handle={
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground cursor-grab touch-none rounded p-1 active:cursor-grabbing"
          aria-label={`Reordenar ${item.title}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
      }
      arrows={
        <div className="hidden shrink-0 items-center sm:flex">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Subir ${item.title}`}
            disabled={!reorderable || index === 0}
            onClick={() => reorder("up")}
          >
            <span aria-hidden>↑</span>
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Descer ${item.title}`}
            disabled={!reorderable || index === total - 1}
            onClick={() => reorder("down")}
          >
            <span aria-hidden>↓</span>
          </Button>
        </div>
      }
    />
  );
}
