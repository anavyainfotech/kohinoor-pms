import { requireAdmin } from "@/lib/auth";
import { listHousekeepingRooms, type HousekeepingStatus } from "@/lib/housekeeping";
import { ReservationsRefresh } from "../reservations/reservations-refresh";
import { HousekeepingStatusForm } from "./status-form";
import styles from "./housekeeping.module.css";

function badgeClass(status: HousekeepingStatus) {
  if (status === "DIRTY") return styles.badgeDirty;
  if (status === "INSPECTED") return styles.badgeInspected;
  return styles.badgeClean;
}

export default async function HousekeepingPage() {
  await requireAdmin();
  const rooms = await listHousekeepingRooms().catch((error: unknown) => {
    console.error("Could not load housekeeping rooms", error);
    return null;
  });

  if (!rooms) {
    return (
      <section className={styles.page} aria-label="Housekeeping">
        <p role="alert">Housekeeping could not be loaded. Refresh to retry.</p>
      </section>
    );
  }

  const cleanCount = rooms.filter((r) => r.status === "CLEAN").length;
  const dirtyCount = rooms.filter((r) => r.status === "DIRTY").length;
  const inspectedCount = rooms.filter((r) => r.status === "INSPECTED").length;

  return (
    <section className={styles.page} aria-label="Housekeeping">
      <div className={styles.metrics}>
        <div className={styles.metric}>
          <small>Total rooms</small>
          <strong>{rooms.length}</strong>
        </div>
        <div className={styles.metric}>
          <small>Clean</small>
          <strong>{cleanCount}</strong>
        </div>
        <div className={styles.metric}>
          <small>Dirty</small>
          <strong>{dirtyCount}</strong>
        </div>
        <div className={styles.metric}>
          <small>Inspected</small>
          <strong>{inspectedCount}</strong>
        </div>
      </div>
      {rooms.some((room) => room.auto_clean_pending) && <div><ReservationsRefresh /></div>}

      {rooms.length === 0 ? (
        <p>No rooms configured.</p>
      ) : (
        <div className={styles.scroll} tabIndex={0} role="region" aria-label="Room housekeeping status">
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Room</th>
                <th scope="col">Category</th>
                <th scope="col">Occupancy</th>
                <th scope="col">Status</th>
                <th scope="col">Mark as</th>
              </tr>
            </thead>
            <tbody>
              {rooms.map((room) => (
                <tr key={room.room_id + "-" + room.room_number}>
                  <td><strong>{room.room_number}</strong></td>
                  <td>{room.room_title}</td>
                  <td>{room.occupied ? "Occupied" : "Vacant"}</td>
                  <td><span className={badgeClass(room.status)}>{room.status}</span></td>
                  <td>
                    <HousekeepingStatusForm room={room} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
