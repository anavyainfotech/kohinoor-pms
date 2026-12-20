"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { useActionToast } from "@/components/action-toast";
import { Dropdown } from "@/components/dropdown";
import type { IdType } from "@/lib/kyc";
import { updateGuestKycAction } from "./kyc-actions";

const idTypes: { value: IdType; label: string }[] = [
  { value: "AADHAAR", label: "Aadhaar" },
  { value: "PAN", label: "PAN" },
  { value: "PASSPORT", label: "Passport" },
  { value: "DRIVING_LICENCE", label: "Driving Licence" },
  { value: "VOTER_ID", label: "Voter ID" },
];

export function GuestKycForm({ bookingId }: { bookingId: string }) {
  const [open, setOpen] = useState(false);
  const [idType, setIdType] = useState<IdType>("AADHAAR");
  const [idNumber, setIdNumber] = useState("");
  const [state, action, pending] = useActionState(updateGuestKycAction.bind(null, bookingId), {});
  useActionToast(state);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanning, startScan] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  function handleFile(file: File | undefined) {
    if (!file) return;
    setScanError(null);
    startScan(async () => {
      const form = new FormData();
      form.append("file", file);
      try {
        const response = await fetch("/api/ocr/kyc", { method: "POST", body: form });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not read this image.");
        setIdType(result.idType);
        setIdNumber(result.idNumber);
      } catch {
        setScanError("Could not read this JPEG or PNG image. Try a smaller image or enter the ID manually.");
      }
      if (fileRef.current) fileRef.current.value = "";
    });
  }

  const busy = pending || scanning;

  if (!open) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 12px", border: "1px solid #e7e5e4", borderRadius: 10, fontSize: ".82rem" }}>
        <span>
          <strong>Guest ID / KYC:</strong> Not recorded
        </span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          style={{ background: "none", border: "none", padding: 0, font: "inherit", fontSize: ".8rem", color: "#44403c", textDecoration: "underline", cursor: "pointer" }}
        >
          + Add ID
        </button>
      </div>
    );
  }

  return (
    <form action={action} style={{ display: "grid", gap: 10, padding: 12, border: "1px solid #e7e5e4", borderRadius: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
        <div style={{ display: "grid", gap: 4, fontSize: ".8rem" }}>
          <span>ID Type</span>
          <Dropdown
            name="idType"
            label="ID Type"
            value={idType}
            options={idTypes}
            disabled={busy}
            onChange={(val) => setIdType(val as IdType)}
          />
        </div>
        <label style={{ display: "grid", gap: 4, fontSize: ".8rem" }}>
          ID number
          <input name="idNumber" value={idNumber} onChange={(e) => setIdNumber(e.target.value)} minLength={4} maxLength={40} required disabled={busy} style={{ minHeight: 34, padding: "4px 8px", border: "1px solid #d6d3d1", borderRadius: 7 }} />
        </label>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: ".78rem" }}>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png"
          disabled={busy}
          onChange={(e) => handleFile(e.target.files?.[0])}
          style={{ display: "none" }}
        />
        <button type="button" className="button" disabled={busy} onClick={() => fileRef.current?.click()} style={{ minHeight: 30, padding: "3px 11px", borderRadius: 9999, fontSize: ".78rem" }} aria-busy={scanning}>
          {scanning ? "Scanning…" : "Scan ID photo"}
        </button>
        <span style={{ color: "#78716c" }}>Auto-fills Aadhaar or PAN number from a photo.</span>
      </div>
      {scanError && <p role="alert" style={{ margin: 0, color: "#991b1b", fontSize: ".8rem" }}>{scanError}</p>}
      {state.error && <p role="alert" style={{ margin: 0, color: "#991b1b", fontSize: ".8rem" }}>{state.error}</p>}
      {state.message && <p role="status" style={{ margin: 0, fontSize: ".8rem" }}>{state.message}</p>}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button type="submit" className="button" disabled={busy} style={{ minHeight: 32, padding: "4px 12px", borderRadius: 9999, fontSize: ".8rem" }} aria-busy={pending}>
          {pending ? "Saving…" : "Save ID"}
        </button>
        <button type="button" onClick={() => setOpen(false)} style={{ background: "none", border: "none", padding: 0, font: "inherit", fontSize: ".8rem", color: "#44403c", textDecoration: "underline", cursor: "pointer" }}>
          Cancel
        </button>
      </div>
    </form>
  );
}
