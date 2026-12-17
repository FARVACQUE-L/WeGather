import { requireOptionalNativeModule } from "expo";

// Module natif de l'app (android/…/SystemBarsModule.kt). Absent d'Expo Go
// et des builds qui ne le contiennent pas encore : les appels sont ignorés.
const SystemBars = requireOptionalNativeModule<{
  setNavigationBarButtonsDark: (dark: boolean) => Promise<void>;
}>("WeGatherSystemBars");

export const setNavigationBarButtonsDark = (dark: boolean) => {
  SystemBars?.setNavigationBarButtonsDark(dark).catch(() => {});
};
