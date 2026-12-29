"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { addBillCharge, finalizeInvoice, gstinPattern, recordBillPayment, refundBillPayment, removeBillCharge, saveBillingSettings, saveBillRecipient, validGstin } from "@/lib/billing";

import { updateWalkInCharges } from "@/lib/walk-in";
import { validDay } from "../reservations/data";

type Result = { error?: string; message?: string };
const bookingIdPattern = /^[a-zA-Z0-9_-]{1,160}$/;
const chargeIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function hundredths(value: string) {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}

export async function updateBillingSettings(_state: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  const legal_name = field(form, "legalName");
  const billing_address = field(form, "billingAddress");
  const gstin = field(form, "gstin").toUpperCase();
  const invoice_prefix = field(form, "invoicePrefix").toUpperCase();
  const threshold = hundredths(field(form, "roomThreshold"));
  const room_gst_at_or_below_bps = hundredths(field(form, "roomGstAtOrBelow"));
  const room_gst_bps = hundredths(field(form, "roomGst"));
  const extraRate = field(form, "extraGst");
  const extra_gst_bps = hundredths(extraRate);
  if (!legal_name || legal_name.length > 150 || !billing_address || billing_address.length > 500 ||
      !gstinPattern.test(gstin) || !/^[A-Z0-9/-]{1,8}$/.test(invoice_prefix)) {
    return { error: "Enter the legal name, billing address, a 15-character GSTIN and an invoice prefix of up to 8 characters." };
  }
  if (threshold === null || room_gst_at_or_below_bps === null || room_gst_bps === null ||
      room_gst_at_or_below_bps > 10000 || room_gst_bps > 10000 ||
      (extraRate && (extra_gst_bps === null || extra_gst_bps > 10000))) {
    return { error: "Enter a valid nightly threshold and GST percentages from 0 to 100." };
  }

  try {
    await saveBillingSettings({
      legal_name, billing_address, gstin, invoice_prefix, room_gst_threshold_paise: String(threshold),
      room_gst_at_or_below_bps, room_gst_bps, extra_gst_bps,
    });
  } catch (error) {
    console.error("Could not save billing settings", error);
    return { error: "Billing settings could not be saved. Try again." };
  }
  revalidatePath("/billing");
  revalidatePath("/settings");
  revalidatePath("/reservations");
  return { message: validGstin(gstin) ? "Billing settings saved." : "Draft settings saved. Check the GSTIN before issuing invoices." };
}

export async function updateBillRecipient(bookingId: string, _state: Result, form: FormData): Promise<Result> {
  await requireAdmin();
  if (!bookingIdPattern.test(bookingId)) return { error: "Invalid booking." };
  const company_name = field(form, "companyName");
  const billing_address = field(form, "billingAddress");
  const gstin = field(form, "gstin").toUpperCase();
  const hasRecipientDetails = Boolean(company_name || billing_address || gstin);
  if (company_name.length > 150 || billing_address.length > 500) {
    return { error: "Company name and billing address must fit within the field limits." };
  }
  if (gstin && !gstinPattern.test(gstin)) {
    return { error: "Enter a valid 15-character Guest GSTIN or leave it blank." };
  }
  try {
    const saved = await saveBillRecipient(bookingId, hasRecipientDetails ? { company_name, billing_address, gstin } : null);
    if (!saved) return { error: "This booking can no longer be edited." };
  } catch (error) {
    console.error("Could not save billing recipient", error);
    return { error: "Billing details could not be saved. Try again." };
  }
  revalidatePath("/billing");
  revalidatePath("/reservations");
  return { message: "Billing details updated." };
}

