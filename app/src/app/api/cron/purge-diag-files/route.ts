// 원본 결과지 정리(30일 지남, 확정됨, 진단 삭제됨). Vercel Cron이 하루 한 번 부른다(vercel.json).
// CRON_SECRET이 있으면 Authorization: Bearer <CRON_SECRET>를 확인한다. 없으면 운영(production)에서는 거부한다.
import { NextResponse } from "next/server";
import { purgeDiagnosticFiles } from "@/lib/diag-files";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret ? req.headers.get("authorization") !== `Bearer ${secret}` : process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const r = await purgeDiagnosticFiles();
  return NextResponse.json(r);
}
