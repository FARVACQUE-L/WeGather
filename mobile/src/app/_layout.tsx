import {
  BeVietnamPro_400Regular,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold,
  BeVietnamPro_700Bold_Italic,
  useFonts,
} from "@expo-google-fonts/be-vietnam-pro";
import * as Notifications from "expo-notifications";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";

import { colors } from "@/constants/theme";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { openNotification } from "@/lib/notifications";
import { startNavigationBarGuard, useSystemBarsDebug } from "@/lib/systemBars";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    BeVietnamPro_400Regular,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
    BeVietnamPro_700Bold_Italic,
  });

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <RootNavigator />
    </AuthProvider>
  );
}

function RootNavigator() {
  const { user, isRestoring } = useAuth();
  const isLoggedIn = user !== null;

  useEffect(() => {
    startNavigationBarGuard();
  }, []);
  useSystemBarsDebug();

  useEffect(() => {
    if (!isRestoring) {
      SplashScreen.hide();
    }
  }, [isRestoring]);

  // Notification touchée, y compris celle qui a lancé l'app : l'écran
  // s'ouvre une fois la session prête (après connexion si besoin).
  const lastResponse = Notifications.useLastNotificationResponse();
  const handledResponseId = useRef<string | null>(null);
  useEffect(() => {
    if (
      isRestoring ||
      !isLoggedIn ||
      !lastResponse ||
      lastResponse.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER
    ) {
      return;
    }

    const id = lastResponse.notification.request.identifier;
    if (handledResponseId.current === id) return;
    handledResponseId.current = id;
    Notifications.clearLastNotificationResponse();
    openNotification(lastResponse);
  }, [isRestoring, isLoggedIn, lastResponse]);

  if (isRestoring) {
    return null;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Protected guard={user !== null}>
        <Stack.Screen name="index" />
        <Stack.Screen name="event/[uuid]" />
        <Stack.Screen name="event-form" />
        <Stack.Screen name="profil" />
        <Stack.Screen name="mot-de-passe" />
      </Stack.Protected>
      <Stack.Protected guard={user === null}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}
