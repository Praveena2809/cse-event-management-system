import crypto from "crypto";
import { sendEmail } from "./email.js";
import { emailOtpTemplate } from "../templates/emailTemplates.js";

/**
 * EMAIL ONE-TIME CODES (sign-up verification)
 * A 6-digit code is emailed; only its hash (salted with the user id) is
 * stored. Codes expire after OTP_MINUTES, allow OTP_MAX_ATTEMPTS wrong
 * tries, and a new one can be sent every OTP_RESEND_SECONDS.
 */
export const OTP_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_SECONDS = 60;

const hash = (userId, code) => crypto.createHash("sha256").update(`${userId}:${code}`).digest("hex");

/** Seconds until another code may be sent (0 = now). */
export const otpCooldown = (user) => {
  if (!user.emailOtpSentAt) return 0;
  const left = OTP_RESEND_SECONDS - Math.floor((Date.now() - new Date(user.emailOtpSentAt).getTime()) / 1000);
  return Math.max(0, left);
};

/** Creates a new code for `user` (a mongoose document), saves and emails it. */
export const issueEmailOtp = async (user) => {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  user.emailOtpHash = hash(user._id, code);
  user.emailOtpExpires = new Date(Date.now() + OTP_MINUTES * 60 * 1000);
  user.emailOtpAttempts = 0;
  user.emailOtpSentAt = new Date();
  await user.save();
  // handy locally when no mail server is configured; never logged in production
  if (process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test") {
    console.log(`Verification code for ${user.email}: ${code}`);
  }
  try {
    await sendEmail({
      to: user.email,
      subject: `${code} is your verification code - CSE Event System`,
      html: emailOtpTemplate({ name: user.name, code, minutes: OTP_MINUTES }),
    });
  } catch (e) {
    console.error("EMAIL ERROR:", e?.message || e);
  }
  return code;
};

/**
 * Checks `code` for `user` (loaded with +emailOtpHash). Returns
 * { ok: true } or { ok: false, message }. Wrong tries are counted and saved.
 */
export const checkEmailOtp = async (user, code) => {
  const clean = String(code ?? "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(clean)) return { ok: false, message: "Enter the 6-digit code from the email" };
  if (!user.emailOtpHash || !user.emailOtpExpires) {
    return { ok: false, message: "No code is active for this account. Send a new code." };
  }
  if (new Date(user.emailOtpExpires) < new Date()) return { ok: false, message: "This code has expired. Send a new code." };
  if ((user.emailOtpAttempts || 0) >= OTP_MAX_ATTEMPTS) {
    return { ok: false, message: "Too many wrong codes. Send a new code." };
  }
  const expected = Buffer.from(user.emailOtpHash, "hex");
  const given = Buffer.from(hash(user._id, clean), "hex");
  if (expected.length === given.length && crypto.timingSafeEqual(expected, given)) return { ok: true };

  user.emailOtpAttempts = (user.emailOtpAttempts || 0) + 1;
  await user.save();
  const left = OTP_MAX_ATTEMPTS - user.emailOtpAttempts;
  return {
    ok: false,
    message: left > 0 ? `Incorrect code. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong codes. Send a new code.",
  };
};

/** Clears the code after a successful verification. */
export const clearEmailOtp = (user) => {
  user.emailOtpHash = undefined;
  user.emailOtpExpires = undefined;
  user.emailOtpAttempts = 0;
};
