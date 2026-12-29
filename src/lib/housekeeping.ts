import type { PoolClient } from "pg";
import { accounts } from "./accounts";
import { physicalRoomNumbers } from "./room-settings";

export type HousekeepingStatus = "CLEAN" | "DIRTY" | "INSPECTED";

export const autoCleanDueSql = "(status = 'DIRTY' AND COALESCE(auto_clean_at <= statement_timestamp(), false))";

export type HousekeepingRoom = {
  room_id: string;
  room_title: string;
  room_number: string;
  status: HousekeepingStatus;
  occupied: boolean;
  updated_at: string | null;
  auto_clean_pending: boolean;
};

export async function listHousekeepingRooms(): Promise<HousekeepingRoom[]> {
  const db = accounts();
  const [roomsRes, statusRes, occupiedRes] = await Promise.all([
    db.query<{ id: string; title: string }>(
      `SELECT id, title FROM public.rooms ORDER BY title ASC`,
    ),
    db.query<Pick<HousekeepingRoom, "room_id" | "room_number" | "status" | "updated_at" | "auto_clean_pending">>(
      `SELECT room_id, room_number,
              CASE WHEN ${autoCleanDueSql} THEN 'CLEAN' ELSE status END AS status,
              CASE WHEN ${autoCleanDueSql} THEN auto_clean_at::text ELSE updated_at::text END AS updated_at,
              (status = 'DIRTY' AND COALESCE(auto_clean_at > statement_timestamp(), false)) AS auto_clean_pending
       FROM public.pms_housekeeping_status`,
    ),
    db.query<{ room_id: string; room_number: string }>(
      `SELECT b.room_id, rn.room_number
       FROM public.bookings b
       CROSS JOIN LATERAL jsonb_array_elements_text(b.assigned_room_numbers) AS rn(room_number)
       WHERE b.status = 'CONFIRMED'
         AND b.assigned_room_numbers IS NOT NULL
         AND b.check_in::date <= (NOW() AT TIME ZONE 'Asia/Kolkata')::date
         AND (b.check_out::date > (NOW() AT TIME ZONE 'Asia/Kolkata')::date
           OR EXISTS (SELECT 1 FROM public.pms_walk_in_details a WHERE a.booking_id = b.id AND a.arrived_at IS NOT NULL))`,
    ),
  ]);

  const statusMap = new Map(statusRes.rows.map((row) => [`${row.room_id}:${row.room_number}`, row]));

  const occupiedSet = new Set<string>();
  for (const row of occupiedRes.rows) {
    occupiedSet.add(`${row.room_id}:${row.room_number}`);
  }

  const list: HousekeepingRoom[] = [];
  for (const room of roomsRes.rows) {
    for (const roomNumber of physicalRoomNumbers(room.id)) {
      const entry = statusMap.get(`${room.id}:${roomNumber}`);
      list.push({
        room_id: room.id,
        room_title: room.title,
        room_number: roomNumber,
        status: entry?.status ?? "CLEAN",
        occupied: occupiedSet.has(`${room.id}:${roomNumber}`),
        updated_at: entry?.updated_at ?? null,
        auto_clean_pending: entry?.auto_clean_pending ?? false,
      });
    }
  }
  return list;
}

export async function setRoomHousekeepingStatus(
  roomId: string,
  roomNumber: string,
  status: HousekeepingStatus,
  db: Pick<PoolClient, "query"> = accounts(),
  { afterCheckout = false }: { afterCheckout?: boolean } = {},
) {
  await db.query(
    `INSERT INTO public.pms_housekeeping_status (room_id, room_number, status, updated_at, auto_clean_at)
     VALUES ($1, $2, $3, statement_timestamp(),
       CASE WHEN $4::boolean AND $3 = 'DIRTY' THEN statement_timestamp() + interval '30 minutes' END)
     ON CONFLICT (room_id, room_number)
     DO UPDATE SET status = EXCLUDED.status, updated_at = EXCLUDED.updated_at,
       auto_clean_at = EXCLUDED.auto_clean_at`,
    [roomId, roomNumber, status, afterCheckout],
  );
}
