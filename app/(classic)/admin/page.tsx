"use client";
import { landscapePdf } from "@/lib/landscapePdf";
import { downloadPng } from "@/lib/downloadPng";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import toast from "react-hot-toast";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  FiLock, FiMail, FiUploadCloud, FiEye, FiEyeOff, FiDownload, FiTrash2, FiX, FiLogOut, FiFileText,
  FiShield, FiSearch, FiCheck, FiSmartphone, FiFolder, FiHardDrive, FiLayers, FiImage,
  FiEdit3, FiBell, FiScissors, FiRotateCw,
} from "react-icons/fi";
import { DOC_CATEGORIES, DOC_FOLDERS, SESSION_MINUTES } from "@/lib/adminDocs";
import { APK_URL, APP_UA } from "@/lib/contentSections";
import { ACCENT, btn, CAT_ICON, card, ease, input } from "@/components/admin/ui";
import ContentManager from "@/components/admin/ContentManager";
import Approvals from "@/components/admin/Approvals";
import CutTool from "@/components/admin/CutTool";
import PageTurner from "@/components/admin/PageTurner";
import FolderManager from "@/components/admin/FolderManager";

type Doc = { path: string; category: string; name: string; size: number; type: string; created: string };
type Phase = "loading" | "login" | "waiting" | "admin";
type Upload = { name: string; pct: number; index: number; total: number };

const fileUrl = (path: string, download = false) =>
  `/api/admin/file?path=${encodeURIComponent(path)}${download ? "&download=1" : ""}`;
const pdfUrl = (path: string, o: "portrait" | "landscape", pages = "") =>
  `/api/admin/file?path=${encodeURIComponent(path)}&pdf=${o}${pages.trim() ? `&pages=${encodeURIComponent(pages.trim())}` : ""}`;
const isImage = (d: Doc) => d.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(d.name);
const fmtSize = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const folderOf = (id: string) => DOC_FOLDERS.find((f) => f.id === id);
const label = (folderId: string) => folderOf(folderId)?.label ?? folderId;

const spring = { type: "spring", stiffness: 420, damping: 34 } as const;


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

export default function AdminPage() {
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
      if (r.status === "rejected") toast.error("Login was rejected from email.");
      setPhase("login");
    }
  }, []);

  const logout = useCallback(async (msg?: string) => {
    await fetch("/api/admin/session", { method: "DELETE" });
    if (msg) toast(msg);
    setPhase("login");
  }, []);

  // No chatbot here: it would cover the tab bar.
  useEffect(() => {
    document.documentElement.classList.add("in-admin");
    return () => document.documentElement.classList.remove("in-admin");
  }, []);

  // Stable, so the vault doesn't refetch on every clock tick.
  const expire = useCallback(() => logout(`Session ended (${SESSION_MINUTES} minutes). Log in again.`), [logout]);

  // First load: check once. Waiting for the email approval: poll every 3 s.
  useEffect(() => {
    if (phase !== "loading" && phase !== "waiting") return;
    const t = phase === "loading" ? setTimeout(check, 0) : setInterval(check, 3000);
    return () => clearTimeout(t); // also clears intervals
  }, [phase, check]);

  // Session clock: when the 20 minutes run out, lock the page.
  useEffect(() => {
    if (phase !== "admin") return;
    const t = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= exp) expire();
    }, 1000);
    return () => clearInterval(t);
  }, [phase, exp, expire]);

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative mx-auto min-h-[80vh] max-w-6xl px-4 pb-32 pt-6 sm:px-6 sm:py-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={phase}
            initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -16, filter: "blur(6px)" }}
            transition={{ duration: 0.45, ease }}
          >
            {phase === "loading" && <Loading />}
            {phase === "login" && <Login onSent={() => setPhase("waiting")} />}
            {phase === "waiting" && <Waiting onCancel={() => logout()} />}
            {phase === "admin" && <Vault left={Math.max(0, exp - now)} onLogout={() => logout()} onExpired={expire} />}
          </motion.div>
        </AnimatePresence>
      </main>
    </MotionConfig>
  );
}

