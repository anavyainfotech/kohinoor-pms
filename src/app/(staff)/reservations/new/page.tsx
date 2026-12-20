import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

export default async function NewBooking() {
  await requireAdmin();
  redirect("/reservations?new=1");
}
