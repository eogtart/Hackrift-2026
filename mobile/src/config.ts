import { Platform } from "react-native";

// The Android emulator reaches the host machine at 10.0.2.2, not localhost. Physical devices: set EXPO_PUBLIC_API_URL.
const defaultHost = Platform.OS === "android" ? "10.0.2.2" : "localhost";
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? `http://${defaultHost}:4000/api/v1`;

/** socket.io lives on the server origin (no /api/v1 path). Override with EXPO_PUBLIC_SOCKET_URL if it differs. */
export const SOCKET_URL =
  process.env.EXPO_PUBLIC_SOCKET_URL ?? API_URL.replace(/\/api\/v1\/?$/, "");
