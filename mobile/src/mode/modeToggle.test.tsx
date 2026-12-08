import { act, create } from "react-test-renderer";
import type { Mode, ProfileDto } from "@hackrift/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createModeToggle, useDeckForModeSwitch } from "./modeSwitch";
import { themeFor } from "./modeTheme";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const profile = (mode: Mode) => ({ userId: "u", mode }) as unknown as ProfileDto;

/** A stand-in for the profile context: the shown mode, and every call the toggle makes. */
function harness(start: Mode | null, update: (p: { mode?: Mode }) => Promise<ProfileDto>) {
  const state = { mode: start as Mode | null, busy: false, settled: 0, fails: [] as unknown[][] };
  const log: string[] = [];
  const toggle = createModeToggle({
    getMode: () => state.mode,
    update: (patch) => (log.push(`PUT ${JSON.stringify(patch)}`), update(patch)),
    setModeLocally: (m) => ((state.mode = m), void log.push(`show ${m}`)),
    publish: (p) => ((state.mode = p.mode), void log.push(`publish ${p.mode}`)),
    onFail: (...args) => void state.fails.push(args),
    onBusy: (b) => (state.busy = b),
    onSettled: () => void (state.settled += 1),
  });
  return { state, log, toggle };
}
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => ((resolve = a), (reject = b)));
  return { promise, resolve, reject };
};

describe("createModeToggle (the mode pill and Settings)", () => {
  it("friends -> dating: shows dating at once, PUTs { mode }, then publishes the server's profile", async () => {
    const d = deferred<ProfileDto>();
    const h = harness("friends", () => d.promise);
    const run = h.toggle();
    // before the server answers: already dating (Pink), request sent, busy
    expect(h.state.mode).toBe("dating");
    expect(themeFor(h.state.mode!).primary).toBe("#FF4B6B");
    expect(h.state.busy).toBe(true);
    expect(h.log).toEqual(["show dating", 'PUT {"mode":"dating"}']);
    d.resolve(profile("dating"));
    const res = await run;
    expect(res).toEqual({ ok: true, profile: profile("dating") });
    expect(h.log).toEqual(["show dating", 'PUT {"mode":"dating"}', "publish dating"]);
    expect(h.state).toMatchObject({ mode: "dating", busy: false, settled: 1, fails: [] });
  });

  it("dating -> friends flips back to Blue", async () => {
    const h = harness("dating", async () => profile("friends"));
    await h.toggle();
    expect(h.state.mode).toBe("friends");
    expect(themeFor("friends").primary).toBe("#1E90FF");
    expect(h.log[1]).toBe('PUT {"mode":"friends"}');
  });

  it("ignores taps while a switch is running (rapid double taps send ONE request)", async () => {
    const d = deferred<ProfileDto>();
    const update = vi.fn(() => d.promise);
    const h = harness("friends", update);
    const first = h.toggle();
    const second = h.toggle(); // before React could even re-render
    const third = h.toggle();
    expect(await second).toBeNull();
    expect(await third).toBeNull();
    d.resolve(profile("dating"));
    await first;
    expect(update).toHaveBeenCalledTimes(1);
    expect(h.state).toMatchObject({ mode: "dating", settled: 1 });
    // and it works again afterwards
    update.mockResolvedValueOnce(profile("friends") as never);
    await h.toggle();
    expect(update).toHaveBeenCalledTimes(2);
    expect(h.state.mode).toBe("friends");
  });

  it("on failure the old mode comes back, the user is told, and nothing is published", async () => {
    const boom = new Error("Network request failed");
    const h = harness("friends", () => Promise.reject(boom));
    const res = await h.toggle();
    expect(res).toEqual({ ok: false, error: boom });
    expect(h.log).toEqual(["show dating", 'PUT {"mode":"dating"}', "show friends"]);
    expect(h.state).toMatchObject({ mode: "friends", busy: false, settled: 1 });
    expect(h.state.fails).toEqual([[boom, "friends"]]);
    // the lock was released: a retry goes through
    const again = harness("friends", async () => profile("dating"));
    expect((await again.toggle())?.ok).toBe(true);
  });

  it("does nothing without a profile (first-time setup)", async () => {
    const update = vi.fn();
    const h = harness(null, update);
    expect(await h.toggle()).toBeNull();
    expect(update).not.toHaveBeenCalled();
    expect(h.state).toMatchObject({ busy: false, settled: 0 });
  });
});

describe("useDeckForModeSwitch", () => {
  const mounted: ReturnType<typeof create>[] = [];
  afterEach(async () => {
    while (mounted.length) await act(async () => mounted.pop()!.unmount());
  });
  function setup(mode: Mode, settled: number) {
    const reload = vi.fn();
    const clear = vi.fn();
    const Probe = (p: { mode: Mode; settled: number }) => {
      useDeckForModeSwitch(p.mode, p.settled, reload, clear);
      return null;
    };
    let r!: ReturnType<typeof create>;
    act(() => {
      r = create(<Probe mode={mode} settled={settled} />);
    });
    mounted.push(r);
    const update = (m: Mode, s: number) => act(() => r.update(<Probe mode={m} settled={s} />));
    return { reload, clear, update };
  }

  it("never fires on mount", () => {
    const { reload, clear } = setup("friends", 0);
    expect(reload).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });

  it("clears the old cards when the mode changes, but fetches the new deck only once the switch has settled", () => {
    const { reload, clear, update } = setup("friends", 0);
    update("dating", 0); // the pill was tapped: shown optimistically
    expect(clear).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled(); // the server still has the old mode saved
    update("dating", 1); // PUT confirmed
    expect(reload).toHaveBeenCalledTimes(1);
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("a failed switch: cleared, then the old mode's deck is fetched again after the rollback", () => {
    const { reload, clear, update } = setup("friends", 0);
    update("dating", 0);
    update("friends", 1); // rolled back and settled together
    expect(clear).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("an unrelated re-render does nothing", () => {
    const { reload, clear, update } = setup("friends", 0);
    update("friends", 0);
    expect(reload).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });
});
