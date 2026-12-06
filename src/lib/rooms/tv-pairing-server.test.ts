import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import {
  generateTvDeviceToken,
  generateTvPairingCode,
  hashTvDeviceToken,
  TV_PAIRING_COOKIE,
  tvPairingCookieOptions,
} from "./tv-pairing-server";

describe("tv-pairing-server", () => {
  it("gera token opaco base64url e nunca repete", () => {
    const a = generateTvDeviceToken();
    const b = generateTvDeviceToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
  });

  it("hash é sha256 hex determinístico", () => {
    const expected = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    expect(hashTvDeviceToken("abc")).toBe(expected);
    expect(hashTvDeviceToken("abc")).toHaveLength(64);
  });

  it("código tem 6 dígitos com zero à esquerda", () => {
    for (let i = 0; i < 200; i += 1) {
      expect(generateTvPairingCode()).toMatch(/^[0-9]{6}$/);
    }
  });

  it("cookie é HttpOnly, SameSite=Lax e de 30 dias", () => {
    const options = tvPairingCookieOptions();
    expect(options.name).toBe(TV_PAIRING_COOKIE);
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");
    expect(options.maxAge).toBe(60 * 60 * 24 * 30);
  });
});
