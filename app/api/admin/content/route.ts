import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/adminAuth";
import { GITHUB_REPO, isContentSection as isPageSection } from "@/lib/contentSections";
import { DOC_FOLDERS, DOCS_BUCKET, validFolders, type DocCategory } from "@/lib/adminDocs";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

// docFolders = the vault's folder list; edited from "Manage folders", not the Website tab.
const isContentSection = (s: unknown): s is string => isPageSection(s) || s === "docFolders";
const flatIds = (cats: DocCategory[]) => cats.flatMap((c) => (c.subs?.length ? c.subs.map((x) => `${c.id}-${x.id}`) : [c.id]));

const API = `https://api.github.com/repos/${GITHUB_REPO}/contents`;
const unauthorized = () => NextResponse.json({ error: "Session ended. Log in again." }, { status: 401 });
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

const gh = (path: string, init?: RequestInit) =>
  fetch(`${API}/${path}`, {
    ...init,
    cache: "no-store",
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json" },
  });

async function put(path: string, base64: string, message: string, sha?: string) {
  const r = await gh(path, { method: "PUT", body: JSON.stringify({ message, content: base64, branch: "main", sha }) });
  if (r.status === 409 || r.status === 422) throw Object.assign(new Error("Changed somewhere else. Reload and try again."), { status: 409 });
  if (!r.ok) throw new Error(`GitHub save failed (${r.status}).`);
  return (await r.json()).content.sha as string;
}

const fail = (e: unknown) =>
  NextResponse.json({ error: (e as Error).message || "Server error." }, { status: (e as { status?: number }).status ?? 500 });

// GET ?section=project → the section's JSON plus its version (sha), straight from GitHub (newer than the live build).
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  const section = req.nextUrl.searchParams.get("section");
  if (!isContentSection(section)) return bad("Unknown section.");
  try {
    const r = await gh(`data/${section}.json?ref=main`);
    if (r.status === 404) return NextResponse.json({ data: [], sha: null });
    if (!r.ok) throw new Error(`GitHub read failed (${r.status}).`);
    const f = await r.json();
    return NextResponse.json({ data: JSON.parse(Buffer.from(f.content, "base64").toString("utf8")), sha: f.sha });
  } catch (e) {
    return fail(e);
  }
}

// PUT { section, data, sha } → replace the whole section file.
export async function PUT(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  const { section, data, sha } = await req.json().catch(() => ({}));
  if (!isContentSection(section)) return bad("Unknown section.");
  if (data === null || typeof data !== "object") return bad("Data must be a list or an object.");
  // Plain folders split into sub-folders: their files move into the first sub-folder (after the save).
  const moves: { from: string; to: string; names: string[] }[] = [];
  if (section === "docFolders") {
    if (!validFolders(data)) return bad("Folder names can't be empty or repeated.");
    // A removed folder must be empty, or its files would vanish from the vault.
    const kept = new Set(flatIds(data));
    for (const id of DOC_FOLDERS.map((f) => f.id).filter((id) => !kept.has(id))) {
      const { data: files, error } = await supabaseAdmin.storage.from(DOCS_BUCKET).list(id, { limit: 1000 });
      if (error) return bad("Could not check folders. Try again.", 500);
      const names = (files ?? []).filter((f) => f.id).map((f) => f.name);
      const split = (data as DocCategory[]).find((c) => c.id === id && c.subs?.length);
      if (split && names.length) {
        moves.push({ from: id, to: `${id}-${split.subs![0].id}`, names });
        continue;
      }
      const n = names.length;
      if (n) return bad(`“${DOC_FOLDERS.find((f) => f.id === id)!.label}” still has ${n} file${n > 1 ? "s" : ""}. Move or delete them first.`);
    }
  }
  if (section === "settings") {
    const m = Number(data.sessionMinutes);
    if (!Number.isInteger(m) || m < 5 || m > 240) return bad("Session minutes must be a whole number from 5 to 240.");
  }
  const text = JSON.stringify(data, null, 2) + "\n";
  if (text.length > 1_000_000) return bad("Too much data in one section.");
  try {
    const newSha = await put(`data/${section}.json`, Buffer.from(text).toString("base64"), `Update ${section} via admin app`, sha ?? undefined);
    for (const m of moves) {
      for (const name of m.names) {
        const { error } = await supabaseAdmin.storage.from(DOCS_BUCKET).move(`${m.from}/${name}`, `${m.to}/${name}`);
        if (error) throw new Error(`Folders saved, but moving “${name}” failed. It is still in storage under “${m.from}”.`);
      }
    }
    return NextResponse.json({ sha: newSha });
  } catch (e) {
    return fail(e);
  }
}

const UPLOAD_TYPES = /\.(jpe?g|png|webp|gif|pdf)$/i;

// POST { section, fileName, base64 } → commit a media file under public/uploads, return its site path.
export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  const { section, fileName, base64 } = await req.json().catch(() => ({}));
  if (!isContentSection(section)) return bad("Unknown section.");
  if (typeof fileName !== "string" || !UPLOAD_TYPES.test(fileName)) return bad("Only JPG, PNG, WEBP, GIF or PDF.");
  if (typeof base64 !== "string" || !/^[A-Za-z0-9+/=]+$/.test(base64)) return bad("Bad file.");
  if (base64.length > 4_000_000) return bad("File too big (max ~3 MB).");
  const safe = `${Date.now()}-${fileName.toLowerCase().replace(/[^a-z0-9.]+/g, "-")}`;
  try {
    await put(`public/uploads/${section}/${safe}`, base64, `Upload ${safe} via admin app`);
    return NextResponse.json({ path: `/uploads/${section}/${safe}` });
  } catch (e) {
    return fail(e);
  }
}
