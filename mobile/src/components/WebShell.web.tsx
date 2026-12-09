import type { ReactNode } from "react";
import { View, useWindowDimensions } from "react-native";
import { shellSizeFor } from "../platform/appDimensions";

/**
 * Web only. On a desktop window the whole app is drawn inside a centred, phone-sized, rounded and shadowed column
 * (max 480 x 900) on the page's grey background. On a phone-sized window it fills the screen as before.
 */
export function WebShell({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const size = shellSizeFor(width, height, true);
  if (!size) return <View style={{ flex: 1 }}>{children}</View>;
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <View
        testID="web-shell"
        style={{
          width: size.width,
          height: size.height,
          overflow: "hidden",
          borderRadius: 28,
          backgroundColor: "#ffffff",
          boxShadow: "0 12px 48px rgba(0, 0, 0, 0.45)",
        }}
      >
        {children}
      </View>
    </View>
  );
}
