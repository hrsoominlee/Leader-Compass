// 성장 계획 지지자(결정 8, 기획서 4-7) — 데이터와 규칙만. 실제 메일 발송은 꺼져 있고 이 파일에는 보내는 코드가 없다.
// 법무 초안: docs/legal/2026-12-09-growth-supporter-email.md (R1~R19)
// - HR 경로(app/hr, lib/report.ts, lib/pulse.ts 등)는 이 파일과 Supporter·SupporterBlock·SupporterMailLog 표를 읽지 않는다.
// - 지지자 메일은 HR 발송함(OutboxMail, queueMail)을 쓰지 않는다.
// - 토큰은 128비트 이상 무작위, DB에는 SHA-256 해시만. 재초대 차단은 이메일 HMAC(SUPPORTER_HMAC_KEY)만.
// - 로그에 이메일·토큰·성공률을 남기지 않는다.
import crypto from "node:crypto";
import { db } from "./db";
import * as R from "./growth-rules";
import type { Res, Who } from "./growth";

// 발송 스위치. 법무 검토 반영과 수민님 확인 전에는 false. true로 바꾸려면 보내는 코드를 따로 만들어야 한다(지금은 없음).
export const SUPPORTER_SENDING = false;
export const SUPPORTER_CONSENT_VERSION = 1;
// 판정 보류 주에도 보낼지. 기획서 4-7은 "판정할 기록이 적었어요"를 보냄, 법무 D3 권장은 보내지 않기(수민님 결정 대기).
export const SEND_PENDING_WEEKS = true;
const INVITE_DAYS = 14;
const MAX_INVITES = 3;

const fail = (error: string, field?: string) => ({ ok: false as const, error, field });
const sha = (t: string) => crypto.createHash("sha256").update(t).digest("hex");
const newToken = () => crypto.randomBytes(24).toString("base64url"); // 192비트

function hmacKey() {
  const k = process.env.SUPPORTER_HMAC_KEY;
  if (k) return k;
  if (process.env.NODE_ENV === "production") throw new Error("SUPPORTER_HMAC_KEY가 필요합니다");
  return "dev-only-supporter-hmac";
}
export const emailHmac = (email: string) => crypto.createHmac("sha256", hmacKey()).update(email.trim().toLowerCase()).digest("hex");
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const domainOf = (e: string) => e.split("@")[1]?.toLowerCase() ?? "";

async function planFor(who: Who, habitId?: string) {
  return db.habit.findFirst({ where: { orgId: who.orgId, leaderId: who.id, active: true, ...(habitId ? { id: habitId } : {}) } });
}
async function event(h: { id: string; orgId: string; leaderId: string; startedAt: Date }, kind: string, now: number) {
  const day = R.planDay(h.startedAt, now);
  await db.habitEvent.create({ data: { orgId: h.orgId, leaderId: h.leaderId, habitId: h.id, day, kind, line: `${day}일째 · ${R.EVENT_LABEL[kind]}` } });
}

// 리더 화면 상태는 셋만(R13): 받는 분 확인 기다리는 중 / 보내는 중 / 보내지 않음. 거절과 무응답(14일 만료)을 구분하지 않는다.
export const leaderStatus = (status: string) => (status === "INVITED" ? "WAITING" : status === "ACTIVE" ? "SENDING" : "OFF");

export async function supporterView(who: Who, habitId?: string) {
  const h = await planFor(who, habitId);
  if (!h) return null;
  const s = await db.supporter.findFirst({ where: { orgId: who.orgId, leaderId: who.id, habitId: h.id } });
  if (!s) return null;
  return { name: s.name ?? "", role: s.role, hasEmail: !!s.email, mailOn: s.mailOn, status: leaderStatus(s.status), lastFailed: s.lastFailed, sending: SUPPORTER_SENDING };
}

