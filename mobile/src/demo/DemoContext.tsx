import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { demoApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { registerLogoutHook } from "../auth/logoutHooks";
import { DEMO_AVAILABLE, isDemoMode } from "./demoConfig";

interface DemoValue {
  /** The build includes the demo features (development, or EXPO_PUBLIC_DEMO_MODE=true). */
  available: boolean;
  /** Available AND signed in as the demo account: the Swipe deck gets Sarah first. */
  active: boolean;
  /** Planner answers come from the hardcoded set instead of Gemini. On by default for the demo account. */
  fakeAi: boolean;
  setFakeAi: (on: boolean) => void;
  /** Sarah has not been swiped yet this session, so she still goes first. */
  partnerPending: boolean;
  /** Called once she has been swiped (either way) so she does not come back. */
  consumePartner: () => void;
}

const OFF: DemoValue = {
  available: false,
  active: false,
  fakeAi: false,
  setFakeAi: () => undefined,
  partnerPending: false,
  consumePartner: () => undefined,
};
const DemoContext = createContext<DemoValue>(OFF);

/** Mount inside AuthProvider. Outside a provider (tests, sign-in screen) everything is off. */
export function DemoProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const active = isDemoMode(DEMO_AVAILABLE, user?.email);
  const [override, setOverride] = useState<boolean | null>(null);
  const [partnerDone, setPartnerDone] = useState(false);
  const consumePartner = useCallback(() => setPartnerDone(true), []);

  // Back to the first step for the next presentation: Sarah is the first card again and the planner switch is back
  // on its default. Runs whenever the signed-in user changes (logout, or a new sign-in), so nothing carries over.
  const userId = user?.id;
  useEffect(() => {
    setOverride(null);
    setPartnerDone(false);
  }, [userId]);

  // Logging out of the demo account also wipes what it did on the server (swipes, matches, chats, quotas) while the
  // session is still valid, so the deck is complete again. Only registered for the demo account.
  useEffect(() => {
    if (!active) return;
    return registerLogoutHook(async () => {
      await demoApi.reset();
    });
  }, [active]);
  const value = useMemo<DemoValue>(
    () => ({
      available: DEMO_AVAILABLE,
      active,
      fakeAi: DEMO_AVAILABLE && (override ?? active),
      setFakeAi: setOverride,
      partnerPending: active && !partnerDone,
      consumePartner,
    }),
    [active, override, partnerDone, consumePartner],
  );
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export const useDemo = (): DemoValue => useContext(DemoContext);
