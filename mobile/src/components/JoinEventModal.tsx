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

// Même format que le serveur : 6 lettres ou chiffres.
const CODE_LENGTH = 6;

// Rejoindre un événement avec le code partagé par l'organisateur.
export function JoinEventModal({
  visible,
  onCancel,
  onSubmit,
}: {
  visible: boolean;
  onCancel: () => void;
  // Renvoie un message d'erreur à afficher, ou rien si tout s'est bien passé.
  onSubmit: (code: string) => Promise<string | undefined>;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Remet le formulaire à zéro à chaque ouverture.
  useEffect(() => {
    if (!visible) return;
    setCode("");
    setError("");
    setIsSaving(false);
  }, [visible]);

  const isComplete = code.length === CODE_LENGTH;

  const submit = async () => {
    if (!isComplete || isSaving) return;
    setError("");
    setIsSaving(true);
    const message = await onSubmit(code);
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
            <Text style={styles.title}>Rejoindre un événement</Text>
            <Text style={styles.hint}>
              Saisis le code de l'événement partagé par l'organisateur.
            </Text>

            <TextInput
              style={styles.input}
              value={code}
              onChangeText={(text) => {
                setError("");
                setCode(
                  text
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "")
                    .slice(0, CODE_LENGTH),
                );
              }}
              placeholder="ABC123"
              placeholderTextColor="#ccc"
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              maxLength={CODE_LENGTH}
              autoFocus
              editable={!isSaving}
              onSubmitEditing={submit}
              accessibilityLabel="Code de l'événement"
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
                disabled={!isComplete || isSaving}
                style={({ pressed }) => [
                  styles.button,
                  styles.submit,
                  !isComplete && styles.disabled,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityState={{ disabled: !isComplete || isSaving }}
              >
                {isSaving ? (
                  <ActivityIndicator color={colors.neutral} />
                ) : (
                  <Text style={styles.submitText}>Rejoindre</Text>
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
  hint: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
    textAlign: "center",
  },
  input: {
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(194, 118, 118, 0.2)",
    backgroundColor: "rgba(226, 154, 154, 0.06)",
    fontFamily: fonts.bold,
    fontSize: 24,
    letterSpacing: 6,
    color: colors.text,
    textAlign: "center",
  },
  error: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.negative,
    textAlign: "center",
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
  disabled: {
    opacity: 0.5,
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
