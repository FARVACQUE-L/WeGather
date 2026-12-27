import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { Check, Download, Heart, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, fonts, spacing } from "@/constants/theme";
import { imageUrl } from "@/lib/imageUrl";
import { useViewerNavigationBar } from "@/lib/systemBars";
import type { Photo } from "@/types/gallery";

// Aperçu plein écran de la galerie : on glisse pour passer d'une photo
// à l'autre, avec la description et le bouton « j'aime » en bas.
export function PhotoViewer({
  photos,
  startIndex,
  likedIds,
  onLike,
  onSave,
  onClose,
}: {
  photos: Photo[];
  // null : aperçu fermé.
  startIndex: number | null;
  likedIds: Set<number>;
  onLike: (photo: Photo) => void;
  // Enregistre la photo dans le téléphone ; renvoie true si c'est fait.
  onSave: (photo: Photo) => Promise<boolean>;
  onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [savingId, setSavingId] = useState<number | null>(null);
  // Photos déjà enregistrées pendant cet aperçu (coche à la place).
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (startIndex !== null) {
      setIndex(startIndex);
      setSavedIds(new Set());
    }
  }, [startIndex]);

  // La liste peut raccourcir pendant l'aperçu (photo supprimée ailleurs).
  const current = photos[Math.min(index, photos.length - 1)];
  const isLiked = current ? likedIds.has(current.gallery_id) : false;
  const isSaved = current ? savedIds.has(current.gallery_id) : false;

  const isOpen = startIndex !== null && photos.length > 0;
  useViewerNavigationBar(isOpen);

  const save = async () => {
    if (!current || savingId !== null) return;
    setSavingId(current.gallery_id);
    const id = current.gallery_id;
    if (await onSave(current)) {
      setSavedIds((saved) => new Set(saved).add(id));
    }
    setSavingId(null);
  };

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="fade"
      statusBarTranslucent
      // Le fond noir passe sous les boutons Android (retour, accueil…).
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      {/* Heure, batterie… en blanc sur le noir, le temps de l'aperçu. */}
      <StatusBar style="light" />
      <View style={styles.viewer}>
        {startIndex !== null && (
          <FlatList
            data={photos}
            keyExtractor={(photo) => String(photo.gallery_id)}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={Math.min(startIndex, photos.length - 1)}
            getItemLayout={(_, itemIndex) => ({
              length: width,
              offset: width * itemIndex,
              index: itemIndex,
            })}
            onMomentumScrollEnd={(scroll) =>
              setIndex(Math.round(scroll.nativeEvent.contentOffset.x / width))
            }
            renderItem={({ item }) => (
              <Image
                source={imageUrl(item.gallery_link)}
                style={{ width, height: "100%" }}
                contentFit="contain"
                accessibilityLabel={
                  item.gallery_description ?? "Photo de l'événement"
                }
              />
            )}
          />
        )}

        <SafeAreaView edges={["top"]} style={styles.top}>
          <Text style={styles.counter}>
            {Math.min(index, photos.length - 1) + 1} / {photos.length}
          </Text>
          <View style={styles.topActions}>
            <Pressable
              onPress={save}
              disabled={savingId !== null || isSaved}
              hitSlop={8}
              style={styles.roundButton}
              accessibilityRole="button"
              accessibilityLabel={
                isSaved ? "Photo enregistrée" : "Enregistrer dans le téléphone"
              }
            >
              {savingId !== null ? (
                <ActivityIndicator color={colors.neutral} />
              ) : isSaved ? (
                <Check size={22} color={colors.neutral} />
              ) : (
                <Download size={22} color={colors.neutral} />
              )}
            </Pressable>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={styles.roundButton}
              accessibilityRole="button"
              accessibilityLabel="Fermer la photo"
            >
              <X size={26} color={colors.neutral} />
            </Pressable>
          </View>
        </SafeAreaView>

        {current && (
          <SafeAreaView edges={["bottom"]} style={styles.bottom}>
            <Text style={styles.description} numberOfLines={3}>
              {current.gallery_description || "Aucune description"}
            </Text>
            <Pressable
              onPress={() => onLike(current)}
              hitSlop={8}
              style={styles.like}
              accessibilityRole="button"
              accessibilityLabel={isLiked ? "Je n'aime plus" : "J'aime"}
              accessibilityState={{ selected: isLiked }}
            >
              <Heart
                size={24}
                color={isLiked ? colors.accent : colors.neutral}
                fill={isLiked ? colors.accent : "transparent"}
              />
              <Text style={styles.likeCount}>{Number(current.like_count)}</Text>
            </Pressable>
          </SafeAreaView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  viewer: {
    flex: 1,
    backgroundColor: "#000",
  },
  top: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  counter: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    color: colors.neutral,
  },
  topActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  roundButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  description: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.neutral,
  },
  like: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  likeCount: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    color: colors.neutral,
  },
});
