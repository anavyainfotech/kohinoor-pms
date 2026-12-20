"use client";

import { useActionToast } from "@/components/action-toast";
import { useActionState } from "react";
import type { RoomSetting } from "@/lib/room-settings";
import { updateRoom } from "./actions";
import styles from "./rooms.module.css";

function Feedback({ state }: { state: { error?: string; message?: string } }) {
  if (state.error) return <p className={styles.error} role="alert">{state.error}</p>;
  if (state.message) return <p role="status">{state.message}</p>;
  return null;
}

export function RoomRow({ room }: { room: RoomSetting }) {
  const [state, action, pending] = useActionState(updateRoom, {});
  useActionToast(state);
  return (
    <li className={styles.roomRow}>
      <div className={styles.roomDetails}>
        <h3>{room.title}</h3>
      </div>
      <form action={action} className={styles.roomForm}>
        <input type="hidden" name="id" value={room.id} />
        <div className={styles.fields}>
          <label>
            {room.roomNumbers.length ? "Nightly rate (₹)" : "Rate (₹)"}
            <input name="price" type="number" min={0} max={10_000_000} required defaultValue={room.price} />
          </label>
          <label>
            Booking limit
            <input name="limit" type="number" min={0} max={room.roomNumbers.length || 1000} required defaultValue={room.bookingLimit} />
          </label>
        </div>
        <label className={styles.checkbox}>
          <input name="listed" type="checkbox" defaultChecked={room.listed} />
          Listed in website settings
        </label>
        <button className="button" type="submit" disabled={pending} aria-busy={pending}>{pending ? "Saving…" : "Save settings"}</button>
        <div className={styles.rowFeedback}><Feedback state={state} /></div>
      </form>
    </li>
  );
}
