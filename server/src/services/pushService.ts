import { Expo, type ExpoPushMessage, type ExpoPushTicket } from "expo-server-sdk";
import { Types } from "mongoose";
import type { PushData } from "@hackrift/shared";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { User } from "../models";

export interface PushPayload {
  title: string;
  body: string;
  data: PushData;
}
export interface PushItem {
  userId: string;
  payload: PushPayload;
}

let expo: Expo | null = null;
const client = () =>
  (expo ??= new Expo(env.EXPO_ACCESS_TOKEN ? { accessToken: env.EXPO_ACCESS_TOKEN } : {}));

/** Test hook: forget the cached client. */
export const resetPushClient = () => {
  expo = null;
};

export const isValidPushToken = (token: unknown): token is string => Expo.isExpoPushToken(token);

/** Clears the token only if it is still the one that failed, so a freshly registered token is never wiped. */
async function clearToken(userId: string, token: string) {
  await User.updateOne({ _id: userId, pushToken: token }, { $unset: { pushToken: "" } });
}

/**
 * Stores the device token for this user. A token has one owner: any other account holding it (the previous user of a
 * shared phone) loses it first. The unique index backs this up; a lost race is retried once.
 */
export async function registerPushToken(userId: string, token: string): Promise<void> {
  const uid = new Types.ObjectId(userId);
  for (let attempt = 0; ; attempt++) {
    try {
      await User.updateMany({ pushToken: token, _id: { $ne: uid } }, { $unset: { pushToken: "" } });
      await User.updateOne({ _id: uid, deletedAt: null }, { $set: { pushToken: token } });
      return;
    } catch (err) {
      if ((err as { code?: number }).code !== 11000 || attempt >= 1) throw err;
    }
  }
}

/** Clears the user's token. With `onlyToken`, only if it is that token (the user's other device keeps its own). */
export async function clearPushToken(userId: string, onlyToken?: string): Promise<void> {
  await User.updateOne(
    { _id: userId, ...(onlyToken ? { pushToken: onlyToken } : {}) },
    { $unset: { pushToken: "" } },
  );
}

/**
 * Sends one notification per item to that user's device. NEVER throws: a push problem must not fail a swipe or a
 * chat message. Users without a token (or with a deleted account) are skipped. Tickets are logged, and a
 * DeviceNotRegistered ticket clears that token.
 */
export async function sendPush(items: PushItem[]): Promise<void> {
  try {
    if (!items.length) return;
    const users = await User.find({
      _id: { $in: items.map((i) => i.userId) },
      deletedAt: null,
      pushToken: { $type: "string" },
    })
      .select("+pushToken")
      .lean();
    const tokenOf = new Map(users.map((u) => [String(u._id), u.pushToken!]));

    const messages: ExpoPushMessage[] = [];
    const owners: { userId: string; token: string }[] = [];
    for (const item of items) {
      const token = tokenOf.get(item.userId);
      if (!token) continue;
      if (!isValidPushToken(token)) {
        logger.warn(
          { userId: item.userId },
          "stored push token is not a valid Expo token; clearing",
        );
        await clearToken(item.userId, token);
        continue;
      }
      messages.push({
        to: token,
        sound: "default",
        priority: "high",
        channelId: "default",
        title: item.payload.title,
        body: item.payload.body,
        data: item.payload.data,
      });
      owners.push({ userId: item.userId, token });
    }
    if (!messages.length) return;

    const sdk = client();
    let offset = 0;
    for (const chunk of sdk.chunkPushNotifications(messages)) {
      const chunkOwners = owners.slice(offset, offset + chunk.length);
      offset += chunk.length;
      let tickets: ExpoPushTicket[];
      try {
        tickets = await sdk.sendPushNotificationsAsync(chunk);
      } catch (err) {
        logger.error(
          { err: err instanceof Error ? err.message : String(err) },
          "expo push request failed",
        );
        continue;
      }
      for (const [i, ticket] of tickets.entries()) {
        const owner = chunkOwners[i];
        if (ticket.status === "ok") {
          logger.info({ userId: owner?.userId, ticketId: ticket.id }, "push ticket ok");
          continue;
        }
        logger.warn(
          { userId: owner?.userId, error: ticket.details?.error, message: ticket.message },
          "push ticket error",
        );
        if (ticket.details?.error === "DeviceNotRegistered" && owner) {
          await clearToken(owner.userId, owner.token);
        }
      }
    }
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "push send failed");
  }
}
