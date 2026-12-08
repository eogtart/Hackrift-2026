import type { Gender, Mode, University, ValuesTraits } from "@hackrift/shared";

/** One mock student. Traits are not listed here: they are generated (see traitsFor). */
export interface Persona {
  name: string;
  /** Date of birth (YYYY-MM-DD). Everyone is 19-24, well over the minimum age. */
  born: string;
  university: University;
  course: string;
  year: number;
  bio: string;
  interests: string[];
}
export interface Student extends Persona {
  gender: Extract<Gender, "male" | "female">;
  /** 1-10 within the gender: male3@test.com is the third man. */
  n: number;
  /** The first five of each gender are in friends mode and the last five in dating mode, so both pools have both genders. */
  mode: Mode;
  email: string;
  traits: ValuesTraits;
  summary: string;
  /** A JPEG portrait. Raster only: React Native's <Image> on Android cannot draw SVGs. */
  avatar: string;
}

export const MALES: Persona[] = [
  {
    name: "Wei Ming",
    born: "2003-02-14",
    university: "NUS",
    course: "Computer Science",
    year: 3,
    bio: "Home-cooked dinners with my family every Sunday, then a quiet night of coding.",
    interests: ["Coding", "Cooking", "Badminton", "Board games"],
  },
  {
    name: "Marcus Lim",
    born: "2002-09-03",
    university: "NTU",
    course: "Business",
    year: 4,
    bio: "Aiming for a career in consulting. Gym in the morning, case competitions at night.",
    interests: ["Gym", "Investing", "Coffee", "Podcasts"],
  },
  {
    name: "Jun Hao",
    born: "2004-05-21",
    university: "SMU",
    course: "Accountancy",
    year: 2,
    bio: "Planner by nature. Spreadsheets for trips, but I will still try the weird hawker stall.",
    interests: ["Hawker food", "Running", "Movies", "Finance"],
  },
  {
    name: "Ryan Koh",
    born: "2003-11-09",
    university: "SIT",
    course: "Mechanical Engineering",
    year: 3,
    bio: "Easy-going and balanced. Weekdays for work, weekends for football and friends.",
    interests: ["Football", "Gaming", "Cycling", "Cars"],
  },
  {
    name: "Aiden Chua",
    born: "2004-01-30",
    university: "SUTD",
    course: "Design and Artificial Intelligence",
    year: 2,
    bio: "Always on the next trip or side project. Ask me about my last-minute Bali flight.",
    interests: ["Travel", "Photography", "Hackathons", "Rock climbing"],
  },
  {
    name: "Darren Teo",
    born: "2002-07-17",
    university: "NUS",
    course: "Life Sciences",
    year: 4,
    bio: "Lab by day, music by night. I like deep conversations and good coffee.",
    interests: ["Guitar", "Coffee", "Reading", "Hiking"],
  },
  {
    name: "Ethan Goh",
    born: "2005-04-05",
    university: "NTU",
    course: "Mechanical Engineering",
    year: 1,
    bio: "Free spirit. If it is a spontaneous plan, I am already on the way.",
    interests: ["Surfing", "Festivals", "Street food", "Travel"],
  },
  {
    name: "Kai Xuan",
    born: "2003-08-26",
    university: "SUSS",
    course: "Social Work",
    year: 3,
    bio: "Volunteering on weekends and always the one organising the group dinner.",
    interests: ["Volunteering", "Cooking", "Church choir", "Cafes"],
  },
  {
    name: "Zhi Hao",
    born: "2002-12-12",
    university: "SMU",
    course: "Economics",
    year: 4,
    bio: "Debate club alum. Happy to argue about anything over bubble tea.",
    interests: ["Debate", "Bubble tea", "Basketball", "Startups"],
  },
  {
    name: "Isaac Yeo",
    born: "2004-06-08",
    university: "NUS",
    course: "Architecture",
    year: 2,
    bio: "Sketchbook in my bag. I love exploring old shophouses and new neighbourhoods.",
    interests: ["Sketching", "Architecture", "Cycling", "Cafes"],
  },
];

