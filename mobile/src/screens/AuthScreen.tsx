import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { loginSchema, registerSchema } from "@hackrift/shared";
import { isApiError } from "../api/client";
import { authApi, demoApi, interviewApi, profileApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { clearTokens, saveTokens } from "../auth/tokenStorage";
import { DEMO_AVAILABLE, DEMO_BUTTON_VISIBLE } from "../demo/demoConfig";
import { enterDemoMode } from "../demo/demoLogic";
import { saveCachedMode } from "../mode/modeCache";
import { Button, Field } from "../components/ui";
import { colors, spacing } from "../theme";

export function AuthScreen() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoStep, setDemoStep] = useState<string | null>(null);

  // Demo Mode (hackathon recording): one tap signs in as demo@test.com, creating the account and profile on first use.
  const enterDemo = async () => {
    setFormError(null);
    setBusy(true);
    try {
      await enterDemoMode({
        login: authApi.login,
        register: authApi.register,
        saveTokens,
        clearTokens,
        createProfile: profileApi.save,
        resetDemo: demoApi.reset,
        cacheMode: saveCachedMode,
        interviewStatus: interviewApi.status,
        submitInterview: interviewApi.submit,
        signIn: login,
        onStep: setDemoStep,
      });
    } catch (e) {
      setFormError(
        isApiError(e)
          ? e.message
          : e instanceof Error && e.message
            ? e.message
            : "Could not reach the server. Check your connection.",
      );
    } finally {
      setBusy(false);
      setDemoStep(null);
    }
  };

  const submit = async () => {
    setFormError(null);
    const parsed =
      mode === "login"
        ? loginSchema.safeParse({ email, password })
        : registerSchema.safeParse({ email, password, pdpaConsent: consent });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    setErrors({});
    setBusy(true);
    try {
      if (mode === "login") await login(loginSchema.parse({ email, password }));
      else await register(registerSchema.parse({ email, password, pdpaConsent: consent }));
    } catch (e) {
      setFormError(
        isApiError(e) ? e.message : "Could not reach the server. Check your connection.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>KakiCampus</Text>
          <Text style={styles.subtitle}>
            {mode === "login" ? "Welcome back" : "Create your account"}
          </Text>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            error={errors.email}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            placeholder="you@u.nus.edu"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            secureTextEntry
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            placeholder={mode === "register" ? "At least 10 characters" : undefined}
          />
          {mode === "register" ? (
            <View style={styles.consent}>
              <Switch value={consent} onValueChange={setConsent} />
              <Text style={styles.consentText}>
                I consent to KakiCampus collecting and using my personal data to provide matching
                (PDPA).
              </Text>
            </View>
          ) : null}
          {errors.pdpaConsent ? <Text style={styles.error}>{errors.pdpaConsent}</Text> : null}
          {formError ? <Text style={styles.error}>{formError}</Text> : null}
          <Button title={mode === "login" ? "Log in" : "Sign up"} onPress={submit} loading={busy} />
          <Button
            variant="outline"
            style={{ marginTop: spacing.sm }}
            title={mode === "login" ? "Need an account? Sign up" : "Have an account? Log in"}
            onPress={() => {
              setMode(mode === "login" ? "register" : "login");
              setErrors({});
              setFormError(null);
            }}
          />
          {DEMO_AVAILABLE && DEMO_BUTTON_VISIBLE ? (
            <View style={styles.demo} testID="enter-demo-mode">
              <Button
                variant="outline"
                title={demoStep ?? "Enter Demo Mode"}
                onPress={() => void enterDemo()}
                loading={busy && demoStep !== null}
                disabled={busy}
              />
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.lg, justifyContent: "center", flexGrow: 1 },
  title: { fontSize: 32, fontWeight: "800", color: colors.primary },
  subtitle: { fontSize: 16, color: colors.muted, marginBottom: spacing.lg },
  consent: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  consentText: { flex: 1, fontSize: 13, color: colors.muted },
  error: { color: colors.danger, marginBottom: spacing.md },
  demo: { marginTop: spacing.lg },
});
