"use client";

import Link from "next/link";
import { LinkPending } from "@/components/link-pending";
import { useLoadingNavigation } from "@/components/use-loading-navigation";
import styles from "./guests.module.css";

export function GuestSearch({ query }: { query: string }) {
  const { pending, navigate } = useLoadingNavigation();
  return (
    <form action="/guests" method="get" className={styles.search} onSubmit={(event) => {
      event.preventDefault();
      const query = String(new FormData(event.currentTarget).get("q") ?? "").trim();
      navigate(query ? "/guests?" + new URLSearchParams({ q: query }) : "/guests");
    }}>
      <input name="q" type="search" defaultValue={query} placeholder="Search name, phone, or email" aria-label="Search guests" />
      <button type="submit" className={"button " + styles.button} aria-busy={pending} disabled={pending}>
        {pending ? "Searching…" : "Search"}
      </button>
      {query && <Link className={styles.link} href="/guests">Clear<LinkPending /></Link>}
    </form>
  );
}
