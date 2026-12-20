import { randomUUID } from "node:crypto";
import { accounts } from "./accounts";
import { physicalRoomNumbers } from "./room-settings";

export type RoomStatus = "active" | "inactive" | "maintenance";

export type PhysicalRoom = {
  number: string;
  categoryId: string;
  category: string;
  status: RoomStatus;
  effectiveStatus: RoomStatus;
  scheduledUntil?: string;
};

function todayAtHotel() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export async function getPhysicalRooms(): Promise<PhysicalRoom[]> {
  const [categories, restrictions] = await Promise.all([
    accounts().query<{ id: string; title: string }>("SELECT id, title FROM rooms"),
    accounts().query<{ room_id: string; room_number: string; operational_status: RoomStatus | null; end_date: string }>(
      `SELECT room_id, room_number, operational_status, end_date
       FROM room_outages
       WHERE start_date <= $1 AND end_date > $1
       ORDER BY end_date DESC`,
      [todayAtHotel()],
    ),
  ]);

  return categories.rows.flatMap((category) => physicalRoomNumbers(category.id).map((number): PhysicalRoom => {
    const roomRestrictions = restrictions.rows.filter((item) => item.room_id === category.id && item.room_number === number);
    const status = roomRestrictions.find((item) => item.operational_status)?.operational_status ?? "active";
    const scheduledUntil = roomRestrictions.find((item) => item.operational_status === null)?.end_date;

    return {
      number,
      category: category.title,
      categoryId: category.id,
      status,
      effectiveStatus: status === "active" && scheduledUntil ? "maintenance" : status,
      scheduledUntil,
    };
  })).sort((a, b) => Number(a.number) - Number(b.number));
}

export async function setPhysicalRoomStatus(category: string, number: string, status: RoomStatus) {
  const inventory = physicalRoomNumbers(category);
  if (!inventory.includes(number)) return "Select a valid room.";

  const client = await accounts().connect();
  try {
    await client.query("BEGIN");
    const room = await client.query("SELECT id FROM rooms WHERE id = $1 FOR UPDATE", [category]);
    if (!room.rowCount) {
      await client.query("ROLLBACK");
      return "This room category is unavailable.";
    }

    if (status === "active") {
      await client.query(
        "DELETE FROM room_outages WHERE room_id = $1 AND room_number = $2 AND operational_status IS NOT NULL",
        [category, number],
      );
      await client.query("COMMIT");
      return null;
    }

    const today = todayAtHotel();
    const { rows: [conflict] } = await client.query<{ assigned: boolean; capacity_conflict: boolean }>(
      `WITH reservations AS (
         SELECT check_in AS starts, check_out AS ends, rooms_count FROM bookings
         WHERE room_id = $1 AND status = 'CONFIRMED' AND (check_out > $3 OR (check_in = check_out AND check_out = $3))
         UNION ALL
         SELECT check_in, check_out, rooms_count FROM booking_holds
         WHERE room_id = $1 AND expires_at > NOW() AND check_out > $3
       ), other_outages AS (
         SELECT start_date, end_date, room_number FROM room_outages
         WHERE room_id = $1 AND room_number <> $2 AND room_number = ANY($4::text[]) AND end_date > $3
       ), dates AS (
         SELECT $3::text AS day UNION SELECT GREATEST(starts, $3) FROM reservations
         UNION SELECT GREATEST(start_date, $3) FROM other_outages
       )
       SELECT EXISTS (
         SELECT 1 FROM bookings WHERE status = 'CONFIRMED' AND (check_out > $3 OR (check_in = check_out AND check_out = $3)) AND assigned_room_numbers ? $2::text
       ) AS assigned,
       EXISTS (
         SELECT 1 FROM dates d
         WHERE (SELECT COALESCE(SUM(rooms_count), 0) FROM reservations WHERE starts <= d.day AND (ends > d.day OR (starts = ends AND ends = d.day)))
           > $5::int - (SELECT COUNT(DISTINCT room_number) FROM other_outages WHERE start_date <= d.day AND end_date > d.day)
       ) AS capacity_conflict`,
      [category, number, today, inventory, inventory.length - 1],
    );

    if (conflict.assigned || conflict.capacity_conflict) {
      await client.query("ROLLBACK");
      return "This change conflicts with a current or upcoming booking or hold.";
    }

    await client.query(
      `INSERT INTO room_outages (id, room_id, room_number, start_date, end_date, operational_status)
       VALUES ($1, $2, $3, $4, '9999-12-31', $5)
       ON CONFLICT (room_id, room_number) WHERE operational_status IS NOT NULL
       DO UPDATE SET operational_status = EXCLUDED.operational_status`,
      [randomUUID(), category, number, today, status],
    );
    await client.query("COMMIT");
    return null;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
