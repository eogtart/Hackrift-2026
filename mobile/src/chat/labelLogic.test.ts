import { describe, expect, it } from "vitest";
import {
  LABEL_PRESETS,
  labelOf,
  type LabelChangedPayload,
  type MatchSummaryDto,
  type UnreadNotification,
} from "@hackrift/shared";
import {
  MATCH_MENU_ITEMS,
  applyLabel,
  badgeLabel,
  currentLabel,
  dropNotice,
  enqueueNotices,
  labelChangedMessage,
  noticeFromUnread,
  normalizeLabel,
} from "./labelLogic";

const m = (id: string, label: string, mode: "friends" | "dating" = "friends"): MatchSummaryDto => ({
  id,
  createdAt: "2026-12-01T00:00:00.000Z",
  mode,
  label,
  unreadCount: 0,
  user: { userId: `u-${id}`, displayName: id },
});

describe("labels", () => {
  it("defaults by mode and falls back for legacy matches without one", () => {
    expect(labelOf({ mode: "friends" })).toBe("Friend");
    expect(labelOf({ mode: "dating" })).toBe("Dating");
    expect(labelOf({ label: "  ", mode: "dating" })).toBe("Dating");
    expect(labelOf({ label: "Study Buddy", mode: "friends" })).toBe("Study Buddy");
    expect(badgeLabel({ label: undefined, mode: "dating" })).toBe("Dating");
  });

  it("offers the four presets", () => {
    expect([...LABEL_PRESETS]).toEqual(["Friend", "Study Buddy", "Dating", "Hangout"]);
  });

  it("normalises with the server's rule: trimmed, 1 to 24 characters", () => {
    expect(normalizeLabel("  Hangout  ")).toEqual({ ok: true, label: "Hangout" });
    expect(normalizeLabel("x".repeat(24))).toMatchObject({ ok: true });
    expect(normalizeLabel("x".repeat(25))).toMatchObject({ ok: false });
    expect(normalizeLabel("   ")).toMatchObject({ ok: false });
    expect(normalizeLabel("")).toMatchObject({ ok: false });
  });
});

describe("applyLabel", () => {
  it("renames one chat and keeps the others", () => {
    const list = [m("a", "Friend"), m("b", "Dating", "dating")];
    const next = applyLabel(list, "a", "Study Buddy");
    expect(next.map((x) => x.label)).toEqual(["Study Buddy", "Dating"]);
    expect(next[1]).toBe(list[1]);
  });
  it("returns the same array for an unknown chat or an unchanged label (no re-render)", () => {
    const list = [m("a", "Friend")];
    expect(applyLabel(list, "zzz", "X")).toBe(list);
    expect(applyLabel(list, "a", "Friend")).toBe(list);
  });
  it("currentLabel reads the list, else the mode's default", () => {
    const list = [m("a", "Bestie")];
    expect(currentLabel(list, "a", "dating")).toBe("Bestie");
    expect(currentLabel(list, "nope", "dating")).toBe("Dating");
    expect(currentLabel([], "nope", "friends")).toBe("Friend");
  });
});

describe("notices", () => {
  const live: LabelChangedPayload = {
    matchId: "6b16e1d2b57211d15f380754",
    label: "Study Buddy",
    updatedByName: "Bea",
  };
  it("the live banner says who changed it and to what", () => {
    expect(labelChangedMessage(live)).toBe("Bea changed your chat label to Study Buddy.");
  });
  it("an offline notification is shown with the server's message", () => {
    const n: UnreadNotification = {
      id: "n1",
      type: "label_changed",
      matchId: live.matchId,
      message: "Alex changed your chat label to Hangout.",
      createdAt: "2026-12-08T10:00:00.000Z",
    };
    expect(noticeFromUnread(n)).toEqual({ id: "unread-n1", message: n.message });
  });
  it("queues in order, skips ids already queued, and drops by id", () => {
    const a = { id: "1", message: "a" };
    const b = { id: "2", message: "b" };
    const q = enqueueNotices([], [a, b]);
    expect(q).toEqual([a, b]);
    expect(enqueueNotices(q, [a])).toBe(q);
    expect(dropNotice(q, "1")).toEqual([b]);
    expect(dropNotice(q, "zzz")).toBe(q);
  });
});

describe("menu", () => {
  it("has View Profile, Edit Label and a destructive Unmatch, in that order", () => {
    expect(MATCH_MENU_ITEMS.map((i) => [i.label, i.destructive])).toEqual([
      ["View Profile", false],
      ["Edit Label", false],
      ["Unmatch", true],
    ]);
  });
});
