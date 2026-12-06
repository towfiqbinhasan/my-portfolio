"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FiLock, FiMail, FiUploadCloud, FiEye, FiDownload, FiTrash2, FiX, FiLogOut, FiFileText, FiClock, FiShield,
} from "react-icons/fi";
import { DOC_CATEGORIES } from "@/lib/adminDocs";

type Doc = { path: string; category: string; name: string; size: number; type: string; created: string };
type Phase = "loading" | "login" | "waiting" | "admin";

const fileUrl = (path: string, download = false) =>
  `/api/admin/file?path=${encodeURIComponent(path)}${download ? "&download=1" : ""}`;
const isImage = (d: Doc) => d.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(d.name);
const fmtSize = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const label = (id: string) => DOC_CATEGORIES.find((c) => c.id === id)?.label ?? id;

const card = "rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-md";
const input =
  "w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none transition focus:border-sky-400/60 focus:bg-sky-500/5";
const btn =
  "btn-press inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_28px_-12px_rgba(14,165,233,0.9)] disabled:opacity-50";

export default function AdminPage() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [exp, setExp] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const check = useCallback(async () => {
    const r = await fetch("/api/admin/session", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ status: "none" }));
    if (r.status === "admin") {
      setExp(r.exp);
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

  // Stable, so the vault doesn't refetch on every clock tick.
  const expire = useCallback(() => logout("Session ended (20 minutes). Log in again."), [logout]);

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
    <main className="relative mx-auto min-h-[80vh] max-w-6xl px-4 py-10 sm:px-6">
      {phase === "loading" && <p className="py-32 text-center text-gray-400">Checking access…</p>}
      {phase === "login" && <Login onSent={() => setPhase("waiting")} />}
      {phase === "waiting" && <Waiting onCancel={() => logout()} />}
      {phase === "admin" && <Vault left={Math.max(0, exp - now)} onLogout={() => logout()} onExpired={expire} />}
    </main>
  );
}

function Shell({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className={`${card} relative mx-auto mt-8 max-w-md overflow-hidden p-8 sm:mt-16`}>
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/70 to-transparent" />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-40"
        style={{ background: "radial-gradient(ellipse 70% 100% at 50% 0%, rgba(14,165,233,0.16), transparent 70%)" }}
      />
      <div className="relative">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15 text-2xl text-sky-300 ring-1 ring-sky-400/30">
          {icon}
        </div>
        <h1 className="mb-6 text-center text-2xl font-bold">
          <span className="bg-gradient-to-r from-sky-400 to-cyan-400 bg-clip-text text-transparent">{title}</span>
        </h1>
        {children}
      </div>
    </div>
  );
}

function Login({ onSent }: { onSent: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }).then((r) => r.json()).catch(() => ({ success: false, message: "Network error." }));
    setBusy(false);
    if (!r.success) return toast.error(r.message || "Login failed.");
    toast.success("Approval email sent.");
    onSent();
  }

  return (
    <Shell icon={<FiLock />} title="Admin Login">
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-sky-300">Email</span>
          <input className={input} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-sky-300">Password</span>
          <input className={input} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className={`${btn} w-full`} disabled={busy}>
          {busy ? "Checking…" : "Log in"}
        </button>
        <p className="text-center text-xs text-gray-400">Every login needs approval from the owner&apos;s email.</p>
      </form>
    </Shell>
  );
}

function Waiting({ onCancel }: { onCancel: () => void }) {
  return (
    <Shell icon={<FiMail className="animate-pulse" />} title="Check your email">
      <p className="text-center text-sm leading-relaxed text-gray-300">
        An approval request with this device&apos;s details was sent to the admin email. Press <strong className="text-white">Approve</strong> there and this page opens by itself.
      </p>
      <div className="mt-6 flex items-center justify-center gap-2 text-xs text-sky-300">
        <span className="h-2 w-2 animate-ping rounded-full bg-sky-400" /> Waiting for approval…
      </div>
      <button onClick={onCancel} className="mx-auto mt-6 block text-xs text-gray-400 underline hover:text-white">
        Cancel
      </button>
    </Shell>
  );
}

