import { describe, expect, it, vi } from "vitest";
import {
  REMOVED_MESSAGE,
  REMOVED_TITLE,
  confirmUnmatch,
  createUnmatchTracker,
  handleMatchRemoved,
  isViewingMatch,
  showMatchMenu,
  unmatchPrompt,
} from "./unmatch";

type Btn = { text?: string; style?: string; onPress?: () => void };
const buttons = (alert: ReturnType<typeof vi.fn>) => alert.mock.calls[0]![2] as Btn[];

describe("unmatch confirmation", () => {
  it("asks the agreed question with the person's name", () => {
    expect(unmatchPrompt("Bea")).toEqual({
      title: "Unmatch Bea?",
      message:
        "Are you sure you want to unmatch Bea? This will delete your chat history and you will not be able to message them again.",
    });
  });

  it("offers Cancel (cancel style) and Unmatch (destructive style)", () => {
    const alert = vi.fn();
    confirmUnmatch({ name: "Bea", alert, onConfirm: vi.fn() });
    expect(alert.mock.calls[0]![0]).toBe("Unmatch Bea?");
    expect(buttons(alert).map((b) => [b.text, b.style])).toEqual([
      ["Cancel", "cancel"],
      ["Unmatch", "destructive"],
    ]);
  });

  it("only the Unmatch button confirms; Cancel does nothing", () => {
    const alert = vi.fn();
    const onConfirm = vi.fn();
    confirmUnmatch({ name: "Bea", alert, onConfirm });
    const [cancel, ok] = buttons(alert);
    expect(cancel!.onPress).toBeUndefined();
    expect(onConfirm).not.toHaveBeenCalled();
    ok!.onPress!();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe("the options menu", () => {
  it("has View Profile and Unmatch (destructive) and Cancel, each wired to its action", () => {
    const alert = vi.fn();
    const onViewProfile = vi.fn();
    const onUnmatch = vi.fn();
    showMatchMenu({ name: "Bea", alert, onViewProfile, onUnmatch });
    expect(alert.mock.calls[0]![0]).toBe("Bea");
    const b = buttons(alert);
    expect(b.map((x) => [x.text, x.style])).toEqual([
      ["View Profile", undefined],
      ["Unmatch", "destructive"],
      ["Cancel", "cancel"],
    ]);
    b[0]!.onPress!();
    expect([onViewProfile.mock.calls.length, onUnmatch.mock.calls.length]).toEqual([1, 0]);
    b[1]!.onPress!();
    expect(onUnmatch).toHaveBeenCalledTimes(1);
  });
});

describe("locally unmatched ids", () => {
  it("remembers a match this device unmatched and forgets it once the event was consumed", () => {
    const t = createUnmatchTracker();
    expect(t.consume("m1")).toBe(false);
    t.add("m1");
    expect(t.has("m1")).toBe(true);
    expect(t.consume("m1")).toBe(true);
    expect(t.consume("m1")).toBe(false);
  });
  it("can take an id back (the request failed)", () => {
    const t = createUnmatchTracker();
    t.add("m1");
    t.remove("m1");
    expect(t.has("m1")).toBe(false);
  });
});

describe("isViewingMatch", () => {
  it("is true for the chat room and the profile of that match only", () => {
    expect(isViewingMatch({ name: "ChatRoom", params: { matchId: "m1" } }, "m1")).toBe(true);
    expect(isViewingMatch({ name: "ViewProfile", params: { matchId: "m1" } }, "m1")).toBe(true);
    expect(isViewingMatch({ name: "ChatRoom", params: { matchId: "m2" } }, "m1")).toBe(false);
    expect(isViewingMatch({ name: "ChatList" }, "m1")).toBe(false);
    expect(isViewingMatch({ name: "Swipe", params: { matchId: "m1" } }, "m1")).toBe(false);
    expect(isViewingMatch(undefined, "m1")).toBe(false);
  });
});

describe("handleMatchRemoved", () => {
  const event = { matchId: "m1", seq: 1 };
  const run = (route: { name: string; params?: unknown } | null, ev = event) => {
    const alert = vi.fn();
    const goToChatList = vi.fn();
    const acted = handleMatchRemoved({ event: ev, currentRoute: route, alert, goToChatList });
    return { acted, alert, goToChatList };
  };

  it("alerts 'This user has unmatched you.' and returns to the chat list when viewing that chat", () => {
    const r = run({ name: "ChatRoom", params: { matchId: "m1" } });
    expect(r.acted).toBe(true);
    expect(r.alert).toHaveBeenCalledWith(REMOVED_TITLE, REMOVED_MESSAGE);
    expect([REMOVED_TITLE, REMOVED_MESSAGE]).toEqual(["Unmatched", "This user has unmatched you."]);
    expect(r.goToChatList).toHaveBeenCalledTimes(1);
  });

  it("does the same when viewing that person's profile", () => {
    expect(run({ name: "ViewProfile", params: { matchId: "m1" } }).acted).toBe(true);
  });

  it("stays silent when the user is somewhere else or in another chat", () => {
    for (const route of [
      { name: "ChatList" },
      { name: "Swipe" },
      { name: "ChatRoom", params: { matchId: "m2" } },
      null,
    ]) {
      const r = run(route);
      expect(r.acted).toBe(false);
      expect(r.alert).not.toHaveBeenCalled();
      expect(r.goToChatList).not.toHaveBeenCalled();
    }
  });

  it("does nothing without an event", () => {
    expect(run({ name: "ChatRoom", params: { matchId: "m1" } }, null as never).acted).toBe(false);
  });
});
