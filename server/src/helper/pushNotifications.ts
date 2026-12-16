import pushTokenRepository from "../modules/push_token/pushTokenRepository";

// Envoi des notifications push de l'app mobile via le service d'Expo,
// qui relaie vers Firebase (Android) et APNs (iOS).
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
// Expo refuse plus de 100 messages par requête.
const CHUNK_SIZE = 100;

export const PUSH_TOKEN_PATTERN = /^Expo(nent)?PushToken\[[\w-]+\]$/;

// Écran que l'app ouvre quand on appuie sur la notification.
export type PushScreen =
  | "chat"
  | "reservations"
  | "budget"
  | "galerie"
  | "groupe"
  | "home";

export type PushNotification = {
  title: string;
  body: string;
  eventUuid?: string;
  screen: PushScreen;
};

type PushTicket = {
  status: "ok" | "error";
  details?: { error?: string };
};

const sendChunk = async (tokens: string[], notification: PushNotification) => {
  const { title, body, eventUuid, screen } = notification;
  const messages = tokens.map((to) => ({
    to,
    title,
    body,
    data: { eventUuid, screen },
    sound: "default",
    priority: "high",
    channelId: "default",
  }));

  const response = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(messages),
  });

  if (!response.ok) {
    console.error(`Envoi push refusé par Expo (${response.status})`);
    return;
  }

  // Les tickets arrivent dans l'ordre des messages : un appareil
  // désinstallé ou déconnecté renvoie DeviceNotRegistered.
  const { data } = (await response.json()) as { data?: PushTicket[] };
  const deadTokens = tokens.filter(
    (_token, index) => data?.[index]?.details?.error === "DeviceNotRegistered",
  );
  await pushTokenRepository.remove(deadTokens);
};

export const sendPush = async (
  tokens: string[],
  notification: PushNotification,
) => {
  const uniqueTokens = [...new Set(tokens)];

  for (let start = 0; start < uniqueTokens.length; start += CHUNK_SIZE) {
    await sendChunk(
      uniqueTokens.slice(start, start + CHUNK_SIZE),
      notification,
    );
  }
};

// Les notifications ne doivent jamais faire échouer l'action qui les
// déclenche : les erreurs sont seulement journalisées, sans attendre l'envoi.
const runInBackground = (task: () => Promise<void>) => {
  task().catch((error) => {
    console.error("Échec de l'envoi des notifications push", error);
  });
};

// Notifie les membres d'un événement d'une action d'un autre membre :
// le titre est le nom de l'événement, le texte est construit avec le pseudo
// actuel de l'auteur, qui ne reçoit pas la notification.
export const notifyEventMembers = (
  eventId: number,
  authorId: number,
  screen: PushScreen,
  body: (authorName: string) => string,
) => {
  runInBackground(async () => {
    const context = await pushTokenRepository.readEventContext(
      eventId,
      authorId,
    );
    if (!context) return;

    const tokens = await pushTokenRepository.readEventTokens(eventId, authorId);
    await sendPush(tokens, {
      title: context.event_name,
      body: body(context.author_name ?? "Quelqu'un"),
      eventUuid: context.event_uuid,
      screen,
    });
  });
};

// Raccourcit un texte trop long pour tenir dans une notification.
export const excerpt = (text: string, max = 120) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

export const notifyUsers = (
  userIds: number[],
  notification: PushNotification,
) => {
  runInBackground(async () => {
    const tokens = await pushTokenRepository.readUserTokens(userIds);
    await sendPush(tokens, notification);
  });
};
