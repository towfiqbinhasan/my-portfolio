"use client";
import { landscapePdf } from "@/lib/landscapePdf";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import toast from "react-hot-toast";
import { AnimatePresence, motion } from "framer-motion";
import {
  FiLock, FiMail, FiEye, FiEyeOff, FiLogOut, FiFolder, FiEdit3, FiBell, FiPlus, FiFileText, FiDownload,
  FiTrash2, FiX, FiSmartphone, FiUploadCloud, FiHardDrive, FiMoreVertical, FiSettings,
} from "react-icons/fi";
import { DOC_CATEGORIES, DOC_FOLDERS } from "@/lib/adminDocs";
import { ACCENT, adminFetch, CAT_ICON } from "@/components/admin/ui";
import ContentManager from "@/components/admin/ContentManager";
import Approvals from "@/components/admin/Approvals";
import FolderManager from "@/components/admin/FolderManager";

// Material-style dark palette (brand blue from the website).
const C = { bg: "#020817", surface: "#0b1628", high: "#13213a", primary: "#38bdf8", outline: "rgba(255,255,255,0.14)" };
type Phase = "loading" | "login" | "waiting" | "admin";
type Tab = "docs" | "content" | "approvals";
type Doc = { path: string; category: string; name: string; size: number; type: string; created: string };

const fileUrl = (path: string, download = false) => `/api/admin/file?path=${encodeURIComponent(path)}${download ? "&download=1" : ""}`;
const isImage = (d: Doc) => d.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(d.name);
const fmtSize = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const folderLabel = (id: string) => DOC_FOLDERS.find((f) => f.id === id)?.label ?? id;
const catOf = (d: Doc) => DOC_FOLDERS.find((f) => f.id === d.category)?.cat ?? "other";
const ripple = "transition active:scale-[0.97] active:opacity-80";

export default function AdminApp() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [exp, setExp] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const check = useCallback(async () => {
    const r = await fetch("/api/admin/session", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ status: "none" }));
    if (r.status === "admin") {
      setExp(r.exp);
      setNow(Date.now());
      setPhase("admin");
    } else if (r.status === "pending") setPhase("waiting");
    else {
      if (r.status === "rejected") toast.error("Login was rejected.");
      setPhase("login");
    }
  }, []);

  const logout = useCallback(async (msg?: string) => {
    await fetch("/api/admin/session", { method: "DELETE" });
    if (msg) toast(msg);
    setPhase("login");
  }, []);
  const expire = useCallback(() => logout("Session ended. Log in again."), [logout]);

  useEffect(() => {
    if (phase !== "loading" && phase !== "waiting") return;
    const t = phase === "loading" ? setTimeout(check, 0) : setInterval(check, 3000);
    return () => clearTimeout(t);
  }, [phase, check]);

  useEffect(() => {
    if (phase !== "admin") return;
    const t = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= exp) expire();
    }, 1000);
    return () => clearInterval(t);
  }, [phase, exp, expire]);

  return (
    <div className="min-h-[100dvh] text-white" style={{ background: C.bg, paddingTop: "env(safe-area-inset-top)" }}>
      {phase === "loading" && <Splash />}
      {phase === "login" && <Login onDone={(admin) => (admin ? check() : setPhase("waiting"))} />}
      {phase === "waiting" && <Waiting onCancel={() => logout()} />}
      {phase === "admin" && <Main left={Math.max(0, exp - now)} onLogout={() => logout()} onExpired={expire} />}
    </div>
  );
}

function Logo({ size }: { size: number }) {
  return (
    <span className="relative block overflow-hidden rounded-full ring-2 ring-sky-400/40" style={{ width: size, height: size, boxShadow: "0 0 40px -6px rgba(56,189,248,0.6)" }}>
      <Image src="/logo.png" alt="Towfiq Bin Hasan" fill sizes={`${size}px`} className="object-cover" priority />
    </span>
  );
}

