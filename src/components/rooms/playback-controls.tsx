"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Copy,
  ExternalLink,
  MonitorSmartphone,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  SkipForward,
  Square,
  Unplug,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { copiarTexto } from "@/lib/clipboard";
import { setPlaybackAction, rotatePlayerTokenAction } from "@/lib/rooms/playback-actions";
import { announcePlaybackChange } from "@/lib/rooms/player-channel";
import {
  claimTvPairingAction,
  listTvPairingsAction,
  promoteTvPairingAction,
  renameTvPairingAction,
  revokeTvPairingAction,
} from "@/lib/rooms/tv-pairing-actions";
import {
  normalizeTvPairingCode,
  TV_PAIRING_CODE_LENGTH,
  TV_PAIRING_LABEL_MAX_LENGTH,
} from "@/lib/rooms/tv-pairing";
import type { TvPairingRow } from "@/lib/rooms/tv-pairing";
import { playbackControls } from "@/lib/rooms/playback";
import { usePlaybackLive } from "@/lib/rooms/use-playback-live";
import type { PlaybackAction, PlaybackStatus } from "@/lib/rooms/playback";

/**
 * Controle de playback do host (Fase 7) + o link da TV (Fase 6).
 *
 * Regras que valem aqui:
 *  - quem manda é o banco: os botões só chamam `set_playback`, que exige
 *    host; a UI esconder o botão é conveniência, não autorização;
 *  - depois de gravar, o host avisa a TV por broadcast (o quiosque relê o
 *    estado) — o alvo é latência < 2s sem depender de poll;
 *  - o link da TV carrega um token de capacidade. "Gerar novo link" rotaciona
 *    o token, então o link antigo (e a TV velha) param na hora.
 *
 * E um quarto, da Fase 8g·C: `status`/`hasCurrent`/`queueLength` são o estado
 * do PRIMEIRO render, e a música termina na TV, num RPC que não revalida a
 * página aberta. Sem o `usePlaybackLive`, o card ficava dito "Retomar" a noite
 * inteira enquanto a sala seguia sozinha — os botões continuavam certos no
 * banco, só a tela mentia.
 */
export type PlaybackControlsProps = {
  roomId: string;
  roomCode: string;
  playerToken: string | null;
  status: PlaybackStatus;
  hasCurrent: boolean;
  queueLength: number;
  isHost: boolean;
};

