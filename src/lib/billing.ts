import type { PoolClient } from "pg";
import { createHash, randomUUID } from "node:crypto";
import { lockUpiReference } from "./payment-reference";
import { accounts } from "./accounts";

export type BillingSettings = {
  legal_name: string;
  billing_address: string;
  gstin: string;
  invoice_prefix: string;
  room_gst_threshold_paise: string;
  room_gst_at_or_below_bps: number;
  room_gst_bps: number;
  extra_gst_bps: number | null;
};

export type BillRecipient = Pick<BillingSettings, "billing_address" | "gstin"> & { company_name: string };

type ExtraCharge = { id: string; description: string; amount_paise: string; sac_code: string | null; gst_bps: number | null };
type DraftBooking = {
  id: string;
  booking_number: string;
  guest_name: string;
  guest_phone?: string | null;
  guest_address?: string | null;
  manual_walk_in?: boolean;
  invoice_note?: string | null;
  room_title: string;
  assigned_room_numbers?: string[] | null;
  rooms_count: number | null;
  nights: number;
  check_in: string;
  check_out: string;
  status: string | null;
  nightly_rate: number;
  total_amount: number;
  taxes?: number;
  source?: string;
  grand_total: number;
  payment_method: string | null;
  payment_status: string | null;
  collected: string | null;
  arrived_at?: string | null;
  checked_out_at?: string | null;
  check_in_time?: string | null;
  check_out_time?: string | null;
};

type Tax = { cgst: number; sgst: number; total: number };
type FinalInvoice = { number: string; issuedAt: string };
export type PaymentMode = "CASH" | "UPI" | "CARD";
type BillPayment = {
  id: string;
  amount: number;
  mode: PaymentMode | null;
  reference: string | null;
  recordedAt: string | null;
  opening: boolean;
  refundOf: string | null;
};

const settingsColumns = `legal_name, billing_address, gstin, invoice_prefix, room_gst_threshold_paise::text,
                         room_gst_at_or_below_bps, room_gst_bps, extra_gst_bps`;

export const gstinPattern = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;

export function validGstin(value: string) {
  if (!gstinPattern.test(value)) return false;
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const sum = [...value.slice(0, -1)].reduce((total, digit, index) => {
    const product = alphabet.indexOf(digit) * (index % 2 + 1);
    return total + Math.floor(product / 36) + product % 36;
  }, 0);
  return alphabet[(36 - sum % 36) % 36] === value[14];
}

export async function getBillingSettings() {
  const { rows: [settings] } = await accounts().query<BillingSettings>(
    `SELECT ${settingsColumns} FROM public.pms_billing_settings WHERE id = true`,
  );
  return settings ?? null;
}

export async function saveBillingSettings(settings: BillingSettings) {
  await accounts().query(
    `INSERT INTO public.pms_billing_settings (
       id, legal_name, billing_address, gstin, invoice_prefix, room_gst_threshold_paise,
       room_gst_at_or_below_bps, room_gst_bps, extra_gst_bps
     ) VALUES (true, $1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (id) DO UPDATE SET
       legal_name = EXCLUDED.legal_name, billing_address = EXCLUDED.billing_address,
       gstin = EXCLUDED.gstin, invoice_prefix = EXCLUDED.invoice_prefix,
       room_gst_threshold_paise = EXCLUDED.room_gst_threshold_paise,
       room_gst_at_or_below_bps = EXCLUDED.room_gst_at_or_below_bps,
       room_gst_bps = EXCLUDED.room_gst_bps, extra_gst_bps = EXCLUDED.extra_gst_bps, updated_at = NOW()`,
    [settings.legal_name, settings.billing_address, settings.gstin, settings.invoice_prefix,
      settings.room_gst_threshold_paise, settings.room_gst_at_or_below_bps, settings.room_gst_bps, settings.extra_gst_bps],
  );
}