function Splash() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-6">
      <motion.div animate={{ scale: [1, 1.06, 1] }} transition={{ repeat: Infinity, duration: 1.8 }}>
        <Logo size={96} />
      </motion.div>
      <span className="h-1 w-24 overflow-hidden rounded-full bg-white/10">
        <motion.span className="block h-full w-1/2 rounded-full bg-sky-400" animate={{ x: ["-100%", "200%"] }} transition={{ repeat: Infinity, duration: 1.2, ease: "easeInOut" }} />
      </span>
    </div>
  );
}

// Material outlined text field.
function Field({ icon, label, ...p }: { icon: React.ReactNode; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="relative block">
      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-gray-400">{icon}</span>
      <input
        {...p}
        placeholder=" "
        className="peer h-14 w-full rounded-xl border bg-transparent pl-12 pr-12 pt-3 text-[15px] text-white outline-none transition focus:border-2 focus:border-sky-400"
        style={{ borderColor: C.outline }}
      />
      <span className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 text-[15px] text-gray-400 transition-all peer-focus:top-3.5 peer-focus:text-[11px] peer-focus:text-sky-400 peer-[:not(:placeholder-shown)]:top-3.5 peer-[:not(:placeholder-shown)]:text-[11px]">
        {label}
      </span>
    </label>
  );
}

function Login({ onDone }: { onDone: (admin: boolean) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, app: true }),
    }).then((r) => r.json()).catch(() => ({ success: false, message: "No internet connection." }));
    setBusy(false);
    if (!r.success) return toast.error(r.message || "Login failed.");
    onDone(Boolean(r.admin));
  }

  return (
    <div className="flex min-h-[100dvh] flex-col px-6 pb-10 pt-16">
      <div className="flex flex-col items-center text-center">
        <Logo size={88} />
        <h1 className="mt-6 text-[28px] font-semibold tracking-tight">Towfiq Admin</h1>
        <p className="mt-1 text-sm text-gray-400">Sign in to manage your website</p>
      </div>
      <form onSubmit={submit} className="mt-10 space-y-4">
        <Field icon={<FiMail />} label="Email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <div className="relative">
          <Field icon={<FiLock />} label="Password" type={show ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-3 text-lg text-gray-400">
            {show ? <FiEyeOff /> : <FiEye />}
          </button>
        </div>
        <button disabled={busy} className={`mt-2 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-sky-400 text-[15px] font-semibold text-[#00131f] disabled:opacity-60 ${ripple}`}>
          {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#00131f]/30 border-t-[#00131f]" /> : "Sign in"}
        </button>
      </form>
      <p className="mt-auto pt-10 text-center text-xs leading-relaxed text-gray-500">
        <FiSmartphone className="mr-1 inline align-[-2px]" /> A new phone is approved by email once, then signs in directly.
      </p>
    </div>
  );
}

function Waiting({ onCancel }: { onCancel: () => void }) {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-8 text-center">
      <div className="relative flex h-28 w-28 items-center justify-center">
        {[0, 1, 2].map((i) => (
          <motion.span key={i} className="absolute inset-0 rounded-full border border-sky-400/50" initial={{ scale: 0.5, opacity: 0.8 }} animate={{ scale: 1.5, opacity: 0 }} transition={{ repeat: Infinity, duration: 2.4, delay: i * 0.8 }} />
        ))}
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-sky-400/15 text-3xl text-sky-300">
          <FiMail />
        </span>
      </div>
      <h1 className="mt-8 text-2xl font-semibold">Approve this phone</h1>
      <p className="mt-2 text-sm leading-relaxed text-gray-400">
        We sent an email. Press <b className="text-white">Approve</b> once. After that this phone signs in with just your password, and stays signed in for 24 hours.
      </p>
      <button onClick={onCancel} className={`mt-10 rounded-full border px-6 py-3 text-sm text-gray-300 ${ripple}`} style={{ borderColor: C.outline }}>
        Cancel
      </button>
    </div>
  );
}

const TABS: { id: Tab; label: string; icon: typeof FiFolder }[] = [
  { id: "docs", label: "Documents", icon: FiFolder },
  { id: "content", label: "Website", icon: FiEdit3 },
  { id: "approvals", label: "Approvals", icon: FiBell },
];

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

