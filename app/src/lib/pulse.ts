import { db } from "./db";
import { token } from "./auth";
import { anonLine, appUrl, queueMail } from "./mail";

// 팀 펄스: 리더의 팀원이 2주마다 3문항에 답한다(팀원이 느끼는 변화).
// - 응답은 회차에만 연결하고 응답자와 잇지 않는다. 개별 응답은 어디에도 보여 주지 않는다.
// - 회차 결과는 응답 MIN명 이상이고 회차가 끝났을 때만 연다(끝나기 전에 열면 한 명씩 늘 때 차이로 개인 답이 드러날 수 있다).
// - 회차가 끝나는 때: 모든 팀원이 답했거나, 보낸 지 14일이 지났거나, 다음 회차를 보냈을 때.

// 문항 문구: 팀원이 지난 2주 동안 직접 본 모습으로, 한 문항에 하나만 묻는다(lc-leader-impact-measurement 3절).
export const PULSE_QUESTIONS = [
  "지난 2주 동안 우리 리더가 평소 하던 방식을 바꿔 보려는 모습을 보았다.",
  "지난 2주 동안 우리 리더와 나눈 대화가 내 일을 하는 데 도움이 되었다.",
  "지난 2주 동안 나는 우리 리더에게 다른 의견을 편하게 말할 수 있었다.",
] as const;
export const PULSE_SHORT = ["변화 노력", "대화의 도움", "의견 말하기"] as const;
export const PULSE_SCALE = ["전혀 없었다", "드물게", "가끔", "자주", "거의 항상"] as const;

export const PULSE_EVERY_DAYS = 14;
const DAY = 864e5;
export const pulseMin = (orgMin: number) => Math.max(3, orgMin);

export type RoundRow = { id: string; no: number; sentAt: Date; invites: { submittedAt: Date | null }[]; answers: { q: number; value: number }[] };

// 종료 리포트(lib/end-report.ts)도 같은 규칙으로 회차를 연다.
export function summarize(r: RoundRow, isLatest: boolean, min: number, now: number) {
  const asked = r.invites.length, done = r.invites.filter((i) => i.submittedAt).length;
  const closed = !isLatest || done >= asked || now - r.sentAt.getTime() >= PULSE_EVERY_DAYS * DAY;
  const open = closed && done >= min;
  const avg = (vals: number[]) => (vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null);
  return {
    id: r.id, no: r.no, sentAt: r.sentAt, asked, done, closed, open,
    // 결과는 열린 회차만 계산한다.
    byQ: open ? PULSE_QUESTIONS.map((_, i) => avg(r.answers.filter((a) => a.q === i + 1).map((a) => a.value))) : null,
    avg: open ? avg(r.answers.map((a) => a.value)) : null,
  };
}
export type PulseRoundView = ReturnType<typeof summarize>;

// 리더 본인용: 회차별 평균(열린 회차만 숫자가 있다)
export async function leaderPulse(orgId: string, leaderId: string, now = Date.now()) {
  const [org, rounds] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { minRaters: true } }),
    db.pulseRound.findMany({
      where: { orgId, leaderId },
      select: { id: true, no: true, sentAt: true, invites: { select: { submittedAt: true } }, answers: { select: { q: true, value: true } } },
      orderBy: { sentAt: "asc" },
    }),
  ]);
  const min = pulseMin(org.minRaters);
  return { min, rounds: rounds.map((r, i) => summarize(r, i === rounds.length - 1, min, now)) };
}

// HR용: 리더별 진행 상태(응답 수만, 점수는 없음)와 보낼 차례 여부
export async function pulseStatus(orgId: string, now = Date.now()) {
  const [org, leaders] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { minRaters: true } }),
    db.user.findMany({
      where: { orgId, role: "LEADER" },
      select: {
        id: true, name: true, title: true, email: true, pulseOn: true, pulseEmails: true,
        pulseRounds: { orderBy: { sentAt: "desc" }, take: 1, select: { no: true, sentAt: true, invites: { select: { submittedAt: true } } } },
        targets: { orderBy: { survey: { createdAt: "desc" } }, take: 1, select: { raters: { select: { email: true } } } },
      },
      orderBy: { name: "asc" },
    }),
  ]);
  const min = pulseMin(org.minRaters);
  return {
    min,
    rows: leaders.map((l) => {
      const last = l.pulseRounds[0];
      const ready = l.pulseEmails.length >= min;
      return {
        id: l.id, name: l.name, title: l.title, on: l.pulseOn, emails: l.pulseEmails,
        // 팀원 이메일을 아직 정하지 않았으면 가장 최근 설문 팀원을 채워 둔다
        suggest: l.pulseEmails.length ? l.pulseEmails : (l.targets[0]?.raters.map((r) => r.email).filter(Boolean) ?? []),
        ready,
        last: last ? { no: last.no, sentAt: last.sentAt, asked: last.invites.length, done: last.invites.filter((i) => i.submittedAt).length } : null,
        due: l.pulseOn && ready && (!last || now - last.sentAt.getTime() >= PULSE_EVERY_DAYS * DAY),
      };
    }),
  };
}

