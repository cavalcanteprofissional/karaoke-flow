"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Tv } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  getTvPairingStatusAction,
  startTvPairingAction,
} from "@/lib/rooms/tv-pairing-actions";
import { TV_PAIRING_TTL_MINUTES } from "@/lib/rooms/tv-pairing";

/**
 * Tela `/tv` sem pareamento (Fase D.1): mostra o código de 6 dígitos e espera o
 * apresentador autorizar. O poll de 3s é a rede de segurança; quando vira
 * `paired`, `router.refresh()` re-renderiza a página, que lê o cookie e monta o
 * `PlayerKiosk` já existente (sem segredo na URL).
 *
 * O código é gerado NO SERVIDOR (`startTvPairingAction`), que também grava o
 * cookie `HttpOnly` com o token do dispositivo — nada de credencial no cliente.
 */

export const POLL_MS = 3000;

type TvPairingScreenProps = {
  /** Código já existente (reload da tela) — evita gerar outro sem necessidade. */
  initial?: { code: string; expiresAt: string | null } | null;
  /** Aviso opcional (ex.: sala encerrada) antes de gerar um novo código. */
  notice?: string;
};

function formatRemaining(milliseconds: number): string {
  const total = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function TvPairingScreen({ initial = null, notice }: TvPairingScreenProps) {
  const router = useRouter();
  const [pairing, setPairing] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const startingRef = useRef(false);
  const expiredCodeRef = useRef<string | null>(null);

  const start = useCallback(async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await startTvPairingAction();
      if (result.ok) {
        setPairing({ code: result.code, expiresAt: result.expiresAt });
      } else {
        setError(result.error);
      }
    } catch {
      setError("Não foi possível gerar o código. Tente de novo.");
    } finally {
      startingRef.current = false;
      setBusy(false);
    }
  }, []);

  // Sem código (primeira visita, expirado ou revogado): gera um agora. O
  // `setTimeout(0)` tira o `setState` síncrono do corpo do efeito (regra
  // `react-hooks/set-state-in-effect`).
  useEffect(() => {
    if (initial || pairing) return;
    const timer = window.setTimeout(() => void start(), 0);
    return () => window.clearTimeout(timer);
  }, [initial, pairing, start]);

  // Poll: o apresentador aprovou na outra tela?
  useEffect(() => {
    if (!pairing) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const result = await getTvPairingStatusAction();
        if (cancelled) return;
        if (result.ok && result.status === "paired") {
          router.refresh();
          return;
        }
        if (result.ok && (result.status === "expired" || result.status === "revoked")) {
          void start();
        }
      } catch {
        return;
      }
    };

    const timer = setInterval(() => void poll(), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pairing, router, start]);

  // Relógio da contagem (1s) — não depende do poll.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const remainingMs = pairing?.expiresAt
    ? new Date(pairing.expiresAt).getTime() - now
    : null;

  // Chegou a zero sem o servidor ter marcado ainda: pede outro código.
  useEffect(() => {
    if (!pairing || remainingMs === null || remainingMs > 0) {
      expiredCodeRef.current = null;
      return;
    }
    if (expiredCodeRef.current === pairing.code) return;
    expiredCodeRef.current = pairing.code;
    const timer = window.setTimeout(() => void start(), 0);
    return () => window.clearTimeout(timer);
  }, [pairing, remainingMs, start]);

  return (
    <main className="dark flex min-h-dvh flex-col items-center justify-center gap-8 bg-black p-4 text-white sm:p-8">
      <div className="flex w-full max-w-2xl min-w-0 flex-col items-center gap-6 text-center">
        <span className="text-muted-foreground flex items-center gap-2 text-sm font-semibold tracking-[0.3em] uppercase">
          <Tv className="size-5" />
          Karaokê na TV
        </span>

        <h1 className="text-3xl font-bold">Conectar esta TV</h1>
        <p className="text-muted-foreground text-lg">
          No painel do apresentador, abra <strong>Player da TV</strong> e digite o código
          abaixo. Esta tela começa a tocar assim que for aprovada.
        </p>

        {notice && (
          <p className="border-warning/40 bg-warning/10 text-warning w-full rounded-lg border px-4 py-3 text-base">
            {notice}
          </p>
        )}

        {pairing ? (
          <div className="flex w-full max-w-full flex-col items-center gap-3 overflow-x-auto px-1">
            <p
              aria-live="polite"
              className="font-mono text-[clamp(2.5rem,13vw,7rem)] font-bold tracking-[0.2em] whitespace-nowrap tabular-nums sm:tracking-[0.3em]"
            >
              {pairing.code}
            </p>
            <p className="text-muted-foreground text-base">
              {remainingMs !== null && remainingMs > 0
                ? `O código expira em ${formatRemaining(remainingMs)}`
                : `O código dura ${TV_PAIRING_TTL_MINUTES} minutos`}
            </p>
          </div>
        ) : (
          <div className="text-muted-foreground flex items-center gap-3 text-lg">
            <Loader2 className="size-5 animate-spin" />
            Gerando um código...
          </div>
        )}

        {error && (
          <p role="alert" className="text-destructive text-base font-medium">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            variant="secondary"
            size="lg"
            onClick={() => void start()}
            disabled={busy}
          >
            <RefreshCw className={busy ? "size-4 animate-spin" : "size-4"} />
            {pairing ? "Gerar outro código" : "Tentar de novo"}
          </Button>
          <Button variant="ghost" size="lg" onClick={() => router.refresh()}>
            Já conectei — recarregar
          </Button>
        </div>

        <p className="text-muted-foreground max-w-md text-sm">
          Esta TV lembra do pareamento mesmo depois de desligar. Se o apresentador
          desconectar, a tela volta a mostrar um código novo.
        </p>
      </div>
    </main>
  );
}
