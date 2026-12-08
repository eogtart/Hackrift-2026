/**
 * Seeds the DEV database with 20 mock Singapore university students (male1..10 / female1..10 @test.com) who have
 * completed profiles and values interviews, so the compatibility ranking can be checked by hand. Safe to re-run.
 *
 *   npm run seed:test-users -w @hackrift/server
 *
 * What it does, in order:
 *   1. deletes ALL swipes, matches and messages (so the deck and chats start empty);
 *   2. deletes the weekly swipe counters of every user (real accounts can swipe 3 times again immediately);
 *   3. deletes previously seeded mock users (emails matching MOCK_EMAIL) with their profile, values profile and
 *      related records, leaving every other (real) account untouched;
 *   4. creates the 20 mock students again.
 * It talks to whatever MONGODB_URI points at and refuses to run when NODE_ENV=production.
 */
import "./silence-logs"; // import first: keeps request logs out of the output
import mongoose from "mongoose";
import type { Gender, University, ValuesTraits } from "@hackrift/shared";
import { connectDb } from "../src/config/db";
import { env } from "../src/config/env";
import {
  InterviewQuota,
  Match,
  Message,
  PlaceRecommendation,
  Profile,
  RecommendQuota,
  RefreshToken,
  Swipe,
  SwipeQuota,
  User,
  ValuesProfile,
} from "../src/models";
import { hashPassword } from "../src/utils/password";

/** Only accounts matching this are ever deleted by the script. */
const MOCK_EMAIL = /^(male|female)\d+@test\.com$/;
const PASSWORD = process.env.SEED_PASSWORD ?? "TestPass123!";

interface Student {
  gender: Extract<Gender, "male" | "female">;
  n: number;
  name: string;
  /** Date of birth: all of them are well over 18 (born 2002-2006). */
  born: string;
  university: University;
  course: string;
  year: number;
  bio: string;
  interests: string[];
  /** family, ambition, openness, adventurousness, stability: each 20-95, spread so rankings differ clearly. */
  traits: [number, number, number, number, number];
  summary: string;
}

const MALES: Omit<Student, "gender" | "n">[] = [
  {
    name: "Wei Ming",
    born: "2003-02-14",
    university: "NUS",
    course: "Computer Science",
    year: 3,
    bio: "Home-cooked dinners with my family every Sunday, then a quiet night of coding.",
    interests: ["Coding", "Cooking", "Badminton", "Board games"],
    traits: [90, 45, 40, 25, 92],
    summary: "Deeply family-oriented and values a settled, predictable life over novelty.",
  },
  {
    name: "Marcus Lim",
    born: "2002-09-03",
    university: "NTU",
    course: "Business",
    year: 4,
    bio: "Aiming for a career in consulting. Gym in the morning, case competitions at night.",
    interests: ["Gym", "Investing", "Coffee", "Podcasts"],
    traits: [55, 92, 60, 50, 40],
    summary: "Driven and career-focused, happy to trade free time for long-term goals.",
  },
  {
    name: "Jun Hao",
    born: "2004-05-21",
    university: "SMU",
    course: "Accountancy",
    year: 2,
    bio: "Planner by nature. Spreadsheets for trips, but I will still try the weird hawker stall.",
    interests: ["Hawker food", "Running", "Movies", "Finance"],
    traits: [80, 70, 35, 22, 88],
    summary: "Traditional and organised, valuing family, security and a clear plan.",
  },
  {
    name: "Ryan Koh",
    born: "2003-11-09",
    university: "SIT",
    course: "Mechanical Engineering",
    year: 3,
    bio: "Easy-going and balanced. Weekdays for work, weekends for football and friends.",
    interests: ["Football", "Gaming", "Cycling", "Cars"],
    traits: [60, 60, 60, 60, 60],
    summary: "Balanced across the board, flexible about family, career and adventure.",
  },
  {
    name: "Aiden Chua",
    born: "2004-01-30",
    university: "SUTD",
    course: "Design and Artificial Intelligence",
    year: 2,
    bio: "Always on the next trip or side project. Ask me about my last-minute Bali flight.",
    interests: ["Travel", "Photography", "Hackathons", "Rock climbing"],
    traits: [35, 75, 90, 92, 25],
    summary: "Curious and spontaneous, drawn to new places, ideas and open conversation.",
  },
  {
    name: "Darren Teo",
    born: "2002-07-17",
    university: "NUS",
    course: "Life Sciences",
    year: 4,
    bio: "Lab by day, music by night. I like deep conversations and good coffee.",
    interests: ["Guitar", "Coffee", "Reading", "Hiking"],
    traits: [70, 55, 85, 45, 65],
    summary: "Thoughtful and open-minded, with a warm bond to family and a steady outlook.",
  },
  {
    name: "Ethan Goh",
    born: "2005-04-05",
    university: "NTU",
    course: "Mechanical Engineering",
    year: 1,
    bio: "Free spirit. If it is a spontaneous plan, I am already on the way.",
    interests: ["Surfing", "Festivals", "Street food", "Travel"],
    traits: [25, 40, 80, 95, 20],
    summary: "A free spirit who thrives on spontaneity and dislikes rigid routines.",
  },
  {
    name: "Kai Xuan",
    born: "2003-08-26",
    university: "SUSS",
    course: "Social Work",
    year: 3,
    bio: "Volunteering on weekends and always the one organising the group dinner.",
    interests: ["Volunteering", "Cooking", "Church choir", "Cafes"],
    traits: [85, 35, 75, 40, 70],
    summary: "Caring and community-minded, putting family and relationships first.",
  },
  {
    name: "Zhi Hao",
    born: "2002-12-12",
    university: "SMU",
    course: "Economics",
    year: 4,
    bio: "Debate club alum. Happy to argue about anything over bubble tea.",
    interests: ["Debate", "Bubble tea", "Basketball", "Startups"],
    traits: [45, 88, 78, 70, 35],
    summary: "Ambitious and open to ideas, willing to take risks for big goals.",
  },
  {
    name: "Isaac Yeo",
    born: "2004-06-08",
    university: "NUS",
    course: "Architecture",
    year: 2,
    bio: "Sketchbook in my bag. I love exploring old shophouses and new neighbourhoods.",
    interests: ["Sketching", "Architecture", "Cycling", "Cafes"],
    traits: [50, 65, 92, 85, 30],
    summary: "Creative and adventurous, always looking for new perspectives and places.",
  },
];

