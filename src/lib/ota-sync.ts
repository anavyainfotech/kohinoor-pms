import { createHash, randomUUID } from "node:crypto";
import { accounts } from "./accounts";
import { availableRoomNumbers } from "./walk-in";

const ROOM_TITLES: Record<string, { title: string; image: string; rate: number; limit: number }> = {
  "room-super-deluxe-ac": { title: "Super Deluxe AC Room", image: "/rooms/super-deluxe.jpg", rate: 2499, limit: 2 },
  "room-deluxe-double-ac": { title: "Deluxe Double AC Room", image: "/rooms/deluxe-double.jpg", rate: 1799, limit: 2 },
  "room-standard-double-ac": { title: "Standard Double AC Room", image: "/rooms/standard-double.jpg", rate: 1499, limit: 5 },
  "room-standard-single-ac": { title: "Standard Single AC Room", image: "/rooms/standard-single.jpg", rate: 1199, limit: 3 },
  "room-double-bed-non-ac": { title: "Double Bed Non-AC Room", image: "/rooms/double-non-ac.jpg", rate: 999, limit: 5 },
  "room-single-bed-non-ac": { title: "Single Bed Non-AC Room", image: "/rooms/single-non-ac.jpg", rate: 599, limit: 5 },
};

export type OtaFeedConfig = {
  room_id: string;
  ical_import_url: string | null;
  last_synced_at: string | null;
  last_sync_status: string | null;
  last_sync_count: number;
};

let schemaReady: Promise<void> | null = null;

export function ensureOtaSchema() {
  if (!schemaReady) {
    schemaReady = accounts()
      .query(
        `CREATE TABLE IF NOT EXISTS public.pms_ota_feeds (
          room_id TEXT PRIMARY KEY,
          ical_import_url TEXT,
          last_synced_at TIMESTAMPTZ,
          last_sync_status TEXT,
          last_sync_count INTEGER NOT NULL DEFAULT 0,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`,
      )
      .then(() => undefined);
  }
  return schemaReady;
}

export async function listOtaFeeds(): Promise<OtaFeedConfig[]> {
  await ensureOtaSchema();
  const { rows } = await accounts().query<OtaFeedConfig>(
    `SELECT room_id, ical_import_url, last_synced_at::text, last_sync_status, last_sync_count
     FROM public.pms_ota_feeds`,
  );
  const byId = new Map(rows.map((r) => [r.room_id, r]));
  return Object.keys(ROOM_TITLES).map((roomId) => ({
    room_id: roomId,
    ical_import_url: byId.get(roomId)?.ical_import_url ?? null,
    last_synced_at: byId.get(roomId)?.last_synced_at ?? null,
    last_sync_status: byId.get(roomId)?.last_sync_status ?? null,
    last_sync_count: byId.get(roomId)?.last_sync_count ?? 0,
  }));
}

export async function saveOtaFeedUrl(roomId: string, url: string | null) {
  await ensureOtaSchema();
  const cleanUrl = url?.trim() || null;
  await accounts().query(
    `INSERT INTO public.pms_ota_feeds (room_id, ical_import_url, updated_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (room_id) DO UPDATE
       SET ical_import_url = EXCLUDED.ical_import_url, updated_at = NOW()`,
    [roomId, cleanUrl],
  );
}

function toIcsDate(isoDate: string): string {
  return isoDate.slice(0, 10).replace(/-/g, "");
}

function escapeIcsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

