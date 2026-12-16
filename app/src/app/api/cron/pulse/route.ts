// 팀 펄스 자동 발송, 하루 1번(vercel.json, 매일 10:00 KST). 모든 회사 대상의 시스템 작업이고, 보낼 때가 된 회차만 보낸다(lib/pulse.ts).
// 응답에는 보낸 수만 넣는다(주소·링크는 돌려주지 않음).
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron";
import { sendDuePulses } from "@/lib/pulse";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sent = await sendDuePulses();
  return NextResponse.json({ sent });
}