const FEMALES: Omit<Student, "gender" | "n">[] = [
  {
    name: "Sarah Tan",
    born: "2003-03-19",
    university: "NUS",
    course: "Pharmacy",
    year: 3,
    bio: "Family first, always. Looking for someone steady who enjoys simple weekends.",
    interests: ["Baking", "Yoga", "Dramas", "Picnics"],
    traits: [88, 60, 55, 30, 85],
    summary: "Warm and grounded, valuing family closeness and a stable, secure future.",
  },
  {
    name: "Chloe Ng",
    born: "2004-10-02",
    university: "NTU",
    course: "Communication Studies",
    year: 2,
    bio: "Camera roll full of sunsets. Say yes to spontaneous plans and I will say yes back.",
    interests: ["Photography", "Travel", "Concerts", "Thrifting"],
    traits: [40, 70, 88, 90, 28],
    summary: "Spontaneous and expressive, energised by new experiences and open dialogue.",
  },
  {
    name: "Rachel Lim",
    born: "2002-05-11",
    university: "SMU",
    course: "Law",
    year: 4,
    bio: "Future litigator. I like a good argument, a better dessert and an early night.",
    interests: ["Mooting", "Desserts", "Pilates", "Reading"],
    traits: [65, 92, 50, 45, 60],
    summary: "Highly ambitious and focused on career, while keeping family close.",
  },
  {
    name: "Jia Hui",
    born: "2003-09-27",
    university: "SIT",
    course: "Nursing",
    year: 3,
    bio: "I care for people for a living and I would like to come home to someone kind.",
    interests: ["Cooking", "Walks", "K-dramas", "Volunteering"],
    traits: [92, 40, 50, 30, 90],
    summary: "Nurturing and loyal, placing family and stability at the centre of her life.",
  },
  {
    name: "Priya Nair",
    born: "2004-02-23",
    university: "NUS",
    course: "Data Science",
    year: 2,
    bio: "Numbers, chai and climbing walls. Competitive about board games, I admit it.",
    interests: ["Bouldering", "Data viz", "Board games", "Chai"],
    traits: [50, 85, 75, 65, 45],
    summary: "Ambitious and curious, mixing career drive with an appetite for new challenges.",
  },
  {
    name: "Amanda Chan",
    born: "2002-11-15",
    university: "NTU",
    course: "Biomedical Sciences",
    year: 4,
    bio: "Pretty balanced: a bit of family, a bit of adventure, lots of iced lattes.",
    interests: ["Iced latte", "Hiking", "Piano", "Museums"],
    traits: [75, 55, 70, 50, 72],
    summary: "Well-rounded, close to family and open to new things without rushing.",
  },
  {
    name: "Aisyah Rahman",
    born: "2005-01-18",
    university: "SUTD",
    course: "Engineering Systems and Design",
    year: 1,
    bio: "Robotics club, weekend road trips and a never-ending playlist.",
    interests: ["Robotics", "Road trips", "Music", "Baking"],
    traits: [60, 78, 82, 75, 40],
    summary: "Inventive and driven, comfortable with change and keen to explore.",
  },
  {
    name: "Mei Ling",
    born: "2003-06-30",
    university: "SUSS",
    course: "Psychology",
    year: 3,
    bio: "Good listener, bad at deciding where to eat. Tea over coffee, always.",
    interests: ["Tea", "Journaling", "Therapy podcasts", "Gardening"],
    traits: [82, 38, 85, 35, 68],
    summary: "Empathetic and open, valuing honest conversation and close family ties.",
  },
  {
    name: "Hannah Teo",
    born: "2004-08-12",
    university: "SMU",
    course: "Business Management",
    year: 2,
    bio: "Building my own brand on the side. Not a morning person, very much a night owl.",
    interests: ["Entrepreneurship", "Nightlife", "Fashion", "Travel"],
    traits: [30, 90, 65, 80, 25],
    summary: "Entrepreneurial and bold, putting ambition and adventure ahead of routine.",
  },
  {
    name: "Grace Lee",
    born: "2003-12-04",
    university: "NUS",
    course: "Arts and Social Sciences",
    year: 3,
    bio: "Zines, indie gigs and long walks around Tiong Bahru. Open to everything once.",
    interests: ["Zines", "Indie music", "Art", "Cafes"],
    traits: [58, 50, 92, 70, 45],
    summary: "Open-minded and creative, relaxed about plans and curious about people.",
  },
];

