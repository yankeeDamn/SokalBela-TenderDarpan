import { query } from "./db";
import { base64url, hmac, requireSecret } from "./crypto";
import { sendEmail } from "./notify/email";
import { sendOtpTemplate } from "./notify/whatsapp";
import { TRIAL_DAYS } from "./constants";

export type Channel = "WHATSAPP" | "EMAIL";
export interface Signup { full_name: string; whatsapp_number: string; email: string }

const hashCode = async (identifier: string, code: string) =>
  base64url(await hmac(requireSecret("SESSION_SECRET"), `otp:${identifier}:${code}`));

function newCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0]!;
  return String(n % 1_000_000).padStart(6, "0");
}

export async function requestOtp(input: {
  identifier: string; channel: Channel; ip: string; signup?: Signup; userId?: string;
}): Promise<"sent" | "rate_limited"> {
  const [limits] = await query<{ by_id: string; by_ip: string }>(
    `SELECT
       count(*) FILTER (WHERE identifier = $1 AND created_at > now() - interval '15 minutes') AS by_id,
       count(*) FILTER (WHERE ip = $2 AND created_at > now() - interval '1 hour') AS by_ip
     FROM otp_codes
     WHERE (identifier = $1 OR ip = $2) AND created_at > now() - interval '1 hour'`,
    [input.identifier, input.ip],
  );
  if (Number(limits?.by_id) >= 3 || Number(limits?.by_ip) >= 15) return "rate_limited";

  const code = newCode();
  await query(
    `INSERT INTO otp_codes (identifier, channel, code_hash, user_id, signup, ip, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, now() + interval '10 minutes')`,
    [input.identifier, input.channel, await hashCode(input.identifier, code), input.userId ?? null,
      input.signup ? JSON.stringify(input.signup) : null, input.ip],
  );
  if (input.channel === "WHATSAPP") {
    await sendOtpTemplate(input.identifier, code);
  } else {
    await sendEmail({
      to: input.identifier,
      subject: `${code} is your TenderDarpan WB code`,
      text: `Your TenderDarpan WB verification code is ${code}. It expires in 10 minutes.`,
      html: `<p>Your TenderDarpan WB verification code is</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p><p>It expires in 10 minutes.</p>`,
    });
  }
  return "sent";
}

type VerifyResult = { ok: true; userId: string; created: boolean } | { ok: false; reason: "invalid" | "no_account" };

export async function verifyOtp(identifier: string, code: string, sessionUserId: string | null): Promise<VerifyResult> {
  // Counting the attempt in the same statement that reads the row stops parallel guessing.
  const [otp] = await query<{ id: string; code_hash: string; channel: Channel; user_id: string | null; signup: Signup | null }>(
    `UPDATE otp_codes SET attempts = attempts + 1
     WHERE id = (SELECT id FROM otp_codes WHERE identifier = $1 AND consumed_at IS NULL
                   AND expires_at > now() ORDER BY id DESC LIMIT 1)
       AND attempts < 5
     RETURNING id, code_hash, channel, user_id, signup`,
    [identifier],
  );
  if (!otp || otp.code_hash !== (await hashCode(identifier, code))) return { ok: false, reason: "invalid" };
  const claimed = await query(`UPDATE otp_codes SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL RETURNING id`, [otp.id]);
  if (!claimed.length) return { ok: false, reason: "invalid" };

  const contact = otp.channel === "EMAIL" ? "email" : "whatsapp_number";
  const verified = otp.channel === "EMAIL" ? "email_verified_at" : "whatsapp_verified_at";
  const [owner] = await query<{ id: string }>(
    `SELECT id FROM users WHERE ${contact} = $1 AND ${verified} IS NOT NULL`, [identifier]);

  if (otp.user_id) {
    // Signed-in user verifying their second contact.
    if (otp.user_id !== sessionUserId || (owner && owner.id !== otp.user_id)) return { ok: false, reason: "invalid" };
    await query(`UPDATE users SET ${verified} = now() WHERE id = $1 AND ${contact} = $2`, [otp.user_id, identifier]);
    return { ok: true, userId: otp.user_id, created: false };
  }
  if (owner) return { ok: true, userId: owner.id, created: false };
  if (!otp.signup) return { ok: false, reason: "no_account" };

  const s = otp.signup;
  const [row] = await query<{ id: string }>(
    `WITH u AS (
       INSERT INTO users (full_name, whatsapp_number, email, subscription_status, expires_at, ${verified})
       VALUES ($1, $2, $3, 'TRIAL', now() + make_interval(days => $4), now())
       RETURNING id
     ), p AS (INSERT INTO user_preferences (user_id) SELECT id FROM u)
     SELECT id FROM u`,
    [s.full_name, s.whatsapp_number, s.email, TRIAL_DAYS],
  );
  return { ok: true, userId: row!.id, created: true };
}
