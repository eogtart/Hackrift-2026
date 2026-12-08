import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { EMPTY_FILTERS, hasActiveFilters, type SwipeFilters } from "./filterLogic";

interface Value {
  filters: SwipeFilters;
  /** True when at least one filter is on. */
  active: boolean;
  setFilters: (next: SwipeFilters) => void;
  resetFilters: () => void;
}
const Ctx = createContext<Value | null>(null);

/**
 * The Swipe filters, kept above the tab navigator so they survive switching tabs while the app is open. Mounted only
 * while signed in, so logging out (or another person logging in) starts with no filters. Not saved to disk.
 */
export function SwipeFiltersProvider({ children }: { children: ReactNode }) {
  // Every apply/reset stores a NEW object, even when nothing changed: the Swipe screen refetches when it changes.
  const [filters, setState] = useState<SwipeFilters>(EMPTY_FILTERS);
  const setFilters = useCallback((next: SwipeFilters) => setState({ ...next }), []);
  const resetFilters = useCallback(() => setState({ ...EMPTY_FILTERS, interests: [] }), []);
  const value = useMemo(
    () => ({ filters, active: hasActiveFilters(filters), setFilters, resetFilters }),
    [filters, setFilters, resetFilters],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSwipeFilters(): Value {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSwipeFilters must be used inside <SwipeFiltersProvider>");
  return ctx;
}
