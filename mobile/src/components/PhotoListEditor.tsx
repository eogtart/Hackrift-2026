import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { MAX_PHOTOS } from "@hackrift/shared";
import { pickDummyPhoto, submitPhotoUrl } from "../profile/profileEditLogic";
import { colors, spacing } from "../theme";
import { Button } from "./ui";

/** One photo with a remove (x) button. If the URL does not load as an image, a warning is drawn over it. */
function PhotoTile({ url, onRemove }: { url: string; onRemove: () => void }) {
  const [failed, setFailed] = useState(false);
  return (
    <View style={styles.tile} testID="photo-tile">
      <Image
        source={{ uri: url }}
        style={styles.photo}
        resizeMode="cover"
        onError={() => setFailed(true)}
      />
      {failed ? (
        <View style={styles.broken} testID="photo-failed" pointerEvents="none">
          <Text style={styles.brokenIcon}>⚠️</Text>
          <Text style={styles.brokenText}>Can&apos;t load image</Text>
        </View>
      ) : null}
      <Pressable
        testID="photo-remove"
        accessibilityRole="button"
        accessibilityLabel="Remove photo"
        hitSlop={6}
        onPress={onRemove}
        style={styles.remove}
      >
        <Text style={styles.removeText}>×</Text>
      </Pressable>
    </View>
  );
}

/**
 * The photo section of the profile forms: grid with remove buttons, "Add random photo" (quick testing) and a row to
 * paste an http(s) image URL. URL input only, no uploads. At most MAX_PHOTOS; both add buttons switch off at the limit.
 */
export function PhotoListEditor({
  photos,
  onChange,
  error,
  minPhotos = 0,
}: {
  photos: string[];
  onChange: (next: string[]) => void;
  /** An error from the parent (e.g. "Add at least one photo"). Local add/remove problems are shown by this component. */
  error?: string;
  /** Photos that cannot be removed: the edit screen keeps at least one. */
  minPhotos?: number;
}) {
  const [input, setInput] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const full = photos.length >= MAX_PHOTOS;

  const addUrl = () => {
    const res = submitPhotoUrl(photos, input);
    setLocalError(res.error);
    setInput(res.input); // cleared on success, kept on failure so it can be fixed
    if (!res.error) onChange(res.photos);
  };
  const addRandom = () => {
    const url = pickDummyPhoto(photos);
    if (!url) return;
    setLocalError(null);
    onChange([...photos, url]);
  };
  const drop = (url: string) => {
    if (photos.length <= minPhotos) return setLocalError("Keep at least one photo.");
    setLocalError(null);
    onChange(photos.filter((p) => p !== url));
  };

  const shown = localError ?? error;
  return (
    <View>
      <Text style={styles.label} testID="photos-count">
        Photos ({photos.length}/{MAX_PHOTOS})
      </Text>
      <View style={styles.grid}>
        {photos.map((url) => (
          <PhotoTile key={url} url={url} onRemove={() => drop(url)} />
        ))}
      </View>
      {shown ? (
        <Text style={styles.error} testID="photos-error">
          {shown}
        </Text>
      ) : null}
      <Button
        title="Add random photo"
        variant="outline"
        disabled={full}
        onPress={addRandom}
        style={styles.random}
      />
      <View style={styles.urlRow}>
        <TextInput
          testID="photo-url-input"
          style={[styles.input, localError ? { borderColor: colors.danger } : null]}
          value={input}
          onChangeText={(t) => {
            setInput(t);
            if (localError) setLocalError(null);
          }}
          placeholder="Paste an image URL (e.g., https://...)"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          editable={!full}
          onSubmitEditing={addUrl}
          returnKeyType="done"
        />
        <Button title="Add Photo" disabled={full} onPress={addUrl} style={styles.addBtn} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "600", color: colors.muted, marginBottom: spacing.xs },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.sm },
  tile: { width: 104, height: 104, borderRadius: 10, overflow: "hidden" },
  photo: { width: 104, height: 104, backgroundColor: colors.chip },
  broken: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.chip,
    alignItems: "center",
    justifyContent: "center",
    padding: 4,
  },
  brokenIcon: { fontSize: 22 },
  brokenText: { fontSize: 11, color: colors.danger, textAlign: "center", fontWeight: "600" },
  remove: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  removeText: { color: "#FFFFFF", fontSize: 18, lineHeight: 20, fontWeight: "700" },
  error: { color: colors.danger, fontSize: 13, marginBottom: spacing.sm },
  random: { marginBottom: spacing.sm },
  urlRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.lg },
  input: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 15,
    color: colors.text,
  },
  addBtn: { paddingHorizontal: 14 },
});
