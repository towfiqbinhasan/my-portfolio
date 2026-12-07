import { FiAward, FiGlobe, FiCreditCard, FiBookOpen, FiBook, FiGrid, FiArchive } from "react-icons/fi";
import type { IconType } from "react-icons";

// Shared admin look (vault, content editor, approvals).
export const ease = [0.22, 1, 0.36, 1] as const;
export const card = "rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-md";
export const input =
  "w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none transition placeholder:text-gray-500 focus:border-sky-400/60 focus:bg-sky-500/5 focus:ring-4 focus:ring-sky-500/10";
export const btn =
  "btn-press inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_28px_-12px_rgba(14,165,233,0.9)] disabled:opacity-50";
export const ghostBtn =
  "btn-press inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/5 px-3 py-2 text-xs text-gray-200 hover:bg-sky-500/15 hover:text-white disabled:opacity-40";

// fetch() for the admin JSON APIs: throws the server's message, calls onExpired on 401.
export async function adminFetch(url: string, onExpired: () => void, method = "GET", body?: unknown) {
  const r = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  if (r.status === 401) onExpired();
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Request failed.");
  return data;
}

// One accent and icon per document category, so tabs and cards are recognisable at a glance.
export const ACCENT: Record<string, string> = {
  certificate: "#f59e0b", passport: "#818cf8", nid: "#34d399", psc: "#38bdf8", jsc: "#22d3ee",
  ssc: "#60a5fa", hsc: "#a78bfa", varsity: "#c084fc", other: "#94a3b8",
};
export const CAT_ICON: Record<string, IconType> = {
  all: FiGrid, certificate: FiAward, passport: FiGlobe, nid: FiCreditCard, psc: FiBookOpen, jsc: FiBookOpen,
  ssc: FiBookOpen, hsc: FiBookOpen, varsity: FiBook, other: FiArchive,
};
