import { Platform, useWindowDimensions } from "react-native";
import { appWidthFor } from "./appDimensions";

/** Like `useWindowDimensions().width`, but capped to the phone column on web. Unchanged on iOS and Android. */
export function useAppWidth(): number {
  const { width } = useWindowDimensions();
  return appWidthFor(width, Platform.OS === "web");
}
