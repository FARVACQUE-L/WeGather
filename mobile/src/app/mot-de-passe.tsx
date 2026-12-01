import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Check, Circle, Eye, EyeOff } from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/ScreenHeader";
import { colors, fonts, spacing } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";

// Mêmes règles que le serveur (helper/credentials.ts).
const PASSWORD_MAX_LENGTH = 256;
const PASSWORD_RULES = [
  {
    label: "Minimum 12 caractères",
    test: (value: string) => value.length >= 12,
  },
  { label: "Une majuscule", test: (value: string) => /[A-Z]/.test(value) },
  { label: "Une minuscule", test: (value: string) => /[a-z]/.test(value) },
  { label: "Un chiffre", test: (value: string) => /\d/.test(value) },
  {
    label: "Un caractère spécial (@$!%*?&)",
    test: (value: string) => /[@$!%*?&]/.test(value),
  },
];

export default function ChangePasswordScreen() {
  const { changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const isMismatch = confirmation !== "" && confirmation !== newPassword;
  const isValid =
    currentPassword !== "" &&
    PASSWORD_RULES.every(({ test }) => test(newPassword)) &&
    confirmation === newPassword;

  const update = (setValue: (value: string) => void) => (value: string) => {
    setValue(value);
    setErrorMessage("");
  };

  const save = async () => {
    if (!isValid || isSaving) return;

    setErrorMessage("");
    setIsSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      router.back();
      Alert.alert(
        "Mot de passe modifié",
        "Ta session reste ouverte sur ce téléphone. Tes autres appareils devront se reconnecter avec le nouveau mot de passe.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Une erreur est survenue, veuillez réessayer.",
      );
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScreenHeader
        title="Changer le mot de passe"
        backLabel="Retour à mon profil"
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          <PasswordField
            label="Ancien mot de passe"
            value={currentPassword}
            onChangeText={update(setCurrentPassword)}
            editable={!isSaving}
          />

          <PasswordField
            label="Nouveau mot de passe"
            value={newPassword}
            onChangeText={update(setNewPassword)}
            editable={!isSaving}
            isNew
          />
          <View style={styles.rules}>
            {PASSWORD_RULES.map(({ label, test }) => {
              const isMet = test(newPassword);
              const color = isMet ? colors.positive : colors.textMuted;
              return (
                <View
                  key={label}
                  style={styles.rule}
                  accessible
                  accessibilityLabel={`${label} : ${isMet ? "respecté" : "non respecté"}`}
                >
                  {isMet ? (
                    <Check size={14} color={color} />
                  ) : (
                    <Circle size={14} color={color} />
                  )}
                  <Text style={[styles.ruleText, { color }]}>{label}</Text>
                </View>
              );
            })}
          </View>

          <PasswordField
            label="Confirmez le mot de passe"
            value={confirmation}
            onChangeText={update(setConfirmation)}
            editable={!isSaving}
            isNew
            onSubmit={save}
          />
          {isMismatch && (
            <Text style={styles.error}>
              Les deux mots de passe ne correspondent pas.
            </Text>
          )}

          {errorMessage !== "" && (
            <Text style={styles.error} accessibilityRole="alert">
              {errorMessage}
            </Text>
          )}

          <Pressable
            onPress={save}
            disabled={!isValid || isSaving}
            style={({ pressed }) => [
              styles.submit,
              !isValid && styles.disabled,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !isValid || isSaving }}
          >
            <LinearGradient
              colors={["#e98d66", "#b44708"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.submitInner}
            >
              {isSaving ? (
                <ActivityIndicator color={colors.neutral} />
              ) : (
                <Text style={styles.submitText}>Enregistrer</Text>
              )}
            </LinearGradient>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PasswordField({
  label,
  value,
  onChangeText,
  editable,
  isNew = false,
  onSubmit,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  editable: boolean;
  // Nouveau mot de passe : le téléphone peut en proposer un.
  isNew?: boolean;
  onSubmit?: () => void;
}) {
  const [isVisible, setIsVisible] = useState(false);
  const Icon = isVisible ? Eye : EyeOff;

  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <View>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          editable={editable}
          secureTextEntry={!isVisible}
          maxLength={isNew ? PASSWORD_MAX_LENGTH : undefined}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={isNew ? "new-password" : "current-password"}
          textContentType={isNew ? "newPassword" : "password"}
          onSubmitEditing={onSubmit}
          accessibilityLabel={label}
        />
        <Pressable
          onPress={() => setIsVisible(!isVisible)}
          hitSlop={8}
          style={styles.eye}
          accessibilityRole="button"
          accessibilityLabel={
            isVisible ? "Masquer le mot de passe" : "Afficher le mot de passe"
          }
        >
          <Icon size={20} color={colors.textMuted} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  body: {
    padding: spacing.md,
    paddingBottom: spacing.xl * 2,
  },
  label: {
    marginTop: 18,
    marginBottom: 8,
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.text,
  },
  input: {
    height: 45,
    paddingLeft: 15,
    paddingRight: 45,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(194, 118, 118, 0.2)",
    backgroundColor: "rgba(226, 154, 154, 0.06)",
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.text,
  },
  eye: {
    position: "absolute",
    top: 0,
    right: 12,
    bottom: 0,
    justifyContent: "center",
  },
  rules: {
    gap: 4,
    marginTop: spacing.sm,
  },
  rule: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  ruleText: {
    fontFamily: fonts.regular,
    fontSize: 12,
  },
  error: {
    marginTop: spacing.sm,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.negative,
  },
  submit: {
    marginTop: spacing.lg,
    borderRadius: 20,
    overflow: "hidden",
  },
  submitInner: {
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  submitText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.neutral,
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.7,
  },
});
