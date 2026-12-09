import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Alert, Text } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "./src/auth/AuthContext";
import { Button, Centered } from "./src/components/ui";
import { ChatStoreProvider } from "./src/chat/ChatStore";
import { MatchActionsProvider } from "./src/chat/MatchActionsContext";
import { MatchProvider } from "./src/match/MatchContext";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { ProfileProvider } from "./src/profile/ProfileContext";
import { ThemeProvider } from "./src/mode/ThemeProvider";
import { PushNotificationProvider } from "./src/push/PushNotificationProvider";
import { AuthScreen } from "./src/screens/AuthScreen";
import { DemoProvider } from "./src/demo/DemoContext";
import { SwipeFiltersProvider } from "./src/swipe/SwipeFiltersContext";
import { SocketProvider } from "./src/socket/SocketContext";
import { WebShell } from "./src/components/WebShell";

function Root() {
  const { status, error, retry } = useAuth();
  if (status === "loading") {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }
  if (status === "error") {
    return (
      <Centered>
        <Text style={{ marginBottom: 16, textAlign: "center" }}>
          {error ?? "Cannot reach the server."}
        </Text>
        <Button title="Retry" onPress={retry} />
      </Centered>
    );
  }
  if (status !== "signedIn") return <AuthScreen />;
  // Mounted only while signed in: logging in connects the socket, logging out disconnects it.
  return (
    <ProfileProvider onModeSwitchFailed={(title, message) => Alert.alert(title, message)}>
      <SwipeFiltersProvider>
        <DemoProvider>
          <ThemeProvider>
            <SocketProvider>
              <ChatStoreProvider>
                <PushNotificationProvider>
                  <MatchProvider>
                    <MatchActionsProvider>
                      <RootNavigator />
                    </MatchActionsProvider>
                  </MatchProvider>
                </PushNotificationProvider>
              </ChatStoreProvider>
            </SocketProvider>
          </ThemeProvider>
        </DemoProvider>
      </SwipeFiltersProvider>
    </ProfileProvider>
  );
}

export default function App() {
  return (
    <WebShell>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <AuthProvider>
            <Root />
            <StatusBar style="auto" />
          </AuthProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </WebShell>
  );
}
