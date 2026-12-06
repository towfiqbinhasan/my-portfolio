import { safeEqual, sign } from "./adminAuth";

export const DELETE_LINK_MINUTES = 30;

// The email link carries path + expiry + this signature, so no database row is needed.
export const deleteSig = (path: string, exp: number) => sign(`delete:${path}:${exp}`);

export function deleteLinkValid(path: string, exp: string, sig: string) {
  if (!process.env.ADMIN_SESSION_SECRET || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  return safeEqual(sig, deleteSig(path, Number(exp)));
}
