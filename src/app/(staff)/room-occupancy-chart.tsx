import Link from "next/link";
import type { DeskOccupancy } from "@/lib/front-desk";
import styles from "./front-desk.module.css";

const labels = [
  { key: "booked", label: "Booked", color: styles.booked },
  { key: "held", label: "Held", color: styles.held },
  { key: "blocked", label: "Blocked", color: styles.blocked },
  { key: "available", label: "Available", color: styles.available },
] as const;

const weekDay = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export function RoomOccupancyChart({ days }: { days: DeskOccupancy[] }) {
  const scale = Math.max(0, ...days.map((day) => labels.reduce((total, item) => total + day[item.key], 0)));

  return (
    <section className={styles.panel} aria-labelledby="room-occupancy">
      <div className={styles.occupancyHeader}>
        <h2 id="room-occupancy">7-day room occupancy</h2>
        <ul className={styles.occupancyLegend} aria-label="Room status legend">
          {labels.map(({ key, label, color }) => <li key={key}><span className={color} aria-hidden="true" />{label}</li>)}
        </ul>
      </div>
      {scale === 0 ? <p className={styles.empty}>No listed room inventory for these dates.</p> : (
        <div className={styles.occupancyGrid}>
          {days.map((day, index) => {
            const date = new Date(day.day);
            const counts = labels.map(({ key, label }) => day[key] + " " + label.toLowerCase()).join(", ");
            const label = (index === 0 ? "Today, " : weekDay.format(date) + " ") + shortDate.format(date);
            const detail = label + ": " + counts;
            return (
              <Link key={day.day} href={"/reservations?start=" + day.day} className={styles.occupancyDay}
                prefetch={false} title={detail} aria-label={detail + ". Open room calendar."}>
                <div className={styles.occupancyBar} aria-hidden="true">
                  {labels.map(({ key, color }) => day[key] > 0 && (
                    <span key={key} className={color} style={{ height: (day[key] / scale) * 100 + "%" }} />
                  ))}
                </div>
                <time dateTime={day.day}><strong>{index === 0 ? "Today" : weekDay.format(date)}</strong><small>{shortDate.format(date)}</small></time>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