function Vault({ left, onLogout, onExpired }: { left: number; onLogout: () => void; onExpired: () => void }) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [filter, setFilter] = useState("all");
  const [category, setCategory] = useState<string>(DOC_CATEGORIES[0].id);
  const [uploading, setUploading] = useState("");
  const [viewing, setViewing] = useState<Doc | null>(null);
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

  const load = useCallback(() => api("GET").then((d) => setDocs(d.docs)).catch((e) => toast.error(e.message)), [api]);
  useEffect(() => {
    load();
  }, [load]);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    for (const file of Array.from(files)) {
      setUploading(file.name);
      try {
        const { signedUrl } = await api("POST", { category, fileName: file.name });
        const put = await fetch(signedUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type || "application/octet-stream" } });
        if (!put.ok) throw new Error(`Upload failed: ${file.name}`);
        toast.success(`Uploaded ${file.name}`);
      } catch (e) {
        toast.error((e as Error).message);
      }
    }
    setUploading("");
    if (fileInput.current) fileInput.current.value = "";
    load();
  }

  async function remove(d: Doc) {
    if (!confirm(`Delete "${d.name}" forever?`)) return;
    try {
      await api("DELETE", { path: d.path });
      toast.success("Deleted.");
      setDocs((all) => all?.filter((x) => x.path !== d.path) ?? null);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const shown = docs?.filter((d) => filter === "all" || d.category === filter) ?? [];
  const mins = Math.floor(left / 60000);
  const secs = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");

  return (
    <div>
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">
            <FiShield /> Private vault
          </p>
          <h1 className="mt-1 text-3xl font-bold">
            <span className="bg-gradient-to-r from-sky-400 to-cyan-400 bg-clip-text text-transparent">My Documents</span>
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-sm ${
              left < 120_000 ? "border-red-400/40 bg-red-500/10 text-red-300" : "border-white/10 bg-white/[0.03] text-gray-200"
            }`}
            title="Session time left"
          >
            <FiClock /> {mins}:{secs}
          </span>
          <button onClick={onLogout} className="btn-press inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-gray-200 hover:border-sky-400/40 hover:bg-sky-500/10">
            <FiLogOut /> Log out
          </button>
        </div>
      </div>

      {/* Upload */}
      <div className={`${card} mb-8 p-5 sm:p-6`}>
        <div className="flex flex-col gap-4 md:flex-row md:items-center">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${input} md:w-64`} aria-label="Category">
            {DOC_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id} className="bg-[#0c1d3d]">
                {c.label}
              </option>
            ))}
          </select>
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              upload(e.dataTransfer.files);
            }}
            className="flex flex-1 cursor-pointer items-center justify-center gap-3 rounded-xl border border-dashed border-sky-400/30 bg-sky-500/[0.04] px-4 py-4 text-sm text-gray-300 transition hover:border-sky-400/70 hover:bg-sky-500/10"
          >
            <FiUploadCloud className="text-xl text-sky-300" />
            {uploading ? `Uploading ${uploading}…` : "Click or drop PDF / image files here"}
            <input ref={fileInput} type="file" multiple accept="application/pdf,image/*" className="sr-only" disabled={!!uploading} onChange={(e) => upload(e.target.files)} />
          </label>
        </div>
      </div>

      {/* Category filter */}
      <div className="scrollbar-hide mb-6 flex gap-2 overflow-x-auto pb-1">
        {[{ id: "all", label: "All" }, ...DOC_CATEGORIES].map((c) => {
          const count = c.id === "all" ? docs?.length : docs?.filter((d) => d.category === c.id).length;
          const active = filter === c.id;
          return (
            <button
              key={c.id}
              onClick={() => setFilter(c.id)}
              className={`btn-press shrink-0 rounded-full border px-4 py-1.5 text-sm transition ${
                active ? "border-sky-400/60 bg-sky-500/20 text-white" : "border-white/10 bg-white/[0.03] text-gray-300 hover:text-white"
              }`}
            >
              {c.label} <span className="ml-1 text-xs text-sky-300">{count ?? "·"}</span>
            </button>
          );
        })}
      </div>

      {/* Grid */}
      {docs === null ? (
        <p className="py-16 text-center text-gray-400">Loading documents…</p>
      ) : shown.length === 0 ? (
        <p className={`${card} py-16 text-center text-gray-400`}>No documents here yet.</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((d) => (
            <div key={d.path} className={`${card} group overflow-hidden transition hover:-translate-y-1 hover:border-sky-400/40`}>
              <button onClick={() => setViewing(d)} className="relative block aspect-[4/3] w-full overflow-hidden bg-black/30" aria-label={`View ${d.name}`}>
                {isImage(d) ? (
                  // eslint-disable-next-line @next/next/no-img-element -- private signed URL, next/image can't optimise it
                  <img src={fileUrl(d.path)} alt={d.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                ) : (
                  <span className="flex h-full w-full flex-col items-center justify-center gap-2 text-sky-300">
                    <FiFileText className="text-5xl" />
                    <span className="text-xs font-semibold tracking-widest">PDF</span>
                  </span>
                )}
                <span className="absolute left-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs text-sky-200 backdrop-blur">{label(d.category)}</span>
              </button>
              <div className="p-4">
                <p className="truncate text-sm font-semibold text-white" title={d.name}>
                  {d.name}
                </p>
                <p className="mt-0.5 text-xs text-gray-400">
                  {fmtSize(d.size)} · {new Date(d.created).toLocaleDateString()}
                </p>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => setViewing(d)} className="btn-press flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/5 py-2 text-xs text-gray-200 hover:bg-sky-500/15">
                    <FiEye /> View
                  </button>
                  <a href={fileUrl(d.path, true)} className="btn-press flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/5 py-2 text-xs text-gray-200 hover:bg-sky-500/15">
                    <FiDownload /> Download
                  </a>
                  <button onClick={() => remove(d)} aria-label={`Delete ${d.name}`} className="btn-press flex items-center justify-center rounded-lg bg-white/5 px-3 py-2 text-xs text-red-300 hover:bg-red-500/15">
                    <FiTrash2 />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {viewing && <Viewer doc={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}

function Viewer({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div role="dialog" aria-modal aria-label={doc.name} className="fixed inset-0 z-[100] flex flex-col bg-[#020817]/95 backdrop-blur-md">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <p className="truncate text-sm font-semibold">{doc.name}</p>
        <div className="flex shrink-0 gap-2">
          <a href={fileUrl(doc.path, true)} className={btn}>
            <FiDownload /> Download
          </a>
          <button onClick={onClose} aria-label="Close" className="btn-press rounded-full border border-white/10 bg-white/5 p-2.5 text-lg hover:bg-white/10">
            <FiX />
          </button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-2 sm:p-4">
        {isImage(doc) ? (
          // eslint-disable-next-line @next/next/no-img-element -- private signed URL
          <img src={fileUrl(doc.path)} alt={doc.name} className="max-h-full max-w-full rounded-lg object-contain" />
        ) : (
          <iframe src={fileUrl(doc.path)} title={doc.name} className="h-full w-full rounded-lg bg-white" />
        )}
      </div>
    </div>
  );
}
