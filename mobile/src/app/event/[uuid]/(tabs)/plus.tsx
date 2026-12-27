import { type Href, router } from "expo-router";
import {
  Bell,
  BellOff,
  ChevronRight,
  Flag,
  Images,
  LogOut,
  type LucideIcon,
  Pencil,
  Trash2,
  UsersRound,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/ScreenHeader";
import { buttonShadow, colors, fonts, spacing } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useEvent } from "@/context/EventContext";
import { ApiError, api } from "@/lib/api";

// Les rubriques qui n'ont pas leur propre onglet.
export default function PlusScreen() {
  const { uuid, event, group } = useEvent();
  const { user } = useAuth();
  const [isExiting, setIsExiting] = useState(false);
  // null pendant le chargement ; la ligne est masquée si l'état n'a pas
  // pu être lu (hors connexion).
  const [muted, setMuted] = useState<boolean | null>(null);
  const [notificationsUnavailable, setNotificationsUnavailable] =
    useState(false);

  useEffect(() => {
    let isActive = true;
    api<{ muted: boolean }>(`/api/events/${uuid}/notifications`)
      .then((result) => {
        if (isActive) setMuted(result.muted);
      })
      .catch(() => {
        if (isActive) setNotificationsUnavailable(true);
      });
    return () => {
      isActive = false;
    };
  }, [uuid]);

  if (!event || !group) return null;

  const toggleNotifications = async (enabled: boolean) => {
    const previous = muted;
    setMuted(!enabled);
    try {
      await api(`/api/events/${uuid}/notifications`, {
        method: "PUT",
        body: { muted: !enabled },
      });
    } catch (error) {
      setMuted(previous);
      Alert.alert(
        "Impossible de changer les notifications",
        error instanceof ApiError ? error.message : "Erreur serveur",
      );
    }
  };
  const NotificationIcon = muted ? BellOff : Bell;

  const isHost = group.host_id === user?.id;

  // L'hôte ne peut pas quitter son événement : il peut le supprimer.
  const exit = isHost
    ? {
        Icon: Trash2,
        title: "Supprimer l'événement",
        subtitle: "Pour tous les membres, définitivement",
        path: `/api/event/delete/${uuid}`,
        confirmTitle: "Supprimer l'événement ?",
        confirmMessage: `« ${event.event_name} » sera supprimé pour tous les membres, avec ses messages, réservations, dépenses, tâches et photos. Cette action est définitive.`,
        confirmButton: "Supprimer",
        errorTitle: "Impossible de supprimer l'événement",
      }
    : {
        Icon: LogOut,
        title: "Quitter l'événement",
        subtitle: "Tu pourras revenir avec le code de l'événement",
        path: `/api/events/${uuid}/leave`,
        confirmTitle: "Quitter l'événement ?",
        confirmMessage: `Tu ne feras plus partie de « ${event.event_name} ». Pour revenir, il te faudra à nouveau le code de l'événement.`,
        confirmButton: "Quitter",
        errorTitle: "Impossible de quitter l'événement",
      };

  const exitEvent = async () => {
    setIsExiting(true);
    try {
      await api(exit.path, { method: "DELETE" });
      router.dismissTo("/");
    } catch (error) {
      setIsExiting(false);
      Alert.alert(
        exit.errorTitle,
        error instanceof ApiError ? error.message : "Erreur serveur",
      );
    }
  };

  const confirmExit = () =>
    Alert.alert(exit.confirmTitle, exit.confirmMessage, [
      { text: "Annuler", style: "cancel" },
      { text: exit.confirmButton, style: "destructive", onPress: exitEvent },
    ]);

  const memberCount = group.members.length;
  const entries: {
    Icon: LucideIcon;
    title: string;
    subtitle: string;
    href: Href;
  }[] = [
    {
      Icon: Images,
      title: "Galerie",
      subtitle: "Les photos de l'événement",
      href: { pathname: "/event/[uuid]/galerie", params: { uuid } },
    },
    {
      Icon: UsersRound,
      title: "Groupe",
      subtitle: `Infos, code d'invitation et ${memberCount} membre${memberCount > 1 ? "s" : ""}`,
      href: { pathname: "/event/[uuid]/groupe", params: { uuid } },
    },
  ];
  entries.push({
    Icon: Flag,
    title: "Signaler un problème",
    subtitle: "Un événement, un membre ou un bug",
    href: { pathname: "/event/[uuid]/signaler", params: { uuid } },
  });
  if (isHost) {
    entries.push({
      Icon: Pencil,
      title: "Modifier l'événement",
      subtitle: "Nom, dates, lieu, description et photo",
      href: { pathname: "/event/[uuid]/modifier", params: { uuid } },
    });
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScreenHeader title="Plus" subtitle={event.event_name} />
      <ScrollView contentContainerStyle={styles.body}>
        {!notificationsUnavailable && (
          <View style={[styles.entry, buttonShadow]}>
            <View style={styles.icon}>
              <NotificationIcon size={22} color={colors.title} />
            </View>
            <View style={styles.text}>
              <Text style={styles.title}>Notifications</Text>
              <Text style={styles.subtitle}>
                {muted
                  ? "Coupées pour cet événement"
                  : "Messages, réservations, dépenses, photos et groupe"}
              </Text>
            </View>
            {muted === null ? (
              <ActivityIndicator color={colors.accentDark} />
            ) : (
              <Switch
                value={!muted}
                onValueChange={toggleNotifications}
                trackColor={{ false: colors.border, true: colors.accent }}
                thumbColor={colors.neutral}
                accessibilityLabel="Notifications de cet événement"
              />
            )}
          </View>
        )}

        {entries.map(({ Icon, title, subtitle, href }) => (
          <Pressable
            key={title}
            onPress={() => router.push(href)}
            style={({ pressed }) => [
              styles.entry,
              buttonShadow,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
          >
            <View style={styles.icon}>
              <Icon size={22} color={colors.title} />
            </View>
            <View style={styles.text}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>
            <ChevronRight size={20} color={colors.textMuted} />
          </Pressable>
        ))}

        <Pressable
          onPress={confirmExit}
          disabled={isExiting}
          style={({ pressed }) => [
            styles.entry,
            styles.exit,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
        >
          <View style={[styles.icon, styles.exitIcon]}>
            {isExiting ? (
              <ActivityIndicator color={colors.negative} />
            ) : (
              <exit.Icon size={22} color={colors.negative} />
            )}
          </View>
          <View style={styles.text}>
            <Text style={[styles.title, styles.exitTitle]}>{exit.title}</Text>
            <Text style={styles.subtitle}>{exit.subtitle}</Text>
          </View>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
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
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
  },
  exit: {
    marginTop: spacing.md,
  },
  exitIcon: {
    backgroundColor: "#fdecec",
  },
  exitTitle: {
    color: colors.negative,
  },
  pressed: {
    opacity: 0.7,
  },
});
