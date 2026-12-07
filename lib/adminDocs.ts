// Plain constants, safe for both the admin page (browser) and the API routes.
import settings from "@/data/settings.json";
import folders from "@/data/docFolders.json";

export const DOCS_BUCKET = "admin-docs";
// Editable from the admin app (Settings); takes effect after the redeploy.
export const SESSION_MINUTES = Math.min(240, Math.max(5, Number(settings.sessionMinutes) || 20));

export type Sub = { id: string; label: string };
export type DocCategory = { id: string; label: string; subs?: Sub[] };

// Editable from the vault ("Manage folders"); saved to GitHub, live after the redeploy.
export const DOC_CATEGORIES: DocCategory[] = folders;

// A saved folder list must be well-formed: slug ids, unique, labels present.
export function validFolders(v: unknown): v is DocCategory[] {
  const okItem = (x: unknown): x is Sub =>
    !!x && typeof x === "object" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test((x as Sub).id) && typeof (x as Sub).label === "string" && (x as Sub).label.trim().length > 0;
  if (!Array.isArray(v) || !v.length || !v.every(okItem)) return false;
  const flat = v.flatMap((c: DocCategory) => (c.subs?.length ? c.subs.map((s) => `${c.id}-${s.id}`) : [c.id]));
  const subsOk = v.every((c: DocCategory) => c.subs === undefined || (Array.isArray(c.subs) && c.subs.length > 0 && c.subs.every(okItem)));
  return subsOk && new Set(flat).size === flat.length && new Set(v.map((c) => c.id)).size === v.length;
}

// Storage folders are flat: "passport", "ssc-transcript", "nid-father", ...
export const DOC_FOLDERS = DOC_CATEGORIES.flatMap((c) =>
  c.subs
    ? c.subs.map((s) => ({ id: `${c.id}-${s.id}`, cat: c.id, sub: s.id, label: `${c.label} · ${s.label}` }))
    : [{ id: c.id, cat: c.id, sub: "", label: c.label }]
);

export const isFolder = (f: unknown): f is string => DOC_FOLDERS.some((x) => x.id === f);

// A stored file path is "<folder>/<file>", nothing else.
export const isDocPath = (p: unknown): p is string =>
  typeof p === "string" && isFolder(p.split("/")[0]) && /^[\w-]+\/[^/]+$/.test(p) && !p.includes("..");

// Default upload name from the folder: "HSC · Certificate" -> "HSC-Certificate.pdf". Renaming later still works.
export function folderFileName(label: string, original: string, taken: string[]): string {
  const base = label.replace(/['’]/g, "").replace(/[^\w]+/g, "-").replace(/^-+|-+$/g, "") || "Document";
  const ext = (original.match(/\.[\w]+$/)?.[0] ?? "").toLowerCase();
  const used = new Set(taken.map((n) => n.toLowerCase()));
  let name = `${base}${ext}`;
  for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base}-${i}${ext}`;
  return name;
}
