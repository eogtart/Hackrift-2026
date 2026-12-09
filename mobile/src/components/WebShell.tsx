import type { ReactNode } from "react";

/** Native: no shell, the app is the screen. (The web version is in WebShell.web.tsx.) */
export function WebShell({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