// The site logo inside a spinning gradient ring, same look as the page loader.
function LogoSpinner({ size = 96, text }: { size?: number; text?: string }) {
  const ring = size + 24;
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative flex items-center justify-center" style={{ width: ring, height: ring }}>
        <motion.span
          aria-hidden
          className="absolute rounded-full bg-sky-500/40 blur-2xl"
          style={{ width: size, height: size }}
          animate={{ scale: [1, 1.18, 1], opacity: [0.35, 0.12, 0.35] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full"
          style={{
            background: "conic-gradient(from 0deg, transparent 0deg, rgba(14,165,233,0.15) 140deg, #0ea5e9 300deg, #22d3ee 360deg)",
            WebkitMask: "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px))",
            mask: "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px))",
          }}
          animate={{ rotate: 360 }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
        />
        <motion.div
          className="relative overflow-hidden rounded-full shadow-2xl shadow-sky-500/40 ring-1 ring-white/10"
          style={{ width: size, height: size }}
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <Image src="/logo.png" alt="Loading" fill sizes={`${size}px`} className="object-cover" priority />
        </motion.div>
      </div>
      {text && <p className="text-[11px] uppercase tracking-[0.35em] text-gray-400">{text}</p>}
    </div>
  );
}

function Loading() {
  return (
    <div className="py-28">
      <LogoSpinner text="Checking access" />
    </div>
  );
}

function Shell({ icon, title, sub, children }: { icon: React.ReactNode; title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className={`${card} relative mx-auto mt-6 max-w-md overflow-hidden p-8 shadow-[0_30px_80px_-30px_rgba(14,165,233,0.45)] sm:mt-14`}>
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/80 to-transparent" />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-48"
        style={{ background: "radial-gradient(ellipse 70% 100% at 50% 0%, rgba(14,165,233,0.2), transparent 70%)" }}
      />
      <div className="relative">
        {/* Icon with a slowly turning gradient ring */}
        <div className="relative mx-auto mb-5 h-16 w-16">
          <span
            aria-hidden
            className="hero-badge-spin absolute -inset-[2px] rounded-[18px]"
            style={{ background: "conic-gradient(from 0deg, transparent, #38bdf8, #22d3ee, transparent 60%)" }}
          />
          <span className="relative flex h-full w-full items-center justify-center rounded-2xl bg-[#071226] text-2xl text-sky-300">
            {icon}
          </span>
        </div>
        <h1 className="text-center text-2xl font-bold">
          <span className="bg-gradient-to-r from-sky-400 to-cyan-300 bg-clip-text text-transparent">{title}</span>
        </h1>
        <p className="mb-7 mt-1.5 text-center text-sm text-gray-400">{sub}</p>
        {children}
      </div>
    </div>
  );
}

function Login({ onSent }: { onSent: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }).then((r) => r.json()).catch(() => ({ success: false, message: "Network error." }));
    setBusy(false);
    if (!r.success) {
      setShake((s) => s + 1);
      return toast.error(r.message || "Login failed.");
    }
    toast.success("Approval email sent.");
    onSent();
  }

  return (
    <Shell icon={<FiLock />} title="Admin Login" sub="Private area. Owner access only.">
      <motion.form
        key={shake}
        onSubmit={submit}
        className="space-y-4"
        animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : undefined}
        transition={{ duration: 0.4 }}
      >
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-sky-300">Email</span>
          <span className="relative block">
            <FiMail className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
            <input className={`${input} pl-11`} type="email" autoComplete="username" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-sky-300">Password</span>
          <span className="relative block">
            <FiLock className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              className={`${input} px-11`}
              type={show ? "text" : "password"}
              autoComplete="current-password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-gray-400 hover:text-white"
            >
              {show ? <FiEyeOff /> : <FiEye />}
            </button>
          </span>
        </label>
        <button className={`${btn} btn-shine mt-2 w-full py-3`} disabled={busy}>
          {busy ? (
            <motion.span
              className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white"
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 0.8, ease: "linear" }}
            />
          ) : (
            <FiShield />
          )}
          {busy ? "Checking…" : "Log in securely"}
        </button>
        <p className="flex items-center justify-center gap-1.5 pt-1 text-center text-xs text-gray-500">
          <FiSmartphone /> Every login must be approved from the owner&apos;s email.
        </p>
      </motion.form>
    </Shell>
  );
}

