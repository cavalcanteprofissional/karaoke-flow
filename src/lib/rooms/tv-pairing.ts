import { z } from "zod";

/**
 * Regras puras do pareamento de TV (Fase D.1) — espelho da migration
 * `20261201000001_tv_pairings.sql`. Nada aqui toca `crypto`, cookie ou banco:
 * este módulo roda no cliente (tela `/tv` e painel) e no servidor.
 */

export const TV_PAIRING_CODE_LENGTH = 6;
export const TV_PAIRING_TTL_MINUTES = 10;
export const TV_PAIRING_LABEL_MAX_LENGTH = 40;

export const tvPairingCodeSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{6}$/, "O código tem 6 dígitos.");

/** Rótulo da TV no painel. Vazio limpa e volta ao fallback "TV". */
export const tvPairingLabelSchema = z
  .string()
  .trim()
  .max(TV_PAIRING_LABEL_MAX_LENGTH, "O nome da TV tem no máximo 40 caracteres.");

/** Token bruto do dispositivo (base64url), só existe no cookie HttpOnly. */
export const tvDeviceTokenSchema = z
  .string()
  .min(32, "Credencial de TV inválida.")
  .max(128, "Credencial de TV inválida.")
  .regex(/^[A-Za-z0-9_-]+$/, "Credencial de TV inválida.");

/** Hash sha256 hex — o que o banco guarda e o que as RPCs recebem. */
export const tvDeviceTokenHashSchema = z
  .string()
  .regex(/^[0-9a-f]{64}$/, "Hash de dispositivo inválido.");

export const TV_PAIRING_STATUSES = ["pending", "paired", "expired", "revoked"] as const;
export type TvPairingStatus = (typeof TV_PAIRING_STATUSES)[number];

export type PlayerCredentialSource = "token" | "device" | "session";

/**
 * Precedência de autorização do player (definida no banco também, em
 * `player_room_id` de 3 args): token da sala > dispositivo pareado > sessão.
 * Token presente manda sozinho — um link errado não pode cair para o cookie.
 */
export function playerCredentialSource(input: {
  token?: string | null;
  deviceTokenHash?: string | null;
}): PlayerCredentialSource {
  if (input.token) return "token";
  if (input.deviceTokenHash) return "device";
  return "session";
}

/** Extrai só os dígitos e corta em 6, para digitação no controle remoto. */
export function normalizeTvPairingCode(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, TV_PAIRING_CODE_LENGTH);
}

export function isTvPairingCode(raw: string): boolean {
  return tvPairingCodeSchema.safeParse(raw).success;
}

export type TvPairingErrorCode =
  | "INVALID_CODE"
  | "INVALID_DEVICE"
  | "CODE_TAKEN"
  | "NOT_FOUND"
  | "EXPIRED"
  | "INVALID_LABEL"
  | "TOO_MANY_ATTEMPTS"
  | "FORBIDDEN"
  | "UNAUTHENTICATED"
  | "NOT_PAIRED"
  | "FAILED";

const ERROR_MESSAGES: Record<TvPairingErrorCode, string> = {
  INVALID_CODE: "Código inválido. Digite os 6 números da TV.",
  INVALID_DEVICE: "Esta TV não tem uma credencial válida.",
  CODE_TAKEN: "Esse código já está em uso. A TV vai gerar outro.",
  NOT_FOUND: "Código não encontrado ou já usado. Confira na TV.",
  EXPIRED: "O código expirou. Gere outro na TV.",
  INVALID_LABEL: "O nome da TV tem no máximo 40 caracteres.",
  TOO_MANY_ATTEMPTS: "Muitas tentativas com este código. Gere outro na TV.",
  FORBIDDEN: "Só o dono da sala pode conectar TVs.",
  UNAUTHENTICATED: "Faça login para conectar uma TV.",
  NOT_PAIRED: "Esta TV não está conectada.",
  FAILED: "Não foi possível concluir o pareamento.",
};

/** Traduz o erro cru da RPC (`{ ok:false, error }`) para o código da UI. */
export function tvPairingErrorCode(raw: unknown): TvPairingErrorCode {
  const value = typeof raw === "string" ? raw : "";
  switch (value) {
    case "invalid_code":
      return "INVALID_CODE";
    case "invalid_device":
      return "INVALID_DEVICE";
    case "code_taken":
      return "CODE_TAKEN";
    case "not_found":
      return "NOT_FOUND";
    case "expired":
      return "EXPIRED";
    case "invalid_label":
      return "INVALID_LABEL";
    case "too_many_attempts":
      return "TOO_MANY_ATTEMPTS";
    case "forbidden":
      return "FORBIDDEN";
    case "unauthenticated":
      return "UNAUTHENTICATED";
    case "not_paired":
      return "NOT_PAIRED";
    default:
      return "FAILED";
  }
}

export function tvPairingErrorMessage(code: TvPairingErrorCode): string {
  return ERROR_MESSAGES[code];
}

export type TvPairingRow = {
  id: string;
  deviceLabel: string | null;
  isPrimary: boolean;
  status: TvPairingStatus;
  createdAt: string | null;
  pairedAt: string | null;
  lastSeenAt: string | null;
};

/** Linha de `tv_list_pairings` (snake_case) → tipo da tela. */
export function parseTvPairingRow(raw: unknown): TvPairingRow | null {
  if (typeof raw !== "object" || raw === null) return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.id !== "string") return null;
  const status = TV_PAIRING_STATUSES.includes(row.status as TvPairingStatus)
    ? (row.status as TvPairingStatus)
    : "revoked";
  return {
    id: row.id,
    deviceLabel: typeof row.device_label === "string" ? row.device_label : null,
    isPrimary: row.is_primary === true,
    status,
    createdAt: typeof row.created_at === "string" ? row.created_at : null,
    pairedAt: typeof row.paired_at === "string" ? row.paired_at : null,
    lastSeenAt: typeof row.last_seen_at === "string" ? row.last_seen_at : null,
  };
}
