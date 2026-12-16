import express from "express";
import authorization from "../../middleware/auth";
import { pushTokenLimit } from "../../middleware/rateLimit";
import pushTokenActions from "./pushTokenActions";

const pushTokenRoutes = express.Router();

pushTokenRoutes.post(
  "/api/push-tokens",
  pushTokenLimit,
  authorization,
  pushTokenActions.add,
);
pushTokenRoutes.delete(
  "/api/push-tokens",
  pushTokenLimit,
  pushTokenActions.remove,
);

export default pushTokenRoutes;
