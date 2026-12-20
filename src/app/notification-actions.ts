"use server";

import { z } from "zod";
import { accounts } from "@/lib/accounts";
import { getAdmin } from "@/lib/auth";

const notificationId = z.string().regex(/^[1-9]\d{0,17}$/);
const selection = z.union([
  z.object({ id: notificationId }),
  z.object({ throughId: notificationId }),
]);

export async function markNotificationsRead(input: { id: string } | { throughId: string }) {
  const admin = await getAdmin();
  if (!admin) return { error: "Your session expired. Sign in again to update notifications." };

  const result = selection.safeParse(input);
  if (!result.success) return { error: "Refresh notifications and try again." };

  try {
    await accounts().query(
      `INSERT INTO public.pms_notification_reads (notification_id, staff_id)
       SELECT id, $3 FROM public.pms_notifications
       WHERE id = $1::bigint OR id <= $2::bigint
       ON CONFLICT DO NOTHING`,
      ["id" in result.data ? result.data.id : null, "throughId" in result.data ? result.data.throughId : null, admin.id],
    );
    return { ok: true };
  } catch (error) {
    console.error("Could not save notification read status.", { code: (error as { code?: string } | null)?.code });
    return { error: "Could not mark notifications read. Please try again." };
  }
}
