import { randomBytes } from "node:crypto";
import { getRoomSettings } from "@/lib/room-settings";
import { WalkInForm } from "./walk-in-form";

export async function WalkInContent({ cancelHref }: { cancelHref: string }) {
  const settings = await getRoomSettings().catch(() => null);
  const options = settings?.rooms
    .filter((room) => room.roomNumbers.length > 0)
    .map((room) => ({ value: room.id, label: room.title, numbers: [...room.roomNumbers] }));

  return options?.length
    ? <WalkInForm options={options} requestId={randomBytes(16).toString("hex")} cancelHref={cancelHref} />
    : <p role="alert">{settings ? "No room types are configured." : "Room types could not be loaded. Reopen this form to retry."}</p>;
}
