"use client";
import { useEffect, useState } from "react";

/**
 * True from the moment an internal link is clicked until the caller clears it
 * (when the new pathname arrives), so the page loader shows instantly instead of
 * only after the next page has already loaded.
 */
export function useLinkPending() {
  const [pending, setPending] = useState(false);

  useEffect(() => {
    // Capture phase: runs before next/link calls preventDefault and starts navigating.
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname || url.pathname.startsWith("/api/")) return;
      setPending(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // Safety net: a navigation that never lands must not leave the loader stuck.
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setPending(false), 8000);
    return () => clearTimeout(t);
  }, [pending]);

  return [pending, setPending] as const;
}
