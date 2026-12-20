import { requireAdmin } from "@/lib/auth";
import { getRoomSettings } from "@/lib/room-settings";
import { BlockForm, RemoveBlock } from "./block-forms";
import styles from "./maintenance.module.css";

export default async function MaintenancePage() {
  await requireAdmin();
  const data = await getRoomSettings().catch(() => null);
  if (!data) return <p role="alert">Blocked dates could not be loaded. Refresh the page to retry.</p>;

  const { rooms, blocks } = data;
  const bookable = rooms.filter((room) => room.roomNumbers.length > 0);

  return (
    <section className={styles.workspace} aria-labelledby="blocks">
      <h2 id="blocks">Blocked dates &amp; room outages</h2>
      <p>Schedule a category closure or a room outage. The block ends on the reopen date.</p>
      {bookable.length > 0 && <BlockForm rooms={bookable} />}
      {blocks.length === 0 ? <p>No blocked dates.</p> : (
        <ul className={styles.blockList}>
          {blocks.map((block) => (
            <li key={block.id}>
              <div>
                <strong>{block.room_number ? "Room " + block.room_number + " · " : ""}{block.title}</strong>
                <p>{block.start_date} to {block.end_date}{block.reason && " · " + block.reason}</p>
              </div>
              <RemoveBlock id={block.id} physical={Boolean(block.room_number)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
