import { Router } from "express";
import {
  matchIdParamsSchema,
  messagesQuerySchema,
  type MatchesResponse,
  type MatchProfileResponse,
  type MatchRemovedPayload,
  type UnmatchResponse,
  type MessagesQuery,
} from "@hackrift/shared";
import { getIo } from "../realtime/registry";
import { matchRoom, userRoom } from "../realtime/rooms";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import * as chat from "../services/chat.service";
import { asyncHandler } from "../utils/asyncHandler";

export const matchesRouter = Router();
matchesRouter.use(requireAuth);

matchesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const body: MatchesResponse = { matches: await chat.listMatches(req.userId!) };
    res.json(body);
  }),
);

matchesRouter.get(
  "/:matchId/messages",
  validate({ params: matchIdParamsSchema, query: messagesQuerySchema }),
  asyncHandler(async (req, res) => {
    // validate() replaced req.query with the parsed (coerced, defaulted) object.
    const query = req.query as unknown as MessagesQuery;
    res.json(await chat.getMessages(req.userId!, String(req.params.matchId), query));
  }),
);

matchesRouter.get(
  "/:matchId/profile",
  validate({ params: matchIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const body: MatchProfileResponse = await chat.getMatchProfile(
      req.userId!,
      String(req.params.matchId),
    );
    res.json(body);
  }),
);

matchesRouter.delete(
  "/:matchId",
  validate({ params: matchIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const { otherUserId, ...body } = await chat.unmatch(req.userId!, String(req.params.matchId));
    const io = getIo();
    const payload: MatchRemovedPayload = { matchId: body.matchId };
    io?.to(userRoom(otherUserId)).emit("matchRemoved", payload);
    io?.in(matchRoom(body.matchId)).socketsLeave(matchRoom(body.matchId)); // nobody keeps listening to a deleted chat
    const out: UnmatchResponse = body;
    res.json(out);
  }),
);
