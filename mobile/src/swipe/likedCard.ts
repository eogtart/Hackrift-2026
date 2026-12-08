import type { DeckCard, SwipeInput } from "@hackrift/shared";

/**
 * What a swipe on the top card does. A card the user already liked ("You already liked them") is reviewed, not
 * re-swiped: right keeps the like locally (no request, no quota), left asks for confirmation before removing it.
 */
export type CardSwipeAction = "send" | "keep-like" | "confirm-remove-like";

export const cardSwipeAction = (
  card: Pick<DeckCard, "alreadyLiked">,
  direction: SwipeInput["direction"],
): CardSwipeAction =>
  !card.alreadyLiked ? "send" : direction === "right" ? "keep-like" : "confirm-remove-like";

export const removeLikeDialog = (name: string) => ({
  title: "Remove Like?",
  message: `Are you sure you want to remove your like from ${name}?`,
});
