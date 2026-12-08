import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  Alert,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  View,
} from "react-native";
import type { Mode } from "@hackrift/shared";
import { isApiError } from "../api/client";
import { notificationApi } from "../api/endpoints";
import { Button } from "../components/ui";
import { themeFor } from "../mode/modeTheme";
import { goToChatList, openViewProfile } from "../navigation/navigationRef";
import { viewProfileParams } from "../profile/viewProfileLogic";
import { colors, spacing } from "../theme";
import { useChatStore } from "./ChatStore";
import {
  LABEL_PRESETS,
  MAX_LABEL_LENGTH,
  MATCH_MENU_ITEMS,
  noticeFromUnread,
  normalizeLabel,
  type MatchMenuKey,
} from "./labelLogic";
import { getChatLabelBadge } from "../utils/chatLabelTheme";
import { confirmUnmatch, type AlertFn } from "./unmatch";

export interface MatchActionTarget {
  matchId: string;
  name: string;
  matchMode?: Mode;
  /** The chat's current label, to pre-fill Edit Label. */
  label?: string;
}

interface Ctx {
  /** The "..." menu: View Profile, Edit Label, Unmatch. `inRoom` returns to the chat list after an unmatch. */
  openMenu: (target: MatchActionTarget, opts?: { inRoom?: boolean }) => void;
}
const MatchActionsContext = createContext<Ctx | null>(null);

export function useMatchActions(): Ctx {
  const ctx = useContext(MatchActionsContext);
  if (!ctx) throw new Error("useMatchActions must be used inside <MatchActionsProvider>");
  return ctx;
}

const alertFn: AlertFn = (title, message, buttons) => Alert.alert(title, message, buttons);
const toast = (text: string) =>
  Platform.OS === "android" ? ToastAndroid.show(text, ToastAndroid.SHORT) : Alert.alert(text);
const NOTICE_MS = 4500;

/**
 * Everything that floats above the navigator for chats: the "..." menu, the Edit Label sheet, the banner for label
 * changes made by the other person (live, or collected while the app was closed). Plain overlays, not RN Modals.
 * Mount inside ChatStoreProvider, wrapping the navigator.
 */
export function MatchActionsProvider({ children }: { children: ReactNode }) {
  const store = useChatStore();
  const { unmatch, updateLabel, notices, pushNotices, dismissNotice, refresh } = store;
  const [menu, setMenu] = useState<{ target: MatchActionTarget; inRoom: boolean } | null>(null);
  const [edit, setEdit] = useState<MatchActionTarget | null>(null);

  const askUnmatch = useCallback(
    (t: MatchActionTarget, inRoom: boolean) =>
      confirmUnmatch({
        name: t.name,
        alert: alertFn,
        onConfirm: () => {
          void (async () => {
            try {
              await unmatch(t.matchId);
              if (inRoom) goToChatList();
              toast("Unmatched");
            } catch (e) {
              Alert.alert(
                "Could not unmatch",
                isApiError(e) ? e.message : "Could not reach the server. Please try again.",
              );
            }
          })();
        },
      }),
    [unmatch],
  );

  const pick = useCallback(
    (key: MatchMenuKey) => {
      if (!menu) return;
      const { target, inRoom } = menu;
      setMenu(null);
      if (key === "profile") openViewProfile(viewProfileParams(target));
      else if (key === "label") setEdit(target);
      else askUnmatch(target, inRoom);
    },
    [menu, askUnmatch],
  );

  const value = useMemo<Ctx>(
    () => ({ openMenu: (target, opts) => setMenu({ target, inRoom: !!opts?.inRoom }) }),
    [],
  );

  // Label changes made while the app was closed: fetched on launch and every time the app returns to the foreground.
  useEffect(() => {
    const load = () =>
      void notificationApi
        .unread()
        .then((r) => {
          pushNotices(r.notifications.map(noticeFromUnread));
          // a chat may have moved to another mode, or been renamed, while the app was closed
          if (r.notifications.length) void refresh();
        })
        .catch(() => undefined); // best effort: the next foreground retries
    load();
    const sub = AppState.addEventListener("change", (s) => s === "active" && load());
    return () => sub.remove();
  }, [pushNotices, refresh]);

  const shown = notices[0];
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => dismissNotice(shown.id), NOTICE_MS);
    return () => clearTimeout(t);
  }, [shown, dismissNotice]);

  return (
    <MatchActionsContext.Provider value={value}>
      <View style={styles.root}>
        {children}
        {shown ? (
          <Pressable
            testID="notice-banner"
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            onPress={() => dismissNotice(shown.id)}
            style={styles.banner}
          >
            <Text style={styles.bannerText}>{shown.message}</Text>
          </Pressable>
        ) : null}
        {menu ? (
          <MenuSheet name={menu.target.name} onPick={pick} onClose={() => setMenu(null)} />
        ) : null}
        {edit ? (
          <EditLabelSheet
            target={edit}
            onClose={() => setEdit(null)}
            onSave={async (label) => {
              try {
                await updateLabel(edit.matchId, label);
                setEdit(null);
              } catch (e) {
                return isApiError(e) ? e.message : "Could not reach the server. Please try again.";
              }
              return null;
            }}
          />
        ) : null}
      </View>
    </MatchActionsContext.Provider>
  );
}

