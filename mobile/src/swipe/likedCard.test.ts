import { describe, expect, it } from "vitest";
import { cardSwipeAction, removeLikeDialog } from "./likedCard";

describe("swiping a card the user already liked", () => {
  it("right keeps the like locally (no request), left asks to confirm removal", () => {
    expect(cardSwipeAction({ alreadyLiked: true }, "right")).toBe("keep-like");
    expect(cardSwipeAction({ alreadyLiked: true }, "left")).toBe("confirm-remove-like");
  });
  it("a normal card always sends the swipe", () => {
    expect(cardSwipeAction({ alreadyLiked: false }, "right")).toBe("send");
    expect(cardSwipeAction({ alreadyLiked: false }, "left")).toBe("send");
  });
  it("names the person in the confirmation", () => {
    expect(removeLikeDialog("Bea")).toEqual({
      title: "Remove Like?",
      message: "Are you sure you want to remove your like from Bea?",
    });
  });
});
