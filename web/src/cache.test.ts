// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { loadBuilds, saveBuilds } from "./cache";
import type { Build } from "./types";

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });
const build = { runId: 1 } as Build;

it("keeps going when browser storage is full", () => {
  vi.stubGlobal("localStorage", { setItem: () => { throw new Error("quota"); } });
  expect(() => saveBuilds("a/b:", [build])).not.toThrow();
});

it("returns the saved list as a fallback regardless of its age", () => {
  localStorage.setItem("builds:a/b:", JSON.stringify({ savedAt: 0, builds: [build] }));
  expect(loadBuilds("a/b:")).toEqual([build]);
  localStorage.setItem("builds:a/b:", "{broken");
  expect(loadBuilds("a/b:")).toEqual([]);
});
