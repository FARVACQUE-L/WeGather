import {
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import {
  Camera,
  ImagePlus,
  type LucideIcon,
  Mic,
  Pencil,
  Reply,
  SendHorizontal,
  Trash2,
  X,
} from "lucide-react-native";
import {
  type ComponentRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { ImageViewer } from "@/components/ImageViewer";
import { MessageBubble } from "@/components/MessageBubble";
import { MessageMenu, messageSummary } from "@/components/MessageMenu";
import { ScreenHeader } from "@/components/ScreenHeader";
import { pauseActiveVoice } from "@/components/VoicePlayer";
import { colors, fonts, spacing } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useEvent } from "@/context/EventContext";
import { ApiError, api } from "@/lib/api";
import { buildChatItems } from "@/lib/chat";
import { setOpenChat } from "@/lib/notifications";
import { CameraPermissionError, photoFile, pickPhoto } from "@/lib/photos";
import { getSocket } from "@/lib/socket";
import {
  deleteVoiceFile,
  formatVoiceDuration,
  MAX_VOICE_MS,
  MIN_VOICE_MS,
  VOICE_RECORDING,
  voiceFile,
} from "@/lib/voice";
import {
  MESSAGE_MAX_LENGTH,
  type Message,
  type Reaction,
} from "@/types/message";

// Ajoute un message s'il n'est pas déjà là : l'expéditeur le reçoit
// à la fois dans la réponse du POST et par Socket.io.
const addMessage = (messages: Message[], message: Message) =>
  messages.some((current) => current.message_id === message.message_id)
    ? messages
    : [...messages, message];

export default function ChatScreen() {
  const { uuid, event, group } = useEvent();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState("");
  // Image jointe au prochain message (une seule, comme sur le site).
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  // Menu d'un message (appui long), réponse ou modification en cours.
  const [menuMessage, setMenuMessage] = useState<Message | null>(null);
  // Message dont la photo est ouverte en plein écran.
  const [viewerMessage, setViewerMessage] = useState<Message | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  // Message vocal : un appui sur le micro lance l'enregistrement, la
  // barre qui remplace la saisie permet de l'annuler ou de l'envoyer.
  const recorder = useAudioRecorder(VOICE_RECORDING);
  const recorderState = useAudioRecorderState(recorder, 250);
  const [isRecording, setIsRecording] = useState(false);
  const [isStartingRecord, setIsStartingRecord] = useState(false);
  // Évite de traiter deux fois le même vocal (appui sur « envoyer » au
  // moment où la limite de durée l'envoie déjà).
  const isRecordingRef = useRef(false);

  // Vrai si des messages sont arrivés pendant que l'app était en
  // arrière-plan : on les marquera comme lus au retour.
  const hasPendingReadRef = useRef(false);

  // Le statut « lu » est partagé avec le site : on ne marque comme lu
  // que si l'app est au premier plan, sinon le site n'afficherait plus
  // la ligne « Messages non lus » pour des messages jamais vus.
  const markAsRead = useCallback(() => {
    if (AppState.currentState !== "active") {
      hasPendingReadRef.current = true;
      return;
    }
    hasPendingReadRef.current = false;
    api(`/api/messages/notification/${uuid}`, { method: "POST" }).catch(
      () => {},
    );
  }, [uuid]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && hasPendingReadRef.current) markAsRead();
    });
    return () => subscription.remove();
  }, [markAsRead]);

  // Pas de notification pour les messages de cette messagerie tant
  // qu'elle est à l'écran.
  useFocusEffect(
    useCallback(() => {
      setOpenChat(uuid);
      return () => setOpenChat(null);
    }, [uuid]),
  );

  const loadMessages = useCallback(async () => {
    try {
      setMessages(await api<Message[]>(`/api/messages/${uuid}`));
      setErrorMessage("");
      markAsRead();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Erreur serveur",
      );
    }
  }, [uuid, markAsRead]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  // Temps réel : mêmes événements que la messagerie du site.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    // Après une coupure (téléphone en veille, réseau perdu), on recharge
    // les messages arrivés entre-temps. Le salon est rejoint par
    // EventProvider, qui le garde pour tout l'événement.
    const handleReconnect = () => {
      loadMessages();
    };

    const handleNewMessage = (message: Message) => {
      setMessages((current) => current && addMessage(current, message));
      if (message.user_id !== user?.id) markAsRead();
    };

    const handleUpdated = (updated: Message) => {
      setMessages(
        (current) =>
          current?.map((message) => {
            if (message.message_id === updated.message_id) return updated;
            if (message.message_reply_to === updated.message_id) {
              return { ...message, reply_text: updated.message_text };
            }
            return message;
          }) ?? null,
      );
    };

    const handleDeleted = ({ message_id }: { message_id: number }) => {
      setMessages(
        (current) =>
          current
            ?.filter((message) => message.message_id !== message_id)
            .map((message) =>
              message.message_reply_to === message_id
                ? {
                    ...message,
                    message_reply_to: null,
                    reply_text: null,
                    reply_image: null,
                    reply_username: null,
                  }
                : message,
            ) ?? null,
      );
    };

    const handleReactions = ({
      message_id,
      reactions,
    }: {
      message_id: number;
      reactions: Reaction[];
    }) => {
      setMessages(
        (current) =>
          current?.map((message) =>
            message.message_id === message_id
              ? { ...message, reactions }
              : message,
          ) ?? null,
      );
    };

    socket.on("connect", handleReconnect);
    socket.on("new-message", handleNewMessage);
    socket.on("message-updated", handleUpdated);
    socket.on("message-deleted", handleDeleted);
    socket.on("message-reactions", handleReactions);

    return () => {
      socket.off("connect", handleReconnect);
      socket.off("new-message", handleNewMessage);
      socket.off("message-updated", handleUpdated);
      socket.off("message-deleted", handleDeleted);
      socket.off("message-reactions", handleReactions);
    };
  }, [user?.id, loadMessages, markAsRead]);

  // Message supprimé (par son auteur ou l'hôte, ici ou sur le site) : son
  // menu, sa photo en grand, la réponse ou la modification en cours se
  // ferment au lieu de viser un message qui n'existe plus.
  useEffect(() => {
    if (!messages) return;
    const ids = new Set(messages.map((message) => message.message_id));
    const isGone = (message: Message | null) =>
      message !== null && !ids.has(message.message_id);

    if (isGone(menuMessage)) setMenuMessage(null);
    if (isGone(viewerMessage)) setViewerMessage(null);
    if (isGone(replyTo)) setReplyTo(null);
    if (isGone(editing)) {
      setEditing(null);
      setDraft("");
    }
  }, [messages, menuMessage, viewerMessage, replyTo, editing]);

  const items = useMemo(
    () => (messages ? buildChatItems(messages) : []),
    [messages],
  );

  const text = draft.trim();
  const canSend =
    (editing
      ? text.length > 0 || editing.message_image !== null
      : text.length > 0 || photoUri !== null) && !isSending;
  // Pas de photo ni de vocal pendant une modification : seul le texte change.
  const canAttach =
    messages !== null && !isSending && !isPicking && editing === null;
  // Sans texte ni photo, le bouton d'envoi devient le micro.
  const showMic = text.length === 0 && photoUri === null && editing === null;

  const attachPhoto = async (source: "camera" | "library") => {
    setIsPicking(true);
    setSendError("");
    try {
      const uri = await pickPhoto({ crop: false, source });
      if (uri) setPhotoUri(uri);
    } catch (error) {
      setSendError(
        error instanceof CameraPermissionError
          ? error.message
          : "Impossible de préparer cette photo.",
      );
    } finally {
      setIsPicking(false);
    }
  };

  // Le message mis à jour remplace l'ancien (le socket le renvoie aussi).
  const replaceMessage = (updated: Message) =>
    setMessages(
      (current) =>
        current?.map((message) =>
          message.message_id === updated.message_id ? updated : message,
        ) ?? null,
    );

  const replyToId = replyTo ? String(replyTo.message_id) : "";

  const send = async () => {
    if (!canSend) return;

    setIsSending(true);
    setSendError("");
    try {
      if (editing) {
        replaceMessage(
          await api<Message>(`/api/messages/${uuid}/${editing.message_id}`, {
            method: "PUT",
            body: { messagesUser: text },
          }),
        );
        setEditing(null);
        setDraft("");
        return;
      }

      let body: FormData | { messagesUser: string; replyTo: string } = {
        messagesUser: text,
        replyTo: replyToId,
      };
      if (photoUri) {
        body = new FormData();
        body.append("messagesUser", text);
        body.append("replyTo", replyToId);
        body.append("image", photoFile(photoUri, "message.jpg"));
      }
      const message = await api<Message>(`/api/messages/${uuid}`, {
        method: "POST",
        body,
      });
      setMessages((current) => current && addMessage(current, message));
      setDraft("");
      setPhotoUri(null);
      setReplyTo(null);
    } catch (error) {
      setSendError(
        error instanceof ApiError
          ? error.message
          : "Le message n'a pas pu être envoyé.",
      );
    } finally {
      setIsSending(false);
    }
  };

  const startRecording = async () => {
    if (!canAttach || isStartingRecord) return;
    setIsStartingRecord(true);
    setSendError("");
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setSendError(
          "WeGather n'a pas accès au micro. Autorise-le dans les réglages du téléphone.",
        );
        return;
      }
      // Sinon le vocal en cours de lecture serait enregistré aussi.
      pauseActiveVoice();
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      isRecordingRef.current = true;
      setIsRecording(true);
    } catch {
      setSendError("Impossible de démarrer l'enregistrement.");
    } finally {
      setIsStartingRecord(false);
    }
  };

  // Arrête l'enregistrement et renvoie le fichier avec sa durée, ou null
  // s'il est déjà arrêté.
  const stopRecording = async () => {
    if (!isRecordingRef.current) return null;
    isRecordingRef.current = false;
    const duration = recorder.getStatus().durationMillis;
    setIsRecording(false);
    try {
      await recorder.stop();
    } catch {}
    await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    return { uri: recorder.uri, duration: Math.round(duration) };
  };

  const cancelRecording = async () => {
    const recording = await stopRecording();
    deleteVoiceFile(recording?.uri ?? null);
  };

  const sendRecording = async () => {
    const recording = await stopRecording();
    if (!recording) return;
    const { uri, duration } = recording;
    if (!uri) {
      setSendError("L'enregistrement a échoué, réessaie.");
      return;
    }
    if (duration < MIN_VOICE_MS) {
      deleteVoiceFile(uri);
      setSendError(
        "Message vocal trop court : appuie sur le micro pour parler.",
      );
      return;
    }

    setIsSending(true);
    setSendError("");
    try {
      const body = new FormData();
      body.append("audio", voiceFile(uri));
      body.append("audioDuration", String(Math.min(duration, MAX_VOICE_MS)));
      body.append("replyTo", replyToId);
      const message = await api<Message>(`/api/messages/${uuid}`, {
        method: "POST",
        body,
      });
      setMessages((current) => current && addMessage(current, message));
      setReplyTo(null);
      deleteVoiceFile(uri);
    } catch (error) {
      setSendError(
        error instanceof ApiError
          ? error.message
          : "Le message vocal n'a pas pu être envoyé.",
      );
      deleteVoiceFile(uri);
    } finally {
      setIsSending(false);
    }
  };

  const toggleReaction = async (message: Message, emoji: string) => {
    setMenuMessage(null);
    try {
      const result = await api<{
        message_id: number;
        reactions: Message["reactions"];
      }>(`/api/messages/${uuid}/${message.message_id}/reactions`, {
        method: "POST",
        body: { emoji },
      });
      setMessages(
        (current) =>
          current?.map((item) =>
            item.message_id === result.message_id
              ? { ...item, reactions: result.reactions }
              : item,
          ) ?? null,
      );
    } catch (error) {
      setSendError(
        error instanceof ApiError ? error.message : "La réaction a échoué.",
      );
    }
  };

  const startReply = (message: Message) => {
    setMenuMessage(null);
    if (editing) setDraft("");
    setEditing(null);
    setReplyTo(message);
    inputRef.current?.focus();
  };

  const startEdit = (message: Message) => {
    setMenuMessage(null);
    setReplyTo(null);
    setPhotoUri(null);
    setEditing(message);
    setDraft(message.message_text);
    inputRef.current?.focus();
  };

  const cancelCompose = () => {
    if (editing) setDraft("");
    setEditing(null);
    setReplyTo(null);
  };

  const confirmDelete = (message: Message) => {
    setMenuMessage(null);
    Alert.alert(
      "Supprimer le message ?",
      "Le message sera supprimé pour tous les participants.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: async () => {
            try {
              await api(`/api/messages/${uuid}/${message.message_id}`, {
                method: "DELETE",
              });
              setMessages(
                (current) =>
                  current?.filter(
                    (item) => item.message_id !== message.message_id,
                  ) ?? null,
              );
            } catch (error) {
              Alert.alert(
                "Le message n'a pas été supprimé",
                error instanceof ApiError ? error.message : "Erreur serveur",
              );
            }
          },
        },
      ],
    );
  };

  // Écran quitté pendant un enregistrement : le vocal est abandonné et le
  // téléphone sort du mode enregistrement (sinon, sur iPhone, le son
  // continuerait de sortir par l'écouteur).
  useEffect(
    () => () => {
      if (!isRecordingRef.current) return;
      isRecordingRef.current = false;
      let uri: string | null = null;
      try {
        uri = recorder.uri;
        recorder.stop().catch(() => {});
      } catch {}
      deleteVoiceFile(uri);
      setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    },
    [recorder],
  );

  // Au bout de 5 minutes, le vocal part tout seul.
  const elapsed = isRecording ? recorderState.durationMillis : 0;
  const sendRecordingRef = useRef(sendRecording);
  sendRecordingRef.current = sendRecording;
  useEffect(() => {
    if (isRecording && elapsed >= MAX_VOICE_MS) sendRecordingRef.current();
  }, [isRecording, elapsed]);

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScreenHeader
        title={event?.event_name ?? "Messagerie"}
        subtitle="Messagerie"
        backLabel="Retour à l'événement"
      />

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {messages === null ? (
          <View style={styles.centered}>
            {errorMessage ? (
              <>
                <Text style={styles.stateText}>{errorMessage}</Text>
                <Pressable onPress={loadMessages} hitSlop={8}>
                  <Text style={styles.link}>Réessayer</Text>
                </Pressable>
              </>
            ) : (
              <ActivityIndicator color={colors.accentDark} />
            )}
          </View>
        ) : items.length === 0 ? (
          // Hors de la liste : une liste inversée retourne aussi son
          // ListEmptyComponent (à l'envers et en miroir sur Android).
          <View style={styles.centered}>
            <Text style={styles.stateText}>
              Aucun message pour le moment. Lance la conversation !
            </Text>
          </View>
        ) : (
          <FlatList
            inverted
            data={items}
            keyExtractor={(item) => item.key}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) =>
              item.type === "day" ? (
                <Text style={styles.day}>{item.label}</Text>
              ) : (
                <MessageBubble
                  message={item.message}
                  isMine={item.message.user_id === user?.id}
                  isFirstOfGroup={item.isFirstOfGroup}
                  isLastOfGroup={item.isLastOfGroup}
                  currentUserId={user?.id}
                  onLongPress={() => {
                    // Pas de menu pendant l'enregistrement d'un vocal.
                    if (!isRecordingRef.current) setMenuMessage(item.message);
                  }}
                  onToggleReaction={(emoji) =>
                    toggleReaction(item.message, emoji)
                  }
                  onOpenImage={() => {
                    if (!isRecordingRef.current) setViewerMessage(item.message);
                  }}
                />
              )
            }
          />
        )}

        <View
          style={[
            styles.composer,
            { paddingBottom: Math.max(insets.bottom, spacing.sm) },
          ]}
        >
          {sendError !== "" && (
            <Text style={styles.sendError}>{sendError}</Text>
          )}
          {(replyTo || editing) && (
            <View style={styles.context}>
              {replyTo ? (
                <Reply size={18} color={colors.title} />
              ) : (
                <Pencil size={18} color={colors.title} />
              )}
              <View style={styles.contextBody}>
                <Text style={styles.contextTitle} numberOfLines={1}>
                  {replyTo
                    ? `Réponse à ${replyTo.user_username}`
                    : "Modification du message"}
                </Text>
                <Text style={styles.contextText} numberOfLines={1}>
                  {messageSummary((replyTo ?? editing) as Message)}
                </Text>
              </View>
              <Pressable
                onPress={cancelCompose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={
                  replyTo ? "Annuler la réponse" : "Annuler la modification"
                }
              >
                <X size={18} color={colors.textMuted} />
              </Pressable>
            </View>
          )}
          {photoUri && (
            <View style={styles.preview}>
              <Image
                source={photoUri}
                style={styles.previewImage}
                contentFit="cover"
                accessibilityLabel="Photo à envoyer"
              />
              <Pressable
                onPress={() => setPhotoUri(null)}
                disabled={isSending}
                hitSlop={8}
                style={styles.previewRemove}
                accessibilityRole="button"
                accessibilityLabel="Retirer la photo"
              >
                <X size={14} color={colors.neutral} />
              </Pressable>
            </View>
          )}
          {isRecording ? (
            <View style={styles.composerRow}>
              <Pressable
                onPress={cancelRecording}
                hitSlop={4}
                style={({ pressed }) => [
                  styles.attachButton,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Annuler le message vocal"
              >
                <Trash2 size={22} color={colors.negative} />
              </Pressable>
              <View style={styles.recording} accessibilityLiveRegion="polite">
                <View style={styles.recordingDot} />
                <Text style={styles.recordingText}>
                  {formatVoiceDuration(elapsed)}
                </Text>
                <Text style={styles.recordingHint} numberOfLines={1}>
                  Enregistrement… (5:00 max)
                </Text>
              </View>
              <Pressable
                onPress={sendRecording}
                style={({ pressed }) => [
                  styles.sendButton,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Envoyer le message vocal"
              >
                <SendHorizontal size={20} color={colors.neutral} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.composerRow}>
              <AttachButton
                Icon={Camera}
                label="Prendre une photo"
                disabled={!canAttach}
                onPress={() => attachPhoto("camera")}
              />
              <AttachButton
                Icon={ImagePlus}
                label="Joindre une image de la galerie"
                disabled={!canAttach}
                onPress={() => attachPhoto("library")}
              />
              <TextInput
                ref={inputRef}
                style={styles.input}
                value={draft}
                onChangeText={(value) => {
                  setDraft(value);
                  if (sendError) setSendError("");
                }}
                placeholder="Écrire un message…"
                placeholderTextColor={colors.textMuted}
                multiline
                maxLength={MESSAGE_MAX_LENGTH}
                editable={messages !== null}
              />
              {showMic ? (
                <Pressable
                  onPress={startRecording}
                  disabled={!canAttach || isStartingRecord}
                  style={({ pressed }) => [
                    styles.sendButton,
                    !canAttach && styles.sendButtonDisabled,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Enregistrer un message vocal"
                >
                  {isSending || isStartingRecord ? (
                    <ActivityIndicator color={colors.neutral} size="small" />
                  ) : (
                    <Mic size={20} color={colors.neutral} />
                  )}
                </Pressable>
              ) : (
                <Pressable
                  onPress={send}
                  disabled={!canSend}
                  style={({ pressed }) => [
                    styles.sendButton,
                    !canSend && styles.sendButtonDisabled,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Envoyer le message"
                >
                  {isSending ? (
                    <ActivityIndicator color={colors.neutral} size="small" />
                  ) : (
                    <SendHorizontal size={20} color={colors.neutral} />
                  )}
                </Pressable>
              )}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>

      <MessageMenu
        message={menuMessage}
        currentUserId={user?.id}
        canDelete={
          menuMessage !== null &&
          (menuMessage.user_id === user?.id || group?.host_id === user?.id)
        }
        onClose={() => setMenuMessage(null)}
        onReact={(emoji) => menuMessage && toggleReaction(menuMessage, emoji)}
        onReply={() => menuMessage && startReply(menuMessage)}
        onEdit={() => menuMessage && startEdit(menuMessage)}
        onDelete={() => menuMessage && confirmDelete(menuMessage)}
      />

      <ImageViewer
        message={viewerMessage}
        onClose={() => setViewerMessage(null)}
      />
    </SafeAreaView>
  );
}

function AttachButton({
  Icon,
  label,
  disabled,
  onPress,
}: {
  Icon: LucideIcon;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => [
        styles.attachButton,
        (pressed || disabled) && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Icon size={22} color={colors.title} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.neutral,
  },
  flex: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.lg,
  },
  stateText: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    color: colors.text,
    textAlign: "center",
  },
  link: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.title,
  },
  list: {
    flexGrow: 1,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm,
  },
  day: {
    alignSelf: "center",
    marginVertical: spacing.md,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: "#fbf2ed",
    fontFamily: fonts.semiBold,
    fontSize: 12,
    color: colors.text,
  },
  composer: {
    gap: 4,
    paddingHorizontal: spacing.sm + 4,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  composerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.neutral,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  attachButton: {
    width: 34,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  context: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    borderRadius: 8,
    backgroundColor: colors.neutral,
  },
  contextBody: {
    flex: 1,
  },
  contextTitle: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: colors.title,
  },
  contextText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
  },
  preview: {
    alignSelf: "flex-start",
    width: 84,
    height: 84,
    overflow: "hidden",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  previewImage: {
    width: "100%",
    height: "100%",
  },
  previewRemove: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  recording: {
    flex: 1,
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: 14,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.neutral,
  },
  recordingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.negative,
  },
  recordingText: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    color: colors.text,
  },
  recordingHint: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
  },
  sendButton: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 21,
    backgroundColor: colors.accentDark,
  },
  sendButtonDisabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.7,
  },
  sendError: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.negative,
  },
});