// 한 리더의 이번 회차를 보낸다. 팀원마다 개인 링크를 만들어 발송함에 넣는다.
export async function sendPulseRound(orgId: string, leaderId: string) {
  const l = await db.user.findFirst({ where: { id: leaderId, orgId, role: "LEADER" }, include: { org: true } });
  if (!l || !l.pulseOn) return null;
  if (l.pulseEmails.length < pulseMin(l.org.minRaters)) return null;
  const n = await db.pulseRound.count({ where: { orgId, leaderId } });
  const round = await db.pulseRound.create({
    data: { orgId, leaderId, no: n + 1, invites: { create: l.pulseEmails.map((email) => ({ email, token: token() })) } },
    include: { invites: true },
  });
  for (const i of round.invites) {
    await queueMail(orgId, i.email, `[${l.org.name}] ${l.name}님 팀 펄스 (3문항, 1분)`,
      `${l.name}님이 요즘 행동을 바꿔 보고 있습니다. 지난 2주 동안 느낀 대로 3문항에 답해 주세요. 답은 ${pulseMin(l.org.minRaters)}명 이상 모였을 때만 합쳐서 보여 줍니다. ${anonLine()} 평가에는 쓰지 않습니다.`,
      `${appUrl()}/p/${i.token}`, { leaderId: l.id, team: true });
  }
  return round;
}

// 리더 앱 홈 카드용: 내 팀 펄스가 진행 중인지, 지난 회차와 다음 회차 예정일. 팀원 이메일·응답은 담지 않는다.
// 진행 중도 아니고 보낸 회차도 없으면 null(카드를 띄우지 않음).
export async function leaderPulseNotice(orgId: string, leaderId: string, now = Date.now()) {
  const l = await db.user.findFirst({
    where: { id: leaderId, orgId, role: "LEADER" },
    select: { pulseOn: true, pulseEmails: true, pulseRounds: { orderBy: { sentAt: "desc" }, take: 1, select: { no: true, sentAt: true, invites: { select: { submittedAt: true } } } } },
  });
  if (!l) return null;
  const last = l.pulseRounds[0];
  if (!l.pulseOn && !last) return null;
  const next = l.pulseOn ? new Date(last ? Math.max(now, last.sentAt.getTime() + PULSE_EVERY_DAYS * DAY) : now) : null;
  return {
    on: l.pulseOn,                    // 지금 진행 중
    teamSize: l.pulseEmails.length,   // 받는 팀원 수(이메일은 주지 않음)
    everyDays: PULSE_EVERY_DAYS,
    last: last ? { no: last.no, sentAt: last.sentAt, asked: last.invites.length, done: last.invites.filter((i) => i.submittedAt).length } : null,
    nextAt: next,                     // 다음 회차 예정일(진행 중일 때만). 보낼 차례면 오늘.
  };
}
export type PulseNotice = NonNullable<Awaited<ReturnType<typeof leaderPulseNotice>>>;

// 팀 펄스를 시작할 때 리더에게 먼저 알린다(팀원 메일에 리더 이름이 나가므로 리더가 모르는 채 시작되지 않게).
export async function notifyLeaderPulseStart(orgId: string, leaderId: string) {
  const l = await db.user.findFirst({ where: { id: leaderId, orgId, role: "LEADER" }, include: { org: true } });
  if (!l) return null;
  return queueMail(orgId, l.email, `[${l.org.name}] ${l.name}님 팀 펄스를 시작합니다`,
    `${l.name}님, HR이 ${l.name}님 팀의 팀 펄스를 시작했습니다. ${PULSE_EVERY_DAYS}일마다 팀원 ${l.pulseEmails.length}명에게 "최근 2주 동안 리더의 변화"를 묻는 3문항이 메일로 갑니다. 팀원 메일에는 ${l.name}님이 행동을 바꿔 보고 있다는 안내가 들어갑니다. 결과는 회차가 끝나고 ${pulseMin(l.org.minRaters)}명 이상 답했을 때만 합쳐서 ${l.name}님 앱에 보이고, HR은 응답 수만 봅니다. 누가 어떻게 답했는지는 보여 주지 않으며 평가에 쓰지 않습니다.`,
    `${appUrl()}/me`, { leaderId: l.id });
}

