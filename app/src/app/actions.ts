"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { checkPw, endSession, hashPw, startSession } from "@/lib/auth";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const back = (path: string, e: string) => redirect(`${path}?e=${encodeURIComponent(e)}`);

export async function login(f: FormData) {
  const email = s(f, "email").toLowerCase(), pw = s(f, "password");
  const u = await db.user.findUnique({ where: { email } });
  if (!u || !u.passwordHash || !(await checkPw(pw, u.passwordHash))) back("/login", "이메일 또는 비밀번호가 맞지 않습니다.");
  await startSession(u!.id);
  redirect(u!.role === "HR" ? "/hr" : "/me");
}

// 회사 가입: 회사 하나와 첫 HR 관리자 계정을 만든다.
export async function signup(f: FormData) {
  const org = s(f, "org"), name = s(f, "name"), email = s(f, "email").toLowerCase(), pw = s(f, "password");
  if (!org || !name || !email) back("/signup", "모든 칸을 채워 주세요.");
  if (pw.length < 8) back("/signup", "비밀번호는 8자 이상으로 정해 주세요.");
  if (await db.user.findUnique({ where: { email } })) back("/signup", "이미 가입된 이메일입니다.");
  const o = await db.organization.create({ data: { name: org } });
  const u = await db.user.create({ data: { orgId: o.id, name, email, role: "HR", passwordHash: await hashPw(pw), title: "HR 관리자" } });
  await startSession(u.id);
  redirect("/hr");
}

export async function acceptInvite(f: FormData) {
  const t = s(f, "token"), pw = s(f, "password");
  const u = await db.user.findUnique({ where: { inviteToken: t } });
  if (!u) redirect("/login?e=" + encodeURIComponent("초대 링크가 만료되었습니다. HR 담당자에게 다시 요청해 주세요."));
  if (pw.length < 8) back(`/invite/${t}`, "비밀번호는 8자 이상으로 정해 주세요.");
  await db.user.update({ where: { id: u!.id }, data: { passwordHash: await hashPw(pw), inviteToken: null } });
  await startSession(u!.id);
  redirect(u!.role === "HR" ? "/hr" : "/me");
}

export async function logout() {
  await endSession();
  redirect("/login");
}
