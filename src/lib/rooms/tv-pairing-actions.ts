"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { createClient } from "@/lib/supabase/server";
import {
  generateTvDeviceToken,
  generateTvPairingCode,
  hashTvDeviceToken,
  readTvDeviceHash,
  TV_PAIRING_COOKIE,
  tvPairingCookieOptions,
} from "./tv-pairing-server";
import {
  parseTvPairingRow,
  tvDeviceTokenSchema,
  tvPairingCodeSchema,
  tvPairingErrorCode,
  tvPairingLabelSchema,
  tvPairingErrorMessage,
} from "./tv-pairing";
import type { TvPairingErrorCode, TvPairingRow, TvPairingStatus } from "./tv-pairing";

const CODE_RETRIES = 8;

function failure(code: TvPairingErrorCode) {
  return { ok: false as const, error: tvPairingErrorMessage(code), code };
}

/**
 * A TV (anônima) pede um código de 6 dígitos. Gera/reaproveita o token do
 * dispositivo e grava só o `sha256`; o token bruto vai para o cookie
 * `HttpOnly`. O código é gerado aqui (servidor), nunca no cliente.
 */
export async function startTvPairingAction(): Promise<
  | { ok: true; code: string; expiresAt: string | null }
  | { ok: false; error: string; code: TvPairingErrorCode }
> {
  const store = await cookies();
  const current = store.get(TV_PAIRING_COOKIE)?.value;
  const existing = current ? tvDeviceTokenSchema.safeParse(current) : null;
  const token = existing?.success === true ? existing.data : generateTvDeviceToken();
  const hash = hashTvDeviceToken(token);
  const supabase = await createClient();

  let last: TvPairingErrorCode = "FAILED";
  for (let attempt = 0; attempt < CODE_RETRIES; attempt += 1) {
    const code = generateTvPairingCode();
    const { data, error } = await supabase.rpc("tv_create_pairing", {
      p_code: code,
      p_device_token_hash: hash,
      p_device_label: null,
    });

    if (error) {
      return failure("FAILED");
    }

    const result = data as {
      ok?: boolean;
      error?: string;
      expires_at?: string | null;
    } | null;

    if (result?.ok === true) {
      // Renova o Max-Age a cada código novo (a TV pode ficar meses ligada).
      store.set({ value: token, ...tvPairingCookieOptions() });
      return {
        ok: true,
        code,
        expiresAt: typeof result.expires_at === "string" ? result.expires_at : null,
      };
    }

    last = tvPairingErrorCode(result?.error);
    if (last !== "CODE_TAKEN") {
      return failure(last);
    }
  }

  return failure(last);
}

export type TvPairingStatusResult =
  | { ok: true; status: "pending"; code: string; expiresAt: string | null }
  | {
      ok: true;
      status: "paired";
      roomCode: string;
      roomName: string | null;
      roomActive: boolean;
      isPrimary: boolean;
      deviceLabel: string | null;
    }
  | { ok: true; status: "expired" | "revoked" }
  | { ok: false; error: string; code: TvPairingErrorCode };

/** Poll da tela `/tv`: o pareamento deste dispositivo foi aprovado? */
export async function getTvPairingStatusAction(): Promise<TvPairingStatusResult> {
  const hash = await readTvDeviceHash();
  if (!hash) return failure("NOT_FOUND");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tv_pairing_status", {
    p_device_token_hash: hash,
  });
  if (error) return failure("FAILED");

  const result = data as {
    ok?: boolean;
    error?: string;
    status?: TvPairingStatus;
    code?: string | null;
    expires_at?: string | null;
    room_code?: string | null;
    room_name?: string | null;
    room_status?: string | null;
    is_primary?: boolean;
    device_label?: string | null;
  } | null;

  if (!result || result.ok !== true) {
    return failure(tvPairingErrorCode(result?.error));
  }

  if (result.status === "paired" && typeof result.room_code === "string") {
    return {
      ok: true,
      status: "paired",
      roomCode: result.room_code,
      roomName: typeof result.room_name === "string" ? result.room_name : null,
      roomActive: result.room_status === "active",
      isPrimary: result.is_primary === true,
      deviceLabel: typeof result.device_label === "string" ? result.device_label : null,
    };
  }

  if (result.status === "pending" && typeof result.code === "string") {
    return {
      ok: true,
      status: "pending",
      code: result.code,
      expiresAt: typeof result.expires_at === "string" ? result.expires_at : null,
    };
  }

  return { ok: true, status: result.status === "revoked" ? "revoked" : "expired" };
}