function MenuSheet({
  name,
  onPick,
  onClose,
}: {
  name: string;
  onPick: (key: MatchMenuKey) => void;
  onClose: () => void;
}) {
  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu" />
      <View style={styles.sheet} testID="match-menu">
        <Text style={styles.sheetTitle} numberOfLines={1}>
          {name}
        </Text>
        {MATCH_MENU_ITEMS.map((item) => (
          <Pressable
            key={item.key}
            testID={`menu-${item.key}`}
            accessibilityRole="button"
            onPress={() => onPick(item.key)}
            style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.chip }]}
          >
            <Text style={[styles.itemText, item.destructive && { color: colors.danger }]}>
              {item.label}
            </Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={({ pressed }) => [
            styles.item,
            styles.cancel,
            pressed && { backgroundColor: colors.chip },
          ]}
        >
          <Text style={[styles.itemText, { color: colors.muted }]}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

function EditLabelSheet({
  target,
  onClose,
  onSave,
}: {
  target: MatchActionTarget;
  onClose: () => void;
  onSave: (label: string) => Promise<string | null>;
}) {
  const [text, setText] = useState(target.label ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const theme = themeFor(target.matchMode);
  const check = normalizeLabel(text);

  const save = async () => {
    if (!check.ok) return setError(check.error);
    setSaving(true);
    setError(await onSave(check.label));
    setSaving(false);
  };

  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.center}
        pointerEvents="box-none"
      >
        <View style={styles.card} testID="edit-label">
          <Text style={styles.sheetTitle}>Chat label for {target.name}</Text>
          <Text style={styles.hint}>Both of you will see it.</Text>
          <View style={styles.chips}>
            {LABEL_PRESETS.map((p) => {
              const selected = text.trim().toLowerCase() === p.toLowerCase();
              const b = getChatLabelBadge(p, target.matchMode ?? "friends");
              return (
                <Pressable
                  key={p}
                  testID={`preset-${p}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setText(p);
                    setError(null);
                  }}
                  // The chip previews the label's own look: soft tint + its colour; solid when chosen.
                  style={[
                    styles.chip,
                    { backgroundColor: b.backgroundColor, borderColor: b.borderColor },
                    selected && { backgroundColor: b.primary },
                  ]}
                >
                  <Text style={[styles.chipText, { color: selected ? "#FFFFFF" : b.textColor }]}>
                    {b.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            testID="label-input"
            style={[styles.input, error ? { borderColor: colors.danger } : null]}
            value={text}
            onChangeText={(t) => {
              setText(t);
              setError(null);
            }}
            maxLength={MAX_LABEL_LENGTH}
            placeholder="Or type your own"
            placeholderTextColor={colors.muted}
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={() => void save()}
          />
          <Text style={styles.counter}>
            {text.length}/{MAX_LABEL_LENGTH}
          </Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.row}>
            <Button title="Cancel" variant="outline" onPress={onClose} style={styles.half} />
            <Button
              title="Save"
              color={theme.primary}
              disabled={!check.ok}
              loading={saving}
              onPress={() => void save()}
              style={styles.half}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 900,
    elevation: 900,
    justifyContent: "flex-end",
  },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.text,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  item: { paddingVertical: 14, paddingHorizontal: spacing.md },
  itemText: { fontSize: 17, color: colors.text },
  cancel: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    marginTop: spacing.xs,
  },
  center: { flex: 1, justifyContent: "center", padding: spacing.lg },
  card: { backgroundColor: colors.bg, borderRadius: 18, padding: spacing.md },
  hint: {
    color: colors.muted,
    paddingHorizontal: spacing.md,
    marginTop: -spacing.xs,
    marginBottom: spacing.sm,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
  },
  chip: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: { fontSize: 14, fontWeight: "700" },
  input: {
    marginHorizontal: spacing.md,
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text,
  },
  counter: {
    alignSelf: "flex-end",
    marginRight: spacing.md,
    marginTop: 2,
    fontSize: 12,
    color: colors.muted,
  },
  error: { color: colors.danger, marginHorizontal: spacing.md, marginTop: spacing.xs },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
  },
  half: { flex: 1 },
  banner: {
    position: "absolute",
    top: 48,
    left: spacing.md,
    right: spacing.md,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: "#14141a",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
  },
  bannerText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
});
