"use client";

import { CheckCircle2, CircleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "./action-toast.module.css";

type ActionFeedback = { error?: string; message?: string };
type Notice = { message: string; error: boolean };
const eventName = "pms:action-feedback";

export function showActionToast(state: ActionFeedback) {
  const message = state.error || state.message;
  if (message) window.dispatchEvent(new CustomEvent<Notice>(eventName, { detail: { message, error: Boolean(state.error) } }));
}

export function useActionToast(state: ActionFeedback) {
  const lastState = useRef<ActionFeedback | null>(null);
  useEffect(() => {
    if (lastState.current === state) return;
    lastState.current = state;
    showActionToast(state);
  }, [state]);
}

export function BookingSavedToast({ reference }: { reference: string }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("saved") !== reference) return;
    const timer = window.setTimeout(() => {
      const current = new URL(window.location.href);
      if (current.searchParams.get("saved") !== reference) return;
      showActionToast({ message: "Booking saved (" + reference + ")" });
      current.searchParams.delete("saved");
      window.history.replaceState(null, "", current);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [reference]);
  return null;
}

export function ActionToast() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const anchor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = anchor.current;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    function receive(event: Event) {
      clearTimeout(timeout);
      setNotice((event as CustomEvent<Notice>).detail);
      if (node?.showPopover) {
        if (node.matches(":popover-open")) node.hidePopover();
        node.showPopover();
      }
      timeout = setTimeout(() => {
        if (node?.hidePopover && node.matches(":popover-open")) node.hidePopover();
        setNotice(null);
      }, 4500);
    }
    window.addEventListener(eventName, receive);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener(eventName, receive);
    };
  }, []);

  return (
    <div ref={anchor} popover="manual" className={styles.root} role="status" aria-live="polite">
      {notice && (
        <div className={notice.error ? styles.error : styles.success}>
          {notice.error ? <CircleAlert size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
          <span>{notice.message}</span>
        </div>
      )}
    </div>
  );
}
