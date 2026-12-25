import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "./api";

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

afterEach(() => vi.unstubAllGlobals());

function keys(fetch: ReturnType<typeof vi.fn>): string[] {
  return fetch.mock.calls.map(([, init]) => init.headers["Idempotency-Key"]);
}

describe("api", () => {
  it("sends a POST again with the same key when the connection drops", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new TypeError("offline"));
    fetch.mockResolvedValueOnce(reply(201, { id: 1 }));
    vi.stubGlobal("fetch", fetch);
    await expect(api.createCase("A")).resolves.toEqual({ id: 1 });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(new Set(keys(fetch)).size).toBe(1);
  });

  it("uses a new key for each new action", async () => {
    const fetch = vi.fn().mockImplementation(async () => reply(201, {}));
    vi.stubGlobal("fetch", fetch);
    await api.createCase("A");
    await api.createCase("A");
    expect(new Set(keys(fetch)).size).toBe(2);
  });

  it("does not repeat a refused request, and reports a conflict", async () => {
    const detail = { message: "The case changed.", version: 4 };
    const fetch = vi.fn().mockResolvedValue(reply(409, { detail }));
    vi.stubGlobal("fetch", fetch);
    const error = await api.run(1, 3).catch((e: ApiError) => e);
    expect(error).toMatchObject({ status: 409, conflict: true, message: "The case changed." });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("escapes a flag key in the address", async () => {
    const fetch = vi.fn().mockResolvedValue(reply(200, {}));
    vi.stubGlobal("fetch", fetch);
    await api.dismissFlag(2, "F3:A B/C:0", { version: 1, reason: "r" });
    expect(fetch.mock.calls[0][0]).toBe("/api/cases/2/flags/F3%3AA%20B%2FC%3A0");
  });
});
