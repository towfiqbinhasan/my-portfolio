// Editable site sections: each one is data/<id>.json in the GitHub repo. Saving commits it and Vercel redeploys.
export const CONTENT_SECTIONS = [
  { id: "home", label: "Home" },
  { id: "qualification", label: "Qualification" },
  { id: "experience", label: "Experience" },
  { id: "skills", label: "Skills" },
  { id: "project", label: "Projects" },
  { id: "conference", label: "Research · Conference" },
  { id: "journal", label: "Research · Journal" },
  { id: "certificate", label: "Certificate" },
  { id: "tour", label: "Tour" },
  { id: "filmography", label: "Filmography" },
  { id: "photography", label: "Photography" },
  { id: "gadgets", label: "Gadgets" },
  { id: "highlighter", label: "Highlights" },
  { id: "activity", label: "Activity" },
  { id: "settings", label: "Settings" },
] as const;

export const isContentSection = (s: unknown): s is string => CONTENT_SECTIONS.some((c) => c.id === s);

export const GITHUB_REPO = "towfiqbinhasan/my-portfolio";

// Freshly uploaded files exist on GitHub before the site redeploys, so previews read them from there.
export const previewUrl = (p: string) =>
  p.startsWith("/") ? `https://raw.githubusercontent.com/${GITHUB_REPO}/main/public${p}` : p;

export const APK_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/towfiq-admin.apk`;
export const APP_UA = "TowfiqAdminApp"; // appended to the Android app's user agent
