import type { Result, Rows } from "../../../database/client";
import databaseClient from "../../../database/client";
import type EventUserJoin from "../../types/eventUserJoining";

type UserJoinEvent = {
  euj_id_event: number;
  euj_id_user: number;
};

class eventUserJoiningRepository {
  async readAll(euj_id_event: number) {
    const [rows] = await databaseClient.query<Rows>(
      `SELECT 
        euj_id_user, 
        euj_id_event, 
        user_username, 
        user_profile_picture 
      FROM event_user_joining 
      JOIN user 
        ON event_user_joining.euj_id_user= user.user_id 
      WHERE euj_id_event = ?`,
      [euj_id_event],
    );

    return rows as EventUserJoin[];
  }

  async readBy(id_event: number, id_user: number) {
    const [rows] = await databaseClient.query<Rows>(
      `SELECT 
        euj_id_user, 
        euj_id_event 
      FROM event_user_joining
      WHERE euj_id_event = ? 
      AND euj_id_user = ?`,
      [id_event, id_user],
    );

    return rows as UserJoinEvent[];
  }

  async readBanned(eub_id_event: number) {
    const [rows] = await databaseClient.query<Rows>(
      `SELECT
        eub_id_user AS euj_id_user,
        eub_id_event AS euj_id_event,
        user_username,
        user_profile_picture
      FROM event_user_ban
      JOIN user
        ON event_user_ban.eub_id_user = user.user_id
      WHERE eub_id_event = ?`,
      [eub_id_event],
    );

    return rows as EventUserJoin[];
  }

  async ban(id_event: number, id_user: number) {
    await databaseClient.query<Result>(
      "INSERT IGNORE INTO event_user_ban (eub_id_event, eub_id_user) VALUES (?, ?)",
      [id_event, id_user],
    );

    await databaseClient.query<Result>(
      "DELETE FROM event_user_joining WHERE euj_id_event = ? AND euj_id_user = ?",
      [id_event, id_user],
    );
  }

  async unban(id_event: number, id_user: number) {
    const [result] = await databaseClient.query<Result>(
      "DELETE FROM event_user_ban WHERE eub_id_event = ? AND eub_id_user = ?",
      [id_event, id_user],
    );

    return result.affectedRows;
  }

  async readMuted(id_event: number, id_user: number) {
    const [rows] = await databaseClient.query<Rows>(
      "SELECT euj_muted FROM event_user_joining WHERE euj_id_event = ? AND euj_id_user = ?",
      [id_event, id_user],
    );

    return Boolean(rows[0]?.euj_muted);
  }

  async setMuted(id_event: number, id_user: number, muted: boolean) {
    await databaseClient.query<Result>(
      "UPDATE event_user_joining SET euj_muted = ? WHERE euj_id_event = ? AND euj_id_user = ?",
      [muted ? 1 : 0, id_event, id_user],
    );
  }

  async leave(id_event: number, id_user: number) {
    const [result] = await databaseClient.query<Result>(
      "DELETE FROM event_user_joining WHERE euj_id_event = ? AND euj_id_user = ?",
      [id_event, id_user],
    );

    return result.affectedRows;
  }
}

export default new eventUserJoiningRepository();
