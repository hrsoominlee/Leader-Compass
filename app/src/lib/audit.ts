// 감사·접근 기록(AuditLog). 내용은 담지 않고 누가·언제·무엇을·어느 대상에만 남긴다.
// 행위자 이름은 그때 값으로 저장한다(HR 계정이 나중에 지워져도 리더가 누가 봤는지 알 수 있게).
import { db } from "./db";

export type Actor = { id: string; name: string; role: string; orgId: string };
export type AuditAction = "CHAT_VIEW" | "LEADER_DELETE" | "CONTRACT_END" | "CONTRACT_END_CANCEL";

export async function logAudit(actor: Actor, action: AuditAction, targetId: string | null = null) {
  await db.auditLog.create({ data: { orgId: actor.orgId, actorId: actor.id, actorName: actor.name, actorRole: actor.role, action, targetId } });
}

// 같은 HR이 같은 리더 대화를 이 시간 안에 다시 열면 새로 남기지 않는다(새로 고침마다 쌓이지 않게).
export const CHAT_VIEW_DEDUP_MIN = 10;

// HR이 리더 코칭 대화를 여는 유일한 길(G5). 회사·역할을 확인하고, 대화를 돌려주기 전에 열람 기록을 남긴다.
// 회사 정책이 "기록 안 함"이면 대화를 읽지 않고 기록도 남기지 않는다(blocked).
export async function hrViewLeaderChats(hr: Actor & { org: { chatLogging: boolean } }, leaderId: string, now = new Date()) {
  if (hr.role !== "HR") return null;
  const leader = await db.user.findFirst({ where: { id: leaderId, orgId: hr.orgId, role: "LEADER" }, select: { id: true, name: true } });
  if (!leader) return null;
  if (!hr.org.chatLogging) return { leader, blocked: true as const, msgs: [] };
  const recent = await db.auditLog.findFirst({
    where: { orgId: hr.orgId, action: "CHAT_VIEW", targetId: leader.id, actorId: hr.id, createdAt: { gte: new Date(now.getTime() - CHAT_VIEW_DEDUP_MIN * 6e4) } },
    select: { id: true },
  });
  if (!recent) await db.auditLog.create({ data: { orgId: hr.orgId, actorId: hr.id, actorName: hr.name, actorRole: "HR", action: "CHAT_VIEW", targetId: leader.id, createdAt: now } });
  const msgs = await db.chatMessage.findMany({ where: { leaderId: leader.id, leader: { orgId: hr.orgId }, logged: true }, orderBy: { createdAt: "asc" }, take: 200 });
  return { leader, blocked: false as const, msgs };
}

// 리더 본인용: 내 코칭 대화를 HR 누가 언제 열었는지(최근 순). 화면은 아직 없음(리더 앱 디자인 확인 뒤).
export async function chatAccessLog(orgId: string, leaderId: string, take = 50) {
  const rows = await db.auditLog.findMany({
    where: { orgId, action: "CHAT_VIEW", targetId: leaderId },
    orderBy: { createdAt: "desc" }, take,
    select: { createdAt: true, actorName: true },
  });
  return rows.map((r) => ({ at: r.createdAt, viewer: r.actorName }));
}
