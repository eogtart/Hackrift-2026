import { afterEach, describe, expect, it, vi } from "vitest";
import { registerLogoutHook, runLogoutHooks } from "./logoutHooks";

afterEach(() => vi.useRealTimers());

describe("logout hooks", () => {
  it("runs every registered hook, and not unregistered ones", async () => {
    const a = vi.fn();
    const b = vi.fn();
    const offA = registerLogoutHook(a);
    const offB = registerLogoutHook(b);
    offB();
    await runLogoutHooks();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();
    offA();
  });

  it("waits for an async hook to finish", async () => {
    const order: string[] = [];
    const off = registerLogoutHook(async () => {
      await new Promise((r) => setTimeout(r, 20));
      order.push("hook");
    });
    await runLogoutHooks();
    order.push("after");
    expect(order).toEqual(["hook", "after"]);
    off();
  });

  it("a throwing hook does not stop the others or the logout", async () => {
    const ok = vi.fn();
    const off1 = registerLogoutHook(() => {
      throw new Error("offline");
    });
    const off2 = registerLogoutHook(ok);
    await expect(runLogoutHooks()).resolves.toBeUndefined();
    expect(ok).toHaveBeenCalled();
    off1();
    off2();
  });

  it("a hook that never finishes cannot block logout beyond the timeout", async () => {
    vi.useFakeTimers();
    const off = registerLogoutHook(() => new Promise<void>(() => undefined));
    const done = vi.fn();
    void runLogoutHooks(3000).then(done);
    await vi.advanceTimersByTimeAsync(2999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(done).toHaveBeenCalled();
    off();
  });
});
