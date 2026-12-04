import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";

// Même format que le recadrage du site : 4/3, 1200 px de large, JPEG.
const RATIO = 4 / 3;
const OUTPUT_WIDTH = 1200;
// Photo de profil : carrée, affichée en petit.
const SQUARE_WIDTH = 600;
// Photos de galerie : cadrage d'origine, plus grand côté limité.
const GALLERY_MAX_SIDE = 2000;

// Levée quand l'utilisateur a refusé l'accès à l'appareil photo.
export class CameraPermissionError extends Error {
  constructor() {
    super(
      "WeGather n'a pas accès à l'appareil photo. Autorise-le dans les réglages du téléphone.",
    );
  }
}

// Choisit une photo dans la galerie du téléphone (ou la prend avec
// l'appareil photo) et la prépare pour l'envoi. Renvoie null si
// l'utilisateur annule.
// crop: false garde le cadrage d'origine (galerie) au lieu du 4/3.
// square: true recadre en carré (photo de profil) au lieu du 4/3.
export const pickPhoto = async ({
  crop = true,
  square = false,
  source = "library",
}: {
  crop?: boolean;
  square?: boolean;
  source?: "library" | "camera";
} = {}): Promise<string | null> => {
  const ratio = square ? 1 : RATIO;
  const outputWidth = square ? SQUARE_WIDTH : OUTPUT_WIDTH;

  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new CameraPermissionError();
  }
  const launch =
    source === "camera"
      ? ImagePicker.launchCameraAsync
      : ImagePicker.launchImageLibraryAsync;

  const result = await launch({
    mediaTypes: ["images"],
    // Recadrage manuel sur Android ; sur iPhone le recadrage système est
    // forcément carré : pour le 4/3, on recadre au centre ci-dessous.
    allowsEditing: crop && (square || Platform.OS === "android"),
    aspect: square ? [1, 1] : [4, 3],
    quality: 1,
  });
  if (result.canceled || !result.assets?.[0]) return null;

  const { uri, width, height } = result.assets[0];
  const context = ImageManipulator.manipulate(uri);

  if (!crop) {
    if (width >= height && width > GALLERY_MAX_SIDE) {
      context.resize({ width: GALLERY_MAX_SIDE, height: null });
    } else if (height > width && height > GALLERY_MAX_SIDE) {
      context.resize({ width: null, height: GALLERY_MAX_SIDE });
    }
  } else if (width > 0 && height > 0) {
    const cropWidth = width / height > ratio ? height * ratio : width;
    const cropHeight = cropWidth / ratio;
    context.crop({
      originX: Math.round((width - cropWidth) / 2),
      originY: Math.round((height - cropHeight) / 2),
      width: Math.round(cropWidth),
      height: Math.round(cropHeight),
    });
    if (cropWidth > outputWidth) {
      context.resize({ width: outputWidth, height: null });
    }
  }

  const image = await context.renderAsync();
  const saved = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.85,
  });
  return saved.uri;
};

// Fichier local à joindre à un FormData. Le fetch d'Expo (SDK 58) ne
// sait pas lire le format React Native { uri, name, type } : il échoue
// avant même de contacter le serveur. Il lit en revanche les objets qui
// fournissent leur contenu par bytes(), comme File d'expo-file-system.
export const photoFile = (uri: string, name: string) => {
  const file = new File(uri);
  return {
    name,
    type: "image/jpeg",
    bytes: () => file.bytes(),
  } as unknown as Blob;
};