export async function listBillBookings() {
  const { rows } = await accounts().query<Pick<DraftBooking, "id" | "booking_number" | "guest_name" | "check_out" | "status" | "payment_status"> & {
    invoice_number: string | null;
  }>(
    `SELECT b.id, b.booking_number, b.guest_name, b.check_out, b.status, b.payment_status, i.invoice_number
     FROM public.bookings b LEFT JOIN public.pms_final_invoices i ON i.booking_id = b.id
     ORDER BY b.created_at DESC, b.id DESC LIMIT 50`,
  );
  return rows;
}

function splitTax(amount: number, rate: number | null): Tax | null {
  if (rate === null) return null;
  const total = Math.round(amount * rate / 10000);
  const cgst = Math.floor(total / 2);
  return { cgst, sgst: total - cgst, total };
}

function previousPayment(booking: DraftBooking) {
  return booking.collected !== null
    ? Math.round(Number(booking.collected) * 100)
    : booking.payment_status === "PAID" ? Math.round(booking.grand_total * 100) : 0;
}

function calculateBill(booking: DraftBooking, settings: BillingSettings | null, recipient: BillRecipient | null,
  charges: ExtraCharge[], received: number) {
  const roomAmount = Math.round(booking.total_amount * 100);
  const bookedTax = booking.source === "WALK_IN" ? Math.round((booking.taxes ?? booking.grand_total - booking.total_amount) * 100) : null;
  const roomRate = bookedTax !== null ? (roomAmount ? Math.round(bookedTax * 10000 / roomAmount) : 0) : settings ? (booking.nightly_rate * 100 > Number(settings.room_gst_threshold_paise)
    ? settings.room_gst_bps : settings.room_gst_at_or_below_bps) : null;
  const roomTax = bookedTax === null ? splitTax(roomAmount, roomRate) : { cgst: Math.floor(bookedTax / 2), sgst: Math.ceil(bookedTax / 2), total: bookedTax };
  const amounts = charges.map((charge) => {
    const amount = Number(charge.amount_paise);
    const rate = charge.gst_bps ?? settings?.extra_gst_bps ?? null;
    return { id: charge.id, description: charge.description, sac: charge.sac_code, amount, rate, tax: splitTax(amount, rate) };
  });
  const subtotal = roomAmount + amounts.reduce((sum, line) => sum + line.amount, 0);
  const tax = roomTax && amounts.every((line) => line.tax) ? amounts.reduce<Tax>((sum, line) => ({
    cgst: sum.cgst + (line.tax?.cgst ?? 0), sgst: sum.sgst + (line.tax?.sgst ?? 0), total: sum.total + (line.tax?.total ?? 0),
  }), roomTax) : null;
  const total = tax === null ? null : subtotal + tax.total;
  return {
    booking, settings, recipient, charges: amounts, roomAmount, roomRate, roomTax, subtotal, tax, total, received,
    balance: total === null ? null : total - received,
  };
}

type BillSnapshot = ReturnType<typeof calculateBill>;

function invoiceBlocker(bill: BillSnapshot) {
  const settings = bill.settings;
  if (settings && !validGstin(settings.gstin)) return "Verify the hotel GSTIN against the GST registration certificate.";
  if (!settings?.legal_name || !settings.billing_address || !/^[A-Z0-9/-]{1,8}$/.test(settings.invoice_prefix)) {
    return "Complete the registered hotel details and invoice prefix in Billing Settings.";
  }
  if (!settings.gstin.startsWith("10")) return "Enter the Bihar GSTIN for this property before finalizing.";
  if (bill.recipient?.gstin && !validGstin(bill.recipient.gstin)) return "Check the Guest GSTIN before finalizing.";
  if (!bill.tax) return "Set the approved GST rate for extra charges before finalizing.";
  if (bill.charges.some((charge) => !charge.sac)) return "Add a SAC or HSN code for each extra charge before finalizing.";
  return null;
}

