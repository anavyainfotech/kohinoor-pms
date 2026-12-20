import { randomUUID } from "node:crypto";
import { accounts } from "./accounts";

// Matches the website's active room-inventory and room-pricing modules.
// The legacy room descriptions in PostgreSQL contain older room allocations.
const bookableRooms: Record<string, { numbers: readonly string[]; rate: number }> = {
  "room-super-deluxe-ac": { numbers: ["109", "112"], rate: 2499 },
  "room-deluxe-double-ac": { numbers: ["110", "111"], rate: 1799 },
  "room-standard-double-ac": { numbers: ["101", "113", "114", "204", "208"], rate: 1499 },
  "room-standard-single-ac": { numbers: ["103", "115", "207"], rate: 1199 },
  "room-double-bed-non-ac": { numbers: ["102", "104", "108", "205", "210"], rate: 999 },
  "room-single-bed-non-ac": { numbers: ["105", "106", "107", "203", "209"], rate: 599 },
};

type RoomRow = {
  id: string;
  title: string;
  price: number;
  total_rooms: number;
  override_price: number | null;
  override_total_rooms: number | null;
  is_listed: boolean;
};

export type RoomSetting = {
  id: string;
  title: string;
  price: number;
  bookingLimit: number;
  listed: boolean;
  roomNumbers: readonly string[];
};

export type DateBlock = {
  id: string;
  room_id: string;
  room_number: string | null;
  title: string;
  start_date: string;
  end_date: string;
  reason: string | null;
};

export async function getRoomSettings() {
  const [rooms, blocks] = await Promise.all([
    accounts().query<RoomRow>(
      `SELECT r.id, r.title, r.price, r.total_rooms,
              s.price AS override_price, s.total_rooms AS override_total_rooms,
              COALESCE(s.is_listed, TRUE) AS is_listed
       FROM rooms r LEFT JOIN admin_room_settings s ON s.room_id = r.id
       ORDER BY r.title, r.id`,
    ),
    accounts().query<DateBlock>(
      `SELECT d.id, d.room_id, NULL::text AS room_number, r.title, d.start_date, d.end_date, d.reason
       FROM blocked_dates d JOIN rooms r ON r.id = d.room_id
       UNION ALL
       SELECT d.id, d.room_id, d.room_number, r.title, d.start_date, d.end_date, d.reason
       FROM room_outages d JOIN rooms r ON r.id = d.room_id WHERE d.operational_status IS NULL
       ORDER BY start_date, title, room_number, id`,
    ),
  ]);

  return {
    rooms: rooms.rows.map((row): RoomSetting => {
      const config = bookableRooms[row.id];
      return {
        id: row.id,
        title: row.title,
        price: row.override_price ?? config?.rate ?? row.price,
        bookingLimit: config
          ? Math.min(row.override_total_rooms ?? config.numbers.length, config.numbers.length)
          : row.override_total_rooms ?? row.total_rooms,
        listed: row.is_listed,
        roomNumbers: config?.numbers ?? [],
      };
    }),
    blocks: blocks.rows,
  };
}

export function physicalRoomNumbers(id: string): readonly string[] {
  return bookableRooms[id]?.numbers ?? [];
}

export function roomLimit(id: string) {
  return bookableRooms[id]?.numbers?.length ?? 1000;
}

export async function saveRoomSettings(id: string, price: number, limit: number, listed: boolean) {
  const result = await accounts().query(
    `INSERT INTO admin_room_settings (room_id, price, total_rooms, is_listed, updated_at)
     SELECT id, $2, $3, $4, NOW() FROM rooms WHERE id = $1
     ON CONFLICT (room_id) DO UPDATE SET
       price = EXCLUDED.price, total_rooms = EXCLUDED.total_rooms,
       is_listed = EXCLUDED.is_listed, updated_at = NOW()`,
    [id, price, limit, listed],
  );
  return result.rowCount === 1;
}

export async function addRoomBlock(
  id: string,
  startDate: string,
  endDate: string,
  reason: string | null,
  roomNumber: string | null = null,
) {
  const physicalNumbers = bookableRooms[id]?.numbers;
  if (roomNumber && !physicalNumbers?.includes(roomNumber)) {
    return "Select a physical room in this category.";
  }

  const client = await accounts().connect();
  try {
    await client.query("BEGIN");
    const room = await client.query("SELECT id FROM rooms WHERE id = $1 FOR UPDATE", [id]);
    if (!room.rowCount) {
      await client.query("ROLLBACK");
      return "Room category was not found.";
    }

    const { rows: [conflict] } = await client.query<{
      assigned: boolean;
      reserved: number;
      blocked: boolean;
      out_of_service: string[];
    }>(
      `SELECT
         EXISTS (
           SELECT 1 FROM bookings
           WHERE room_id = $1 AND status = 'CONFIRMED'
             AND check_in < $3 AND (check_out > $2 OR (check_in = check_out AND check_out = $2))
             AND assigned_room_numbers ? $4::text
         ) AS assigned,
         (
           COALESCE((SELECT SUM(rooms_count) FROM bookings
             WHERE room_id = $1 AND status = 'CONFIRMED' AND check_in < $3
               AND (check_out > $2 OR (check_in = check_out AND check_out = $2))), 0) +
           COALESCE((SELECT SUM(rooms_count) FROM booking_holds
             WHERE room_id = $1 AND expires_at > NOW() AND check_in < $3 AND check_out > $2), 0)
         )::int AS reserved,
         EXISTS (
           SELECT 1 FROM blocked_dates
           WHERE room_id = $1 AND start_date < $3 AND end_date > $2
         ) AS blocked,
         ARRAY(
           SELECT DISTINCT room_number FROM room_outages
           WHERE room_id = $1 AND start_date < $3 AND end_date > $2
         ) AS out_of_service`,
      [id, startDate, endDate, roomNumber],
    );

    let error: string | null = null;
    if (conflict.blocked) {
      error = "These dates overlap an existing category block.";
    } else if (roomNumber) {
      const remaining = physicalNumbers?.filter((number) =>
        number !== roomNumber && !conflict.out_of_service.includes(number),
      ).length ?? 0;
      if (conflict.out_of_service.includes(roomNumber)) error = "This room already has an outage on these dates.";
      else if (conflict.assigned || conflict.reserved > remaining) {
        error = "This outage conflicts with an existing assignment, reservation or hold.";
      }
    } else if (conflict.reserved) {
      error = "These dates overlap a confirmed booking or an active hold.";
    }

    if (error) {
      await client.query("ROLLBACK");
      return error;
    }

    if (roomNumber) {
      await client.query(
        "INSERT INTO room_outages (id, room_id, room_number, start_date, end_date, reason) VALUES ($1, $2, $3, $4, $5, $6)",
        [randomUUID(), id, roomNumber, startDate, endDate, reason],
      );
    } else {
      await client.query(
        "INSERT INTO blocked_dates (id, room_id, start_date, end_date, reason) VALUES ($1, $2, $3, $4, $5)",
        [randomUUID(), id, startDate, endDate, reason],
      );
    }
    await client.query("COMMIT");
    return null;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function removeRoomBlock(id: string, physical = false) {
  const sql = physical ? "DELETE FROM room_outages WHERE id = $1 AND operational_status IS NULL" : "DELETE FROM blocked_dates WHERE id = $1";
  const result = await accounts().query(sql, [id]);
  return result.rowCount === 1;
}
