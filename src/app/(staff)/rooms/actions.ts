"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { setPhysicalRoomStatus } from "@/lib/physical-rooms";

type Result = { message?: string; error?: string };

export async function updatePhysicalRoom(_initial: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const category = form.get("category");
  const number = form.get("number");
  const status = form.get("status");
  if (typeof category !== "string" || typeof number !== "string" ||
      (status !== "active" && status !== "inactive" && status !== "maintenance")) {
    return { error: "Choose a valid room status." };
  }

  try {
    const error = await setPhysicalRoomStatus(category, number, status);
    if (error) return { error };
  } catch {
    return { error: "Room status could not be saved. Please try again." };
  }

  revalidatePath("/rooms");
  revalidatePath("/rates");
  return { message: "Status saved." };
}