// 지지자 이름(필수)·역할·이메일 저장. 같은 회사 HR 계정 이메일, 그만 받은 주소는 저장하지 않는다. 사람(이메일)을 바꾸면 다시 동의부터.
export async function saveSupporter(who: Who, habitId: string | undefined, x: { name: string; role?: string; email?: string }, now = Date.now()): Promise<Res<{ warnCompanyDomain: boolean }>> {
  const h = await planFor(who, habitId);
  if (!h || h.state === "LEGACY") return fail("계획이 없어요.");
  const name = R.cleanName(String(x.name ?? ""));
  if (!name) return fail("지지자 이름을 적어 주세요.", "name");
  const role = R.cleanName(String(x.role ?? ""));
  const email = String(x.email ?? "").trim().toLowerCase().slice(0, 200) || null;
  if (email) {
    if (!EMAIL.test(email)) return fail("이메일 주소를 확인해 주세요.", "email");
    const hr = await db.user.findFirst({ where: { orgId: who.orgId, role: "HR", email: { equals: email, mode: "insensitive" } }, select: { id: true } });
    if (hr) return fail("HR 담당자는 지지자로 정할 수 없어요.", "email");
    const blocked = await db.supporterBlock.findFirst({ where: { leaderId: who.id, orgId: who.orgId, emailHmac: emailHmac(email) }, select: { id: true } });
    if (blocked) return fail("이 주소로는 보낼 수 없어요.", "email");
  }
  const cur = await db.supporter.findFirst({ where: { orgId: who.orgId, leaderId: who.id, habitId: h.id } });
  if (cur && cur.email && email !== cur.email && ["INVITED", "ACTIVE"].includes(cur.status)) await endSupporter(who.orgId, who.id, h.id, "CHANGED", now);
  const reset = !cur || email !== cur.email
    ? { mailOn: false, status: "NONE", leaderConsentAt: null, leaderConsentVersion: null, supporterConsentAt: null, supporterConsentVersion: null, supporterAge14: false, acceptTokenHash: null, acceptExpires: null, unsubTokenHash: null, acceptedAt: null, invitedAt: null }
    : {};
  await db.supporter.upsert({
    where: { habitId: h.id },
    create: { orgId: who.orgId, leaderId: who.id, habitId: h.id, name, role, email },
    update: { name, role, email, ...reset },
  });
  const me = await db.user.findFirst({ where: { id: who.id, orgId: who.orgId }, select: { email: true } });
  return { ok: true, warnCompanyDomain: !!email && !!me && domainOf(email) === domainOf(me.email) };
}

// "매주 주간 성공률 보내기" 켜기·끄기. 켤 때 리더 확인 두 개(받는 분께 말씀드렸고 만 14세 이상 / 동의)가 모두 있어야 한다.
// 켜면 받는 분 확인 기다림(INVITED)이 되고 초대 메일 기록이 HELD로 남는다(발송 꺼짐).
export async function setSupporterMail(who: Who, habitId: string | undefined, x: { on: boolean; informed?: boolean; agree?: boolean }, now = Date.now()): Promise<Res> {
  const h = await planFor(who, habitId);
  if (!h || h.state === "LEGACY") return fail("계획이 없어요.");
  const s = await db.supporter.findFirst({ where: { orgId: who.orgId, leaderId: who.id, habitId: h.id } });
  if (!x.on) {
    if (!s || !s.mailOn) return { ok: true };
    await endSupporter(who.orgId, who.id, h.id, "LEADER", now);
    await event(h, "SUPPORTER_OFF", now);
    return { ok: true };
  }
  if (!s?.email) return fail("메일을 켜려면 지지자 이메일을 적어 주세요.", "email");
  if (s.mailOn && ["INVITED", "ACTIVE"].includes(s.status)) return { ok: true };
  if (!x.informed || !x.agree) return fail("두 가지를 모두 확인해 주세요.", "agree");
  if (await db.supporterBlock.findFirst({ where: { leaderId: who.id, orgId: who.orgId, emailHmac: emailHmac(s.email) }, select: { id: true } })) return fail("이 주소로는 보낼 수 없어요.", "email");
  if (s.inviteCount >= MAX_INVITES) return fail("이 계획에서는 더 초대할 수 없어요.");
  const n = s.inviteCount + 1;
  await db.supporter.update({ where: { id: s.id }, data: { mailOn: true, status: "INVITED", leaderConsentAt: new Date(now), leaderConsentVersion: SUPPORTER_CONSENT_VERSION, inviteCount: n } });
  await db.supporterMailLog.create({ data: { orgId: who.orgId, habitId: h.id, supporterId: s.id, kind: "INVITE", week: n, dueAt: new Date(now), status: "HELD" } });
  await event(h, "SUPPORTER_ON", now);
  return { ok: true };
}

