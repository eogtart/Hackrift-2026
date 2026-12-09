/**
 * The public demo account used by the app's "Enter Demo Mode" button (see mobile/src/demo/demoConfig.ts). Its
 * credentials ship inside the app, so it holds no real data; the auth rate limiter skips it so repeated demo
 * sign-ins (or many judges behind one Wi-Fi address) are never locked out.
 */
export const DEMO_EMAIL = "demo@test.com";

/**
 * Sarah, the demo partner. A real but hidden account (her profile is not discoverable, see demo.service.ts) so that
 * swiping right on her in Demo Mode produces a real chat. Her card in the app (mobile/src/demo/demoData.ts) shows the
 * same details.
 */
export const DEMO_PARTNER_EMAIL = "sarah.demo@kakicampus.invalid";
export const DEMO_PARTNER = {
  displayName: "Sarah",
  gender: "female",
  interestedIn: ["male"],
  university: "NTU",
  course: "Visual Communication",
  yearOfStudy: 2,
  bio: "Film photography, iced oat lattes and rainy-day bookshop crawls. Looking for someone to explore Singapore's cafes and hidden corners with.",
  interests: ["Photography", "Coffee", "Reading", "Art", "Travel"],
  photos: [
    "https://images.unsplash.com/photo-1513097633097-329a3a64e0d4?w=600&h=600&fit=crop&crop=faces&auto=format&q=80",
  ],
} as const;

/** Sarah's first message in the chat, so the chat list is never empty (short enough to show whole in the list preview). */
export const DEMO_WELCOME_TEXT =
  "Welcome! 👋 So glad we matched, I'm Sarah. Fancy a kopi at a cafe this weekend? ☕";
