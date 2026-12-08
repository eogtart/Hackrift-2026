import { Router } from "express";
import {
  matchIdParamsSchema,
  messagesQuerySchema,
  type MatchesResponse,
  type MatchProfileResponse,
  type LabelChangedPayload,
  type MatchRemovedPayload,
  updateMatchLabelSchema,
  type UpdateMatchLabelInput,
  type UpdateMatchLabelResponse,
  type UnmatchResponse,
  type MessagesQuery,
} from "@hackrift/shared";
import { saveLabelChanged } from "../services/notification.service";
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

matchesRouter.patch(
  "/:matchId/label",
  validate({ params: matchIdParamsSchema, body: updateMatchLabelSchema }),
  asyncHandler(async (req, res) => {
    const { label } = req.body as UpdateMatchLabelInput;
    const { response, otherUserId, actorName } = await chat.updateLabel(
      req.userId!,
      String(req.params.matchId),
      label,
    );
    const newLabel = response.match.label;
    const io = getIo();
    const payload: LabelChangedPayload = {
      matchId: response.match.id,
      label: newLabel,
      updatedByName: actorName,
    };
    io?.to(userRoom(otherUserId)).emit("labelChanged", payload);
    // Nobody online to see the live event: keep it for the next launch (GET /notifications/unread).
    const online = (io?.sockets.adapter.rooms.get(userRoom(otherUserId))?.size ?? 0) > 0;
    if (!online) {
      await saveLabelChanged(
        otherUserId,
        response.match.id,
        `${actorName} changed your chat label to ${newLabel}.`,
      );
    }
    const out: UpdateMatchLabelResponse = response;
    res.json(out);
  }),
);
