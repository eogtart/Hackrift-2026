import { EMPTY_FILTERS, deckQueryString, type SwipeFilters } from "../swipe/filterLogic";
import type {
  AuthResponse,
  MatchesResponse,
  MatchProfileResponse,
  UnmatchResponse,
  UnreadNotificationsResponse,
  UpdateMatchLabelResponse,
  InterviewQuestionsResponse,
  InterviewStatusResponse,
  InterviewSubmission,
  InterviewSubmitResponse,
  MessagesPage,
  Mode,
  DeckResponse,
  LoginInput,
  ProfileDto,
  ProfileFormInput,
  UpdateProfileInput,
  RecommendHistoryResponse,
  RecommendQuotaStatus,
  RecommendResponse,
  RegisterInput,
  SwipeInput,
  SwipeQuotaStatus,
  SwipeResponse,
} from "@hackrift/shared";
import { api, isApiError } from "./client";

export interface MeResponse {
  user: { id: string; email: string; emailVerified: boolean };
}

export const authApi = {
  register: (input: RegisterInput) =>
    api.post<AuthResponse>("/auth/register", input, { auth: false }),
  login: (input: LoginInput) => api.post<AuthResponse>("/auth/login", input, { auth: false }),
  logout: (refreshToken: string) =>
    api.post<void>("/auth/logout", { refreshToken }, { auth: false }),
  me: () => api.get<MeResponse>("/me"),
};

export const profileApi = {
  /** null when the user has not created a profile yet. */
  async get(): Promise<ProfileDto | null> {
    try {
      return (await api.get<{ profile: ProfileDto }>("/profile/me")).profile;
    } catch (e) {
      if (isApiError(e) && e.status === 404) return null;
      throw e;
    }
  },
  /** Input type, not output: the form holds strings/optional fields that the server schema normalises. */
  save: async (input: ProfileFormInput) =>
    (await api.post<{ profile: ProfileDto }>("/profile", input)).profile,
  /** Partial edit of bio / interests / photos (the only fields the server lets you change). */
  update: async (patch: UpdateProfileInput) =>
    (await api.put<{ profile: ProfileDto }>("/profile/me", patch)).profile,
};

export const swipeApi = {
  /** The deck for my current mode, narrowed by the Swipe filters when any are on. */
  deck: (reset = false, filters: SwipeFilters = EMPTY_FILTERS) =>
    api.get<DeckResponse>(`/swipes/deck${deckQueryString(filters, reset)}`),
  swipe: (input: SwipeInput) => api.post<SwipeResponse>("/swipes", input),
  quota: () => api.get<SwipeQuotaStatus>("/swipes/quota"),
};

export const matchApi = {
  list: async () => (await api.get<MatchesResponse>("/matches")).matches,
  messages: (matchId: string, before?: string) =>
    api.get<MessagesPage>(
      `/matches/${matchId}/messages${before ? `?before=${encodeURIComponent(before)}` : ""}`,
    ),
  updateLabel: (matchId: string, label: string) =>
    api.request<UpdateMatchLabelResponse>(`/matches/${matchId}/label`, {
      method: "PATCH",
      body: { label },
    }),
  unmatch: (matchId: string) => api.delete<UnmatchResponse>(`/matches/${matchId}`),
  profile: (matchId: string) => api.get<MatchProfileResponse>(`/matches/${matchId}/profile`),
};

export const notificationApi = {
  /** What happened while the app was closed. The server marks them read, so call this once per launch / foreground. */
  unread: () => api.get<UnreadNotificationsResponse>("/notifications/unread"),
};

export const recommendApi = {
  ask: (prompt: string) => api.post<RecommendResponse>("/recommend", { prompt }),
  quota: () => api.get<RecommendQuotaStatus>("/recommend/quota"),
  history: () => api.get<RecommendHistoryResponse>("/recommend/history"),
};

export const demoApi = {
  /** Demo account only (403 for anyone else): clears its swipes, matches, chats, quotas and planner history. */
  reset: () =>
    api.post<{ reset: { matches: number; messages: number; swipes: number } }>("/demo/reset"),
  /** Demo account only: creates the real chat with Sarah (with her welcome message) after the demo swipe. */
  match: () => api.post<{ matchId: string; mode: Mode }>("/demo/match"),
};

export const pushApi = {
  register: (token: string) => api.post<void>("/users/push-token", { token }),
  /** With a token, only that device's registration is removed. */
  clear: (token?: string) =>
    api.request<void>("/users/push-token", {
      method: "DELETE",
      body: token ? { token } : undefined,
    }),
};

export const interviewApi = {
  questions: () => api.get<InterviewQuestionsResponse>("/interview/questions"),
  status: () => api.get<InterviewStatusResponse>("/interview/me"),
  /** The AI call can take up to a minute. */
  submit: (input: InterviewSubmission) =>
    api.post<InterviewSubmitResponse>("/interview/submit", input),
};

export const accountApi = {
  /** PDPA erasure: soft-deletes and anonymises the account. Throws on failure; the caller must not sign out then. */
  delete: () => api.request<void>("/me", { method: "DELETE" }),
};
