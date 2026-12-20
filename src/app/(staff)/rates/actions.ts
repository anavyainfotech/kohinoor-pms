"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { roomLimit, saveRoomSettings } from "@/lib/room-settings";

type Result = { error?: string; message?: string };

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function updateRoom(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const id = field(form, "id");
  const rate = field(form, "price");
  const capacity = field(form, "limit");
  const price = Number(rate);
  const limit = Number(capacity);
  if (!id || id.length > 128 || !/^\d+$/.test(rate) || price > 10_000_000 ||
      !/^\d+$/.test(capacity) || limit > roomLimit(id)) {
    return { error: "Enter a valid nightly rate and booking limit within the category capacity." };
  }

  try {
    if (!(await saveRoomSettings(id, price, limit, form.get("listed") === "on"))) {
      return { error: "Room category was not found." };
    }
  } catch {
    return { error: "Room settings could not be saved. Please try again." };
  }

  revalidatePath("/rates");
  revalidatePath("/rooms");
  return { message: "Room settings saved." };
}
