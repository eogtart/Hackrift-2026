import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  MAX_PHOTOS,
  MAX_PHOTO_DATA_URI_LENGTH,
  photoUrlSchema,
  profileSchema,
  updateProfileSchema,
} from "@hackrift/shared";
import { app, bearer, profileBody, registerWithProfile, resetDb, startDb, stopDb } from "./helpers";

const PIXEL =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
const GOOD = [
  "https://i.pravatar.cc/400?img=49",
  "http://example.com/a.jpg",
  "https://images.unsplash.com/photo-1513097633097-329a3a64e0d4?w=600&h=600&fit=crop&auto=format",
  "https://cdn.example.com/u/12345/avatar", // no file extension
  "https://cdn.example.com/render?id=abc&sig=a%2Fb%3D#frag",
  PIXEL, // what the gallery picker stores
  "data:image/png;base64,iVBORw0KGgo=",
];
const BAD = [
  "javascript:alert(1)",
  "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
  "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
  "data:image/png;base64,not base64!",
  "data:image/png,rawtext",
  `data:image/jpeg;base64,${"A".repeat(MAX_PHOTO_DATA_URI_LENGTH)}`,
  "ftp://example.com/a.jpg",
  "file:///etc/passwd",
  "//example.com/a.jpg",
  "example.com/a.jpg",
  "not a url",
  "",
  `https://example.com/${"a".repeat(2100)}`,
];

describe("photo URL schema", () => {
  it.each(GOOD)("accepts %s", (u) => {
    expect(photoUrlSchema.safeParse(u).success).toBe(true);
  });
  it.each(BAD)("rejects %j", (u) => {
    expect(photoUrlSchema.safeParse(u).success).toBe(false);
  });
  it("profileSchema and updateProfileSchema use it, and cap the count at MAX_PHOTOS", () => {
    const base = profileBody() as Record<string, unknown>;
    expect(profileSchema.safeParse({ ...base, photos: GOOD.slice(0, MAX_PHOTOS) }).success).toBe(
      true,
    );
    expect(profileSchema.safeParse({ ...base, photos: ["ftp://x.test/a.jpg"] }).success).toBe(
      false,
    );
    expect(
      profileSchema.safeParse({ ...base, photos: Array(MAX_PHOTOS + 1).fill(GOOD[0]) }).success,
    ).toBe(false);
    expect(updateProfileSchema.safeParse({ photos: GOOD.slice(0, MAX_PHOTOS) }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ photos: ["javascript:alert(1)"] }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ photos: [] }).success).toBe(true); // zero photos is allowed
    expect(profileSchema.safeParse({ ...base, photos: [] }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ photos: [PIXEL, GOOD[0]] }).success).toBe(true);
  });
});

describe("photo URLs over the API", () => {
  beforeAll(startDb);
  afterAll(stopDb);
  beforeEach(resetDb);

  it("POST /profile and PUT /profile/me store CDN links without extensions and refuse non-http(s)", async () => {
    const { tokens } = await registerWithProfile({ photos: [GOOD[3]] });
    const put = (photos: string[]) =>
      request(app).put("/api/v1/profile/me").set(bearer(tokens.accessToken)).send({ photos });
    const ok = await put([GOOD[3]!, GOOD[2]!]);
    expect(ok.status).toBe(200);
    expect(ok.body.profile.photos).toEqual([GOOD[3], GOOD[2]]);
    for (const bad of ["javascript:alert(1)", "ftp://x.test/a.jpg", "data:text/html;base64,PGI+"]) {
      expect((await put([GOOD[3]!, bad])).status, bad).toBe(400);
    }
    // a gallery photo (data URI) round-trips unchanged; a data:text/html "photo" is refused
    const big = `data:image/jpeg;base64,${"QUJD".repeat(250_000)}`; // ~1 MB: ten times the old 100kb body limit
    const withBig = await put([big, GOOD[0]!]);
    expect(withBig.status).toBe(200);
    expect(withBig.body.profile.photos).toEqual([big, GOOD[0]]);
    expect((await put(["data:text/html;base64,PGI+PC9iPg=="])).status).toBe(400);
    expect((await put([])).status).toBe(200);
    const created = await request(app)
      .post("/api/v1/profile")
      .set(bearer((await registerWithProfile({}, undefined)).tokens.accessToken))
      .send(profileBody({ photos: ["file:///etc/passwd"] }));
    expect(created.status).toBe(400);
  });
});
