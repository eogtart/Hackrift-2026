import type {
  PlaceRecommendationRequest,
  PlaceRecommenderService,
  PlaceSuggestion,
} from "@hackrift/shared";

const notImplemented = (): never => {
  throw new Error("PlaceRecommenderService is not implemented (Phase 3)");
};

/** Phase 3 placeholder. Recommender/prompt logic intentionally not implemented yet. */
export class StubPlaceRecommenderService implements PlaceRecommenderService {
  async recommend(_req: PlaceRecommendationRequest): Promise<PlaceSuggestion[]> {
    return notImplemented();
  }
  async getForMatch(_matchId: string): Promise<PlaceSuggestion[] | null> {
    return notImplemented();
  }
}

export const placeRecommenderService: PlaceRecommenderService = new StubPlaceRecommenderService();