export function PlaybackControls({
  roomId,
  roomCode,
  playerToken,
  status,
  hasCurrent,
  queueLength,
  isHost,
}: PlaybackControlsProps) {
  const [busy, setBusy] = useState<PlaybackAction | "link" | null>(null);
  const [token, setToken] = useState<string | null>(playerToken);
  const [pairCode, setPairCode] = useState("");
  const [pairBusy, setPairBusy] = useState(false);
  const [pairActionId, setPairActionId] = useState<string | null>(null);
  const [pairings, setPairings] = useState<TvPairingRow[]>([]);
  const [pairingsLoaded, setPairingsLoaded] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameLabel, setRenameLabel] = useState("");
  /**
   * Os três valores vivem: começam iguais ao que o servidor mandou e passam a
   * ser atualizados por broadcast/poll/foco (Fase 8g·C). Enquanto nenhuma
   * leitura chegar, valem exatamente as props — é por isso que os testes de
   * estado do card não precisam de realtime nenhum.
   */
  const live = usePlaybackLive(roomCode, { status, hasCurrent, queueLength });

  const controls = playbackControls({
    isHost,
    status: live.status,
    hasCurrent: live.hasCurrent,
    queueLength: live.queueLength,
  });
  const playerUrl = token ? `/player/${roomCode}?token=${token}` : null;

  const refreshPairings = useCallback(async () => {
    try {
      const result = await listTvPairingsAction(roomId);
      if (result.ok) setPairings(result.pairings);
    } catch {
      return;
    } finally {
      setPairingsLoaded(true);
    }
  }, [roomId]);

  useEffect(() => {
    if (!isHost) return;
    let active = true;
    // A leitura inicial vem no `.then` (callback), não no corpo do efeito:
    // `react-hooks/set-state-in-effect` barra `setState` síncrono aqui.
    listTvPairingsAction(roomId)
      .then((result) => {
        if (!active) return;
        if (result.ok) setPairings(result.pairings);
        setPairingsLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setPairingsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [isHost, roomId]);

  async function connectTv() {
    if (pairBusy) return;
    const code = normalizeTvPairingCode(pairCode);
    if (code.length !== TV_PAIRING_CODE_LENGTH) {
      toast.error("Digite os 6 dígitos que aparecem na TV.");
      return;
    }
    setPairBusy(true);
    try {
      const result = await claimTvPairingAction(roomId, roomCode, code);
      if (!result.ok) {
        toast.error(result.error);
      } else {
        toast.success(
          result.isPrimary
            ? "TV conectada como principal — ela já pode avançar a fila."
            : "TV conectada como secundária — ela espelha o vídeo da principal."
        );
        setPairCode("");
        await refreshPairings();
      }
    } catch {
      toast.error("Não foi possível conectar a TV. Tente de novo.");
    } finally {
      setPairBusy(false);
    }
  }

  async function promoteTv(pairingId: string) {
    if (pairActionId) return;
    setPairActionId(pairingId);
    try {
      const result = await promoteTvPairingAction(pairingId);
      if (!result.ok) {
        toast.error(result.error);
      } else {
        toast.success("Esta TV agora é a principal.");
        await refreshPairings();
      }
    } catch {
      toast.error("Não foi possível promover a TV. Tente de novo.");
    } finally {
      setPairActionId(null);
    }
  }

  async function disconnectTv(pairingId: string) {
    if (pairActionId) return;
    setPairActionId(pairingId);
    try {
      const result = await revokeTvPairingAction(pairingId);
      if (!result.ok) {
        toast.error(result.error);
      } else {
        toast.success("TV desconectada — ela volta a mostrar o código.");
        await refreshPairings();
      }
    } catch {
      toast.error("Não foi possível desconectar a TV. Tente de novo.");
    } finally {
      setPairActionId(null);
    }
  }

  async function renameTv(pairingId: string) {
    if (pairActionId) return;
    setPairActionId(pairingId);
    try {
      const result = await renameTvPairingAction(pairingId, renameLabel);
      if (!result.ok) {
        toast.error(result.error);
      } else {
        toast.success("Nome da TV atualizado.");
        setRenamingId(null);
        await refreshPairings();
      }
    } catch {
      toast.error("Não foi possível renomear a TV. Tente de novo.");
    } finally {
      setPairActionId(null);
    }
  }

  async function run(action: PlaybackAction) {
    if (busy) return;
    setBusy(action);
    try {
      const result = await setPlaybackAction(roomId, action);
      if (!result.ok) {
        toast.error(result.error);
      } else {
        await announcePlaybackChange(roomCode);
      }
    } catch {
      toast.error("Não foi possível controlar o player. Tente de novo.");
    } finally {
      setBusy(null);
    }
  }

  async function rotate() {
    if (busy) return;
    setBusy("link");
    try {
      const result = await rotatePlayerTokenAction(roomId);
      if (!result.ok) {
        toast.error(result.error);
      } else {
        setToken(result.token);
        toast.success("Novo link do player gerado — o link antigo parou de funcionar.");
      }
    } catch {
      toast.error("Não foi possível gerar o link do player. Tente de novo.");
    } finally {
      setBusy(null);
    }
  }

  async function copyLink() {
    if (!playerUrl) return;
    const url = new URL(playerUrl, window.location.origin).toString();
    // Pelo mesmo motivo do Pix: o dono copia esse link pela rede do bar, onde
    // não existe Clipboard API — e o quiosque não mostra o token para o
    // convidado, então essa cópia é a única forma de ele chegar na TV.
    const ok = await copiarTexto(url);
    if (ok) {
      toast.success("Link do player copiado.");
    } else {
      toast.error(
        "Não foi possível copiar. Use “Abrir player na TV” e copie o link da barra."
      );
    }
  }

  if (!isHost) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Player da TV</CardTitle>
        <CardDescription>
          Abra o link na TV do bar. Quem estiver cantando não precisa do celular: o
          quiosque avança sozinho quando a música acaba.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {playerUrl && (
            <>
              <Button asChild variant="secondary">
                <a href={playerUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" />
                  Abrir player na TV
                </a>
              </Button>
              <Button variant="outline" onClick={() => void copyLink()}>
                <Copy className="size-4" />
                Copiar link
              </Button>
            </>
          )}
          <Button
            variant="outline"
            onClick={() => void rotate()}
            disabled={busy !== null}
            title="Gera um link novo e invalida o atual"
          >
            <RefreshCw className="size-4" />
            {token ? "Gerar novo link" : "Gerar link do player"}
          </Button>
        </div>

        <div
          id="tv"
          className="border-border flex scroll-mt-24 flex-col gap-3 border-t pt-4"
        >
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium">Conectar TV por código</p>
            <p className="text-muted-foreground text-sm">
              Na TV, abra <code className="font-mono">/tv</code> e digite os 6 números
              aqui. A primeira TV vira a principal; as outras espelham o vídeo.
            </p>
          </div>

          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void connectTv();
            }}
          >
            <div className="flex flex-col gap-1">
              <Label htmlFor="tv-pair-code">Código da TV</Label>
              <Input
                id="tv-pair-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={TV_PAIRING_CODE_LENGTH}
                placeholder="000000"
                value={pairCode}
                onChange={(event) =>
                  setPairCode(normalizeTvPairingCode(event.target.value))
                }
                className="w-32 font-mono text-lg tracking-[0.3em]"
              />
            </div>
            <Button
              type="submit"
              disabled={pairBusy || pairCode.length !== TV_PAIRING_CODE_LENGTH}
            >
              {pairBusy ? "Conectando…" : "Conectar TV"}
            </Button>
          </form>

          {pairings.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {pairings.map((pairing) => (
                <li
                  key={pairing.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                >
                  <MonitorSmartphone className="size-4" />
                  {renamingId === pairing.id ? (
                    <form
                      className="flex flex-wrap items-center gap-1"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void renameTv(pairing.id);
                      }}
                    >
                      <Input
                        aria-label="Nome da TV"
                        value={renameLabel}
                        maxLength={TV_PAIRING_LABEL_MAX_LENGTH}
                        onChange={(event) => setRenameLabel(event.target.value)}
                        className="h-8 w-40"
                      />
                      <Button size="sm" type="submit" disabled={pairActionId !== null}>
                        Salvar
                      </Button>
                      <Button
                        size="sm"
                        type="button"
                        variant="ghost"
                        onClick={() => setRenamingId(null)}
                      >
                        Cancelar
                      </Button>
                    </form>
                  ) : (
                    <span className="flex items-center gap-1 font-medium">
                      {pairing.deviceLabel ?? "TV"}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="size-6 p-0"
                        aria-label="Renomear TV"
                        disabled={pairActionId !== null}
                        onClick={() => {
                          setRenamingId(pairing.id);
                          setRenameLabel(pairing.deviceLabel ?? "");
                        }}
                      >
                        <Pencil className="size-3" />
                      </Button>
                    </span>
                  )}
                  <span
                    className={
                      pairing.isPrimary
                        ? "bg-success/20 text-success rounded-full px-2 py-0.5 text-xs font-semibold"
                        : "bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-semibold"
                    }
                  >
                    {pairing.isPrimary ? "principal" : "secundária"}
                  </span>
                  {pairing.lastSeenAt && (
                    <span className="text-muted-foreground text-xs">
                      vista em {new Date(pairing.lastSeenAt).toLocaleString("pt-BR")}
                    </span>
                  )}
                  <div className="ml-auto flex items-center gap-2">
                    {!pairing.isPrimary && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void promoteTv(pairing.id)}
                        disabled={pairActionId !== null}
                      >
                        Tornar principal
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void disconnectTv(pairing.id)}
                      disabled={pairActionId !== null}
                    >
                      <Unplug className="size-4" />
                      Desconectar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : pairingsLoaded ? (
            <p className="text-muted-foreground text-sm">
              Nenhuma TV conectada por código ainda. O link com token continua
              funcionando.
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {controls.canPlay ? (
            <Button onClick={() => void run("play")} disabled={busy !== null}>
              <Play className="size-4" />
              {controls.playLabel}
            </Button>
          ) : controls.canPause ? (
            <Button onClick={() => void run("pause")} disabled={busy !== null}>
              <Pause className="size-4" />
              Pausar
            </Button>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => void run("skip")}
            disabled={busy !== null || !controls.canSkip}
          >
            <SkipForward className="size-4" />
            Pular
          </Button>
          <Button
            variant="outline"
            onClick={() => void run("stop")}
            disabled={busy !== null || !controls.canStop}
          >
            <Square className="size-4" />
            Parar
          </Button>
        </div>

        {controls.emptyHint && (
          <p className="text-muted-foreground text-sm">{controls.emptyHint}</p>
        )}
      </CardContent>
    </Card>
  );
}
