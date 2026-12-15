import type { User } from "../auth";

export function isTenderAdmin(user: Pick<User, "email" | "email_verified_at"> | null) {
  if (!user?.email_verified_at) return false;
  return (process.env.TENDER_ADMIN_EMAILS ?? "").split(",").some(address =>
    address.trim().toLowerCase() === user.email.toLowerCase());
}
