import request from "supertest";
import { Types } from "mongoose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_PHOTOS } from "@hackrift/shared";
import {
  Match,
  PlaceRecommendation,
  Profile,
  RefreshToken,
  User,
  ValuesProfile,
} from "../src/models";
import { deleteAccount } from "../src/services/account.service";
import {
  app,
  bearer,
  registerWithProfile,
  resetDb,
  seedProfiledUser,
  startDb,
  stopDb,
} from "./helpers";
import {
  closeAllSockets,
  connect,
  makeMatch,
  recorder,
  sleep,
  startChatServer,
  tokenFor,
  type TestServer,
} from "./chatHelpers";

let server: TestServer;
beforeAll(async () => {
  await startDb();
  server = await startChatServer();
});
afterAll(async () => {
  closeAllSockets();
  await server.close();
  await stopDb();
});
beforeEach(resetDb);
afterEach(closeAllSockets);

const put = (token: string, body: unknown) =>
  request(app)
    .put("/api/v1/profile/me")
    .set(bearer(token))
    .send(body as object);
const get = (token: string) => request(app).get("/api/v1/profile/me").set(bearer(token));

describe("PUT /profile/me: partial edits", () => {
  it("changes only the fields sent and returns the updated profile", async () => {
    const { tokens } = await registerWithProfile();
    const res = await put(tokens.accessToken, { bio: "Now into bouldering" });
    expect(res.status).toBe(200);
    expect(res.body.profile).toMatchObject({
      bio: "Now into bouldering",
      displayName: "Ann", // untouched
      interests: ["Coffee", "Hiking"],
      photos: ["https://picsum.photos/seed/ann/400"],
      university: "NUS",
      gender: "female",
    });
    expect((await get(tokens.accessToken)).body.profile).toEqual(res.body.profile); // persisted, not just echoed
  });

  it("edits displayName and interestedIn, and they persist", async () => {
    const { tokens } = await registerWithProfile();
    const res = await put(tokens.accessToken, {
      displayName: "  Annabel Tan  ",
      interestedIn: ["male", "female"],
    });
    expect(res.status).toBe(200);
    expect(res.body.profile).toMatchObject({
      displayName: "Annabel Tan", // trimmed by the schema
      interestedIn: ["male", "female"],
      bio: "Coffee and climbing.", // untouched
      gender: "female",
    });
    const stored = await Profile.findOne({ userId: res.body.profile.userId }).lean();
    expect(stored).toMatchObject({ displayName: "Annabel Tan", interestedIn: ["male", "female"] });
    expect((await get(tokens.accessToken)).body.profile).toEqual(res.body.profile);
  });

  it("changing interestedIn changes who is on the deck", async () => {
    const { tokens } = await registerWithProfile({
      mode: "dating", // gender preference only filters the deck in dating mode
      gender: "male",
      interestedIn: ["female"],
    });
    await seedProfiledUser({
      mode: "dating",
      gender: "female",
      interestedIn: ["male"],
      displayName: "Bea",
    });
    const deck = () => request(app).get("/api/v1/swipes/deck").set(bearer(tokens.accessToken));
    expect((await deck()).body.deck.map((c: { displayName: string }) => c.displayName)).toEqual([
      "Bea",
    ]);
    await put(tokens.accessToken, { interestedIn: ["male"] });
    expect((await deck()).body.deck).toEqual([]);
  });

  it("requires a valid, non-empty interestedIn and a non-blank displayName", async () => {
    const { tokens } = await registerWithProfile();
    for (const bad of [
      { interestedIn: [] },
      { interestedIn: ["robot"] },
      { interestedIn: "male" },
      { displayName: "" },
      { displayName: "   " },
    ]) {
      expect((await put(tokens.accessToken, bad)).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await get(tokens.accessToken)).body.profile).toMatchObject({
      displayName: "Ann",
      interestedIn: ["male"],
    });
  });

  it("edits all five editable fields at once", async () => {
    const { tokens } = await registerWithProfile();
    const body = {
      displayName: "Annabel",
      interestedIn: ["female"],
      bio: "Hi",
      interests: ["Gaming", "Music"],
      photos: ["https://picsum.photos/seed/a/400", "https://picsum.photos/seed/b/400"],
    };
    const res = await put(tokens.accessToken, body);
    expect(res.status).toBe(200);
    expect(res.body.profile).toMatchObject(body);
    expect(res.body.profile.profileComplete).toBe(true);
  });

  it("can clear the bio and the interests", async () => {
    const { tokens } = await registerWithProfile();
    const res = await put(tokens.accessToken, { bio: "", interests: [] });
    expect(res.status).toBe(200);
    expect(res.body.profile.bio).toBeUndefined();
    expect(res.body.profile.interests).toEqual([]);
  });

  it("allows removing every photo: the profile then has none and stays complete", async () => {
    const { tokens } = await registerWithProfile();
    const res = await put(tokens.accessToken, { photos: [], bio: "No photos yet" });
    expect(res.status).toBe(200);
    const after = (await get(tokens.accessToken)).body.profile;
    expect(after.photos).toEqual([]);
    expect(after.bio).toBe("No photos yet");
    expect(after.profileComplete).toBe(true);
  });

  it("validates each editable field", async () => {
    const { tokens } = await registerWithProfile();
    const tooMany = Array.from(
      { length: MAX_PHOTOS + 1 },
      (_, i) => `https://picsum.photos/seed/${i}/400`,
    );
    for (const bad of [
      { photos: ["not a url"] },
      { photos: tooMany },
      { displayName: "   " },
      { displayName: "x".repeat(51) },
      { bio: "x".repeat(501) },
      { interests: Array.from({ length: 50 }, (_, i) => `i${i}`) },
      { interests: [""] },
    ]) {
      expect((await put(tokens.accessToken, bad)).status, JSON.stringify(bad).slice(0, 60)).toBe(
        400,
      );
    }
  });

  it("refuses locked fields instead of silently ignoring them", async () => {
    const { tokens } = await registerWithProfile();
    const before = (await get(tokens.accessToken)).body.profile;
    for (const locked of [
      { gender: "male" },
      { birthDate: "2001-01-01" },
      { university: "NTU" },
      { course: "Law" },
      { yearOfStudy: 3 },
      { bio: "ok", gender: "male" }, // a locked field next to a valid one must not slip through
      { displayName: "New", university: "NTU" },
      { interestedIn: ["female"], birthDate: "2001-01-01" },
    ]) {
      const res = await put(tokens.accessToken, locked);
      expect(res.status, JSON.stringify(locked)).toBe(400);
    }
    expect((await get(tokens.accessToken)).body.profile).toEqual(before);
  });

  it("rejects an empty body and unauthenticated calls, and needs an existing profile", async () => {
    const { tokens } = await registerWithProfile();
    expect((await put(tokens.accessToken, {})).status).toBe(400);
    expect((await request(app).put("/api/v1/profile/me").send({ bio: "x" })).status).toBe(401);
    const fresh = await request(app).post("/api/v1/auth/register").send({
      email: "noprofile@example.com",
      password: "correct-horse-battery",
      pdpaConsent: true,
    });
    expect((await put(fresh.body.tokens.accessToken, { bio: "x" })).status).toBe(404);
  });

  it("cannot edit someone else's profile: it always acts on the caller", async () => {
    const a = await registerWithProfile({ displayName: "Ann" });
    const b = await registerWithProfile({ displayName: "Bob" });
    await put(a.tokens.accessToken, { bio: "only for Ann" });
    expect((await get(a.tokens.accessToken)).body.profile.bio).toBe("only for Ann");
    expect((await get(b.tokens.accessToken)).body.profile.bio).toBe("Coffee and climbing.");
  });
});

