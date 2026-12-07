import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "./src/auth/AuthContext";
import { Button, Centered } from "./src/components/ui";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { AuthScreen } from "./src/screens/AuthScreen";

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
  return status === "signedIn" ? <RootNavigator /> : <AuthScreen />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Root />
        <StatusBar style="auto" />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
