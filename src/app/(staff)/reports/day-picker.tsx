"use client";

import Link from "next/link";
import { LoadingIndicator } from "@/components/loading-indicator";
import { useLoadingNavigation } from "@/components/use-loading-navigation";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "../reservations/reservations.module.css";

const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function DayPicker({ day }: { day: string }) {
  const [month, setMonth] = useState(day.slice(0, 7));
  const { pending, navigate } = useLoadingNavigation();
  const dropdown = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const date = new Date(month + "-01");
  const year = date.getUTCFullYear();
  const monthIndex = date.getUTCMonth();
  const offset = (date.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      const panel = dropdown.current;
      if (panel?.open && event.target instanceof Node && !panel.contains(event.target)) panel.open = false;
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  function moveMonth(delta: number) {
    const nextMonth = new Date(Date.UTC(year, monthIndex + delta, 1));
    setMonth(nextMonth.toISOString().slice(0, 7));
  }

  return (
    <details
      ref={dropdown}
      className={styles.datePicker}
      onKeyDown={(event) => {
        if (event.key === "Escape" && dropdown.current?.open) {
          event.preventDefault();
          dropdown.current.open = false;
          trigger.current?.focus();
        }
      }}
    >
      <summary ref={trigger} className={styles.dateTrigger} aria-label={"Date " + shortDate.format(new Date(day))}>
        <CalendarDays size={16} aria-hidden="true" />
        {shortDate.format(new Date(day))}
        {pending ? <LoadingIndicator label="Loading date…" inline /> : <ChevronDown size={14} aria-hidden="true" />}
      </summary>
      <div className={styles.datePopover} aria-label="Choose a date">
        <div className={styles.monthHeading}>
          <button type="button" onClick={() => moveMonth(-1)} aria-label="Previous month">
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          <strong aria-live="polite">{monthLabel.format(date)}</strong>
          <button type="button" onClick={() => moveMonth(1)} aria-label="Next month">
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
        <div
          aria-hidden="true"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
            gap: 4,
            marginTop: 8,
            textAlign: "center",
            fontSize: ".72rem",
            color: "#57534e",
          }}
        >
          {weekdays.map((w) => <span key={w}>{w}</span>)}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
            gap: 4,
            marginTop: 4,
          }}
        >
          {Array.from({ length: offset }, (_, i) => <span key={"pad-" + i} />)}
          {Array.from({ length: days }, (_, i) => {
            const value = `${month}-${String(i + 1).padStart(2, "0")}`;
            const selected = value === day;
            return (
              <Link
                key={value}
                href={"/reports?view=daily&day=" + value}
                aria-current={selected ? "date" : undefined}
                style={{
                  padding: "6px 0",
                  borderRadius: 8,
                  textAlign: "center",
                  fontSize: ".8rem",
                  background: selected ? "var(--pms-blue)" : "transparent",
                  color: selected ? "#fff" : "var(--pms-ink)",
                  textDecoration: "none",
                }}
                onNavigate={(event) => {
                  event.preventDefault();
                  navigate("/reports?view=daily&day=" + value);
                  if (dropdown.current) dropdown.current.open = false;
                }}
              >
                {i + 1}
              </Link>
            );
          })}
        </div>
      </div>
    </details>
  );
}
