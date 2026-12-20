"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type ReactNode } from "react";
import styles from "./booking-overlay.module.css";

export function BookingOverlay({ title, closeHref, drawer = false, actions, footer, className, children }: {
  title: string;
  closeHref: string;
  drawer?: boolean;
  actions?: ReactNode;
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [closing, startClosing] = useTransition();

  useEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    panel.showModal();
    return () => { if (panel.open) panel.close(); };
  }, []);

  function close() {
    if (!closing) startClosing(() => router.replace(closeHref, { scroll: false }));
  }

  return (
    <dialog ref={dialog} className={[drawer ? styles.drawer : styles.modal, className].filter(Boolean).join(" ")} aria-labelledby="booking-overlay-title"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div className={styles.content}>
        <div className={styles.header}>
          <h2 id="booking-overlay-title">{title}</h2>
          <div className={styles.headerActions}>
            {actions}
            <button type="button" className={styles.close} aria-label={closing ? "Closing" : "Close"}
              aria-busy={closing} disabled={closing} onClick={close}>
              {!closing && <X size={20} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <div className={styles.body}>{children}</div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </dialog>
  );
}
