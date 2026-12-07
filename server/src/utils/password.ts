import argon2 from "argon2";

const OPTS: argon2.Options = { type: argon2.argon2id };

export const hashPassword = (plain: string) => argon2.hash(plain, OPTS);

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;
/** Verify against a dummy hash so unknown-email logins take similar time. */
export async function burnPasswordCheck(plain: string): Promise<void> {
  dummyHash ??= argon2.hash("dummy-password-for-timing", OPTS);
  await verifyPassword(await dummyHash, plain);
}
