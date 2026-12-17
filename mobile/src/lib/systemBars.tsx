import { usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState } from "react-native";

import { setNavigationBarButtonsDark } from "../../modules/system-bars";

// Boutons Android (retour, accueil…) : foncés sur le fond clair de l'app,
// clairs dans les visionneuses photo au fond noir. Le style est réappliqué
// à chaque occasion où Android ou React Native ont pu le changer (voir
// modules/system-bars, nécessaire jusqu'à Android 11).

// Laisse React Native appliquer le style de la barre d'état avant de
// renvoyer celui des boutons.
const AFTER_STATUS_BAR_MS = 50;

// Délai de l'animation de fermeture d'une visionneuse (Modal « fade »).
const CLOSE_ANIMATION_MS = 350;

let openViewers = 0;

const applyNavigationBarStyle = () => {
  setNavigationBarButtonsDark(openViewers === 0);
};

// À placer à la racine : réapplique le style à chaque changement d'écran
// et à chaque retour dans l'app.
export const useNavigationBarStyle = () => {
  const pathname = usePathname();

  // biome-ignore lint/correctness/useExhaustiveDependencies: le changement d'écran est le déclencheur voulu.
  useEffect(() => {
    applyNavigationBarStyle();
  }, [pathname]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") applyNavigationBarStyle();
    });
    return () => subscription.remove();
  }, []);
};

// Boutons clairs tant que la visionneuse est ouverte.
export const useViewerNavigationBar = (isOpen: boolean) => {
  useEffect(() => {
    if (!isOpen) return;

    openViewers += 1;
    applyNavigationBarStyle();
    return () => {
      openViewers -= 1;
      applyNavigationBarStyle();
      // Une fois la fenêtre de la visionneuse fermée, Android reprend
      // l'apparence de l'écran : le style est renvoyé pour être sûr.
      setTimeout(applyNavigationBarStyle, CLOSE_ANIMATION_MS);
    };
  }, [isOpen]);
};

// Barre d'état (heure, batterie…) : à utiliser à la place du StatusBar
// d'expo-status-bar. Jusqu'à Android 11, React Native change la barre d'état
// en réécrivant tous les réglages des barres système, ce qui efface le style
// des boutons : il est renvoyé juste après.
export function SystemStatusBar({ style }: { style: "light" | "dark" }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: chaque changement de style est un déclencheur voulu.
  useEffect(() => {
    const timer = setTimeout(applyNavigationBarStyle, AFTER_STATUS_BAR_MS);
    return () => {
      clearTimeout(timer);
      setTimeout(applyNavigationBarStyle, AFTER_STATUS_BAR_MS);
    };
  }, [style]);

  return <StatusBar style={style} />;
}