/**
 * Estado do dispositivo para a página do player (só o papel, sem segredo): a
 * TV pareada precisa saber se entra como principal (controla) ou secundária
 * (espelha). O hash não sai do servidor.
 */
export async function getTvDeviceSessionAction(): Promise<{
  paired: boolean;
  isPrimary: boolean;
}> {
  const hash = await readTvDeviceHash();
  if (!hash) return { paired: false, isPrimary: false };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tv_pairing_status", {
    p_device_token_hash: hash,
  });
  if (error) return { paired: false, isPrimary: false };

  const result = data as {
    ok?: boolean;
    status?: TvPairingStatus;
    is_primary?: boolean;
  } | null;
  return {
    paired: result?.ok === true && result.status === "paired",
    isPrimary:
      result?.ok === true && result.status === "paired" && result.is_primary === true,
  };
}

/**
 * Painel do apresentador: digita o código da TV e vincula à sala dele. A
 * autorização (`is_host`) e o primeiro-que-vira-principal são do banco.
 */
export async function claimTvPairingAction(
  roomId: string,
  roomCode: string,
  code: string
): Promise<
  | { ok: true; roomCode: string; isPrimary: boolean }
  | { ok: false; error: string; code: TvPairingErrorCode }
> {
  const parsed = tvPairingCodeSchema.safeParse(code);
  if (!parsed.success) return failure("INVALID_CODE");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tv_claim_pairing", {
    p_code: parsed.data,
    p_room_id: roomId,
  });
  if (error) return failure("FAILED");

  const result = data as {
    ok?: boolean;
    error?: string;
    room_code?: string;
    is_primary?: boolean;
  } | null;

  if (!result || result.ok !== true) {
    return failure(tvPairingErrorCode(result?.error));
  }

  revalidatePath(`/salas/${roomCode}/player`);
  return {
    ok: true,
    roomCode: typeof result.room_code === "string" ? result.room_code : roomCode,
    isPrimary: result.is_primary === true,
  };
}

export async function revokeTvPairingAction(
  pairingId: string
): Promise<{ ok: true } | { ok: false; error: string; code: TvPairingErrorCode }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tv_revoke_pairing", {
    p_pairing_id: pairingId,
  });
  if (error) return failure("FAILED");

  const result = data as { ok?: boolean; error?: string } | null;
  if (!result || result.ok !== true) {
    return failure(tvPairingErrorCode(result?.error));
  }
  return { ok: true };
}

/** Renomeia a TV no painel (vazio limpa e volta ao fallback "TV"). */
export async function renameTvPairingAction(
  pairingId: string,
  label: string
): Promise<{ ok: true } | { ok: false; error: string; code: TvPairingErrorCode }> {
  const parsed = tvPairingLabelSchema.safeParse(label);
  if (!parsed.success) return failure("INVALID_LABEL");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tv_rename_pairing", {
    p_pairing_id: pairingId,
    p_device_label: parsed.data.length > 0 ? parsed.data : null,
  });
  if (error) return failure("FAILED");

  const result = data as { ok?: boolean; error?: string } | null;
  if (!result || result.ok !== true) {
    return failure(tvPairingErrorCode(result?.error));
  }
  return { ok: true };
}

export async function promoteTvPairingAction(
  pairingId: string
): Promise<{ ok: true } | { ok: false; error: string; code: TvPairingErrorCode }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tv_promote_pairing", {
    p_pairing_id: pairingId,
  });
  if (error) return failure("FAILED");

  const result = data as { ok?: boolean; error?: string } | null;
  if (!result || result.ok !== true) {
    return failure(tvPairingErrorCode(result?.error));
  }
  return { ok: true };
}

/** TVs conectadas da sala (sem hash): rótulo, principal e "vista por último". */
export async function listTvPairingsAction(
  roomId: string
): Promise<
  | { ok: true; pairings: TvPairingRow[] }
  | { ok: false; error: string; code: TvPairingErrorCode }
> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tv_list_pairings", {
    p_room_id: roomId,
  });
  if (error) return failure("FAILED");

  const result = data as { ok?: boolean; error?: string; pairings?: unknown[] } | null;
  if (!result || result.ok !== true) {
    return failure(tvPairingErrorCode(result?.error));
  }

  const pairings = (result.pairings ?? [])
    .map(parseTvPairingRow)
    .filter((row): row is TvPairingRow => row !== null);

  return { ok: true, pairings };
}
