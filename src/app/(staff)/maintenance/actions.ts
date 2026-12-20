"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { addRoomBlock, removeRoomBlock } from "@/lib/room-settings";

type Result = { error?: string; message?: string };

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export async function createBlock(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const id = field(form, "roomId");
  const start = field(form, "start");
  const end = field(form, "end");
  const reason = field(form, "reason");
  const number = field(form, "roomNumber");
  if (!id || id.length > 128 || !isDate(start) || !isDate(end) || start >= end || reason.length > 200) {
    return { error: "Select a category and enter valid dates. The reopen date must be after the start date." };
  }

  try {
    const error = await addRoomBlock(id, start, end, reason || null, number || null);
    if (error) return { error };
  } catch {
    return { error: "Dates could not be blocked. Please try again." };
  }

  revalidatePath("/maintenance");
  revalidatePath("/rooms");
  return { message: number ? "Room outage saved." : "Category dates blocked." };
}

export async function deleteBlock(_previous: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const id = field(form, "id");
  if (!id || id.length > 128) return { error: "Invalid date block." };

  try {
    if (!(await removeRoomBlock(id, form.get("kind") === "outage"))) return { error: "This date block was already removed." };
  } catch {
    return { error: "The date block could not be removed. Please try again." };
  }

  revalidatePath("/maintenance");
  revalidatePath("/rooms");
  return { message: "Date block removed." };
}
