import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { createApp } from "../src/app";
import { User } from "../src/models";

let mongod: MongoMemoryServer | undefined;

export async function startDb() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await mongoose.syncIndexes(); // unique/TTL indexes must exist for the tests to mean anything
}
export async function stopDb() {
  await mongoose.disconnect();
  await mongod?.stop();
}
export async function resetDb() {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}

export const app = createApp();
export const PASSWORD = "correct-horse-battery";
let n = 0;
export const uniqueEmail = () => `user${++n}-${Date.now()}@example.com`;

export async function registerUser(email = uniqueEmail()) {
  const res = await request(app)
    .post("/api/v1/auth/register")
    .send({ email, password: PASSWORD, pdpaConsent: true });
  return { res, email, userId: res.body.user?.id as string, tokens: res.body.tokens };
}
/** Create a bare user directly (no HTTP), for use as swipe targets etc. */
export const seedUser = (email = uniqueEmail()) =>
  User.create({
    email,
    passwordHash: "x",
    pdpaConsentAt: new Date(),
    pdpaConsentVersion: "test",
  });
export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
export const expiredAccessToken = (userId: string) =>
  jwt.sign({ sub: userId, typ: "access" }, process.env.JWT_ACCESS_SECRET!, { expiresIn: -10 });
