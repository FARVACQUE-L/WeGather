import type { Result, Rows } from "../../../database/client";
import databaseClient from "../../../database/client";

class PushTokenRepository {
  // Un téléphone n'appartient qu'au dernier compte connecté dessus.
  async save(userId: number, token: string) {
    await databaseClient.query<Result>(
      `INSERT INTO push_token (push_token_value, push_token_id_user)
      VALUES (?, ?)
      ON DUPLICATE KEY UPDATE push_token_id_user = VALUES(push_token_id_user)`,
      [token, userId],
    );
  }

  async remove(tokens: string[]) {
    if (tokens.length === 0) return;

    await databaseClient.query<Result>(
      "DELETE FROM push_token WHERE push_token_value IN (?)",
      [tokens],
    );
  }

  async readEventContext(eventId: number, authorId: number) {
    const [rows] = await databaseClient.query<Rows>(
      `SELECT
        event_name,
        event_uuid,
        (SELECT user_username FROM user WHERE user_id = ?) AS author_name
      FROM event
      WHERE event_id = ?`,
      [authorId, eventId],
    );

    return rows[0] as
      | { event_name: string; event_uuid: string; author_name: string | null }
      | undefined;
  }

  // Jetons des membres de l'événement qui n'ont pas coupé ses notifications,
  // sans l'auteur de l'action ni les comptes suspendus.
  async readEventTokens(eventId: number, excludedUserId: number) {
    const [rows] = await databaseClient.query<Rows>(
      `SELECT push_token_value
      FROM push_token
      JOIN event_user_joining ON euj_id_user = push_token_id_user
      JOIN user ON user_id = push_token_id_user
      WHERE euj_id_event = ?
        AND euj_muted = 0
        AND user_is_ban = 0
        AND push_token_id_user <> ?`,
      [eventId, excludedUserId],
    );

    return rows.map((row) => row.push_token_value as string);
  }

  // Jetons de comptes précis, même s'ils ne sont plus membres (banni,
  // événement supprimé).
  async readUserTokens(userIds: number[]) {
    if (userIds.length === 0) return [];

    const [rows] = await databaseClient.query<Rows>(
      `SELECT push_token_value
      FROM push_token
      JOIN user ON user_id = push_token_id_user
      WHERE push_token_id_user IN (?)
        AND user_is_ban = 0`,
      [userIds],
    );

    return rows.map((row) => row.push_token_value as string);
  }
}

export default new PushTokenRepository();
