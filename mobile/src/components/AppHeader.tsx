import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts, spacing } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { imageUrl } from "@/lib/imageUrl";

export function AppHeader() {
  const { user } = useAuth();
  const photo = imageUrl(user?.picture);

  return (
    <View style={styles.header}>
      <View style={styles.brand}>
        <Image
          source={require("@/assets/images/ui/logo.png")}
          style={styles.logo}
        />
        <Text style={styles.brandText}>
          We<Text style={styles.brandItalic}>G</Text>ather
        </Text>
      </View>

      <Pressable
        onPress={() => router.push("/profil")}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Mon profil"
        style={styles.avatar}
      >
        {photo ? (
          <Image source={photo} style={styles.avatarImage} contentFit="cover" />
        ) : (
          <Text style={styles.avatarInitial}>
            {user?.username.charAt(0).toUpperCase()}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  logo: {
    width: 30,
    height: 30,
  },
  brandText: {
    fontFamily: fonts.bold,
    fontSize: 20,
    color: colors.accent,
  },
  brandItalic: {
    fontFamily: fonts.boldItalic,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: colors.neutral,
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarInitial: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.accentDark,
  },
});
