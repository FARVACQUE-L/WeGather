import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

// Module natif de l'app (android/…/SystemBarsModule.kt). Absent d'Expo Go
// et des builds qui ne le contiennent pas encore : les appels sont ignorés.
const SystemBars = requireOptionalNativeModule<{
  setNavigationBarButtonsDark: (dark: boolean) => Promise<void>;
  configure: (refreshHoldMs: number, lightBackground: boolean) => Promise<void>;
  getDebugState: () => Promise<Record<string, unknown> | null>;
}>("WeGatherSystemBars");

if (__DEV__ && Platform.OS === "android" && !SystemBars) {
  console.warn(
    "Module natif WeGatherSystemBars absent : refaire un build de développement.",
  );
}

export const setNavigationBarButtonsDark = (dark: boolean) => {
  SystemBars?.setNavigationBarButtonsDark(dark).catch(() => {});
};

// refreshHoldMs : jusqu'à Android 11, durée du passage par « clair » qui force
// Android à réafficher les boutons foncés (0 : désactivé).
// lightBackground : voile clair derrière les boutons, jusqu'à Android 14.
export const configureNavigationBar = (options: {
  refreshHoldMs: number;
  lightBackground: boolean;
}) => {
  SystemBars?.configure?.(options.refreshHoldMs, options.lightBackground).catch(
    () => {},
  );
};

// Diagnostic : état réel des barres système de la fenêtre de l'app.
export const getSystemBarsDebugState = async () =>
  (await SystemBars?.getDebugState()) ?? null;
