import { notFound } from "next/navigation";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { DIMS } from "@/lib/dims";
import type { Row } from "@/lib/importer";
import { Flash, type SP } from "@/components/Flash";
import { applyImport } from "../../actions";

const ROLES: [string, string][] = [
  ["skip", "쓰지 않음"], ["email", "리더 이메일"], ["empno", "리더 사번"], ["name", "리더 이름"], ["cmt", "주관식 코멘트"],
  ...Object.entries(DIMS).flatMap(([k, v]) => [[`${k}:others`, `${v} · 팀원 점수`], [`${k}:self`, `${v} · 본인 점수`]] as [string, string][]),
];

export default async function ImportReview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const hr = await requireHR(); const { id } = await params; const sp = await searchParams;
  const b = await db.importBatch.findFirst({ where: { id, orgId: hr.orgId } });
  if (!b) notFound();
  const pairs = b.mapping as [string, string][], rows = b.rows as Row[];
  return (
    <>
      <h1>{b.title}</h1>
      <p className="sub">{b.fileName} · {rows.length}행. 각 열이 무엇인지 확인하고 틀린 곳만 고쳐 주세요.</p>
      <Flash {...sp} />
      <form action={applyImport}>
        <input type="hidden" name="id" value={b.id} />
        <div className="tblwrap" style={{ marginBottom: 14 }}>
          <table className="t">
            <thead><tr><th>파일의 열</th><th>예시 값</th><th>앱에서 쓰는 방식</th></tr></thead>
            <tbody>
              {pairs.map(([c, role]) => (
                <tr key={c}>
                  <td><b>{c}</b></td>
                  <td className="mute">{rows.slice(0, 2).map((r) => r[c]).filter(Boolean).join(" / ").slice(0, 60)}</td>
                  <td><select name={`col:${c}`} defaultValue={role}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note" style={{ marginBottom: 14 }}>점수는 5점 척도로 맞춰 저장합니다(100점 만점이면 자동으로 바꿉니다). 리더는 이메일이나 사번으로 찾습니다. 리더 목록에 없는 사람은 건너뜁니다.</p>
        <button className="btn">{b.status === "APPLIED" ? "다시 반영하기" : "확인했어요. 리더에게 반영"}</button>
      </form>
    </>
  );
}
