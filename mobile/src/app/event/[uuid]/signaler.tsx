import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  Bug,
  CalendarX,
  FileText,
  FileUp,
  ImagePlus,
  type LucideIcon,
  UserRoundX,
  X,
} from "lucide-react-native";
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
import { SITE_URL } from "@/constants/config";
import { colors, fonts, spacing } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useEvent } from "@/context/EventContext";
import { ApiError, api } from "@/lib/api";
import { documentPart, pickDocument } from "@/lib/documents";
import { imageUrl } from "@/lib/imageUrl";
import { photoFile, pickPhoto } from "@/lib/photos";

// Mêmes limites que le serveur (helper/validation.ts, middleware/upload.ts).
const DESCRIPTION_MAX_LENGTH = 255;
const MAX_PROOFS = 5;

type ReportType = "event" | "user" | "bug";

// Route et noms des champs attendus par le serveur pour chaque type.
const REPORT_TYPES: Record<
  ReportType,
  { label: string; Icon: LucideIcon; path: string; field: string }
> = {
  event: {
    label: "L'événement",
    Icon: CalendarX,
    path: "/api/userreport-event",
    field: "reported_event",
  },
  user: {
    label: "Un membre",
    Icon: UserRoundX,
    path: "/api/userreport-user",
    field: "reported_user",
  },
  bug: {
    label: "Un bug",
    Icon: Bug,
    path: "/api/userreport-bug",
    field: "reported_bug",
  },
};

type Proof = {
  key: string;
  name: string;
  // Aperçu pour une image, null pour un PDF.
  previewUri: string | null;
  part: Blob;
};

let proofCount = 0;

