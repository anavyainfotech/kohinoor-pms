"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { saveGuestKycByReference, type IdType } from "@/lib/kyc";
import { physicalRoomNumbers } from "@/lib/room-settings";
import { findWalkInRooms, saveWalkIn } from "@/lib/walk-in";
import { hotelToday, shiftDay, validDay } from "../data";

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function stayIsValid(checkIn: string, checkOut: string) {
  return Boolean(checkIn && checkOut && checkOut >= checkIn && checkOut <= shiftDay(checkIn, 365));
}

export async function loadWalkInRooms(category: string, checkIn: string, checkOut: string, cleanOnly = false) {
  await requireAdmin();
  if (!physicalRoomNumbers(category).length || !stayIsValid(validDay(checkIn), validDay(checkOut))) {
    return { numbers: [], count: 0 };
  }
  return findWalkInRooms(category, checkIn, checkOut, cleanOnly === true);
}

export async function createWalkIn(_previous: { error?: string }, form: FormData): Promise<{ error?: string }> {
  await requireAdmin();
  const requestId = field(form, "requestId");
  const category = field(form, "category");
  const guest = field(form, "guest");
  const phone = field(form, "phone");
  const email = field(form, "email");
  const checkIn = validDay(field(form, "checkIn"));
  const checkOut = validDay(field(form, "checkOut"));
  const rooms = Number(field(form, "rooms"));
  const adults = Number(field(form, "adults"));
  const children = Number(field(form, "children"));
  const nightlyRate = Number(field(form, "nightlyRate"));
  const customTotalRaw = Number(field(form, "customTotal"));
  const customTotal = Number.isFinite(customTotalRaw) && customTotalRaw > 0 ? Math.round(customTotalRaw) : undefined;
  const customTaxesRaw = field(form, "customTaxes");
  const customTaxes = customTaxesRaw !== "" && Number.isFinite(Number(customTaxesRaw)) && Number(customTaxesRaw) >= 0 ? Math.round(Number(customTaxesRaw)) : undefined;
  const inventory = physicalRoomNumbers(category);
  const preferredRoom = field(form, "preferredRoom");

  if (!/^[0-9a-f]{32}$/.test(requestId) || !guest || guest.length > 120 ||
      !/^[+\d() .-]{7,24}$/.test(phone) || phone.replace(/\D/g, "").length < 7 ||
      (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))) {
    return { error: "Enter a guest name, valid phone number and, if provided, a valid email." };
  }
  if (!stayIsValid(checkIn, checkOut)) {
    return { error: "Check-out must be on or after check-in. Choose a stay of up to 365 nights." };
  }
  if (!Number.isInteger(rooms) || rooms < 1 || rooms > inventory.length ||
      !Number.isInteger(adults) || adults < 1 || adults > rooms * 6 ||
      !Number.isInteger(children) || children < 0 || adults + children > rooms * 6 ||
      (preferredRoom && !inventory.includes(preferredRoom)) ||
      !Number.isInteger(nightlyRate) || nightlyRate < 1 || nightlyRate > 100_000) {
    return { error: "Select a room category and enter valid room and guest counts and a valid nightly rate." };
  }

  let payment: Parameters<typeof saveWalkIn>[0]["payment"];
  if (form.get("paid") === "on") {
    const amount = field(form, "amountReceived");
    const mode = field(form, "paymentMode");
    const reference = field(form, "paymentReference");
    if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 ||
        (mode !== "CASH" && mode !== "UPI" && mode !== "CARD") ||
        (mode !== "CASH" && (!reference || reference.length > 100))) {
      return { error: "Enter the amount received and payment mode. UPI and card payments require a transaction reference." };
    }
    payment = { amountPaise: Math.round(Number(amount) * 100), mode, reference: mode === "CASH" ? null : reference };
  }

  let arrival: Parameters<typeof saveWalkIn>[0]["arrival"];
  if (form.get("checkInNow") === "on") {
    const address = field(form, "guestAddress");
    const localTime = field(form, "arrivalTime");
    const time = Date.parse(localTime + "+05:30");
    if (checkIn > hotelToday() || !localTime.startsWith(checkIn + "T") ||
        !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(localTime) ||
        !Number.isFinite(time) || time > Date.now() || !address || address.length > 500 ||
        form.get("idVerified") !== "on") {
      return { error: "Enter the guest address and actual arrival time on the check-in date, and confirm ID verification." };
    }
    arrival = { address, time: new Date(time).toISOString() };
  }

  const idType = field(form, "idType") as IdType;
  const idNumber = field(form, "idNumber");
  const booking = await saveWalkIn({
    requestId, category, guest, phone, email, checkIn, checkOut, rooms, adults, children,
    nightlyRate, customTotal, customTaxes, guestAddress: field(form, "guestAddress") || undefined, invoiceNote: field(form, "invoiceNote") || undefined, preferredRoom, payment, arrival,
  }).catch((error: unknown) => {
    console.error("Walk-in booking could not be saved", error);
    return { error: "Booking could not be saved. Please try again." } as const;
  });
  if ("error" in booking) return { error: booking.error };

  if (idNumber.length >= 4 && idNumber.length <= 40 &&
      (idType === "AADHAAR" || idType === "PASSPORT" || idType === "DRIVING_LICENCE" || idType === "VOTER_ID")) {
    await saveGuestKycByReference(booking.reference, idType, idNumber).catch((error: unknown) => {
      console.error("Walk-in guest KYC could not be saved", error);
    });
  }

  revalidatePath("/reservations");
  revalidatePath("/");
  const target = field(form, "returnTo") === "desk" ? "/?" : "/reservations?start=" + booking.checkIn + "&";
  redirect(target + "booking=walkin_" + requestId + "&saved=" + encodeURIComponent(booking.reference));
}
