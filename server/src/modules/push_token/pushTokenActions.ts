import type { RequestHandler } from "express";
import { PUSH_TOKEN_PATTERN } from "../../helper/pushNotifications";
import pushTokenRepository from "./pushTokenRepository";

const readToken = (body: unknown) => {
  const token = (body as { token?: unknown } | undefined)?.token;
  return typeof token === "string" &&
    token.length <= 255 &&
    PUSH_TOKEN_PATTERN.test(token)
    ? token
    : undefined;
};

// L'app mobile enregistre le jeton Expo du téléphone après la connexion.
const add: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }

    const token = readToken(req.body);
    if (!token) {
      res.status(400).json({ message: "Jeton de notification invalide." });
      return;
    }

    await pushTokenRepository.save(req.user.id, token);
    res.sendStatus(204);
  } catch (err) {
    next(err);
  }
};

// Appelé à la déconnexion, y compris quand la session a déjà expiré :
// connaître le jeton suffit, il n'est connu que du téléphone et d'Expo.
const remove: RequestHandler = async (req, res, next) => {
  try {
    const token = readToken(req.body);
    if (!token) {
      res.status(400).json({ message: "Jeton de notification invalide." });
      return;
    }

    await pushTokenRepository.remove([token]);
    res.sendStatus(204);
  } catch (err) {
    next(err);
  }
};

export default { add, remove };
