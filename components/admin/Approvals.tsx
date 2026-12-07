"use client";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AnimatePresence, motion } from "framer-motion";
import { FiCheck, FiX, FiLogIn, FiFileText, FiBriefcase, FiInbox } from "react-icons/fi";
import { adminFetch, card, ease } from "./ui";

type Approval = { kind: "login" | "cv" | "offer"; id: string; title: string; lines: string[]; created?: string; url: string };
const ICON = { login: FiLogIn, cv: FiFileText, offer: FiBriefcase };

// Same Approve / Reject as the emails, without leaving the app. Refreshes every 10 s.
export default function Approvals({ onExpired, onCount }: { onExpired: () => void; onCount?: (n: number) => void }) {
  const [items, setItems] = useState<Approval[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(
    () =>
      adminFetch("/api/admin/approvals", onExpired)
        .then((r) => {
          setItems(r.items);
          onCount?.(r.items.length);
        })
        .catch((e) => toast.error(e.message)),
    [onExpired, onCount]
  );
  useEffect(() => {
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [load]);

  async function act(a: Approval, action: "approve" | "reject") {
    setBusy(a.id + action);
    const r = await fetch(`${a.url}&action=${action}`, { cache: "no-store" }).catch(() => null);
    const text = r ? await r.text() : "Network error.";
    if (r?.ok) toast.success(text.split(".")[0] + ".");
    else toast.error(text);
    setBusy(null);
    load();
  }

  if (items === null)
    return (
      <div className="space-y-2">
        {[0, 1].map((i) => (
          <div key={i} className={`${card} h-28 animate-pulse`} />
        ))}
      </div>
    );

  if (!items.length)
    return (
      <div className={`${card} flex flex-col items-center gap-3 py-16 text-center`}>
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 text-3xl text-sky-300/70 ring-1 ring-white/10">
          <FiInbox />
        </span>
        <p className="font-medium text-white">Nothing waiting for approval</p>
        <p className="max-w-xs text-sm text-gray-400">Login attempts, CV and offer letter requests show up here, same as in your email.</p>
      </div>
    );

  return (
    <ul className="space-y-3">
      <AnimatePresence initial={false}>
        {items.map((a) => {
          const Icon = ICON[a.kind];
          return (
            <motion.li
              key={a.kind + a.id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 40 }}
              transition={{ duration: 0.3, ease }}
              className={`${card} p-4`}
            >
              <div className="flex gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/20">
                  <Icon />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-white">{a.title}</p>
                  {a.lines.filter(Boolean).map((l, i) => (
                    <p key={i} className="break-words text-xs text-gray-400">
                      {l}
                    </p>
                  ))}
                  {a.created && <p className="mt-1 text-[11px] text-gray-500">{new Date(a.created).toLocaleString()}</p>}
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  onClick={() => act(a, "reject")}
                  disabled={!!busy}
                  className="btn-press inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 py-2.5 text-sm text-gray-200 hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-200 disabled:opacity-50"
                >
                  <FiX /> Reject
                </button>
                <button
                  onClick={() => act(a, "approve")}
                  disabled={!!busy}
                  className="btn-press inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {busy === a.id + "approve" ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <FiCheck />}
                  Approve
                </button>
              </div>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
