"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { setRoomHousekeepingStatus, type HousekeepingStatus } from "@/lib/housekeeping";
import { physicalRoomNumbers } from "@/lib/room-settings";

const allowed = new Set<HousekeepingStatus>(["CLEAN", "DIRTY", "INSPECTED"]);

export async function updateHousekeepingStatus(_previous: { error?: string; message?: string }, formData: FormData): Promise<{ error?: string; message?: string }> {
  await requireAdmin();
  const roomId = String(formData.get("roomId") ?? "").trim();
  const roomNumber = String(formData.get("roomNumber") ?? "").trim();
  const status = String(formData.get("status") ?? "").trim() as HousekeepingStatus;

  if (!physicalRoomNumbers(roomId).includes(roomNumber) || !allowed.has(status)) {
    return { error: "Choose a valid room and housekeeping status." };
  }

  try {
    await setRoomHousekeepingStatus(roomId, roomNumber, status);
  } catch {
    return { error: "Could not update housekeeping status." };
  }
  revalidatePath("/housekeeping");
  return { message: `Room ${roomNumber} marked ${status.toLowerCase()}.` };
}
