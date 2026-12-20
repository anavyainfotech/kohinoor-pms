"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function useLoadingNavigation() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function navigate(href: string, options?: { scroll?: boolean }) {
    startTransition(() => router.push(href, options));
  }

  return { pending, navigate };
}