function Waiting({ onCancel }: { onCancel: () => void }) {
  const steps = [
    { text: "Password checked", done: true },
    { text: "Approval email sent with this device's details", done: true },
    { text: "Press Approve in the email", done: false },
  ];
  return (
    <Shell icon={<FiMail />} title="Check your email" sub="This page opens by itself after you approve.">
      {/* Radar pulse */}
      <div className="relative mx-auto mb-7 flex h-24 w-24 items-center justify-center">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="absolute inset-0 rounded-full border border-sky-400/50"
            initial={{ scale: 0.4, opacity: 0.8 }}
            animate={{ scale: 1.4, opacity: 0 }}
            transition={{ repeat: Infinity, duration: 2.4, delay: i * 0.8, ease: "easeOut" }}
          />
        ))}
        <span className="relative h-14 w-14 overflow-hidden rounded-full ring-2 ring-sky-400/60 shadow-[0_0_30px_rgba(14,165,233,0.6)]">
          <Image src="/logo.png" alt="" fill sizes="56px" className="object-cover" />
        </span>
      </div>
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <motion.li
            key={s.text}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 + i * 0.15, ease }}
            className="flex items-center gap-3 text-sm"
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${
                s.done ? "bg-emerald-500/20 text-emerald-300" : "bg-sky-500/20 text-sky-300"
              }`}
            >
              {s.done ? <FiCheck /> : <span className="h-1.5 w-1.5 animate-ping rounded-full bg-sky-300" />}
            </span>
            <span className={s.done ? "text-gray-400" : "font-medium text-white"}>{s.text}</span>
          </motion.li>
        ))}
      </ol>
      <button onClick={onCancel} className="mx-auto mt-8 block text-xs text-gray-500 underline-offset-4 hover:text-white hover:underline">
        Cancel and go back
      </button>
    </Shell>
  );
}

function TimerRing({ left }: { left: number }) {
  const total = SESSION_MINUTES * 60_000;
  const r = 18;
  const c = 2 * Math.PI * r;
  const low = left < 120_000;
  const mins = Math.floor(left / 60000);
  const secs = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  return (
    <div
      className={`flex items-center gap-3 rounded-full border py-1.5 pl-1.5 pr-4 ${low ? "border-red-400/40 bg-red-500/10" : "border-white/10 bg-white/[0.03]"}`}
      title="Session time left"
    >
      <svg width="44" height="44" viewBox="0 0 44 44" className="-rotate-90" aria-hidden>
        <circle cx="22" cy="22" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
        <circle
          cx="22" cy="22" r={r} fill="none" strokeWidth="4" strokeLinecap="round"
          stroke={low ? "#f87171" : "url(#timerGrad)"}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - left / total)}
          style={{ transition: "stroke-dashoffset 1s linear" }}
        />
        <defs>
          <linearGradient id="timerGrad">
            <stop offset="0%" stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
      </svg>
      <div className="leading-tight">
        <p className={`font-mono text-base font-semibold ${low ? "text-red-300" : "text-white"}`}>
          {mins}:{secs}
        </p>
        <p className="text-[10px] uppercase tracking-widest text-gray-500">Session</p>
      </div>
    </div>
  );
}

function Vault({ left, onLogout, onExpired }: { left: number; onLogout: () => void; onExpired: () => void }) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [cat, setCat] = useState("all");
  const [sub, setSub] = useState("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>(DOC_FOLDERS[0].id); // upload target folder
  const [upload, setUpload] = useState<Upload | null>(null);
  const [dragging, setDragging] = useState(false);
  const [viewing, setViewing] = useState<Doc | null>(null);
  const [cutFirst, setCutFirst] = useState(false);
  const [dlMenu, setDlMenu] = useState<string | null>(null);
  const [dlPages, setDlPages] = useState("");
  const [pendingDel, setPendingDel] = useState<string[]>([]); // paths waiting for email approval
  const [view, setView] = useState<"vault" | "content" | "approvals">("vault");
  const [managing, setManaging] = useState(false);
  const [renaming, setRenaming] = useState<{ path: string; name: string } | null>(null);

  async function rename() {
    if (!renaming) return;
    const doc = docs?.find((x) => x.path === renaming.path);
    if (!doc || !renaming.name.trim() || renaming.name.trim() === doc.name) return setRenaming(null);
    try {
      await api("PATCH", { path: renaming.path, name: renaming.name });
      toast.success("Renamed");
      setRenaming(null);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  const [waiting, setWaiting] = useState(0); // approvals count badge
  const inApp = typeof navigator !== "undefined" && navigator.userAgent.includes(APP_UA);
  const fileInput = useRef<HTMLInputElement>(null);

  const api = useCallback(
    async (method: string, body?: unknown) => {
      const r = await fetch("/api/admin/docs", {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
      });
      if (r.status === 401) onExpired();
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Request failed.");
      return data;
    },
    [onExpired]
  );

  const load = useCallback(
    () =>
      api("GET")
        .then((d: { docs: Doc[] }) => {
          setDocs(d.docs);
          // Approved deletes have vanished from storage: stop waiting for them.
          setPendingDel((p) => p.filter((path) => d.docs.some((doc) => doc.path === path)));
        })
        .catch((e) => toast.error(e.message)),
    [api]
  );
  useEffect(() => {
    load();
  }, [load]);

  async function uploadFiles(files: FileList | null) {
    if (!files?.length || upload) return;
    const list = Array.from(files);
    let ok = 0;
    for (const [index, file] of list.entries()) {
      setUpload({ name: file.name, pct: 0, index, total: list.length });
      try {
        const { signedUrl } = await api("POST", { category, fileName: file.name });
        await putWithProgress(signedUrl, await landscapePdf(file), (pct) => setUpload((u) => u && { ...u, pct }));
        ok++;
      } catch (e) {
        toast.error((e as Error).message);
      }
    }
    setUpload(null);
    if (fileInput.current) fileInput.current.value = "";
    if (ok) toast.success(`${ok} file${ok > 1 ? "s" : ""} uploaded to ${label(category)}`);
    selectTab(folderOf(category)!.cat, folderOf(category)!.sub || "all");
    load();
  }

  // Opening a tab also points the upload box at that folder.
  function selectTab(nextCat: string, nextSub = "all") {
    setCat(nextCat);
    setSub(nextSub);
    const c = DOC_CATEGORIES.find((x) => x.id === nextCat);
    if (c) setCategory(c.subs ? `${c.id}-${nextSub === "all" ? c.subs[0].id : nextSub}` : c.id);
  }

  const [confirmDel, setConfirmDel] = useState<Doc | null>(null);
  const remove = (d: Doc) => setConfirmDel(d);

  async function sendDeleteRequest(d: Doc) {
    try {
      await api("DELETE", { path: d.path });
      toast.success("Approval email sent. Approve it to delete.");
      setPendingDel((p) => [...p, d.path]);
      setConfirmDel(null);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  // While a delete waits for approval, refresh every 5 s so the card disappears once approved.
  useEffect(() => {
    if (!pendingDel.length) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [pendingDel.length, load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (docs ?? []).filter((d) => {
      const f = folderOf(d.category);
      return (cat === "all" || f?.cat === cat) && (sub === "all" || f?.sub === sub) && (!q || d.name.toLowerCase().includes(q));
    });
  }, [docs, cat, sub, query]);

  const countIn = (c: string, s = "all") =>
    docs?.filter((d) => {
      const f = folderOf(d.category);
      return (c === "all" || f?.cat === c) && (s === "all" || f?.sub === s);
    }).length;
  const subs = DOC_CATEGORIES.find((c) => c.id === cat)?.subs;

  const stats = [
    { icon: FiLayers, label: "Documents", value: docs ? String(docs.length) : "–" },
    { icon: FiHardDrive, label: "Storage used", value: docs ? fmtSize(docs.reduce((s, d) => s + d.size, 0)) : "–" },
    {
      icon: FiFolder,
      label: "Folders filled",
      value: docs ? `${new Set(docs.map((d) => d.category)).size} / ${DOC_FOLDERS.length}` : "–",
    },
  ];

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl shadow-[0_0_30px_-6px_rgba(14,165,233,0.7)] ring-1 ring-sky-400/40 sm:h-16 sm:w-16">
            <Image src="/logo.png" alt="" fill sizes="64px" className="object-cover" priority />
          </span>
          <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">
            <FiShield /> Private vault
          </p>
          <h1 className="mt-1 text-2xl font-bold sm:text-4xl">
            Welcome back, <span className="bg-gradient-to-r from-sky-400 to-cyan-300 bg-clip-text text-transparent">Towfiq</span>
          </h1>
          <p className="mt-1 hidden text-sm text-gray-400 xs:block">Your documents, website content and approvals, in one safe place.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <TimerRing left={left} />
          {!inApp && (
            <a href={APK_URL} className={`${btn} py-3`} title="Android app: edit the website and approve requests from your phone">
              <FiSmartphone /> Get the app
            </a>
          )}
          <button
            onClick={onLogout}
            className="btn-press inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-gray-200 hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-200"
          >
            <FiLogOut /> Log out
          </button>
        </div>
      </div>

      {/* Main sections */}
      <div
        className="fixed inset-x-3 bottom-3 z-[150] grid grid-cols-3 gap-1 rounded-3xl border border-white/10 bg-[#071226]/90 p-1.5 shadow-[0_20px_60px_-10px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:static sm:mb-6 sm:gap-1.5 sm:rounded-2xl sm:bg-white/[0.02] sm:shadow-none"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        {([
          { id: "vault", label: "Vault", icon: FiShield },
          { id: "content", label: "Website", icon: FiEdit3 },
          { id: "approvals", label: "Approvals", icon: FiBell },
        ] as const).map((t) => (
          <button
            key={t.id}
            onClick={() => setView(t.id)}
            aria-pressed={view === t.id}
            className={`btn-press relative flex flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[11px] font-medium transition-colors sm:flex-row sm:gap-2 sm:rounded-xl sm:py-2.5 sm:text-sm ${
              view === t.id ? "text-white" : "text-gray-400 hover:text-white"
            }`}
          >
            {view === t.id && (
              <motion.span layoutId="mainView" className="absolute inset-0 rounded-xl bg-gradient-to-r from-sky-500/25 to-cyan-400/15 ring-1 ring-sky-400/50" transition={spring} />
            )}
            <t.icon className="relative text-lg sm:text-base" />
            <span className="relative">{t.label}</span>
            {t.id === "approvals" && waiting > 0 && (
              <span className="absolute right-[22%] top-1 rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white sm:relative sm:right-auto sm:top-auto sm:text-[11px]">{waiting}</span>
            )}
          </button>
        ))}
      </div>

      {/* Kept mounted (hidden) so the approvals badge keeps refreshing */}
      <div hidden={view !== "approvals"}>
        <Approvals onExpired={onExpired} onCount={setWaiting} />
      </div>
      {view === "content" && <ContentManager onExpired={onExpired} />}

      {view === "vault" && (
      <>
      {/* Stats */}
      <div className="mb-6 grid grid-cols-1 gap-3 xs:grid-cols-3">
        {stats.map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + i * 0.08, ease }}
            className={`${card} flex items-center gap-3 p-4`}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/20">
              <s.icon />
            </span>
            <div>
              <p className="text-lg font-bold text-white">{s.value}</p>
              <p className="text-xs text-gray-400">{s.label}</p>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Upload */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, ease }}
        className={`${card} mb-8 p-4 sm:p-5`}
      >
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-white">Upload documents</h2>
          <label className="flex items-center gap-2 text-sm text-gray-400">
            Save to
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-sm text-white outline-none focus:border-sky-400/60"
            >
              {DOC_CATEGORIES.map((c) =>
                c.subs ? (
                  <optgroup key={c.id} label={c.label} className="bg-[#0c1d3d]">
                    {c.subs.map((s) => (
                      <option key={s.id} value={`${c.id}-${s.id}`} className="bg-[#0c1d3d]">
                        {c.label} · {s.label}
                      </option>
                    ))}
                  </optgroup>
                ) : (
                  <option key={c.id} value={c.id} className="bg-[#0c1d3d]">
                    {c.label}
                  </option>
                )
              )}
            </select>
          </label>
        </div>
        <motion.label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            uploadFiles(e.dataTransfer.files);
          }}
          animate={{ scale: dragging ? 1.015 : 1 }}
          className={`relative flex cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border-2 border-dashed px-4 py-9 text-center transition-colors ${
            dragging ? "border-sky-400 bg-sky-500/15" : "border-sky-400/25 bg-sky-500/[0.04] hover:border-sky-400/60 hover:bg-sky-500/10"
          } ${upload ? "pointer-events-none" : ""}`}
        >
          {upload ? (
            <div className="w-full max-w-md">
              <p className="mb-2 truncate text-sm text-white">
                Uploading <span className="font-semibold">{upload.name}</span>
                {upload.total > 1 && <span className="text-gray-400"> ({upload.index + 1} of {upload.total})</span>}
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300"
                  animate={{ width: `${upload.pct}%` }}
                  transition={{ ease: "easeOut" }}
                />
              </div>
              <p className="mt-1.5 font-mono text-xs text-sky-300">{upload.pct}%</p>
            </div>
          ) : (
            <>
              <motion.span
                animate={{ y: [0, -6, 0] }}
                transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}
                className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500/25 to-cyan-400/10 text-3xl text-sky-300 ring-1 ring-sky-400/30"
              >
                <FiUploadCloud />
              </motion.span>
              <p className="text-sm font-medium text-white">
                {dragging ? "Drop to upload" : <>Drag files here or <span className="text-sky-300 underline underline-offset-4">browse</span></>}
              </p>
              <p className="text-xs text-gray-500">PDF, JPG, PNG, WEBP · up to 50 MB each · into {label(category)}</p>
            </>
          )}
          <input
            ref={fileInput}
            type="file"
            multiple
            accept="application/pdf,image/*"
            className="sr-only"
            disabled={!!upload}
            onChange={(e) => uploadFiles(e.target.files)}
          />
        </motion.label>
      </motion.div>

      {/* Search + category filter */}
      <div className="mb-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="relative max-w-sm flex-1">
            <FiSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
            <input className={`${input} py-2.5 pl-11`} placeholder="Search by file name…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <button
            onClick={() => setManaging(true)}
            disabled={!docs}
            className="btn-press inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-gray-200 hover:border-sky-400/40 hover:text-white disabled:opacity-50"
          >
            <FiFolder /> <span className="hidden xs:inline">Manage folders</span>
          </button>
        </div>
        {/* Main tabs: equal-size grid, so rows line up */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {[{ id: "all", label: "All" }, ...DOC_CATEGORIES].map((c) => {
            const Icon = CAT_ICON[c.id] ?? FiFolder;
            const active = cat === c.id;
            return (
              <button
                key={c.id}
                onClick={() => selectTab(c.id)}
                aria-pressed={active}
                className={`btn-press relative flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                  active ? "border-sky-400/60 text-white" : "border-white/10 bg-white/[0.03] text-gray-300 hover:border-white/25 hover:text-white"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="activeTab"
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-sky-500/25 to-cyan-400/15 shadow-[0_0_28px_-8px_rgba(14,165,233,0.7)]"
                    transition={spring}
                  />
                )}
                <span className="relative flex min-w-0 items-center gap-2">
                  <Icon className="shrink-0" style={{ color: active ? "#7dd3fc" : ACCENT[c.id] ?? "#94a3b8" }} />
                  <span className="truncate">{c.label}</span>
                </span>
                <span className={`relative rounded-full px-2 py-0.5 text-xs ${active ? "bg-sky-400/20 text-sky-200" : "bg-white/5 text-sky-300"}`}>
                  {countIn(c.id) ?? "·"}
                </span>
              </button>
            );
          })}
        </div>

        {/* Sub tabs slide open for PSC / JSC / SSC / HSC / Varsity / NID */}
        <AnimatePresence initial={false}>
          {subs && (
            <motion.div
              key="subs"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-white/[0.02] p-1.5 sm:flex sm:flex-wrap sm:items-center">
                {[{ id: "all", label: `All ${DOC_CATEGORIES.find((c) => c.id === cat)?.label}` }, ...subs].map((s, i) => {
                  const active = sub === s.id;
                  return (
                    <motion.button
                      key={`${cat}-${s.id}`}
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04, ease }}
                      onClick={() => selectTab(cat, s.id)}
                      aria-pressed={active}
                      className={`btn-press relative flex items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left text-sm transition-colors sm:justify-start ${
                        active ? "text-white" : "text-gray-400 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      {active && (
                        <motion.span layoutId="activeSub" className="absolute inset-0 rounded-xl bg-sky-500/20 ring-1 ring-sky-400/50" transition={spring} />
                      )}
                      <span className="relative">{s.label}</span>
                      <span className="relative text-xs text-sky-300">{countIn(cat, s.id) ?? "·"}</span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Grid */}
      {docs === null ? (
        <div className={`${card} py-16`}>
          <LogoSpinner size={72} text="Loading documents" />
        </div>
      ) : shown.length === 0 ? (
        <motion.div
          key={`empty-${cat}-${sub}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease }}
          className={`${card} flex flex-col items-center gap-3 py-16 text-center`}
        >
          <motion.span
            animate={{ y: [0, -8, 0], rotate: [0, -4, 4, 0] }}
            transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
            className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 text-3xl text-sky-300/70 ring-1 ring-white/10"
          >
            <FiFolder />
          </motion.span>
          <p className="font-medium text-white">{query ? "Nothing matches your search" : "No documents here yet"}</p>
          <p className="text-sm text-gray-400">{query ? "Try another name." : `Upload a file above. It goes to ${label(category)}.`}</p>
        </motion.div>
      ) : (
        <motion.div
          key={`grid-${cat}-${sub}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease }}
          className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <AnimatePresence mode="popLayout">
            {shown.map((d, i) => {
              const accent = ACCENT[folderOf(d.category)?.cat ?? ""] ?? "#38bdf8";
              return (
                <motion.div
                  key={d.path}
                  layout
                  initial={{ opacity: 0, y: 24, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
                  transition={{ delay: Math.min(i * 0.05, 0.4), ease }}
                  whileHover={{ y: -6 }}
                  className={`${card} group overflow-hidden transition-[border-color,box-shadow] duration-300 hover:border-sky-400/40 hover:shadow-[0_20px_50px_-20px_rgba(14,165,233,0.5)]`}
                >
                  <button onClick={() => setViewing(d)} className="relative block aspect-[4/3] w-full overflow-hidden bg-black/30" aria-label={`View ${d.name}`}>
                    {isImage(d) ? (
                      // eslint-disable-next-line @next/next/no-img-element -- private signed URL, next/image can't optimise it
                      <img src={fileUrl(d.path)} alt={d.name} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-110" />
                    ) : (
                      <span
                        className="flex h-full w-full flex-col items-center justify-center gap-3"
                        style={{ background: `radial-gradient(circle at 50% 40%, ${accent}33, transparent 70%)`, color: accent }}
                      >
                        <FiFileText className="text-6xl transition duration-500 group-hover:-translate-y-1 group-hover:scale-110" />
                        <span className="rounded-md px-2 py-0.5 text-[11px] font-bold tracking-widest ring-1" style={{ boxShadow: `inset 0 0 0 1px ${accent}55` }}>
                          PDF
                        </span>
                      </span>
                    )}
                    {pendingDel.includes(d.path) && (
                      <span className="absolute inset-x-3 bottom-3 z-10 flex items-center justify-center gap-2 rounded-full bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-100 ring-1 ring-red-400/40 backdrop-blur">
                        <FiMail className="animate-pulse" /> Waiting for email approval to delete
                      </span>
                    )}
                    {/* Hover veil */}
                    <span className="absolute inset-0 flex items-center justify-center bg-[#020817]/60 opacity-0 backdrop-blur-[2px] transition duration-300 group-hover:opacity-100">
                      <span className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white ring-1 ring-white/20">
                        <FiEye /> Open
                      </span>
                    </span>
                    <span
                      className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-xs text-white backdrop-blur"
                      style={{ boxShadow: `inset 0 0 0 1px ${accent}66` }}
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />
                      {label(d.category)}
                    </span>
                  </button>
                  <div className="p-4">
                    {renaming?.path === d.path ? (
                      <input
                        autoFocus
                        className={`${input} py-1.5 text-sm`}
                        value={renaming.name}
                        onChange={(e) => setRenaming({ path: d.path, name: e.target.value })}
                        onKeyDown={(e) => (e.key === "Enter" ? rename() : e.key === "Escape" && setRenaming(null))}
                        onBlur={rename}
                        aria-label="New file name"
                      />
                    ) : (
                      <p className="flex items-center gap-2 text-sm font-semibold text-white" title={d.name}>
                        {isImage(d) ? <FiImage className="shrink-0 text-gray-400" /> : <FiFileText className="shrink-0 text-gray-400" />}
                        <span className="truncate">{d.name}</span>
                        <button
                          onClick={() => setRenaming({ path: d.path, name: d.name })}
                          aria-label={`Rename ${d.name}`}
                          title="Rename"
                          className="btn-press ml-auto shrink-0 rounded-md p-1 text-gray-400 hover:bg-white/10 hover:text-white"
                        >
                          <FiEdit3 />
                        </button>
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-gray-400">
                      {fmtSize(d.size)} · {new Date(d.created).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button onClick={() => setViewing(d)} className="btn-press flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/5 py-2 text-xs text-gray-200 hover:bg-sky-500/15 hover:text-white">
                        <FiEye /> View
                      </button>
                      <div className="relative flex flex-1">
                        <button
                          onClick={() => (setDlMenu(dlMenu === d.path ? null : d.path), setDlPages(""))}
                          aria-expanded={dlMenu === d.path}
                          className="btn-press flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/5 py-2 text-xs text-gray-200 hover:bg-sky-500/15 hover:text-white"
                        >
                          <FiDownload /> Download
                        </button>
                        {dlMenu === d.path && (
                          <>
                            <div className="fixed inset-0 z-10" onClick={() => setDlMenu(null)} />
                            <div role="menu" className="absolute bottom-full left-0 z-20 mb-2 w-52 overflow-hidden rounded-xl border border-white/10 bg-[#0b1324] py-1 text-xs shadow-2xl">
                              {!isImage(d) && (
                                <label className="flex items-center gap-2 border-b border-white/10 px-3 py-2 text-gray-400">
                                  Pages
                                  <input
                                    value={dlPages}
                                    onChange={(e) => setDlPages(e.target.value.replace(/[^\d,\s-]/g, ""))}
                                    placeholder="all · e.g. 1 or 1-2"
                                    inputMode="numeric"
                                    className="min-w-0 flex-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-white outline-none placeholder:text-gray-500 focus:border-sky-400/60"
                                  />
                                </label>
                              )}
                              {[
                                { label: "Original file", icon: <FiDownload />, href: fileUrl(d.path, true) },
                                ...(/\.(webp|gif)$/i.test(d.name)
                                  ? []
                                  : [
                                      { label: "PDF · vertical (A4)", icon: <FiFileText />, href: pdfUrl(d.path, "portrait", dlPages) },
                                      { label: "PDF · horizontal (A4)", icon: <FiFileText />, href: pdfUrl(d.path, "landscape", dlPages) },
                                    ]),
                              ].map((o) => (
                                <a key={o.label} role="menuitem" href={o.href} onClick={() => setDlMenu(null)} className="flex items-center gap-2 px-3 py-2 text-gray-200 hover:bg-sky-500/15 hover:text-white">
                                  {o.icon} {o.label}
                                </a>
                              ))}
                              <button
                                role="menuitem"
                                onClick={() => (setDlMenu(null), setCutFirst(true), setViewing(d))}
                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-gray-200 hover:bg-sky-500/15 hover:text-white"
                              >
                                <FiScissors /> Cut a part (PNG / PDF)
                              </button>
                              {([
                                ["PNG image", undefined],
                                ["PNG · vertical (A4)", "portrait"],
                                ["PNG · horizontal (A4)", "landscape"],
                              ] as const).map(([text, o]) => (
                                <button
                                  key={text}
                                  role="menuitem"
                                  onClick={() => {
                                    setDlMenu(null);
                                    toast.promise(downloadPng(fileUrl(d.path), d.name, o, dlPages), { loading: "Making PNG…", success: "PNG downloaded", error: (e) => e.message });
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-gray-200 hover:bg-sky-500/15 hover:text-white"
                                >
                                  <FiImage /> {text}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                      <button
                        onClick={() => remove(d)}
                        disabled={pendingDel.includes(d.path)}
                        aria-label={`Delete ${d.name}`}
                        title={pendingDel.includes(d.path) ? "Waiting for email approval" : "Delete (needs email approval)"}
                        className="btn-press flex items-center justify-center gap-1.5 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300 ring-1 ring-red-400/20 hover:bg-red-500/20 disabled:opacity-50"
                      >
                        {pendingDel.includes(d.path) ? <FiMail className="animate-pulse" /> : <FiTrash2 />}
                        <span className="hidden xs:inline">Delete</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}
      </>
      )}

      <AnimatePresence>
        {managing && docs && (
          <FolderManager
            counts={docs.reduce<Record<string, number>>((m, d) => ({ ...m, [d.category]: (m[d.category] ?? 0) + 1 }), {})}
            onClose={() => setManaging(false)}
            onExpired={onExpired}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>{viewing && <Viewer doc={viewing} cut={cutFirst} onClose={() => (setViewing(null), setCutFirst(false))} />}</AnimatePresence>
      <AnimatePresence>
        {confirmDel && <ConfirmDelete doc={confirmDel} onCancel={() => setConfirmDel(null)} onConfirm={() => sendDeleteRequest(confirmDel)} />}
      </AnimatePresence>
    </div>
  );
}

function ConfirmDelete({ doc, onCancel, onConfirm }: { doc: Doc; onCancel: () => void; onConfirm: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const accent = ACCENT[folderOf(doc.category)?.cat ?? ""] ?? "#38bdf8";

  useEffect(() => {
    cancelRef.current?.focus(); // safe default: Enter cancels
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => e.target === e.currentTarget && !busy && onCancel()}
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-[#020817]/80 p-4 backdrop-blur-sm"
    >
      <motion.div
        role="alertdialog"
        aria-modal
        aria-labelledby="del-title"
        aria-describedby="del-desc"
        initial={{ opacity: 0, y: 24, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.96 }}
        transition={{ duration: 0.3, ease }}
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-red-400/20 bg-[#0a1428] p-6 shadow-[0_30px_80px_-20px_rgba(220,38,38,0.45)] sm:p-7"
      >
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-red-400/70 to-transparent" />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-40"
          style={{ background: "radial-gradient(ellipse 70% 100% at 50% 0%, rgba(239,68,68,0.16), transparent 70%)" }}
        />
        <div className="relative">
          <div className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center">
            <motion.span
              aria-hidden
              className="absolute inset-0 rounded-2xl bg-red-500/20"
              animate={{ scale: [1, 1.25, 1], opacity: [0.6, 0, 0.6] }}
              transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}
            />
            <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/15 text-3xl text-red-300 ring-1 ring-red-400/40">
              <FiTrash2 />
            </span>
          </div>

          <h2 id="del-title" className="text-center text-xl font-bold text-white">
            Delete this document?
          </h2>

          {/* The file */}
          <div className="mt-5 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl"
              style={{ background: `${accent}22`, color: accent }}
            >
              {isImage(doc) ? <FiImage /> : <FiFileText />}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white" title={doc.name}>
                {doc.name}
              </p>
              <p className="text-xs text-gray-400">
                {label(doc.category)} · {fmtSize(doc.size)}
              </p>
            </div>
          </div>

          <div id="del-desc" className="mt-4 flex gap-3 rounded-2xl border border-sky-400/20 bg-sky-500/[0.06] p-3 text-sm text-gray-300">
            <FiMail className="mt-0.5 shrink-0 text-sky-300" />
            <p>
              An approval email goes to the owner with this device and location. The file is deleted{" "}
              <span className="font-semibold text-white">only after you approve it</span> there. This cannot be undone.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <button
              ref={cancelRef}
              onClick={onCancel}
              disabled={busy}
              className="btn-press rounded-full border border-white/15 bg-white/5 py-3 text-sm font-medium text-gray-200 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-sky-400/60 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={async () => {
                setBusy(true);
                await onConfirm();
                setBusy(false);
              }}
              disabled={busy}
              className="btn-press inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-red-600 to-rose-500 py-3 text-sm font-semibold text-white shadow-[0_10px_28px_-12px_rgba(239,68,68,0.9)] outline-none focus-visible:ring-2 focus-visible:ring-red-300/70 disabled:opacity-60"
            >
              {busy ? (
                <motion.span
                  className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white"
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 0.8, ease: "linear" }}
                />
              ) : (
                <FiMail />
              )}
              {busy ? "Sending…" : "Send approval"}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}

function Viewer({ doc, cut = false, onClose }: { doc: Doc; cut?: boolean; onClose: () => void }) {
  const [cutting, setCutting] = useState(cut);
  const [turning, setTurning] = useState(false);
  const [ver, setVer] = useState(0); // bumped after saving page turns, so the preview reloads
  const src = `${fileUrl(doc.path)}${ver ? `&v=${ver}` : ""}`;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  // Portal to <body>: the page's animated wrapper (transform/filter) would otherwise trap
  // this "fixed" overlay inside the page, leaving the navbar and page scroll exposed.
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal
      aria-label={doc.name}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[10000] flex flex-col overscroll-contain bg-[#020817]/95 backdrop-blur-md"
    >
      <motion.div
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.05, ease }}
        className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{doc.name}</p>
          <p className="text-xs text-gray-400">
            {label(doc.category)} · {fmtSize(doc.size)}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <a href={fileUrl(doc.path, true)} className={btn}>
            <FiDownload /> <span className="hidden xs:inline">Download</span>
          </a>
          {!isImage(doc) && (
            <button onClick={() => (setTurning(!turning), setCutting(false))} className={btn} title="Turn pages vertical or horizontal and save">
              <FiRotateCw /> <span className="hidden sm:inline">{turning ? "View" : "Pages"}</span>
            </button>
          )}
          <button onClick={() => (setCutting(!cutting), setTurning(false))} className={btn} title="Cut a part and download it as PNG or PDF">
            <FiScissors /> <span className="hidden sm:inline">{cutting ? "View" : "Cut"}</span>
          </button>
          {!/\.(webp|gif)$/i.test(doc.name) && (
            <>
              <a href={pdfUrl(doc.path, "portrait")} className={btn} title="Download as A4 PDF, vertical">
                <FiFileText /> <span className="hidden sm:inline">PDF</span> ↕
              </a>
              <a href={pdfUrl(doc.path, "landscape")} className={btn} title="Download as A4 PDF, horizontal">
                <FiFileText /> <span className="hidden sm:inline">PDF</span> ↔
              </a>
            </>
          )}
          <button onClick={onClose} aria-label="Close" className="btn-press rounded-full border border-white/10 bg-white/5 p-2.5 text-lg hover:bg-white/10">
            <FiX />
          </button>
        </div>
      </motion.div>
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        transition={{ duration: 0.35, ease }}
        className="flex min-h-0 flex-1 items-center justify-center p-2 sm:p-4"
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        {turning ? (
          <PageTurner url={src} path={doc.path} onSaved={() => (setVer(Date.now()), setTurning(false))} />
        ) : cutting ? (
          <CutTool url={src} name={doc.name} />
        ) : isImage(doc) ? (
          // eslint-disable-next-line @next/next/no-img-element -- private signed URL
          <img src={fileUrl(doc.path)} alt={doc.name} className="max-h-full max-w-full rounded-lg object-contain shadow-2xl" />
        ) : (
          <iframe key={ver} src={src} title={doc.name} className="h-full w-full rounded-lg bg-white" />
        )}
      </motion.div>
    </motion.div>,
    document.body
  );
}
