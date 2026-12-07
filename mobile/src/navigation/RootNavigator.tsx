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

export function RootNavigator() {
  const { totalUnread } = useChatStore();
  return (
    <NavigationContainer>
      <Tab.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.primary }}>
        <Tab.Screen name="Swipe" component={SwipeScreen} options={{ tabBarIcon: icon("🔥") }} />
        <Tab.Screen
          name="Chat"
          component={ChatStack}
          options={{
            tabBarIcon: icon("💬"),
            tabBarBadge: totalUnread > 0 ? totalUnread : undefined,
          }}
        />
        <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarIcon: icon("👤") }} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
