import request from "supertest";
import { ZodError } from "zod"; // the SAME specifier src/middleware/error.ts uses
import { registerSchema } from "@hackrift/shared"; // compiled CJS package that has its own `require("zod")`
import { describe, expect, it } from "vitest";
import { app } from "./helpers";

/**
 * Regression: zod ships separate ESM and CJS builds. If the server and @hackrift/shared end up on different
 * builds, errors thrown by shared schemas are not `instanceof` the server's ZodError, the error handler misses
 * them, and clients get 500 instead of 400. vitest.config.mts pins one entry point to prevent that.
 */
describe("single zod instance across server and @hackrift/shared", () => {
  it("an error thrown by a shared schema is instanceof the server's ZodError", () => {
    const result = registerSchema.safeParse({ email: "nope" });
    expect(result.success).toBe(false);
    expect(result.error).toBeInstanceOf(ZodError);
    expect(() => registerSchema.parse({})).toThrow(ZodError);
  });

  it("the API turns a shared-schema validation failure into a 400 with the standard error shape", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({ email: "nope" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: expect.arrayContaining([
          expect.objectContaining({ path: "email", message: expect.any(String) }),
        ]),
      },
    });
  });
});
