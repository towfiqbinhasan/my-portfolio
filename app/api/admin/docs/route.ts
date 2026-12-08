import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { Resend } from "resend";
import { PDFDocument, degrees } from "pdf-lib";
import { clientInfo, esc, isAdmin } from "@/lib/adminAuth";
import { deleteSig, DELETE_LINK_MINUTES } from "@/lib/adminDelete";
import { DOC_FOLDERS, DOCS_BUCKET, folderFileName, isDocPath, isFolder } from "@/lib/adminDocs";

const resend = new Resend(process.env.RESEND_API_KEY);
const unauthorized = () => NextResponse.json({ error: "Unauthorized" }, { status: 401 });
const safeName = (n: string) => n.trim().replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, "-").slice(-120);

// List every document, grouped by folder.
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  const lists = await Promise.all(
    DOC_FOLDERS.map(async ({ id }) => {
      const { data, error } = await supabaseAdmin.storage
        .from(DOCS_BUCKET)
        .list(id, { limit: 1000, sortBy: { column: "created_at", order: "desc" } });
      if (error) throw error;
      return data
        .filter((f) => f.id) // skip folder placeholders
        .map((f) => ({
          path: `${id}/${f.name}`,
          category: id,
          name: f.name.replace(/^\d+-/, ""),
          size: (f.metadata?.size as number) ?? 0,
          type: (f.metadata?.mimetype as string) ?? "",
          created: f.created_at,
        }));
    })
  ).catch((err) => {
    console.error(err);
    return null;
  });
  if (!lists) return NextResponse.json({ error: "Could not list documents." }, { status: 500 });
  return NextResponse.json({ docs: lists.flat() });
}

// Hand the browser a one-time upload URL, so big files go straight to storage (no serverless body limit).
export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  const { category, fileName } = await req.json();
  if (!isFolder(category) || typeof fileName !== "string" || !fileName.trim()) {
    return NextResponse.json({ error: "Bad category or file name." }, { status: 400 });
  }
  // Second file in the same folder becomes "HSC-Certificate-2.pdf", so names stay tell-apart.
  const { data: existing } = await supabaseAdmin.storage.from(DOCS_BUCKET).list(category, { limit: 1000 });
  const taken = (existing ?? []).filter((f) => f.id).map((f) => f.name.replace(/^\d+-/, ""));
  const label = DOC_FOLDERS.find((f) => f.id === category)!.label;
  const path = `${category}/${Date.now()}-${folderFileName(label, fileName, taken)}`;
  const { data, error } = await supabaseAdmin.storage.from(DOCS_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error(error);
    return NextResponse.json({ error: "Could not prepare upload." }, { status: 500 });
  }
  return NextResponse.json({ signedUrl: data.signedUrl, path });
}

// Deleting needs the owner's OK: email a signed, 30-minute link. Nothing is removed here.
export async function DELETE(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  const { path } = await req.json();
  if (!isDocPath(path)) return NextResponse.json({ error: "Bad path." }, { status: 400 });

  const exp = Date.now() + DELETE_LINK_MINUTES * 60_000;
  const link = `${process.env.SITE_URL}/api/admin/delete-approve?${new URLSearchParams({ path, exp: String(exp), sig: deleteSig(path, exp) })}`;
  const name = path.split("/")[1].replace(/^\d+-/, "");
  const folder = DOC_FOLDERS.find((f) => f.id === path.split("/")[0])?.label ?? "";
  const { device, ip, location, when } = clientInfo(req);

  const { error } = await resend.emails.send({
    from: "Admin Vault <noreply@towfiqbinhasan.com>",
    to: process.env.ADMIN_EMAIL!,
    subject: `Delete request: ${name}`,
    html: `
      <div style="font-family: sans-serif; max-width: 500px;">
        <h2>Someone wants to delete a document</h2>
        <p><strong>File:</strong> ${esc(name)}</p>
        <p><strong>Folder:</strong> ${esc(folder)}</p>
        <hr style="border:none;border-top:1px solid #ddd;margin:16px 0;" />
        <p><strong>Device:</strong> ${esc(device)}</p>
        <p><strong>Location:</strong> ${esc(location)}</p>
        <p><strong>IP:</strong> ${esc(ip)}</p>
        <p><strong>Time:</strong> ${when}</p>
        <p>Not you? Ignore this email and the file stays. Link valid for ${DELETE_LINK_MINUTES} minutes.</p>
        <a href="${link}" style="display:inline-block;margin-top:12px;background:#dc2626;color:white;padding:12px 24px;border-radius:8px;text-decoration:none;">Review &amp; approve delete</a>
      </div>`,
    text: `Delete request\n\nFile: ${name}\nFolder: ${folder}\n\nDevice: ${device}\nLocation: ${location}\nIP: ${ip}\nTime: ${when}\n\nApprove: ${link}\n\nNot you? Ignore this email and the file stays.`,
  });
  if (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not send the approval email." }, { status: 500 });
  }
  return NextResponse.json({ pending: true });
}

// Rename: keeps the folder and upload-time prefix; the old extension stays if the new name has none.
// With { path, rotations: [0|90|180|270 per page] } it instead saves each PDF page's turn.
export async function PATCH(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  const { path, name, rotations } = await req.json().catch(() => ({}));
  if (rotations !== undefined) return rotate(path, rotations);
  if (!isDocPath(path) || typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ error: "Give the file a name." }, { status: 400 });
  }
  const [folder, file] = path.split("/");
  const prefix = file.match(/^\d+-/)?.[0] ?? "";
  const ext = file.match(/\.[\w]+$/)?.[0] ?? "";
  let next = safeName(name);
  if (ext && !/\.[\w]+$/.test(next)) next += ext;
  const to = `${folder}/${prefix}${next}`;
  if (!isDocPath(to)) return NextResponse.json({ error: "That name isn't allowed." }, { status: 400 });
  if (to === path) return NextResponse.json({ path });
  const { error } = await supabaseAdmin.storage.from(DOCS_BUCKET).move(path, to);
  if (error) {
    console.error(error);
    return NextResponse.json({ error: /exist/i.test(error.message) ? "A file with that name already exists." : "Could not rename." }, { status: 400 });
  }
  return NextResponse.json({ path: to });
}

async function rotate(path: unknown, rotations: unknown) {
  if (!isDocPath(path) || !Array.isArray(rotations) || !rotations.every((r) => [0, 90, 180, 270].includes(r))) {
    return NextResponse.json({ error: "Bad page turns." }, { status: 400 });
  }
  const { data, error } = await supabaseAdmin.storage.from(DOCS_BUCKET).download(path);
  if (error || !data) return NextResponse.json({ error: "File not found." }, { status: 404 });
  let bytes: Uint8Array;
  try {
    const doc = await PDFDocument.load(new Uint8Array(await data.arrayBuffer()));
    if (doc.getPageCount() !== rotations.length) return NextResponse.json({ error: "Page count changed, reopen the file." }, { status: 400 });
    doc.getPages().forEach((p, i) => p.setRotation(degrees(rotations[i])));
    bytes = await doc.save();
  } catch {
    return NextResponse.json({ error: "This PDF can't be changed (locked or damaged)." }, { status: 400 });
  }
  const up = await supabaseAdmin.storage.from(DOCS_BUCKET).update(path, bytes, { contentType: "application/pdf", cacheControl: "0" });
  if (up.error) {
    console.error(up.error);
    return NextResponse.json({ error: "Could not save." }, { status: 500 });
  }
  return NextResponse.json({ path });
}
