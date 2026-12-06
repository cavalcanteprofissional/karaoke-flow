import { describe, expect, it } from "vitest";

import { shouldRefreshTvPlayer } from "./tv-paired";

const CURRENT = { roomCode: "KARAOKE", isPrimary: true };

describe("shouldRefreshTvPlayer", () => {
  it("não recarrega quando o pareamento e o papel continuam iguais", () => {
    expect(
      shouldRefreshTvPlayer(
        {
          ok: true,
          status: "paired",
          roomCode: "KARAOKE",
          roomActive: true,
          isPrimary: true,
        },
        CURRENT
      )
    ).toBe(false);
  });

  it("recarrega quando o pareamento foi revogado ou expirou", () => {
    expect(shouldRefreshTvPlayer({ ok: true, status: "revoked" }, CURRENT)).toBe(true);
    expect(shouldRefreshTvPlayer({ ok: true, status: "expired" }, CURRENT)).toBe(true);
    expect(shouldRefreshTvPlayer({ ok: true, status: "pending" }, CURRENT)).toBe(true);
  });

  it("recarrega quando a sala foi encerrada", () => {
    expect(
      shouldRefreshTvPlayer(
        {
          ok: true,
          status: "paired",
          roomCode: "KARAOKE",
          roomActive: false,
          isPrimary: true,
        },
        CURRENT
      )
    ).toBe(true);
  });

  it("recarrega quando a TV mudou de sala ou de papel", () => {
    expect(
      shouldRefreshTvPlayer(
        {
          ok: true,
          status: "paired",
          roomCode: "OUTRA",
          roomActive: true,
          isPrimary: true,
        },
        CURRENT
      )
    ).toBe(true);
    expect(
      shouldRefreshTvPlayer(
        {
          ok: true,
          status: "paired",
          roomCode: "KARAOKE",
          roomActive: true,
          isPrimary: false,
        },
        CURRENT
      )
    ).toBe(true);
  });

  it("não recarrega em falha transitória de rede", () => {
    expect(shouldRefreshTvPlayer({ ok: false }, CURRENT)).toBe(false);
  });
});
