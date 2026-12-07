import { z } from "zod";

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}
