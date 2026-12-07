"use client";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { AnimatePresence, motion } from "framer-motion";
import {
  FiPlus, FiEdit2, FiTrash2, FiArrowUp, FiArrowDown, FiX, FiSave, FiUpload, FiFileText, FiRefreshCw,
} from "react-icons/fi";
import { CONTENT_SECTIONS, previewUrl } from "@/lib/contentSections";
import { adminFetch, btn, card, ease, ghostBtn, input } from "./ui";

type Item = Record<string, unknown>;

const isMediaPath = (v: unknown) => typeof v === "string" && /\.(png|jpe?g|webp|gif|svg|pdf)$/i.test(v);
const isMediaKey = (k: string) => /image|logo|photo|poster|thumbnail|cover|pdf/i.test(k) && !/link|url/i.test(k);
const isLongKey = (k: string) => /desc|details|text|bio|about|summary|paragraph|reason/i.test(k);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const human = (k: string) => k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ").replace(/^./, (c) => c.toUpperCase());

const TITLE_KEYS = ["title", "name", "role", "degree", "caption", "heading", "company"];
const firstOf = (it: Item, keys: string[]) => keys.map((k) => it[k]).find((v) => typeof v === "string" && v) as string | undefined;
const titleOf = (it: Item, i: number) => firstOf(it, TITLE_KEYS) ?? `Item ${i + 1}`;
const subOf = (it: Item) =>
  firstOf(it, ["company", "issuer", "institute", "organization", "conferenceName", "journalName", "location", "group", "duration", "date", "year"]);
const thumbOf = (it: Item) =>
  Object.entries(it).map(([k, v]) => (isStrings(v) && isMediaKey(k) ? v[0] : v)).find((v) => typeof v === "string" && /\.(png|jpe?g|webp|gif)$/i.test(v)) as
    | string
    | undefined;

// Empty value with the same shape, for "Add new".
function blank(v: unknown): unknown {
  if (typeof v === "string") return "";
  if (typeof v === "number") return 0;
  if (typeof v === "boolean") return false;
  if (Array.isArray(v)) return [];
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, blank(x)]));
  return "";
}

// Phone photos are huge; shrink before upload (the API body limit is ~4 MB).
async function toBase64(file: File): Promise<{ name: string; base64: string }> {
  let blob: Blob = file;
  let name = file.name;
  if (/^image\/(jpeg|png|webp)$/.test(file.type) && file.size > 1_200_000) {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), "image/jpeg", 0.85));
    name = name.replace(/\.\w+$/, ".jpg");
  }
  if (blob.size > 2_900_000) throw new Error("File too big (max ~3 MB).");
  const url = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(new Error("Could not read file."));
    r.readAsDataURL(blob);
  });
  return { name, base64: url.split(",")[1] };
}