export async function updateActiveStayCharges(bookingId: string, revision: string, _state: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const expectedCheckout = validDay(field(form, "expectedCheckout"));
  const stay = Number(field(form, "stay"));
  const roomRate = Number(field(form, "roomRate"));
  const roomTotal = Number(field(form, "roomTotal"));
  const gstPaise = hundredths(field(form, "gst"));
  if (!bookingIdPattern.test(bookingId) || !/^[a-f0-9]{64}$/.test(revision) || !expectedCheckout ||
      !Number.isInteger(stay) || stay < 1 || stay > 3650 ||
      !field(form, "roomRate") || !Number.isInteger(roomRate) || roomRate < 0 || roomRate > 100_000 ||
      !field(form, "roomTotal") || !Number.isInteger(roomTotal) || roomTotal < 0 || roomTotal > 1_000_000 ||
      gstPaise === null || gstPaise > 50_000_000) {
    return { error: "Enter the expected checkout, stay days, room rate, total room charges and GST." };
  }
  try {
    const result = await updateWalkInCharges({ bookingId, revision, expectedCheckout, stay, roomRate, roomTotal, gst: gstPaise / 100, updatedBy: admin.email });
    if ("error" in result) return { error: result.error };
  } catch (error) {
    console.error("Could not update active stay charges", error);
    return { error: "Stay charges could not be updated. Please try again." };
  }
  revalidatePath("/billing");
  revalidatePath("/reservations");
  revalidatePath("/reports");
  revalidatePath("/housekeeping");
  revalidatePath("/");
  return { message: "Stay and room charges updated. Previous payments are included." };
}

export async function createBillCharge(bookingId: string, _state: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const chargeId = field(form, "chargeId");
  const description = field(form, "description");
  const amount = hundredths(field(form, "amount"));
  const sac = field(form, "sac");
  const enteredRate = field(form, "rate");
  const rate = hundredths(enteredRate);
  if (!bookingIdPattern.test(bookingId) || !chargeIdPattern.test(chargeId) ||
      !description || description.length > 150 || amount === null || amount < 1 || amount > 100_000_000) {
    return { error: "Enter a description and a positive charge of up to ₹10,00,000." };
  }
  if (!/^\d{4,8}$/.test(sac) || (enteredRate && (rate === null || rate > 10000))) {
    return { error: "Enter a 4–8 digit SAC or HSN code and a valid GST rate if overriding the default." };
  }
  try {
    if (!(await addBillCharge(bookingId, chargeId, description, amount, sac, rate, admin.email))) {
      return { error: "This charge could not be added to the draft. Refresh and try again." };
    }
  } catch (error) {
    console.error("Could not add draft charge", error);
    return { error: "The extra charge could not be added. Try again." };
  }
  revalidatePath("/billing");
  revalidatePath("/reservations");
  revalidatePath("/reports");
  return { message: "Extra charge added." };
}

export async function finalizeBill(bookingId: string, revision: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!bookingIdPattern.test(bookingId) || !/^[0-9a-f]{64}$/.test(revision)) return { error: "Invalid bill." };
  try {
    const result = await finalizeInvoice(bookingId, admin.email, revision);
    if ("error" in result) return { error: result.error };
    revalidatePath("/billing");
    revalidatePath("/reservations");
    return { message: "Invoice " + result.number + " finalized." };
  } catch (error) {
    console.error("Could not finalize invoice", error);
    return { error: "The invoice could not be finalized. Reopen the bill and try again." };
  }
}

export async function recordPayment(bookingId: string, _state: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const id = field(form, "paymentId");
  const amount = hundredths(field(form, "amount"));
  const mode = field(form, "mode");
  const reference = field(form, "reference").toUpperCase();
  if (!bookingIdPattern.test(bookingId) || !chargeIdPattern.test(id) || amount === null || amount < 1 ||
      (mode !== "CASH" && mode !== "UPI" && mode !== "CARD")) {
    return { error: "Enter a valid payment amount and mode." };
  }
  if (mode !== "CASH" && !/^[A-Z0-9][A-Z0-9/-]{5,79}$/.test(reference)) {
    return { error: "Enter the UTR or card transaction reference." };
  }
  if (mode === "UPI" && form.get("verified") !== "on") {
    return { error: "Verify the UPI credit in the hotel account before confirming." };
  }

  try {
    const payment = await recordBillPayment(bookingId, {
      id, amount, mode, reference: mode === "CASH" ? null : reference, recordedBy: admin.email,
    });
    if ("error" in payment) return { error: payment.error };
    revalidatePath("/billing");
    revalidatePath("/reservations");
    revalidatePath("/reports");
    return { message: "Payment recorded." };
  } catch (error) {
    console.error("Could not record booking payment", error);
    return { error: "Payment could not be recorded. Reopen the bill and try again." };
  }
}

