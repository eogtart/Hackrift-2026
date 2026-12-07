import { Platform } from "react-native";

// The Android emulator reaches the host machine at 10.0.2.2, not localhost. Physical devices: set EXPO_PUBLIC_API_URL.
const defaultHost = Platform.OS === "android" ? "10.0.2.2" : "localhost";
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? `http://${defaultHost}:4000/api/v1`;
