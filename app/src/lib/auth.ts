import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { db } from "./db";
import { needsConsent } from "./consent";

const COOKIE = "lc_s";
const DAYS = 14;

export const token = (n = 24) => crypto.randomBytes(n).toString("base64url");
export const hashPw = (pw: string) => bcrypt.hash(pw, 10);
export const checkPw = (pw: string, hash: string) => bcrypt.compare(pw, hash);
// 세션 표에는 쿠키 값 원문 대신 SHA-256 값만 저장한다(DB가 새어도 그 값으로 로그인할 수 없게).
const sid = (raw: string) => crypto.createHash("sha256").update(raw).digest("base64url");

export async function startSession(userId: string) {
  const id = token(32);
  const expiresAt = new Date(Date.now() + DAYS * 864e5);
  await db.session.create({ data: { id: sid(id), userId, expiresAt } });
  (await cookies()).set(COOKIE, id, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: expiresAt,
  });
}

export async function endSession() {
  const c = await cookies();
  const id = c.get(COOKIE)?.value;
  if (id) await db.session.deleteMany({ where: { id: sid(id) } });
  c.delete(COOKIE);
}

export async function currentUser() {
  const id = (await cookies()).get(COOKIE)?.value;
  if (!id) return null;
  const s = await db.session.findUnique({ where: { id: sid(id) }, include: { user: { include: { org: true } } } });
  if (!s || s.expiresAt < new Date()) return null;
  // 계약 종료를 기록한 회사의 리더는 접속할 수 없다. HR은 종료 취소·즉시 삭제를 위해 삭제일까지 접속한다.
  if (leaderBlocked(s.user)) return null;
  return s.user;
}

export async function requireHR() {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (u.role !== "HR") redirect("/me");
  return u;
}

export async function requireLeader() {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (u.role !== "LEADER") redirect("/hr");
  return u;
}

// 리더 서버 액션 공통: 현재 버전 동의가 없으면 아무것도 저장하지 않고 /me(동의 화면)로 보낸다.
// 동의 화면은 me/layout.tsx가 막지만, 정책이 바뀌기 전에 열어 둔 화면에서 보낸 요청은 레이아웃을 거치지 않는다.
// consent 액션 자체만 requireLeader를 쓴다.
export async function requireConsentedLeader() {
  const u = await requireLeader();
  if (needsConsent(u)) redirect("/me");
  return u;
}

export const CONTRACT_ENDED_MSG = "회사의 이용 계약이 끝나 접속할 수 없습니다. 궁금한 점은 HR 담당자에게 문의해 주세요.";
export function leaderBlocked(u: { role: string; org: { contractEndedAt: Date | null } }) {
  return u.role === "LEADER" && !!u.org.contractEndedAt;
}
