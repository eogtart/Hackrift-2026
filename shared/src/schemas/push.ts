import { z } from "zod";
import { MODES } from "../constants";

/** Expo push tokens look like ExponentPushToken[xxxx]; the server also checks Expo.isExpoPushToken. */
const token = z.string().trim().min(1).max(200);

export const pushTokenSchema = z.object({ token });
export type PushTokenInput = z.infer<typeof pushTokenSchema>;

/** DELETE body is optional. With a token, only that device's token is cleared (a user's other phone is left alone). */
export const clearPushTokenSchema = z.object({ token: token.optional() }).optional().default({});

export const PUSH_TYPES = ["match", "chat"] as const;
export type PushType = (typeof PUSH_TYPES)[number];

/** The `data` payload of every push we send. The app re-validates it: notification data is untrusted input. */
export const pushDataSchema = z.object({
  type: z.enum(PUSH_TYPES),
  matchId: z.string().regex(/^[a-f0-9]{24}$/i),
  /** The match's mode, so a tap can open the chat in the right colours. Absent on notifications sent before modes. */
  mode: z.enum(MODES).optional(),
});
export type PushData = z.infer<typeof pushDataSchema>;