export async function deleteBillCharge(bookingId: string, chargeId: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!bookingIdPattern.test(bookingId) || !chargeIdPattern.test(chargeId)) return { error: "Invalid charge." };
  try {
    if (!(await removeBillCharge(bookingId, chargeId, admin.email))) return { error: "Charge is no longer editable." };
  } catch (error) {
    console.error("Could not remove draft charge", error);
    return { error: "The charge could not be removed. Try again." };
  }
  revalidatePath("/billing");
  revalidatePath("/reservations");
  revalidatePath("/reports");
  return { message: "Charge removed." };
}

export async function recordRefund(bookingId: string, paymentId: string, _state: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const mode = field(form, "mode");
  const reference = field(form, "reference").toUpperCase();
  if (!bookingIdPattern.test(bookingId) || (paymentId !== "opening" && !chargeIdPattern.test(paymentId)) ||
      (mode !== "CASH" && mode !== "UPI" && mode !== "CARD") || form.get("confirmed") !== "on") {
    return { error: "Select how the refund was paid and confirm it has been made." };
  }
  if (mode !== "CASH" && !/^[A-Z0-9][A-Z0-9/-]{5,79}$/i.test(reference)) {
    return { error: "Enter the refund transaction reference." };
  }
  try {
    const result = await refundBillPayment(bookingId, paymentId, {
      mode, reference: mode === "CASH" ? null : reference, recordedBy: admin.email,
    });
    if ("error" in result) return { error: result.error };
  } catch (error) {
    console.error("Could not record booking refund", error);
    return { error: "Refund could not be recorded. Try again." };
  }
  revalidatePath("/billing");
  revalidatePath("/reservations");
  revalidatePath("/reports");
  return { message: "Refund recorded. Original payment remains in the history." };
}

export async function extendStayOneNight(bookingId: string) {
  const { requireAdmin } = await import("@/lib/auth");
  const { revalidatePath } = await import("next/cache");
  await requireAdmin();
  const { accounts } = await import("@/lib/accounts");
  const db = accounts();
  const { rows } = await db.query<{
    check_out: string;
    nights: number;
    room_id: string | null;
    total_amount: number;
  }>(
    `SELECT check_out::text, nights, room_id, total_amount
     FROM public.bookings b
     WHERE id = $1 AND status = 'CONFIRMED'
       AND NOT EXISTS (SELECT 1 FROM public.pms_walk_in_details d WHERE d.booking_id = b.id AND d.manual_walk_in)
     LIMIT 1`,
    [bookingId],
  );
  const row = rows[0];
  if (!row) return;
  const prevNights = Math.max(1, row.nights || 1);
  const perNight = Math.round(row.total_amount / prevNights);
  const newNights = prevNights + 1;
  const newTotal = row.total_amount + perNight;
  const newTaxes = row.room_id?.endsWith("-non-ac") ? 0 : Math.round(newTotal * 0.05);
  const newGrand = newTotal + newTaxes;
  const nextOut = new Date(Date.parse(row.check_out) + 86_400_000).toISOString().slice(0, 10);

  await db.query(
    `UPDATE public.bookings
     SET check_out = $2, nights = $3, total_amount = $4, taxes = $5, grand_total = $6
     WHERE id = $1`,
    [bookingId, nextOut, newNights, newTotal, newTaxes, newGrand],
  );
  revalidatePath("/billing");
  revalidatePath("/reservations");
  revalidatePath("/");
}
