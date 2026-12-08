import { describe, expect, it } from "vitest";
import { createMatchGate, parseNewMatch } from "./matchLogic";

const ID = "6b16e1d2b57211d15f380754";
const UID = "6b16e1d2b57211d15f380770";
const valid = {
  matchId: ID,
  mode: "dating" as const,
  partner: { userId: UID, displayName: "Bea", photo: "https://x/b.jpg", university: "SMU" },
};

describe("parseNewMatch", () => {
  it("accepts the server payload, with or without the optional fields", () => {
    expect(parseNewMatch(valid)).toEqual(valid);
    expect(
      parseNewMatch({ matchId: ID, mode: "friends", partner: { userId: UID, displayName: "Bea" } }),
    ).toEqual({
      matchId: ID,
      mode: "friends",
      partner: { userId: UID, displayName: "Bea" },
    });
  });
  it("rejects anything malformed instead of showing a broken modal", () => {
    for (const bad of [
      null,
      undefined,
      "match",
      {},
      { matchId: ID },
      { matchId: ID, partner: valid.partner }, // no mode
      { ...valid, mode: "buddies" },
      { matchId: "../x", partner: valid.partner },
      { matchId: ID, partner: { userId: "nope", displayName: "Bea" } },
      { matchId: ID, partner: { userId: UID, displayName: "" } },
      { matchId: ID, partner: { userId: UID, displayName: "Bea", university: "HOGWARTS" } },
    ])
      expect(parseNewMatch(bad), JSON.stringify(bad)).toBeNull();
  });
});

describe("createMatchGate", () => {
  it("lets a match through once, whichever path (swipe response or socket event) arrives first", () => {
    const gate = createMatchGate();
    expect(gate.claim(ID)).toBe(true);
    expect(gate.claim(ID)).toBe(false);
    expect(gate.claim("6b16e1d2b57211d15f380799")).toBe(true); // a different match is a different modal
  });
  it("cannot de-duplicate a match without an id, so it always shows", () => {
    const gate = createMatchGate();
    expect(gate.claim(null)).toBe(true);
    expect(gate.claim(null)).toBe(true);
  });
  it("gates are independent (a new session starts clean)", () => {
    const a = createMatchGate();
    const b = createMatchGate();
    a.claim(ID);
    expect(b.claim(ID)).toBe(true);
  });
});
