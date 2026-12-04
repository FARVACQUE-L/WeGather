import { Hand } from "lucide-react-native";
import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet } from "react-native";

// Angle maximal du coucou, de chaque côté.
const ANGLE = 20;
const STEP_MS = 140;
// Pause entre deux coucous.
const PAUSE_MS = 2500;

// Main qui fait coucou de gauche à droite à côté du « Salut, … ».
// Elle reste immobile si l'utilisateur a demandé moins d'animations.
export function WavingHand({ size, color }: { size: number; color: string }) {
  const rotation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const swing = (toValue: number) =>
      Animated.timing(rotation, {
        toValue,
        duration: STEP_MS,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      });

    const wave = Animated.loop(
      Animated.sequence([
        swing(1),
        swing(-1),
        swing(1),
        swing(-1),
        swing(0),
        Animated.delay(PAUSE_MS),
      ]),
    );

    let isActive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduceMotion) => {
        if (isActive && !reduceMotion) wave.start();
      })
      .catch(() => {});

    return () => {
      isActive = false;
      wave.stop();
    };
  }, [rotation]);

  const rotate = rotation.interpolate({
    inputRange: [-1, 1],
    outputRange: [`-${ANGLE}deg`, `${ANGLE}deg`],
  });

  return (
    <Animated.View
      style={[styles.hand, { transform: [{ rotate }] }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Hand size={size} color={color} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // La main pivote depuis le poignet, en bas, comme un vrai coucou.
  hand: {
    transformOrigin: "50% 85%",
  },
});
