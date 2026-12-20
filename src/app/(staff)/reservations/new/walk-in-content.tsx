import { randomBytes } from "node:crypto";
import { getRoomSettings } from "@/lib/room-settings";
import { shiftDay } from "../data";
import { WalkInForm } from "./walk-in-form";

export async function WalkInContent({ today, cancelHref, returnTo }: { today: string; cancelHref: string; returnTo?: "desk" }) {
  const settings = await getRoomSettings().catch(() => null);
  const options = settings?.rooms
    .filter((room) => room.listed && room.roomNumbers.length > 0 && room.bookingLimit > 0)
    .map((room) => ({
      value: room.id,
      label: room.title,
      price: Number(room.price),
      capacity: Math.min(room.bookingLimit, room.roomNumbers.length),
    }));

  const arrivalDefault = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(new Date()).replace(" ", "T");

  return options?.length
    ? <WalkInForm options={options} today={today} tomorrow={shiftDay(today, 1)} arrivalDefault={arrivalDefault} requestId={randomBytes(16).toString("hex")}
        cancelHref={cancelHref} returnTo={returnTo} />
    : <p role="alert">{settings ? "No room types are open for booking." : "Room types could not be loaded. Reopen this form to retry."}</p>;
}
