import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { ImagePlus, Trash2, Undo2 } from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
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

import { DateTimeField } from "@/components/DateTimeField";
import { ScreenHeader } from "@/components/ScreenHeader";
import { buttonShadow, colors, fonts, spacing } from "@/constants/theme";
import { startOfToday, toDayString } from "@/lib/dates";
import { imageUrl } from "@/lib/imageUrl";
import { photoFile, pickPhoto } from "@/lib/photos";
import type { EventData } from "@/types/event";

// Mêmes limites que le serveur (helper/validation.ts).
const NAME_MAX_LENGTH = 45;
const DESCRIPTION_MAX_LENGTH = 255;
const LOCATION_MAX_LENGTH = 100;

type Form = {
  name: string;
  dateStart: string;
  dateEnd: string;
  description: string;
  location: string;
};

const EMPTY_FORM: Form = {
  name: "",
  dateStart: "",
  dateEnd: "",
  description: "",
  location: "",
};

const toForm = (event: EventData): Form => ({
  name: event.event_name,
  dateStart: event.event_date_start.slice(0, 10),
  dateEnd: event.event_date_end.slice(0, 10),
  description: event.event_description,
  location: event.event_location,
});

// Écran de création (event absent) ou de modification d'un événement.
export function EventForm({
  event,
  onSubmit,
}: {
  event?: EventData;
  // Renvoie un message d'erreur à afficher, ou rien si tout s'est bien passé.
  onSubmit: (body: FormData) => Promise<string | undefined>;
}) {
  // Version de départ, pour repérer les modifications.
  const [initialForm] = useState<Form>(event ? toForm(event) : EMPTY_FORM);
  const [form, setForm] = useState<Form>(initialForm);
  // Nouvelle photo choisie. Le serveur permet de remplacer la photo d'un
  // événement, mais pas de la retirer.
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isPreparingPhoto, setIsPreparingPhoto] = useState(false);

  const savedPhoto = event ? imageUrl(event.event_picture) : null;
  const previewUri = photoUri ?? savedPhoto;

  // Comme sur le site, un événement ne peut pas commencer dans le passé.
  // S'il a déjà commencé, sa date de début reste sélectionnable.
  const today = toDayString(startOfToday());
  const minimumStart =
    initialForm.dateStart && initialForm.dateStart < today
      ? initialForm.dateStart
      : today;

  const update = (key: keyof Form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrorMessage("");
  };

  const choosePhoto = async () => {
    setIsPreparingPhoto(true);
    setErrorMessage("");
    try {
      const uri = await pickPhoto();
      if (uri) setPhotoUri(uri);
    } catch {
      setErrorMessage("Impossible de préparer cette photo.");
    } finally {
      setIsPreparingPhoto(false);
    }
  };

  const validate = () => {
    const missing = [
      !form.name.trim() && "le nom",
      !form.dateStart && "la date de début",
      !form.dateEnd && "la date de fin",
      !form.location.trim() && "le lieu",
      !form.description.trim() && "la description",
    ].filter(Boolean);
    if (missing.length > 0) return `Il vous manque : ${missing.join(", ")}`;

    // Les jours "AAAA-MM-JJ" se comparent comme du texte.
    if (form.dateEnd < form.dateStart) {
      return "La date de fin ne peut pas être avant la date de début.";
    }

    const hasChanged =
      photoUri !== null ||
      (Object.keys(form) as (keyof Form)[]).some(
        (key) => form[key].trim() !== initialForm[key].trim(),
      );
    if (event && !hasChanged) return "Aucune modification n'a été détectée.";

    return null;
  };

  const save = async () => {
    if (isSaving) return;

    const error = validate();
    if (error) {
      setErrorMessage(error);
      return;
    }

    setIsSaving(true);
    setErrorMessage("");

    const body = new FormData();
    body.append("event_name", form.name.trim());
    body.append("event_date_start", form.dateStart);
    body.append("event_date_end", form.dateEnd);
    body.append("event_description", form.description.trim());
    body.append("event_location", form.location.trim());
    if (photoUri) {
      body.append("picture", photoFile(photoUri, "event.jpg"));
    }

    const message = await onSubmit(body);
    if (message) {
      setErrorMessage(message);
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScreenHeader
        title={event ? "Modifier l'événement" : "Nouvel événement"}
        subtitle={event?.event_name}
        backLabel={event ? "Retour à l'événement" : "Retour aux événements"}
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          <Label text="Nom de votre événement" />
          <TextInput
            style={styles.input}
            value={form.name}
            onChangeText={(value) => update("name", value)}
            placeholder="Ex : Festival de Jazz"
            placeholderTextColor="#aaa"
            maxLength={NAME_MAX_LENGTH}
            autoCapitalize="sentences"
            accessibilityLabel="Nom de votre événement"
          />

          <Label text="Dates de début et de fin" />
          <View style={styles.row}>
            <DateTimeField
              mode="date"
              label="Date de début"
              placeholder="Début"
              value={form.dateStart}
              onChange={(value) => update("dateStart", value)}
              minimumDate={minimumStart}
            />
            <DateTimeField
              mode="date"
              label="Date de fin"
              placeholder="Fin"
              value={form.dateEnd}
              onChange={(value) => update("dateEnd", value)}
              minimumDate={form.dateStart || today}
            />
          </View>

          <Label text="Lieu" />
          <TextInput
            style={styles.input}
            value={form.location}
            onChangeText={(value) => update("location", value)}
            placeholder="Ex : Paris"
            placeholderTextColor="#aaa"
            maxLength={LOCATION_MAX_LENGTH}
            autoCapitalize="sentences"
            accessibilityLabel="Lieu"
          />

          <Label text="Description" />
          <TextInput
            style={[styles.input, styles.textArea]}
            value={form.description}
            onChangeText={(value) => update("description", value)}
            placeholder="Décrivez votre événement..."
            placeholderTextColor="#aaa"
            maxLength={DESCRIPTION_MAX_LENGTH}
            autoCapitalize="sentences"
            multiline
            textAlignVertical="top"
            accessibilityLabel="Description"
          />
          <Text style={styles.counter}>
            {form.description.length}/{DESCRIPTION_MAX_LENGTH}
          </Text>

          <Label text={event ? "Photo" : "Photo (facultatif)"} />
          {previewUri && (
            <Image
              source={previewUri}
              style={styles.preview}
              contentFit="cover"
              accessibilityLabel="Aperçu de la photo de l'événement"
            />
          )}
          <View style={styles.photoButtons}>
            <Pressable
              onPress={choosePhoto}
              disabled={isPreparingPhoto || isSaving}
              style={({ pressed }) => [
                styles.photoButton,
                buttonShadow,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              {isPreparingPhoto ? (
                <ActivityIndicator color={colors.title} size="small" />
              ) : (
                <ImagePlus size={16} color={colors.title} />
              )}
              <Text style={styles.photoButtonText}>
                {previewUri ? "Changer la photo" : "Choisir une photo"}
              </Text>
            </Pressable>
            {photoUri && (
              <Pressable
                onPress={() => setPhotoUri(null)}
                disabled={isPreparingPhoto || isSaving}
                style={({ pressed }) => [
                  styles.photoButton,
                  buttonShadow,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                {event ? (
                  <Undo2 size={16} color={colors.title} />
                ) : (
                  <Trash2 size={16} color={colors.negative} />
                )}
                <Text
                  style={[styles.photoButtonText, !event && styles.removeText]}
                >
                  {event ? "Garder l'ancienne" : "Retirer la photo"}
                </Text>
              </Pressable>
            )}
          </View>

          {errorMessage !== "" && (
            <Text style={styles.error} accessibilityRole="alert">
              {errorMessage}
            </Text>
          )}

          <Pressable
            onPress={save}
            disabled={isSaving || isPreparingPhoto}
            style={({ pressed }) => [
              styles.submit,
              buttonShadow,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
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
                <Text style={styles.submitText}>
                  {event ? "Enregistrer" : "Créer l'événement"}
                </Text>
              )}
            </LinearGradient>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Label({ text }: { text: string }) {
  return <Text style={styles.label}>{text}</Text>;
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
    paddingHorizontal: 15,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(194, 118, 118, 0.2)",
    backgroundColor: "rgba(226, 154, 154, 0.06)",
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.text,
  },
  textArea: {
    height: 100,
    paddingTop: 12,
  },
  counter: {
    alignSelf: "flex-end",
    marginTop: 4,
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textMuted,
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  preview: {
    width: "100%",
    aspectRatio: 4 / 3,
    borderRadius: 12,
    backgroundColor: "#fbf2ed",
  },
  photoButtons: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  photoButton: {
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
  photoButtonText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: colors.title,
  },
  removeText: {
    color: colors.negative,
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
  },
  submitInner: {
    borderRadius: 20,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  submitText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.neutral,
  },
  pressed: {
    opacity: 0.7,
  },
});
