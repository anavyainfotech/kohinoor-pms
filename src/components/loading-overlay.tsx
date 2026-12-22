"use client";

import { useEffect, useRef } from "react";
import { LoadingIndicator } from "./loading-indicator";

export function LoadingOverlay() {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const overlay = dialog.current;
    if (!overlay) return;

    function syncOverlay() {
      if (!overlay) return;
      const pending = Array.from(document.querySelectorAll(
        '[aria-busy="true"], [data-pms-pending]',
      )).some((element) => element.checkVisibility());

      // Native dialogs keep the loader above any open booking or billing dialog.
      if (pending && !overlay.open) overlay.showModal();
      else if (!pending && overlay.open) overlay.close();
    }

    const observer = new MutationObserver(syncOverlay);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["aria-busy", "data-pms-pending", "style", "hidden"],
      childList: true,
      subtree: true,
    });
    syncOverlay();

    return () => {
      observer.disconnect();
      if (overlay.open) overlay.close();
    };
  }, []);

  return (
    <dialog ref={dialog} className="pms-loading-overlay" aria-label="Loading" onCancel={(event) => event.preventDefault()}>
      <LoadingIndicator inline />
    </dialog>
  );
}
