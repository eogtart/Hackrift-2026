/* Quota verification against the real Mongo in MONGODB_URI, in-process via supertest.
 * Seeds throwaway users, exercises the HTTP swipe route, mocks the clock, cleans up. */
import "./silence-logs";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app";
import { connectDb } from "../src/config/db";
import { Profile, Swipe, SwipeQuota, User } from "../src/models";
import { signAccessToken } from "../src/utils/jwt";
import { setClock } from "../src/utils/clock";
import { nextResetSGT } from "../src/utils/sgtTime";

const failures: string[] = [];
function assert(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` (${detail})` : ""}`);
  if (!ok) failures.push(name);
}

async function main() {
  await connectDb();
  const app = createApp();
  const tag = `quota-test-${Date.now()}`;
  const mk = (i: number) =>
    User.create({
      email: `${tag}-${i}@example.com`,
      passwordHash: "x",
      pdpaConsentAt: new Date(),
      pdpaConsentVersion: "test",
    });
  const users = await Promise.all([0, 1, 2, 3, 4, 5].map(mk));
  await Profile.insertMany(
    users.map((u, i) => ({
      userId: u._id,
      displayName: `Quota ${i}`,
      birthDate: new Date("2003-05-01"),
      gender: i === 0 ? "male" : "female",
      interestedIn: i === 0 ? ["female"] : ["male"],
      university: "NUS",
      photos: [`https://picsum.photos/seed/quota${i}/400`],
    })),
  );
  const [swiper, ...targets] = users;
  const auth = { Authorization: `Bearer ${signAccessToken(String(swiper._id))}` };
  const swipe = (i: number) =>
    request(app)
      .post("/api/v1/swipes")
      .set(auth)
      .send({ targetUserId: String(targets[i]._id), direction: "right" });

  try {
    for (let i = 0; i < 3; i++) {
      const r = await swipe(i);
      assert(`swipe ${i + 1}/3 succeeds`, r.status === 201, `status ${r.status}`);
    }
    const blocked = await swipe(3);
    assert("4th swipe -> 429", blocked.status === 429, `status ${blocked.status}`);
    assert("429 body carries resetsAt", Boolean(blocked.body?.error?.details?.resetsAt));

    const reset = nextResetSGT();
    assert(
      "reset instant is Monday 00:00 SGT",
      reset.toISOString().endsWith("T16:00:00.000Z") &&
        new Date(reset.getTime() + 8 * 3600e3).getUTCDay() === 1,
      reset.toISOString(),
    );

    setClock(new Date(reset.getTime() - 1)); // Sunday 23:59:59.999 SGT
    assert("still blocked 1ms before reset", (await swipe(3)).status === 429);

    setClock(reset); // Monday 00:00:00.000 SGT
    const q = await request(app).get("/api/v1/swipes/quota").set(auth);
    assert(
      "quota computed on read: used=0 at the boundary, no job ran",
      q.body.used === 0 && q.body.remaining === 3,
    );
    assert("swipe succeeds after reset", (await swipe(3)).status === 201);
  } finally {
    setClock(null);
    const ids = users.map((u) => u._id);
    await Swipe.deleteMany({ swiperId: { $in: ids } });
    await Profile.deleteMany({ userId: { $in: ids } });
    await SwipeQuota.deleteMany({ userId: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids } });
    await mongoose.disconnect();
  }
  console.log(failures.length ? `\nFAILED: ${failures.join("; ")}` : "\nALL QUOTA CHECKS PASSED");
  process.exit(failures.length ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
