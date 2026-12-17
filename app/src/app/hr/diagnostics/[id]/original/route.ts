import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { readOriginal } from "@/lib/diag-files";

// HR 확인 화면에서 원본 결과지 열기. 로그인한 HR의 회사(orgId) 진단만, 확정 전·보관 기한 안에서만.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u || u.role !== "HR") return new NextResponse("권한이 없습니다.", { status: 403 });
  const { id } = await params;
  const d = await db.diagnostic.findFirst({ where: { id, orgId: u.orgId }, select: { fileId: true } });
  const f = d?.fileId ? await readOriginal(u.orgId, d.fileId) : null;
  if (!f) return new NextResponse("원본 결과지가 없거나 보관 기한이 지났습니다.", { status: 404 });
  const name = encodeURIComponent(f.fileName);
  return new NextResponse(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.mime || "application/octet-stream",
      "Content-Disposition": `inline; filename*=UTF-8''${name}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
