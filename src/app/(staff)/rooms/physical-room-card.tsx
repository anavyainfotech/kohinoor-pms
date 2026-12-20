"use client";

import { useActionToast } from "@/components/action-toast";
import { BedDouble } from "lucide-react";
import { useActionState, useState } from "react";
import type { PhysicalRoom, RoomStatus } from "@/lib/physical-rooms";
import { Dropdown } from "@/components/dropdown";
import { updatePhysicalRoom } from "./actions";
import styles from "./physical-rooms.module.css";

const labels: Record<RoomStatus, string> = {
  active: "Active",
  inactive: "Inactive",
  maintenance: "Maintenance",
};

const statusOptions = Object.entries(labels).map(([value, label]) => ({ value, label }));

export function PhysicalRoomCard({ room }: { room: PhysicalRoom }) {
  const [state, action, pending] = useActionState(updatePhysicalRoom, {});
  useActionToast(state);
  const [selected, setSelected] = useState(room.status);

  return (
    <li className={styles.card}>
      <div className={styles.cardHeading}>
        <div className={styles.roomNumber}>
          <BedDouble size={16} aria-hidden="true" />
          <h3>Room {room.number}</h3>
        </div>
        <span className={styles.badge} data-status={room.effectiveStatus}>{labels[room.effectiveStatus]}</span>
      </div>
      <p className={styles.category}>{room.category}</p>
      {room.scheduledUntil && <p className={styles.scheduled}>Outage until {room.scheduledUntil}</p>}
      <form action={action} className={styles.form}>
        <input type="hidden" name="category" value={room.categoryId} />
        <input type="hidden" name="number" value={room.number} />
        <Dropdown
          label={"Status for room " + room.number}
          name="status"
          value={selected}
          onChange={(value) => setSelected(value as RoomStatus)}
          options={statusOptions}
          disabled={pending}
        />
        <button className="button" disabled={pending || selected === room.status} type="submit" aria-busy={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
      </form>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      {state.message && <p role="status">{state.message}</p>}
    </li>
  );
}
