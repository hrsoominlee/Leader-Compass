import Link from "next/link";
import { requireHR } from "@/lib/auth";
import { db } from "@/lib/db";
import { BANK_DIM_OPTIONS, BANK_TEXT_MAX, getBankQuestion, listBank } from "@/lib/bank";
import { itemChecks } from "@/lib/item-checks";
import { Flash } from "@/components/Flash";
import { createFolderAction, deleteFolderAction, renameFolderAction } from "../actions";
import { BankTable, type Row } from "./BankTable";
import { BankDialog } from "./BankDialog";

type P = { m?: string; e?: string; folder?: string; q?: string; dialog?: string; edit?: string };
const KST = 9 * 3600_000;
const md = (d: Date) => { const k = new Date(d.getTime() + KST); return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일`; };

export default async function Bank({ searchParams }: { searchParams: Promise<P> }) {
  const hr = await requireHR();
  const sp = await searchParams;
  const folder = sp.folder ?? "";
  const q = (sp.q ?? "").slice(0, 60);
  const data = await listBank(hr.orgId, { folder, q });
  const drafts = await db.survey.findMany({ where: { orgId: hr.orgId, status: "DRAFT" }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, title: true } });

  const qs = new URLSearchParams();
  if (folder) qs.set("folder", folder);
  if (q) qs.set("q", q);
  const back = `/hr/bank${qs.size ? `?${qs}` : ""}`;
  const withP = (extra: Record<string, string>) => { const n = new URLSearchParams(qs); for (const [k, v] of Object.entries(extra)) n.set(k, v); return `/hr/bank?${n}`; };

  const cur = data.folders.find((f) => f.id === folder);
  const title = folder === "review" ? "AI가 만든 · 검토 전" : folder === "none" ? "분류 안 됨" : cur ? cur.name : "모든 문항";
  const usedCount = data.questions.filter((x) => x.usedIn > 0).length;

  const rows: Row[] = data.questions.map((x) => ({ id: x.id, text: x.text, dim: x.dim, origin: x.origin, status: x.status, usedIn: x.usedIn, date: md(x.updatedAt), checks: x.checks, editHref: withP({ edit: x.id }) }));

  let dialog: React.ReactNode = null;
  if (sp.edit) {
    const e = await getBankQuestion(hr.orgId, sp.edit);
    if (e) dialog = <BankDialog dims={BANK_DIM_OPTIONS} max={BANK_TEXT_MAX} key={e.id} back={back} folders={data.folders.map((f) => ({ id: f.id, name: f.name }))} q={{ id: e.id, text: e.text, dim: e.dim, folderId: e.folderId ?? "", usedIn: e.usedIn, origin: e.origin, status: e.status, goal: e.goal, checks: itemChecks(e.text, e.dim) }} />;
  } else if (sp.dialog) {
    dialog = <BankDialog dims={BANK_DIM_OPTIONS} max={BANK_TEXT_MAX} key="new" back={back} folders={data.folders.map((f) => ({ id: f.id, name: f.name }))} defaultFolder={cur?.id ?? ""} />;
  }

  return (
    <>
      <div className="head">
        <div><p className="ctx">설문에서 골라 쓰는 회사 문항</p><h1>문항 은행</h1></div>
        <div className="acts">
          <Link className="btn gh" href="/hr/bank/new-ai"><i className="ic s16 i-gen" />AI로 문항 만들기</Link>
          <Link className="btn primary" href={withP({ dialog: "new" })}><i className="ic s16 i-plus" />문항 추가</Link>
        </div>
      </div>
      <Flash m={sp.m} e={sp.e} />

      <div className="bank">
        <nav className="folders" aria-label="폴더">
          <div className="fh"><span className="small strong">폴더</span>
            <details>
              <summary className="btn ghost sm" aria-label="폴더 만들기"><i className="ic s16 i-plus" /></summary>
              <form className="pop" action={createFolderAction}>
                <input type="hidden" name="back" value={back} />
                <label htmlFor="nf">새 폴더 이름</label>
                <input id="nf" name="name" type="text" maxLength={30} required placeholder="예: 신임 팀장 과정" />
                <div className="acts2"><button className="btn sm primary">만들기</button></div>
              </form>
            </details>
          </div>
          <Link className={`fd sys${!folder ? " on" : ""}`} href="/hr/bank"><i className="ic s16 i-bank" />모든 문항<span className="n">{data.total}</span></Link>
          <Link className={`fd sys${folder === "review" ? " on" : ""}`} href="/hr/bank?folder=review"><i className="ic s16 i-gen" />AI가 만든 · 검토 전<span className="n">{data.review}</span></Link>
          <hr />
          {data.folders.map((f) => (
            <Link key={f.id} className={`fd${folder === f.id ? " on" : ""}`} href={`/hr/bank?folder=${f.id}`} aria-current={folder === f.id ? "true" : undefined}><i className="ic s16 i-folder" />{f.name}<span className="n">{f.count}</span></Link>
          ))}
          <Link className={`fd${folder === "none" ? " on" : ""}`} href="/hr/bank?folder=none"><i className="ic s16 i-folder" />분류 안 됨<span className="n">{data.unfiled}</span></Link>
        </nav>

        <section aria-labelledby="fn">
          <div className="fhead">
            <h2 id="fn">{title}</h2>
            <span className="sub num">문항 {data.questions.length}개{usedCount ? ` · 설문에 쓴 문항 ${usedCount}개` : ""}</span>
            {cur && (
              <>
                <details className="right">
                  <summary className="btn ghost sm"><i className="ic s16 i-edit" />폴더 이름 바꾸기</summary>
                  <form className="pop r" action={renameFolderAction}>
                    <input type="hidden" name="back" value={back} />
                    <input type="hidden" name="id" value={cur.id} />
                    <label htmlFor="rn">폴더 이름</label>
                    <input id="rn" name="name" type="text" maxLength={30} required defaultValue={cur.name} />
                    <div className="acts2"><button className="btn sm primary">바꾸기</button></div>
                  </form>
                </details>
                <details>
                  <summary className="btn ghost sm danger"><i className="ic s16 i-trash" />폴더 지우기</summary>
                  <form className="pop r" action={deleteFolderAction}>
                    <input type="hidden" name="id" value={cur.id} />
                    <p>{cur.count ? `안의 문항 ${cur.count}개는 지우지 않고 분류 안 됨으로 옮겨요.` : "빈 폴더를 지워요."}</p>
                    <div className="acts2"><button className="btn sm danger solid">폴더 지우기</button></div>
                  </form>
                </details>
              </>
            )}
          </div>
          <BankTable rows={rows} folders={data.folders.map((f) => ({ id: f.id, name: f.name, count: f.count }))} drafts={drafts} back={back} q={q} folder={folder} />
        </section>
      </div>
      {dialog}
    </>
  );
}
