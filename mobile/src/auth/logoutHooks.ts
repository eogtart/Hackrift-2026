type Hook = () => Promise<void> | void;
const hooks = new Set<Hook>();

/** Work that needs the user's session and must finish BEFORE the tokens are wiped (e.g. unregistering the push token). */
export function registerLogoutHook(fn: Hook): () => void {
  hooks.add(fn);
  return () => void hooks.delete(fn);
}

/** Runs every hook; failures are ignored and a slow or offline hook cannot block logging out for more than `timeoutMs`. */
export async function runLogoutHooks(timeoutMs = 3000): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });
  try {
    await Promise.race([
      Promise.allSettled([...hooks].map(async (h) => h())).then(() => undefined),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
  }
}
