import { LinearGradient } from "expo-linear-gradient";
import {
  ChevronRight,
  KeyRound,
  type LucideIcon,
  Plus,
} from "lucide-react-native";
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

import {
  buttonGradient,
  buttonShadow,
  colors,
  fonts,
  spacing,
} from "@/constants/theme";

// Même format que le serveur : 6 lettres ou chiffres.
const CODE_LENGTH = 6;

// Fenêtre « Créer / Rejoindre un événement » : on choisit d'abord, puis
// « Rejoindre » demande le code partagé par l'organisateur.
export function AddEventModal({
  visible,
  onCancel,
  onCreate,
  onJoin,
}: {
  visible: boolean;
  onCancel: () => void;
  // Ouvre le formulaire de création (la fenêtre est fermée par l'écran).
  onCreate: () => void;
  // Renvoie un message d'erreur à afficher, ou rien si tout s'est bien passé.
  onJoin: (code: string) => Promise<string | undefined>;
}) {
  const [step, setStep] = useState<"choice" | "join">("choice");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Repart du choix à chaque ouverture.
  useEffect(() => {
    if (!visible) return;
    setStep("choice");
    setCode("");
    setError("");
    setIsSaving(false);
  }, [visible]);

  const isComplete = code.length === CODE_LENGTH;

  const join = async () => {
    if (!isComplete || isSaving) return;
    setError("");
    setIsSaving(true);
    const message = await onJoin(code);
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
      onRequestClose={
        step === "join" && !isSaving ? () => setStep("choice") : onCancel
      }
    >
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <Pressable
          style={styles.backdrop}
          onPress={onCancel}
          accessibilityLabel="Fermer"
        >
          {/* Un appui dans la fenêtre ne la ferme pas. */}
          <Pressable style={styles.modal} onPress={() => {}}>
            {step === "choice" ? (
              <>
                <Text style={styles.title}>Ajouter un événement</Text>
                <Choice
                  Icon={Plus}
                  title="Créer un événement"
                  subtitle="Tu en seras l'organisateur"
                  onPress={onCreate}
                />
                <Choice
                  Icon={KeyRound}
                  title="Rejoindre un événement"
                  subtitle="Avec le code partagé par l'organisateur"
                  onPress={() => setStep("join")}
                />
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
              </>
            ) : (
              <>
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
                  onSubmitEditing={join}
                  accessibilityLabel="Code de l'événement"
                />

                {error !== "" && (
                  <Text style={styles.error} accessibilityRole="alert">
                    {error}
                  </Text>
                )}

                <View style={styles.actions}>
                  <Pressable
                    onPress={() => setStep("choice")}
                    disabled={isSaving}
                    style={({ pressed }) => [
                      styles.button,
                      styles.flexButton,
                      styles.cancel,
                      buttonShadow,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.cancelText}>Retour</Text>
                  </Pressable>
                  <Pressable
                    onPress={join}
                    disabled={!isComplete || isSaving}
                    style={({ pressed }) => [
                      styles.button,
                      styles.flexButton,
                      buttonShadow,
                      !isComplete && styles.disabled,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !isComplete || isSaving }}
                  >
                    <LinearGradient
                      colors={buttonGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.gradient}
                    >
                      {isSaving ? (
                        <ActivityIndicator color={colors.neutral} />
                      ) : (
                        <Text style={styles.submitText}>Rejoindre</Text>
                      )}
                    </LinearGradient>
                  </Pressable>
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Choice({
  Icon,
  title,
  subtitle,
  onPress,
}: {
  Icon: LucideIcon;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <View style={styles.choiceIcon}>
        <Icon size={22} color={colors.title} />
      </View>
      <View style={styles.choiceText}>
        <Text style={styles.choiceTitle}>{title}</Text>
        <Text style={styles.choiceSubtitle}>{subtitle}</Text>
      </View>
      <ChevronRight size={20} color={colors.textMuted} />
    </Pressable>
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
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.neutral,
  },
  choiceIcon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "#fbf2ed",
  },
  choiceText: {
    flex: 1,
    gap: 2,
  },
  choiceTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.text,
  },
  choiceSubtitle: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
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
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
  },
  flexButton: {
    flex: 1,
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
  gradient: {
    alignSelf: "stretch",
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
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
