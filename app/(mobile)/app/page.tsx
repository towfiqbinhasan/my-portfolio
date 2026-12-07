"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import toast from "react-hot-toast";
import { AnimatePresence, motion } from "framer-motion";
import {
  FiLock, FiMail, FiEye, FiEyeOff, FiLogOut, FiFolder, FiEdit3, FiBell, FiPlus, FiFileText, FiDownload,
  FiTrash2, FiX, FiCheck, FiSmartphone, FiUploadCloud, FiClock,
} from "react-icons/fi";
import { DOC_CATEGORIES, DOC_FOLDERS } from "@/lib/adminDocs";
import { adminFetch } from "@/components/admin/ui";
import ContentManager from "@/components/admin/ContentManager";
import Approvals from "@/components/admin/Approvals";

// Material-style dark palette (brand blue from the website).
const C = { bg: "#020817", surface: "#0b1628", high: "#13213a", primary: "#38bdf8", outline: "rgba(255,255,255,0.14)" };
type Phase = "loading" | "login" | "waiting" | "admin";
type Tab = "docs" | "content" | "approvals";
type Doc = { path: string; category: string; name: string; size: number; type: string; created: string };

const fileUrl = (path: string, download = false) => `/api/admin/file?path=${encodeURIComponent(path)}${download ? "&download=1" : ""}`;
const isImage = (d: Doc) => d.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(d.name);
const fmtSize = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const folderLabel = (id: string) => DOC_FOLDERS.find((f) => f.id === id)?.label ?? id;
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

function Main({ left, onLogout, onExpired }: { left: number; onLogout: () => void; onExpired: () => void }) {
  const [tab, setTab] = useState<Tab>("docs");
  const [waiting, setWaiting] = useState(0);
  const h = Math.floor(left / 3_600_000);
  const m = String(Math.floor((left % 3_600_000) / 60_000)).padStart(2, "0");
  const s = String(Math.floor((left % 60_000) / 1000)).padStart(2, "0");
  const low = left < 5 * 60_000;

  return (
    <div className="pb-28">
      {/* Top app bar */}
      <header className="sticky top-0 z-40 flex h-16 items-center gap-3 px-4 backdrop-blur-xl" style={{ background: "rgba(2,8,23,0.85)" }}>
        <Logo size={36} />
        <h1 className="flex-1 truncate text-[20px] font-medium">{TABS.find((t) => t.id === tab)!.label}</h1>
        <span className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-xs ${low ? "bg-red-500/20 text-red-300" : "bg-white/[0.06] text-gray-300"}`} title="Session time left">
          <FiClock /> {h ? `${h}h ${m}m` : `${m}:${s}`}
        </span>
        <button onClick={onLogout} aria-label="Log out" className={`rounded-full p-2.5 text-xl text-gray-300 ${ripple}`}>
          <FiLogOut />
        </button>
      </header>

      <main className="px-4 pt-2">
        <div hidden={tab !== "approvals"}>
          <Approvals onExpired={onExpired} onCount={setWaiting} />
        </div>
        {tab === "content" && <ContentManager onExpired={onExpired} />}
        {tab === "docs" && <Documents onExpired={onExpired} />}
      </main>

      {/* Bottom navigation bar (Material 3) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-white/5 pt-3" style={{ background: C.surface, paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)" }}>
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button key={t.id} onClick={() => setTab(t.id)} aria-pressed={active} className="flex flex-col items-center gap-1">
              <span className="relative flex h-8 w-16 items-center justify-center">
                {active && <motion.span layoutId="navPill" className="absolute inset-0 rounded-full bg-sky-400/20" transition={{ type: "spring", stiffness: 500, damping: 35 }} />}
                <t.icon className={`relative text-[20px] ${active ? "text-sky-300" : "text-gray-400"}`} />
                {t.id === "approvals" && waiting > 0 && (
                  <span className="absolute right-2 top-0 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-4">{waiting}</span>
                )}
              </span>
              <span className={`text-xs ${active ? "font-semibold text-white" : "text-gray-400"}`}>{t.label}</span>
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
  const api = useCallback((method: string, body?: unknown) => adminFetch("/api/admin/docs", onExpired, method, body), [onExpired]);
  const load = useCallback(() => api("GET").then((d) => setDocs(d.docs)).catch((e) => toast.error(e.message)), [api]);
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(
    () => (docs ?? []).filter((d) => cat === "all" || DOC_FOLDERS.find((f) => f.id === d.category)?.cat === cat),
    [docs, cat]
  );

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
      {/* Filter chips */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-3">
        {[{ id: "all", label: "All" }, ...DOC_CATEGORIES].map((c) => {
          const active = cat === c.id;
          return (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm ${ripple} ${active ? "border-transparent bg-sky-400/20 text-sky-100" : "text-gray-300"}`}
              style={active ? undefined : { borderColor: C.outline }}
            >
              {active && <FiCheck className="text-sm" />}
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
        <ul className="overflow-hidden rounded-2xl" style={{ background: C.surface }}>
          {shown.map((d, i) => (
            <li key={d.path} className={i ? "border-t border-white/5" : ""}>
              <div className="flex items-center gap-3 px-3 py-3">
                <button onClick={() => (isImage(d) ? setViewing(d) : (location.href = fileUrl(d.path)))} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl text-xl text-sky-300" style={{ background: C.high }}>
                    {isImage(d) ? (
                      // eslint-disable-next-line @next/next/no-img-element -- private signed URL
                      <img src={fileUrl(d.path)} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <FiFileText />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px]">{d.name}</span>
                    <span className="block truncate text-xs text-gray-400">
                      {folderLabel(d.category)} · {fmtSize(d.size)}
                    </span>
                  </span>
                </button>
                <button onClick={() => setMenu(d)} aria-label="More" className={`rounded-full p-2.5 text-lg text-gray-400 ${ripple}`}>
                  ⋮
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* FAB */}
      <motion.button
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        onClick={() => setSheet(true)}
        aria-label="Upload"
        className={`fixed right-4 z-40 flex h-14 items-center gap-2 rounded-2xl bg-sky-400 px-5 text-[15px] font-semibold text-[#00131f] shadow-lg shadow-black/40 ${ripple}`}
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 96px)" }}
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
            <SheetItem icon={<FiTrash2 />} label="Delete (needs email approval)" danger onClick={() => requestDelete(menu)} />
          </BottomSheet>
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
        await putWithProgress(signedUrl, file, (pct) => setProgress({ name: file.name, pct }));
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
