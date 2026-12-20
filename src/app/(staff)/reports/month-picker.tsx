"use client";

import Link from "next/link";
import { LoadingIndicator } from "@/components/loading-indicator";
import { useLoadingNavigation } from "@/components/use-loading-navigation";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "../reservations/reservations.module.css";

const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function MonthPicker({ month }: { month: string }) {
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const { pending, navigate } = useLoadingNavigation();
  const dropdown = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const activeDate = new Date(month + "-01");

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      const panel = dropdown.current;
      if (panel?.open && event.target instanceof Node && !panel.contains(event.target)) panel.open = false;
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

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
      <summary ref={trigger} className={styles.dateTrigger} aria-label={"Month " + monthLabel.format(activeDate)}>
        <CalendarDays size={16} aria-hidden="true" />
        {monthLabel.format(activeDate)}
        {pending ? <LoadingIndicator label="Loading month…" inline /> : <ChevronDown size={14} aria-hidden="true" />}
      </summary>
      <div className={styles.datePopover} aria-label="Choose a month">
        <div className={styles.monthHeading}>
          <button type="button" onClick={() => setYear((y) => y - 1)} aria-label="Previous year">
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          <strong aria-live="polite">{year}</strong>
          <button type="button" onClick={() => setYear((y) => y + 1)} aria-label="Next year">
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6, marginTop: 8 }}>
          {shortMonths.map((label, idx) => {
            const value = `${year}-${String(idx + 1).padStart(2, "0")}`;
            const selected = value === month;
            return (
              <Link
                key={value}
                href={"/reports?view=gst&month=" + value}
                onNavigate={(event) => {
                  event.preventDefault();
                  navigate("/reports?view=gst&month=" + value);
                  if (dropdown.current) dropdown.current.open = false;
                }}
                style={{
                  padding: "6px 8px",
                  borderRadius: 8,
                  textAlign: "center",
                  fontSize: ".8rem",
                  background: selected ? "var(--pms-blue)" : "#f5f5f4",
                  color: selected ? "#fff" : "var(--pms-ink)",
                  textDecoration: "none",
                }}
              >
                {label}
              </Link>
            );
          })}
        </div>
      </div>
    </details>
  );
}
