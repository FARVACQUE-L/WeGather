import { usePathname } from "expo-router";
import { useEffect } from "react";

import {
  configureNavigationBar,
  getSystemBarsDebugState,
  setNavigationBarButtonsDark,
} from "../../modules/system-bars";

// Boutons Android (retour, accueil…) : foncés sur le fond clair de l'app,
// clairs dans les visionneuses photo au fond noir. Le module natif
// (modules/system-bars) garde ensuite cette couleur, quoi que fassent
// React Native et les autres bibliothèques.

// Réglables ici sans refaire de build (voir modules/system-bars).
const NAVIGATION_BAR_OPTIONS = { refreshHoldMs: 100, lightBackground: false };

let openViewers = 0;

// À appeler une fois au démarrage : installe la garde, boutons foncés.
export const startNavigationBarGuard = () => {
  configureNavigationBar(NAVIGATION_BAR_OPTIONS);
  setNavigationBarButtonsDark(openViewers === 0);
};

// Diagnostic temporaire (mode développement) : affiche dans le terminal
// Metro l'état réel des barres système après chaque changement d'écran.
export const useSystemBarsDebug = () => {
  const pathname = usePathname();

  useEffect(() => {
    if (!__DEV__) return;
    const timer = setTimeout(async () => {
      const state = await getSystemBarsDebugState().catch(() => null);
      console.log("[barres système]", pathname, JSON.stringify(state));
    }, 500);
    return () => clearTimeout(timer);
  }, [pathname]);
};

// Boutons clairs tant que la visionneuse est ouverte.
export const useViewerNavigationBar = (isOpen: boolean) => {
  useEffect(() => {
    if (!isOpen) return;

    openViewers += 1;
    setNavigationBarButtonsDark(false);
    return () => {
      openViewers -= 1;
      setNavigationBarButtonsDark(openViewers === 0);
    };
  }, [isOpen]);
};