// 보낼 차례인 리더 모두에게 보낸다. 지금은 HR 버튼이 부르고, 배포 때 하루 한 번 cron이 orgId 없이 부르면 된다.
export async function sendDuePulses(orgId?: string, now = Date.now()) {
  // 계약 종료를 기록한 회사에는 자동 발송하지 않는다.
  const orgs = orgId ? [orgId] : (await db.organization.findMany({ where: { contractEndedAt: null }, select: { id: true } })).map((o) => o.id);
  let sent = 0;
  for (const o of orgs) {
    const { rows } = await pulseStatus(o, now);
    for (const r of rows.filter((r) => r.due)) if (await sendPulseRound(o, r.id)) sent++;
  }
  return sent;
}

// 응답 링크 확인: 응답 가능하면 invite를 돌려준다.
export async function pulseInvite(t: string, now = Date.now()) {
  const inv = await db.pulseInvite.findUnique({ where: { token: t }, include: { round: { include: { leader: true, org: true } } } });
  if (!inv) return { state: "none" as const };
  if (inv.submittedAt) return { state: "done" as const, inv };
  const latest = await db.pulseRound.findFirst({ where: { leaderId: inv.round.leaderId }, orderBy: { sentAt: "desc" }, select: { id: true } });
  const expired = latest?.id !== inv.roundId || now - inv.round.sentAt.getTime() >= PULSE_EVERY_DAYS * DAY;
  return { state: expired ? ("closed" as const) : ("open" as const), inv };
}

// HR 성과 리포트: 행동 과제 시작 무렵 회차 vs 90일 무렵 회차, 회사 전체 합산.
// - 시작 무렵: 과제 시작 14일 전 ~ 시작 14일 뒤 사이의 첫 열린 회차
// - 90일 무렵: 시작 76일 ~ 104일 뒤 사이의 첫 열린 회차
// - 두 회차가 모두 있는 리더만 비교하고, 그런 리더가 MIN명 미만이면 가린다.
export async function orgPulsePrePost(orgId: string, minLeaders = 3, now = Date.now()) {
  const [org, habits, rounds] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { minRaters: true } }),
    db.habit.findMany({ where: { orgId, leader: { orgId, role: "LEADER" } }, select: { leaderId: true, startedAt: true, active: true }, orderBy: { startedAt: "desc" } }),
    db.pulseRound.findMany({
      where: { orgId },
      select: { id: true, leaderId: true, no: true, sentAt: true, invites: { select: { submittedAt: true } }, answers: { select: { q: true, value: true } } },
      orderBy: { sentAt: "asc" },
    }),
  ]);
  const min = pulseMin(org.minRaters);
  const start = new Map<string, number>();
  // 리더별 기준 과제: 진행 중인 과제, 없으면 가장 최근 과제
  const activeSet = new Set<string>();
  for (const h of habits) {
    if (h.active && !activeSet.has(h.leaderId)) { start.set(h.leaderId, h.startedAt.getTime()); activeSet.add(h.leaderId); }
    else if (!start.has(h.leaderId)) start.set(h.leaderId, h.startedAt.getTime());
  }
  const byLeader = new Map<string, typeof rounds>();
  for (const r of rounds) byLeader.set(r.leaderId, [...(byLeader.get(r.leaderId) ?? []), r]);

  const pre: { q: number; value: number }[] = [], post: { q: number; value: number }[] = [];
  let paired = 0, waiting = 0, preN = 0, postN = 0;
  for (const [leaderId, rs] of byLeader) {
    const s = start.get(leaderId);
    if (s == null) continue;
    const views = rs.map((r, i) => ({ r, v: summarize(r, i === rs.length - 1, min, now) })).filter((x) => x.v.open);
    const inRange = (a: number, b: number) => views.find((x) => x.r.sentAt.getTime() >= s + a * DAY && x.r.sentAt.getTime() <= s + b * DAY);
    const p0 = inRange(-14, 14), p1 = inRange(76, 104);
    if (p0 && p1 && p0.r.id !== p1.r.id) {
      paired++; pre.push(...p0.r.answers); post.push(...p1.r.answers);
      preN += p0.v.done; postN += p1.v.done;
    } else if (p0) waiting++;
  }
  const avg = (xs: { value: number }[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b.value, 0) / xs.length) * 10) / 10 : null);
  const hidden = paired < minLeaders;
  return {
    paired, waiting, hidden, preN, postN, min, minLeaders,
    pre: hidden ? null : { avg: avg(pre), byQ: PULSE_QUESTIONS.map((_, i) => avg(pre.filter((a) => a.q === i + 1))) },
    post: hidden ? null : { avg: avg(post), byQ: PULSE_QUESTIONS.map((_, i) => avg(post.filter((a) => a.q === i + 1))) },
  };
}
