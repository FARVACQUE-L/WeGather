import * as SecureStore from "expo-secure-store";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { ApiError, api, setAuthToken, setUnauthorizedHandler } from "@/lib/api";
import { registerPushToken, unregisterPushToken } from "@/lib/notifications";
import { connectSocket, disconnectSocket } from "@/lib/socket";

const TOKEN_KEY = "auth_token";

export type User = {
  id: number;
  username: string;
  email: string;
  plan: string;
  picture: string | null;
};

type Profile = Pick<User, "username" | "picture">;

const loadProfile = async (userId: number): Promise<Profile> => {
  const [name, photo] = await Promise.all([
    api<{ username: string }>(`/api/username/${userId}`),
    api<{ user_profile_picture: string | null }>(`/api/users/${userId}/photo`),
  ]);
  return { username: name.username, picture: photo.user_profile_picture };
};

// authVerif lit le pseudo dans le token, qui garde l'ancien après un
// changement : le pseudo et la photo à jour sont lus en base. Si cette
// lecture échoue, la session s'ouvre quand même avec le pseudo du token.
const loadUser = async (): Promise<User> => {
  const me = await api<Omit<User, "picture">>("/api/auth/authVerif");
  const profile = await loadProfile(me.id).catch(() => ({ picture: null }));
  return { ...me, ...profile };
};

type AuthContextValue = {
  user: User | null;
  token: string | null;
  isRestoring: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<void>;
  // Applique un changement de profil déjà enregistré par le serveur.
  updateUser: (changes: Partial<Profile>) => void;
  // Relit le profil sur le serveur ; en cas d'échec, garde l'actuel.
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);

  const logout = useCallback(async () => {
    unregisterPushToken();
    setAuthToken(null);
    setToken(null);
    setUser(null);
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }, []);

  // Connexion temps réel ouverte uniquement pendant une session.
  useEffect(() => {
    if (!token) return;

    connectSocket(token);
    return () => disconnectSocket();
  }, [token]);

  // Le téléphone reçoit les notifications du compte connecté. Relancé à
  // chaque session : le serveur rattache le jeton au dernier compte.
  const sessionUserId = user?.id;
  useEffect(() => {
    if (sessionUserId === undefined) return;

    registerPushToken();
  }, [sessionUserId]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Au démarrage : reprend le token enregistré et vérifie qu'il est valide.
  useEffect(() => {
    const restore = async () => {
      try {
        const saved = await SecureStore.getItemAsync(TOKEN_KEY);
        if (!saved) return;

        setAuthToken(saved);
        const me = await loadUser();
        setToken(saved);
        setUser(me);
      } catch (error) {
        // Hors connexion, le token reste enregistré pour le prochain
        // lancement. Un refus du serveur (401, compte suspendu…) le supprime.
        if (error instanceof ApiError && error.status !== 0) {
          await logout();
        } else {
          setAuthToken(null);
        }
      } finally {
        setIsRestoring(false);
      }
    };

    restore();
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const result = await api<{ token: string }>("/api/login", {
      method: "POST",
      body: { email, password },
    });

    setAuthToken(result.token);
    const me = await loadUser();
    await SecureStore.setItemAsync(TOKEN_KEY, result.token);
    setToken(result.token);
    setUser(me);
  }, []);

  // Le changement invalide tous les tokens, y compris celui de l'app, et
  // coupe le temps réel : le serveur renvoie un nouveau token. setToken
  // relance la connexion temps réel avec lui.
  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const result = await api<{ token: string }>("/api/auth/change-password", {
        method: "PUT",
        body: { currentPassword, newPassword },
      });

      setAuthToken(result.token);
      setToken(result.token);
      // Le mot de passe est déjà changé : si l'enregistrement échoue, il
      // faudra seulement se reconnecter au prochain lancement.
      await SecureStore.setItemAsync(TOKEN_KEY, result.token).catch(() => {});
    },
    [],
  );

  const updateUser = useCallback((changes: Partial<Profile>) => {
    setUser((current) => (current ? { ...current, ...changes } : current));
  }, []);

  const userId = user?.id;
  const refreshUser = useCallback(async () => {
    if (userId === undefined) return;

    try {
      const profile = await loadProfile(userId);
      // Ignoré si la session a été fermée ou a changé entre-temps.
      setUser((current) =>
        current?.id === userId ? { ...current, ...profile } : current,
      );
    } catch {}
  }, [userId]);

  const value = useMemo(
    () => ({
      user,
      token,
      isRestoring,
      login,
      logout,
      changePassword,
      updateUser,
      refreshUser,
    }),
    [
      user,
      token,
      isRestoring,
      login,
      logout,
      changePassword,
      updateUser,
      refreshUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth doit être utilisé dans un AuthProvider");
  }
  return context;
};
