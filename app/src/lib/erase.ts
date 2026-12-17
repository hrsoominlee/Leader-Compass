// 리더 삭제와 회사 삭제(docs/legal/2026-12-09-data-flow.md 7절 G1).
// 리더 행을 지우면 DB 연쇄 삭제(onDelete: Cascade)로 세션, 설문 대상(팀원 링크·응답), 점수·코멘트, 코칭 대화, 성장 계획 전부
// (기록·목표·ABC·수정 기록·보상·확인·알림·지지자·재초대 차단 값·지지자 메일 기록, AI 행동 제안 캐시), 진단과 점수 줄, 진단 문의, 팀 펄스 회차(링크·응답)가 지워진다.
// 연쇄로 지워지지 않는 것은 여기서 따로 지운다: 원본 결과지(DiagnosticFile), 발송함 메일, 로그인 시도, 반영 전 엑셀 원본 행 중 이 리더 줄,
// 이 리더 대상 열람 기록. 삭제 사실은 감사 기록에 남긴다(리더 id만, 이름·이메일 없음).
import { db } from "./db";
import type { Actor } from "./audit";
import type { Row } from "./importer";

export async function deleteLeader(orgId: string, leaderId: string, actor: Actor) {
  if (actor.orgId !== orgId || actor.role !== "HR") return null;
  const l = await db.user.findFirst({
    where: { id: leaderId, orgId, role: "LEADER" },
    select: {
      id: true, email: true, employeeNo: true, inviteToken: true,
      diagnostics: { select: { fileId: true } },
      targets: { select: { raters: { select: { token: true } } } },
      pulseRounds: { select: { invites: { select: { token: true } } } },
    },
  });
  if (!l) return null;
  const fileIds = [...new Set(l.diagnostics.map((d) => d.fileId).filter((x): x is string => !!x))];
  const tokens = [
    ...l.targets.flatMap((t) => t.raters.map((r) => `/r/${r.token}`)),
    ...l.pulseRounds.flatMap((r) => r.invites.map((i) => `/p/${i.token}`)),
    ...(l.inviteToken ? [`/invite/${l.inviteToken}`] : []),
  ];
  const keys = [l.email.toLowerCase(), (l.employeeNo ?? "").toLowerCase()].filter(Boolean);
  const reviews = await db.importBatch.findMany({ where: { orgId, rowsClearedAt: null }, select: { id: true, rows: true } });

  const counts = await db.$transaction(async (tx) => {
    const mails = await tx.outboxMail.deleteMany({ where: { orgId, OR: [{ leaderId: l.id }, { to: l.email }, ...tokens.map((t) => ({ link: { endsWith: t } }))] } });
    await tx.loginAttempt.deleteMany({ where: { email: l.email } });
    await tx.auditLog.deleteMany({ where: { orgId, targetId: l.id, action: "CHAT_VIEW" } });
    let importRows = 0;
    for (const b of reviews) {
      const rows = (Array.isArray(b.rows) ? b.rows : []) as Row[];
      const keep = rows.filter((r) => !Object.values(r).some((v) => keys.includes(String(v).trim().toLowerCase())));
      if (keep.length !== rows.length) { importRows += rows.length - keep.length; await tx.importBatch.update({ where: { id: b.id }, data: { rows: keep } }); }
    }
    await tx.user.delete({ where: { id: l.id } });
    // 이 리더 진단에만 걸린 원본 결과지(다른 진단이 아직 쓰면 남긴다)
    const files = fileIds.length ? await tx.diagnosticFile.deleteMany({ where: { id: { in: fileIds }, orgId, diagnostics: { none: {} } } }) : { count: 0 };
    await tx.auditLog.create({ data: { orgId, actorId: actor.id, actorName: actor.name, actorRole: actor.role, action: "LEADER_DELETE", targetId: l.id } });
    return { mails: mails.count, files: files.count, importRows };
  });
  return counts;
}

// 회사 전체 삭제(계약 종료 뒤 하루 1번 작업 또는 HR의 즉시 삭제). Organization을 지우면 모든 업무 표가 연쇄 삭제된다.
// 회사와 관계가 없는 로그인 시도(LoginAttempt)만 이메일로 따로 지운다.
export async function deleteOrganization(orgId: string) {
  const users = await db.user.findMany({ where: { orgId }, select: { email: true } });
  return db.$transaction(async (tx) => {
    await tx.loginAttempt.deleteMany({ where: { email: { in: users.map((u) => u.email) } } });
    const r = await tx.organization.deleteMany({ where: { id: orgId } });
    return { organizations: r.count, users: users.length };
  }, { timeout: 60_000 });
}

// 계약 종료 기록·취소. 종료 시각부터 lib/retention.ts의 기한이 지나면 회사 전체가 지워진다.
export async function setContractEnded(orgId: string, ended: boolean, actor: Actor, now = new Date()) {
  if (actor.orgId !== orgId || actor.role !== "HR") return null;
  await db.organization.updateMany({ where: { id: orgId }, data: { contractEndedAt: ended ? now : null } });
  await db.auditLog.create({ data: { orgId, actorId: actor.id, actorName: actor.name, actorRole: actor.role, action: ended ? "CONTRACT_END" : "CONTRACT_END_CANCEL" } });
  return { contractEndedAt: ended ? now : null };
}