export async function buildRoomIcalFeed(roomId: string): Promise<string | null> {
  if (!ROOM_TITLES[roomId]) return null;
  const db = accounts();
  const { rows } = await db.query<{
    id: string;
    booking_number: string;
    guest_name: string;
    check_in: string;
    check_out: string;
  }>(
    `SELECT id, booking_number, guest_name, check_in::text, check_out::text
     FROM public.bookings
     WHERE room_id = $1
       AND status IN ('CONFIRMED', 'PENDING', 'CHECKED_IN')
       AND check_out >= CURRENT_DATE - INTERVAL '7 days'
     ORDER BY check_in`,
    [roomId],
  );

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kohinoor PMS//Room Availability//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  for (const row of rows) {
    const dtStart = toIcsDate(row.check_in);
    const dtEnd = toIcsDate(row.check_out === row.check_in
      ? new Date(Date.parse(row.check_in) + 86_400_000).toISOString().slice(0, 10)
      : row.check_out);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${row.id}@kohinoor-pms`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcsText(`Reserved (${row.booking_number})`)}`,
      "STATUS:CONFIRMED",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

type ParsedIcalEvent = {
  uid: string;
  checkIn: string;
  checkOut: string;
  summary: string;
};

function parseIcsDate(raw: string): string | null {
  const match = raw.trim().match(/^(\d{4})(\d{2})(\d{2})/);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function parseIcalEvents(icsText: string): ParsedIcalEvent[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
  const events: ParsedIcalEvent[] = [];

  for (const block of blocks) {
    const body = block.split(/END:VEVENT/i)[0] ?? "";
    const uid = body.match(/^UID:(.*)$/im)?.[1]?.trim();
    const dtStartRaw = body.match(/^DTSTART[^:]*:(.*)$/im)?.[1];
    const dtEndRaw = body.match(/^DTEND[^:]*:(.*)$/im)?.[1];
    const summary = body.match(/^SUMMARY:(.*)$/im)?.[1]?.trim() || "Booking.com Reservation";

    if (!uid || !dtStartRaw || !dtEndRaw) continue;
    const checkIn = parseIcsDate(dtStartRaw);
    const checkOut = parseIcsDate(dtEndRaw);
    if (!checkIn || !checkOut) continue;

    events.push({ uid, checkIn, checkOut, summary });
  }

  return events;
}

async function upsertOtaReservation(input: {
  bookingNumber: string;
  source?: string;
  roomId: string;
  guestName: string;
  guestPhone?: string;
  guestEmail?: string;
  checkIn: string;
  checkOut: string;
  totalAmount?: number;
  roomsCount?: number;
}) {
  const room = ROOM_TITLES[input.roomId] ?? ROOM_TITLES["room-deluxe-double-ac"];
  const nights = Math.max(1, Math.round((Date.parse(input.checkOut) - Date.parse(input.checkIn)) / 86_400_000));
  const roomsCount = Math.max(1, input.roomsCount ?? 1);
  const total = input.totalAmount && input.totalAmount > 0 ? Math.round(input.totalAmount) : room.rate * roomsCount * nights;
  const taxes = input.roomId.endsWith("-non-ac") ? 0 : Math.round(total * 0.05);
  const grandTotal = total + taxes;

  const db = accounts();
  const existing = await db.query<{ id: string }>(
    `SELECT id FROM public.bookings WHERE booking_number = $1 LIMIT 1`,
    [input.bookingNumber],
  );

  if (existing.rows[0]) {
    await db.query(
      `UPDATE public.bookings
       SET guest_name = COALESCE(NULLIF($2, ''), guest_name),
           guest_phone = COALESCE(NULLIF($3, ''), guest_phone),
           guest_email = COALESCE(NULLIF($4, ''), guest_email),
           check_in = $5,
           check_out = $6,
           nights = $7,
           total_amount = $8,
           taxes = $9,
           grand_total = $10
       WHERE id = $1`,
      [
        existing.rows[0].id,
        input.guestName,
        input.guestPhone ?? "",
        input.guestEmail ?? "",
        input.checkIn,
        input.checkOut,
        nights,
        total,
        taxes,
        grandTotal,
      ],
    );
    return { id: existing.rows[0].id, created: false };
  }

  const { numbers: available } = await availableRoomNumbers(db, input.roomId, input.checkIn, input.checkOut, room.limit);
  const assigned = available.slice(0, roomsCount);
  const id = randomUUID();

  await db.query(
    `INSERT INTO public.bookings (
      id, booking_number, user_id, user_email, room_id, room_title, room_image,
      check_in, check_out, nights, rooms_count, adults, children, room_price,
      total_amount, taxes, grand_total, status, payment_method, payment_status,
      guest_name, guest_phone, guest_email, created_at, source, assigned_room_numbers
    ) VALUES (
      $1, $2, NULL, $3, $4, $5, $6,
      $7, $8, $9, $10, 2, 0, $11,
      $12, $13, $14, 'CONFIRMED', 'AT_HOTEL', 'PENDING',
      $15, $16, $3, NOW(), $17, $18
    )`,
    [
      id,
      input.bookingNumber,
      input.guestEmail || "ota@kohinoor.local",
      input.roomId,
      room.title,
      room.image,
      input.checkIn,
      input.checkOut,
      nights,
      roomsCount,
      room.rate,
      total,
      taxes,
      grandTotal,
      input.guestName || "OTA Guest",
      input.guestPhone || "",
      input.source || "OTA",
      JSON.stringify(assigned),
    ],
  );
  return { id, created: true };
}

export async function syncBookingComIcal(targetRoomId?: string) {
  await ensureOtaSchema();
  const feeds = await listOtaFeeds();
  const toSync = feeds.filter((f) => f.ical_import_url && (!targetRoomId || f.room_id === targetRoomId));
  const results: Array<{ roomId: string; synced: number; error?: string }> = [];

  for (const feed of toSync) {
    try {
      const response = await fetch(feed.ical_import_url!, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const icsText = await response.text();
      const events = parseIcalEvents(icsText);
      let synced = 0;

      for (const ev of events) {
        if (ev.uid.endsWith("@kohinoor-pms")) continue;
        const hash = createHash("sha1").update(ev.uid).digest("hex").slice(0, 8).toUpperCase();
        const bookingNumber = `BDC-${hash}`;
        await upsertOtaReservation({
          bookingNumber,
          source: "BOOKING_COM",
          roomId: feed.room_id,
          guestName: ev.summary.includes("CLOSED") ? "OTA Block" : ev.summary,
          checkIn: ev.checkIn,
          checkOut: ev.checkOut,
        });
        synced += 1;
      }

      await accounts().query(
        `UPDATE public.pms_ota_feeds
         SET last_synced_at = NOW(), last_sync_status = 'OK', last_sync_count = $2
         WHERE room_id = $1`,
        [feed.room_id, synced],
      );
      results.push({ roomId: feed.room_id, synced });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sync failed";
      await accounts().query(
        `UPDATE public.pms_ota_feeds
         SET last_synced_at = NOW(), last_sync_status = $2
         WHERE room_id = $1`,
        [feed.room_id, `ERROR: ${message}`],
      );
      results.push({ roomId: feed.room_id, synced: 0, error: message });
    }
  }

  return results;
}

function matchRoomIdFromText(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes("super deluxe")) return "room-super-deluxe-ac";
  if (lower.includes("deluxe double")) return "room-deluxe-double-ac";
  if (lower.includes("standard double")) return "room-standard-double-ac";
  if (lower.includes("standard single")) return "room-standard-single-ac";
  if (lower.includes("double bed non-ac") || lower.includes("double non-ac")) return "room-double-bed-non-ac";
  if (lower.includes("single bed non-ac") || lower.includes("single non-ac")) return "room-single-bed-non-ac";
  return "room-deluxe-double-ac";
}

function detectOtaSource(text: string, explicit?: string): string {
  if (explicit?.trim()) return explicit.trim().toUpperCase();
  const lower = text.toLowerCase();
  if (lower.includes("booking.com")) return "BOOKING_COM";
  if (lower.includes("airbnb")) return "AIRBNB";
  if (lower.includes("makemytrip") || lower.includes("mmt")) return "MMT";
  if (lower.includes("goibibo")) return "GOIBIGO";
  if (lower.includes("agoda")) return "AGODA";
  if (lower.includes("expedia")) return "EXPEDIA";
  return "OTA";
}

const MONTHS: Record<string, string> = {
  jan: "01", january: "01", feb: "02", february: "02", mar: "03", march: "03",
  apr: "04", april: "04", may: "05", jun: "06", june: "06", jul: "07", july: "07",
  aug: "08", august: "08", sep: "09", sept: "09", september: "09",
  oct: "10", october: "10", nov: "11", november: "11", dec: "12", december: "12",
};

function parseFlexibleDate(raw: string): string | null {
  const s = raw.trim();
  const iso = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const dmyText = s.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (dmyText) {
    const m = MONTHS[dmyText[2].toLowerCase()];
    if (m) return `${dmyText[3]}-${m}-${dmyText[1].padStart(2, "0")}`;
  }

  const mdyText = s.match(/([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/);
  if (mdyText) {
    const m = MONTHS[mdyText[1].toLowerCase()];
    if (m) return `${mdyText[3]}-${m}-${mdyText[2].padStart(2, "0")}`;
  }

  const dmySlash = s.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
  if (dmySlash) {
    return `${dmySlash[3]}-${dmySlash[2].padStart(2, "0")}-${dmySlash[1].padStart(2, "0")}`;
  }
  return null;
}

function extractDateAfterLabel(text: string, labels: string[]): string | null {
  const pattern = new RegExp(`(?:${labels.join("|")})(?:\\s*date)?\\s*[:\\-]?\\s*(?:\\r?\\n\\s*)?([^\\n\\r]{3,50})`, "i");
  const match = text.match(pattern);
  return match?.[1] ? parseFlexibleDate(match[1]) : null;
}

export async function ingestBookingComEmail(payload: {
  source?: string;
  from?: string;
  bookingNumber?: string;
  guestName?: string;
  guestPhone?: string;
  guestEmail?: string;
  checkIn?: string;
  checkOut?: string;
  roomId?: string;
  roomTitle?: string;
  totalAmount?: number;
  subject?: string;
  text?: string;
}) {
  const body = `${payload.from ?? ""}\n${payload.subject ?? ""}\n${payload.text ?? ""}`;
  const source = detectOtaSource(body, payload.source);
  const bookingNumber =
    payload.bookingNumber?.trim() ||
    body.match(/res_id=(\d{6,16})/i)?.[1] ||
    body.match(/(?:Booking(?:\s*number|\s*ID|\s*confirmation)?|Reservation(?:\s*ID)?)\s*[:#—\-]?\s*([A-Z0-9-]*\d[A-Z0-9-]{4,15})/i)?.[1] ||
    `BDC-${randomUUID().slice(0, 8).toUpperCase()}`;

  const checkIn =
    payload.checkIn ||
    extractDateAfterLabel(body, ["Check-in", "Check in", "Arrival"]) ||
    parseFlexibleDate(payload.subject ?? "");
  const checkOut =
    payload.checkOut ||
    extractDateAfterLabel(body, ["Check-out", "Check out", "Departure"]) ||
    (checkIn ? new Date(Date.parse(checkIn) + 86_400_000).toISOString().slice(0, 10) : null);

  if (!checkIn || !checkOut) {
    return { error: "Missing checkIn or checkOut (YYYY-MM-DD)." };
  }

  const roomId = payload.roomId && ROOM_TITLES[payload.roomId]
    ? payload.roomId
    : matchRoomIdFromText(payload.roomTitle || body);

  const guestName =
    payload.guestName?.trim() ||
    body.match(/Guest\s*name\s*[:]?\s*([^\n\r]+)/i)?.[1]?.trim() ||
    `${source} Guest`;

  const result = await upsertOtaReservation({
    bookingNumber,
    source,
    roomId,
    guestName,
    guestPhone: payload.guestPhone,
    guestEmail: payload.guestEmail,
    checkIn,
    checkOut,
    totalAmount: payload.totalAmount,
  });

  return { ok: true, source, bookingNumber, ...result };
}
