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
    name: "Lau Wei Ming",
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
    name: "Lee Jun Hao",
    born: "2004-05-21",
    university: "SMU",
    course: "Accountancy",
    year: 2,
    bio: "Planner by nature. Spreadsheets for trips, but I will still try the weird hawker stall.",
    interests: ["Hawker food", "Running", "Movies", "Finance"],
  },
  {
    name: "Ryan Tan",
    born: "2003-11-09",
    university: "SIT",
    course: "Mechanical Engineering",
    year: 3,
    bio: "Easy-going and balanced. Weekdays for work, weekends for football and friends.",
    interests: ["Football", "Gaming", "Cycling", "Cars"],
  },
  {
    name: "Aaron Chua",
    born: "2004-01-30",
    university: "SUTD",
    course: "Design and Artificial Intelligence",
    year: 2,
    bio: "Always on the next trip or side project. Ask me about my last-minute Bali flight.",
    interests: ["Travel", "Photography", "Hackathons", "Rock climbing"],
  },
  {
    name: "Darren Ng",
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
    name: "Koh Kai Xuan",
    born: "2003-08-26",
    university: "SUSS",
    course: "Social Work",
    year: 3,
    bio: "Volunteering on weekends and always the one organising the group dinner.",
    interests: ["Volunteering", "Cooking", "Church choir", "Cafes"],
  },
  {
    name: "Wong Wei Jie",
    born: "2002-12-12",
    university: "SMU",
    course: "Economics",
    year: 5,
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
    name: "Tan Wei Ling",
    born: "2003-03-19",
    university: "NUS",
    course: "Pharmacy",
    year: 3,
    bio: "Family first, always. Looking for someone steady who enjoys simple weekends.",
    interests: ["Baking", "Yoga", "Dramas", "Picnics"],
  },
  {
    name: "Chloe Teo",
    born: "2004-10-02",
    university: "NTU",
    course: "Communication Studies",
    year: 2,
    bio: "Camera roll full of sunsets. Say yes to spontaneous plans and I will say yes back.",
    interests: ["Photography", "Travel", "Concerts", "Thrifting"],
  },
  {
    name: "Rachel Chua",
    born: "2002-05-11",
    university: "SMU",
    course: "Law",
    year: 5,
    bio: "Future litigator. I like a good argument, a better dessert and an early night.",
    interests: ["Mooting", "Desserts", "Pilates", "Reading"],
  },
  {
    name: "Lim Jia Min",
    born: "2003-09-27",
    university: "SIT",
    course: "Nursing",
    year: 3,
    bio: "I care for people for a living and I would like to come home to someone kind.",
    interests: ["Cooking", "Walks", "K-dramas", "Volunteering"],
  },
  {
    name: "Nicole Ong",
    born: "2004-02-23",
    university: "NUS",
    course: "Data Science",
    year: 2,
    bio: "Numbers, bubble tea and climbing walls. Competitive about board games, I admit it.",
    interests: ["Bouldering", "Data viz", "Board games", "Bubble tea"],
  },
  {
    name: "Sarah Ng",
    born: "2002-11-15",
    university: "NTU",
    course: "Biomedical Sciences",
    year: 5,
    bio: "Pretty balanced: a bit of family, a bit of adventure, lots of iced lattes.",
    interests: ["Iced latte", "Hiking", "Piano", "Museums"],
  },
  {
    name: "Chan Xin Yi",
    born: "2005-01-18",
    university: "SUTD",
    course: "Engineering Systems and Design",
    year: 1,
    bio: "Robotics club, weekend road trips and a never-ending playlist.",
    interests: ["Robotics", "Road trips", "Music", "Baking"],
  },
  {
    name: "Goh Shu Hui",
    born: "2003-06-30",
    university: "SUSS",
    course: "Psychology",
    year: 3,
    bio: "Good listener, bad at deciding where to eat. Tea over coffee, always.",
    interests: ["Tea", "Journaling", "Therapy podcasts", "Gardening"],
  },
  {
    name: "Valerie Yeo",
    born: "2004-08-12",
    university: "SMU",
    course: "Business Management",
    year: 2,
    bio: "Building my own brand on the side. Not a morning person, very much a night owl.",
    interests: ["Entrepreneurship", "Nightlife", "Fashion", "Travel"],
  },
  {
    name: "Amanda Seah",
    born: "2003-12-04",
    university: "NUS",
    course: "Arts and Social Sciences",
    year: 3,
    bio: "Zines, indie gigs and long walks around Tiong Bahru. Open to everything once.",
    interests: ["Zines", "Indie music", "Art", "Cafes"],
  },
];

/** Unsplash photo ids (free licence) of young East/Southeast Asian women, checked by eye. One per woman, in order. */
export const FEMALE_PORTRAIT_IDS = [
  "photo-1513097633097-329a3a64e0d4",
  "photo-1695757002354-8bca71d087c7",
  "photo-1758600587839-56ba05596c69",
  "photo-1758600587815-b654d1405e83",
  "photo-1773899337978-b8d83bd9b783",
  "photo-1589525231707-f2de2428f59c",
  "photo-1657830582172-b1eb2880f497",
  "photo-1616325629936-99a9013c29c6",
  "photo-1784807924445-3a0500abba1d",
  "photo-1534751516642-a1af1ef26a56",
] as const;

/**
 * Pexels photo ids (free licence, no attribution needed) of young East/Southeast Asian men, checked by eye: one
 * single-person portrait each, face clear, no sunglasses, no repeated person. One per man, in order.
 */
export const MALE_PORTRAIT_IDS = [
  "34970889",
  "6214311",
  "5384450",
  "8392621",
  "34970891",
  "4579681",
  "29885762",
  "30436001",
  "5225308",
  "5370426",
] as const;

/** 600x600 JPEG from Pexels' image CDN (centre crop). Same shape for every man. */
const pexelsPortrait = (id: string) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=600&h=600&fit=crop`;

/**
 * Portraits, all 600x600 JPEGs so full-width swipe cards stay sharp. Men: images.pexels.com (MALE_PORTRAIT_IDS).
 * Women: face-cropped images.unsplash.com (FEMALE_PORTRAIT_IDS). Raster only: React Native's <Image> on Android
 * cannot draw SVGs.
 */
export const portraitUrl = (gender: Student["gender"], n: number) =>
  gender === "male"
    ? pexelsPortrait(MALE_PORTRAIT_IDS[n - 1]!)
    : `https://images.unsplash.com/${FEMALE_PORTRAIT_IDS[n - 1]}?w=600&h=600&fit=crop&crop=faces&auto=format&q=80`;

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
