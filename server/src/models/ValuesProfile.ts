import { Schema, model } from "mongoose";
import { INTERVIEW_ANSWER_MAX, INTERVIEW_QUESTION_IDS } from "@hackrift/shared";

const trait = { type: Number, min: 1, max: 100 };

const answerSchema = new Schema(
  {
    questionId: { type: String, enum: INTERVIEW_QUESTION_IDS, required: true },
    answer: { type: String, required: true, maxlength: INTERVIEW_ANSWER_MAX },
  },
  { _id: false },
);

/** Result of the AI values interview: five 1-100 trait scores, a short summary and the answers they came from. */
const valuesProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    status: { type: String, enum: ["pending", "completed"], default: "pending" },
    traits: {
      type: new Schema(
        {
          family: trait,
          ambition: trait,
          openness: trait,
          adventurousness: trait,
          stability: trait,
        },
        { _id: false },
      ),
    },
    interviewSummary: String,
    /** Free text the user wrote (personal data): exported and deleted with the account. */
    answers: { type: [answerSchema], default: [] },
    completedAt: Date,
  },
  { timestamps: true }, // createdAt, updatedAt
);
valuesProfileSchema.index({ status: 1 });

export const ValuesProfile = model("ValuesProfile", valuesProfileSchema);
