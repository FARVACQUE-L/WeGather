import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { colors, fonts, spacing } from "@/constants/theme";

// Mêmes limites que le serveur (helper/credentials.ts).
const USERNAME_MIN_LENGTH = 3;
const USERNAME_MAX_LENGTH = 45;

export function UsernameFormModal({
  visible,
  initialUsername,
  onCancel,
  onSubmit,
}: {
  visible: boolean;
  initialUsername: string;
  onCancel: () => void;
  // Renvoie un message d'erreur à afficher, ou rien si tout s'est bien passé.
  onSubmit: (username: string) => Promise<string | undefined>;
}) {
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Remet le formulaire à zéro à chaque ouverture.
  useEffect(() => {
    if (!visible) return;
    setUsername(initialUsername);
    setError("");
    setIsSaving(false);
  }, [visible, initialUsername]);

  const submit = async () => {
    if (isSaving) return;

    const trimmed = username.trim();
    if (trimmed.length < USERNAME_MIN_LENGTH) {
      setError(
        `Le pseudo doit contenir entre ${USERNAME_MIN_LENGTH} et ${USERNAME_MAX_LENGTH} caractères.`,
      );
      return;
    }
    if (trimmed === initialUsername) {
      setError("Aucune modification n'a été détectée.");
      return;
    }

    setError("");
    setIsSaving(true);
    const message = await onSubmit(trimmed);
    if (message) {
      setError(message);
      setIsSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <Pressable
          style={styles.backdrop}
          onPress={onCancel}
          accessibilityLabel="Fermer"
        >
          {/* Un appui dans la fenêtre ne la ferme pas. */}
          <Pressable style={styles.modal} onPress={() => {}}>
            <Text style={styles.title}>Changer le pseudo</Text>

            <TextInput
              style={styles.input}
              value={username}
              onChangeText={(text) => {
                setUsername(text);
                setError("");
              }}
              placeholder="Ton pseudo"
              placeholderTextColor="#aaa"
              maxLength={USERNAME_MAX_LENGTH}
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              editable={!isSaving}
              onSubmitEditing={submit}
              accessibilityLabel="Pseudo"
            />

            {error !== "" && (
              <Text style={styles.error} accessibilityRole="alert">
                {error}
              </Text>
            )}

            <View style={styles.actions}>
              <Pressable
                onPress={onCancel}
                style={({ pressed }) => [
                  styles.button,
                  styles.cancel,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>Annuler</Text>
              </Pressable>
              <Pressable
                onPress={submit}
                disabled={isSaving}
                style={({ pressed }) => [
                  styles.button,
                  styles.submit,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                {isSaving ? (
                  <ActivityIndicator color={colors.neutral} />
                ) : (
                  <Text style={styles.submitText}>Enregistrer</Text>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
  },
  modal: {
    width: "100%",
    maxWidth: 400,
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: 20,
    backgroundColor: colors.background,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.title,
    textAlign: "center",
  },
  input: {
    height: 45,
    paddingHorizontal: 15,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(194, 118, 118, 0.2)",
    backgroundColor: "rgba(226, 154, 154, 0.06)",
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
  },
  error: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.negative,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  button: {
    flex: 1,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
  },
  cancel: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.neutral,
  },
  cancelText: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    color: colors.title,
  },
  submit: {
    backgroundColor: colors.accentDark,
  },
  submitText: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    color: colors.neutral,
  },
  pressed: {
    opacity: 0.7,
  },
});
