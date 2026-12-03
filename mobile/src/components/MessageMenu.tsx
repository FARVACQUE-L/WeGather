import { type LucideIcon, Pencil, Reply, Trash2 } from "lucide-react-native";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, fonts, spacing } from "@/constants/theme";
import type { Message } from "@/types/message";

// Mêmes réactions que le serveur (messageRepository.ts) et le site.
export const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

// Résumé d'un message pour le menu et la citation de réponse.
export const messageSummary = (message: {
  message_text: string;
  message_image: string | null;
  message_audio: string | null;
}) =>
  message.message_text ||
  (message.message_audio
    ? "🎤 Message vocal"
    : message.message_image
      ? "📷 Photo"
      : "");

// Menu ouvert par un appui long sur une bulle : réactions, puis les
// actions permises (mêmes règles que le site et le serveur).
export function MessageMenu({
  message,
  currentUserId,
  canDelete,
  onClose,
  onReact,
  onReply,
  onEdit,
  onDelete,
}: {
  // null : menu fermé.
  message: Message | null;
  currentUserId: number | undefined;
  canDelete: boolean;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const isMine = message?.user_id === currentUserId;
  // Un vocal ne se modifie pas (refusé par le serveur).
  const canEdit = isMine && !message?.message_audio;

  return (
    <Modal
      visible={message !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel="Fermer le menu"
      >
        {message && (
          // Un appui dans le menu ne le ferme pas.
          <Pressable onPress={() => {}}>
            <SafeAreaView edges={["bottom"]} style={styles.sheet}>
              <Text style={styles.preview} numberOfLines={2}>
                {message.user_username} : {messageSummary(message)}
              </Text>

              <View style={styles.reactions}>
                {REACTION_EMOJIS.map((emoji) => {
                  const isActive = message.reactions.some(
                    (reaction) =>
                      reaction.emoji === emoji &&
                      reaction.users.some(
                        (user) => user.user_id === currentUserId,
                      ),
                  );
                  return (
                    <Pressable
                      key={emoji}
                      onPress={() => onReact(emoji)}
                      style={({ pressed }) => [
                        styles.reaction,
                        isActive && styles.reactionActive,
                        pressed && styles.pressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Réagir ${emoji}`}
                      accessibilityState={{ selected: isActive }}
                    >
                      <Text style={styles.reactionEmoji}>{emoji}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <MenuAction Icon={Reply} label="Répondre" onPress={onReply} />
              {canEdit && (
                <MenuAction Icon={Pencil} label="Modifier" onPress={onEdit} />
              )}
              {canDelete && (
                <MenuAction
                  Icon={Trash2}
                  label="Supprimer"
                  onPress={onDelete}
                  isDanger
                />
              )}
            </SafeAreaView>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}

function MenuAction({
  Icon,
  label,
  onPress,
  isDanger = false,
}: {
  Icon: LucideIcon;
  label: string;
  onPress: () => void;
  isDanger?: boolean;
}) {
  const color = isDanger ? colors.negative : colors.text;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
      accessibilityRole="button"
    >
      <Icon size={20} color={isDanger ? colors.negative : colors.title} />
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.45)",
  },
  sheet: {
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: colors.background,
  },
  preview: {
    marginBottom: spacing.md,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
  },
  reactions: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
    padding: spacing.sm,
    borderRadius: 999,
    backgroundColor: colors.neutral,
  },
  reaction: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
  },
  reactionActive: {
    backgroundColor: "#ffdcc4",
  },
  reactionEmoji: {
    fontSize: 24,
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: 14,
    paddingHorizontal: spacing.sm,
    borderRadius: 12,
  },
  actionPressed: {
    backgroundColor: "#fbf2ed",
  },
  actionText: {
    fontFamily: fonts.semiBold,
    fontSize: 16,
  },
  pressed: {
    opacity: 0.6,
  },
});
