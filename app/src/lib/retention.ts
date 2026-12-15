// 보관 기간 설정과 하루 1번 정리(처리방침 5절 보관 기간, docs/legal/2026-12-09-data-flow.md 7절 G1·G2).
// 보관 일수는 모두 이 파일 한 곳에서 정한다. 처리방침의 [확인 필요] 칸이 정해지면 여기 숫자만 바꾼다.
// 모든 회사를 대상으로 하는 시스템 작업이라 orgId로 거르지 않는다(지우기만 하고 읽어서 돌려주지 않음).
// 응답에는 지운 건수만 넣는다(이메일·내용은 돌려주지 않음).
import { db } from "./db";
import { deleteOrganization } from "./erase";

const DAY = 864e5;

// [확인 필요] 수민님 결정 전 임시값. 계약 종료 뒤 회사 데이터 전체를 지우기까지(처리방침 5절 "계약이 끝나면 [N]일 안에 파기")
export const ORG_PURGE_AFTER_CONTRACT_END_DAYS = 30;
// [확인 필요] 수민님 결정 전 임시값. AI 코칭 대화(ChatMessage) 보관. 쓴 날부터
export const CHAT_RETENTION_DAYS = 365;
// [확인 필요] 수민님 결정 전 임시값. HR 발송함(OutboxMail) 보관. 만든 날부터(팀원 메일은 아래 팀원 이메일 기간이 더 짧으면 그쪽)
export const OUTBOX_RETENTION_DAYS = 90;
// [확인 필요] 수민님 결정 전 임시값. 로그인 시도 기록(LoginAttempt). 잠금 판단은 15분만 보므로 짧게
export const LOGIN_ATTEMPT_RETENTION_DAYS = 30;
// [확인 필요] 수민님 결정 전 임시값. 팀원 이메일: 설문 마감 뒤, 팀 펄스 회차 끝(보낸 날 + 14일) 뒤, 팀 펄스를 멈춘 뒤
export const TEAM_EMAIL_RETENTION_DAYS = 30;
// [확인 필요] 수민님 결정 전 임시값. 반영하지 않고 둔 엑셀 원본 행(ImportBatch.rows). 반영한 것은 반영 즉시 비운다
export const IMPORT_REVIEW_RETENTION_DAYS = 14;
// [확인 필요] 수민님 결정 전 임시값. 감사·접근 기록(AuditLog, HR 대화 열람 기록 포함).
// 안전성 확보조치 기준의 접속기록 보관(1년 이상, 경우에 따라 2년)에 맞춰 길게 둠. 변호사 확인 필요
export const AUDIT_LOG_RETENTION_DAYS = 730;

// 팀 펄스 회차가 끝나는 최대 시점(lib/pulse.ts PULSE_EVERY_DAYS와 같음)
const PULSE_ROUND_DAYS = 14;

const before = (now: number, days: number) => new Date(now - days * DAY);

// 계약 종료 뒤 기한이 지난 회사를 지운다.
export async function purgeEndedOrganizations(now = Date.now()) {
  const due = await db.organization.findMany({ where: { contractEndedAt: { lte: before(now, ORG_PURGE_AFTER_CONTRACT_END_DAYS) } }, select: { id: true } });
  for (const o of due) await deleteOrganization(o.id);
  return due.length;
}

// 보관 기간이 지난 개별 기록을 지운다.
export async function purgeExpiredRecords(now = Date.now()) {
  const teamCut = before(now, TEAM_EMAIL_RETENTION_DAYS);
  const chats = await db.chatMessage.deleteMany({ where: { createdAt: { lte: before(now, CHAT_RETENTION_DAYS) } } });
  const outbox = await db.outboxMail.deleteMany({ where: { OR: [
    { createdAt: { lte: before(now, OUTBOX_RETENTION_DAYS) } },
    { team: true, createdAt: { lte: teamCut } },
  ] } });
  const logins = await db.loginAttempt.deleteMany({ where: { at: { lte: before(now, LOGIN_ATTEMPT_RETENTION_DAYS) } } });
  // 팀원 이메일: 설문 팀원(마감 뒤), 팀 펄스 링크(회차 끝 뒤), 팀 펄스 명단(멈춘 뒤). 응답 수·제출 여부는 남는다.
  const raters = await db.rater.updateMany({ where: { email: { not: "" }, target: { survey: { status: "CLOSED", closedAt: { lte: teamCut } } } }, data: { email: "" } });
  const invites = await db.pulseInvite.updateMany({ where: { email: { not: "" }, round: { sentAt: { lte: before(now, TEAM_EMAIL_RETENTION_DAYS + PULSE_ROUND_DAYS) } } }, data: { email: "" } });
  const pulseLists = await db.user.updateMany({ where: { pulseOn: false, pulseIdleAt: { lte: teamCut }, NOT: { pulseEmails: { isEmpty: true } } }, data: { pulseEmails: [] } });
  const imports = await db.importBatch.updateMany({ where: { rowsClearedAt: null, createdAt: { lte: before(now, IMPORT_REVIEW_RETENTION_DAYS) } }, data: { rows: [], rowsClearedAt: new Date(now) } });
  const audit = await db.auditLog.deleteMany({ where: { createdAt: { lte: before(now, AUDIT_LOG_RETENTION_DAYS) } } });
  return {
    chats: chats.count, outbox: outbox.count, loginAttempts: logins.count,
    raterEmails: raters.count, pulseInviteEmails: invites.count, pulseLists: pulseLists.count,
    importRows: imports.count, auditLogs: audit.count,
  };
}

export async function runRetention(now = Date.now()) {
  const organizations = await purgeEndedOrganizations(now);
  const records = await purgeExpiredRecords(now);
  return { organizations, ...records };
}
