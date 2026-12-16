import fs from "node:fs/promises";
import path from "node:path";
import type { RequestHandler } from "express";
import { isEventMember, readMemberEventId } from "../../helper/eventMembership";
import { fetchLinkPreview, findFirstUrl } from "../../helper/linkPreview";
import { excerpt, notifyEventMembers } from "../../helper/pushNotifications";
import { removeUpload } from "../../helper/removeUpload";
import { isId, LIMITS } from "../../helper/validation";
import { UPLOADS_DIRECTORY } from "../../middleware/upload";
import { emitToUser, getIo } from "../../socket";
import eventRepository from "../event/eventRepository";
import eventUserJoiningRepository from "../event_user_joining/eventUserJoiningRepository";
import messageRepository, { REACTION_EMOJIS } from "./messageRepository";

const FILE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
  "audio/mp4": ".m4a",
};

// Durée maximale d'un vocal : 5 minutes, avec une marge pour l'arrondi
// de la mesure faite par le téléphone.
const MAX_AUDIO_DURATION_MS = 5 * 60 * 1000 + 5000;

const MESSAGE_TOO_LONG = `Le message ne doit pas dépasser ${LIMITS.messageText} caractères.`;

// L'extension donne au fichier le bon type quand /uploads le sert.
const addFileExtension = async (file: Express.Multer.File) => {
  const filename = `${file.filename}${FILE_EXTENSIONS[file.mimetype] ?? ""}`;
  const newPath = path.join(UPLOADS_DIRECTORY, filename);

  await fs.rename(file.path, newPath);
  file.path = newPath;

  return `/uploads/${filename}`;
};

// Récupère l'aperçu après coup pour ne pas retarder l'envoi : le message
// apparaît tout de suite, puis l'aperçu arrive via « message-updated ».
const refreshLinkPreview = async (
  eventUuid: string,
  messageId: number,
  messageText: string,
  currentUrl: string | null,
) => {
  const url = findFirstUrl(messageText);
  if (url === currentUrl) return;

  const preview = url ? await fetchLinkPreview(url) : null;
  if (!preview && !currentUrl) return;

  const updated = await messageRepository.saveLinkPreview(
    messageId,
    messageText,
    preview,
  );
  if (updated) {
    getIo().to(`event-${eventUuid}`).emit("message-updated", updated);
  }
};

const addMessage: RequestHandler = async (req, res, next) => {
  let filesKept = false;
  const files = req.files as
    | Record<string, Express.Multer.File[] | undefined>
    | undefined;
  const imageFile = files?.image?.[0];
  const audioFile = files?.audio?.[0];

  try {
    if (!req.user) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }

    const userId = req.user.id;
    const eventId = await eventRepository.readIdByUuid(req.params.eventUuid);
    const { replyTo } = req.body;
    const messageText = String(req.body.messagesUser ?? "").trim();

    if (!eventId) {
      res.sendStatus(404);
      return;
    }

    const membership = await eventUserJoiningRepository.readBy(eventId, userId);
    if (membership.length === 0) {
      res
        .status(403)
        .json({ message: "Vous ne participez pas à cet événement." });
      return;
    }

    if (!messageText && !imageFile && !audioFile) {
      res.status(400).json({ message: "Le message est vide." });
      return;
    }

    const audioDuration = Number(req.body.audioDuration);
    if (audioFile) {
      if (messageText || imageFile) {
        res.status(400).json({
          message: "Un message vocal ne peut pas contenir de texte ni d'image.",
        });
        return;
      }
      if (
        !Number.isInteger(audioDuration) ||
        audioDuration <= 0 ||
        audioDuration > MAX_AUDIO_DURATION_MS
      ) {
        res.status(400).json({
          message: "Un message vocal doit durer 5 minutes au maximum.",
        });
        return;
      }
    }

    if (messageText.length > LIMITS.messageText) {
      res.status(400).json({ message: MESSAGE_TOO_LONG });
      return;
    }

    let replyToId: number | null = null;
    if (replyTo !== undefined && replyTo !== null && replyTo !== "") {
      const repliedMessage = isId(replyTo)
        ? await messageRepository.readOwner(Number(replyTo))
        : undefined;

      if (!repliedMessage || repliedMessage.message_id_event !== eventId) {
        res.status(400).json({ message: "Message cité introuvable." });
        return;
      }

      replyToId = repliedMessage.message_id;
    }

    const image = imageFile ? await addFileExtension(imageFile) : null;
    const audio = audioFile
      ? { path: await addFileExtension(audioFile), duration: audioDuration }
      : null;

    const result = await messageRepository.sendMessage(
      eventId,
      userId,
      messageText,
      replyToId,
      image,
      audio,
    );
    filesKept = true;

    const io = getIo();
    io.to(`event-${req.params.eventUuid}`).emit("new-message", result);
    res.status(201).json(result);

    notifyEventMembers(eventId, userId, "chat", (author) => {
      if (audio) return `${author} : 🎤 Message vocal`;
      if (image && !messageText) return `${author} : 📷 Photo`;
      return `${author} : ${excerpt(messageText)}`;
    });

    refreshLinkPreview(
      req.params.eventUuid,
      result.message_id,
      messageText,
      null,
    ).catch((error) => console.error("Aperçu de lien :", error));
  } catch (error) {
    console.error("messageActions.addMessage erreur", error);
    next(error);
  } finally {
    if (!filesKept) {
      for (const file of [imageFile, audioFile]) {
        if (file) await fs.unlink(file.path).catch(() => {});
      }
    }
  }
};
const browseMessagesByEventId: RequestHandler = async (req, res, next) => {
  try {
    const eventId = await readMemberEventId(req, res, req.params.eventUuid);
    if (!eventId) return;

    const messages = await messageRepository.getMessagesByEventId(eventId);

    res.json(messages);
  } catch (error) {
    console.error("messageActions.browseMessagesByEventId erreur", error);
    next(error);
  }
};
const notificationMessage: RequestHandler = async (req, res, next) => {
  try {
    const eventId = await readMemberEventId(req, res, req.params.eventUuid);
    if (!eventId || !req.user) return;

    await messageRepository.notificationMessage(eventId, req.user.id);

    // Les messages lus sur un appareil le sont aussi sur les autres :
    // le site et l'application retirent leur pastille de non-lus.
    emitToUser(req.user.id, "messages-read", {
      eventUuid: req.params.eventUuid,
    });

    const message = await messageRepository.getMessagesByEventId(eventId);

    res.status(201).json(message);
  } catch (error) {
    console.error("messageActions.addMessage erreur", error);
    next(error);
  }
};
const getUnreadMessages: RequestHandler = async (req, res, next) => {
  try {
    const eventId = await readMemberEventId(req, res, req.params.eventUuid);
    if (!eventId || !req.user) return;

    const count = await messageRepository.getUnreadMessages(
      eventId,
      req.user.id,
    );

    res.status(200).json({ count });
  } catch (error) {
    next(error);
  }
};
const findEventMessage = async (
  eventUuid: string,
  messageId: number,
  res: Parameters<RequestHandler>[1],
) => {
  const event = await eventRepository.readByUuid(eventUuid);
  const message = await messageRepository.readOwner(messageId);

  if (!event || !message || message.message_id_event !== event.event_id) {
    res.sendStatus(404);
    return null;
  }

  return { event, message };
};

