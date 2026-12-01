import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import {
  Camera,
  ChevronRight,
  LockKeyhole,
  LogOut,
  type LucideIcon,
  Pencil,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/ScreenHeader";
import { UsernameFormModal } from "@/components/UsernameFormModal";
import { colors, fonts, spacing } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { ApiError, api } from "@/lib/api";
import { imageUrl } from "@/lib/imageUrl";
import { photoFile, pickPhoto } from "@/lib/photos";

export default function ProfileScreen() {
  const { user, updateUser, refreshUser, logout } = useAuth();
  const [isUsernameOpen, setIsUsernameOpen] = useState(false);
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);

  // Le profil a pu être modifié sur le site entre-temps.
  useFocusEffect(
    useCallback(() => {
      refreshUser();
    }, [refreshUser]),
  );

  if (!user) return null;

  const photo = imageUrl(user.picture);

  const changePhoto = async () => {
    setIsSavingPhoto(true);
    try {
      const uri = await pickPhoto({ square: true });
      if (!uri) return;

      const body = new FormData();
      body.append("photo", photoFile(uri, "profil.jpg"));
      const { photoUrl } = await api<{ photoUrl: string }>(
        `/api/users/${user.id}/photo`,
        { method: "POST", body },
      );
      updateUser({ picture: photoUrl });
    } catch (error) {
      Alert.alert(
        "La photo n'a pas été modifiée",
        error instanceof ApiError
          ? error.message
          : "Impossible de préparer cette photo.",
      );
    } finally {
      setIsSavingPhoto(false);
    }
  };

  const changeUsername = async (username: string) => {
    try {
      await api(`/api/users/${user.id}`, {
        method: "PUT",
        body: { user_name: username },
      });
      updateUser({ username });
      setIsUsernameOpen(false);
    } catch (error) {
      return error instanceof ApiError ? error.message : "Erreur serveur";
    }
  };

  const confirmLogout = () =>
    Alert.alert("Se déconnecter ?", undefined, [
      { text: "Annuler", style: "cancel" },
      { text: "Se déconnecter", style: "destructive", onPress: logout },
    ]);

  return (
    <SafeAreaView
      style={styles.container}
      edges={["top", "left", "right", "bottom"]}
    >
      <ScreenHeader title="Mon profil" />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.identity}>
          <View style={styles.avatar}>
            {photo ? (
              <Image
                source={photo}
                style={styles.avatarImage}
                contentFit="cover"
                accessibilityLabel="Ma photo de profil"
              />
            ) : (
              <Text style={styles.avatarInitial}>
                {user.username.charAt(0).toUpperCase()}
              </Text>
            )}
            {isSavingPhoto && (
              <View style={styles.avatarLoading}>
                <ActivityIndicator color={colors.neutral} />
              </View>
            )}
          </View>
          <Text style={styles.username}>{user.username}</Text>
          <Text style={styles.email}>{user.email}</Text>
        </View>

        <ProfileEntry
          Icon={Camera}
          title="Changer la photo de profil"
          disabled={isSavingPhoto}
          onPress={changePhoto}
        />
        <ProfileEntry
          Icon={Pencil}
          title="Changer le pseudo"
          onPress={() => setIsUsernameOpen(true)}
        />
        <ProfileEntry
          Icon={LockKeyhole}
          title="Changer le mot de passe"
          onPress={() => router.push("/mot-de-passe")}
        />

        <Pressable
          onPress={confirmLogout}
          style={({ pressed }) => [
            styles.entry,
            styles.logout,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
        >
          <View style={[styles.icon, styles.logoutIcon]}>
            <LogOut size={22} color={colors.negative} />
          </View>
          <Text style={[styles.entryTitle, styles.logoutTitle]}>
            Se déconnecter
          </Text>
        </Pressable>
      </ScrollView>

      <UsernameFormModal
        visible={isUsernameOpen}
        initialUsername={user.username}
        onCancel={() => setIsUsernameOpen(false)}
        onSubmit={changeUsername}
      />
    </SafeAreaView>
  );
}

function ProfileEntry({
  Icon,
  title,
  disabled = false,
  onPress,
}: {
  Icon: LucideIcon;
  title: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.entry,
        (pressed || disabled) && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      <View style={styles.icon}>
        <Icon size={22} color={colors.title} />
      </View>
      <Text style={styles.entryTitle}>{title}</Text>
      <ChevronRight size={20} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  body: {
    gap: spacing.md,
    padding: spacing.md,
  },
  identity: {
    alignItems: "center",
    paddingVertical: spacing.md,
  },
  avatar: {
    width: 112,
    height: 112,
    marginBottom: spacing.md,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: 56,
    borderWidth: 3,
    borderColor: colors.accent,
    backgroundColor: colors.neutral,
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarInitial: {
    fontFamily: fonts.bold,
    fontSize: 40,
    color: colors.accentDark,
  },
  avatarLoading: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  username: {
    fontFamily: fonts.bold,
    fontSize: 20,
    color: colors.title,
    textAlign: "center",
  },
  email: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
  },
  entry: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.neutral,
  },
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "#fbf2ed",
  },
  entryTitle: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  logout: {
    marginTop: spacing.md,
  },
  logoutIcon: {
    backgroundColor: "#fdecec",
  },
  logoutTitle: {
    color: colors.negative,
  },
  pressed: {
    opacity: 0.7,
  },
});
