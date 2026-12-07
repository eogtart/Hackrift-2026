import type { ValuesInterviewService, ValuesInterviewState } from "@hackrift/shared";

const notImplemented = (): never => {
  throw new Error("ValuesInterviewService is not implemented (Phase 2)");
};

/** Phase 2 placeholder. Interview/prompt logic intentionally not implemented yet. */
export class StubValuesInterviewService implements ValuesInterviewService {
  async start(_userId: string): Promise<ValuesInterviewState> {
    return notImplemented();
  }
  async respond(_userId: string, _message: string): Promise<ValuesInterviewState> {
    return notImplemented();
  }
  async complete(_userId: string): Promise<ValuesInterviewState> {
    return notImplemented();
  }
  async getState(_userId: string): Promise<ValuesInterviewState | null> {
    return notImplemented();
  }
}

export const valuesInterviewService: ValuesInterviewService = new StubValuesInterviewService();
