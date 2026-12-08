import { useEffect } from "react";
import { act, create } from "react-test-renderer";
import type { MatchSummaryDto } from "@hackrift/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ChatStore only needs these four collaborators; mocking them keeps react-native/expo out of the test.
const h = vi.hoisted(() => ({
  list: vi.fn(),
  unmatch: vi.fn(),
  updateLabel: vi.fn(),
  socket: { on: vi.fn(), off: vi.fn() }, // one stable instance, like the real provider's socket
}));
vi.mock("../api/client", () => ({ isApiError: () => false }));
vi.mock("../api/endpoints", () => ({
  matchApi: { list: h.list, unmatch: h.unmatch, updateLabel: h.updateLabel },
}));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" } }) }));
vi.mock("../socket/SocketContext", () => ({
  useSocket: () => ({ socket: h.socket, connected: true }),
}));

import { ChatStoreProvider, useChatStore, useOpenMatch } from "./ChatStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const match = (id: string, unreadCount = 0): MatchSummaryDto => ({
  id,
  createdAt: "2026-12-01T00:00:00.000Z",
  mode: "friends",
  label: "Friend",
  unreadCount,
  user: { userId: `user-${id}`, displayName: id },
});

type Store = ReturnType<typeof useChatStore>;
let latest: Store;
let renders = 0;
const Spy = () => {
  latest = useChatStore();
  renders += 1;
  // A render loop would otherwise spin forever inside act(): fail fast and loudly instead.
  if (renders > 100) throw new Error(`render loop detected (${renders} store renders)`);
  return null;
};

const mounted: ReturnType<typeof create>[] = [];
async function mount(children: React.ReactNode) {
  let r!: ReturnType<typeof create>;
  await act(async () => {
    r = create(<ChatStoreProvider>{children}</ChatStoreProvider>);
  });
  await act(async () => {}); // let the initial matches fetch settle
  mounted.push(r);
  return r;
}

// Every test gets a clean tree: leftover providers would keep their socket handlers and share `latest`.
afterEach(async () => {
  while (mounted.length) {
    const r = mounted.pop()!;
    await act(async () => r.unmount());
  }
});

beforeEach(() => {
  renders = 0;
  h.socket.on.mockReset();
  h.socket.off.mockReset();
  h.list.mockReset();
  h.updateLabel.mockReset();
  h.unmatch.mockReset().mockResolvedValue({ ok: true, matchId: "x" });
  h.list.mockResolvedValue([match("m1", 2), match("m2", 3)]);
});

describe("opening a chat room does not cause a render loop", () => {
  // This mirrors exactly what ChatRoomScreen does on mount: tell the store which chat is open, undo on unmount.
  const InlineEffectRoom = ({ id }: { id: string }) => {
    const { setOpenMatch } = useChatStore();
    useEffect(() => {
      setOpenMatch(id);
      return () => setOpenMatch(null);
    }, [id, setOpenMatch]);
    return null;
  };

  it("settles (no 'Maximum update depth exceeded') and clears only the open chat's unread count", async () => {
    await mount(
      <>
        <Spy />
        <InlineEffectRoom id="m1" />
      </>,
    );
    expect(latest.matches.map((m) => [m.id, m.unreadCount])).toEqual([
      ["m1", 0],
      ["m2", 3],
    ]);
    expect(latest.totalUnread).toBe(3);
    expect(renders).toBeLessThan(15); // a loop would blow past React's 50-update limit and throw
  });

  it("keeps setOpenMatch stable across store updates so effects that depend on it do not re-run", async () => {
    await mount(<Spy />);
    const first = latest.setOpenMatch;
    await act(async () => {
      latest.markMatchRead("m2"); // changes `matches`
    });
    expect(latest.matches.find((m) => m.id === "m2")!.unreadCount).toBe(0);
    expect(latest.setOpenMatch).toBe(first);
    expect(latest.markMatchRead).toBe(latest.markMatchRead);
  });

  it("does not publish a new matches array when there is nothing to change", async () => {
    await mount(<Spy />);
    const before = latest.matches;
    await act(async () => {
      latest.setOpenMatch("m1"); // clears m1 once
    });
    const afterFirst = latest.matches;
    expect(afterFirst).not.toBe(before);
    await act(async () => {
      latest.setOpenMatch("m1"); // nothing left to clear
      latest.markMatchRead("m1");
      latest.markMatchRead("does-not-exist");
    });
    expect(latest.matches).toBe(afterFirst);
  });

  it("useOpenMatch (the hook the screen uses) opens and closes the chat without looping", async () => {
    const Room = ({ id }: { id: string }) => {
      useOpenMatch(id);
      return null;
    };
    const r = await mount(
      <>
        <Spy />
        <Room id="m1" />
      </>,
    );
    expect(latest.matches[0]!.unreadCount).toBe(0);
    // a message arrives for the OPEN chat: it must not be counted as unread
    const onNew = h.socket.on.mock.calls.find((c) => c[0] === "newMessage")![1] as (
      m: unknown,
    ) => void;
    await act(async () => {
      onNew({
        id: "x",
        matchId: "m1",
        senderId: "user-m1",
        receiverId: "me",
        text: "hi",
        createdAt: "2026-12-02T00:00:00.000Z",
        readAt: null,
      });
    });
    expect(latest.matches[0]).toMatchObject({ id: "m1", unreadCount: 0, lastMessagePreview: "hi" });
    // ... and once the room unmounts, the same chat counts messages as unread again
    await act(async () =>
      r.update(
        <ChatStoreProvider>
          <Spy />
        </ChatStoreProvider>,
      ),
    );
    await act(async () => {
      onNew({
        id: "y",
        matchId: "m1",
        senderId: "user-m1",
        receiverId: "me",
        text: "yo",
        createdAt: "2026-12-02T00:01:00.000Z",
        readAt: null,
      });
    });
    expect(latest.matches[0]).toMatchObject({ id: "m1", unreadCount: 1 });
    expect(renders).toBeLessThan(40);
  });
});

