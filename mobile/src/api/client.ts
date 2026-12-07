import { API_URL } from "../config";
import { secureTokenStore } from "../auth/tokenStorage";
import { createApiClient } from "./createClient";

let sessionExpiredListener: (() => void) | undefined;
/** AuthProvider registers here so a rejected refresh token signs the user out. */
export const onSessionExpired = (fn: (() => void) | undefined) => {
  sessionExpiredListener = fn;
};

export const api = createApiClient({
  baseUrl: API_URL,
  store: secureTokenStore,
  onSessionExpired: () => sessionExpiredListener?.(),
});
export { ApiError, isApiError } from "./createClient";
