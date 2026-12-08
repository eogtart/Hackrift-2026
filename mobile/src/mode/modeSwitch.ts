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
