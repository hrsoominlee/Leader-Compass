// 성장 계획 하루 1번 작업(vercel.json, 매일 09:00 KST). 모든 회사 대상의 시스템 작업이라 orgId로 거르지 않고, 각 줄은 자기 계획에만 쓴다.
// 1) 오늘·내일 보낼 알림 목록 쌓기(보내는 수단 없음, HELD) 2) 지지자 주간 메일 기록(발송 꺼짐, HELD) 3) 지지자 정보 보관 기간 정리.
// 응답에는 숫자만 넣는다(메일 본문·주소·성공률은 돌려주지 않음).
import { NextResponse } from "next/server";
import { queueReminders } from "@/lib/growth";
import { purgeSupporterData, queueSupporterMails } from "@/lib/supporter";
import { DAY, KST, kstDayIndex } from "@/lib/growth-rules";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret ? req.headers.get("authorization") !== `Bearer ${secret}` : process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const now = Date.now();
  const today0 = kstDayIndex(now) * DAY - KST;
  const a = await queueReminders(today0, now);
  const b = await queueReminders(today0 + DAY, now);
  const mails = await queueSupporterMails(now);
  const purged = await purgeSupporterData(now);
  return NextResponse.json({ reminders: a.made + b.made, supporterWeekly: mails.length, purged });
}
