import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

export default async function BillingSettingsPage() {
  await requireAdmin();
  redirect("/settings#billing-settings");
}
