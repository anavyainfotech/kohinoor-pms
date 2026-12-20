"use client";

import { useActionToast } from "@/components/action-toast";
import { useActionState, useState } from "react";
import type { RoomSetting } from "@/lib/room-settings";
import { Dropdown } from "@/components/dropdown";
import { createBlock, deleteBlock } from "./actions";
import styles from "./maintenance.module.css";

function Feedback({ state }: { state: { error?: string; message?: string } }) {
  if (state.error) return <p className={styles.error} role="alert">{state.error}</p>;
  if (state.message) return <p role="status">{state.message}</p>;
  return null;
}

export function BlockForm({ rooms }: { rooms: RoomSetting[] }) {
  const [state, action, pending] = useActionState(createBlock, {});
  useActionToast(state);
  const [roomId, setRoomId] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const category = rooms.find((room) => room.id === roomId);

  return (
    <form action={action} className={styles.blockForm}>
      <div className={styles.dropdownField}>
        <span>Room category</span>
        <Dropdown
          name="roomId"
          label="Room category"
          placeholder="Select category"
          value={roomId}
          options={rooms.map(({ id, title }) => ({ value: id, label: title }))}
          onChange={(value) => {
            setRoomId(value);
            setRoomNumber("");
          }}
          disabled={pending}
        />
      </div>
      <div className={styles.dropdownField}>
        <span>Applies to</span>
        <Dropdown
          key={roomId}
          name="roomNumber"
          label="Applies to"
          value={roomNumber}
          options={[
            { value: "", label: "Whole category" },
            ...(category?.roomNumbers.map((number) => ({ value: number, label: "Room " + number })) ?? []),
          ]}
          onChange={setRoomNumber}
          disabled={!roomId || pending}
        />
      </div>
      <label>From date<input type="date" name="start" required /></label>
      <label>Reopen date<input type="date" name="end" required /></label>
      <label>Reason (optional)<input type="text" name="reason" maxLength={200} /></label>
      <div className={styles.blockActions}>
        <button className="button" type="submit" disabled={pending || !roomId} aria-busy={pending}>{pending ? "Blocking…" : "Block dates"}</button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function RemoveBlock({ id, physical }: { id: string; physical: boolean }) {
  const [state, action, pending] = useActionState(deleteBlock, {});
  useActionToast(state);

  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={physical ? "outage" : "category"} />
      <button className={styles.remove} type="submit" disabled={pending} aria-busy={pending}>{pending ? "Removing…" : "Remove block"}</button>
      <Feedback state={state} />
    </form>
  );
}
