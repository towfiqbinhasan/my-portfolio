import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { esc } from "@/lib/adminAuth";
import { deleteLinkValid } from "@/lib/adminDelete";
import { DOC_FOLDERS, DOCS_BUCKET, isDocPath } from "@/lib/adminDocs";

function page(title: string, body: string, status = 200) {
  return new NextResponse(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#020817;color:#e5e7eb;font-family:system-ui,sans-serif;padding:16px}
.c{max-width:420px;width:100%;background:#0b1730;border:1px solid #1e3a5f;border-radius:16px;padding:28px;text-align:center}
h1{font-size:20px;margin:0 0 12px;color:#fff}p{color:#9ca3af;line-height:1.5}b{color:#fff;word-break:break-all}
button{margin-top:16px;width:100%;padding:14px;border:0;border-radius:999px;background:#dc2626;color:#fff;font-size:15px;font-weight:600;cursor:pointer}</style></head>
<body><div class="c"><h1>${title}</h1>${body}</div></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

function read(p: URLSearchParams | FormData) {
  const path = String(p.get("path") ?? "");
  const exp = String(p.get("exp") ?? "");
  const sig = String(p.get("sig") ?? "");
  return { path, exp, sig, ok: isDocPath(path) && deleteLinkValid(path, exp, sig) };
}

const describe = (path: string) =>
  `<b>${esc(path.split("/")[1].replace(/^\d+-/, ""))}</b><br>${esc(DOC_FOLDERS.find((f) => f.id === path.split("/")[0])?.label ?? "")}`;

// GET only shows a confirm button: email scanners that open links must not delete anything.
export async function GET(req: NextRequest) {
  const { path, exp, sig, ok } = read(req.nextUrl.searchParams);
  if (!ok) return page("Link invalid or expired", "<p>Nothing was deleted. Request the delete again from the vault.</p>", 400);
  return page(
    "Delete this document?",
    `<p>${describe(path)}</p><p>This cannot be undone.</p>
<form method="POST"><input type="hidden" name="path" value="${esc(path)}"><input type="hidden" name="exp" value="${esc(exp)}"><input type="hidden" name="sig" value="${esc(sig)}"><button type="submit">Delete forever</button></form>`
  );
}

export async function POST(req: NextRequest) {
  const { path, ok } = read(await req.formData());
  if (!ok) return page("Link invalid or expired", "<p>Nothing was deleted.</p>", 400);
  const { error } = await supabaseAdmin.storage.from(DOCS_BUCKET).remove([path]);
  if (error) {
    console.error(error);
    return page("Could not delete", "<p>Storage error. Try again.</p>", 500);
  }
  return page("Deleted ✓", `<p>${describe(path)}</p><p>The file is gone. The vault updates by itself.</p>`);
}
