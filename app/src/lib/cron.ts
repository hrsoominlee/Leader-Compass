// 하루 1번 작업(Vercel Cron) 호출 확인. CRON_SECRET이 없으면 어떤 환경에서도 거부한다.
// Vercel Cron은 Authorization: Bearer <CRON_SECRET>을 붙여 부른다.
import crypto from "node:crypto";

export function cronAuthorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
