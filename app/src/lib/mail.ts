import { db } from "./db";

export const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

export const mailReady = () => !!process.env.RESEND_API_KEY;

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

// 메일을 발송함에 넣고, 메일 서비스 키(RESEND_API_KEY)가 있으면 바로 보낸다.
// 키가 없으면 HR 화면의 발송함에서 링크를 복사해 직접 전달할 수 있다.
export async function queueMail(orgId: string, to: string, subject: string, body: string, link: string) {
  const m = await db.outboxMail.create({ data: { orgId, to, subject, body, link } });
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
