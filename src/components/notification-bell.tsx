"use client";

import { LinkPending } from "@/components/link-pending";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { markNotificationsRead } from "@/app/notification-actions";
import { showActionToast } from "./action-toast";
import { LoadingIndicator } from "./loading-indicator";
import styles from "@/app/topbar.module.css";

const labels = {
  WEBSITE_BOOKING: "New website booking",
  CANCELLATION: "Booking cancelled",
  UPI_PENDING: "UPI payment to verify",
};

type Notification = {
  id: string;
  bookingId: string;
  reference: string;
  kind: keyof typeof labels;
  createdAt: string;
  throughId: string;
};

const timestamp = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

export function NotificationBell() {
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [marking, setMarking] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);
  const requestId = useRef(0);
  const writingReadStatus = useRef(false);
  const unread = notifications ?? [];
  const throughId = unread[0]?.throughId;

  const refresh = useCallback(async () => {
    if (writingReadStatus.current) return;
    const id = ++requestId.current;
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) throw new Error("Notifications unavailable");
      const data: { notifications: Notification[] } = await response.json();
      if (requestId.current === id) {
        setNotifications(data.notifications);
        setUnavailable(false);
      }
    } catch {
      if (requestId.current === id) setUnavailable(true);
    }
  }, []);

  useEffect(() => {
    const refreshWhenVisible = () => { if (!document.hidden) void refresh(); };
    refreshWhenVisible();
    const timer = window.setInterval(refreshWhenVisible, 30_000);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      requestId.current += 1;
    };
  }, [refresh]);

  async function markRead(selection: { id: string } | { throughId: string }) {
    if (writingReadStatus.current) return;
    writingReadStatus.current = true;
    setMarking(true);
    requestId.current += 1;
    try {
      const result = await markNotificationsRead(selection);
      if (result.error) {
        showActionToast({ error: result.error });
        return;
      }
      setNotifications((current) => current?.filter(({ id }) =>
        "id" in selection ? id !== selection.id : BigInt(id) > BigInt(selection.throughId),
      ) ?? null);
    } catch {
      showActionToast({ error: "Could not mark notifications read." });
    } finally {
      writingReadStatus.current = false;
      setMarking(false);
      void refresh();
    }
  }

  return (
    <details ref={menu} className={styles.menu}
      onToggle={(event) => { if (event.currentTarget.open) void refresh(); }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !event.currentTarget.open) return;
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }}>
      <summary className={styles.button} aria-label={unread.length ? `Notifications, ${unread.length} unread` : "Notifications"}>
        <Bell size={19} aria-hidden="true" />
        {unread.length > 0 && <span className={styles.unreadBadge} aria-hidden="true">{unread.length}</span>}
      </summary>
      <section className={styles.popover + " " + styles.notifications} aria-label="Notifications">
        <div className={styles.notificationsHeader}>
          <h2>Notifications</h2>
          {throughId &&
            <button type="button" disabled={marking} onClick={() => void markRead({ throughId })} aria-busy={marking}>Mark all read</button>}
        </div>
        {unavailable && <p role="status">Notifications could not load. <button type="button" onClick={() => void refresh()}>Retry</button></p>}
        {!notifications && !unavailable && <LoadingIndicator label="Loading notifications…" inline />}
        {notifications?.length === 0 && !unavailable && <p>You&apos;re all caught up.</p>}
        {Boolean(notifications?.length) && (
          <ul className={styles.notificationsList}>
            {notifications?.map((notification) => {
              const id = encodeURIComponent(notification.bookingId);
              return (
                <li key={notification.id}>
                  <Link href={notification.kind === "UPI_PENDING" ? "/?bill=" + id : "/?booking=" + id}
                    className={styles.unreadNotification}
                    onClick={() => {
                      void markRead({ id: notification.id });
                      if (menu.current) menu.current.open = false;
                    }}>
                    <strong>{labels[notification.kind]}</strong>
                    <small>{notification.reference} · {timestamp.format(new Date(notification.createdAt))}</small>
                    <LinkPending />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </details>
  );
}