// 초대 링크 토큰 만들기(보내는 작업이 부른다. 지금은 발송이 꺼져 있어 점검 스크립트만 부른다). 원문은 돌려주기만 하고 저장하지 않는다.
export async function issueInvite(supporterId: string, now = Date.now()) {
  const accept = newToken(), unsub = newToken();
  const r = await db.supporter.updateMany({
    where: { id: supporterId, status: "INVITED" },
    data: { acceptTokenHash: sha(accept), unsubTokenHash: sha(unsub), acceptExpires: new Date(now + INVITE_DAYS * R.DAY), invitedAt: new Date(now) },
  });
  return r.count ? { accept, unsub } : null;
}

// 받기 화면(로그인 없음, POST). 14세 확인과 동의(국외 이전 포함)가 모두 있어야 한다. 기한이 지났으면 정보를 지운다.
export async function acceptSupporter(token: string, x: { age14: boolean; agree: boolean }, now = Date.now()): Promise<{ ok: boolean; state: "accepted" | "gone" | "need" }> {
  const s = token ? await db.supporter.findFirst({ where: { acceptTokenHash: sha(token), status: "INVITED" } }) : null;
  if (!s) return { ok: false, state: "gone" };
  if (!s.acceptExpires || s.acceptExpires.getTime() < now) {
    await endSupporter(s.orgId, s.leaderId, s.habitId, "EXPIRED", now);
    return { ok: false, state: "gone" };
  }
  if (!x.age14 || !x.agree) return { ok: false, state: "need" };
  await db.supporter.update({ where: { id: s.id }, data: { status: "ACTIVE", supporterConsentAt: new Date(now), supporterConsentVersion: SUPPORTER_CONSENT_VERSION, supporterAge14: true, acceptedAt: new Date(now), acceptTokenHash: null, acceptExpires: null } });
  return { ok: true, state: "accepted" };
}

// 받지 않기·그만 받기(로그인 없음, POST 한 번). 즉시 멈추고 이메일·이름을 지우고, 같은 리더가 같은 주소를 다시 넣지 못하게 HMAC만 남긴다.
// 없는 토큰·이미 지운 경우도 같은 결과(화면: "이미 받지 않는 상태예요").
export async function unsubscribeSupporter(token: string, now = Date.now()) {
  if (!token) return { ok: true };
  const h = sha(token);
  const s = await db.supporter.findFirst({ where: { OR: [{ acceptTokenHash: h }, { unsubTokenHash: h }] } });
  if (s && s.status !== "ENDED") await endSupporter(s.orgId, s.leaderId, s.habitId, "SUPPORTER", now);
  return { ok: true };
}

// 지지자 메일 끝내기(공통). reason: SUPPORTER 그만 받음 / EXPIRED 14일 / PLAN_END 계획 끝 / LEADER 리더가 끔 / CHANGED 사람 바꿈
// - 보내는 중(ACTIVE)이었으면 이유 없는 끝 알림 기록(HELD)을 남긴다(지지자가 스스로 그만 받은 경우는 없음).
// - 이메일은 언제나 지운다. 이름은 받는 분 쪽 사유(그만 받음·만료)와 계획 끝이면 지우고, 리더가 메일만 끈 경우는 리더 메모로 남긴다.
export async function endSupporter(orgId: string, leaderId: string, habitId: string, reason: "SUPPORTER" | "EXPIRED" | "PLAN_END" | "LEADER" | "CHANGED", now = Date.now()) {
  const s = await db.supporter.findFirst({ where: { orgId, leaderId, habitId } });
  if (!s) return;
  if (s.status === "ACTIVE" && reason !== "SUPPORTER") {
    await db.supporterMailLog.createMany({ data: [{ orgId, habitId, supporterId: s.id, kind: "END", week: s.inviteCount, dueAt: new Date(now), status: "HELD" }], skipDuplicates: true });
  }
  if (reason === "SUPPORTER" && s.email) {
    await db.supporterBlock.createMany({ data: [{ orgId, leaderId, emailHmac: emailHmac(s.email) }], skipDuplicates: true });
  }
  const ended = ["SUPPORTER", "EXPIRED", "PLAN_END"].includes(reason);
  await db.supporter.update({
    where: { id: s.id },
    data: {
      mailOn: false, status: ended ? "ENDED" : "NONE", stopReason: reason, endedAt: new Date(now), email: null,
      ...(ended ? { name: null } : {}),
      acceptTokenHash: null, acceptExpires: null, unsubTokenHash: null, supporterConsentAt: null, supporterConsentVersion: null, supporterAge14: false,
    },
  });
}

