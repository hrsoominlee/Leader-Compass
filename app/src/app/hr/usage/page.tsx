import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { coachUsage, usagePeriodOptions } from "@/lib/coach-usage";
import { PeriodSelect } from "./PeriodSelect";

// 마지막 사용은 정확한 날짜 대신 "12월 3주"까지만 보여 준다(월·주 단위).
const weekLabel = (iso: string | null) => {
  if (!iso) return "–";
  const [, m, d] = iso.split("-").map(Number);
  return `${m}월 ${Math.ceil(d / 7)}주`;
};

export default async function Usage({ searchParams }: { searchParams: Promise<{ p?: string; sort?: string }> }) {
  const hr = await requireHR();
  const sp = await searchParams;
  const sort = sp.sort === "questions" ? "questions" : "name";
  const u = await coachUsage(hr.orgId, sp.p, sort);
  const options = usagePeriodOptions();
  const href = (s: string) => `/hr/usage?p=${u.period.key}${s === "questions" ? "&sort=questions" : ""}`;
  return (
    <>
      <div className="head">
        <div><p className="ctx">리더가 AI 코치에게 보낸 질문의 수</p><h1>코칭 사용량</h1></div>
        <div className="acts"><PeriodSelect value={u.period.key} options={options} sort={sort} /></div>
      </div>
      <p className="policy2"><i className="ic s20 i-shield" /><span><b>육성 전용.</b> {u.note}</span></p>

      <section className="use sec" aria-labelledby="us-t">
        <div className="sh">
          <div className="l"><h2 id="us-t">리더별 질문 수</h2><span className="aside num">{u.period.label}</span></div>
          <span className="aside num">리더 {u.total.leaders}명 중 {u.total.usedLeaders}명이 질문했어요</span>
        </div>
        {u.rows.length === 0 ? (
          <p className="sub" style={{ padding: "var(--s-32) 0" }}>등록된 리더가 없어요. 리더를 등록하면 여기에 질문 수가 나와요.</p>
        ) : (
          <table className="t">
            <thead><tr>
              <th><Link href={href("name")} className={sort === "name" ? "cur" : ""}>리더</Link></th>
              <th className="r"><Link href={href("questions")} className={sort === "questions" ? "cur" : ""}>질문 수</Link></th>
              <th className="r">질문한 날 수</th>
              <th className="r">마지막 사용</th>
            </tr></thead>
            <tbody>
              {u.rows.map((r) => (
                <tr key={r.leaderId}>
                  <td className="nm">{r.name} <span className="sub" style={{ fontWeight: 400 }}>{r.title}</span></td>
                  <td className="r">{r.questions}</td>
                  <td className={`r${r.days ? "" : " dim"}`}>{r.days ? `${r.days}일` : "–"}</td>
                  <td className={`r${r.lastDate ? "" : " dim"}`}>{weekLabel(r.lastDate)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td>회사 합계</td><td className="r">{u.total.questions}</td><td className="r">{u.total.days ? `${u.total.days}일` : "–"}</td><td className="r dim">–</td></tr></tfoot>
          </table>
        )}
        <p className="fine" style={{ marginTop: "var(--s-12)" }}>질문 수만 보여요. 대화 내용은 이 화면에서 볼 수 없어요. 대화는 {u.retentionDays}일 보관해서 최근 12개월까지 고를 수 있어요.</p>
      </section>
    </>
  );
}
