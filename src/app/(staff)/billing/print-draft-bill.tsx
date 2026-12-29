"use client";

import { Printer } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./bill-print.module.css";

function subscribe() {
  return () => {};
}

// Measure at the printable A5 width and fit ordinary invoices without redesigning the document.
export function fitA5Invoice(root: HTMLElement) {
  const measurement = root.cloneNode(true) as HTMLElement;
  Object.assign(measurement.style, {
    display: "block", position: "fixed", width: "132mm", left: "-10000px",
    top: "0", visibility: "hidden", pointerEvents: "none",
  });
  const article = measurement.firstElementChild as HTMLElement | null;
  if (!article) return;
  article.style.gap = "0";
  document.body.appendChild(measurement);
  let scale = 1;
  try {
    // A5 is 148 x 210 mm, with an 8 mm margin on each side.
    const availableHeight = measurement.getBoundingClientRect().width * 194 / 132 - 4;
    for (let percent = 100; percent >= 80; percent -= 2) {
      article.style.setProperty("zoom", String(percent / 100));
      if (article.getBoundingClientRect().height <= availableHeight) {
        scale = percent / 100;
        break;
      }
    }
  } finally {
    measurement.remove();
  }
  // Large bills retain their normal size and paginate naturally.
  root.style.setProperty("--bill-print-scale", String(scale));
}

export function PrintBill({ label, children }: { label: string; children: ReactNode }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const printRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function beforePrint() {
      const root = printRoot.current;
      if (root && !root.style.getPropertyValue("--bill-print-scale")) fitA5Invoice(root);
    }
    function afterPrint() {
      printRoot.current?.style.removeProperty("--bill-print-scale");
    }
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    return () => {
      window.removeEventListener("beforeprint", beforePrint);
      window.removeEventListener("afterprint", afterPrint);
    };
  }, []);
  return (
    <>
      <button className={styles.button} type="button" disabled={!ready} onClick={() => { if (printRoot.current) fitA5Invoice(printRoot.current); window.print(); }}>
        <Printer size={16} aria-hidden="true" /> {label}
      </button>
      {ready && createPortal(<div ref={printRoot} className={styles.printRoot}>{children}</div>, document.body)}
    </>
  );
}