export async function getDraftBill(bookingId: string, db: Pick<PoolClient, "query"> = accounts()) {
  const { rows: [record] } = await db.query<{
    booking: DraftBooking;
    settings: BillingSettings | null;
    recipient: BillRecipient | null;
    charges: ExtraCharge[];
    payments: BillPayment[];
    invoice: FinalInvoice | null;
    snapshot: BillSnapshot | null;
  }>(
    `SELECT to_jsonb(bill_booking) AS booking,
            (SELECT to_jsonb(s) FROM (SELECT ${settingsColumns} FROM public.pms_billing_settings WHERE id = true) s) AS settings,
            (SELECT to_jsonb(r) FROM public.pms_bill_recipients r WHERE r.booking_id = bill_booking.id) AS recipient,
            COALESCE((
              SELECT jsonb_agg(jsonb_build_object('id', c.id, 'description', c.description,
                               'amount_paise', c.amount_paise::text, 'sac_code', c.sac_code, 'gst_bps', c.gst_bps)
                               ORDER BY c.created_at, c.id)
              FROM public.pms_bill_extra_charges c WHERE c.booking_id = bill_booking.id
            ), '[]') AS charges,
            COALESCE((
              SELECT jsonb_agg(jsonb_build_object('id', p.id, 'amount', CASE WHEN p.refund_of IS NULL THEN p.amount_paise ELSE -p.amount_paise END, 'mode', p.mode,
                               'reference', p.reference, 'opening', p.opening_balance, 'refundOf', p.refund_of,
                               'recordedAt', CASE WHEN NOT p.opening_balance THEN p.recorded_at END)
                               ORDER BY p.opening_balance DESC, p.recorded_at, p.id)
              FROM public.pms_booking_payments p WHERE p.booking_id = bill_booking.id
            ), '[]') AS payments,
            CASE WHEN i.booking_id IS NOT NULL THEN jsonb_build_object('number', i.invoice_number, 'issuedAt', i.issued_at) END AS invoice,
            i.snapshot
     FROM (
       SELECT b.id, b.booking_number, b.guest_name, b.guest_phone, d.guest_address, d.manual_walk_in, b.invoice_note, b.room_title, b.assigned_room_numbers, b.rooms_count, b.nights, b.check_in, b.check_out,
              b.status, b.room_price AS nightly_rate, b.total_amount, b.grand_total, b.taxes, b.source,
              b.payment_method, b.payment_status, d.payment_amount::text AS collected, d.arrived_at,
              LEFT(d.check_in_time::text, 5) AS check_in_time, LEFT(d.check_out_time::text, 5) AS check_out_time
       FROM public.bookings b LEFT JOIN public.pms_walk_in_details d ON d.booking_id = b.id
       WHERE b.id = $1
     ) bill_booking
     LEFT JOIN public.pms_final_invoices i ON i.booking_id = bill_booking.id`,
    [bookingId],
  );
  if (!record) return null;
  const payments = record.payments;
  const openingAmount = payments.length ? 0 : previousPayment(record.booking);
  const received = openingAmount + payments.reduce((sum, payment) => sum + payment.amount, 0);
  const bill = record.snapshot ?? calculateBill(record.booking, record.settings, record.recipient, record.charges, received);
  const active = record.booking.status === "CONFIRMED" || record.booking.status === "COMPLETED";
  const editable = !record.invoice && active;
  const revision = createHash("sha256").update(JSON.stringify(bill)).digest("hex");
  const bookedTotal = Math.round(record.booking.grand_total * 100);
  const upiBooking = record.booking.payment_method === "UPI";
  const settlementTarget = !upiBooking && (record.invoice || record.booking.source === "WALK_IN") ? bill.total ?? bookedTotal : bookedTotal;
  const manualActiveStay = !record.invoice && record.booking.status === "CONFIRMED" && record.booking.manual_walk_in;
  const collectionLimit = manualActiveStay ? Math.max(150_000_000, settlementTarget)
    : !upiBooking && (record.invoice || record.booking.source === "WALK_IN") ? settlementTarget : Math.max(bookedTotal, bill.total ?? 0);
  return {
    ...bill, received, balance: bill.total === null ? null : bill.total - received,
    assignedRoomNumbers: bill.booking.assigned_room_numbers === undefined
      ? record.booking.assigned_room_numbers
      : bill.booking.assigned_room_numbers,
    snapshot: bill, revision, invoice: record.invoice, editable, finalizeError: editable ? invoiceBlocker(bill) : null,
    payments, openingAmount, settlementTarget,
    checkoutBalance: Math.max(0, Math.max(settlementTarget, bill.total ?? 0) - received),
    paymentMethod: record.booking.payment_method, paymentStatus: record.booking.payment_status,
    canCheckOut: record.booking.status === "CONFIRMED" && Boolean(record.booking.arrived_at),
    paymentLimit: active ? Math.max(0, collectionLimit - received) : 0,
    verifyUpi: upiBooking && received < bookedTotal,
  };
}

