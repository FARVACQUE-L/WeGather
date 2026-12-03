import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { Plus } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AddEventModal } from "@/components/AddEventModal";
import { AppHeader } from "@/components/AppHeader";
import { EventCard } from "@/components/EventCard";
import { colors, fonts, spacing } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { ApiError, api } from "@/lib/api";
import { parseDay, startOfToday } from "@/lib/dates";
import type { EventData, EventFilter } from "@/types/event";

const FILTERS: { value: EventFilter; label: string }[] = [
  { value: "ongoing", label: "En cours" },
  { value: "finished", label: "Terminés" },
  { value: "all", label: "Tous" },
];

const EMPTY_MESSAGES: Record<EventFilter, string> = {
  ongoing: "Aucun événement en cours.",
  finished: "Aucun événement terminé.",
  all: "Vous n'avez aucun événement pour le moment.",
};

export default function EventsScreen() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventData[]>([]);
  const [filter, setFilter] = useState<EventFilter>("ongoing");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isAddOpen, setIsAddOpen] = useState(false);

  const loadEvents = useCallback(async () => {
    try {
      setEvents(await api<EventData[]>("/api/events"));
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Erreur serveur",
      );
    }
  }, []);

  // Rechargé à chaque retour sur l'écran, pour suivre les événements
  // créés, rejoints ou quittés.
  useFocusEffect(
    useCallback(() => {
      loadEvents().finally(() => setIsLoading(false));
    }, [loadEvents]),
  );

  const openEvent = (uuid: string) =>
    router.push({ pathname: "/event/[uuid]", params: { uuid } });

  const joinEvent = async (code: string) => {
    try {
      const event = await api<EventData>("/api/events/join", {
        method: "POST",
        body: { event_link_key: code },
      });
      setIsAddOpen(false);
      openEvent(event.event_uuid);
    } catch (error) {
      return error instanceof ApiError ? error.message : "Erreur serveur";
    }
  };

  const refresh = async () => {
    setIsRefreshing(true);
    await loadEvents();
    setIsRefreshing(false);
  };

  // Même filtre et même tri que la page /homeevents du site.
  const filteredEvents = useMemo(() => {
    const today = startOfToday();

    return events
      .filter((event) => {
        const end = parseDay(event.event_date_end);
        if (filter === "ongoing") return end >= today;
        if (filter === "finished") return end < today;
        return true;
      })
      .sort((a, b) =>
        filter === "finished"
          ? parseDay(b.event_date_end).getTime() -
            parseDay(a.event_date_end).getTime()
          : parseDay(a.event_date_start).getTime() -
            parseDay(b.event_date_start).getTime(),
      );
  }, [events, filter]);

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <AppHeader />

      <FlatList
        data={filteredEvents}
        keyExtractor={(event) => event.event_uuid}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refresh}
            colors={[colors.accentDark]}
            tintColor={colors.accentDark}
          />
        }
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <Text style={styles.title}>Mes Événements</Text>
            <View style={styles.filters}>
              {FILTERS.map(({ value, label }) => {
                const active = value === filter;
                return (
                  <Pressable
                    key={value}
                    onPress={() => setFilter(value)}
                    style={[
                      styles.filter,
                      styles.shadow,
                      active && styles.filterActive,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        active && styles.filterTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              onPress={() => setIsAddOpen(true)}
              style={({ pressed }) => [
                styles.add,
                styles.shadow,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              {/* Même dégradé et même libellé que le bouton du site. */}
              <LinearGradient
                colors={["#ff7e5f", "#a53b22"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.addGradient}
              >
                <Plus size={18} color={colors.neutral} />
                <Text style={styles.addText}>
                  Créer / Rejoindre un événement
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator
              color={colors.accentDark}
              style={styles.loader}
            />
          ) : errorMessage ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>{errorMessage}</Text>
              <Pressable onPress={refresh} hitSlop={8}>
                <Text style={styles.emptyLink}>Réessayer</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>{EMPTY_MESSAGES[filter]}</Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <EventCard
            event={item}
            isHost={item.event_id_host === user?.id}
            onPress={() => openEvent(item.event_uuid)}
          />
        )}
      />

      <AddEventModal
        visible={isAddOpen}
        onCancel={() => setIsAddOpen(false)}
        onCreate={() => {
          setIsAddOpen(false);
          router.push("/event-form");
        }}
        onJoin={joinEvent}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  list: {
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  listHeader: {
    alignItems: "center",
    gap: spacing.lg,
    paddingTop: spacing.md,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 28,
    color: colors.title,
  },
  filters: {
    flexDirection: "row",
    gap: spacing.md,
  },
  filter: {
    width: 88,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: colors.neutral,
  },
  filterActive: {
    backgroundColor: colors.accentDark,
  },
  filterText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.text,
  },
  filterTextActive: {
    color: colors.neutral,
  },
  // Légère ombre sous les filtres et le bouton, comme sur le site
  // (box-shadow: 1px 1px 5px). boxShadow s'affiche sur Android et iOS,
  // alors qu'elevation reste presque invisible sur un fond clair.
  shadow: {
    boxShadow: "1px 2px 5px rgba(0, 0, 0, 0.3)",
  },
  // Pas d'overflow: "hidden" ici : il couperait l'ombre. Le dégradé est
  // arrondi lui-même.
  add: {
    alignSelf: "stretch",
    height: 44,
    borderRadius: 999,
    backgroundColor: colors.accentDark,
  },
  addGradient: {
    flex: 1,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  addText: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.neutral,
  },
  pressed: {
    opacity: 0.7,
  },
  loader: {
    marginTop: spacing.xl,
  },
  empty: {
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  emptyText: {
    fontFamily: fonts.semiBold,
    fontSize: 17,
    color: colors.text,
    textAlign: "center",
  },
  emptyLink: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.title,
    textAlign: "center",
  },
});
