// Envoi d'un message vocal depuis l'app mobile : le fichier audio doit
// être contrôlé, enregistré en .m4a et accompagné d'une durée valide.
// Les accès à la base de données sont simulés : aucune base n'est requise.
process.env.TOKEN_SECRET = "secret-de-test";

import argon2 from "argon2";
import cookieParser from "cookie-parser";
import express from "express";
import supertest from "supertest";

import { encodeJWT, passwordFingerprint } from "../src/helper/jwtHelper";
import { removeUpload } from "../src/helper/removeUpload";
import authorization from "../src/middleware/auth";
import {
  uploadMessageFiles,
  verifyFileSignatures,
} from "../src/middleware/upload";
import eventRepository from "../src/modules/event/eventRepository";
import eventUserJoiningRepository from "../src/modules/event_user_joining/eventUserJoiningRepository";
import messageActions from "../src/modules/message/messageActions";
import messageRepository from "../src/modules/message/messageRepository";
import pushTokenRepository from "../src/modules/push_token/pushTokenRepository";
import userRepository from "../src/modules/user/userRepository";
import * as socket from "../src/socket";

// Début d'un vrai fichier .m4a : verifyFileSignatures contrôle « ftyp ».
const M4A = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from("ftypM4A \0\0\0\0isomM4A "),
]);

const app = express();
app.use(cookieParser());
app.post(
  "/api/messages/:eventUuid",
  authorization,
  uploadMessageFiles.fields([
    { name: "image", maxCount: 1 },
    { name: "audio", maxCount: 1 },
  ]),
  verifyFileSignatures,
  messageActions.addMessage,
);

let token: string;
// Fichiers enregistrés pendant les tests, supprimés à la fin.
const savedFiles: string[] = [];
let sendMessage: jest.SpyInstance;

beforeAll(async () => {
  const passwordHash = await argon2.hash("MotDePasse-Test-1!");
  token = encodeJWT({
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

beforeEach(() => {
  jest.spyOn(eventRepository, "readIdByUuid").mockResolvedValue(42 as never);
  jest
    .spyOn(eventUserJoiningRepository, "readBy")
    .mockResolvedValue([{}] as never);
  // Pas de notification push : aucun membre n'a de téléphone enregistré.
  jest
    .spyOn(pushTokenRepository, "readEventContext")
    .mockResolvedValue(undefined);
  jest.spyOn(socket, "getIo").mockReturnValue({
    to: () => ({ emit: jest.fn() }),
  } as never);
  sendMessage = jest
    .spyOn(messageRepository, "sendMessage")
    .mockImplementation(async (...args) => {
      const audio = args[5];
      if (audio) savedFiles.push(audio.path);
      return { message_id: 5, message_audio: audio?.path ?? null } as never;
    });
});

afterEach(() => {
  sendMessage.mockRestore();
});

afterAll(async () => {
  await Promise.all(savedFiles.map(removeUpload));
  jest.restoreAllMocks();
});

const sendAudio = (
  fields: Record<string, string>,
  file = M4A,
  contentType = "audio/mp4",
) => {
  let request = supertest(app)
    .post("/api/messages/event-uuid")
    .set("Authorization", `Bearer ${token}`);
  for (const [key, value] of Object.entries(fields)) {
    request = request.field(key, value);
  }
  return request.attach("audio", file, { filename: "vocal.m4a", contentType });
};

describe("messages vocaux", () => {
  it("enregistre le vocal en .m4a avec sa durée", async () => {
    const response = await sendAudio({ audioDuration: "4200" });

    expect(response.status).toBe(201);
    expect(response.body.message_audio).toMatch(/^\/uploads\/[a-f0-9]+\.m4a$/);
    expect(sendMessage.mock.calls[0][5]).toEqual({
      path: response.body.message_audio,
      duration: 4200,
    });
  });

  it("refuse un vocal sans durée valide", async () => {
    for (const audioDuration of ["", "0", "abc", "400000"]) {
      const response = await sendAudio({ audioDuration });
      expect(response.status).toBe(400);
    }
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("refuse un vocal accompagné de texte", async () => {
    const response = await sendAudio({
      audioDuration: "4200",
      messagesUser: "Coucou",
    });

    expect(response.status).toBe(400);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("refuse un fichier dont le contenu n'est pas de l'audio", async () => {
    const response = await sendAudio(
      { audioDuration: "4200" },
      Buffer.from("pas un fichier audio"),
    );

    expect(response.status).toBe(400);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("refuse un autre format audio", async () => {
    const response = await sendAudio(
      { audioDuration: "4200" },
      M4A,
      "audio/mpeg",
    );

    expect(response.status).toBe(400);
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
