"use client";

import Link from "next/link";
import { LoadingIndicator } from "@/components/loading-indicator";
import { useLoadingNavigation } from "@/components/use-loading-navigation";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "./reservations.module.css";

const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function WeekDatePicker({ start, today, first, last }: {
  start: string;
  today: string;
  first: string;
  last: string;
}) {
  const [month, setMonth] = useState(start.slice(0, 7));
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

  function moveMonth(offset: number) {
    const nextMonth = new Date(Date.UTC(year, monthIndex + offset, 1));
    setMonth(nextMonth.toISOString().slice(0, 7));
  }

  return (
    <details ref={dropdown} className={styles.datePicker} onKeyDown={(event) => {
      if (event.key === "Escape" && dropdown.current?.open) {
        event.preventDefault();
        dropdown.current.open = false;
        trigger.current?.focus();
      }
    }}>
      <summary ref={trigger} className={styles.dateTrigger} aria-label={"Week starting " + shortDate.format(new Date(start))}>
        <CalendarDays size={16} aria-hidden="true" />
        {shortDate.format(new Date(start))}
        {pending ? <LoadingIndicator label="Loading week…" inline /> : <ChevronDown size={14} aria-hidden="true" />}
      </summary>
      <div className={styles.datePopover} aria-label="Choose a week start date">
        <div className={styles.monthHeading}>
          <button type="button" onClick={() => moveMonth(-1)} disabled={month <= first.slice(0, 7)} aria-label="Previous month">
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          <strong aria-live="polite">{monthLabel.format(date)}</strong>
          <button type="button" onClick={() => moveMonth(1)} disabled={month >= last.slice(0, 7)} aria-label="Next month">
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.dateGrid}>
          {weekdays.map((day) => <span key={day}>{day}</span>)}
          {Array.from({ length: offset }, (_, index) => <span key={"empty-" + index} aria-hidden="true" />)}
          {Array.from({ length: days }, (_, index) => {
            const number = index + 1;
            const day = month + "-" + String(number).padStart(2, "0");
            if (day < first || day > last) return <span key={day}>{number}</span>;
            return (
              <Link key={day} href={"/reservations?start=" + day} prefetch={false} scroll={false}
                aria-label={shortDate.format(new Date(day))} aria-current={day === start ? "date" : undefined}
                data-today={day === today || undefined} onNavigate={(event) => {
                  event.preventDefault();
                  navigate("/reservations?start=" + day, { scroll: false });
                  if (dropdown.current) dropdown.current.open = false;
                  trigger.current?.focus();
                }}>
                {number}
              </Link>
            );
          })}
        </div>
      </div>
    </details>
  );
}
