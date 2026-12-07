import { Text } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { ChatPlaceholderScreen } from "../screens/ChatPlaceholderScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { SwipeScreen } from "../screens/SwipeScreen";
import { colors } from "../theme";

const Tab = createBottomTabNavigator();
const icon = (glyph: string) => () => <Text style={{ fontSize: 20 }}>{glyph}</Text>;

export function RootNavigator() {
  return (
    <NavigationContainer>
      <Tab.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.primary }}>
        <Tab.Screen name="Swipe" component={SwipeScreen} options={{ tabBarIcon: icon("🔥") }} />
        <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarIcon: icon("👤") }} />
        <Tab.Screen
          name="Chat"
          component={ChatPlaceholderScreen}
          options={{
            tabBarIcon: icon("💬"),
            tabBarLabelStyle: { opacity: 0.4 },
            tabBarAccessibilityLabel: "Chat (coming soon, disabled)",
          }}
          listeners={{ tabPress: (e) => e.preventDefault() }} // disabled placeholder tab
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
