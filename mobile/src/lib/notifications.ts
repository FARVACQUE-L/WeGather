import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { Platform } from "react-native";

import { api } from "@/lib/api";

// Canal Android des notifications envoyées par le serveur
// (channelId de server/src/helper/pushNotifications.ts).
const CHANNEL_ID = "default";

// Événement dont la messagerie est ouverte à l'écran : ses nouveaux
// messages s'y affichent déjà, inutile de les notifier en plus.
let openChatUuid: string | null = null;

export const setOpenChat = (uuid: string | null) => {
  openChatUuid = uuid;
};

type PushData = { eventUuid?: unknown; screen?: unknown };

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = notification.request.content.data as PushData;
    const isOpenChat =
      data.screen === "chat" &&
      openChatUuid !== null &&
      data.eventUuid === openChatUuid;

    return {
      shouldShowBanner: !isOpenChat,
      shouldShowList: !isOpenChat,
      shouldPlaySound: !isOpenChat,
      shouldSetBadge: false,
    };
  },
});

// Jeton enregistré sur le serveur pour ce téléphone, supprimé à la
// déconnexion.
let registeredToken: string | null = null;

const readExpoPushToken = async () => {
  // Expo Go ne reçoit plus les notifications push sur Android : il faut
  // la build de développement ou l'APK.
  if (!Device.isDevice || isRunningInExpoGo()) return null;

  if (Platform.OS === "android") {
    // Le canal doit exister avant la demande d'autorisation (Android 13+).
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Événements",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== "granted") return null;

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  return data;
};

// Appelé à l'ouverture d'une session : sans autorisation ou hors
// connexion, l'app fonctionne simplement sans notifications.
export const registerPushToken = async () => {
  try {
    const token = await readExpoPushToken();
    if (!token) return;

    await api("/api/push-tokens", { method: "POST", body: { token } });
    registeredToken = token;
  } catch {}
};

// La route n'exige pas de session : elle marche aussi quand la session
// vient d'être refusée par le serveur.
export const unregisterPushToken = () => {
  const token = registeredToken;
  if (!token) return;

  registeredToken = null;
  api("/api/push-tokens", { method: "DELETE", body: { token } }).catch(
    () => {},
  );
};

// Ouvre l'écran de la notification touchée (data envoyée par le serveur).
export const openNotification = (
  response: Notifications.NotificationResponse,
) => {
  const { eventUuid, screen } = response.notification.request.content
    .data as PushData;

  if (typeof eventUuid !== "string" || screen === "home") {
    router.navigate("/");
    return;
  }

  const params = { uuid: eventUuid };
  // withAnchor place les onglets de l'événement sous l'écran ouvert :
  // le retour mène à l'événement plutôt qu'à la liste.
  const options = { withAnchor: true };

  switch (screen) {
    case "chat":
      router.push({ pathname: "/event/[uuid]/chat", params }, options);
      break;
    case "galerie":
      router.push({ pathname: "/event/[uuid]/galerie", params }, options);
      break;
    case "groupe":
      router.push({ pathname: "/event/[uuid]/groupe", params }, options);
      break;
    case "reservations":
      router.push({ pathname: "/event/[uuid]/reservations", params }, options);
      break;
    case "budget":
      router.push({ pathname: "/event/[uuid]/budget", params }, options);
      break;
    default:
      router.push({ pathname: "/event/[uuid]", params });
  }
};
