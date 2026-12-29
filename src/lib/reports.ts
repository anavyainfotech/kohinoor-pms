import { accounts } from "./accounts";

export type DailyPaymentRow = {
  id: string;
  booking_id: string;
  booking_number: string;
  guest_name: string;
  mode: "CASH" | "UPI" | "CARD";
  amount_paise: number;
  reference: string | null;
  recorded_at: string;
  refund_of: string | null;
};

export type PendingBalanceRow = {
  booking_id: string;
  booking_number: string;
  guest_name: string;
  check_out: string;
  status: string;
  total_paise: number;
  received_paise: number;
  balance_paise: number;
};

export type MonthlyGstRow = {
  booking_id: string;
  invoice_number: string;
  issued_at: string;
  issued_date: string;
  booking_number: string;
  guest_name: string;
  company_name: string | null;
  gstin: string | null;
  subtotal_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  total_gst_paise: number;
  total_paise: number;
};

export type MonthlyGstReport = {
  month: string;
  totals: {
    count: number;
    subtotalPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    totalGstPaise: number;
    totalPaise: number;
  };
  invoices: MonthlyGstRow[];
};

const istMonth = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
});

export function currentIstMonth(): string {
  return istMonth.format(new Date());
}

export type DailyReport = {
  day: string;
  totals: {
    totalPaise: number;
    receivedPaise: number;
    refundedPaise: number;
    cashPaise: number;
    upiPaise: number;
    cardPaise: number;
    count: number;
  };
  payments: DailyPaymentRow[];
  pending: PendingBalanceRow[];
};

const istDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function todayIstDay(): string {
  return istDay.format(new Date());
}

export async function getDailyReport(day: string): Promise<DailyReport> {
  const db = accounts();
  const [paymentsRes, pendingRes] = await Promise.all([
    db.query<DailyPaymentRow>(
      `SELECT p.id, p.booking_id, b.booking_number, b.guest_name, p.mode,
              (CASE WHEN p.refund_of IS NULL THEN p.amount_paise ELSE -p.amount_paise END)::double precision AS amount_paise, p.reference, p.recorded_at::text AS recorded_at, p.refund_of
       FROM public.pms_booking_payments p
       JOIN public.bookings b ON b.id = p.booking_id
       WHERE NOT p.opening_balance
         AND (p.recorded_at AT TIME ZONE 'Asia/Kolkata')::date = $1::date
       ORDER BY p.recorded_at DESC, p.id DESC`,
      [day],
    ),
    db.query<PendingBalanceRow>(
      `WITH ledger AS (
         SELECT booking_id, SUM(CASE WHEN refund_of IS NULL THEN amount_paise ELSE -amount_paise END) AS received
         FROM public.pms_booking_payments GROUP BY booking_id
       ), extras AS (
         SELECT c.booking_id, SUM(c.amount_paise + round(c.amount_paise::numeric * COALESCE(c.gst_bps, s.extra_gst_bps) / 10000)) AS total,
                bool_or(COALESCE(c.gst_bps, s.extra_gst_bps) IS NULL) AS tax_pending
         FROM public.pms_bill_extra_charges c LEFT JOIN public.pms_billing_settings s ON s.id = true
         GROUP BY c.booking_id
       ), amounts AS (
         SELECT b.id AS booking_id, b.booking_number, b.guest_name, b.check_out::text AS check_out, b.status,
                round(b.grand_total::numeric * 100) AS booked_total,
                (i.snapshot->>'total')::numeric AS invoice_total, b.source,
                CASE WHEN COALESCE(e.tax_pending, false) OR (b.source IS DISTINCT FROM 'WALK_IN' AND s.id IS NULL) THEN NULL
                     ELSE round(b.total_amount::numeric * 100) +
                       CASE WHEN b.source = 'WALK_IN' THEN round(b.taxes::numeric * 100)
                            ELSE round(b.total_amount::numeric * 100 * CASE WHEN b.room_price * 100 > s.room_gst_threshold_paise
                                 THEN s.room_gst_bps ELSE s.room_gst_at_or_below_bps END / 10000) END + COALESCE(e.total, 0)
                END AS draft_total,
                COALESCE(l.received, round(d.payment_amount * 100),
                  CASE WHEN b.payment_status = 'PAID' THEN round(b.grand_total::numeric * 100) ELSE 0 END) AS received_paise
         FROM public.bookings b
         LEFT JOIN ledger l ON l.booking_id = b.id
         LEFT JOIN extras e ON e.booking_id = b.id
         LEFT JOIN public.pms_walk_in_details d ON d.booking_id = b.id
         LEFT JOIN public.pms_final_invoices i ON i.booking_id = b.id
         LEFT JOIN public.pms_billing_settings s ON s.id = true
         WHERE b.status IN ('CONFIRMED', 'COMPLETED')
       ), pending AS (
         SELECT *, COALESCE(invoice_total, CASE WHEN source = 'WALK_IN' THEN draft_total
                    ELSE GREATEST(booked_total, draft_total) END, booked_total) AS total_paise
         FROM amounts
       )
       SELECT booking_id, booking_number, guest_name, check_out, status,
              total_paise::double precision AS total_paise, received_paise::double precision AS received_paise,
              (total_paise - received_paise)::double precision AS balance_paise
       FROM pending WHERE total_paise > received_paise
       ORDER BY check_out ASC, booking_number ASC LIMIT 25`,
    ),
  ]);

  const totals = { totalPaise: 0, receivedPaise: 0, refundedPaise: 0, cashPaise: 0, upiPaise: 0, cardPaise: 0, count: paymentsRes.rows.length };
  for (const row of paymentsRes.rows) {
    totals.totalPaise += row.amount_paise;
    if (row.refund_of) totals.refundedPaise -= row.amount_paise;
    else totals.receivedPaise += row.amount_paise;
    if (row.mode === "CASH") totals.cashPaise += row.amount_paise;
    else if (row.mode === "UPI") totals.upiPaise += row.amount_paise;
    else if (row.mode === "CARD") totals.cardPaise += row.amount_paise;
  }

  return {
    day,
    totals,
    payments: paymentsRes.rows,
    pending: pendingRes.rows,
  };
}

