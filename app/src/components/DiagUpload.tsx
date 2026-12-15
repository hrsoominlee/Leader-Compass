import { ACCEPT } from "@/lib/diagnostics";
import { uploadDiagnostic } from "@/app/hr/actions";

// 결과지 하나 올리기. 리더 상세 화면에서는 leaderId를 고정한다.
export function DiagUpload({ leaders, leaderId, back }: { leaders?: { id: string; name: string; title: string }[]; leaderId?: string; back: string }) {
  return (
    <form className="card" action={uploadDiagnostic}>
      <h3>결과지 올리기</h3>
      <p className="sub">진단 종류는 상관없습니다(호건, MBTI, 버크만, 콘페리, 사내 360 등). PDF를 올리면 AI가 강점·개발 영역·리스크로 요약하고, HR이 확인해야 리더에게 보입니다. 파일 없이 내용만 적어도 됩니다.</p>
      <p className="policy" style={{ marginTop: 8 }}><b>육성 전용:</b> 결과는 리더 성장 코칭에만 쓰고 평가·보상·승진 판단에 쓰지 않습니다. 올린 결과지는 AI 요약을 위해 Anthropic(미국)으로 보내고, 원본 파일은 저장하지 않습니다.</p>
      <input type="hidden" name="back" value={back} />
      {leaderId ? <input type="hidden" name="leader" value={leaderId} /> : (
        <><label htmlFor="dl">리더</label>
          <select id="dl" name="leader" required defaultValue=""><option value="" disabled>골라 주세요</option>{leaders!.map((l) => <option key={l.id} value={l.id}>{l.name}{l.title ? ` · ${l.title}` : ""}</option>)}</select></>
      )}
      <div className="grid2" style={{ gap: 10 }}>
        <div><label htmlFor="dn">진단 이름</label><input id="dn" name="name" type="text" placeholder="예: Hogan HPI, MBTI" /></div>
        <div><label htmlFor="dt">받은 시기</label><input id="dt" name="takenOn" type="month" /></div>
      </div>
      <label htmlFor="df">결과지 파일 (PDF, 엑셀, CSV, 텍스트 · 10MB까지 · 선택)</label>
      <input id="df" name="file" type="file" accept={ACCEPT} />
      <button className="btn" style={{ marginTop: 14 }}>올리고 요약 확인하기</button>
    </form>
  );
}
