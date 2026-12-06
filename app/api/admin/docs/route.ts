import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { isAdmin } from "@/lib/adminAuth";
import { DOC_CATEGORIES, DOCS_BUCKET, isCategory, isDocPath } from "@/lib/adminDocs";

const unauthorized = () => NextResponse.json({ error: "Unauthorized" }, { status: 401 });

// List every document, grouped by category folder.
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  const lists = await Promise.all(
    DOC_CATEGORIES.map(async ({ id }) => {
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
  if (!isCategory(category) || typeof fileName !== "string" || !fileName.trim()) {
    return NextResponse.json({ error: "Bad category or file name." }, { status: 400 });
  }
  const safe = fileName.trim().replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, "-").slice(-120);
  const path = `${category}/${Date.now()}-${safe}`;
  const { data, error } = await supabaseAdmin.storage.from(DOCS_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error(error);
    return NextResponse.json({ error: "Could not prepare upload." }, { status: 500 });
  }
  return NextResponse.json({ signedUrl: data.signedUrl, path });
}

export async function DELETE(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  const { path } = await req.json();
  if (!isDocPath(path)) return NextResponse.json({ error: "Bad path." }, { status: 400 });
  const { error } = await supabaseAdmin.storage.from(DOCS_BUCKET).remove([path]);
  if (error) return NextResponse.json({ error: "Could not delete." }, { status: 500 });
  return NextResponse.json({ success: true });
}