export default function ContentManager({ onExpired }: { onExpired: () => void }) {
  const [section, setSection] = useState<string>(CONTENT_SECTIONS[0].id);
  const [data, setData] = useState<unknown>(null);
  const [sha, setSha] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ index: number; item: Item } | null>(null); // index -1 = new item
  const [saving, setSaving] = useState(false);
  const [armed, setArmed] = useState<number | null>(null); // delete needs a second tap

  const load = useCallback(() => {
    adminFetch(`/api/admin/content?section=${section}`, onExpired)
      .then((r) => {
        setData(r.data);
        setSha(r.sha);
      })
      .catch((e) => toast.error(e.message));
  }, [section, onExpired]);
  useEffect(load, [load]);

  async function save(next: unknown, msg = "Saved") {
    setSaving(true);
    try {
      const r = await adminFetch("/api/admin/content", onExpired, "PUT", { section, data: next, sha });
      setSha(r.sha);
      setData(next);
      setEditing(null);
      toast.success(`${msg}. Live on the website in about 2 minutes.`);
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  const list = Array.isArray(data) ? (data as Item[]) : null;
  const label = CONTENT_SECTIONS.find((s) => s.id === section)!.label;

  function addNew() {
    const keys: Item = {};
    for (const it of list ?? []) for (const [k, v] of Object.entries(it)) if (!(k in keys)) keys[k] = blank(v);
    if ("id" in keys) keys.id = String(Date.now());
    if (!Object.keys(keys).length) Object.assign(keys, { title: "", description: "", image: "" });
    setEditing({ index: -1, item: keys });
  }

  function move(i: number, d: -1 | 1) {
    const next = [...list!];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    save(next, "Order saved");
  }

  return (
    <div className="space-y-5">
      {/* Section picker */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {CONTENT_SECTIONS.map((s) => {
          const active = s.id === section;
          return (
            <button
              key={s.id}
              onClick={() => {
                setSection(s.id);
                setData(null);
                setArmed(null);
              }}
              aria-pressed={active}
              className={`btn-press relative rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${
                active ? "border-sky-400/60 text-white" : "border-white/10 bg-white/[0.03] text-gray-300 hover:border-white/25 hover:text-white"
              }`}
            >
              {active && (
                <motion.span layoutId="contentTab" className="absolute inset-0 rounded-xl bg-gradient-to-r from-sky-500/25 to-cyan-400/15" />
              )}
              <span className="relative">{s.label}</span>
            </button>
          );
        })}
      </div>

      <div className={`${card} p-4 sm:p-5`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-white">{label}</h2>
            <p className="text-xs text-gray-400">
              {list ? `${list.length} item${list.length === 1 ? "" : "s"} · ` : ""}changes go live on the website after a short redeploy
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                setData(null);
                load();
              }}
              className={ghostBtn}
              aria-label="Reload"
            >
              <FiRefreshCw /> <span className="hidden xs:inline">Reload</span>
            </button>
            {list && (
              <button onClick={addNew} className={btn} disabled={saving}>
                <FiPlus /> Add new
              </button>
            )}
          </div>
        </div>

        {data === null ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-white/[0.04]" />
            ))}
          </div>
        ) : list ? (
          list.length === 0 ? (
            <p className="py-10 text-center text-sm text-gray-400">Nothing here yet. Press “Add new”.</p>
          ) : (
            <ul className="space-y-2">
              <AnimatePresence initial={false}>
                {list.map((it, i) => {
                  const thumb = thumbOf(it);
                  return (
                    <motion.li
                      key={String(it.id ?? `${titleOf(it, i)}-${i}`)}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.25, ease }}
                      className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-2.5"
                    >
                      <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-white/5">
                        {thumb && (
                          // eslint-disable-next-line @next/next/no-img-element -- may not be deployed yet, read from GitHub
                          <img src={previewUrl(thumb)} alt="" className="h-full w-full object-cover" loading="lazy" />
                        )}
                      </span>
                      <button onClick={() => setEditing({ index: i, item: it })} className="min-w-0 flex-1 text-left">
                        <p className="truncate text-sm font-medium text-white">{titleOf(it, i)}</p>
                        {subOf(it) && <p className="truncate text-xs text-gray-400">{subOf(it)}</p>}
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <button onClick={() => move(i, -1)} disabled={i === 0 || saving} className={`${ghostBtn} hidden px-2 sm:inline-flex`} aria-label="Move up">
                          <FiArrowUp />
                        </button>
                        <button onClick={() => move(i, 1)} disabled={i === list.length - 1 || saving} className={`${ghostBtn} hidden px-2 sm:inline-flex`} aria-label="Move down">
                          <FiArrowDown />
                        </button>
                        <button onClick={() => setEditing({ index: i, item: it })} className={`${ghostBtn} px-2.5`} aria-label="Edit">
                          <FiEdit2 />
                        </button>
                        <button
                          onClick={() => {
                            if (armed !== i) {
                              setArmed(i);
                              setTimeout(() => setArmed((a) => (a === i ? null : a)), 3000);
                              return;
                            }
                            setArmed(null);
                            save(list.filter((_, j) => j !== i), "Deleted");
                          }}
                          disabled={saving}
                          className={`btn-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs ring-1 transition-colors ${
                            armed === i ? "bg-red-500 text-white ring-red-400" : "bg-red-500/10 text-red-300 ring-red-400/20 hover:bg-red-500/20"
                          }`}
                          aria-label={armed === i ? "Tap again to delete" : "Delete"}
                        >
                          <FiTrash2 />
                          {armed === i && <span>Sure?</span>}
                        </button>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )
        ) : (
          <ItemForm
            key={sha ?? "obj"}
            item={data as Item}
            section={section}
            saving={saving}
            onExpired={onExpired}
            onSave={(it) => save(it)}
          />
        )}
      </div>

      <AnimatePresence>
        {editing && list && (
          <Sheet title={editing.index < 0 ? `New · ${label}` : `Edit · ${titleOf(editing.item, editing.index)}`} onClose={() => !saving && setEditing(null)}>
            <ItemForm
              item={editing.item}
              section={section}
              saving={saving}
              onExpired={onExpired}
              onSave={(it) => save(editing.index < 0 ? [it, ...list] : list.map((x, j) => (j === editing.index ? it : x)), editing.index < 0 ? "Added" : "Saved")}
            />
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  );
}

// Full screen on phones, centered panel on desktop.
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);
  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="fixed inset-0 z-[10000] flex items-end justify-center bg-[#020817]/80 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <motion.div
        role="dialog"
        aria-modal
        aria-label={title}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ duration: 0.3, ease }}
        className="flex max-h-[100dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#0a1428] sm:max-h-[90vh] sm:max-w-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <h2 className="truncate font-semibold text-white">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="btn-press rounded-full border border-white/10 bg-white/5 p-2 hover:bg-white/10">
            <FiX />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </motion.div>
    </motion.div>,
    document.body
  );
}

