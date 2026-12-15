import { Image } from "expo-image";
import { X } from "lucide-react-native";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, fonts, spacing } from "@/constants/theme";
import { formatHour } from "@/lib/chat";
import { imageUrl } from "@/lib/imageUrl";
import type { Message } from "@/types/message";

// Photo d'un message de la messagerie, ouverte en plein écran, avec son
// auteur et l'heure d'envoi en bas.
export function ImageViewer({
  message,
  onClose,
}: {
  // null : aperçu fermé.
  message: Message | null;
  onClose: () => void;
}) {
  const image = imageUrl(message?.message_image ?? null);

  return (
    <Modal
      visible={message !== null && image !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.viewer}>
        {image && (
          <Image
            source={image}
            style={styles.image}
            contentFit="contain"
            transition={200}
            accessibilityLabel={
              message?.message_text || "Photo envoyée dans la messagerie"
            }
          />
        )}

        <SafeAreaView edges={["top"]} style={styles.top}>
          <Pressable
            onPress={onClose}
            hitSlop={8}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Fermer la photo"
          >
            <X size={26} color={colors.neutral} />
          </Pressable>
        </SafeAreaView>

        {message && (
          <SafeAreaView edges={["bottom"]} style={styles.bottom}>
            <Text style={styles.author} numberOfLines={1}>
              {message.user_username}
              <Text style={styles.hour}>
                {" · "}
                {formatHour(message.message_date)}
              </Text>
            </Text>
            {message.message_text !== "" && (
              <Text style={styles.text} numberOfLines={4}>
                {message.message_text}
              </Text>
            )}
          </SafeAreaView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  viewer: {
    flex: 1,
    backgroundColor: "#000",
  },
  image: {
    flex: 1,
  },
  top: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    alignItems: "flex-end",
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    gap: spacing.xs,
    padding: spacing.md,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  author: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.neutral,
  },
  hour: {
    fontFamily: fonts.regular,
    color: "rgba(255, 255, 255, 0.75)",
  },
  text: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.neutral,
  },
});
