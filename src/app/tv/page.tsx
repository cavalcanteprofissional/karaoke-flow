import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { TvPairedPlayer } from "@/components/rooms/tv-paired-player";
import { TvPairingScreen } from "@/components/rooms/tv-pairing-screen";
import { getPlayerStateAction } from "@/lib/rooms/playback-actions";
import { getTvPairingStatusAction } from "@/lib/rooms/tv-pairing-actions";
import { isLegacyTvBrowser } from "@/lib/rooms/tv-user-agent";

/**
 * Rota pública da TV (Fase D.1) — sem login, sem token na URL. Lê o cookie
 * `HttpOnly` do dispositivo e decide:
 *
 *   - pareado e sala ativa → monta o MESMO `PlayerKiosk` (principal controla;
 *     secundária só espelha);
 *   - sem pareamento / pending / expirado / revogado → `TvPairingScreen` mostra
 *     o código de 6 dígitos e faz poll até o apresentador aprovar.
 *
 * O `?token=` antigo continua em `/player/<código>`; esta rota é o caminho
 * principal a partir de agora.
 */
export const metadata: Metadata = {
  title: "Conectar TV do karaokê",
  robots: { index: false, follow: false },
};

export default async function TvPage() {
  const userAgent = (await headers()).get("user-agent");
  if (isLegacyTvBrowser(userAgent)) redirect("/tv/lite");

  const status = await getTvPairingStatusAction();

  if (status.ok && status.status === "paired") {
    if (!status.roomActive) {
      return (
        <TvPairingScreen
          initial={null}
          notice="A sala desta TV foi encerrada. Digite o novo código no painel para conectar outra sala."
        />
      );
    }

    const result = await getPlayerStateAction(status.roomCode, null);
    if (result.ok) {
      return (
        <TvPairedPlayer
          roomCode={status.roomCode}
          isPrimary={status.isPrimary}
          initialState={result.state}
        />
      );
    }
  }

  const initial =
    status.ok && status.status === "pending"
      ? { code: status.code, expiresAt: status.expiresAt }
      : null;

  return <TvPairingScreen initial={initial} />;
}