export const FEMALES: Persona[] = [
  {
    name: "Sarah Tan",
    born: "2003-03-19",
    university: "NUS",
    course: "Pharmacy",
    year: 3,
    bio: "Family first, always. Looking for someone steady who enjoys simple weekends.",
    interests: ["Baking", "Yoga", "Dramas", "Picnics"],
  },
  {
    name: "Chloe Ng",
    born: "2004-10-02",
    university: "NTU",
    course: "Communication Studies",
    year: 2,
    bio: "Camera roll full of sunsets. Say yes to spontaneous plans and I will say yes back.",
    interests: ["Photography", "Travel", "Concerts", "Thrifting"],
  },
  {
    name: "Rachel Lim",
    born: "2002-05-11",
    university: "SMU",
    course: "Law",
    year: 4,
    bio: "Future litigator. I like a good argument, a better dessert and an early night.",
    interests: ["Mooting", "Desserts", "Pilates", "Reading"],
  },
  {
    name: "Jia Hui",
    born: "2003-09-27",
    university: "SIT",
    course: "Nursing",
    year: 3,
    bio: "I care for people for a living and I would like to come home to someone kind.",
    interests: ["Cooking", "Walks", "K-dramas", "Volunteering"],
  },
  {
    name: "Priya Nair",
    born: "2004-02-23",
    university: "NUS",
    course: "Data Science",
    year: 2,
    bio: "Numbers, chai and climbing walls. Competitive about board games, I admit it.",
    interests: ["Bouldering", "Data viz", "Board games", "Chai"],
  },
  {
    name: "Amanda Chan",
    born: "2002-11-15",
    university: "NTU",
    course: "Biomedical Sciences",
    year: 4,
    bio: "Pretty balanced: a bit of family, a bit of adventure, lots of iced lattes.",
    interests: ["Iced latte", "Hiking", "Piano", "Museums"],
  },
  {
    name: "Aisyah Rahman",
    born: "2005-01-18",
    university: "SUTD",
    course: "Engineering Systems and Design",
    year: 1,
    bio: "Robotics club, weekend road trips and a never-ending playlist.",
    interests: ["Robotics", "Road trips", "Music", "Baking"],
  },
  {
    name: "Mei Ling",
    born: "2003-06-30",
    university: "SUSS",
    course: "Psychology",
    year: 3,
    bio: "Good listener, bad at deciding where to eat. Tea over coffee, always.",
    interests: ["Tea", "Journaling", "Therapy podcasts", "Gardening"],
  },
  {
    name: "Hannah Teo",
    born: "2004-08-12",
    university: "SMU",
    course: "Business Management",
    year: 2,
    bio: "Building my own brand on the side. Not a morning person, very much a night owl.",
    interests: ["Entrepreneurship", "Nightlife", "Fashion", "Travel"],
  },
  {
    name: "Grace Lee",
    born: "2003-12-04",
    university: "NUS",
    course: "Arts and Social Sciences",
    year: 3,
    bio: "Zines, indie gigs and long walks around Tiong Bahru. Open to everything once.",
    interests: ["Zines", "Indie music", "Art", "Cafes"],
  },
];

/**
 * Portraits from randomuser.me: fixed, gender-matched JPEG files (no redirects, no API key, no rate-limited search),
 * https://randomuser.me/api/portraits/{men|women}/<10 + n>.jpg for the n-th man / woman (see PORTRAIT_OVERRIDES). Raster only: React Native's
 * <Image> on Android cannot draw SVGs. The files are 128x128, so they look soft on a full-width card.
 */
export const portraitUrl = (gender: Student["gender"], n: number) =>
  `https://randomuser.me/api/portraits/${gender === "male" ? "men" : "women"}/${PORTRAIT_OVERRIDES[gender][n] ?? 10 + n}.jpg`;

/**
 * Personas whose default portrait (10 + n) looked wrong, so they use a hand-picked file instead (checked by eye):
 *  - men/13 (male3) is an older man in a suit; men/15 (male5) and men/17 (male7) are the same photo;
 *  - women/14 (female4) looks middle-aged.
 * The replacements are young, clear single-person portraits that nobody else in the seed uses.
 */
