import { PendingSubmit } from "@/components/pending-submit";
import type { OtaFeedConfig } from "@/lib/ota-sync";
import { saveOtaFeedAction, syncOtaNowAction } from "./ota-actions";
import styles from "../billing/billing.module.css";

const ROOM_LABELS: Record<string, string> = {
  "room-super-deluxe-ac": "Super Deluxe AC Room",
  "room-deluxe-double-ac": "Deluxe Double AC Room",
  "room-standard-double-ac": "Standard Double AC Room",
  "room-standard-single-ac": "Standard Single AC Room",
  "room-double-bed-non-ac": "Double Bed Non-AC Room",
  "room-single-bed-non-ac": "Single Bed Non-AC Room",
};

export function OtaSyncPanel({ feeds }: { feeds: OtaFeedConfig[] }) {
  return (
    <>
      <h2 style={{ marginTop: 32 }}>OTA Sync — Booking.com, Airbnb, MMT, Goibibo, Agoda (iCal + Email)</h2>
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
                      style={{ minWidth: 260 }}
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
    </>
  );
}
