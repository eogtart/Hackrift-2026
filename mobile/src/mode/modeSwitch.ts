import { useEffect, useRef } from "react";
import type { Mode, ProfileDto, UpdateProfileInput } from "@hackrift/shared";
import { otherMode } from "./modeTheme";

export type SwitchResult = { ok: true; profile: ProfileDto } | { ok: false; error: unknown };

/**
 * Switches to the other mode: PUT /profile/me, then publishes the profile the server returned so the profile context,
 * and with it the theme, change immediately. If the request fails nothing is published and the mode stays as it was.
 */
export async function switchMode(
  current: Mode,
  deps: {
    update: (patch: UpdateProfileInput) => Promise<ProfileDto>;
    publish: (profile: ProfileDto) => void;
  },
): Promise<SwitchResult> {
  try {
    const profile = await deps.update({ mode: otherMode(current) });
    deps.publish(profile);
    return { ok: true, profile };
  } catch (error) {
    return { ok: false, error };
  }
}

export interface ModeToggleDeps {
  /** The mode shown right now (null while there is no profile yet: nothing to toggle). */
  getMode: () => Mode | null;
  update: (patch: UpdateProfileInput) => Promise<ProfileDto>;
  /** Shows a mode at once, before the server has answered (and puts the old one back on failure). */
  setModeLocally: (mode: Mode) => void;
  /** The profile the server returned. */
  publish: (profile: ProfileDto) => void;
  /** The request failed and `stillIn` is back in place. */
  onFail: (error: unknown, stillIn: Mode) => void;
  onBusy: (busy: boolean) => void;
  /** Called after every attempt, successful or not, once the final mode is in place. */
  onSettled: () => void;
}

/**
 * The one "switch mode" action behind the mode pill and Settings. Optimistic: the new mode (and with it the theme)
 * shows immediately, then PUT /profile/me; the server's profile replaces it, or on failure the old mode is restored
 * and `onFail` tells the user. A lock makes a second call while one is running a no-op (returns null), even when it
 * comes before React re-renders with the busy flag.
 */
export function createModeToggle(deps: ModeToggleDeps): () => Promise<SwitchResult | null> {
  let locked = false;
  return async () => {
    const previous = deps.getMode();
    if (locked || !previous) return null;
    locked = true;
    deps.onBusy(true);
    deps.setModeLocally(otherMode(previous));
    try {
      const res = await switchMode(previous, { update: deps.update, publish: deps.publish });
      if (!res.ok) {
        deps.setModeLocally(previous);
        deps.onFail(res.error, previous);
      }
      return res;
    } finally {
      locked = false;
      deps.onBusy(false);
      deps.onSettled();
    }
  };
}

/**
 * Keeps the swipe deck in step with a mode switch. The moment the shown `mode` changes (optimistically, before the
 * server has confirmed) `clear` drops the old mode's cards; `reload` runs only once the switch has SETTLED (the
 * `settled` counter changes), because the server builds the deck from the mode it has saved: asking earlier would
 * return the old mode's people in the new colours. A failed switch settles too, so the old mode's deck comes back.
 * Never fires on mount.
 */
export function useDeckForModeSwitch(
  mode: Mode,
  settled: number,
  reload: () => void,
  clear: () => void,
): void {
  const lastMode = useRef(mode);
  const lastSettled = useRef(settled);
  useEffect(() => {
    if (lastMode.current !== mode) {
      lastMode.current = mode;
      clear();
    }
    if (lastSettled.current !== settled) {
      lastSettled.current = settled;
      reload();
    }
  }, [mode, settled, reload, clear]);
}

/**
 * Runs `reload` when `mode` changes after the first render (never on mount: the screen loads itself then). Used by the
 * Swipe screen so a switch made in Settings fetches the other mode's deck at once, even while that tab is in the
 * background, and `onChange` can clear the old deck first.
 */
export function useReloadOnModeChange(mode: Mode, reload: () => void, onChange?: () => void): void {
  const last = useRef(mode);
  useEffect(() => {
    if (last.current === mode) return;
    last.current = mode;
    onChange?.();
    reload();
  }, [mode, reload, onChange]);
}
