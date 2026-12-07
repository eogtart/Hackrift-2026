import { afterEach, describe, expect, it, vi } from "vitest";
import { waitForConnect, type ConnectableSocket } from "./connectivity";

class Fake implements ConnectableSocket {
  connected = false;
  connectCalls = 0;
  private fns = new Set<() => void>();
  connect() {
    this.connectCalls += 1;
  }
  on(_e: "connect", fn: () => void) {
    this.fns.add(fn);
  }
  off(_e: "connect", fn: () => void) {
    this.fns.delete(fn);
  }
  listeners = () => this.fns.size;
  open() {
    this.connected = true;
    [...this.fns].forEach((f) => f());
  }
}

afterEach(() => vi.useRealTimers());

describe("waitForConnect", () => {
  it("resolves true immediately when already connected, without reconnecting", async () => {
    const s = new Fake();
    s.connected = true;
    await expect(waitForConnect(s)).resolves.toBe(true);
    expect(s.connectCalls).toBe(0);
  });

  it("kicks off a connection and resolves true when it comes up in time", async () => {
    const s = new Fake();
    const p = waitForConnect(s, 1000);
    expect(s.connectCalls).toBe(1);
    s.open();
    await expect(p).resolves.toBe(true);
    expect(s.listeners()).toBe(0);
  });

  it("resolves false after the timeout and leaves no listener behind", async () => {
    vi.useFakeTimers();
    const s = new Fake();
    const p = waitForConnect(s, 1000);
    await vi.advanceTimersByTimeAsync(1001);
    await expect(p).resolves.toBe(false);
    expect(s.listeners()).toBe(0);
  });
});
