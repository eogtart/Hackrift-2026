import { Image, Modal, StyleSheet, Text, View } from "react-native";
import type { DeckCard } from "@hackrift/shared";
import { colors, spacing } from "../theme";
import { Button } from "./ui";

export function MatchModal({
  card,
  onClose,
  onSendMessage,
}: {
  card: DeckCard | null;
  onClose: () => void;
  /** Closes the modal and opens the conversation. */
  onSendMessage: () => void;
}) {
  return (
    <Modal visible={card !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>It&apos;s a match!</Text>
          {card ? (
            <>
              <Image source={{ uri: card.photos[0] }} style={styles.photo} />
              <Text style={styles.text}>You and {card.displayName} liked each other.</Text>
            </>
          ) : null}
          <Button title="Send message" onPress={onSendMessage} style={{ alignSelf: "stretch" }} />
          <Button
            title="Keep swiping"
            variant="outline"
            onPress={onClose}
            style={{ alignSelf: "stretch", marginTop: spacing.sm }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  sheet: {
    backgroundColor: colors.bg,
    borderRadius: 20,
    padding: spacing.lg,
    alignItems: "center",
    alignSelf: "stretch",
  },
  title: { fontSize: 28, fontWeight: "800", color: colors.primary, marginBottom: spacing.md },
  photo: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.chip,
    marginBottom: spacing.md,
  },
  text: { fontSize: 16, color: colors.text, marginBottom: spacing.lg, textAlign: "center" },
});
