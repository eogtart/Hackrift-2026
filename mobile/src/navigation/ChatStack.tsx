import { Image, Pressable, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import type { Gender, Mode } from "@hackrift/shared";
import { useMatchMode } from "../mode/useMatchMode";
import { themeFor } from "../mode/modeTheme";
import { DefaultAvatar } from "../components/DefaultAvatar";
import { ChatListScreen } from "../screens/ChatListScreen";
import { ChatRoomScreen, type ChatStackParams } from "../screens/ChatRoomScreen";
import { ViewProfileScreen } from "../screens/ViewProfileScreen";
import { viewProfileParams } from "../profile/viewProfileLogic";

const Stack = createNativeStackNavigator<ChatStackParams>();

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
  const t = themeFor(mode);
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
      <View
        accessibilityLabel={`${t.label} match`}
        style={{
          backgroundColor: t.tint,
          borderColor: t.primary,
          borderWidth: 1,
          borderRadius: 999,
          paddingHorizontal: 8,
          paddingVertical: 2,
        }}
      >
        <Text style={{ color: t.primary, fontSize: 11, fontWeight: "800" }}>
          {mode === "friends" ? "🤝 Friends Mode" : "❤️ Dating Mode"}
        </Text>
      </View>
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
