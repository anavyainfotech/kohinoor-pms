"use client";

import { Printer } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./bill-print.module.css";

function subscribe() {
  return () => {};
}

export function PrintBill({ label, children }: { label: string; children: ReactNode }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  return (
    <>
      <button className={styles.button} type="button" disabled={!ready} onClick={() => window.print()}>
        <Printer size={16} aria-hidden="true" /> {label}
      </button>
      {ready && createPortal(<div className={styles.printRoot}>{children}</div>, document.body)}
    </>
  );
}