// Small ring that empties as the 24-hour session runs out.
function SessionRing({ left, total }: { left: number; total: number }) {
  const h = Math.floor(left / 3_600_000);
  const m = String(Math.floor((left % 3_600_000) / 60_000)).padStart(2, "0");
  const s = String(Math.floor((left % 60_000) / 1000)).padStart(2, "0");
  const low = left < 5 * 60_000;
  const c = 2 * Math.PI * 9;
  return (
    <span
      className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-xs ring-1 ${low ? "bg-red-500/15 text-red-200 ring-red-400/30" : "bg-white/[0.05] text-gray-200 ring-white/10"}`}
      title="Session time left"
    >
      <svg width="24" height="24" viewBox="0 0 24 24" className="-rotate-90" aria-hidden>
        <circle cx="12" cy="12" r="9" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
        <circle cx="12" cy="12" r="9" fill="none" strokeWidth="3" strokeLinecap="round" stroke={low ? "#f87171" : "url(#ringGrad)"} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, left / total))} />
        <defs>
          <linearGradient id="ringGrad">
            <stop offset="0%" stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
      </svg>
      <span className="font-mono">{h ? `${h}h ${m}m` : `${m}:${s}`}</span>
    </span>
  );
}

function Main({ left, onLogout, onExpired }: { left: number; onLogout: () => void; onExpired: () => void }) {
  const [tab, setTab] = useState<Tab>("docs");
  const [waiting, setWaiting] = useState(0);
  const current = TABS.find((t) => t.id === tab)!;

  return (
    <div className="relative pb-36">
      {/* Soft brand glow behind the header */}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-64" style={{ background: "radial-gradient(ellipse 80% 100% at 50% 0%, rgba(14,165,233,0.22), transparent 70%)" }} />

      {/* Top app bar */}
      <header className="sticky top-0 z-40 px-4 pb-3 pt-3 backdrop-blur-xl" style={{ background: "linear-gradient(rgba(2,8,23,0.92), rgba(2,8,23,0.75))" }}>
        <div className="flex items-center gap-3">
          <Logo size={42} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-gray-400">{greeting()}, Towfiq</p>
            <AnimatePresence mode="wait">
              <motion.h1
                key={tab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="truncate bg-gradient-to-r from-white via-sky-100 to-sky-300 bg-clip-text text-[22px] font-bold leading-tight text-transparent"
              >
                {current.label}
              </motion.h1>
            </AnimatePresence>
          </div>
          <SessionRing left={left} total={24 * 3_600_000} />
          <button onClick={onLogout} aria-label="Log out" className={`flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.05] text-lg text-gray-300 ring-1 ring-white/10 ${ripple}`}>
            <FiLogOut />
          </button>
        </div>
      </header>

      <main className="relative px-4 pt-3">
        <div hidden={tab !== "approvals"}>
          <Approvals onExpired={onExpired} onCount={setWaiting} />
        </div>
        <AnimatePresence mode="wait">
          {tab !== "approvals" && (
            <motion.div key={tab} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
              {tab === "content" ? <ContentManager onExpired={onExpired} /> : <Documents onExpired={onExpired} />}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Floating tab bar: the active tab grows into a gradient pill with its name */}
      <nav
        className="fixed inset-x-4 z-40 flex gap-1 rounded-[28px] border border-white/10 p-1.5 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.9)] backdrop-blur-2xl"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 14px)", background: "rgba(11,22,40,0.88)" }}
      >
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              aria-pressed={active}
              aria-label={t.label}
              className={`relative flex h-14 items-center justify-center gap-2 rounded-[22px] transition-[flex-grow] duration-300 ${active ? "flex-[1.8]" : "flex-1"}`}
            >
              {active && (
                <motion.span
                  layoutId="navPill"
                  className="absolute inset-0 rounded-[22px] bg-gradient-to-r from-sky-500 to-cyan-400 shadow-[0_8px_24px_-6px_rgba(14,165,233,0.8)]"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <motion.span animate={active ? { scale: [1, 1.25, 1] } : { scale: 1 }} transition={{ duration: 0.35 }} className="relative">
                <t.icon className={`text-[21px] ${active ? "text-white" : "text-gray-400"}`} />
              </motion.span>
              {active && (
                <motion.span initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="relative text-sm font-semibold text-white">
                  {t.label}
                </motion.span>
              )}
              {t.id === "approvals" && waiting > 0 && (
                <span className="absolute right-[calc(50%-22px)] top-2 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-[18px] text-white ring-2 ring-[#0b1628]">
                  {waiting}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

// fetch() has no upload progress, XHR does.
function putWithProgress(url: string, file: File, onPct: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    x.upload.onprogress = (e) => e.lengthComputable && onPct(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status < 300 ? resolve() : reject(new Error(`Upload failed: ${file.name}`)));
    x.onerror = () => reject(new Error(`Upload failed: ${file.name}`));
    x.send(file);
  });
}

function Documents({ onExpired }: { onExpired: () => void }) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [cat, setCat] = useState("all");
  const [sheet, setSheet] = useState(false);
  const [viewing, setViewing] = useState<Doc | null>(null);
  const [menu, setMenu] = useState<Doc | null>(null);
  const [managing, setManaging] = useState(false);
  const [renaming, setRenaming] = useState<{ doc: Doc; name: string } | null>(null);
  const api = useCallback((method: string, body?: unknown) => adminFetch("/api/admin/docs", onExpired, method, body), [onExpired]);
  const load = useCallback(() => api("GET").then((d) => setDocs(d.docs)).catch((e) => toast.error(e.message)), [api]);
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(
    () => (docs ?? []).filter((d) => cat === "all" || DOC_FOLDERS.find((f) => f.id === d.category)?.cat === cat),
    [docs, cat]
  );

  async function rename() {
    if (!renaming?.name.trim()) return;
    try {
      await api("PATCH", { path: renaming.doc.path, name: renaming.name });
      toast.success("Renamed");
      setRenaming(null);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function requestDelete(d: Doc) {
    setMenu(null);
    try {
      await api("DELETE", { path: d.path });
      toast.success("Approval email sent. The file is deleted after you approve.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div>
      {/* Summary card */}
      <div className="relative mb-4 overflow-hidden rounded-3xl p-5" style={{ background: "linear-gradient(135deg, #0369a1 0%, #0e7490 55%, #155e75 100%)" }}>
        <span aria-hidden className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <span aria-hidden className="absolute -bottom-12 left-10 h-32 w-32 rounded-full bg-cyan-300/20 blur-2xl" />
        <div className="relative flex items-center justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-sky-100/80">Private vault</p>
            <p className="mt-1 text-3xl font-bold">{docs ? docs.length : "–"}</p>
            <p className="text-sm text-sky-100/80">documents</p>
          </div>
          <div className="text-right">
            <span className="ml-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-2xl backdrop-blur">
              <FiHardDrive />
            </span>
            <p className="mt-2 text-sm font-semibold">{docs ? fmtSize(docs.reduce((n, d) => n + d.size, 0)) : "–"}</p>
          </div>
        </div>
      </div>

      {/* Filter chips */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-4">
        <button
          onClick={() => docs && setManaging(true)}
          aria-label="Manage folders"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-300 ${ripple}`}
          style={{ background: C.surface, boxShadow: `inset 0 0 0 1px ${C.outline}` }}
        >
          <FiSettings />
        </button>
        {[{ id: "all", label: "All" }, ...DOC_CATEGORIES].map((c) => {
          const active = cat === c.id;
          const Icon = CAT_ICON[c.id] ?? FiFolder;
          const accent = ACCENT[c.id] ?? C.primary;
          return (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium ring-1 transition-colors ${ripple}`}
              style={active ? { background: `${accent}2e`, color: "#fff", boxShadow: `inset 0 0 0 1px ${accent}88, 0 6px 18px -8px ${accent}` } : { background: C.surface, color: "#cbd5e1", boxShadow: `inset 0 0 0 1px ${C.outline}` }}
            >
              <Icon style={{ color: accent }} />
              {c.label}
            </button>
          );
        })}
      </div>

      {docs === null ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[72px] animate-pulse rounded-2xl" style={{ background: C.surface }} />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-20 text-center text-gray-400">
          <span className="flex h-20 w-20 items-center justify-center rounded-3xl text-4xl text-sky-300/70" style={{ background: C.surface }}>
            <FiFolder />
          </span>
          <p className="text-base text-white">No documents yet</p>
          <p className="text-sm">Tap + to upload.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {shown.map((d, i) => {
            const accent = ACCENT[catOf(d)] ?? C.primary;
            const Icon = CAT_ICON[catOf(d)] ?? FiFileText;
            return (
              <motion.li
                key={d.path}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.04, 0.3) }}
                className="flex items-center gap-3 rounded-2xl p-2.5 ring-1 ring-white/[0.06]"
                style={{ background: C.surface }}
              >
                <button onClick={() => (isImage(d) ? setViewing(d) : (location.href = fileUrl(d.path)))} className={`flex min-w-0 flex-1 items-center gap-3 text-left ${ripple}`}>
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl text-2xl" style={{ background: `${accent}22`, color: accent }}>
                    {isImage(d) ? (
                      // eslint-disable-next-line @next/next/no-img-element -- private signed URL
                      <img src={fileUrl(d.path)} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <Icon />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-medium">{d.name}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-gray-400">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} />
                      {folderLabel(d.category)} · {fmtSize(d.size)}
                    </span>
                  </span>
                </button>
                <button onClick={() => setMenu(d)} aria-label="More" className={`flex h-10 w-10 items-center justify-center rounded-full text-lg text-gray-400 ${ripple}`}>
                  <FiMoreVertical />
                </button>
              </motion.li>
            );
          })}
        </ul>
      )}

      {/* FAB */}
      <motion.button
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        onClick={() => setSheet(true)}
        aria-label="Upload"
        className={`fixed right-5 z-40 flex h-14 items-center gap-2 rounded-2xl bg-gradient-to-br from-sky-400 to-cyan-300 px-5 text-[15px] font-semibold text-[#00131f] shadow-[0_12px_30px_-8px_rgba(14,165,233,0.9)] ${ripple}`}
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 100px)" }}
      >
        <FiPlus className="text-xl" /> Upload
      </motion.button>

      <AnimatePresence>
        {sheet && (
          <UploadSheet
            defaultFolder={DOC_FOLDERS.find((f) => f.cat === cat)?.id ?? DOC_FOLDERS[0].id}
            api={api}
            onClose={() => setSheet(false)}
            onDone={() => {
              setSheet(false);
              load();
            }}
          />
        )}
        {menu && (
          <BottomSheet onClose={() => setMenu(null)}>
            <p className="truncate px-6 pb-2 text-sm text-gray-400">{menu.name}</p>
            <SheetItem icon={<FiEye />} label="Open" onClick={() => (isImage(menu) ? (setViewing(menu), setMenu(null)) : (location.href = fileUrl(menu.path)))} />
            <SheetItem icon={<FiDownload />} label="Download" onClick={() => (location.href = fileUrl(menu.path, true))} />
            {!/\.(webp|gif)$/i.test(menu.name) && (
              <>
                <SheetItem icon={<FiFileText />} label="Download PDF · vertical" onClick={() => (location.href = `${fileUrl(menu.path)}&pdf=portrait`)} />
                <SheetItem icon={<FiFileText />} label="Download PDF · horizontal" onClick={() => (location.href = `${fileUrl(menu.path)}&pdf=landscape`)} />
              </>
            )}
            <SheetItem icon={<FiEdit3 />} label="Rename" onClick={() => (setRenaming({ doc: menu, name: menu.name }), setMenu(null))} />
            <SheetItem icon={<FiTrash2 />} label="Delete (needs email approval)" danger onClick={() => requestDelete(menu)} />
          </BottomSheet>
        )}
        {renaming && (
          <BottomSheet onClose={() => setRenaming(null)}>
            <form
              className="px-6"
              onSubmit={(e) => {
                e.preventDefault();
                rename();
              }}
            >
              <h2 className="text-[22px] font-medium">Rename</h2>
              <input
                autoFocus
                value={renaming.name}
                onChange={(e) => setRenaming({ ...renaming, name: e.target.value })}
                aria-label="New file name"
                className="mt-5 h-14 w-full rounded-xl border bg-transparent px-4 text-[15px] text-white outline-none focus:border-2 focus:border-sky-400"
                style={{ borderColor: C.outline }}
              />
              <button className={`mt-5 flex h-14 w-full items-center justify-center rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 text-[15px] font-semibold text-[#00131f] ${ripple}`}>
                Save name
              </button>
            </form>
          </BottomSheet>
        )}
        {managing && docs && (
          <FolderManager
            counts={docs.reduce<Record<string, number>>((m, d) => ({ ...m, [d.category]: (m[d.category] ?? 0) + 1 }), {})}
            onClose={() => setManaging(false)}
            onExpired={onExpired}
          />
        )}
        {viewing && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] flex flex-col bg-black" style={{ paddingTop: "env(safe-area-inset-top)" }}>
            <div className="flex h-14 items-center gap-2 px-2">
              <button onClick={() => setViewing(null)} aria-label="Close" className="rounded-full p-3 text-xl">
                <FiX />
              </button>
              <p className="flex-1 truncate text-sm">{viewing.name}</p>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL */}
              <img src={fileUrl(viewing.path)} alt={viewing.name} className="max-h-full max-w-full object-contain" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function BottomSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return createPortal(
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.target === e.currentTarget && onClose()} className="fixed inset-0 z-[90] flex items-end bg-black/60">
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 400, damping: 40 }}
        className="w-full rounded-t-[28px] pt-3"
        style={{ background: C.surface, paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)" }}
      >
        <span className="mx-auto mb-4 block h-1 w-8 rounded-full bg-white/25" />
        {children}
      </motion.div>
    </motion.div>,
    document.body
  );
}

function SheetItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-4 px-6 py-4 text-left text-[15px] active:bg-white/5 ${danger ? "text-red-300" : "text-white"}`}>
      <span className="text-xl">{icon}</span>
      {label}
    </button>
  );
}

function UploadSheet({
  defaultFolder, api, onClose, onDone,
}: { defaultFolder: string; api: (m: string, b?: unknown) => Promise<{ signedUrl: string }>; onClose: () => void; onDone: () => void }) {
  const [folder, setFolder] = useState(defaultFolder);
  const [progress, setProgress] = useState<{ name: string; pct: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    let ok = 0;
    for (const file of Array.from(files)) {
      setProgress({ name: file.name, pct: 0 });
      try {
        const { signedUrl } = await api("POST", { category: folder, fileName: file.name });
        await putWithProgress(signedUrl, await landscapePdf(file), (pct) => setProgress({ name: file.name, pct }));
        ok++;
      } catch (e) {
        toast.error((e as Error).message);
      }
    }
    setProgress(null);
    if (ok) {
      toast.success(`${ok} file${ok > 1 ? "s" : ""} uploaded`);
      onDone();
    }
  }

  return (
    <BottomSheet onClose={() => !progress && onClose()}>
      <div className="px-6">
        <h2 className="text-[22px] font-medium">Upload document</h2>
        <label className="mt-5 block">
          <span className="mb-1.5 block text-xs text-sky-300">Save to folder</span>
          <select
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            disabled={!!progress}
            className="h-14 w-full rounded-xl border bg-transparent px-4 text-[15px] text-white outline-none focus:border-2 focus:border-sky-400"
            style={{ borderColor: C.outline }}
          >
            {DOC_FOLDERS.map((f) => (
              <option key={f.id} value={f.id} style={{ background: C.surface }}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        {progress ? (
          <div className="mt-6">
            <p className="truncate text-sm">{progress.name}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
              <motion.div className="h-full rounded-full bg-sky-400" animate={{ width: `${progress.pct}%` }} />
            </div>
            <p className="mt-1 text-right font-mono text-xs text-sky-300">{progress.pct}%</p>
          </div>
        ) : (
          <button onClick={() => input.current?.click()} className={`mt-6 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-sky-400 text-[15px] font-semibold text-[#00131f] ${ripple}`}>
            <FiUploadCloud className="text-xl" /> Choose files
          </button>
        )}
        <p className="mt-3 text-center text-xs text-gray-500">PDF or photos · up to 50 MB each</p>
        <input ref={input} type="file" multiple accept="application/pdf,image/*" className="hidden" onChange={(e) => upload(e.target.files)} />
      </div>
    </BottomSheet>
  );
}