function ItemForm({
  item, section, saving, onSave, onExpired,
}: { item: Item; section: string; saving: boolean; onSave: (it: Item) => void; onExpired: () => void }) {
  const [draft, setDraft] = useState<Item>(item);
  // Nested lists/objects are edited as JSON text; parsed on save.
  const [jsonText, setJsonText] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(item)
        .filter(([, v]) => v && typeof v === "object" && !isStrings(v))
        .map(([k, v]) => [k, JSON.stringify(v, null, 2)])
    )
  );
  const set = (k: string, v: unknown) => setDraft((d) => ({ ...d, [k]: v }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const out = { ...draft };
    for (const [k, t] of Object.entries(jsonText)) {
      try {
        out[k] = JSON.parse(t);
      } catch {
        return toast.error(`“${human(k)}” is not valid JSON.`);
      }
    }
    onSave(out);
  }

  return (
    <form onSubmit={submit} className="space-y-4 pb-2">
      {Object.entries(draft)
        .filter(([k]) => k !== "id")
        .map(([k, v]) => (
          <label key={k} className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-sky-300">{human(k)}</span>
            {k in jsonText ? (
              <>
                <textarea
                  className={`${input} min-h-40 font-mono text-xs`}
                  value={jsonText[k]}
                  onChange={(e) => setJsonText((j) => ({ ...j, [k]: e.target.value }))}
                  spellCheck={false}
                />
                <span className="mt-1 block text-[11px] text-gray-500">Advanced field (JSON). Keep the brackets and quotes.</span>
              </>
            ) : typeof v === "boolean" ? (
              <input type="checkbox" checked={v} onChange={(e) => set(k, e.target.checked)} className="h-5 w-5 accent-sky-500" />
            ) : typeof v === "number" ? (
              <input type="number" className={input} value={v} onChange={(e) => set(k, Number(e.target.value))} />
            ) : isStrings(v) && (isMediaKey(k) || v.some(isMediaPath)) ? (
              <MediaList values={v} section={section} onExpired={onExpired} onChange={(x) => set(k, x)} />
            ) : isStrings(v) ? (
              <>
                <textarea className={`${input} min-h-24`} value={v.join("\n")} onChange={(e) => set(k, e.target.value.split("\n"))} />
                <span className="mt-1 block text-[11px] text-gray-500">One per line.</span>
              </>
            ) : isMediaKey(k) || isMediaPath(v) ? (
              <MediaField value={String(v ?? "")} section={section} onExpired={onExpired} onChange={(x) => set(k, x)} />
            ) : isLongKey(k) || String(v ?? "").length > 80 ? (
              <textarea className={`${input} min-h-32`} value={String(v ?? "")} onChange={(e) => set(k, e.target.value)} />
            ) : (
              <input className={input} value={String(v ?? "")} onChange={(e) => set(k, e.target.value)} />
            )}
          </label>
        ))}
      <div className="sticky bottom-0 -mx-5 border-t border-white/10 bg-[#0a1428]/95 px-5 pt-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        <button className={`${btn} w-full py-3`} disabled={saving}>
          {saving ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <FiSave />}
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

function MediaField({
  value, section, onChange, onExpired,
}: { value: string; section: string; onChange: (v: string) => void; onExpired: () => void }) {
  const [busy, setBusy] = useState(false);
  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      const { name, base64 } = await toBase64(file);
      const r = await adminFetch("/api/admin/content", onExpired, "POST", { section, fileName: name, base64 });
      onChange(r.path);
      toast.success("Uploaded. Press Save to keep it.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const isImg = /\.(png|jpe?g|webp|gif|svg)$/i.test(value);
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/5 text-2xl text-gray-500 ring-1 ring-white/10">
        {value && isImg ? (
          // eslint-disable-next-line @next/next/no-img-element -- may not be deployed yet, read from GitHub
          <img src={previewUrl(value)} alt="" className="h-full w-full object-cover" />
        ) : value ? (
          <a href={previewUrl(value)} target="_blank" rel="noreferrer" aria-label="Open file">
            <FiFileText />
          </a>
        ) : null}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <input className={`${input} py-2 text-xs`} value={value} onChange={(e) => onChange(e.target.value)} placeholder="/uploads/… or https://…" />
        <label className={`${ghostBtn} cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
          {busy ? <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <FiUpload />}
          {busy ? "Uploading…" : value ? "Replace file" : "Upload file"}
          <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
      </div>
    </div>
  );
}

function MediaList({
  values, section, onChange, onExpired,
}: { values: string[]; section: string; onChange: (v: string[]) => void; onExpired: () => void }) {
  return (
    <div className="space-y-3">
      {values.map((v, i) => (
        <div key={i} className="flex items-start gap-2">
          <div className="flex-1">
            <MediaField value={v} section={section} onExpired={onExpired} onChange={(x) => onChange(values.map((y, j) => (j === i ? x : y)))} />
          </div>
          <button type="button" onClick={() => onChange(values.filter((_, j) => j !== i))} className={`${ghostBtn} px-2`} aria-label="Remove">
            <FiX />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...values, ""])} className={ghostBtn}>
        <FiPlus /> Add another
      </button>
    </div>
  );
}

