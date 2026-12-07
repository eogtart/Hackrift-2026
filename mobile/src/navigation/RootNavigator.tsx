import { Text } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { useChatStore } from "../chat/ChatStore";
import { ProfileScreen } from "../screens/ProfileScreen";
import { SwipeScreen } from "../screens/SwipeScreen";
import { colors } from "../theme";
import { ChatStack } from "./ChatStack";

const Tab = createBottomTabNavigator();
const icon = (glyph: string) => () => <Text style={{ fontSize: 20 }}>{glyph}</Text>;
// Created once: this component re-renders on every unread-count change, and a new function per render would be a
// new tabBarIcon prop each time.
const swipeIcon = icon("🔥");
const chatIcon = icon("💬");
const profileIcon = icon("👤");
const tabScreenOptions = { headerShown: false, tabBarActiveTintColor: colors.primary } as const;

export function RootNavigator() {
  const { totalUnread } = useChatStore();
  return (
    <NavigationContainer>
      <Tab.Navigator screenOptions={tabScreenOptions}>
        <Tab.Screen name="Swipe" component={SwipeScreen} options={{ tabBarIcon: swipeIcon }} />
        <Tab.Screen
          name="Chat"
          component={ChatStack}
          options={{
            tabBarIcon: chatIcon,
            tabBarBadge: totalUnread > 0 ? totalUnread : undefined,
          }}
        />
        <Tab.Screen
          name="Profile"
          component={ProfileScreen}
          options={{ tabBarIcon: profileIcon }}
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
