import { Image } from "expo-image";
import { StyleSheet, useWindowDimensions } from "react-native";
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const MAX_SCALE = 4;
// Zoom appliqué par un double appui.
const DOUBLE_TAP_SCALE = 2.5;

const clamp = (value: number, min: number, max: number) => {
  "worklet";
  return Math.min(Math.max(value, min), max);
};

// Photo en plein écran qu'on agrandit avec deux doigts (ou un double appui)
// et qu'on déplace avec un doigt une fois agrandie.
export function ZoomableImage({
  uri,
  accessibilityLabel,
}: {
  uri: string;
  accessibilityLabel: string;
}) {
  const { width, height } = useWindowDimensions();

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);

  // La photo agrandie ne sort pas de l'écran plus que nécessaire.
  const clampTranslation = (value: number, size: number, zoom: number) => {
    "worklet";
    // Sous la taille normale (pincement à moins de 1), la photo reste
    // centrée : la limite ne doit pas devenir négative.
    const limit = Math.max(0, (size * (zoom - 1)) / 2);
    return clamp(value, -limit, limit);
  };

  const reset = () => {
    "worklet";
    scale.value = withTiming(1);
    savedScale.value = 1;
    translateX.value = withTiming(0);
    translateY.value = withTiming(0);
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
  };

  const pinch = usePinchGesture({
    onUpdate: (event) => {
      scale.value = clamp(savedScale.value * event.scale, 0.8, MAX_SCALE);
      translateX.value = clampTranslation(translateX.value, width, scale.value);
      translateY.value = clampTranslation(
        translateY.value,
        height,
        scale.value,
      );
    },
    onDeactivate: () => {
      if (scale.value <= 1) {
        reset();
        return;
      }
      savedScale.value = scale.value;
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    },
  });

  const pan = usePanGesture({
    onUpdate: (event) => {
      if (savedScale.value <= 1 && scale.value <= 1) return;
      translateX.value = clampTranslation(
        savedTranslateX.value + event.translationX,
        width,
        scale.value,
      );
      translateY.value = clampTranslation(
        savedTranslateY.value + event.translationY,
        height,
        scale.value,
      );
    },
    onDeactivate: () => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: () => {
      if (scale.value > 1) {
        reset();
        return;
      }
      scale.value = withTiming(DOUBLE_TAP_SCALE);
      savedScale.value = DOUBLE_TAP_SCALE;
    },
  });

  const gesture = useSimultaneousGestures(pinch, pan, doubleTap);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.container, animatedStyle]}>
        <Image
          source={uri}
          style={styles.image}
          contentFit="contain"
          transition={200}
          accessibilityLabel={accessibilityLabel}
        />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  image: {
    flex: 1,
  },
});
