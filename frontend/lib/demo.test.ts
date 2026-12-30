import { afterEach, describe, expect, it, vi } from "vitest";

async function demoApi() {
  vi.stubEnv("NEXT_PUBLIC_DEMO", "1");
  vi.resetModules();
  return import("./api");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("read-only demo", () => {
  it("reads saved files instead of the API", async () => {
    const fetched = vi.fn(async (url: string) => Response.json([url]));
    vi.stubGlobal("fetch", fetched);
    const { api } = await demoApi();
    await api.cases();
    await api.values(4);
    await api.savedAnswers();
    expect(fetched.mock.calls.map(([url]) => url)).toEqual([
      "/demo/cases.json",
      "/demo/cases/4/values.json",
      "/demo/policy/answers.json",
    ]);
    expect(api.pageImage(4, 7, 2)).toBe("/demo/cases/4/documents/7/pages/2.png");
  });

  it("never sends a change", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const { api } = await demoApi();
    await expect(api.createCase("Sharma Traders")).rejects.toThrow("Read-only demo");
    expect(fetched).not.toHaveBeenCalled();
  });
});
