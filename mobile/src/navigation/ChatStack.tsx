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
        options={({ route }) => ({ title: route.params.name })}
      />
    </Stack.Navigator>
  );
}
