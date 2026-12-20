"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";

export function PendingSubmit({ disabled, children, ...props }: ComponentProps<"button">) {
  const { pending } = useFormStatus();
  return <button {...props} type="submit" disabled={disabled || pending} aria-busy={pending}>
    {pending ? "Working…" : children}
  </button>;
}
