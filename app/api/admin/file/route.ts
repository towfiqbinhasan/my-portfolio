import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, PageSizes } from "pdf-lib";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { isAdmin } from "@/lib/adminAuth";
import { DOCS_BUCKET, isDocPath } from "@/lib/adminDocs";
import { parsePages } from "@/lib/pages";

// GET /api/admin/file?path=passport/123-x.pdf[&download=1][&pdf=portrait|landscape[&pages=1-2,4]]
// Redirects to a 5-minute signed URL, so <img>/<iframe>/<a download> can point straight here.
// With &pdf=..., returns the file as an A4 PDF in that orientation instead.
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return new NextResponse("Unauthorized", { status: 401 });
  const path = req.nextUrl.searchParams.get("path");
  if (!isDocPath(path)) return new NextResponse("Bad path.", { status: 400 });

  const name = path.split("/")[1].replace(/^\d+-/, "");
  const pdf = req.nextUrl.searchParams.get("pdf");
  if (pdf === "portrait" || pdf === "landscape") {
    const { data, error } = await supabaseAdmin.storage.from(DOCS_BUCKET).download(path);
    if (error || !data) return new NextResponse("File not found.", { status: 404 });
    const out = await toA4(new Uint8Array(await data.arrayBuffer()), pdf === "landscape", req.nextUrl.searchParams.get("pages"));
    if (out === "pages") return new NextResponse("Those pages are not in this PDF.", { status: 400 });
    if (!out) return new NextResponse("Only PDF, JPG and PNG can be turned into a PDF.", { status: 415 });
    const file = `${name.replace(/\.[^.]+$/, "")}-${pdf}.pdf`;
    return new NextResponse(Buffer.from(out), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${file.replace(/[^\w.-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(file)}`,
      },
    });
  }

  const download = req.nextUrl.searchParams.get("download") ? name : undefined;
  const { data, error } = await supabaseAdmin.storage
    .from(DOCS_BUCKET)
    .createSignedUrl(path, 300, download ? { download } : undefined);
  if (error || !data) return new NextResponse("File not found.", { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}

// Every chosen page (or the image) scaled to fit and centred on an A4 page. null = unsupported type, "pages" = bad page list.
async function toA4(bytes: Uint8Array, landscape: boolean, pages: string | null): Promise<Uint8Array | null | "pages"> {
  const [w, h] = landscape ? [PageSizes.A4[1], PageSizes.A4[0]] : PageSizes.A4;
  const out = await PDFDocument.create();
  const place = (bw: number, bh: number) => {
    const s = Math.min(w / bw, h / bh);
    return { x: (w - bw * s) / 2, y: (h - bh * s) / 2, width: bw * s, height: bh * s };
  };
  const magic = String.fromCharCode(...bytes.slice(0, 4));
  if (magic === "%PDF") {
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const pick = parsePages(pages, src.getPageCount());
    if (!pick) return "pages";
    const embedded = await out.embedPages(pick.map((i) => src.getPage(i)));
    for (const p of embedded) out.addPage([w, h]).drawPage(p, place(p.width, p.height));
  } else if (bytes[0] === 0x89 && magic.slice(1) === "PNG") {
    const img = await out.embedPng(bytes);
    out.addPage([w, h]).drawImage(img, place(img.width, img.height));
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    const img = await out.embedJpg(bytes);
    out.addPage([w, h]).drawImage(img, place(img.width, img.height));
  } else {
    // shortcut: WEBP/GIF unsupported by pdf-lib, convert with sharp if needed later
    return null;
  }
  return out.save();
}
