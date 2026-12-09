import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { db } from "./db";

const COOKIE = "lc_s";
const DAYS = 14;

export const token = (n = 24) => crypto.randomBytes(n).toString("base64url");
export const hashPw = (pw: string) => bcrypt.hash(pw, 10);
export const checkPw = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export async function startSession(userId: string) {
  const id = token(32);
  const expiresAt = new Date(Date.now() + DAYS * 864e5);
  await db.session.create({ data: { id, userId, expiresAt } });
  (await cookies()).set(COOKIE, id, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: expiresAt,
  });
}

export async function endSession() {
  const c = await cookies();
  const id = c.get(COOKIE)?.value;
  if (id) await db.session.deleteMany({ where: { id } });
  c.delete(COOKIE);
}

export async function currentUser() {
  const id = (await cookies()).get(COOKIE)?.value;
  if (!id) return null;
  const s = await db.session.findUnique({ where: { id }, include: { user: { include: { org: true } } } });
  if (!s || s.expiresAt < new Date()) return null;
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
