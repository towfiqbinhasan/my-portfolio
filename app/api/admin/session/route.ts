import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { newSessionExpiry, pairDevice, PENDING_COOKIE, SESSION_COOKIE, safeEqual, sessionExpiry, startSession } from "@/lib/adminAuth";

// Step 3: the login page polls this. Once the email link is approved, the waiting browser gets a session (24 h for the app).
export async function GET(req: NextRequest) {
  const exp = sessionExpiry(req);
  if (exp) return NextResponse.json({ status: "admin", exp });

  const [id, browserToken, app] = (req.cookies.get(PENDING_COOKIE)?.value || "").split(".");
  if (!id || !browserToken) return NextResponse.json({ status: "none" });

  const { data: login } = await supabaseAdmin
    .from("admin_logins")
    .select("status, browser_token")
    .eq("id", id)
    .single();

  if (!login || !safeEqual(login.browser_token, browserToken)) return NextResponse.json({ status: "none" });
  if (login.status === "pending") return NextResponse.json({ status: "pending" });

  if (login.status === "approved") {
    // "used" makes the approval one-time: only the first poll that flips it gets the session.
    const { data: used } = await supabaseAdmin
      .from("admin_logins")
      .update({ status: "used" })
      .eq("id", id)
      .eq("status", "approved")
      .select("id");
    if (used?.length) {
      const newExp = newSessionExpiry(app === "app");
      const res = NextResponse.json({ status: "admin", exp: newExp });
      startSession(res, newExp);
      if (app === "app") pairDevice(res); // approved once: this phone logs in without email from now on
      res.cookies.delete(PENDING_COOKIE);
      return res;
    }
  }

  const res = NextResponse.json({ status: login.status === "rejected" ? "rejected" : "none" });
  res.cookies.delete(PENDING_COOKIE);
  return res;
}

// Log out
export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.delete(SESSION_COOKIE);
  res.cookies.delete(PENDING_COOKIE);
  return res;
}
