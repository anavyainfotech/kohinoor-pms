import { Suspense, type ReactNode } from "react";
import { getDraftBill } from "@/lib/billing";
import { getGuestKyc } from "@/lib/kyc";
import { DraftBillModal } from "../billing/draft-bill-modal";
import { BookingDetailsOverlay } from "./booking-detail-content";
import { getBookingDetails } from "./data";

export function LoadingDialog({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<span data-pms-pending aria-hidden="true" />}>
      {children}
    </Suspense>
  );
}

export function loadBookingDialog(bookingId: string) {
  return Promise.all([
    getBookingDetails(bookingId).catch(() => null),
    getGuestKyc(bookingId).catch(() => null),
  ]);
}

export function loadBillDialog(bookingId: string) {
  return getDraftBill(bookingId).catch(() => null);
}

export async function BookingDialogContent({ data, billHref, closeHref, openCheckIn }: {
  data: ReturnType<typeof loadBookingDialog>;
  billHref: string;
  closeHref: string;
  openCheckIn?: boolean;
}) {
  const [booking, kyc] = await data;
  return <BookingDetailsOverlay booking={booking} kyc={kyc} billHref={billHref} closeHref={closeHref} openCheckIn={openCheckIn} />;
}

export async function BillDialogContent({ data, closeHref }: { data: ReturnType<typeof loadBillDialog>; closeHref: string }) {
  const bill = await data;
  return <DraftBillModal bill={bill} closeHref={closeHref} />;
}
