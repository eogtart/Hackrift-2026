import type { DeckCard, InterviewSubmission, PlaceCard, ProfileFormInput } from "@hackrift/shared";

/** The demo account's profile: a believable NUS student with a photo, a bio and interests. */
export const DEMO_PROFILE: ProfileFormInput = {
  displayName: "Alex Tan",
  // 14 May 2003 (UTC midnight, the same way the server stores birth dates)
  birthDate: new Date(Date.UTC(2003, 4, 14)),
  gender: "male",
  interestedIn: ["female"],
  university: "NUS",
  mode: "friends",
  course: "Computer Science",
  yearOfStudy: 3,
  bio: "CS student who runs on kopi and good playlists. Always down for a hawker supper after a late study session, or a lazy weekend at East Coast Park.",
  interests: ["Coffee", "Gaming", "Hiking", "Board games", "Music", "Photography"],
  photos: [
    "https://images.pexels.com/photos/5225509/pexels-photo-5225509.jpeg?auto=compress&cs=tinysrgb&w=600&h=600&fit=crop",
  ],
};

/** Typed-out answers to the five values questions, so the account has a completed values profile. */
export const DEMO_INTERVIEW: InterviewSubmission = {
  answers: [
    {
      questionId: "family",
      answer:
        "Family matters a lot to me. I try to have dinner with my parents every Sunday and I'd want my own family to be close.",
    },
    {
      questionId: "ambition",
      answer:
        "I'm ambitious but I want balance: I'd like to build products people use, without burning out or missing out on friends.",
    },
    {
      questionId: "openness",
      answer:
        "I love trying new things, new food, new music, meeting people from different backgrounds. Curiosity keeps life interesting.",
    },
    {
      questionId: "adventure",
      answer:
        "Weekend hikes and spontaneous trips are my thing. I'd rather take a last-minute ferry to an island than stay in.",
    },
    {
      questionId: "dealbreakers",
      answer:
        "Dishonesty and being rude to service staff are dealbreakers for me. I value kindness, reliability and a good sense of humour.",
    },
  ],
};

export const DEMO_PARTNER_ID = "demo-partner-sarah";

/** The guaranteed first card of the swipe deck while recording. Swiping right on her always makes a match. */
export const DEMO_PARTNER: DeckCard = {
  userId: DEMO_PARTNER_ID,
  displayName: "Sarah",
  age: 21,
  gender: "female",
  university: "NTU",
  course: "Visual Communication",
  yearOfStudy: 2,
  bio: "Film photography, iced oat lattes and rainy-day bookshop crawls. Looking for someone to explore Singapore's cafes and hidden corners with.",
  interests: ["Photography", "Coffee", "Reading", "Art", "Travel"],
  photos: [
    "https://images.unsplash.com/photo-1513097633097-329a3a64e0d4?w=600&h=600&fit=crop&crop=faces&auto=format&q=80",
  ],
  compatibilityScore: 92,
  alreadyLiked: false,
};

const place = (
  name: string,
  category: PlaceCard["category"],
  neighborhood: string,
  priceRange: string,
  description: string,
): PlaceCard => ({ name, category, neighborhood, priceRange, description });

/** Friends mode answers, by topic. */
export const FRIENDS_PLACES = {
  study: [
    place(
      "The Book Cafe",
      "cafe",
      "Somerset",
      "$8-15 per person",
      "Cozy spot for quiet study: power outlets at most tables, good filter coffee and a calm, bookish crowd.",
    ),
    place(
      "NUS Central Library",
      "library",
      "Kent Ridge",
      "Free",
      "Open late in exam weeks, with air-conditioned group rooms you can book and plenty of plug points.",
    ),
    place(
      "Wheelers Yard",
      "cafe",
      "Kallang",
      "$10-18 per person",
      "Spacious converted bicycle workshop with fast Wi-Fi, long communal tables and an all-day brunch menu.",
    ),
    place(
      "SMU Li Ka Shing Library",
      "library",
      "Bras Basah",
      "Free",
      "Bright, modern library close to Bras Basah MRT, good for group projects and last-minute revision.",
    ),
  ],
  food: [
    place(
      "Clementi 448 Market & Food Centre",
      "hawker",
      "Clementi",
      "$4-7 per person",
      "Neighbourhood hawker centre a short walk from the MRT: chicken rice, fishball noodles and ice kachang.",
    ),
    place(
      "Maxwell Food Centre",
      "hawker",
      "Chinatown",
      "$4-8 per person",
      "Famous hawker stalls under one roof, easy to share dishes with a group of friends.",
    ),
    place(
      "Old Airport Road Food Centre",
      "hawker",
      "Dunman",
      "$4-8 per person",
      "A local favourite for char kway teow, rojak and dessert. Go early to beat the queues.",
    ),
    place(
      "Ci Yuan Hawker Centre",
      "hawker",
      "Hougang",
      "$3-6 per person",
      "Spacious, modern hawker centre with plenty of seats, great for a big group dinner.",
    ),
  ],
  outdoor: [
    place(
      "East Coast Park",
      "outdoor",
      "Marine Parade",
      "Free",
      "Cycle, rollerblade or just walk along the beach, then grab satay at the nearby food centre.",
    ),
    place(
      "Jurong Lake Gardens",
      "outdoor",
      "Jurong East",
      "Free",
      "Wide open lawns and lakeside trails, a calm place to unwind after lectures. Easy MRT access.",
    ),
    place(
      "Marina Barrage",
      "outdoor",
      "Marina South",
      "Free",
      "Sprawling green roof with skyline views and a breezy spot for kite flying or a picnic.",
    ),
    place(
      "Bishan-Ang Mo Kio Park",
      "outdoor",
      "Ang Mo Kio",
      "Free",
      "Riverside paths, shady trees and plenty of room for frisbee or a casual catch-up.",
    ),
  ],
  activity: [
    place(
      "Skyline Luge Sentosa",
      "activity",
      "Sentosa",
      "$20-30 per person",
      "Race down a scenic track on a three-wheeled cart. Great fun for a group and student-friendly pricing.",
    ),
    place(
      "Gardens by the Bay",
      "attraction",
      "Marina Bay",
      "Free outdoor / from $15 domes",
      "Walk the Supertree Grove for free and catch the evening light show with friends.",
    ),
    place(
      "Haw Par Villa",
      "attraction",
      "Pasir Panjang",
      "Free",
      "Quirky mythological sculpture park, a very Singaporean outing and great for photos.",
    ),
    place(
      "Pasir Ris Park",
      "outdoor",
      "Pasir Ris",
      "Free to $10",
      "Rent bikes, walk the mangrove boardwalk and have a barbecue by the sea.",
    ),
  ],
} satisfies Record<string, PlaceCard[]>;

