import { Image, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useMatchActions } from "../chat/MatchActionsContext";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import type { Gender, Mode } from "@hackrift/shared";
import { useMatchLabel, useMatchMode } from "../mode/useMatchMode";
import { ChatLabelPill } from "../components/ChatLabelPill";
import { DefaultAvatar } from "../components/DefaultAvatar";
import { ChatListScreen } from "../screens/ChatListScreen";
import { ChatRoomScreen, type ChatStackParams } from "../screens/ChatRoomScreen";
import { ViewProfileScreen } from "../screens/ViewProfileScreen";
import { viewProfileParams } from "../profile/viewProfileLogic";

const Stack = createNativeStackNavigator<ChatStackParams>();

/** The "..." button at the right of the chat header: View Profile / Unmatch. After an unmatch it returns to the list. */
function ChatOptionsButton({
  matchId,
  name,
  matchMode,
}: {
  matchId: string;
  name: string;
  matchMode?: Mode;
}) {
  const mode = useMatchMode(matchId, matchMode);
  const label = useMatchLabel(matchId, mode);
  const { openMenu } = useMatchActions();
  return (
    <Pressable
      testID="chat-options"
      accessibilityRole="button"
      accessibilityLabel="Chat options"
      hitSlop={10}
      onPress={() => openMenu({ matchId, name, matchMode: mode, label }, { inRoom: true })}
      style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name="ellipsis-vertical" size={22} color="#14141a" />
    </Pressable>
  );
}

/**
 * The back arrow at the left of the chat header: returns to the chat list (the tab bar stays visible, so Swipe and
 * its "Ask AI" button are one tap away). If the room was opened with nothing behind it (e.g. from a notification),
 * it goes to the list instead of doing nothing.
 */
export function ChatBackButton() {
  const navigation = useNavigation<{
    canGoBack: () => boolean;
    goBack: () => void;
    navigate: (s: "ChatList") => void;
  }>();
  return (
    <Pressable
      testID="chat-back"
      accessibilityRole="button"
      accessibilityLabel="Back to chats"
      hitSlop={12}
      onPress={() =>
        navigation.canGoBack() ? navigation.goBack() : navigation.navigate("ChatList")
      }
      style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name="arrow-back" size={24} color="#14141a" />
    </Pressable>
  );
}

function PartnerHeader({
  matchId,
  name,
  photo,
  gender,
  matchMode,
}: {
  matchId: string;
  name: string;
  photo?: string;
  gender?: Gender;
  matchMode?: Mode;
}) {
  // The match's own mode; falls back to the chat list's copy, then the current mode, when opened from a notification.
  const mode = useMatchMode(matchId, matchMode);
  const label = useMatchLabel(matchId, mode);
  const navigation = useNavigation<{ navigate: (s: "ViewProfile", p: object) => void }>();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      {/* Avatar and name open the partner's full profile. */}
      <Pressable
        testID="chat-header-profile"
        accessibilityRole="button"
        accessibilityLabel={`View ${name}'s profile`}
        hitSlop={6}
        onPress={() =>
          navigation.navigate("ViewProfile", viewProfileParams({ matchId, matchMode: mode }))
        }
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          flexShrink: 1,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        {photo ? (
          <Image source={{ uri: photo }} style={{ width: 32, height: 32, borderRadius: 16 }} />
        ) : (
          <DefaultAvatar gender={gender} size={32} />
        )}
        <Text style={{ fontSize: 17, fontWeight: "700", flexShrink: 1 }} numberOfLines={1}>
          {name}
        </Text>
      </Pressable>
      <ChatLabelPill label={label} mode={mode} />
    </View>
  );
}

export function ChatStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="ChatList" component={ChatListScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="ChatRoom"
        component={ChatRoomScreen}
        // One entry per chat, so opening a different chat from a notification pushes instead of re-using the open one.
        getId={({ params }) => params.matchId}
        options={({ route }) => ({
          title: route.params.name,
          headerBackVisible: false,
          headerLeft: () => <ChatBackButton />,
          headerRight: () => (
            <ChatOptionsButton
              matchId={route.params.matchId}
              name={route.params.name}
              matchMode={route.params.matchMode}
            />
          ),
          headerTitle: () => (
            <PartnerHeader
              matchId={route.params.matchId}
              name={route.params.name}
              photo={route.params.photo}
              gender={route.params.gender}
              matchMode={route.params.matchMode}
            />
          ),
        })}
      />
      <Stack.Screen
        name="ViewProfile"
        component={ViewProfileScreen}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
}
