import { RECOMMENDS_PER_DAY } from "@hackrift/shared";
import { RecommendQuota } from "../models";
import { makeDailyQuota } from "./dailyQuota";

const quota = makeDailyQuota(RecommendQuota, RECOMMENDS_PER_DAY);

/** AI date-planner requests: 5 per user per SGT day (see dailyQuota). */
export const getRecommendQuota = quota.get;
export const consumeRecommend = quota.consume;
export const refundRecommend = quota.refund;