// 주간 메일 보낼 목록(하루 1번 작업, 모든 회사, 09:00 KST 이후). 실행·유지 중, 받는 분이 수락했고 메일이 켜진 계획만.
// 리더 주차 W가 끝나고 이틀째(7W+2일째) 09:00 이후 한 번. 성공률은 이때 하루 기록으로 계산하고 저장하지 않는다(본문·주소도 저장하지 않음).
// 발송이 꺼져 있어 기록은 HELD로만 남는다. 돌려주는 본문은 호출한 쪽(점검 스크립트)이 확인만 하고 버린다.
export async function queueSupporterMails(now = Date.now()) {
  const hour = new Date(now + R.KST).getUTCHours();
  const xs = await db.supporter.findMany({
    where: { status: "ACTIVE", mailOn: true, org: { contractEndedAt: null }, habit: { active: true, state: { in: ["RUN", "MAINTAIN"] } } },
    include: { habit: { select: { id: true, orgId: true, leaderId: true, state: true, startedAt: true, runDay: true, leader: { select: { name: true } }, logs: { where: { kind: "RUN" }, select: { day: true, done: true, miss: true, none: true, kind: true, level: true } } } } },
  });
  const out: { habitId: string; week: number; subject: string; text: string }[] = [];
  for (const s of xs) {
    const h = s.habit;
    const today = R.planDay(h.startedAt, now);
    const acceptedDay = s.acceptedAt ? R.planDay(h.startedAt, s.acceptedAt) : null;
    const w = R.supporterWeekDue(h, today, hour, s.lastSentWeek, acceptedDay);
    if (w == null) continue;
    const st = R.weekStat(h.logs, w);
    const pending = st.judgedDays < R.MIN_JUDGED_DAYS;
    await db.supporter.update({ where: { id: s.id }, data: { lastSentWeek: w } });
    if (pending && !SEND_PENDING_WEEKS) continue;
    const r = await db.supporterMailLog.createMany({ data: [{ orgId: h.orgId, habitId: h.id, supporterId: s.id, kind: "WEEKLY", week: w, dueAt: new Date(now), status: "HELD" }], skipDuplicates: true });
    if (!r.count) continue;
    const mail = R.supporterWeeklyMail({ supporterName: s.name ?? "", leaderName: h.leader.name, week: w, rate: st.rate, pending });
    out.push({ habitId: h.id, week: w, ...mail });
  }
  return out;
}

// 보관 기간 정리(하루 1번): 14일 안 받은 초대 → 정보 삭제, 끝난 지지자 행 30일, 메일 기록 90일, 재초대 차단 1년.
export async function purgeSupporterData(now = Date.now()) {
  const expired = await db.supporter.findMany({ where: { status: "INVITED", acceptExpires: { lt: new Date(now) } }, select: { orgId: true, leaderId: true, habitId: true } });
  for (const s of expired) await endSupporter(s.orgId, s.leaderId, s.habitId, "EXPIRED", now);
  const rows = await db.supporter.deleteMany({ where: { status: "ENDED", endedAt: { lt: new Date(now - 30 * R.DAY) } } });
  const logs = await db.supporterMailLog.deleteMany({ where: { createdAt: { lt: new Date(now - 90 * R.DAY) } } });
  const blocks = await db.supporterBlock.deleteMany({ where: { createdAt: { lt: new Date(now - 365 * R.DAY) } } });
  return { expired: expired.length, rows: rows.count, logs: logs.count, blocks: blocks.count };
}
