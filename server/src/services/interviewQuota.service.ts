import { INTERVIEWS_PER_DAY } from "@hackrift/shared";
import { InterviewQuota } from "../models";
import { makeDailyQuota } from "./dailyQuota";

const quota = makeDailyQuota(InterviewQuota, INTERVIEWS_PER_DAY);

/** Values-interview submissions: 2 per user per SGT day (see dailyQuota). */
export const getInterviewQuota = quota.get;
export const consumeInterview = quota.consume;
export const refundInterview = quota.refund;
