/**
 * Contracts for Phase 2 (AI values interview) and Phase 3 (AI place recommender).
 * Interfaces only: implementations live in server/src/services.
 */

// ---------- Phase 2: values interview ----------
export type InterviewStatus = "not_started" | "in_progress" | "completed";

export interface InterviewTurn {
  role: "assistant" | "user";
  content: string;
  at: string; // ISO
}

export interface ValueDimensionScore {
  /** e.g. "family", "ambition", "adventure"; taxonomy decided in Phase 2. */
  dimension: string;
  /** Normalised 0..1. */
  score: number;
  confidence: number;
}

export interface ValuesInterviewState {
  userId: string;
  status: InterviewStatus;
  transcript: InterviewTurn[];
  dimensions: ValueDimensionScore[];
  summary?: string;
}

export interface ValuesInterviewService {
  start(userId: string): Promise<ValuesInterviewState>;
  /** Submit the user's answer; returns updated state including the next assistant turn. */
  respond(userId: string, message: string): Promise<ValuesInterviewState>;
  /** Finalise the interview and persist the derived ValuesProfile. */
  complete(userId: string): Promise<ValuesInterviewState>;
  getState(userId: string): Promise<ValuesInterviewState | null>;
}

// ---------- Phase 3: place recommender ----------
export type PlaceCategory = "cafe" | "restaurant" | "activity" | "outdoor" | "dessert" | "other";

export interface PlaceSuggestion {
  name: string;
  address: string;
  category: PlaceCategory;
  lat?: number;
  lng?: number;
  externalId?: string;
  rationale: string;
}

export interface PlaceRecommendationRequest {
  matchId: string;
  /** Optional constraints, e.g. area ("Bugis"), budget, time of day. */
  area?: string;
  budget?: "low" | "medium" | "high";
  limit?: number;
}

export interface PlaceRecommenderService {
  recommend(req: PlaceRecommendationRequest): Promise<PlaceSuggestion[]>;
  getForMatch(matchId: string): Promise<PlaceSuggestion[] | null>;
}
