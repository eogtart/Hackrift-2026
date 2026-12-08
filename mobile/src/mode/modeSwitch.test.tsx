import { act, create } from "react-test-renderer";
import type { Mode, ProfileDto } from "@hackrift/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { switchMode, useReloadOnModeChange } from "./modeSwitch";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const profile = (mode: Mode) => ({ userId: "u", mode }) as unknown as ProfileDto;

describe("switchMode", () => {
  it("study -> dating: sends only the new mode, then publishes the returned profile", async () => {
    const update = vi.fn().mockResolvedValue(profile("dating"));
    const publish = vi.fn();
    const res = await switchMode("study", { update, publish });
    expect(update).toHaveBeenCalledWith({ mode: "dating" });
    expect(publish).toHaveBeenCalledWith(profile("dating"));
    expect(res).toEqual({ ok: true, profile: profile("dating") });
  });
  it("dating -> study", async () => {
    const update = vi.fn().mockResolvedValue(profile("study"));
    await switchMode("dating", { update, publish: vi.fn() });
    expect(update).toHaveBeenCalledWith({ mode: "study" });
  });
  it("publishes only after the server confirmed", async () => {
    const order: string[] = [];
    await switchMode("study", {
      update: async () => (order.push("update"), profile("dating")),
      publish: () => void order.push("publish"),
    });
    expect(order).toEqual(["update", "publish"]);
  });
  it("on failure nothing is published (the theme and profile stay as they were) and the error is returned", async () => {
    const boom = new Error("Network request failed");
    const publish = vi.fn();
    const res = await switchMode("study", { update: vi.fn().mockRejectedValue(boom), publish });
    expect(publish).not.toHaveBeenCalled();
    expect(res).toEqual({ ok: false, error: boom });
  });
});

describe("useReloadOnModeChange", () => {
  const mounted: ReturnType<typeof create>[] = [];
  afterEach(async () => {
    while (mounted.length) await act(async () => mounted.pop()!.unmount());
  });

  function setup(initial: Mode) {
    const reload = vi.fn();
    const onChange = vi.fn();
    const Probe = ({ mode }: { mode: Mode }) => {
      useReloadOnModeChange(mode, reload, onChange);
      return null;
    };
    let r!: ReturnType<typeof create>;
    const render = async (mode: Mode) =>
      act(async () => {
        if (r) r.update(<Probe mode={mode} />);
        else r = create(<Probe mode={mode} />);
      });
    return { reload, onChange, render, ready: render(initial).then(() => mounted.push(r)) };
  }

  it("does not reload on mount, and reloads (after onChange) each time the mode changes", async () => {
    const t = setup("study");
    await t.ready;
    expect(t.reload).not.toHaveBeenCalled();
    await t.render("dating");
    expect(t.onChange).toHaveBeenCalledTimes(1);
    expect(t.reload).toHaveBeenCalledTimes(1);
    await t.render("study");
    expect(t.reload).toHaveBeenCalledTimes(2);
  });

  it("does not reload when re-rendered with the same mode", async () => {
    const t = setup("dating");
    await t.ready;
    await t.render("dating");
    await t.render("dating");
    expect(t.reload).not.toHaveBeenCalled();
  });
});
