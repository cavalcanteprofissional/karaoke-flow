import type { User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";

import { useAuthStore } from "./auth-store";

describe("useAuthStore", () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null, status: "loading" });
  });

  it("estado inicial", () => {
    expect(useAuthStore.getState()).toMatchObject({ user: null, status: "loading" });
  });

  it("setSession com usuário autentica", () => {
    const user = { id: "u1" } as User;

    useAuthStore.getState().setSession(user);

    expect(useAuthStore.getState()).toMatchObject({ user, status: "authenticated" });
  });

  it("setSession(null) desautentica", () => {
    useAuthStore.getState().setSession({ id: "u1" } as User);

    useAuthStore.getState().setSession(null);

    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      status: "unauthenticated",
    });
  });
});
