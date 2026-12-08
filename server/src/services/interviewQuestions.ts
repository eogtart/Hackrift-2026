import type { InterviewQuestion } from "@hackrift/shared";

/**
 * The five curated, scenario-based questions, in order. The ids are fixed (validated by the submission schema); the
 * wording can change without an app release because the app fetches it from GET /interview/questions.
 */
export const INTERVIEW_QUESTIONS: readonly InterviewQuestion[] = [
  {
    id: "family",
    text: "Your family reunion dinner clashes with a friend's birthday trip and a hackathon final, all on the same weekend. What do you do, and how much do family expectations shape big choices like where you live or who you date?",
    hint: "Think of a real example. Duty, flexibility, or a mix?",
  },
  {
    id: "ambition",
    text: "You get an internship offer overseas, but it means long-distance with your partner for a year. Another path is a safe local job near home. How do you weigh career goals against the relationship, and where do you want to be in five years?",
    hint: "Be honest about trade-offs you would and would not make.",
  },
  {
    id: "openness",
    text: "Your partner holds a strong opinion you disagree with, such as money, politics or how to spend holidays. Walk us through how you would handle the conversation, and tell us about a time you changed your mind.",
    hint: "How do you talk through disagreements?",
  },
  {
    id: "adventure",
    text: "It's a free Saturday with no plans. A friend suggests a spontaneous trip to Pulau Ubin or a last-minute hike. Do you go, or do you prefer your usual routine? Describe your ideal weekend and the last new thing you tried.",
    hint: "Spontaneous, planned, or somewhere in between?",
  },
  {
    id: "dealbreakers",
    text: "Imagine the relationship you want in a few years. What is non-negotiable for you (for example honesty, shared life goals, how you handle money or time together), and what would make you walk away?",
    hint: "Name specific dealbreakers and what you need in a partner.",
  },
];