describe("DELETE /me: PDPA cascade", () => {
  async function setup() {
    const reg = await registerWithProfile();
    const uid = new Types.ObjectId(reg.userId);
    await User.updateOne(
      { _id: uid },
      { $set: { pushToken: "ExponentPushToken[abcdefghijklmnop]" } },
    );
    await ValuesProfile.create({
      userId: uid,
      status: "completed",
      traits: { family: 50, ambition: 50, openness: 50, adventurousness: 50, stability: 50 },
      interviewSummary: "Balanced.",
    });
    await PlaceRecommendation.create({
      userId: uid,
      prompt: "a quiet cafe near my place",
      places: [],
    });
    const partner = await seedProfiledUser({
      gender: "male",
      interestedIn: ["female"],
      displayName: "Pat",
    });
    const partnerId = String(partner._id);
    const match = await makeMatch(uid, partner._id);
    return { reg, uid, partnerId, match };
  }

  it("clears the push token, tokens, values profile and saved prompts, and the profile", async () => {
    const { reg, uid } = await setup();
    expect(await RefreshToken.countDocuments({ userId: uid })).toBeGreaterThan(0);
    expect((await User.findById(uid).select("+pushToken").lean())?.pushToken).toBeTruthy();

    const res = await request(app).delete("/api/v1/me").set(bearer(reg.tokens.accessToken));
    expect(res.status).toBe(204);

    const user = await User.findById(uid).select("+pushToken").lean();
    expect(user?.pushToken).toBeUndefined();
    expect(user?.deletedAt).toBeInstanceOf(Date);
    expect(await RefreshToken.countDocuments({ userId: uid })).toBe(0);
    expect(await ValuesProfile.countDocuments({ userId: uid })).toBe(0);
    expect(await PlaceRecommendation.countDocuments({ userId: uid })).toBe(0);
    expect(await Profile.countDocuments({ userId: uid })).toBe(0);
  });

  it("frees the push token so the next owner of that device can register it", async () => {
    const { reg } = await setup();
    await request(app).delete("/api/v1/me").set(bearer(reg.tokens.accessToken));
    const other = await registerWithProfile({}, "next@example.com");
    const res = await request(app)
      .post("/api/v1/users/push-token")
      .set(bearer(other.tokens.accessToken))
      .send({ token: "ExponentPushToken[abcdefghijklmnop]" });
    expect(res.status).toBe(204);
  });

  it("tells the match partner (and only them) with matchRemoved { matchId }", async () => {
    const { reg, partnerId, match } = await setup();
    const bystander = await seedProfiledUser({ gender: "male", interestedIn: ["female"] });
    const partnerSocket = await connect(server.port, tokenFor(partnerId));
    const partnerPhone = await connect(server.port, tokenFor(partnerId)); // a second device
    const bystanderSocket = await connect(server.port, tokenFor(String(bystander._id)));
    const onPartner = recorder<{ matchId: string }>(partnerSocket, "matchRemoved");
    const onPhone = recorder<{ matchId: string }>(partnerPhone, "matchRemoved");
    const onBystander = recorder(bystanderSocket, "matchRemoved");

    await request(app).delete("/api/v1/me").set(bearer(reg.tokens.accessToken));
    await sleep(250);

    expect(onPartner).toEqual([{ matchId: match.id }]);
    expect(onPhone).toEqual([{ matchId: match.id }]);
    expect(onBystander).toHaveLength(0);
    expect((await Match.findById(match._id).lean())?.status).toBe("unmatched");
  });

  it("announces every live match once, and not matches that were already over", async () => {
    const { reg, uid, match } = await setup();
    const second = await seedProfiledUser({ gender: "male", interestedIn: ["female"] });
    const third = await seedProfiledUser({ gender: "male", interestedIn: ["female"] });
    const live2 = await makeMatch(uid, second._id);
    await makeMatch(uid, third._id, "unmatched");
    const s2 = await connect(server.port, tokenFor(String(second._id)));
    const s3 = await connect(server.port, tokenFor(String(third._id)));
    const on2 = recorder<{ matchId: string }>(s2, "matchRemoved");
    const on3 = recorder(s3, "matchRemoved");

    await request(app).delete("/api/v1/me").set(bearer(reg.tokens.accessToken));
    await sleep(250);
    expect(on2).toEqual([{ matchId: live2.id }]);
    expect(on3).toHaveLength(0);
    expect(match.id).not.toBe(live2.id);
  });

  it("is idempotent: deleting again does not announce again", async () => {
    const { uid, partnerId, match } = await setup();
    const s = await connect(server.port, tokenFor(partnerId));
    const on = recorder<{ matchId: string }>(s, "matchRemoved");
    await deleteAccount(String(uid));
    await deleteAccount(String(uid));
    await sleep(250);
    expect(on).toEqual([{ matchId: match.id }]);
  });
});
