"use client";

import { useActionState } from "react";
import { LoadingIndicator } from "@/components/loading-indicator";
import { useActionToast } from "@/components/action-toast";
import type { HousekeepingRoom, HousekeepingStatus } from "@/lib/housekeeping";
import { updateHousekeepingStatus } from "./actions";
import styles from "./housekeeping.module.css";

const statuses: { value: HousekeepingStatus; label: string }[] = [
  { value: "CLEAN", label: "Clean" },
  { value: "DIRTY", label: "Dirty" },
  { value: "INSPECTED", label: "Inspected" },
];

export function HousekeepingStatusForm({ room }: { room: HousekeepingRoom }) {
  const [state, submit, pending] = useActionState(updateHousekeepingStatus, {});
  useActionToast(state);

  return (
    <form action={submit} className={styles.actions}>
      <input type="hidden" name="roomId" value={room.room_id} />
      <input type="hidden" name="roomNumber" value={room.room_number} />
      {statuses.map(({ label, value }) => (
        <button key={value} type="submit" name="status" value={value}
          disabled={pending || (room.status === value && !(value === "DIRTY" && room.auto_clean_pending))}
          className={room.status === value ? styles.actionBtnActive : styles.actionBtn}>
          {value === "DIRTY" && room.auto_clean_pending ? "Keep dirty" : label}
        </button>
      ))}
      {pending && <LoadingIndicator label="Updating room…" inline />}
      {state.error && <small role="alert">{state.error}</small>}
    </form>
  );
}
