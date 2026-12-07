import { createHash, createHmac, randomUUID, timingSafeEqual } from "crypto";
import type { NextRequest, NextResponse } from "next/server";
import { SESSION_MINUTES } from "./adminDocs";

export const SESSION_COOKIE = "admin_session";
export const PENDING_COOKIE = "admin_pending";
// Set once a phone's first app login is approved by email; later app logins skip the email.
export const DEVICE_COOKIE = "admin_device";
export const APP_SESSION_HOURS = 24;

export const sign = (v: string) =>
  createHmac("sha256", process.env.ADMIN_SESSION_SECRET!).update(v).digest("hex");

// Hash first so lengths always match for timingSafeEqual.
export const safeEqual = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export function checkCredentials(email: unknown, password: unknown) {
  if (typeof email !== "string" || typeof password !== "string") return false;
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || !process.env.ADMIN_SESSION_SECRET) return false;
  const emailOk = safeEqual(email.trim().toLowerCase(), process.env.ADMIN_EMAIL.toLowerCase());
  const passOk = safeEqual(password, process.env.ADMIN_PASSWORD);
  return emailOk && passOk;
}

/** Session cookie = "<expiresAtMs>.<hmac>". Returns the expiry (ms) if valid, else 0. */
export function sessionExpiry(req: NextRequest): number {
  const raw = req.cookies.get(SESSION_COOKIE)?.value;
  if (!raw || !process.env.ADMIN_SESSION_SECRET) return 0;
  const [exp, sig] = raw.split(".");
  if (!exp || !sig || !safeEqual(sig, sign(exp))) return 0;
  return Number(exp) > Date.now() ? Number(exp) : 0;
}

export const isAdmin = (req: NextRequest) => sessionExpiry(req) > 0;

export const newSessionExpiry = (app = false) =>
  Date.now() + (app ? APP_SESSION_HOURS * 3_600_000 : SESSION_MINUTES * 60_000);

const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
  maxAge,
});

export function startSession(res: NextResponse, exp: number) {
  res.cookies.set(SESSION_COOKIE, `${exp}.${sign(String(exp))}`, cookieOpts(Math.ceil((exp - Date.now()) / 1000)));
}

// shortcut: stateless signed device id; revoking one phone means rotating ADMIN_SESSION_SECRET (logs out every device).
export function pairDevice(res: NextResponse) {
  const id = randomUUID();
  res.cookies.set(DEVICE_COOKIE, `${id}.${sign(`device:${id}`)}`, cookieOpts(365 * 24 * 3600));
}

export function devicePaired(req: NextRequest) {
  const [id, sig] = (req.cookies.get(DEVICE_COOKIE)?.value || "").split(".");
  return Boolean(id && sig && process.env.ADMIN_SESSION_SECRET && safeEqual(sig, sign(`device:${id}`)));
}

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Who is asking: browser, IP and Vercel's IP-based location (approximate, city level). */
export function clientInfo(req: NextRequest) {
  const h = (k: string) => {
    const v = req.headers.get(k);
    try {
      return v ? decodeURIComponent(v) : "";
    } catch {
      return v || "";
    }
  };
  const location = [h("x-vercel-ip-city"), h("x-vercel-ip-country-region"), h("x-vercel-ip-country")].filter(Boolean).join(", ");
  return {
    device: (req.headers.get("user-agent") || "Unknown device").slice(0, 400),
    ip: req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "Unknown",
    location: location || "Unknown",
    when: new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) + " (Dhaka)",
  };
}
