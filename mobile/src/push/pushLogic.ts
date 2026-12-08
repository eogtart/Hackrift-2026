import { pushDataSchema, type PushData } from "@hackrift/shared";

/** Notification `data` comes from outside the app: accept only our own shape (type + a 24-hex matchId). */
export function parsePushData(data: unknown): PushData | null {
  const res = pushDataSchema.safeParse(data);
  return res.success ? res.data : null;
}

interface ProjectIdSources {
  expoConfig?: { extra?: { eas?: { projectId?: unknown } } } | null;
  easConfig?: { projectId?: unknown } | null;
}

/** EAS project id for getExpoPushTokenAsync, or undefined when the project has none (e.g. plain Expo Go). */
export function resolveProjectId(c: ProjectIdSources): string | undefined {
  const id = c.expoConfig?.extra?.eas?.projectId ?? c.easConfig?.projectId;
  return typeof id === "string" && id.length > 0 ? id : undefined;
}

/**
 * Runs `go` now if the navigator is ready, otherwise remembers ONLY the latest request and runs it on flush().
 * A notification that launches the app arrives before the navigation container has mounted.
 */
export function createNavQueue<T>(isReady: () => boolean, go: (params: T) => void) {
  let pending: T | null = null;
  return {
    request(params: T) {
      if (isReady()) go(params);
      else pending = params;
    },
    flush() {
      if (pending !== null && isReady()) {
        const params = pending;
        pending = null;
        go(params);
      }
    },
  };
}

/** Remembers handled notification ids so a "last response" replayed after re-login does not navigate twice. */
export function createSeenSet(max = 50) {
  const seen: string[] = [];
  return (id: string): boolean => {
    if (seen.includes(id)) return true;
    seen.push(id);
    if (seen.length > max) seen.shift();
    return false;
  };
}
