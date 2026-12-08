import { describe, expect, it, vi } from "vitest";
import { createNavQueue, createSeenSet, parsePushData, resolveProjectId } from "./pushLogic";

const ID = "6b16e1d2b57211d15f380754";

describe("parsePushData", () => {
  it("accepts our two payload shapes", () => {
    expect(parsePushData({ type: "match", matchId: ID })).toEqual({ type: "match", matchId: ID });
    expect(parsePushData({ type: "chat", matchId: ID })).toEqual({ type: "chat", matchId: ID });
  });
  it("rejects anything else, including a matchId that is not an ObjectId", () => {
    for (const bad of [
      null,
      undefined,
      "chat",
      {},
      { type: "chat" },
      { type: "other", matchId: ID },
      { type: "chat", matchId: "../../etc" },
      { type: "chat", matchId: ID + "0" },
      { type: "chat", matchId: 123 },
    ])
      expect(parsePushData(bad), JSON.stringify(bad)).toBeNull();
  });
});

describe("resolveProjectId", () => {
  it("prefers expoConfig.extra.eas.projectId, then easConfig", () => {
    expect(
      resolveProjectId({
        expoConfig: { extra: { eas: { projectId: "a" } } },
        easConfig: { projectId: "b" },
      }),
    ).toBe("a");
    expect(resolveProjectId({ expoConfig: null, easConfig: { projectId: "b" } })).toBe("b");
  });
  it("is undefined when missing, empty or not a string", () => {
    expect(resolveProjectId({})).toBeUndefined();
    expect(resolveProjectId({ expoConfig: { extra: {} } })).toBeUndefined();
    expect(resolveProjectId({ expoConfig: { extra: { eas: { projectId: "" } } } })).toBeUndefined();
    expect(resolveProjectId({ expoConfig: { extra: { eas: { projectId: 5 } } } })).toBeUndefined();
  });
});

describe("createNavQueue", () => {
  it("navigates immediately when ready", () => {
    const go = vi.fn();
    createNavQueue(() => true, go).request("A");
    expect(go).toHaveBeenCalledWith("A");
  });
  it("waits while not ready, keeps only the latest request, and runs it once on flush", () => {
    let ready = false;
    const go = vi.fn();
    const q = createNavQueue<string>(() => ready, go);
    q.request("first");
    q.request("second");
    q.flush();
    expect(go).not.toHaveBeenCalled(); // still not ready
    ready = true;
    q.flush();
    expect(go).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledWith("second");
    q.flush();
    expect(go).toHaveBeenCalledTimes(1);
  });
});

describe("createSeenSet", () => {
  it("reports repeats and forgets the oldest beyond its size", () => {
    const seen = createSeenSet(2);
    expect(seen("a")).toBe(false);
    expect(seen("a")).toBe(true);
    seen("b");
    seen("c"); // evicts a
    expect(seen("a")).toBe(false);
  });
});
