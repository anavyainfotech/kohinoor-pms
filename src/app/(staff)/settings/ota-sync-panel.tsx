import { PendingSubmit } from "@/components/pending-submit";
import type { OtaFeedConfig } from "@/lib/ota-sync";
import { saveOtaFeedAction, saveUpiIdAction, syncOtaNowAction } from "./ota-actions";
import styles from "../billing/billing.module.css";

const ROOM_LABELS: Record<string, string> = {
  "room-super-deluxe-ac": "Super Deluxe AC Room",
  "room-deluxe-double-ac": "Deluxe Double AC Room",
  "room-standard-double-ac": "Standard Double AC Room",
  "room-standard-single-ac": "Standard Single AC Room",
  "room-double-bed-non-ac": "Double Bed Non-AC Room",
  "room-single-bed-non-ac": "Single Bed Non-AC Room",
};

export function OtaSyncPanel({ feeds, upiId = "" }: { feeds: OtaFeedConfig[]; upiId?: string }) {
  return (
    <div style={{ fontSize: "0.85rem" }}>
      <h2 style={{ marginTop: 28, fontSize: "1.1rem" }}>Payment Method (UPI QR)</h2>
      <form action={saveUpiIdAction} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 16 }}>
        <input
          type="text"
          name="upiId"
          defaultValue={upiId}
          placeholder="e.g. kohinoor@upi"
          style={{ minWidth: 260, padding: "6px 10px", fontSize: "0.85rem", borderRadius: 6, border: "1px solid #d6d3d1" }}
        />
        <PendingSubmit>Save UPI ID</PendingSubmit>
      </form>

      <h2 style={{ marginTop: 28, fontSize: "1.1rem" }}>OTA Sync — Booking.com, Airbnb, MMT, Goibibo, Agoda (iCal + Email)</h2>
      <p style={{ marginBottom: 12, opacity: 0.8 }}>
        Export URL ko kisi bhi OTA (Booking.com, Airbnb, MakeMyTrip, Goibibo, Agoda) ke <strong>Import Calendar</strong>{" "}
        mein paste karein, aur OTA ka <strong>Export iCal URL</strong> neeche save karein. Sabhi OTA email confirmations
        ke liye webhook: <code>/api/ota/email-webhook</code>
      </p>

      <form action={syncOtaNowAction} style={{ marginBottom: 16 }}>
        <PendingSubmit>Sync All iCal Feeds Now</PendingSubmit>
      </form>

      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Room Category</th>
              <th scope="col">PMS Export URL (for Booking.com)</th>
              <th scope="col">Booking.com Import iCal URL</th>
              <th scope="col">Last Sync</th>
            </tr>
          </thead>
          <tbody>
            {feeds.map((feed) => (
              <tr key={feed.room_id}>
                <td>{ROOM_LABELS[feed.room_id] ?? feed.room_id}</td>
                <td>
                  <code>/api/ical/{feed.room_id}</code>
                </td>
                <td>
                  <form action={saveOtaFeedAction} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input type="hidden" name="roomId" value={feed.room_id} />
                    <input
                      type="url"
                      name="icalUrl"
                      defaultValue={feed.ical_import_url ?? ""}
                      placeholder="https://ical.booking.com/v1/export?t=..."
                      style={{ minWidth: 240, padding: "6px 10px", fontSize: "0.85rem", borderRadius: 6, border: "1px solid #d6d3d1" }}
                    />
                    <PendingSubmit>Save</PendingSubmit>
                  </form>
                </td>
                <td>
                  {feed.last_synced_at
                    ? `${feed.last_sync_status ?? "OK"} (${feed.last_sync_count} events)`
                    : "Never"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
