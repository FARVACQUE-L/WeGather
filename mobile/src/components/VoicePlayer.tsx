import {
  type AudioPlayer,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from "expo-audio";
import { Pause, Play } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  type GestureResponderEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { colors, fonts, spacing } from "@/constants/theme";
import { imageUrl } from "@/lib/imageUrl";
import { formatVoiceDuration } from "@/lib/voice";

// Un seul vocal joue à la fois dans toute l'app.
let activePlayer: AudioPlayer | null = null;

// Met en pause le vocal en cours (avant un enregistrement, par exemple).
export const pauseActiveVoice = () => {
  activePlayer?.pause();
};

// Lecteur d'un message vocal. Le fichier n'est chargé qu'au premier appui
// sur « lecture » : un chat rempli de vocaux ne les télécharge pas tous.
export function VoicePlayer({
  path,
  durationMillis,
  isMine,
}: {
  path: string;
  // Durée mesurée à l'enregistrement, affichée avant le chargement.
  durationMillis: number | null;
  isMine: boolean;
}) {
  const player = useAudioPlayer(null, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [barWidth, setBarWidth] = useState(0);

  // Fin de lecture : retour au début, prêt à être relu.
  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      player.seekTo(0).catch(() => {});
    }
  }, [status.didJustFinish, player]);

  // Le lecteur est libéré avec la bulle : on oublie qu'il jouait.
  useEffect(
    () => () => {
      if (activePlayer === player) activePlayer = null;
    },
    [player],
  );

  const totalMs =
    status.duration > 0 ? status.duration * 1000 : (durationMillis ?? 0);
  const currentMs = isLoaded ? status.currentTime * 1000 : 0;
  const progress = totalMs > 0 ? Math.min(currentMs / totalMs, 1) : 0;
  const isPlaying = status.playing;
  const color = isMine ? colors.neutral : colors.title;

  const toggle = async () => {
    if (isPlaying) {
      player.pause();
      return;
    }

    const uri = imageUrl(path);
    if (!uri) return;

    setIsStarting(true);
    try {
      // Sur iPhone, joue même quand le téléphone est en mode silencieux.
      await setAudioModeAsync({ playsInSilentMode: true });
      if (!isLoaded) {
        player.replace({ uri });
        setIsLoaded(true);
      }
      if (activePlayer && activePlayer !== player) activePlayer.pause();
      activePlayer = player;
      player.play();
    } catch {
    } finally {
      setIsStarting(false);
    }
  };

  // Un appui sur la barre déplace la lecture à cet endroit.
  const seek = (event: GestureResponderEvent) => {
    if (!isLoaded || barWidth === 0 || totalMs === 0) return;
    const ratio = Math.min(
      Math.max(event.nativeEvent.locationX / barWidth, 0),
      1,
    );
    player.seekTo((ratio * totalMs) / 1000).catch(() => {});
  };

  const isWaiting =
    isStarting || (isLoaded && status.isBuffering && !isPlaying);

  return (
    <View style={styles.player}>
      <Pressable
        onPress={toggle}
        hitSlop={8}
        style={[styles.button, isMine ? styles.buttonMine : styles.buttonOther]}
        accessibilityRole="button"
        accessibilityLabel={
          isPlaying ? "Mettre le vocal en pause" : "Écouter le message vocal"
        }
      >
        {isWaiting ? (
          <ActivityIndicator
            size="small"
            color={isMine ? colors.accentDark : colors.neutral}
          />
        ) : isPlaying ? (
          <Pause
            size={16}
            color={isMine ? colors.accentDark : colors.neutral}
            fill={isMine ? colors.accentDark : colors.neutral}
          />
        ) : (
          <Play
            size={16}
            color={isMine ? colors.accentDark : colors.neutral}
            fill={isMine ? colors.accentDark : colors.neutral}
          />
        )}
      </Pressable>

      <Pressable
        onPress={seek}
        onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
        style={styles.track}
        accessibilityRole="adjustable"
        accessibilityLabel="Position dans le message vocal"
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.round(progress * 100),
        }}
      >
        <View
          style={[
            styles.trackBackground,
            {
              backgroundColor: isMine
                ? "rgba(255, 255, 255, 0.4)"
                : colors.border,
            },
          ]}
        >
          <View
            style={[
              styles.trackFill,
              { width: `${progress * 100}%`, backgroundColor: color },
            ]}
          />
        </View>
      </Pressable>

      <Text style={[styles.time, { color }]}>
        {formatVoiceDuration(isPlaying || currentMs > 0 ? currentMs : totalMs)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  player: {
    width: 220,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 2,
  },
  button: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 17,
  },
  buttonMine: {
    backgroundColor: colors.neutral,
  },
  buttonOther: {
    backgroundColor: colors.accentDark,
  },
  track: {
    flex: 1,
    height: 24,
    justifyContent: "center",
  },
  trackBackground: {
    height: 4,
    overflow: "hidden",
    borderRadius: 2,
  },
  trackFill: {
    height: "100%",
    borderRadius: 2,
  },
  time: {
    minWidth: 34,
    fontFamily: fonts.semiBold,
    fontSize: 12,
    textAlign: "right",
  },
});