export async function getMonthlyGstReport(month: string): Promise<MonthlyGstReport> {
  const db = accounts();
  const { rows } = await db.query<MonthlyGstRow>(
    `SELECT i.booking_id, i.invoice_number, i.issued_at::text AS issued_at,
            to_char(i.issued_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS issued_date,
            b.booking_number, b.guest_name,
            i.snapshot->'recipient'->>'company_name' AS company_name,
            i.snapshot->'recipient'->>'gstin' AS gstin,
            COALESCE((i.snapshot->>'subtotal')::int, 0) AS subtotal_paise,
            COALESCE((i.snapshot->'tax'->>'cgst')::int, 0) AS cgst_paise,
            COALESCE((i.snapshot->'tax'->>'sgst')::int, 0) AS sgst_paise,
            COALESCE((i.snapshot->'tax'->>'total')::int, 0) AS total_gst_paise,
            COALESCE((i.snapshot->>'total')::int, 0) AS total_paise
     FROM public.pms_final_invoices i
     JOIN public.bookings b ON b.id = i.booking_id
     WHERE to_char(i.issued_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') = $1
     ORDER BY i.issued_at ASC, i.invoice_number ASC`,
    [month],
  );

  const totals = {
    count: rows.length,
    subtotalPaise: 0,
    cgstPaise: 0,
    sgstPaise: 0,
    totalGstPaise: 0,
    totalPaise: 0,
  };
  for (const row of rows) {
    totals.subtotalPaise += row.subtotal_paise;
    totals.cgstPaise += row.cgst_paise;
    totals.sgstPaise += row.sgst_paise;
    totals.totalGstPaise += row.total_gst_paise;
    totals.totalPaise += row.total_paise;
  }

  return { month, totals, invoices: rows };
}
