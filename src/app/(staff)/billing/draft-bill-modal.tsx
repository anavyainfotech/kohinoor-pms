import { formatStayDateTime } from "@/lib/stay-time";
import { randomUUID } from "node:crypto";
import Image from "next/image";
import Link from "next/link";
import type { getDraftBill } from "@/lib/billing";
import { BookingOverlay } from "../reservations/booking-overlay";
import { CheckoutButton } from "../reservations/booking-actions-form";
import { extendStayOneNight } from "./actions";
import { ActiveStayChargesForm, ExtraChargeForm, FinalizeBillForm, RecipientForm, RemoveCharge, RefundPaymentForm } from "./forms";
import { BillPaymentForm } from "./payment-form";
import { PrintBill } from "./print-draft-bill";
import styles from "./billing.module.css";
import overlayStyles from "../reservations/booking-overlay.module.css";

type DraftBill = NonNullable<Awaited<ReturnType<typeof getDraftBill>>>;
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });
const money = (paise: number | null) => paise === null ? "Pending" : currency.format(paise / 100);
const invoiceDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const paymentDate = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

function BillAmounts({ bill, allowRemove = false, printable = false }: {
  bill: DraftBill; allowRemove?: boolean; printable?: boolean;
}) {
  const combinedTax = printable && !bill.invoice;
  return (
    <>
      <div className={styles.scroll} tabIndex={printable ? undefined : 0} role="region" aria-label="Bill charges">
        <table className={styles.table}>
          <thead><tr>
            <th scope="col">Charge</th><th scope="col">Amount</th>
            {combinedTax ? <th scope="col">GST</th> : <><th scope="col">CGST</th><th scope="col">SGST</th></>}
            {allowRemove && <th scope="col">Action</th>}
          </tr></thead>
          <tbody>
            <tr>
              <td>{bill.booking.room_title || "Room stay"}<small>{bill.booking.check_in} to {bill.booking.check_out}</small>
                {!combinedTax && <small>SAC 996311{bill.roomRate !== null && " · GST " + bill.roomRate / 100 + "%"}</small>}
              </td>
              <td>{money(bill.roomAmount)}</td>
              {combinedTax ? <td>{money(bill.roomTax?.total ?? null)}</td> : (
                <><td>{money(bill.roomTax?.cgst ?? null)}</td><td>{money(bill.roomTax?.sgst ?? null)}</td></>
              )}
              {allowRemove && <td>—</td>}
            </tr>
            {bill.charges.map((charge) => (
              <tr key={charge.id}>
                <td>{charge.description}{!combinedTax && <small>{charge.sac ? "SAC/HSN " + charge.sac : "SAC/HSN pending"}
                  {charge.rate !== null && " · GST " + charge.rate / 100 + "%"}</small>}</td>
                <td>{money(charge.amount)}</td>
                {combinedTax ? <td>{money(charge.tax?.total ?? null)}</td> : (
                  <><td>{money(charge.tax?.cgst ?? null)}</td><td>{money(charge.tax?.sgst ?? null)}</td></>
                )}
                {allowRemove && <td><RemoveCharge bookingId={bill.booking.id} chargeId={charge.id} description={charge.description} /></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function BillTotals({ bill, printable = false }: { bill: DraftBill; printable?: boolean }) {
  return (
    <dl className={styles.totals}>
      <div><dt>Subtotal</dt><dd>{money(bill.subtotal)}</dd></div>
      {(!printable || bill.invoice) && <>
        <div><dt>CGST</dt><dd>{money(bill.tax?.cgst ?? null)}</dd></div>
        <div><dt>SGST</dt><dd>{money(bill.tax?.sgst ?? null)}</dd></div>
      </>}
      <div><dt>Total GST</dt><dd>{money(bill.tax?.total ?? null)}</dd></div>
      <div><dt>{bill.invoice ? "Invoice total" : "Draft total"}</dt><dd>{money(bill.total)}</dd></div>
      <div><dt>Amount received</dt><dd>{money(bill.received)}</dd></div>
      <div>
        <dt>{bill.balance !== null && bill.balance < 0 ? "Credit balance" : "Balance due"}</dt>
        <dd>{money(bill.balance === null ? null : Math.abs(bill.balance))}</dd>
      </div>
    </dl>
  );
}

function InvoiceRecipient({ recipient }: { recipient: NonNullable<DraftBill["recipient"]> }) {
  return (
    <div className={styles.recipient}>
      <h3>Invoice Recipient</h3>
      {recipient.company_name && <p>{recipient.company_name}</p>}
      <p>Guest GST{recipient.gstin && `: ${recipient.gstin}`}</p>
      {recipient.billing_address && <p>{recipient.billing_address}</p>}
    </div>
  );
}

function PrintableBill({ bill }: { bill: DraftBill }) {
  const issuedDate = bill.invoice
    ? invoiceDate.format(new Date(bill.booking.manual_walk_in ? bill.invoice.issuedAt : bill.booking.checked_out_at || bill.invoice.issuedAt))
    : invoiceDate.format(new Date());
  const recipientName = bill.recipient?.company_name || bill.booking.guest_name;
  const hotelName = bill.settings?.legal_name || "Hotel Kohinoor, Bhabhua";
  const roomUnitPrice = bill.booking.manual_walk_in || bill.booking.nightly_rate > 0 ? bill.booking.nightly_rate * 100 : bill.roomAmount;
  const quantity = bill.booking.manual_walk_in ? bill.booking.nights
    : roomUnitPrice > 0 ? Math.max(1, Math.round(bill.roomAmount / roomUnitPrice)) : 1;
  const agreedAmount = bill.booking.manual_walk_in && roomUnitPrice * quantity * (bill.booking.rooms_count ?? 1) !== bill.roomAmount;
  const received = money(bill.received);
  const paymentSummary = bill.balance !== null && bill.balance > 0
    ? `Received ${received} · Balance due ${money(bill.balance)}`
    : bill.balance !== null && bill.balance < 0
      ? `Received ${received} - Credit balance ${money(-bill.balance)}`
      : `${bill.paymentStatus === "PAID" ? "Paid" : "Pending"} · ${received} received`;

  return (
    <article className={styles.printBill} aria-label={bill.invoice ? "Printable invoice" : "Printable draft bill"}>
      <Image
        src="/kohinoor-logo-gold-cuts.png"
        alt=""
        width={1024}
        height={682}
        unoptimized
        loading="eager"
        className={styles.printWatermark}
      />
      <header className={styles.printHeader}>
        <div className={styles.printBrand}>
          <Image
            src="/kohinoor-logo-gold-cuts.png"
            alt=""
            width={1024}
            height={682}
            unoptimized
            loading="eager"
            className={bill.invoice ? `${styles.printHeaderLogo} ${styles.taxInvoiceLogo}` : styles.printHeaderLogo}
          />
          <p className={styles.printHotelName}>{hotelName}</p>
        </div>
        <p className={styles.printHotelSubtitle}>(HOTEL KOHINOOR)</p>
        <p className={styles.printTagline} lang="hi">बेहतर सेवा, बेहतर आराम</p>
        <div>
          {bill.settings?.gstin && <p className={styles.printMetaText}>GSTIN: {bill.settings.gstin}</p>}
          <p className={styles.printMetaText}>Reg No.: BBH-HLT2</p>
          {bill.settings?.billing_address && <p className={styles.printMetaText}>{bill.settings.billing_address}</p>}
          <p className={styles.printMetaText}>Phone No.: 06189223608 | Mob No.: 9546490781</p>
        </div>
        <div className={styles.printMetaRight}>
          <h1 className={styles.printTitle}>{bill.invoice ? "TAX INVOICE" : "DRAFT BILL"}</h1>
          {bill.invoice && <p className={styles.printMetaText}>Invoice No. {bill.invoice.number}</p>}
        </div>
      </header>

      <section className={styles.printMeta}>
        <div>
          <p className={styles.printLabel}>INVOICE TO:</p>
          <p className={styles.printRecipientName}>{recipientName}</p>
          {bill.booking.guest_phone && <p className={styles.printMetaText}>Phone: {bill.booking.guest_phone}</p>}
          <p className={styles.printMetaText}>Guest GST{bill.recipient?.gstin && `: ${bill.recipient.gstin}`}</p>
          {bill.booking.invoice_note && <p className={styles.printMetaText}>{bill.booking.invoice_note}</p>}
          {(bill.recipient?.billing_address || bill.booking.guest_address) && <p className={styles.printMetaText}>{bill.recipient?.billing_address || bill.booking.guest_address}</p>}
        </div>
        <div className={styles.printMetaRight}>
          <p className={styles.printLabel}>INVOICE DATE:</p>
          <p className={styles.printMetaText}>{issuedDate}</p>
          <p className={styles.printMetaText}>Booking #{bill.booking.booking_number}</p>
          <p className={styles.printMetaText}>Check-in: {formatStayDateTime(bill.booking.check_in, bill.booking.check_in_time, bill.booking.arrived_at, invoiceDate)}</p>
          <p className={styles.printMetaText}>{bill.booking.manual_walk_in && !bill.invoice ? "Expected check-out" : "Check-out"}: {formatStayDateTime(bill.booking.check_out, bill.booking.check_out_time, bill.booking.checked_out_at, invoiceDate)}</p>
        </div>
      </section>

      <div className={styles.printBody}>
        <table className={styles.printTable}>
          <thead>
            <tr>
              <th scope="col">ITEM</th>
              <th scope="col" className={styles.printNum}>{bill.booking.manual_walk_in ? "STAY" : "QTY"}</th>
              <th scope="col" className={styles.printNum}>UNIT PRICE</th>
              <th scope="col" className={styles.printNum}>TOTAL</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                {bill.booking.room_title || "Room stay"}
                {((bill.assignedRoomNumbers?.length ? bill.assignedRoomNumbers : bill.booking.assigned_room_numbers) ?? []).length > 0 && (
                  <> · Room No. {(bill.assignedRoomNumbers?.length ? bill.assignedRoomNumbers : bill.booking.assigned_room_numbers)!.join(", ")}</>
                )}
              </td>
              <td className={styles.printNum}>{quantity}{bill.booking.manual_walk_in ? (quantity === 1 ? " day" : " days") : ""}</td>
              <td className={styles.printNum}>{money(roomUnitPrice)}</td>
              <td className={styles.printNum}>{money(bill.roomAmount)}{agreedAmount && <small style={{ display: "block" }}>Agreed stay total</small>}</td>
            </tr>
            {bill.charges.map((charge) => (
              <tr key={charge.id}>
                <td>{charge.description}</td>
                <td className={styles.printNum}>1</td>
                <td className={styles.printNum}>{money(charge.amount)}</td>
                <td className={styles.printNum}>{money(charge.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className={styles.printTotalsWrap}>
          <div className={styles.printTotals}>
            <div className={styles.printTotalRow}>
              <span className={styles.printTotalLabel}>SUBTOTAL</span>
              <span>{money(bill.subtotal)}</span>
            </div>
            <div className={styles.printTotalRow}>
              <span>CGST</span>
              <span>{money(bill.tax?.cgst ?? null)}</span>
            </div>
            <div className={styles.printTotalRow}>
              <span>SGST</span>
              <span>{money(bill.tax?.sgst ?? null)}</span>
            </div>
            {bill.booking.manual_walk_in && <div className={styles.printTotalRow}>
              <span>Total GST</span>
              <span>{money(bill.tax?.total ?? null)}</span>
            </div>}
            <div className={`${styles.printTotalRow} ${styles.printGrandTotal}`}>
              <span>Total</span>
              <span>{money(bill.total)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.printBottom}>
        <footer className={styles.printFooter}>
          <div>
            <p className={styles.printFooterTitle}>Payment Information</p>
            <p className={styles.printMetaText}>{paymentSummary}</p>
            {bill.booking.manual_walk_in && bill.payments.length > 0 && <p className={styles.printMetaText}>{[...new Set(bill.payments.filter((payment) => payment.mode && !payment.refundOf).map((payment) => payment.mode))].join(", ")}</p>}
            <p className={styles.printMetaText}>Place of supply: Bihar (10)</p>
            <p className={styles.printGuestSignature}>Guest Signature</p>
          </div>
          <div className={styles.printMetaRight}>
            <p className={styles.printForLabel}>For</p>
            <p className={styles.printFooterTitle}>Kohinoor and sons pvt ltd</p>
          </div>
        </footer>

        <p className={styles.printThankYou}>Thank You! Visit Again</p>
      </div>
    </article>
  );
}

function BillPaymentHistory({ bill }: { bill: DraftBill }) {
  if (!bill.openingAmount && !bill.payments.length) return null;
  const refunded = new Set(bill.payments.flatMap((payment) => payment.refundOf ? [payment.refundOf] : []));
  return (
    <section className={styles.billSection} aria-labelledby="bill-history">
      <h3 id="bill-history">Payment history</h3>
      <div className={styles.scroll} tabIndex={0} role="region" aria-label="Payment history">
        <table className={styles.table}>
          <thead><tr><th scope="col">Payment</th><th scope="col">Reference</th><th scope="col">Amount</th></tr></thead>
          <tbody>
            {bill.openingAmount > 0 && <tr><td>Previously recorded</td><td>—</td><td>{money(bill.openingAmount)} <RefundPaymentForm bookingId={bill.booking.id} paymentId="opening" amount={bill.openingAmount} /></td></tr>}
            {bill.payments.map((payment) => (
              <tr key={payment.id}>
                <td>{payment.refundOf ? "Refund - " : ""}{payment.opening ? "Previously recorded" : payment.mode === "UPI" ? "UPI" : payment.mode === "CARD" ? "Card" : "Cash"}
                  {payment.recordedAt && <small>{paymentDate.format(new Date(payment.recordedAt))}</small>}
                </td>
                <td>{payment.reference ?? "—"}</td>
                <td>
                  {money(payment.amount)}
                  {!payment.refundOf && (refunded.has(payment.id) ? <small>Refunded</small> : <RefundPaymentForm bookingId={bill.booking.id} paymentId={payment.id} amount={payment.amount} />)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function DraftBillModal({ bill, closeHref }: { bill: DraftBill | null; closeHref: string }) {
  const canIssuePastInvoice = bill?.editable && bill.booking.status === "COMPLETED";
  const todayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const isOverstay = Boolean(bill && bill.booking.status === "CONFIRMED" && bill.booking.check_out < todayIst);
  const manualActiveStay = Boolean(bill?.editable && bill.canCheckOut && bill.booking.manual_walk_in);
  return (
    <BookingOverlay title={bill?.invoice ? "TAX INVOICE " + bill.invoice.number : "Draft bill"} closeHref={closeHref}
      className={overlayStyles.workflowModal}
      actions={bill && <PrintBill label={bill.invoice ? "Print Invoice" : "Print Draft Bill"}><PrintableBill bill={bill} /></PrintBill>}
      footer={bill && (canIssuePastInvoice || bill.canCheckOut) && (
        <div className={styles.billFooter}>
          {canIssuePastInvoice && (
            <div className={styles.billFinalize}>
              {bill.finalizeError && <p className={styles.notice}>{bill.finalizeError}</p>}
              <FinalizeBillForm bookingId={bill.booking.id} revision={bill.revision} blocked={Boolean(bill.finalizeError) || bill.checkoutBalance > 0} />
            </div>
          )}
          {bill.canCheckOut && (
            <div className={styles.billCheckout}>
              {manualActiveStay && <p>Review the final stay days and room charges before checkout.</p>}
              {bill.checkoutBalance > 0 && <p>Collect {money(bill.checkoutBalance)} before checkout.</p>}
              {bill.finalizeError && <p className={styles.notice}>{bill.finalizeError}</p>}
              <CheckoutButton bookingId={bill.booking.id} manualCheckout={Boolean(bill.booking.manual_walk_in)} savedCheckout={bill.booking.check_out_time ? bill.booking.check_out + "T" + bill.booking.check_out_time : undefined} disabled={bill.checkoutBalance > 0 || Boolean(bill.finalizeError)} />
            </div>
          )}
        </div>
      )}>
      {!bill ? <p role="alert">Draft bill could not be loaded. Reopen it to retry.</p> : (
        <section className={styles.page} aria-label={bill.invoice ? "Final invoice" : "Draft bill"}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.2fr)", alignItems: "start", gap: "8px 20px", marginBottom: 12, fontSize: "0.86rem", lineHeight: 1.45 }}>
            <div>
              <p className={styles.billReference} style={{ margin: 0 }}>{bill.booking.booking_number} · {bill.booking.guest_name}</p>
              {bill.booking.invoice_note && <p style={{ margin: 0, fontWeight: 500 }}>{bill.booking.invoice_note}</p>}
              <p style={{ margin: 0 }}>Check-in: {formatStayDateTime(bill.booking.check_in, bill.booking.check_in_time, bill.booking.arrived_at, invoiceDate)}</p>
              <p style={{ margin: 0 }}>{bill.booking.manual_walk_in && !bill.invoice ? "Expected check-out" : "Check-out"}: {formatStayDateTime(bill.booking.check_out, bill.booking.check_out_time, bill.booking.checked_out_at, invoiceDate)}</p>
              {bill.booking.status === "CANCELLED" && <p style={{ margin: 0 }}>Booking status: <span className={styles.cancelled}>Cancelled</span></p>}
            </div>
            {bill.invoice && bill.settings && (
              <div className={styles.recipient} style={{ margin: 0, textAlign: "right" }}>
                <h3 style={{ margin: 0 }}>{bill.settings.legal_name}</h3>
                <p style={{ margin: 0 }}>{bill.settings.billing_address} · GSTIN {bill.settings.gstin}</p>
                <p style={{ margin: 0 }}>Issued {invoiceDate.format(new Date(bill.invoice.issuedAt))} · Place of supply Bihar (10)</p>
              </div>
            )}
          </div>
          {!bill.settings && (
            <p className={styles.notice}>GST pending. Add approved rates in <Link className={styles.link} href="/settings#billing-settings">Billing Settings</Link>.</p>
          )}
          {isOverstay && bill && !bill.booking.manual_walk_in && (
            <div className={styles.notice} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span>Checkout date ({bill.booking.check_out}) has passed — is the guest still staying?</span>
              <form action={extendStayOneNight.bind(null, bill.booking.id)}>
                <button type="submit" className="button" style={{ padding: "4px 10px", fontSize: "0.78rem" }}>
                  +1 Night Extend
                </button>
              </form>
            </div>
          )}
          {isOverstay && manualActiveStay && <p className={styles.notice}>Expected checkout date has passed. Update the stay and charges if the guest is still staying.</p>}
          {!bill.editable && !bill.invoice && <p className={styles.notice}>This booking is closed for draft changes.</p>}
          <div className={styles.billColumns}>
            <section className={`${styles.billSection} ${styles.billSummary}`} aria-labelledby="bill-summary">
              <h3 id="bill-summary">Bill summary</h3>
              {manualActiveStay && <ActiveStayChargesForm key={bill.revision} bookingId={bill.booking.id} revision={bill.revision}
                expectedCheckout={bill.booking.check_out} stay={bill.booking.nights} roomRate={bill.booking.nightly_rate}
                roomTotal={bill.roomAmount / 100} gst={(bill.roomTax?.total ?? 0) / 100} />}
              <BillTotals bill={bill} />
              <p>{manualActiveStay ? "Current charges payment status" : "Booking payment status"}: {bill.paymentStatus === "PAID" ? "Paid" : "Pending"}</p>
              {bill.paymentLimit > 0 && (
                <BillPaymentForm key={bill.revision} bookingId={bill.booking.id} paymentId={randomUUID()}
                  maximum={bill.paymentLimit} suggested={manualActiveStay ? Math.max(0, bill.balance ?? 0) : bill.verifyUpi ? bill.settlementTarget - bill.received : bill.paymentLimit}
                  verifyUpi={bill.verifyUpi} />
              )}
            </section>
            <div className={styles.billSection}>
              <section className={styles.billSection} aria-labelledby="bill-charges">
                <h3 id="bill-charges">Charges</h3>
                <BillAmounts bill={bill} allowRemove={bill.editable} />
                {bill.editable ? (
                  <div className={styles.formsGrid}>
                    <ExtraChargeForm bookingId={bill.booking.id} firstChargeId={randomUUID()} />
                    <RecipientForm bookingId={bill.booking.id} recipient={bill.recipient} />
                  </div>
                ) : bill.recipient && <InvoiceRecipient recipient={bill.recipient} />}
              </section>
              <BillPaymentHistory bill={bill} />
            </div>
          </div>
        </section>
      )}
    </BookingOverlay>
  );
}
