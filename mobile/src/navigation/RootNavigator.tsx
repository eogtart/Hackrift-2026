import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useMemo } from "react";
import { useChatStore } from "../chat/ChatStore";
import { AI_COPY } from "../mode/modeTheme";
import { useTheme } from "../mode/themeContext";
import { DateIdeasScreen } from "../screens/DateIdeasScreen";
import { LegalScreen } from "../screens/LegalScreen";
import { ProfileEditScreen } from "../screens/ProfileEditScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { SwipeScreen } from "../screens/SwipeScreen";
import { ValuesInterviewScreen } from "../screens/ValuesInterviewScreen";
import { colors } from "../theme";
import { ChatStack } from "./ChatStack";
import { flushPendingNavigation, navigationRef } from "./navigationRef";

const Tab = createBottomTabNavigator();
const RootStack = createNativeStackNavigator();
type IconProps = { color: string; focused: boolean; size: number };
type IconName = keyof typeof Ionicons.glyphMap;
// Created once: this component re-renders on every unread-count change, and a new function per render would be a
// new tabBarIcon prop each time. `color` is the navigator's active/inactive tint, which follows the mode.
const tabIcon = (active: IconName, inactive: IconName) =>
  function TabIcon({ color, focused, size }: IconProps) {
    return <Ionicons name={focused ? active : inactive} size={size} color={color} />;
  };
const swipeIcon = tabIcon("flame", "flame-outline");
const chatIcon = tabIcon("chatbubbles", "chatbubbles-outline");
const profileIcon = tabIcon("person", "person-outline");
const settingsIcon = tabIcon("settings", "settings-outline");

const valuesInterviewOptions = {
  title: "Values Interview",
  presentation: "modal",
} as const;
const profileEditOptions = { title: "Edit Profile" } as const;
const legalOptions = { title: "Legal" } as const;
const noHeader = { headerShown: false } as const;

function Tabs() {
  const { totalUnread } = useChatStore();
  const theme = useTheme();
  // Active tab label and background follow the mode; memoised so the navigator is not handed new options every render.
  const screenOptions = useMemo(
    () => ({
      headerShown: false,
      tabBarActiveTintColor: theme.primary,
      tabBarInactiveTintColor: colors.pass,
      tabBarActiveBackgroundColor: theme.tint,
    }),
    [theme.primary, theme.tint],
  );
  return (
    <Tab.Navigator screenOptions={screenOptions}>
      <Tab.Screen name="Swipe" component={SwipeScreen} options={{ tabBarIcon: swipeIcon }} />
      <Tab.Screen
        name="Chat"
        component={ChatStack}
        options={{
          tabBarIcon: chatIcon,
          tabBarBadge: totalUnread > 0 ? totalUnread : undefined,
        }}
      />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarIcon: profileIcon }} />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ tabBarIcon: settingsIcon }}
      />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { mode } = useTheme();
  // The AI screen is called what it does in this mode. Memoised so the stack is not handed new options every render.
  const dateIdeasOptions = useMemo(
    () => ({
      title: AI_COPY[mode].title,
      headerTintColor: colors.ai,
      presentation: "modal" as const,
    }),
    [mode],
  );
  return (
    <NavigationContainer ref={navigationRef} onReady={flushPendingNavigation}>
      <RootStack.Navigator>
        <RootStack.Screen name="Tabs" component={Tabs} options={noHeader} />
        <RootStack.Screen name="DateIdeas" component={DateIdeasScreen} options={dateIdeasOptions} />
        <RootStack.Screen
          name="ProfileEdit"
          component={ProfileEditScreen}
          options={profileEditOptions}
        />
        <RootStack.Screen name="Legal" component={LegalScreen} options={legalOptions} />
        <RootStack.Screen
          name="ValuesInterview"
          component={ValuesInterviewScreen}
          options={valuesInterviewOptions}
        />
      </RootStack.Navigator>
    </NavigationContainer>
  );
}
