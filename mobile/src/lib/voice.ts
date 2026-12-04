import {
  AudioQuality,
  IOSOutputFormat,
  type RecordingOptions,
} from "expo-audio";
import { File } from "expo-file-system";

// Même limite que le serveur (messageActions.ts), sans sa marge.
export const MAX_VOICE_MS = 5 * 60 * 1000;
// En dessous, l'appui sur le micro était sans doute involontaire.
export const MIN_VOICE_MS = 1000;

// AAC mono à 64 kbit/s dans un .m4a : environ 2,4 Mo pour 5 minutes,
// largement assez pour la voix. Le serveur n'accepte que ce format.
export const VOICE_RECORDING: RecordingOptions = {
  extension: ".m4a",
  sampleRate: 44100,
  numberOfChannels: 1,
  bitRate: 64000,
  android: {
    outputFormat: "mpeg4",
    audioEncoder: "aac",
  },
  ios: {
    outputFormat: IOSOutputFormat.MPEG4AAC,
    audioQuality: AudioQuality.HIGH,
  },
  web: {
    mimeType: "audio/webm",
    bitsPerSecond: 64000,
  },
};

// "0:07", "4:59"
export const formatVoiceDuration = (milliseconds: number) => {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
};

// Fichier enregistré, prêt pour un FormData (voir photoFile dans
// lib/photos.ts : le fetch d'Expo lit le contenu par bytes()).
export const voiceFile = (uri: string) => {
  const file = new File(uri);
  return {
    name: "vocal.m4a",
    type: "audio/mp4",
    bytes: () => file.bytes(),
  } as unknown as Blob;
};

// Supprime l'enregistrement local une fois envoyé ou abandonné.
export const deleteVoiceFile = (uri: string | null) => {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {}
};
