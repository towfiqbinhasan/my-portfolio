import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { isAdmin } from "@/lib/adminAuth";
import { DOCS_BUCKET, isDocPath } from "@/lib/adminDocs";

// GET /api/admin/file?path=passport/123-x.pdf[&download=1]
// Redirects to a 5-minute signed URL, so <img>/<iframe>/<a download> can point straight here.
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return new NextResponse("Unauthorized", { status: 401 });
  const path = req.nextUrl.searchParams.get("path");
  if (!isDocPath(path)) return new NextResponse("Bad path.", { status: 400 });

  const download = req.nextUrl.searchParams.get("download")
    ? path.split("/")[1].replace(/^\d+-/, "")
    : undefined;
  const { data, error } = await supabaseAdmin.storage
    .from(DOCS_BUCKET)
    .createSignedUrl(path, 300, download ? { download } : undefined);
  if (error || !data) return new NextResponse("File not found.", { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
