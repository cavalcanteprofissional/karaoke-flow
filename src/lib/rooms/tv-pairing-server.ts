import { createHash, randomBytes, randomInt } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Lado servidor do pareamento de TV (Fase D.1): crypto e cookie.
 *
 * Só pode ser importado por Server Actions / Server Components — usa
 * `node:crypto` e `next/headers`. O hash é a ÚNICA forma que chega ao banco;
 * o token bruto existe no cookie `HttpOnly` e dentro da action, nunca em props
 * de componente cliente (hash também é credencial para as RPCs, então passá-lo
 * ao navegador seria "pass-the-hash").
 */

export const TV_PAIRING_COOKIE = "karaoke_tv";
export const TV_PAIRING_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

/** Token opaco do dispositivo (43 chars base64url). */
export function generateTvDeviceToken(): string {
  return randomBytes(32).toString("base64url");
}

/** sha256 hex do token bruto — é o que a migration guarda/compara. */
export function hashTvDeviceToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Código de 6 dígitos numéricos (facilita o controle remoto). */
export function generateTvPairingCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export async function readTvDeviceToken(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(TV_PAIRING_COOKIE)?.value;
  return value ? value : null;
}

export async function readTvDeviceHash(): Promise<string | null> {
  const token = await readTvDeviceToken();
  return token ? hashTvDeviceToken(token) : null;
}

/** Opções do cookie de dispositivo. Setável apenas em Server Action. */
export function tvPairingCookieOptions() {
  return {
    name: TV_PAIRING_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TV_PAIRING_COOKIE_MAX_AGE,
  };
}
