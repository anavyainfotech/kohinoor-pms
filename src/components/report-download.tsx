"use client";

import { useState } from "react";
import { showActionToast } from "./action-toast";

export function ReportDownload({ href, className }: { href: string; className?: string }) {
  const [pending, setPending] = useState(false);

  async function download() {
    setPending(true);
    try {
      const response = await fetch(href);
      const filename = response.headers.get("content-disposition")?.match(/filename="([^"]+)"/i)?.[1];
      if (!response.ok || !filename) throw new Error("Report unavailable");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch {
      showActionToast({ error: "Could not download the report. Please try again." });
    } finally {
      setPending(false);
    }
  }

  return <button type="button" className={className} onClick={download} disabled={pending} aria-busy={pending}>
    {pending ? "Preparing Excel…" : "Download Excel"}
  </button>;
}
