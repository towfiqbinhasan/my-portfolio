import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { Resend } from "resend";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { checkCredentials, clientInfo, devicePaired, esc, newSessionExpiry, PENDING_COOKIE, startSession } from "@/lib/adminAuth";

const resend = new Resend(process.env.RESEND_API_KEY);

// Step 1: correct email + password -> email the owner an Approve / Reject link for this device.
export async function POST(req: NextRequest) {
  try {
    const { email, password, app } = await req.json();
    if (!checkCredentials(email, password)) {
      return NextResponse.json({ success: false, message: "Wrong email or password." }, { status: 401 });
    }

    // App on a phone that was already approved once: straight in, 24-hour session.
    if (app === true && devicePaired(req)) {
      const exp = newSessionExpiry(true);
      const res = NextResponse.json({ success: true, admin: true, exp });
      startSession(res, exp);
      return res;
    }

    const actionToken = randomUUID();
    const browserToken = randomUUID();
    const { device, ip, location, when } = clientInfo(req);

    const { data, error } = await supabaseAdmin
      .from("admin_logins")
      .insert({ action_token: actionToken, browser_token: browserToken, device, ip, status: "pending" })
      .select("id")
      .single();
    if (error || !data) {
      console.error(error);
      return NextResponse.json({ success: false, message: "Could not start login." }, { status: 500 });
    }

    const base = `${process.env.SITE_URL}/api/admin/approve?id=${data.id}&token=${actionToken}`;
    await resend.emails.send({
      from: "Admin Login <noreply@towfiqbinhasan.com>",
      to: process.env.ADMIN_EMAIL!,
      subject: "Admin login attempt: approve this device?",
      html: `
        <div style="font-family: sans-serif; max-width: 500px;">
          <h2>Someone is logging in to your admin panel</h2>
          <p><strong>Device:</strong> ${esc(device)}</p>
          <p><strong>Location:</strong> ${esc(location)}</p>
          <p><strong>IP:</strong> ${esc(ip)}</p>
          <p><strong>Time:</strong> ${when}</p>
          <p>If this is not you, press Reject and change ADMIN_PASSWORD. Link valid for 10 minutes.</p>
          <div style="margin-top: 24px;">
            <a href="${base}&action=approve" style="background:#0ea5e9;color:white;padding:12px 24px;border-radius:8px;text-decoration:none;margin-right:10px;">Approve</a>
            <a href="${base}&action=reject" style="background:#444;color:white;padding:12px 24px;border-radius:8px;text-decoration:none;">Reject</a>
          </div>
        </div>`,
      text: `Admin login attempt\n\nDevice: ${device}\nLocation: ${location}\nIP: ${ip}\nTime: ${when}\n\nApprove: ${base}&action=approve\nReject: ${base}&action=reject`,
    });

    const res = NextResponse.json({ success: true });
    res.cookies.set(PENDING_COOKIE, `${data.id}.${browserToken}${app === true ? ".app" : ""}`, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 600,
    });
    return res;
  } catch (err) {
    console.error(err);
    return NextResponse.json({ success: false, message: "Server error." }, { status: 500 });
  }
}