export const PORTRAIT_OVERRIDES: Record<Student["gender"], Record<number, number>> = {
  male: { 3: 4, 5: 45, 7: 42 },
  female: { 4: 42 },
};

/** Small seeded PRNG (mulberry32): "random" scores that are the same on every run, so a screenshot is repeatable. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TRAIT_MIN = 25;
export const TRAIT_MAX = 95;
const TRAIT_ORDER = ["family", "ambition", "openness", "adventurousness", "stability"] as const;

/** Five integer scores in [25, 95]: the same for the same seed. */
export function traitsFor(seed: number): ValuesTraits {
  const rand = mulberry32(seed);
  const pick = () => TRAIT_MIN + Math.floor(rand() * (TRAIT_MAX - TRAIT_MIN + 1));
  const [family, ambition, openness, adventurousness, stability] = TRAIT_ORDER.map(pick) as [
    number,
    number,
    number,
    number,
    number,
  ];
  return { family, ambition, openness, adventurousness, stability };
}

const HIGH: Record<(typeof TRAIT_ORDER)[number], string> = {
  family: "close to family",
  ambition: "career-driven",
  openness: "open to new ideas",
  adventurousness: "drawn to spontaneity",
  stability: "values routine and security",
};
const LOW: Record<(typeof TRAIT_ORDER)[number], string> = {
  family: "independent of family expectations",
  ambition: "relaxed about career",
  openness: "set in their ways",
  adventurousness: "happier with plans",
  stability: "comfortable with change",
};

/** One sentence that matches the scores: the two highest traits and the lowest. */
export function summaryFor(t: ValuesTraits): string {
  const ranked = [...TRAIT_ORDER].sort(
    (x, y) => t[y] - t[x] || TRAIT_ORDER.indexOf(x) - TRAIT_ORDER.indexOf(y),
  );
  const [a, b] = ranked as [(typeof TRAIT_ORDER)[number], (typeof TRAIT_ORDER)[number]];
  const low = ranked[ranked.length - 1]!;
  return `Mostly ${HIGH[a]} and ${HIGH[b]}, and ${LOW[low]}.`;
}

export const PASSWORD = "TestPass123!";

function build(list: Persona[], gender: Student["gender"], seedBase: number): Student[] {
  return list.map((p, i) => {
    const traits = traitsFor(seedBase + i * 7919);
    return {
      ...p,
      gender,
      n: i + 1,
      mode: i < 5 ? "friends" : "dating",
      email: `${gender}${i + 1}@test.com`,
      traits,
      summary: summaryFor(traits),
      avatar: portraitUrl(gender, i + 1),
    };
  });
}

export const STUDENTS: Student[] = [
  ...build(MALES, "male", 1_000_003),
  ...build(FEMALES, "female", 2_000_003),
];

/** The email pattern of the accounts this script creates (the wipe itself is total, see the script). */
export const MOCK_EMAIL = /^(male|female)\d+@test\.com$/;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "host.docker.internal"]);

/**
 * True only when every host in a mongodb:// URI is this machine. The script deletes EVERY user, so it refuses
 * anything else (Atlas, a shared server) unless SEED_ALLOW_REMOTE=true is set on purpose.
 */
export function isLocalMongoUri(uri: string): boolean {
  const m = /^mongodb:\/\/(?:[^@/]*@)?([^/?]+)/.exec(uri.trim());
  if (!m) return false; // mongodb+srv:// and anything unparsable count as remote
  return m[1]!.split(",").every((hp) => {
    const host = hp.startsWith("[") ? hp.slice(0, hp.indexOf("]") + 1) : hp.split(":")[0]!;
    return LOCAL_HOSTS.has(host.toLowerCase());
  });
}

/** A pipe-separated table with every column padded to its widest cell. */
export function formatTable(header: string[], rows: string[][]): string {
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)));
  const line = (cells: string[]) =>
    cells
      .map((c, i) => c.padEnd(widths[i]!))
      .join(" | ")
      .trimEnd();
  return [line(header), widths.map((w) => "-".repeat(w)).join("-|-"), ...rows.map(line)].join("\n");
}
