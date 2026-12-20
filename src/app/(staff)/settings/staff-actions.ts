"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { accounts } from "@/lib/accounts";

async function setStaffRole(formData: FormData, role: unknown) {
  const admin = await requireAdmin();
  const userId = formData.get("userId");
  if (typeof userId !== "string" || !userId || userId.length > 160 ||
      (role !== "ADMIN" && role !== "GUEST")) return;

  await accounts().query(
    `WITH changed AS (
       UPDATE public.users SET role = $2
       WHERE id = $1 AND id <> $3 AND role IS DISTINCT FROM $2
       RETURNING id
     )
     DELETE FROM public.pms_auth_session
     WHERE "userId" IN (SELECT id FROM changed)`,
    [userId, role, admin.id],
  );
  revalidatePath("/settings");
}

export async function updateStaffRoleAction(formData: FormData) {
  await setStaffRole(formData, formData.get("role"));
}

export async function toggleStaffBanAction(formData: FormData) {
  const banned = formData.get("banned");
  if (banned !== "true" && banned !== "false") return;
  await setStaffRole(formData, banned === "true" ? "GUEST" : "ADMIN");
}
