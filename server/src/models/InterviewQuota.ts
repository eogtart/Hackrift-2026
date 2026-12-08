import { model } from "mongoose";
import { dailyQuotaSchema } from "./RecommendQuota";

/** Values-interview submissions per day. */
export const InterviewQuota = model("InterviewQuota", dailyQuotaSchema());
