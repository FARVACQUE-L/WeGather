// Notifications push de l'app mobile : enregistrement des jetons Expo,
// notifications coupées par événement et envoi vers le service d'Expo.
// Les accès à la base de données et à Expo sont simulés.
process.env.TOKEN_SECRET = "secret-de-test";

import argon2 from "argon2";
import cookieParser from "cookie-parser";
import express from "express";
import supertest from "supertest";

import { encodeJWT, passwordFingerprint } from "../src/helper/jwtHelper";
import {
  excerpt,
  notifyEventMembers,
  sendPush,
} from "../src/helper/pushNotifications";
import eventRepository from "../src/modules/event/eventRepository";
import eventUserJoiningRepository from "../src/modules/event_user_joining/eventUserJoiningRepository";
import eventUserJoiningRoutes from "../src/modules/event_user_joining/eventUserJoiningRoutes";
import pushTokenRepository from "../src/modules/push_token/pushTokenRepository";
import pushTokenRoutes from "../src/modules/push_token/pushTokenRoutes";
import userRepository from "../src/modules/user/userRepository";

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use(pushTokenRoutes);
app.use(eventUserJoiningRoutes);

const TOKEN = "ExponentPushToken[abcDEF123_-xyz]";
let jwt: string;

beforeAll(async () => {
  const passwordHash = await argon2.hash("MotDePasse-Test-1!");
  jwt = encodeJWT({
    id: 1,
    username: "alice",
    email: "alice@example.test",
    pwd: passwordFingerprint(passwordHash),
  });

  jest.spyOn(userRepository, "findById").mockResolvedValue({
    user_id: 1,
    user_password: passwordHash,
    user_is_ban: 0,
  } as never);
});

afterEach(() => {
  jest.clearAllMocks();
});

afterAll(() => {
  jest.restoreAllMocks();
});

describe("jetons de notification", () => {
  let save: jest.SpyInstance;
  let remove: jest.SpyInstance;

  beforeEach(() => {
    save = jest.spyOn(pushTokenRepository, "save").mockResolvedValue(undefined);
    remove = jest
      .spyOn(pushTokenRepository, "remove")
      .mockResolvedValue(undefined);
  });

  it("enregistre le jeton du téléphone pour le compte connecté", async () => {
    const response = await supertest(app)
      .post("/api/push-tokens")
      .set("Authorization", `Bearer ${jwt}`)
      .send({ token: TOKEN });

    expect(response.status).toBe(204);
    expect(save).toHaveBeenCalledWith(1, TOKEN);
  });

  it("refuse l'enregistrement sans session", async () => {
    const response = await supertest(app)
      .post("/api/push-tokens")
      .send({ token: TOKEN });

    expect(response.status).toBe(401);
    expect(save).not.toHaveBeenCalled();
  });

  it("refuse un jeton qui n'est pas un jeton Expo", async () => {
    for (const token of ["", "abc", 42, "ExponentPushToken[a b]"]) {
      const response = await supertest(app)
        .post("/api/push-tokens")
        .set("Authorization", `Bearer ${jwt}`)
        .send({ token });
      expect(response.status).toBe(400);
    }
    expect(save).not.toHaveBeenCalled();
  });

  it("supprime le jeton à la déconnexion, même sans session", async () => {
    const response = await supertest(app)
      .delete("/api/push-tokens")
      .send({ token: TOKEN });

    expect(response.status).toBe(204);
    expect(remove).toHaveBeenCalledWith([TOKEN]);
  });
});