const editMessage: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }

    const messageText = String(req.body.messagesUser ?? "").trim();

    const found = await findEventMessage(
      req.params.eventUuid,
      Number(req.params.messageId),
      res,
    );
    if (!found) return;

    if (
      found.message.message_id_user !== req.user.id ||
      !(await isEventMember(found.event.event_id, req.user.id))
    ) {
      res
        .status(403)
        .json({ message: "Vous ne pouvez modifier que vos messages." });
      return;
    }

    if (found.message.message_audio) {
      res
        .status(400)
        .json({ message: "Un message vocal ne peut pas être modifié." });
      return;
    }

    if (!messageText && !found.message.message_image) {
      res.status(400).json({ message: "Le message est vide." });
      return;
    }

    if (messageText.length > LIMITS.messageText) {
      res.status(400).json({ message: MESSAGE_TOO_LONG });
      return;
    }

    const updated = await messageRepository.update(
      found.message.message_id,
      messageText,
    );

    getIo()
      .to(`event-${req.params.eventUuid}`)
      .emit("message-updated", updated);
    res.json(updated);

    refreshLinkPreview(
      req.params.eventUuid,
      found.message.message_id,
      messageText,
      updated.message_link_url,
    ).catch((error) => console.error("Aperçu de lien :", error));
  } catch (error) {
    next(error);
  }
};

const deleteMessage: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }

    const found = await findEventMessage(
      req.params.eventUuid,
      Number(req.params.messageId),
      res,
    );
    if (!found) return;

    const isAuthor =
      found.message.message_id_user === req.user.id &&
      (await isEventMember(found.event.event_id, req.user.id));
    const isHost = found.event.event_id_host === req.user.id;

    if (!isAuthor && !isHost) {
      res
        .status(403)
        .json({ message: "Vous ne pouvez pas supprimer ce message." });
      return;
    }

    await messageRepository.delete(found.message.message_id);
    await removeUpload(found.message.message_image);
    await removeUpload(found.message.message_audio);

    getIo()
      .to(`event-${req.params.eventUuid}`)
      .emit("message-deleted", { message_id: found.message.message_id });
    res.sendStatus(204);
  } catch (error) {
    next(error);
  }
};

const toggleReaction: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }

    const emoji = String(req.body.emoji ?? "");
    if (!REACTION_EMOJIS.includes(emoji)) {
      res.status(400).json({ message: "Réaction non autorisée." });
      return;
    }

    const found = await findEventMessage(
      req.params.eventUuid,
      Number(req.params.messageId),
      res,
    );
    if (!found) return;

    const membership = await eventUserJoiningRepository.readBy(
      found.event.event_id,
      req.user.id,
    );
    if (membership.length === 0) {
      res
        .status(403)
        .json({ message: "Vous ne participez pas à cet événement." });
      return;
    }

    const reactions = await messageRepository.toggleReaction(
      found.message.message_id,
      req.user.id,
      emoji,
    );

    const payload = { message_id: found.message.message_id, reactions };
    getIo()
      .to(`event-${req.params.eventUuid}`)
      .emit("message-reactions", payload);
    res.json(payload);
  } catch (error) {
    next(error);
  }
};

export default {
  toggleReaction,
  addMessage,
  browseMessagesByEventId,
  notificationMessage,
  getUnreadMessages,
  editMessage,
  deleteMessage,
};
