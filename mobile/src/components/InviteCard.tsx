import { LinearGradient } from "expo-linear-gradient";
import { Share2 } from "lucide-react-native";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";

import {
  buttonGradient,
  buttonShadow,
  colors,
  fonts,
  spacing,
} from "@/constants/theme";

// Tuile avec le code de l'événement et le bouton « Inviter » (partage du
// code par les applications du téléphone).
export function InviteCard({
  eventName,
  code,
}: {
  eventName: string;
  code: string;
}) {
  const shareCode = () => {
    Share.share({
      message: `Rejoins « ${eventName} » sur WeGather avec le code ${code}`,
    });
  };

  return (
    <View style={styles.card}>
      <View>
        <Text style={styles.label}>Code de l'événement</Text>
        <Text style={styles.code} selectable>
          {code}
        </Text>
      </View>
      <Pressable
        onPress={shareCode}
        style={({ pressed }) => [
          styles.share,
          buttonShadow,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel="Partager le code de l'événement"
      >
        <LinearGradient
          colors={buttonGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.shareGradient}
        >
          <Share2 size={18} color={colors.neutral} />
          <Text style={styles.shareText}>Inviter</Text>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.md + 4,
    borderRadius: 16,
    backgroundColor: colors.neutral,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  label: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
  },
  code: {
    fontFamily: fonts.bold,
    fontSize: 22,
    letterSpacing: 3,
    color: colors.title,
  },
  share: {
    borderRadius: 20,
  },
  shareGradient: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 2,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderRadius: 20,
  },
  shareText: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.neutral,
  },
  pressed: {
    opacity: 0.7,
  },
});
