import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { isAdmin } from "@/lib/adminAuth";

// Everything waiting for the owner's OK, with the same Approve / Reject links the emails carry.
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Session ended. Log in again." }, { status: 401 });

  const since = new Date(Date.now() - 10 * 60_000).toISOString(); // login links expire after 10 minutes
  const [logins, cvs, offers] = await Promise.all([
    supabaseAdmin.from("admin_logins").select("id, action_token, device, ip, created_at").eq("status", "pending").gte("created_at", since),
    supabaseAdmin.from("cv_requests").select("*").eq("status", "pending"),
    supabaseAdmin.from("offer_requests").select("*").eq("status", "pending"),
  ]);
  const err = logins.error || cvs.error || offers.error;
  if (err) return NextResponse.json({ error: err.message }, { status: 500 });

  const link = (route: string, id: string, token: string) => `/api/${route}?id=${id}&token=${token}`;
  const items = [
    ...(logins.data ?? []).map((l) => ({
      kind: "login",
      id: l.id,
      title: "Admin login attempt",
      lines: [`Device: ${l.device}`, `IP: ${l.ip}`],
      created: l.created_at,
      url: link("admin/approve", l.id, l.action_token),
    })),
    ...(cvs.data ?? []).map((c) => ({
      kind: "cv",
      id: c.id,
      title: `CV request · ${c.category}`,
      lines: [`${c.name} · ${c.email} · ${c.phone}`, c.reason],
      created: c.created_at,
      url: link("cv-approve", c.id, c.action_token),
    })),
    ...(offers.data ?? []).map((o) => ({
      kind: "offer",
      id: o.id,
      title: `Offer letter request · ${o.company}`,
      lines: [`${o.name} · ${o.email} · ${o.phone}`, o.reason],
      created: o.created_at,
      url: link("offer-approve", o.id, o.action_token),
    })),
  ] // rows without created_at sort last
    .sort((a, b) => String(b.created ?? "").localeCompare(String(a.created ?? "")));

  return NextResponse.json({ items });
}
