import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });

describe("device login", () => {
  it("stops polling as soon as the dialog is closed", async () => {
    vi.stubEnv("VITE_OAUTH_PROXY_URL", "https://proxy.test");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      device_code: "d", user_code: "ABCD", verification_uri: "https://github.com/login/device", expires_in: 900, interval: 5,
    })));
    vi.stubGlobal("fetch", fetchMock);
    const { deviceLogin } = await import("./oauth");
    const cancel = new AbortController();
    const login = deviceLogin(async () => { setTimeout(() => cancel.abort(), 5); }, cancel.signal);
    await expect(login).rejects.toThrow("キャンセル");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
