import { Suspense, type ReactNode } from "react";
import { LoadingIndicator } from "@/components/loading-indicator";
import { getDraftBill } from "@/lib/billing";
import { getGuestKyc } from "@/lib/kyc";
import { DraftBillModal } from "../billing/draft-bill-modal";
import { BookingDetailsOverlay } from "./booking-detail-content";
import { BookingOverlay } from "./booking-overlay";
import { getBookingDetails } from "./data";
import styles from "./booking-overlay.module.css";

export function LoadingDialog({ title, closeHref, children }: { title: string; closeHref: string; children: ReactNode }) {
  return (
    <Suspense fallback={
      <BookingOverlay title={title} closeHref={closeHref} className={styles.loadingModal}>
        <LoadingIndicator label={`Loading ${title.toLowerCase()}…`} />
      </BookingOverlay>
    }>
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
