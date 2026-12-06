// Plain constants, safe for both the admin page (browser) and the API routes.
export const DOCS_BUCKET = "admin-docs";
export const SESSION_MINUTES = 20;

export const DOC_CATEGORIES = [
  { id: "certificate", label: "Certificates" },
  { id: "passport", label: "Passport" },
  { id: "nid", label: "NID" },
  { id: "psc", label: "PSC" },
  { id: "jsc", label: "JSC" },
  { id: "ssc", label: "SSC" },
  { id: "hsc", label: "HSC" },
  { id: "varsity", label: "Varsity Certificate" },
  { id: "transcript", label: "Transcript" },
  { id: "exam-permit", label: "Exam Permit" },
  { id: "other", label: "Other" },
] as const;

export const isCategory = (c: unknown): c is string =>
  DOC_CATEGORIES.some((x) => x.id === c);

// A stored file path is "<category>/<file>", nothing else.
export const isDocPath = (p: unknown): p is string =>
  typeof p === "string" && isCategory(p.split("/")[0]) && /^[\w-]+\/[^/]+$/.test(p) && !p.includes("..");
