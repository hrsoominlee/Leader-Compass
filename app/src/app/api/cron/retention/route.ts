// 보관 기간 정리(vercel.json, 매일 03:30 KST). 계약 종료 뒤 기한이 지난 회사 전체 삭제와
// 코칭 대화·발송함·로그인 시도·팀원 이메일·엑셀 원본 행·감사 기록 정리. 기한은 lib/retention.ts 한 곳에서 정한다.
// 응답에는 지운 건수만 넣는다.
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron";
import { runRetention } from "@/lib/retention";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await runRetention());
  } catch {
    console.error("보관 기간 정리 실패");
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