async function withBookingLock<T>(bookingId: string, write: (client: PoolClient, status: string | null) => Promise<T>) {
  const client = await accounts().connect();
  try {
    await client.query("BEGIN");
    const { rows: [booking] } = await client.query<{ status: string | null }>(
      "SELECT status FROM public.bookings WHERE id = $1 FOR UPDATE", [bookingId],
    );
    const result = await write(client, booking?.status ?? null);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function editDraft(bookingId: string, write: (client: PoolClient) => Promise<boolean>) {
  return withBookingLock(bookingId, async (client, status) => {
    if (status !== "CONFIRMED" && status !== "COMPLETED") return false;
    const { rowCount } = await client.query("SELECT 1 FROM public.pms_final_invoices WHERE booking_id = $1", [bookingId]);
    return rowCount ? false : write(client);
  });
}

async function synchronizePaymentStatus(client: PoolClient, bookingId: string, recordedBy: string) {
  const bill = await getDraftBill(bookingId, client);
  if (!bill) return;
  const finalOrManual = Boolean(bill.invoice || bill.booking.manual_walk_in);
  const target = finalOrManual ? Math.max(bill.settlementTarget, bill.total ?? 0) : bill.settlementTarget;
  const paid = (!finalOrManual || bill.total !== null) && bill.received >= target;
  const status = paid ? "PAID" : "PENDING";
  if (bill.paymentStatus === status) return;

  if (bill.openingAmount > 0) {
    await client.query(
      `INSERT INTO public.pms_booking_payments (id, booking_id, amount_paise, opening_balance, recorded_by)
       VALUES ($1, $2, $3, true, $4)`,
      [randomUUID(), bookingId, bill.openingAmount, recordedBy],
    );
  }
  await client.query("UPDATE public.bookings SET payment_status = $2 WHERE id = $1", [bookingId, status]);
}

export async function saveBillRecipient(bookingId: string, recipient: BillRecipient | null) {
  return editDraft(bookingId, async (client) => {
    if (!recipient) {
      await client.query("DELETE FROM public.pms_bill_recipients WHERE booking_id = $1", [bookingId]);
      return true;
    }
    const { rowCount } = await client.query(
      `INSERT INTO public.pms_bill_recipients (booking_id, company_name, billing_address, gstin)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (booking_id) DO UPDATE SET company_name = EXCLUDED.company_name,
         billing_address = EXCLUDED.billing_address, gstin = EXCLUDED.gstin`,
      [bookingId, recipient.company_name, recipient.billing_address, recipient.gstin],
    );
    return Boolean(rowCount);
  });
}

export async function addBillCharge(bookingId: string, chargeId: string, description: string, amountPaise: number, sac: string, rate: number | null, recordedBy: string) {
  return editDraft(bookingId, async (client) => {
    const { rowCount } = await client.query(
    `INSERT INTO public.pms_bill_extra_charges (id, booking_id, description, amount_paise, sac_code, gst_bps)
     VALUES ($2, $1, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET id = EXCLUDED.id
       WHERE pms_bill_extra_charges.booking_id = EXCLUDED.booking_id
         AND pms_bill_extra_charges.description = EXCLUDED.description
       AND pms_bill_extra_charges.amount_paise = EXCLUDED.amount_paise
       AND pms_bill_extra_charges.sac_code IS NOT DISTINCT FROM EXCLUDED.sac_code
       AND pms_bill_extra_charges.gst_bps IS NOT DISTINCT FROM EXCLUDED.gst_bps`,
    [bookingId, chargeId, description, amountPaise, sac, rate],
    );
    if (rowCount) await synchronizePaymentStatus(client, bookingId, recordedBy);
    return Boolean(rowCount);
  });
}

export async function removeBillCharge(bookingId: string, chargeId: string, recordedBy: string) {
  return editDraft(bookingId, async (client) => {
    const { rowCount } = await client.query(
      "DELETE FROM public.pms_bill_extra_charges WHERE booking_id = $1 AND id = $2", [bookingId, chargeId],
    );
    if (rowCount) await synchronizePaymentStatus(client, bookingId, recordedBy);
    return Boolean(rowCount);
  });
}

export async function recordBillPayment(bookingId: string, input: {
  id: string; amount: number; mode: PaymentMode; reference: string | null; recordedBy: string;
}) {
  return withBookingLock(bookingId, async (client, status) => {
    const { rows: [existing] } = await client.query<{
      booking_id: string; amount_paise: string; mode: PaymentMode; reference: string | null; refund_of: string | null;
    }>("SELECT booking_id, amount_paise, mode, reference, refund_of FROM public.pms_booking_payments WHERE id = $1", [input.id]);
    if (existing) {
      if (!existing.refund_of && existing.booking_id === bookingId && Number(existing.amount_paise) === input.amount &&
          existing.mode === input.mode && existing.reference === input.reference) return { saved: true };
      return { error: "This payment form has already been used. Reopen the bill." };
    }
    if (status !== "CONFIRMED" && status !== "COMPLETED") return { error: "This booking cannot receive payments." };
    const bill = await getDraftBill(bookingId, client);
    if (!bill || input.amount > bill.paymentLimit) return { error: "The amount exceeds the remaining amount that can be recorded." };
    if (bill.verifyUpi && (input.mode !== "UPI" || input.amount !== bill.settlementTarget - bill.received)) {
      return { error: "Confirm the UPI booking after verifying its full outstanding booking amount." };
    }
    if (input.mode === "UPI" && await lockUpiReference(client, input.reference!)) {
      return { error: "That UPI reference is already recorded." };
    }

    const { rowCount } = await client.query(
      `INSERT INTO public.pms_booking_payments (id, booking_id, amount_paise, mode, reference, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
      [input.id, bookingId, input.amount, input.mode, input.reference, input.recordedBy],
    );
    if (!rowCount) return { error: "That payment or UPI reference is already recorded." };

    if (bill.openingAmount > 0) {
      await client.query(
        `INSERT INTO public.pms_booking_payments (id, booking_id, amount_paise, opening_balance, recorded_by)
         VALUES ($1, $2, $3, true, $4)`,
        [randomUUID(), bookingId, bill.openingAmount, input.recordedBy],
      );
    }
    await synchronizePaymentStatus(client, bookingId, input.recordedBy);
    return { saved: true };
  });
}

export async function refundBillPayment(bookingId: string, paymentId: string, input: {
  mode: PaymentMode; reference: string | null; recordedBy: string;
}) {
  return withBookingLock(bookingId, async (client, status) => {
    if (!status) return { error: "Booking was not found." };
    let originalId = paymentId;
    if (paymentId === "opening") {
      const { rows: [opening] } = await client.query<{ id: string }>(
        "SELECT id FROM public.pms_booking_payments WHERE booking_id = $1 AND opening_balance", [bookingId],
      );
      if (opening) originalId = opening.id;
      else {
        const bill = await getDraftBill(bookingId, client);
        if (!bill?.openingAmount) return { error: "No previous payment is available to refund." };
        originalId = randomUUID();
        await client.query(
          `INSERT INTO public.pms_booking_payments (id, booking_id, amount_paise, opening_balance, recorded_by)
           VALUES ($1, $2, $3, true, $4)`, [originalId, bookingId, bill.openingAmount, input.recordedBy],
        );
      }
    }
    const { rows: [original] } = await client.query<{ amount_paise: string }>(
      `SELECT amount_paise FROM public.pms_booking_payments
       WHERE id = $1 AND booking_id = $2 AND refund_of IS NULL`,
      [originalId, bookingId],
    );
    if (!original) return { error: "Payment not found or cannot be refunded." };
    const { rows: [existing] } = await client.query<{ mode: PaymentMode; reference: string | null }>(
      "SELECT mode, reference FROM public.pms_booking_payments WHERE refund_of = $1",
      [originalId],
    );
    if (existing) return existing.mode === input.mode && existing.reference === input.reference
      ? { saved: true } : { error: "This payment has already been refunded." };
    if (input.mode === "UPI" && await lockUpiReference(client, input.reference!)) {
      return { error: "That UPI reference is already recorded." };
    }
    await client.query(
      `INSERT INTO public.pms_booking_payments (id, booking_id, amount_paise, mode, reference, recorded_by, refund_of)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [randomUUID(), bookingId, original.amount_paise, input.mode, input.reference, input.recordedBy, originalId],
    );
    await synchronizePaymentStatus(client, bookingId, input.recordedBy);
    return { saved: true };
  });
}

export async function finalizeInvoice(bookingId: string, issuedBy: string, revision: string) {
  return withBookingLock(bookingId, async (client, status) => {
    const bill = await getDraftBill(bookingId, client);
    if (!bill) return { error: "Booking was not found." };
    if (bill.invoice) return { number: bill.invoice.number };
    if (status !== "COMPLETED") return { error: "The invoice is issued when the guest checks out." };
    if (bill.revision !== revision) return { error: "The bill changed. Reopen it and review the latest amounts before finalizing." };
    if (bill.checkoutBalance > 0) return { error: "Record the remaining payment before issuing the invoice." };
    return issueInvoiceForLockedBooking(client, bill, issuedBy);
  });
}

export async function issueInvoiceForLockedBooking(
  client: PoolClient,
  bill: NonNullable<Awaited<ReturnType<typeof getDraftBill>>>,
  issuedBy: string,
  { checkout, manualWalkIn = false, invoiceAt }: { checkout?: { date: string; at: string; time: string | null }; manualWalkIn?: boolean; invoiceAt?: string } = {},
) {
  if (bill.invoice) return { number: bill.invoice.number };
  if (!bill.editable) return { error: "This booking cannot be invoiced." };
  if (bill.finalizeError || !bill.settings) return { error: bill.finalizeError ?? "Billing Settings are incomplete." };

  const bookingId = bill.booking.id;
  const { rows: [clock] } = await client.query<{ financial_year: number; issued_at: Date }>(
    `WITH issue AS (SELECT COALESCE($1::timestamptz, clock_timestamp()) AS issued_at)
     SELECT issued_at,
            EXTRACT(YEAR FROM (issued_at AT TIME ZONE 'Asia/Kolkata') - INTERVAL '3 months')::int AS financial_year
     FROM issue`,
    [manualWalkIn ? invoiceAt ?? checkout?.at : null],
  );
  const { rows: [sequence] } = await client.query<{ last_number: number }>(
    `INSERT INTO public.pms_invoice_sequences (financial_year, prefix, last_number)
     VALUES ($1, $2, 1) ON CONFLICT (financial_year, prefix)
     DO UPDATE SET last_number = pms_invoice_sequences.last_number + 1
     RETURNING last_number`,
    [clock.financial_year, bill.settings.invoice_prefix],
  );
  const number = bill.settings.invoice_prefix + "-" + String(sequence.last_number).padStart(6, "0");
  const snapshot = checkout
    ? { ...bill.snapshot, booking: { ...bill.snapshot.booking, status: "COMPLETED", check_out: checkout.date, check_out_time: checkout.time, checked_out_at: checkout.at, ...(manualWalkIn ? { manual_walk_in: true } : {}) } }
    : bill.snapshot;
  await client.query(
    `INSERT INTO public.pms_final_invoices (booking_id, financial_year, invoice_number, issued_at, issued_by, snapshot)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [bookingId, clock.financial_year, number, clock.issued_at, issuedBy, JSON.stringify(snapshot)],
  );
  if (bill.paymentMethod !== "UPI" && bill.payments.length > 0 && bill.total !== null && bill.received >= bill.total) {
    await client.query(
      "UPDATE public.bookings SET payment_status = 'PAID' WHERE id = $1 AND payment_status IS DISTINCT FROM 'PAID'",
      [bookingId],
    );
  }
  return { number };
}
