import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { ChatListScreen } from "../screens/ChatListScreen";
import { ChatRoomScreen, type ChatStackParams } from "../screens/ChatRoomScreen";

const Stack = createNativeStackNavigator<ChatStackParams>();

export function ChatStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="ChatList" component={ChatListScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="ChatRoom"
        component={ChatRoomScreen}
        // One entry per chat, so opening a different chat from a notification pushes instead of re-using the open one.
        getId={({ params }) => params.matchId}
        options={({ route }) => ({ title: route.params.name })}
      />
    </Stack.Navigator>
  );
}
