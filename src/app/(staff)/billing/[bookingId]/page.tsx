import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

export default async function DraftBillPage({ params }: { params: Promise<{ bookingId: string }> }) {
  await requireAdmin();
  const { bookingId } = await params;
  if (!/^[a-zA-Z0-9_-]{1,160}$/.test(bookingId)) notFound();
  redirect("/billing?bill=" + encodeURIComponent(bookingId));
}
