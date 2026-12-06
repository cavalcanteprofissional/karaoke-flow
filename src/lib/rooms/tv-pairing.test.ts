import { describe, expect, it } from "vitest";

import {
  isTvPairingCode,
  normalizeTvPairingCode,
  parseTvPairingRow,
  playerCredentialSource,
  tvPairingErrorCode,
  tvPairingErrorMessage,
  tvPairingCodeSchema,
  tvPairingLabelSchema,
} from "./tv-pairing";

describe("tv-pairing", () => {
  it("aceita só 6 dígitos numéricos", () => {
    expect(tvPairingCodeSchema.safeParse("123456").success).toBe(true);
    expect(tvPairingCodeSchema.safeParse(" 123456 ").success).toBe(true);
    expect(tvPairingCodeSchema.safeParse("12345").success).toBe(false);
    expect(tvPairingCodeSchema.safeParse("1234567").success).toBe(false);
    expect(tvPairingCodeSchema.safeParse("12a456").success).toBe(false);
    expect(isTvPairingCode("000000")).toBe(true);
    expect(isTvPairingCode("00000O")).toBe(false);
  });

  it("normaliza digitação do controle remoto", () => {
    expect(normalizeTvPairingCode("12a34 56")).toBe("123456");
    expect(normalizeTvPairingCode(" 123 456 789")).toBe("123456");
    expect(normalizeTvPairingCode("abc")).toBe("");
  });

  it("precedência: token > dispositivo > sessão", () => {
    const hash = "a".repeat(64);
    expect(playerCredentialSource({ token: "tok", deviceTokenHash: hash })).toBe("token");
    expect(playerCredentialSource({ token: null, deviceTokenHash: hash })).toBe("device");
    expect(playerCredentialSource({ token: null, deviceTokenHash: null })).toBe(
      "session"
    );
  });

  it("traduz os erros do banco para a UI", () => {
    expect(tvPairingErrorCode("code_taken")).toBe("CODE_TAKEN");
    expect(tvPairingErrorCode("not_primary")).toBe("FAILED");
    expect(tvPairingErrorCode("invalid_label")).toBe("INVALID_LABEL");
    expect(tvPairingErrorCode(undefined)).toBe("FAILED");
    expect(tvPairingErrorMessage("EXPIRED")).toMatch(/expirou/i);
    expect(tvPairingErrorMessage("FORBIDDEN")).toMatch(/dono da sala/i);
  });

  it("limita o rótulo da TV a 40 caracteres", () => {
    expect(tvPairingLabelSchema.safeParse("").success).toBe(true);
    expect(tvPairingLabelSchema.safeParse("TV do palco").success).toBe(true);
    expect(tvPairingLabelSchema.safeParse("a".repeat(40)).success).toBe(true);
    expect(tvPairingLabelSchema.safeParse("a".repeat(41)).success).toBe(false);
  });

  it("converte a linha da RPC sem vazar hash", () => {
    const row = parseTvPairingRow({
      id: "pair-1",
      device_label: "TV do palco",
      is_primary: true,
      status: "paired",
      created_at: "2026-12-01T00:00:00Z",
      paired_at: "2026-12-01T00:01:00Z",
      last_seen_at: null,
      device_token_hash: "deveria-sumir",
    });
    expect(row).toEqual({
      id: "pair-1",
      deviceLabel: "TV do palco",
      isPrimary: true,
      status: "paired",
      createdAt: "2026-12-01T00:00:00Z",
      pairedAt: "2026-12-01T00:01:00Z",
      lastSeenAt: null,
    });
  });

  it("linha inválida não quebra a lista", () => {
    expect(parseTvPairingRow(null)).toBeNull();
    expect(parseTvPairingRow({})).toBeNull();
  });
});
