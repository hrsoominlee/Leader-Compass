"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { CONTRACT_ENDED_MSG, checkPw, endSession, hashPw, leaderBlocked, startSession, token } from "@/lib/auth";
import { appUrl, sendDirect } from "@/lib/mail";
import { inviteState, INVITE_EXPIRED, INVITE_UNKNOWN } from "@/lib/invite";

const LOCK_MIN = 15, LOCK_FAILS = 5;

const s = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const back = (path: string, e: string) => redirect(`${path}?e=${encodeURIComponent(e)}`);

export async function login(f: FormData) {
  const email = s(f, "email").toLowerCase(), pw = s(f, "password");
  const since = new Date(Date.now() - LOCK_MIN * 6e4);
  const fails = await db.loginAttempt.count({ where: { email, ok: false, at: { gte: since } } });
  if (fails >= LOCK_FAILS) back("/login", `로그인에 여러 번 실패해 ${LOCK_MIN}분 동안 잠갔습니다. 잠시 뒤 다시 시도하거나 비밀번호를 재설정해 주세요.`);
  const u = await db.user.findUnique({ where: { email }, include: { org: true } });
  const good = !!u?.passwordHash && (await checkPw(pw, u.passwordHash));
  await db.loginAttempt.create({ data: { email, ok: good } });
  if (!good) back("/login", "이메일 또는 비밀번호가 맞지 않습니다.");
  await db.loginAttempt.deleteMany({ where: { email } });
  if (leaderBlocked(u!)) back("/login", CONTRACT_ENDED_MSG);
  await db.session.deleteMany({ where: { userId: u!.id, expiresAt: { lt: new Date() } } });
  await startSession(u!.id);
  redirect(u!.role === "HR" ? "/hr" : "/me");
}

// 회사 가입: 회사 하나와 첫 HR 관리자 계정을 만든다.
export async function signup(f: FormData) {
  const org = s(f, "org"), name = s(f, "name"), email = s(f, "email").toLowerCase(), pw = s(f, "password");
  if (!org || !name || !email) back("/signup", "모든 칸을 채워 주세요.");
  if (pw.length < 8) back("/signup", "비밀번호는 8자 이상으로 정해 주세요.");
  if (await db.user.findUnique({ where: { email } })) back("/signup", "이미 등록된 이메일입니다. HR에게 받은 초대 링크로 들어가 비밀번호를 정해 주세요. HR 관리자라면 로그인해 주세요.");
  const o = await db.organization.create({ data: { name: org } });
  const u = await db.user.create({ data: { orgId: o.id, name, email, role: "HR", passwordHash: await hashPw(pw), title: "HR 관리자" } });
  await startSession(u.id);
  redirect("/hr");
}

export async function acceptInvite(f: FormData) {
  const pw = s(f, "password");
  const st = await inviteState(s(f, "token"));
  if (st.kind !== "ok") redirect("/login?e=" + encodeURIComponent(st.kind === "expired" ? INVITE_EXPIRED : INVITE_UNKNOWN));
  const u = st.user;
  if (pw.length < 8) back(`/invite/${u.inviteToken}`, "비밀번호는 8자 이상으로 정해 주세요.");
  await db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPw(pw), inviteToken: null } });
  await startSession(u.id);
  redirect(u.role === "HR" ? "/hr" : "/me");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

// 비밀번호 재설정: 가입 여부를 드러내지 않도록 항상 같은 안내를 보여 준다.
export async function forgot(f: FormData) {
  const email = s(f, "email").toLowerCase();
  const u = email ? await db.user.findUnique({ where: { email } }) : null;
  if (u?.passwordHash) {
    const t = token();
    await db.user.update({ where: { id: u.id }, data: { resetToken: t, resetExpires: new Date(Date.now() + 60 * 6e4) } });
    await sendDirect(u.email, "Leader Compass 비밀번호 재설정", `아래 링크에서 1시간 안에 새 비밀번호를 정해 주세요. 요청하지 않았다면 이 메일을 무시하세요.\n\n${appUrl()}/reset/${t}`);
  }
  redirect("/forgot?sent=1");
}

export async function resetPw(f: FormData) {
  const t = s(f, "token"), pw = s(f, "password");
  const u = await db.user.findUnique({ where: { resetToken: t } });
  if (!u || !u.resetExpires || u.resetExpires < new Date()) redirect("/forgot?e=" + encodeURIComponent("링크가 만료되었습니다. 다시 요청해 주세요."));
  if (pw.length < 8) back(`/reset/${t}`, "비밀번호는 8자 이상으로 정해 주세요.");
  await db.$transaction([
    db.user.update({ where: { id: u!.id }, data: { passwordHash: await hashPw(pw), resetToken: null, resetExpires: null } }),
    db.session.deleteMany({ where: { userId: u!.id } }),
    db.loginAttempt.deleteMany({ where: { email: u!.email } }),
  ]);
  await startSession(u!.id);
  redirect(u!.role === "HR" ? "/hr" : "/me");
}
