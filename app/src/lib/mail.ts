import { db } from "./db";

// 링크에 쓰는 주소. APP_URL이 없으면 Vercel이 넣어 주는 운영 주소(없으면 이 배포 주소)를 쓴다.
export const appUrl = () => {
  const v = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return (process.env.APP_URL || (v ? `https://${v}` : "http://localhost:3000")).replace(/\/$/, "");
};

export const mailReady = () => !!process.env.RESEND_API_KEY;
// 팀원 안내 메일의 익명 문구. 메일이 연결되지 않으면 팀원 링크가 HR 발송함에 남으므로 "HR도 알 수 없다"고 약속하지 않는다.
export const anonLine = () => mailReady()
  ? "누가 어떻게 답했는지는 리더와 HR 모두 알 수 없습니다."
  : "누가 어떻게 답했는지는 리더 화면과 HR 화면 어디에도 보여 주지 않습니다.";

// 발송함에 남기지 않고 바로 보낸다(비밀번호 재설정처럼 HR도 보면 안 되는 메일). 보냈으면 true.
export async function sendDirect(to: string, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.MAIL_FROM || "Leader Compass <noreply@example.com>", to, subject, text }),
  }).catch(() => null);
  return !!res?.ok;
}

// 팀원 응답 링크(설문 /r/, 팀 펄스 /p/)인지. HR이 이 링크를 가지면 대리 응답·응답 여부 확인이 가능하다.
export const isRaterLink = (link: string) => /\/(r|p)\/[^/]+$/.test(link);

// 메일을 발송함에 넣고, 메일 서비스 키(RESEND_API_KEY)가 있으면 바로 보낸다.
// 키가 없으면 HR 화면의 발송함에서 링크를 복사해 직접 전달할 수 있다(시험용).
// 팀원 응답 링크는 메일 서비스가 연결되어 있으면 발송함에 저장하지 않는다(link는 빈 문자열, 메일 본문에만 들어감).
// tag.leaderId: 어느 리더에 관한 메일인지(리더 삭제 때 함께 지움). tag.team: 팀원에게 가는 메일(팀원 이메일 보관 기간으로 지움).
export async function queueMail(orgId: string, to: string, subject: string, body: string, link: string, tag: { leaderId?: string; team?: boolean } = {}) {
  const m = await db.outboxMail.create({ data: { orgId, to, subject, body, link: mailReady() && isRaterLink(link) ? "" : link, leaderId: tag.leaderId ?? null, team: !!tag.team } });
  const key = process.env.RESEND_API_KEY;
  if (!key) return m;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || "Leader Compass <noreply@example.com>",
        to, subject, text: `${body}\n\n${link}`,
      }),
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    return db.outboxMail.update({ where: { id: m.id }, data: { sentAt: new Date() } });
  } catch (e) {
    return db.outboxMail.update({ where: { id: m.id }, data: { error: String(e).slice(0, 300) } });
  }
}
