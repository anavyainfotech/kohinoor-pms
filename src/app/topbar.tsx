"use client";

import { Gem, KeyRound, LogOut, Menu, Settings, UserRound, X } from "lucide-react";
import { NotificationBell } from "@/components/notification-bell";
import { showActionToast } from "@/components/action-toast";
import { authClient } from "@/lib/auth-client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Navigation } from "./sidebar";
import { hotelModules } from "./modules";
import styles from "./topbar.module.css";

const pageTitles: Record<string, string> = {
  "/": "Front desk",
  "/reservations": "Reservations",
  "/reservations/new": "Reservations",
  "/rooms": "Rooms",
  "/rates": "Rates",
  ...Object.fromEntries(hotelModules.map(({ slug, label }) => ["/" + slug, label])),
};

function StaffProfile({ name, email }: { name: string; email: string }) {
  const profile = useRef<HTMLDetailsElement>(null);
  const [signingOut, setSigningOut] = useState(false);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toUpperCase();

  function closeProfile() {
    if (profile.current) profile.current.open = false;
  }

  useEffect(() => {
    function closeOnOutsideClick(event: PointerEvent) {
      const menu = profile.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, []);

  async function signOut() {
    setSigningOut(true);
    try {
      const { error } = await authClient.signOut();
      if (error) throw new Error("Sign-out failed");
      window.location.replace("/login");
    } catch {
      setSigningOut(false);
      showActionToast({ error: "Could not sign out. Please try again." });
    }
  }

  return (
    <details ref={profile} className={styles.menu} onKeyDown={(event) => {
      if (event.key === "Escape" && event.currentTarget.open) {
        closeProfile();
        event.currentTarget.querySelector("summary")?.focus();
      }
    }}>
      <summary className={`${styles.button} ${styles.avatar}`} aria-label="Staff profile" title="Staff profile">
        <span aria-hidden="true">{initials || <UserRound size={18} />}</span>
      </summary>
      <div className={`${styles.popover} ${styles.profilePopover}`}>
        <div className={styles.profileIdentity}>
          <h2>{name}</h2>
          <p>{email}</p>
          <small>Administrator</small>
        </div>
        <div className={styles.profileActions}>
          <Link href="/settings" onClick={closeProfile}>
            <Settings size={16} aria-hidden="true" /> Settings
          </Link>
          <Link href="/forgot-password" onClick={closeProfile}>
            <KeyRound size={16} aria-hidden="true" /> Reset password
          </Link>
          <button className={styles.profileSignOut} type="button" disabled={signingOut} onClick={signOut} aria-busy={signingOut}>
            <LogOut size={16} aria-hidden="true" /> {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </div>
    </details>
  );
}


export function Topbar({ adminName, adminEmail }: { adminName: string; adminEmail: string }) {
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 769px)");
    const closeAtDesktop = () => {
      if (desktop.matches) drawer.current?.close();
    };
    desktop.addEventListener("change", closeAtDesktop);
    return () => desktop.removeEventListener("change", closeAtDesktop);
  }, []);

  const closeDrawer = () => drawer.current?.close();
  return (
    <header className={styles.bar}>
      <button
        type="button"
        className={styles.mobileMenu}
        aria-label="Open navigation"
        aria-haspopup="dialog"
        aria-controls="mobile-navigation"
        onClick={() => drawer.current?.showModal()}
      >
        <Menu size={21} aria-hidden="true" />
      </button>
      <dialog
        id="mobile-navigation"
        ref={drawer}
        className="mobile-drawer"
        aria-label="Hotel Kohinoor navigation"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDrawer();
        }}
      >
        <div className="drawer-content">
          <div className="sidebar-heading">
            <div className="brand">
              <span className="brand-icon"><Gem size={20} aria-hidden="true" /></span>
              <span>Hotel Kohinoor <small>PMS</small></span>
            </div>
            <button type="button" className="sidebar-toggle" aria-label="Close navigation" onClick={closeDrawer}>
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <Navigation onNavigate={closeDrawer} />
        </div>
      </dialog>
      <h1 className={styles.title}>{pageTitles[pathname] ?? (pathname.startsWith("/billing/") ? "Billing & Payments" : "Page not found")}</h1>
      <NotificationBell />
      <StaffProfile name={adminName} email={adminEmail} />
    </header>
  );
}
