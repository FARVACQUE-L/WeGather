import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

// Module natif de l'app (android/…/SystemBarsModule.kt). Absent d'Expo Go
// et des builds qui ne le contiennent pas encore : les appels sont ignorés.
const SystemBars = requireOptionalNativeModule<{
  setNavigationBarButtonsDark: (dark: boolean) => Promise<void>;
  configure: (settleDelayMs: number, nudgeMs: number) => Promise<void>;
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

// Android 11 seulement : durées de la resynchronisation des boutons (voir
// settle dans SystemBarsModule.kt).
export const configureNavigationBar = (options: {
  settleDelayMs: number;
  nudgeMs: number;
}) => {
  SystemBars?.configure?.(options.settleDelayMs, options.nudgeMs).catch(
    () => {},
  );
};

// Diagnostic : état réel des barres système de la fenêtre de l'app.
export const getSystemBarsDebugState = async () =>
  (await SystemBars?.getDebugState()) ?? null;
