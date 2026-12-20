"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import styles from "./reservations.module.css";

export function ReservationsRefresh({ autoRefresh = true }: { autoRefresh?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 30_000);

    return () => window.clearInterval(timer);
  }, [autoRefresh, router]);

  return (
    <button type="button" className={styles.refresh} disabled={pending} onClick={() => startTransition(() => router.refresh())} aria-busy={pending}>
      <RefreshCw size={15} aria-hidden="true" />
      {pending ? "Refreshing…" : "Refresh"}
    </button>
  );
}
