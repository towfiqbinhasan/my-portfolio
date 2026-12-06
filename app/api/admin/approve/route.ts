import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

// Step 2: the owner clicks Approve / Reject in the email.
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const token = searchParams.get("token");
  const action = searchParams.get("action");

  if (!id || !token || (action !== "approve" && action !== "reject")) {
    return new NextResponse("Invalid request.", { status: 400 });
  }

  const { data: login } = await supabaseAdmin
    .from("admin_logins")
    .select("status, created_at")
    .eq("id", id)
    .eq("action_token", token)
    .single();

  if (!login) return new NextResponse("Login not found or invalid link.", { status: 404 });
  if (login.status !== "pending") return new NextResponse(`This login was already ${login.status}.`);
  if (Date.now() - new Date(login.created_at).getTime() > 10 * 60_000) {
    return new NextResponse("This link has expired. Log in again.", { status: 410 });
  }

  const status = action === "approve" ? "approved" : "rejected";
  await supabaseAdmin.from("admin_logins").update({ status }).eq("id", id).eq("status", "pending");

  return new NextResponse(
    status === "approved"
      ? "Login approved. Go back to the device you logged in on; it opens the admin panel by itself."
      : "Login rejected. That device stays locked out."
  );
}