/** Dating mode answers, by topic. */
export const DATING_PLACES = {
  quietCafe: [
    place(
      "Nylon Coffee Roasters",
      "cafe",
      "Everton Park",
      "$10-18 per person",
      "Tiny specialty roaster in a quiet pocket of Tiong Bahru. Great single-origin coffee and easy conversation.",
    ),
    place(
      "Atlas Coffeehouse",
      "cafe",
      "Kampong Glam",
      "$12-20 per person",
      "Warm, low-lit cafe tucked in a shophouse. Cosy enough for a first date, calm enough to actually talk.",
    ),
    place(
      "The Book Cafe",
      "cafe",
      "Somerset",
      "$8-15 per person",
      "Bookish cafe with soft music and comfy corners: cozy spot for a slow, quiet afternoon together.",
    ),
    place(
      "Tiong Bahru Bakery",
      "dessert",
      "Tiong Bahru",
      "$8-14 per person",
      "Flaky croissants and kouign-amann, then a stroll round the art-deco estate and its bookshops.",
    ),
  ],
  rainy: [
    place(
      "National Gallery Singapore",
      "attraction",
      "City Hall",
      "$10-20 per person",
      "Stroll through Southeast Asian art in air-conditioned halls, with student discounts and a lovely rooftop.",
    ),
    place(
      "Books Kinokuniya",
      "other",
      "Orchard",
      "Free to browse",
      "Pick a book for each other to read: a low-pressure, thoughtful rainy-day date. Coffee shops are next door.",
    ),
    place(
      "CHIJMES",
      "restaurant",
      "Bras Basah",
      "$15-30 per person",
      "Covered courtyard of restaurants and dessert spots in a restored convent. Romantic even when it pours.",
    ),
    place(
      "Bugis Street Dessert Crawl",
      "dessert",
      "Bugis",
      "$8-12 per person",
      "Share mango sago, ice kachang and bubble tea under cover, then browse the shops.",
    ),
  ],
  cheapEats: [
    place(
      "Clementi 448 Market & Food Centre",
      "hawker",
      "Clementi",
      "$4-7 per person",
      "Casual hawker dinner with plenty of choice. Easy to share plates and keep it under $15 for two.",
    ),
    place(
      "Jurong Lake Gardens",
      "outdoor",
      "Jurong East",
      "Free",
      "A relaxed after-dinner walk by the lake, quiet and breezy. Perfect for getting to know each other.",
    ),
    place(
      "Old Airport Road Food Centre",
      "hawker",
      "Dunman",
      "$4-8 per person",
      "A great hawker date: share char kway teow, satay and a dessert, then talk over the last stall's cendol.",
    ),
    place(
      "East Coast Park",
      "outdoor",
      "Marine Parade",
      "Free",
      "Walk off dinner along the beach as the sun goes down. Rent a tandem bike if you're feeling playful.",
    ),
  ],
  sunset: [
    place(
      "Henderson Waves",
      "outdoor",
      "Telok Blangah",
      "Free",
      "Singapore's highest pedestrian bridge: golden light, a wooden wave canopy and a short, scenic walk.",
    ),
    place(
      "Marina Barrage",
      "outdoor",
      "Marina South",
      "Free",
      "Open green rooftop with an unblocked sunset and the city skyline lighting up behind you.",
    ),
    place(
      "Labrador Park",
      "outdoor",
      "Labrador",
      "Free",
      "Seaside boardwalk and old fort ruins. Quiet at dusk with ships twinkling across the water.",
    ),
    place(
      "East Coast Lagoon Food Village",
      "hawker",
      "East Coast",
      "$6-12 per person",
      "Sea breeze, barbecue seafood and satay right by the water once the sun is down.",
    ),
  ],
  supper: [
    place(
      "Mr and Mrs Mohgan's Super Crispy Roti Prata",
      "hawker",
      "Joo Chiat",
      "$4-8 per person",
      "Crispy, buttery prata served late. A cosy supper spot, easy to reach and easy on a student budget.",
    ),
    place(
      "Chomp Chomp Food Centre",
      "hawker",
      "Serangoon Gardens",
      "$6-12 per person",
      "Lively night-time hawker centre: barbecue stingray, oyster omelette and sugarcane juice.",
    ),
    place(
      "Tampines Round Market & Food Centre",
      "hawker",
      "Tampines",
      "$4-7 per person",
      "Local food close to home, with a relaxed vibe for chatting after class.",
    ),
    place(
      "Rochor Beancurd House",
      "dessert",
      "Bugis",
      "$3-6 per person",
      "Silky soya beancurd and tau suan, a sweet, simple way to end the night.",
    ),
  ],
} satisfies Record<string, PlaceCard[]>;