describe("notifications coupées par événement", () => {
  let setMuted: jest.SpyInstance;

  beforeEach(() => {
    jest.spyOn(eventRepository, "readIdByUuid").mockResolvedValue(42);
    jest
      .spyOn(eventUserJoiningRepository, "readBy")
      .mockResolvedValue([{ euj_id_event: 42, euj_id_user: 1 }]);
    jest.spyOn(eventUserJoiningRepository, "readMuted").mockResolvedValue(true);
    setMuted = jest
      .spyOn(eventUserJoiningRepository, "setMuted")
      .mockResolvedValue(undefined);
  });

  it("indique si le membre a coupé les notifications", async () => {
    const response = await supertest(app)
      .get("/api/events/event-uuid/notifications")
      .set("Authorization", `Bearer ${jwt}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ muted: true });
  });

  it("coupe les notifications de l'événement", async () => {
    const response = await supertest(app)
      .put("/api/events/event-uuid/notifications")
      .set("Authorization", `Bearer ${jwt}`)
      .send({ muted: true });

    expect(response.status).toBe(200);
    expect(setMuted).toHaveBeenCalledWith(42, 1, true);
  });

  it("refuse une valeur qui n'est pas un booléen", async () => {
    const response = await supertest(app)
      .put("/api/events/event-uuid/notifications")
      .set("Authorization", `Bearer ${jwt}`)
      .send({ muted: "oui" });

    expect(response.status).toBe(400);
    expect(setMuted).not.toHaveBeenCalled();
  });

  it("refuse un non-membre", async () => {
    jest.spyOn(eventUserJoiningRepository, "readBy").mockResolvedValue([]);

    const response = await supertest(app)
      .put("/api/events/event-uuid/notifications")
      .set("Authorization", `Bearer ${jwt}`)
      .send({ muted: true });

    expect(response.status).toBe(403);
    expect(setMuted).not.toHaveBeenCalled();
  });
});

describe("envoi via Expo", () => {
  let fetchMock: jest.SpyInstance;
  let remove: jest.SpyInstance;

  const tickets = (count: number, deadIndexes: number[] = []) => ({
    ok: true,
    json: async () => ({
      data: Array.from({ length: count }, (_, index) =>
        deadIndexes.includes(index)
          ? { status: "error", details: { error: "DeviceNotRegistered" } }
          : { status: "ok" },
      ),
    }),
  });

  beforeEach(() => {
    remove = jest
      .spyOn(pushTokenRepository, "remove")
      .mockResolvedValue(undefined);
    fetchMock = jest.spyOn(global, "fetch");
  });

  const notification = {
    title: "Anniversaire",
    body: "alice : Coucou",
    eventUuid: "event-uuid",
    screen: "chat" as const,
  };

  it("envoie par paquets de 100 sans doublons", async () => {
    fetchMock.mockImplementation(async (_url, init) => {
      const messages = JSON.parse(String((init as RequestInit).body));
      return tickets(messages.length) as never;
    });
    const tokens = Array.from(
      { length: 150 },
      (_, index) => `ExponentPushToken[t${index}]`,
    );

    await sendPush([...tokens, tokens[0]], notification);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    const second = JSON.parse(String(fetchMock.mock.calls[1][1].body));
    expect(first).toHaveLength(100);
    expect(second).toHaveLength(50);
    expect(first[0]).toMatchObject({
      to: tokens[0],
      title: "Anniversaire",
      body: "alice : Coucou",
      data: { eventUuid: "event-uuid", screen: "chat" },
    });
  });

  it("supprime les jetons des appareils désinscrits", async () => {
    fetchMock.mockResolvedValue(tickets(3, [1]) as never);

    await sendPush(
      ["ExponentPushToken[a]", "ExponentPushToken[b]", "ExponentPushToken[c]"],
      notification,
    );

    expect(remove).toHaveBeenCalledWith(["ExponentPushToken[b]"]);
  });

  it("n'appelle pas Expo sans destinataire", async () => {
    await sendPush([], notification);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("notification d'un événement", () => {
  it("titre = nom de l'événement, texte avec le pseudo de l'auteur, sans l'auteur", async () => {
    jest.spyOn(pushTokenRepository, "readEventContext").mockResolvedValue({
      event_name: "Anniversaire",
      event_uuid: "event-uuid",
      author_name: "alice",
    });
    const readEventTokens = jest
      .spyOn(pushTokenRepository, "readEventTokens")
      .mockResolvedValue(["ExponentPushToken[bob]"]);
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{ status: "ok" }] }),
    } as never);
    jest.spyOn(pushTokenRepository, "remove").mockResolvedValue(undefined);

    notifyEventMembers(42, 1, "budget", (author) => `${author} a payé`);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(readEventTokens).toHaveBeenCalledWith(42, 1);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual([
      expect.objectContaining({
        to: "ExponentPushToken[bob]",
        title: "Anniversaire",
        body: "alice a payé",
        data: { eventUuid: "event-uuid", screen: "budget" },
      }),
    ]);
  });

  it("raccourcit les textes trop longs", () => {
    expect(excerpt("court")).toBe("court");
    expect(excerpt("a".repeat(200))).toHaveLength(120);
    expect(excerpt("a".repeat(200)).endsWith("…")).toBe(true);
  });
});
