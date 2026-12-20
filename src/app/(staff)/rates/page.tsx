import { requireAdmin } from "@/lib/auth";
import { getRoomSettings } from "@/lib/room-settings";
import { RoomRow } from "./room-forms";
import styles from "./rooms.module.css";

export default async function RatesPage() {
  await requireAdmin();
  const data = await getRoomSettings().catch(() => null);
  if (!data) return <p role="alert">Rooms and rates could not be loaded. Refresh the page to retry.</p>;

  const { rooms } = data;
  const bookable = rooms.filter((room) => room.roomNumbers.length > 0);
  const other = rooms.filter((room) => room.roomNumbers.length === 0);

  return (
    <div className={styles.workspace}>
      <section aria-labelledby="categories">
        <h2 id="categories">Room categories</h2>
        <p>{bookable.length} categories · {bookable.reduce((count, room) => count + room.roomNumbers.length, 0)} physical rooms</p>
        <ul className={styles.roomList}>
          {bookable.map((room) => <RoomRow key={room.id} room={room} />)}
        </ul>
        {bookable.length === 0 && <p>No bookable room categories found.</p>}
      </section>

      {other.length > 0 && (
        <section className={styles.section} aria-labelledby="other-categories">
          <h2 id="other-categories">Other categories</h2>
          <p>These categories have no room assignments in the website booking map.</p>
          <ul className={styles.roomList}>
            {other.map((room) => <RoomRow key={room.id} room={room} />)}
          </ul>
        </section>
      )}
    </div>
  );
}
