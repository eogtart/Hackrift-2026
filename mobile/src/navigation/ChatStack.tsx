import { Image, Text, View } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { ChatListScreen } from "../screens/ChatListScreen";
import { ChatRoomScreen, type ChatStackParams } from "../screens/ChatRoomScreen";

const Stack = createNativeStackNavigator<ChatStackParams>();

function PartnerHeader({ name, photo }: { name: string; photo?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      {photo ? (
        <Image source={{ uri: photo }} style={{ width: 32, height: 32, borderRadius: 16 }} />
      ) : null}
      <Text style={{ fontSize: 17, fontWeight: "700" }} numberOfLines={1}>
        {name}
      </Text>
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
          headerTitle: () => <PartnerHeader name={route.params.name} photo={route.params.photo} />,
        })}
      />
    </Stack.Navigator>
  );
}
