/**
 * The public demo account used by the app's "Enter Demo Mode" button (see mobile/src/demo/demoConfig.ts). Its
 * credentials ship inside the app, so it holds no real data; the auth rate limiter skips it so repeated demo
 * sign-ins (or many judges behind one Wi-Fi address) are never locked out.
 */
export const DEMO_EMAIL = "demo@test.com";
