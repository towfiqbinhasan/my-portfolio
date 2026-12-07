// Plain constants, safe for both the admin page (browser) and the API routes.
import settings from "@/data/settings.json";

export const DOCS_BUCKET = "admin-docs";
// Editable from the admin app (Settings); takes effect after the redeploy.
export const SESSION_MINUTES = Math.min(240, Math.max(5, Number(settings.sessionMinutes) || 20));

type Sub = { id: string; label: string };
const EXAM_SUBS: Sub[] = [
  { id: "certificate", label: "Certificate" },
  { id: "transcript", label: "Transcript" },
  { id: "testimonial", label: "Testimonial" },
  { id: "exam-permit", label: "Exam Permit" },
];

export const DOC_CATEGORIES: { id: string; label: string; subs?: Sub[] }[] = [
  { id: "certificate", label: "Certificates" },
  { id: "passport", label: "Passport" },
  {
    id: "nid",
    label: "NID",
    subs: [
      { id: "mine", label: "My NID" },
      { id: "father", label: "Father's NID" },
      { id: "mother", label: "Mother's NID" },
    ],
  },
  { id: "psc", label: "PSC", subs: EXAM_SUBS },
  { id: "jsc", label: "JSC", subs: EXAM_SUBS },
  { id: "ssc", label: "SSC", subs: EXAM_SUBS },
  { id: "hsc", label: "HSC", subs: EXAM_SUBS },
  {
    id: "varsity",
    label: "Varsity",
    subs: [
      { id: "main-certificate", label: "Main Certificate" },
      { id: "provisional-certificate", label: "Provisional Certificate" },
      ...EXAM_SUBS.filter((s) => s.id !== "certificate"),
    ],
  },
  { id: "other", label: "Other" },
];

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
