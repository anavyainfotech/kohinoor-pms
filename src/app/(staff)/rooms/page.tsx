import { requireAdmin } from "@/lib/auth";
import { getPhysicalRooms } from "@/lib/physical-rooms";
import { PhysicalRoomCard } from "./physical-room-card";
import styles from "./physical-rooms.module.css";

export default async function RoomsPage() {
  await requireAdmin();
  const rooms = await getPhysicalRooms().catch(() => null);
  if (!rooms) return <p role="alert">Rooms could not be loaded. Refresh the page to retry.</p>;

  const floors = [
    { name: "First floor", rooms: rooms.filter((room) => room.number.startsWith("1")) },
    { name: "Second floor", rooms: rooms.filter((room) => room.number.startsWith("2")) },
  ];

  return (
    <div className={styles.floors}>
      {floors.map(({ name, rooms }) => (
        <section key={name} aria-label={name}>
          <h2>{name}</h2>
          <ul className={styles.grid}>
            {rooms.map((room) => <PhysicalRoomCard key={room.number} room={room} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}
