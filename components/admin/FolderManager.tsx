"use client";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiPlus, FiTrash2, FiSave, FiCornerDownRight, FiFolder } from "react-icons/fi";
import type { DocCategory } from "@/lib/adminDocs";
import { Sheet } from "./ContentManager";
import { adminFetch, btn, ghostBtn, input } from "./ui";

const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "folder";
const uniqueId = (base: string, taken: string[]) => {
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
};

const withCat = (cats: DocCategory[], label: string): DocCategory[] =>
  label.trim() ? [...cats, { id: uniqueId(slug(label), cats.map((c) => c.id)), label: label.trim() }] : cats;
const withSub = (cats: DocCategory[], catId: string, label: string): DocCategory[] =>
  label.trim()
    ? cats.map((c) =>
        c.id === catId ? { ...c, subs: [...(c.subs ?? []), { id: uniqueId(slug(label), (c.subs ?? []).map((s) => s.id)), label: label.trim() }] } : c
      )
    : cats;

// Add, rename and delete vault folders. Folders that still hold files can't be deleted.
export default function FolderManager({
  counts, onClose, onExpired,
}: { counts: Record<string, number>; onClose: () => void; onExpired: () => void }) {
  const [cats, setCats] = useState<DocCategory[] | null>(null);
  const [sha, setSha] = useState<string | null>(null);
  const [newCat, setNewCat] = useState("");
  const [newSub, setNewSub] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminFetch("/api/admin/content?section=docFolders", onExpired)
      .then((r) => {
        setCats(r.data);
        setSha(r.sha);
      })
      .catch((e) => toast.error(e.message));
  }, [onExpired]);

  const filesIn = (c: DocCategory, subId?: string) =>
    subId !== undefined
      ? counts[`${c.id}-${subId}`] ?? 0
      : c.subs?.length
        ? c.subs.reduce((n, s) => n + (counts[`${c.id}-${s.id}`] ?? 0), 0)
        : counts[c.id] ?? 0;

  const update = (i: number, c: DocCategory | null) =>
    setCats((all) => (c ? all!.map((x, j) => (j === i ? c : x)) : all!.filter((_, j) => j !== i)));

  function addCat() {
    setCats((all) => withCat(all!, newCat));
    setNewCat("");
  }

  function addSub(i: number) {
    const id = cats![i].id;
    setCats((all) => withSub(all!, id, newSub[id] ?? ""));
    setNewSub((m) => ({ ...m, [id]: "" }));
  }

  async function save() {
    // Names typed but not yet added with + count too.
    let all = withCat(cats!, newCat);
    for (const [id, label] of Object.entries(newSub)) {
      const c = all.find((x) => x.id === id);
      if (c && (c.subs?.length || filesIn(c) === 0)) all = withSub(all, id, label);
    }
    // A folder left with no sub-folders becomes a plain folder again.
    const data = all.map((c) => (c.subs?.length ? c : { id: c.id, label: c.label }));
    setSaving(true);
    try {
      await adminFetch("/api/admin/content", onExpired, "PUT", { section: "docFolders", data, sha });
      toast.success("Folders saved. They show up everywhere in about 2 minutes.");
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet title="Manage folders" onClose={() => !saving && onClose()}>
      {!cats ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-white/[0.04]" />
          ))}
        </div>
      ) : (
        <div className="space-y-3 pb-2">
          {cats.map((c, i) => {
            const total = filesIn(c);
            // Adding a first sub-folder moves the folder's files out of view, so only allow it when empty.
            const canAddSub = !!c.subs?.length || total === 0;
            return (
              <div key={c.id} className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
                <div className="flex items-center gap-2">
                  <FiFolder className="shrink-0 text-sky-300" />
                  <input className={`${input} py-2`} value={c.label} onChange={(e) => update(i, { ...c, label: e.target.value })} aria-label="Folder name" />
                  <button
                    type="button"
                    onClick={() => update(i, null)}
                    disabled={total > 0}
                    title={total ? `Has ${total} file(s). Empty it first.` : "Delete folder"}
                    className={`${ghostBtn} px-2.5 text-red-300`}
                    aria-label="Delete folder"
                  >
                    <FiTrash2 />
                  </button>
                </div>
                {total > 0 && <p className="mt-1 pl-6 text-[11px] text-gray-500">{total} file{total > 1 ? "s" : ""} inside</p>}

                <div className="mt-2 space-y-2 pl-4">
                  {c.subs?.map((s, si) => {
                    const n = filesIn(c, s.id);
                    return (
                      <div key={s.id} className="flex items-center gap-2">
                        <FiCornerDownRight className="shrink-0 text-gray-500" />
                        <input
                          className={`${input} py-1.5 text-xs`}
                          value={s.label}
                          onChange={(e) => update(i, { ...c, subs: c.subs!.map((x, j) => (j === si ? { ...x, label: e.target.value } : x)) })}
                          aria-label="Sub-folder name"
                        />
                        <span className="w-6 shrink-0 text-center text-[11px] text-gray-500">{n}</span>
                        <button
                          type="button"
                          onClick={() => update(i, { ...c, subs: c.subs!.filter((_, j) => j !== si) })}
                          disabled={n > 0}
                          title={n ? `Has ${n} file(s). Empty it first.` : "Delete sub-folder"}
                          className={`${ghostBtn} px-2 text-red-300`}
                          aria-label="Delete sub-folder"
                        >
                          <FiTrash2 />
                        </button>
                      </div>
                    );
                  })}
                  {canAddSub ? (
                    <div className="flex items-center gap-2">
                      <FiCornerDownRight className="shrink-0 text-gray-600" />
                      <input
                        className={`${input} py-1.5 text-xs`}
                        placeholder="New sub-folder (e.g. Degree Completion)"
                        value={newSub[c.id] ?? ""}
                        onChange={(e) => setNewSub((m) => ({ ...m, [c.id]: e.target.value }))}
                        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSub(i))}
                      />
                      <button type="button" onClick={() => addSub(i)} className={`${ghostBtn} px-2.5`} aria-label="Add sub-folder">
                        <FiPlus />
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-gray-500">Empty this folder to split it into sub-folders.</p>
                  )}
                </div>
              </div>
            );
          })}

          <div className="flex items-center gap-2 rounded-2xl border border-dashed border-sky-400/30 p-3">
            <input
              className={`${input} py-2`}
              placeholder="New folder name"
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCat())}
            />
            <button type="button" onClick={addCat} className={btn}>
              <FiPlus /> Add
            </button>
          </div>

          <div className="sticky bottom-0 -mx-5 border-t border-white/10 bg-[#0a1428]/95 px-5 pt-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
            <button onClick={save} disabled={saving} className={`${btn} w-full py-3`}>
              {saving ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <FiSave />}
              {saving ? "Saving…" : "Save folders"}
            </button>
            <p className="mt-2 text-center text-[11px] text-gray-500">Changes show up after the site updates (about 2 minutes).</p>
          </div>
        </div>
      )}
    </Sheet>
  );
}
