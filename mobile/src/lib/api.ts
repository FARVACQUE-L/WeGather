import { API_URL } from "@/constants/config";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly data: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

// Réponse du serveur (middleware/auth.ts) quand le compte a été banni.
const SUSPENDED_MESSAGE = "Votre compte est suspendu";

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export const setAuthToken = (token: string | null) => {
  authToken = token;
};

// Appelé quand le serveur refuse le token (expiré, mot de passe changé,
// compte suspendu) :
// la session est alors fermée dans l'app.
export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  onUnauthorized = handler;
};

// En-têtes d'authentification, pour les téléchargements faits hors de api().
export const authHeaders = (): Record<string, string> => ({
  "X-Client": "mobile",
  ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
});

export const api = async <T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> => {
  // Un FormData (envoi de fichiers) part tel quel : fetch ajoute lui-même
  // l'en-tête multipart avec sa délimitation.
  const isFormData = init.body instanceof FormData;
  const sentToken = authToken;
  const headers: Record<string, string> = { "X-Client": "mobile" };
  if (sentToken) headers.Authorization = `Bearer ${sentToken}`;
  if (init.body !== undefined && !isFormData) {
    headers["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      headers,
      body:
        init.body === undefined
          ? undefined
          : isFormData
            ? (init.body as FormData)
            : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, "Impossible de joindre le serveur.");
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    // Un 403 signale le plus souvent un simple refus (ex. événement dont on
    // n'est pas membre) : seule la suspension du compte ferme la session.
    // Un refus sur un ancien token (remplacé depuis par un changement de mot
    // de passe) ne doit pas fermer la session actuelle.
    const isSessionDead =
      response.status === 401 ||
      (response.status === 403 && data.message === SUSPENDED_MESSAGE);
    if (isSessionDead && sentToken && sentToken === authToken) {
      onUnauthorized?.();
    }
    throw new ApiError(
      response.status,
      // Certaines routes (contrôle des fichiers envoyés) répondent "error".
      typeof data.message === "string"
        ? data.message
        : typeof data.error === "string"
          ? data.error
          : "Erreur serveur",
      data,
    );
  }

  return data as T;
};
