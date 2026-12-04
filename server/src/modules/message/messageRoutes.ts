import express from "express";
import authorization from "../../middleware/auth";
import { messageLimit } from "../../middleware/rateLimit";
import {
  uploadMessageFiles,
  verifyFileSignatures,
} from "../../middleware/upload";
import { validateIds } from "../../middleware/validateIds";
import messageActions from "./messageActions";

const messageRoutes = express.Router();

validateIds(messageRoutes, "messageId");

messageRoutes.get(
  "/api/messages/:eventUuid",
  authorization,
  messageActions.browseMessagesByEventId,
);
messageRoutes.post(
  "/api/messages/:eventUuid",
  authorization,
  messageLimit,
  uploadMessageFiles.fields([
    { name: "image", maxCount: 1 },
    { name: "audio", maxCount: 1 },
  ]),
  verifyFileSignatures,
  messageActions.addMessage,
);
messageRoutes.post(
  "/api/messages/notification/:eventUuid",
  authorization,
  messageActions.notificationMessage,
);
messageRoutes.get(
  "/api/messages/unread/:eventUuid",
  authorization,
  messageActions.getUnreadMessages,
);
messageRoutes.put(
  "/api/messages/:eventUuid/:messageId",
  authorization,
  messageActions.editMessage,
);
messageRoutes.delete(
  "/api/messages/:eventUuid/:messageId",
  authorization,
  messageActions.deleteMessage,
);
messageRoutes.post(
  "/api/messages/:eventUuid/:messageId/reactions",
  authorization,
  messageActions.toggleReaction,
);

export default messageRoutes;
