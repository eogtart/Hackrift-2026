import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { MAX_PHOTOS } from "@hackrift/shared";
import { pickedPhotoToDataUri } from "../profile/pickedPhoto";
import { appendPhoto, canAddPhoto } from "../profile/profileEditLogic";
import { colors, spacing } from "../theme";
import { Button } from "./ui";

/** One photo with a remove (x) button. If it does not render as an image, a warning is drawn over it. */
function PhotoTile({ uri, onRemove }: { uri: string; onRemove: () => void }) {
  const [failed, setFailed] = useState(false);
  return (
    <View style={styles.tile} testID="photo-tile">
      <Image
        source={{ uri }}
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
 * The photo section of the profile forms: the grid (each photo has a remove button) and "Add Photo from Gallery".
 * A pick is stored as a compressed base64 data URI inside the profile, so no cloud storage is needed. Photos are
 * optional: with none, other people see a default avatar. At most MAX_PHOTOS.
 */
export function PhotoListEditor({
  photos,
  onChange,
  error,
}: {
  photos: string[];
  onChange: (next: string[]) => void;
  /** An error from the parent. Problems with a pick are shown by this component. */
  error?: string;
}) {
  const [localError, setLocalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const full = !canAddPhoto(photos);

  const addFromGallery = async () => {
    if (full || busy) return;
    setBusy(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          "Photo access needed",
          "KakiCampus needs access to your photos to add a picture. You can turn this on in your phone's Settings.",
        );
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 5],
        quality: 0.4,
        base64: true,
      });
      if (res.canceled) return;
      const uri = res.assets[0] ? await pickedPhotoToDataUri(res.assets[0]) : null;
      if (!uri) return setLocalError("Could not read that photo. Please try another.");
      setLocalError(null);
      onChange(appendPhoto(photos, uri));
    } catch {
      setLocalError("Could not open your photos. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const shown = localError ?? error;
  return (
    <View>
      <Text style={styles.label} testID="photos-count">
        Photos ({photos.length}/{MAX_PHOTOS})
      </Text>
      {photos.length === 0 ? (
        <Text style={styles.hint}>
          Photos are optional. Without one, people see a default avatar.
        </Text>
      ) : null}
      <View style={styles.grid}>
        {photos.map((uri, i) => (
          <PhotoTile
            key={`${i}-${uri.length}-${uri.slice(-24)}`}
            uri={uri}
            onRemove={() => {
              setLocalError(null);
              onChange(photos.filter((_, j) => j !== i));
            }}
          />
        ))}
      </View>
      {shown ? (
        <Text style={styles.error} testID="photos-error">
          {shown}
        </Text>
      ) : null}
      <Button
        title="Add Photo from Gallery"
        variant="outline"
        disabled={full}
        loading={busy}
        onPress={() => void addFromGallery()}
        style={styles.add}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "600", color: colors.muted, marginBottom: spacing.xs },
  hint: { fontSize: 13, color: colors.muted, marginBottom: spacing.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.sm },
  tile: { width: 104, height: 130, borderRadius: 10, overflow: "hidden" },
  photo: { width: 104, height: 130, backgroundColor: colors.chip },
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
  add: { marginBottom: spacing.lg },
});