describe("matchRemoved (the other person deleted their account)", () => {
  it("drops that match from the list and the unread total, leaving the others alone", async () => {
    await mount(<Spy />);
    expect(latest.matches.map((m) => m.id)).toEqual(["m1", "m2"]);
    const onRemoved = h.socket.on.mock.calls.find((c) => c[0] === "matchRemoved")![1] as (p: {
      matchId: string;
    }) => void;
    await act(async () => onRemoved({ matchId: "m1" }));
    expect(latest.matches.map((m) => m.id)).toEqual(["m2"]);
    expect(latest.totalUnread).toBe(3);
  });

  it("ignores a match it does not know and unsubscribes on unmount", async () => {
    const r = await mount(<Spy />);
    const call = h.socket.on.mock.calls.find((c) => c[0] === "matchRemoved")!;
    const before = latest.matches;
    await act(async () => (call[1] as (p: { matchId: string }) => void)({ matchId: "zzz" }));
    expect(latest.matches).toBe(before);
    await act(async () => r.unmount());
    mounted.splice(mounted.indexOf(r), 1);
    expect(h.socket.off).toHaveBeenCalledWith("matchRemoved", call[1]);
  });
});

describe("unmatching", () => {
  const removedHandler = () =>
    h.socket.on.mock.calls.find((c) => c[0] === "matchRemoved")![1] as (p: {
      matchId: string;
    }) => void;

  it("the other person's unmatch drops the match and publishes a removal event for the screens", async () => {
    await mount(<Spy />);
    expect(latest.removal).toBeNull();
    await act(async () => removedHandler()({ matchId: "m1" }));
    expect(latest.matches.map((m) => m.id)).toEqual(["m2"]);
    expect(latest.removal).toMatchObject({ matchId: "m1" });
    const first = latest.removal;
    await act(async () => removedHandler()({ matchId: "m2" }));
    expect(latest.removal!.seq).toBeGreaterThan(first!.seq);
  });

  it("unmatch() calls DELETE, removes the match locally and does not announce it as 'unmatched you'", async () => {
    await mount(<Spy />);
    await act(async () => latest.unmatch("m1"));
    expect(h.unmatch).toHaveBeenCalledWith("m1");
    expect(latest.matches.map((m) => m.id)).toEqual(["m2"]);
    expect(latest.totalUnread).toBe(3);
    // an event for the same match (e.g. from another device) is swallowed once: no passive alert on this device
    await act(async () => removedHandler()({ matchId: "m1" }));
    expect(latest.removal).toBeNull();
  });

  it("keeps the match, and does not mark it as locally unmatched, when the server refuses", async () => {
    h.unmatch.mockRejectedValueOnce(new Error("nope"));
    await mount(<Spy />);
    await act(async () => {
      await expect(latest.unmatch("m1")).rejects.toThrow("nope");
    });
    expect(latest.matches.map((m) => m.id)).toEqual(["m1", "m2"]);
    // so a later removal by the other person is announced as normal
    await act(async () => removedHandler()({ matchId: "m1" }));
    expect(latest.removal).toMatchObject({ matchId: "m1" });
  });
});