const students: Student[] = [
  ...MALES.map((s, i): Student => ({ ...s, gender: "male", n: i + 1 })),
  ...FEMALES.map((s, i): Student => ({ ...s, gender: "female", n: i + 1 })),
];

const slug = (s: Student) => `${s.gender}${s.n}`;

function toTraits(t: Student["traits"]): ValuesTraits {
  const [family, ambition, openness, adventurousness, stability] = t;
  return { family, ambition, openness, adventurousness, stability };
}

async function run() {
  if (env.NODE_ENV === "production") {
    throw new Error(
      "Refusing to run: NODE_ENV is production. This script deletes swipes, matches and messages.",
    );
  }
  await connectDb();
  console.log(`Database: ${mongoose.connection.name} (${mongoose.connection.host})`);

  // 1) Clear interaction state for everyone.
  const [swipes, matches, messages] = await Promise.all([
    Swipe.deleteMany({}),
    Match.deleteMany({}),
    Message.deleteMany({}),
  ]);
  // 2) Weekly swipe counters live in their own collection (there is no counter on the user document).
  const quotas = await SwipeQuota.deleteMany({});

  // 3) Remove only previously seeded mock users, then everything that belongs to them.
  const old = await User.find({ email: { $regex: MOCK_EMAIL } })
    .select("_id")
    .lean();
  const oldIds = old.map((u) => u._id);
  await Promise.all([
    Profile.deleteMany({ userId: { $in: oldIds } }),
    ValuesProfile.deleteMany({ userId: { $in: oldIds } }),
    RefreshToken.deleteMany({ userId: { $in: oldIds } }),
    RecommendQuota.deleteMany({ userId: { $in: oldIds } }),
    InterviewQuota.deleteMany({ userId: { $in: oldIds } }),
    PlaceRecommendation.deleteMany({ userId: { $in: oldIds } }),
  ]);
  await User.deleteMany({ _id: { $in: oldIds } });

  // 4) Create the 20 students. One argon2 hash is reused: the salt is inside the hash and all share a dev password.
  const passwordHash = await hashPassword(PASSWORD);
  const now = new Date();
  for (const s of students) {
    const user = await User.create({
      email: `${slug(s)}@test.com`,
      passwordHash,
      emailVerified: true,
      emailVerifiedAt: now,
      pdpaConsentAt: now,
      pdpaConsentVersion: env.PDPA_CONSENT_VERSION,
    });
    await Profile.create({
      userId: user._id,
      displayName: s.name,
      birthDate: new Date(`${s.born}T00:00:00.000Z`),
      gender: s.gender,
      interestedIn: [s.gender === "male" ? "female" : "male"],
      university: s.university,
      course: s.course,
      yearOfStudy: s.year,
      bio: s.bio,
      interests: s.interests,
      photos: [`https://picsum.photos/seed/${slug(s)}/400`],
      isActive: true,
    });
    await ValuesProfile.create({
      userId: user._id,
      status: "completed",
      traits: toTraits(s.traits),
      interviewSummary: s.summary,
      answers: [],
      completedAt: now,
    });
  }

  const [males, females, realUsers] = await Promise.all([
    User.countDocuments({ email: { $regex: /^male\d+@test\.com$/ } }),
    User.countDocuments({ email: { $regex: /^female\d+@test\.com$/ } }),
    User.countDocuments({ email: { $not: MOCK_EMAIL } }),
  ]);
  console.log(
    `Cleared swipes/matches/messages (${swipes.deletedCount}/${matches.deletedCount}/${messages.deletedCount}) and ` +
      `${quotas.deletedCount} weekly swipe counters. Replaced ${oldIds.length} old mock users.`,
  );
  console.log(
    `Generated ${males} males and ${females} females with completed profiles and values. ` +
      `${realUsers} other (real) account(s) were left untouched.`,
  );
  console.log(
    `Log in as male1@test.com ... male10@test.com or female1@test.com ... female10@test.com`,
  );
  console.log(`Password for all: ${PASSWORD}`);
  console.log(
    "Note: a real account needs a completed profile AND a completed Values Interview to see compatibility scores.",
  );
}

async function main() {
  let failed = false;
  try {
    await run();
  } catch (err) {
    failed = true;
    console.error("Seeding failed:", err);
  } finally {
    await mongoose.disconnect().catch(() => undefined);
  }
  process.exit(failed ? 1 : 0);
}

void main();
