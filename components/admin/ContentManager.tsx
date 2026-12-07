"use client";
import { createElement, useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { AnimatePresence, motion } from "framer-motion";
import {
  FiPlus, FiEdit2, FiTrash2, FiArrowUp, FiArrowDown, FiX, FiSave, FiUpload, FiFileText, FiRefreshCw,
  FiHome, FiBookOpen, FiBriefcase, FiCode, FiFolder, FiMic, FiBook, FiAward, FiMap, FiFilm, FiCamera, FiCpu, FiStar,
  FiUsers, FiSettings,
} from "react-icons/fi";
import type { IconType } from "react-icons";
import { CONTENT_SECTIONS, previewUrl } from "@/lib/contentSections";
import { getIcon, iconMap } from "@/lib/iconMap";
import { adminFetch, btn, card, ease, ghostBtn, input } from "./ui";

const ICON_NAMES = Object.keys(iconMap);

type Item = Record<string, unknown>;

const SECTION_ICON: Record<string, IconType> = {
  home: FiHome, qualification: FiBookOpen, experience: FiBriefcase, skills: FiCode, project: FiFolder,
  conference: FiMic, journal: FiBook, certificate: FiAward, tour: FiMap, filmography: FiFilm,
  photography: FiCamera, gadgets: FiCpu, highlighter: FiStar, activity: FiUsers, settings: FiSettings,
};
const SECTION_ACCENT: Record<string, string> = {
  home: "#38bdf8", qualification: "#a78bfa", experience: "#f59e0b", skills: "#34d399", project: "#60a5fa",
  conference: "#f472b6", journal: "#fb7185", certificate: "#fbbf24", tour: "#2dd4bf", filmography: "#f87171",
  photography: "#e879f9", gadgets: "#94a3b8", highlighter: "#facc15", activity: "#4ade80", settings: "#cbd5e1",
};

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
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-5">
        {CONTENT_SECTIONS.map((s) => {
          const active = s.id === section;
          const Icon = SECTION_ICON[s.id];
          return (
            <button
              key={s.id}
              onClick={() => {
                setSection(s.id);
                setData(null);
                setArmed(null);
              }}
              aria-pressed={active}
              className={`btn-press relative flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${
                active ? "border-transparent text-white" : "border-white/10 bg-white/[0.03] text-gray-300 hover:border-white/25 hover:text-white"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="contentTab"
                  className="absolute inset-0 rounded-xl"
                  style={{ background: `${SECTION_ACCENT[s.id]}26`, boxShadow: `inset 0 0 0 1px ${SECTION_ACCENT[s.id]}99, 0 6px 18px -8px ${SECTION_ACCENT[s.id]}` }}
                />
              )}
              <Icon className="relative shrink-0" style={{ color: SECTION_ACCENT[s.id] }} />
              <span className="relative">{s.label}</span>
            </button>
          );
        })}
      </div>

      <div className={`${card} p-4 sm:p-5`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg"
              style={{ background: `${SECTION_ACCENT[section]}22`, color: SECTION_ACCENT[section], boxShadow: `inset 0 0 0 1px ${SECTION_ACCENT[section]}44` }}
            >
              {createElement(SECTION_ICON[section])}
            </span>
            <div>
            <h2 className="font-semibold text-white">{label}</h2>
            <p className="text-xs text-gray-400">
              {list ? `${list.length} item${list.length === 1 ? "" : "s"} · ` : ""}live on the website ~2 min after saving
            </p>
            </div>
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
                      className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-2.5 transition-colors hover:border-sky-400/30 hover:bg-sky-500/[0.04]"
                    >
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-sky-500/15 to-cyan-400/5 text-xl text-sky-300/70 ring-1 ring-white/10">
                        {!thumb && createElement(SECTION_ICON[section])}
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
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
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
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(draft);
      }}
      className="space-y-4 pb-2"
    >
      <Fields obj={draft} ctx={{ section, onExpired }} onChange={setDraft} />
      <div className="sticky bottom-0 -mx-5 border-t border-white/10 bg-[#0a1428]/95 px-5 pt-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        <button className={`${btn} w-full py-3`} disabled={saving}>
          {saving ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <FiSave />}
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

type Ctx = { section: string; onExpired: () => void };
const labelCls = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-sky-300";
const isObjList = (v: unknown): v is Item[] => Array.isArray(v) && v.length > 0 && v.every((x) => x && typeof x === "object" && !Array.isArray(x));

// Every key of an object as a labelled field; nested lists/objects get their own small forms.
function Fields({ obj, ctx, onChange }: { obj: Item; ctx: Ctx; onChange: (o: Item) => void }) {
  return (
    <>
      {Object.entries(obj)
        .filter(([k]) => k !== "id")
        .map(([k, v]) =>
          v && typeof v === "object" && !isStrings(v) ? (
            <div key={k}>
              <span className={labelCls}>{human(k)}</span>
              <Field k={k} v={v} ctx={ctx} onChange={(x) => onChange({ ...obj, [k]: x })} />
            </div>
          ) : (
            <label key={k} className="block">
              <span className={labelCls}>{human(k)}</span>
              <Field k={k} v={v} ctx={ctx} onChange={(x) => onChange({ ...obj, [k]: x })} />
            </label>
          )
        )}
    </>
  );
}

function Field({ k, v, ctx, onChange }: { k: string; v: unknown; ctx: Ctx; onChange: (v: unknown) => void }) {
  if (typeof v === "boolean")
    return <input type="checkbox" checked={v} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-sky-500" />;
  if (typeof v === "number") return <input type="number" className={input} value={v} onChange={(e) => onChange(Number(e.target.value))} />;
  if (isObjList(v)) return <ObjectList items={v} ctx={ctx} onChange={onChange} />;
  if (isStrings(v) && (isMediaKey(k) || v.some(isMediaPath)))
    return <MediaList values={v} section={ctx.section} onExpired={ctx.onExpired} onChange={onChange} />;
  if (Array.isArray(v))
    return (
      <>
        <textarea className={`${input} min-h-24`} value={v.join("\n")} onChange={(e) => onChange(e.target.value.split("\n"))} />
        <span className="mt-1 block text-[11px] text-gray-500">One per line.</span>
      </>
    );
  if (v && typeof v === "object")
    return (
      <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
        <Fields obj={v as Item} ctx={ctx} onChange={onChange} />
      </div>
    );
  const str = String(v ?? "");
  if (/^icon$/i.test(k)) return <IconInput value={str} onChange={onChange} />;
  if (/color/i.test(k))
    return (
      <span className="flex items-center gap-2">
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(str) ? str : "#38bdf8"} onChange={(e) => onChange(e.target.value)} className="h-11 w-12 shrink-0 cursor-pointer rounded-lg border border-white/10 bg-transparent" />
        <input className={input} value={str} onChange={(e) => onChange(e.target.value)} />
      </span>
    );
  if (isMediaKey(k) || isMediaPath(v)) return <MediaField value={str} section={ctx.section} onExpired={ctx.onExpired} onChange={onChange} />;
  if (isLongKey(k) || str.length > 80) return <textarea className={`${input} min-h-32`} value={str} onChange={(e) => onChange(e.target.value)} />;
  return <input className={input} value={str} onChange={(e) => onChange(e.target.value)} />;
}

// A list like roles / socials / stats: one small card per entry.
function ObjectList({ items, ctx, onChange }: { items: Item[]; ctx: Ctx; onChange: (v: Item[]) => void }) {
  const swap = (i: number, j: number) => {
    const n = [...items];
    [n[i], n[j]] = [n[j], n[i]];
    onChange(n);
  };
  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <div key={i} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="truncate text-sm font-medium text-white">
              <span className="text-gray-500">{i + 1}.</span> {firstOf(it, [...TITLE_KEYS, "label", "key", "value"]) ?? ""}
            </p>
            <div className="flex shrink-0 gap-1">
              <button type="button" onClick={() => swap(i, i - 1)} disabled={i === 0} className={`${ghostBtn} px-2`} aria-label="Move up">
                <FiArrowUp />
              </button>
              <button type="button" onClick={() => swap(i, i + 1)} disabled={i === items.length - 1} className={`${ghostBtn} px-2`} aria-label="Move down">
                <FiArrowDown />
              </button>
              <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className={`${ghostBtn} px-2 text-red-300`} aria-label="Remove">
                <FiTrash2 />
              </button>
            </div>
          </div>
          <div className="space-y-3">
            <Fields obj={it} ctx={ctx} onChange={(x) => onChange(items.map((y, j) => (j === i ? x : y)))} />
          </div>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...items, blank(items[0]) as Item])} className={ghostBtn}>
        <FiPlus /> Add another
      </button>
    </div>
  );
}

// Icon name with suggestions and a live preview (unknown names show a box on the site).
function IconInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <span className="flex items-center gap-2">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/5 text-xl text-sky-300 ring-1 ring-white/10">
        {createElement(getIcon(value))}
      </span>
      <input className={input} value={value} onChange={(e) => onChange(e.target.value)} list="icon-names" placeholder="Start typing, e.g. Fa, Si, Fi…" />
      <datalist id="icon-names">
        {ICON_NAMES.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
    </span>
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
    <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.02] p-3">
      <span className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/5 text-3xl text-gray-500 ring-1 ring-white/10">
        {value && isImg ? (
          // eslint-disable-next-line @next/next/no-img-element -- may not be deployed yet, read from GitHub
          <img src={previewUrl(value)} alt="" className="h-full w-full object-cover" />
        ) : value ? (
          <a href={previewUrl(value)} target="_blank" rel="noreferrer" aria-label="Open file">
            <FiFileText />
          </a>
        ) : (
          <FiUpload />
        )}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <label className={`${btn} cursor-pointer px-4 py-2 text-xs ${busy ? "pointer-events-none opacity-60" : ""}`}>
          {busy ? <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <FiUpload />}
          {busy ? "Uploading…" : value ? (isImg ? "Change photo" : "Change file") : "Upload photo or PDF"}
          <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {value && <p className="truncate text-[11px] text-gray-500" title={value}>{value.split("/").pop()}</p>}
        {/* Rarely needed: paste a link instead of uploading */}
        <details className="text-[11px] text-gray-500">
          <summary className="cursor-pointer select-none hover:text-gray-300">Use a link instead</summary>
          <input className={`${input} mt-2 py-2 text-xs`} value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://…" />
        </details>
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

