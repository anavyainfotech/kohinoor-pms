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
              p.amount_paise::int AS amount_paise, p.reference, p.recorded_at::text AS recorded_at
       FROM public.pms_booking_payments p
       JOIN public.bookings b ON b.id = p.booking_id
       WHERE NOT p.opening_balance
         AND (p.recorded_at AT TIME ZONE 'Asia/Kolkata')::date = $1::date
       ORDER BY p.recorded_at DESC, p.id DESC`,
      [day],
    ),
    db.query<PendingBalanceRow>(
      `SELECT b.id AS booking_id, b.booking_number, b.guest_name,
              b.check_out::text AS check_out, b.status,
              (b.grand_total * 100)::int AS total_paise,
              COALESCE(SUM(p.amount_paise), 0)::int AS received_paise,
              ((b.grand_total * 100) - COALESCE(SUM(p.amount_paise), 0))::int AS balance_paise
       FROM public.bookings b
       LEFT JOIN public.pms_booking_payments p ON p.booking_id = b.id
       WHERE b.status IN ('CONFIRMED', 'COMPLETED')
       GROUP BY b.id, b.booking_number, b.guest_name, b.check_out, b.status, b.grand_total
       HAVING (b.grand_total * 100) - COALESCE(SUM(p.amount_paise), 0) > 0
       ORDER BY b.check_out ASC, b.booking_number ASC
       LIMIT 25`,
    ),
  ]);

  const totals = { totalPaise: 0, cashPaise: 0, upiPaise: 0, cardPaise: 0, count: paymentsRes.rows.length };
  for (const row of paymentsRes.rows) {
    totals.totalPaise += row.amount_paise;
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
