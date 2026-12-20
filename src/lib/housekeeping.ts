import type { PoolClient } from "pg";
import { accounts } from "./accounts";
import { physicalRoomNumbers } from "./room-settings";

export type HousekeepingStatus = "CLEAN" | "DIRTY" | "INSPECTED";

export type HousekeepingRoom = {
  room_id: string;
  room_title: string;
  room_number: string;
  status: HousekeepingStatus;
  occupied: boolean;
  updated_at: string | null;
};

export async function listHousekeepingRooms(): Promise<HousekeepingRoom[]> {
  const db = accounts();
  const [roomsRes, statusRes, occupiedRes] = await Promise.all([
    db.query<{ id: string; title: string }>(
      `SELECT id, title FROM public.rooms ORDER BY title ASC`,
    ),
    db.query<{ room_id: string; room_number: string; status: HousekeepingStatus; updated_at: string }>(
      `SELECT room_id, room_number, status, updated_at::text AS updated_at FROM public.pms_housekeeping_status`,
    ),
    db.query<{ room_id: string; room_number: string }>(
      `SELECT b.room_id, rn.room_number
       FROM public.bookings b
       CROSS JOIN LATERAL jsonb_array_elements_text(b.assigned_room_numbers) AS rn(room_number)
       WHERE b.status = 'CONFIRMED'
         AND b.assigned_room_numbers IS NOT NULL
         AND b.check_in::date <= (NOW() AT TIME ZONE 'Asia/Kolkata')::date
         AND b.check_out::date > (NOW() AT TIME ZONE 'Asia/Kolkata')::date`,
    ),
  ]);

  const statusMap = new Map<string, { status: HousekeepingStatus; updated_at: string }>();
  for (const row of statusRes.rows) {
    statusMap.set(`${row.room_id}:${row.room_number}`, {
      status: row.status,
      updated_at: row.updated_at,
    });
  }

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
) {
  await db.query(
    `INSERT INTO public.pms_housekeeping_status (room_id, room_number, status, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (room_id, room_number)
     DO UPDATE SET status = EXCLUDED.status, updated_at = NOW()`,
    [roomId, roomNumber, status],
  );
}