export default function ReportScreen() {
  const { uuid, event, group } = useEvent();
  const { user } = useAuth();
  const [type, setType] = useState<ReportType | null>(null);
  const [reportedUserId, setReportedUserId] = useState<number | null>(null);
  const [description, setDescription] = useState("");
  const [proofs, setProofs] = useState<Proof[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [isSending, setIsSending] = useState(false);

  if (!event || !group) return null;

  const otherMembers = group.members.filter(
    (member) => member.euj_id_user !== user?.id,
  );
  const canAddProof = proofs.length < MAX_PROOFS && !isAdding && !isSending;

  const addProof = (proof: Omit<Proof, "key">) => {
    proofCount += 1;
    setProofs((current) => [...current, { ...proof, key: String(proofCount) }]);
    setErrorMessage("");
  };

  const addPhoto = async () => {
    setIsAdding(true);
    try {
      const uri = await pickPhoto({ crop: false });
      if (uri) {
        addProof({
          name: "capture.jpg",
          previewUri: uri,
          part: photoFile(uri, `capture-${proofCount + 1}.jpg`),
        });
      }
    } catch {
      setErrorMessage("Impossible de lire cette photo.");
    } finally {
      setIsAdding(false);
    }
  };

  const addFile = async () => {
    setIsAdding(true);
    try {
      const file = await pickDocument();
      if (file) {
        const part = documentPart(file);
        addProof({
          name: file.name,
          previewUri: file.type?.startsWith("image/") ? file.uri : null,
          part,
        });
      }
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Impossible de lire ce fichier.",
      );
    } finally {
      setIsAdding(false);
    }
  };

  const validate = () => {
    if (!type) return "Choisis ce que tu veux signaler.";
    if (type === "user" && reportedUserId === null) {
      return "Choisis le membre à signaler.";
    }
    if (!description.trim()) return "Décris le problème.";
    if (proofs.length === 0) {
      return "Ajoute au moins une capture ou un fichier.";
    }
    return null;
  };

  const send = async () => {
    if (isSending) return;

    const error = validate();
    if (error || !type) {
      setErrorMessage(error ?? "");
      return;
    }

    const { path, field } = REPORT_TYPES[type];
    const body = new FormData();
    if (type !== "bug") body.append("event_uuid", uuid);
    if (type === "user") {
      body.append("reported_user_id_user", String(reportedUserId));
    }
    body.append(`${field}_description`, description.trim());
    for (const proof of proofs) {
      body.append(`${field}_image`, proof.part);
    }

    setErrorMessage("");
    setIsSending(true);
    try {
      await api(path, { method: "POST", body });
      router.back();
      Alert.alert(
        "Signalement envoyé",
        "Merci pour ton retour, l'équipe WeGather va l'examiner.",
      );
    } catch (sendError) {
      setErrorMessage(
        sendError instanceof ApiError
          ? sendError.message
          : "Une erreur est survenue, ton signalement n'a pas pu être envoyé.",
      );
      setIsSending(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScreenHeader title="Signaler un problème" subtitle={event.event_name} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.intro}>
            Aide-nous à garder WeGather agréable : ton signalement est envoyé à
            l'équipe de modération.
          </Text>

          <Label text="Que veux-tu signaler ?" />
          <View style={styles.types}>
            {(Object.keys(REPORT_TYPES) as ReportType[]).map((value) => {
              const { label, Icon } = REPORT_TYPES[value];
              const isActive = type === value;
              const color = isActive ? colors.neutral : colors.title;
              return (
                <Pressable
                  key={value}
                  onPress={() => {
                    setType(value);
                    setErrorMessage("");
                  }}
                  disabled={isSending}
                  style={[styles.type, isActive && styles.typeActive]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isActive }}
                >
                  <Icon size={22} color={color} />
                  <Text style={[styles.typeText, { color }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>

          {type === "user" && (
            <>
              <Label text="Quel membre ?" />
              {otherMembers.length === 0 ? (
                <Text style={styles.hint}>
                  Il n'y a aucun autre membre dans cet événement.
                </Text>
              ) : (
                <View style={styles.members}>
                  {otherMembers.map((member) => {
                    const isSelected = reportedUserId === member.euj_id_user;
                    const photo = imageUrl(member.user_profile_picture);
                    return (
                      <Pressable
                        key={member.euj_id_user}
                        onPress={() => {
                          setReportedUserId(member.euj_id_user);
                          setErrorMessage("");
                        }}
                        disabled={isSending}
                        style={[
                          styles.member,
                          isSelected && styles.memberSelected,
                        ]}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: isSelected }}
                      >
                        <View style={styles.avatar}>
                          {photo ? (
                            <Image
                              source={photo}
                              style={styles.avatarImage}
                              contentFit="cover"
                            />
                          ) : (
                            <Text style={styles.avatarInitial}>
                              {member.user_username.charAt(0).toUpperCase()}
                            </Text>
                          )}
                        </View>
                        <Text style={styles.memberName} numberOfLines={1}>
                          {member.user_username}
                        </Text>
                        <View
                          style={[
                            styles.radio,
                            isSelected && styles.radioSelected,
                          ]}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          )}

          <Label text="Détails du problème" />
          <TextInput
            style={styles.textArea}
            value={description}
            onChangeText={(value) => {
              setDescription(value);
              setErrorMessage("");
            }}
            placeholder="Décris la situation avec autant de détails que possible..."
            placeholderTextColor="#aaa"
            maxLength={DESCRIPTION_MAX_LENGTH}
            editable={!isSending}
            multiline
            textAlignVertical="top"
            accessibilityLabel="Détails du problème"
          />
          <Text style={styles.counter}>
            {description.length}/{DESCRIPTION_MAX_LENGTH}
          </Text>

          <Label
            text={`Preuves et captures (${proofs.length}/${MAX_PROOFS})`}
          />
          <Text style={styles.hint}>
            Au moins une capture d'écran, photo ou PDF (8 Mo maximum chacun).
          </Text>
          {proofs.length > 0 && (
            <View style={styles.proofs}>
              {proofs.map((proof) => (
                <View key={proof.key} style={styles.proof}>
                  {proof.previewUri ? (
                    <Image
                      source={proof.previewUri}
                      style={styles.proofImage}
                      contentFit="cover"
                      accessibilityLabel={proof.name}
                    />
                  ) : (
                    <View style={styles.proofFile}>
                      <FileText size={26} color={colors.title} />
                      <Text style={styles.proofName} numberOfLines={2}>
                        {proof.name}
                      </Text>
                    </View>
                  )}
                  <Pressable
                    onPress={() =>
                      setProofs((current) =>
                        current.filter((item) => item.key !== proof.key),
                      )
                    }
                    disabled={isSending}
                    hitSlop={8}
                    style={styles.proofRemove}
                    accessibilityRole="button"
                    accessibilityLabel={`Retirer ${proof.name}`}
                  >
                    <X size={14} color={colors.neutral} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}
          <View style={styles.proofButtons}>
            <ProofButton
              Icon={ImagePlus}
              label="Ajouter une photo"
              disabled={!canAddProof}
              onPress={addPhoto}
            />
            <ProofButton
              Icon={FileUp}
              label="Ajouter un fichier"
              disabled={!canAddProof}
              onPress={addFile}
            />
          </View>
          {isAdding && (
            <ActivityIndicator color={colors.title} style={styles.adding} />
          )}

          {errorMessage !== "" && (
            <Text style={styles.error} accessibilityRole="alert">
              {errorMessage}
            </Text>
          )}

          <Pressable
            onPress={send}
            disabled={isSending || isAdding}
            style={({ pressed }) => [styles.submit, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <LinearGradient
              colors={["#e98d66", "#b44708"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.submitInner}
            >
              {isSending ? (
                <ActivityIndicator color={colors.neutral} />
              ) : (
                <Text style={styles.submitText}>Envoyer le signalement</Text>
              )}
            </LinearGradient>
          </Pressable>

          <Text style={styles.legal}>
            En envoyant ce signalement, tu acceptes nos{" "}
            <Text
              style={styles.legalLink}
              onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/CGV`)}
              accessibilityRole="link"
            >
              conditions d'utilisation
            </Text>{" "}
            et notre{" "}
            <Text
              style={styles.legalLink}
              onPress={() =>
                WebBrowser.openBrowserAsync(`${SITE_URL}/confidentialite`)
              }
              accessibilityRole="link"
            >
              politique de confidentialité
            </Text>
            .
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Label({ text }: { text: string }) {
  return <Text style={styles.label}>{text}</Text>;
}

function ProofButton({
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
      style={({ pressed }) => [
        styles.proofButton,
        (pressed || disabled) && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      <Icon size={16} color={colors.title} />
      <Text style={styles.proofButtonText}>{label}</Text>
    </Pressable>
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
  intro: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.textMuted,
  },
  label: {
    marginTop: 18,
    marginBottom: 8,
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.text,
  },
  hint: {
    marginBottom: spacing.sm,
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
  },
  types: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  type: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    paddingVertical: spacing.md,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.neutral,
  },
  typeActive: {
    borderColor: colors.accentDark,
    backgroundColor: colors.accentDark,
  },
  typeText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
  },
  members: {
    gap: spacing.sm,
  },
  member: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.sm + 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.neutral,
  },
  memberSelected: {
    borderColor: colors.accentDark,
  },
  avatar: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: 18,
    backgroundColor: "#fbf2ed",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarInitial: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.accentDark,
  },
  memberName: {
    flex: 1,
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.text,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.border,
  },
  radioSelected: {
    borderWidth: 6,
    borderColor: colors.accentDark,
  },
  textArea: {
    height: 110,
    paddingHorizontal: 15,
    paddingTop: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(194, 118, 118, 0.2)",
    backgroundColor: "rgba(226, 154, 154, 0.06)",
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.text,
  },
  counter: {
    alignSelf: "flex-end",
    marginTop: 4,
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textMuted,
  },
  proofs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  proof: {
    width: 96,
    height: 96,
    overflow: "hidden",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fbf2ed",
  },
  proofImage: {
    width: "100%",
    height: "100%",
  },
  proofFile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    padding: 6,
  },
  proofName: {
    fontFamily: fonts.regular,
    fontSize: 10,
    color: colors.text,
    textAlign: "center",
  },
  proofRemove: {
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
  proofButtons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  proofButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.neutral,
  },
  proofButtonText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: colors.title,
  },
  adding: {
    marginTop: spacing.sm,
  },
  error: {
    marginTop: spacing.md,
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
  legal: {
    marginTop: spacing.md,
    fontFamily: fonts.regular,
    fontSize: 11,
    lineHeight: 16,
    color: colors.textMuted,
    textAlign: "center",
  },
  legalLink: {
    fontFamily: fonts.semiBold,
    color: colors.title,
  },
  pressed: {
    opacity: 0.7,
  },
});
