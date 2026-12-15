import type { Question } from "@prisma/client";

// 리더 셀프 체크와 팀원 설문이 함께 쓰는 문항 목록
export function QuestionFields({ questions, self }: { questions: Question[]; self?: boolean }) {
  return (
    <>
      {questions.map((q, i) => (
        <div className="q" key={q.id}>
          <div style={{ fontWeight: 600 }}>{i + 1}. {q.text}</div>
          {q.open ? (
            <textarea name={`t:${q.id}`} rows={3} style={{ marginTop: 8 }} placeholder={self ? "자유롭게 적어 주세요" : "자유롭게 적어 주세요. 누가 썼는지 알 수 없게 섞어서 보여 줍니다."} />
          ) : (
            <>
              <div className="likert" role="radiogroup" aria-label={q.text}>
                {[1, 2, 3, 4, 5].map((v) => (
                  <label key={v}><input type="radio" name={`v:${q.id}`} value={v} required /><span>{v}</span></label>
                ))}
              </div>
              <div className="lk"><span>전혀 아니다</span><span>매우 그렇다</span></div>
            </>
          )}
        </div>
      ))}
    </>
  );
}

export function readAnswers(f: FormData, questions: Question[]) {
  return questions.map((q) => {
    if (q.open) return { questionId: q.id, value: null, text: String(f.get(`t:${q.id}`) ?? "").trim().slice(0, 1000) || null };
    const v = Number(f.get(`v:${q.id}`));
    return { questionId: q.id, value: v >= 1 && v <= 5 ? v : null, text: null };
  });
}