describe("chat labels", () => {
  const handler = (event: string) =>
    h.socket.on.mock.calls.find((c) => c[0] === event)![1] as (p: unknown) => void;

  it("a labelChanged event renames the chat in the list at once and queues a banner", async () => {
    await mount(<Spy />);
    await act(async () =>
      handler("labelChanged")({ matchId: "m1", label: "Study Buddy", updatedByName: "Bea" }),
    );
    expect(latest.matches.map((m) => [m.id, m.label])).toEqual([
      ["m1", "Study Buddy"],
      ["m2", "Friend"],
    ]);
    expect(latest.notices.map((n) => n.message)).toEqual([
      "Bea changed your chat label to Study Buddy.",
    ]);
    await act(async () => latest.dismissNotice(latest.notices[0]!.id));
    expect(latest.notices).toEqual([]);
  });

  it("two quick changes make two distinct banners, and unsubscribes on unmount", async () => {
    const r = await mount(<Spy />);
    const call = h.socket.on.mock.calls.find((c) => c[0] === "labelChanged")!;
    await act(async () => {
      handler("labelChanged")({ matchId: "m1", label: "One", updatedByName: "Bea" });
      handler("labelChanged")({ matchId: "m1", label: "Two", updatedByName: "Bea" });
    });
    expect(latest.notices).toHaveLength(2);
    await act(async () => r.unmount());
    mounted.splice(mounted.indexOf(r), 1);
    expect(h.socket.off).toHaveBeenCalledWith("labelChanged", call[1]);
  });

  it("updateLabel() calls PATCH and shows the server's label; a refusal leaves the list alone", async () => {
    await mount(<Spy />);
    h.updateLabel.mockResolvedValueOnce({ match: { ...match("m2"), label: "Hangout" } });
    await act(async () => latest.updateLabel("m2", "Hangout"));
    expect(h.updateLabel).toHaveBeenCalledWith("m2", "Hangout");
    expect(latest.matches.find((m) => m.id === "m2")!.label).toBe("Hangout");

    h.updateLabel.mockRejectedValueOnce(new Error("nope"));
    await act(async () => {
      await expect(latest.updateLabel("m1", "X")).rejects.toThrow("nope");
    });
    expect(latest.matches.find((m) => m.id === "m1")!.label).toBe("Friend");
  });

  it("pushNotices adds notices (the ones collected while offline), without duplicates", async () => {
    await mount(<Spy />);
    await act(async () =>
      latest.pushNotices([{ id: "unread-1", message: "Alex changed your chat label to Hangout." }]),
    );
    await act(async () =>
      latest.pushNotices([{ id: "unread-1", message: "Alex changed your chat label to Hangout." }]),
    );
    expect(latest.notices).toHaveLength(1);
  });
});

describe("matchUpgraded", () => {
  const handler = () =>
    h.socket.on.mock.calls.find((c) => c[0] === "matchUpgraded")![1] as (p: unknown) => void;
  const payload = {
    matchId: "m1",
    mode: "dating",
    label: "Dating",
    partner: { userId: "u-m1", displayName: "Bea" },
  };

  it("moves the chat to the new mode and label at once and shows a toast", async () => {
    await mount(<Spy />);
    await act(async () => handler()(payload));
    const m1 = latest.matches.find((m) => m.id === "m1")!;
    expect([m1.mode, m1.label]).toEqual(["dating", "Dating"]);
    expect(latest.notices.map((n) => n.message)).toEqual(["You and Bea are now in Dating Mode!"]);
  });

  it("no toast while that chat is open (its own notice line says it), but the mode still changes", async () => {
    await mount(<Spy />);
    await act(async () => latest.setOpenMatch("m1"));
    await act(async () => handler()(payload));
    expect(latest.matches.find((m) => m.id === "m1")!.mode).toBe("dating");
    expect(latest.notices).toEqual([]);
  });
});
