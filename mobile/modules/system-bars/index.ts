import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

// Module natif de l'app (android/…/SystemBarsModule.kt). Absent d'Expo Go
// et des builds qui ne le contiennent pas encore : les appels sont ignorés.
const SystemBars = requireOptionalNativeModule<{
  setNavigationBarButtonsDark: (dark: boolean) => Promise<void>;
}>("WeGatherSystemBars");

if (__DEV__ && Platform.OS === "android" && !SystemBars) {
  console.warn(
    "Module natif WeGatherSystemBars absent : refaire un build de développement.",
  );
}

export const setNavigationBarButtonsDark = (dark: boolean) => {
  SystemBars?.setNavigationBarButtonsDark(dark).catch(() => {});
};
